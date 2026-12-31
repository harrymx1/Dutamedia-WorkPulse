import { Injectable, Optional } from '@nestjs/common';
import * as crypto from 'crypto';
import {
  AiAdapterType,
  AiEvaluationStatus,
  CanonicalRole,
  NotificationChannel,
  NotificationStatus,
  PolicyCategory,
  UserStatus,
  WorkWeight,
} from '@prisma/client';
import { getDefaultFallbackDivisionCode } from '../../organization/constants/division.defaults';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { PolicyService } from '../../policy/services/policy.service';
import {
  CANONICAL_POLICY_FALLBACKS,
  PointSystemPolicyConfig,
  formatCanonicalDivisionLabel,
} from '../../policy/policy.constants';
import { OpenAiCompatibleAdapter } from '../adapters/openai-compatible.adapter';
import { GeminiAiAdapter } from '../adapters/gemini.adapter';
import { AnthropicAiAdapter } from '../adapters/anthropic.adapter';
import { OutboundNotificationService } from '../../notification/services/outbound-notification.service';
import {
  AiAdapterInvocationResult,
  AiWeightProviderAdapter,
} from '../adapters/ai-provider.adapter.interface';
import {
  computeEncryptionKeyFingerprint,
  decryptAiApiKey,
  isAiEncryptionKeyConfigured,
} from '../utils/ai-secret-crypto.util';
import { validateAiEndpointUrl } from '../utils/ai-url-guard.util';
import { buildAiWeightPrompt } from '../utils/ai-prompt-builder.util';
import { SuggestTaskWeightDto } from '../dto/ai-suggest-weight.dto';

const CIRCUIT_BREAKER_THRESHOLD = 5;
const CIRCUIT_OPEN_DURATION_MS = 10 * 60 * 1000; // 10 menit
const CIRCUIT_ALERT_COOLDOWN_MS = 30 * 60 * 1000; // maks. 1 notifikasi / 30 menit
const TRANSIENT_RETRY_DELAY_MS = 1200; // 1x coba ulang singkat khusus HTTP 429/502/503/504
const DRAFT_SOURCE_STAGES = [
  'FORM_DRAFT',
  'MORNING_DRAFT',
  'ADDITIONAL_WORK_DRAFT',
  'OVERTIME_DRAFT',
];

function isTransientProviderHttpError(res: AiAdapterInvocationResult): boolean {
  if (res.ok) return false;
  return (
    res.httpStatus === 429 ||
    res.httpStatus === 502 ||
    res.httpStatus === 503 ||
    res.httpStatus === 504
  );
}

async function pauseTransientRetry(ms: number): Promise<void> {
  if (ms <= 0 || process.env.VITEST) return;
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export interface EvaluateTaskWeightParams {
  userId: string;
  workDateStr: string;
  division: string;
  jobTitle?: string | null;
  taskText: string;
  projectCode?: string | null;
  blockerContext?: string | null;
  sourceStage: string;
  entityType?: string | null;
  entityId?: string | null;
  employeeChosenWeight?: WorkWeight | null;
  enforceUserQuota?: boolean;
}

export type EvaluateTaskWeightResult =
  | {
      ok: true;
      status: AiEvaluationStatus;
      recommendedWeight: WorkWeight;
      confidence: number;
      reason: string;
      fromCache: boolean;
      latencyMs: number;
      modelName: string;
      evaluationId: string | null;
    }
  | {
      ok: false;
      status: AiEvaluationStatus;
      message: string;
      fromCache: false;
      latencyMs: number;
    };

export interface AiRuntimeStatusSummary {
  configured: boolean;
  isEnabled: boolean;
  isCircuitOpen: boolean;
  circuitOpenUntil: string | null;
  needsRekey: boolean;
  lastTestStatus: string | null;
  activeValidationMode: string;
  aiSuggestEnabled: boolean;
}

@Injectable()
export class AiWeightRecommendationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly policyService: PolicyService,
    private readonly openAiAdapter: OpenAiCompatibleAdapter,
    private readonly geminiAdapter: GeminiAiAdapter,
    private readonly anthropicAdapter: AnthropicAiAdapter,
    @Optional()
    private readonly outboundNotificationService?: OutboundNotificationService,
  ) {}

  resolveAdapter(adapterType: AiAdapterType): AiWeightProviderAdapter {
    if (adapterType === AiAdapterType.GEMINI) return this.geminiAdapter;
    if (adapterType === AiAdapterType.ANTHROPIC) return this.anthropicAdapter;
    return this.openAiAdapter;
  }

  private async resolvePointSystemPolicy(): Promise<PointSystemPolicyConfig> {
    const active = await this.policyService
      .getActivePolicy(PolicyCategory.POINT_SYSTEM, this.clockService.now())
      .catch(() => null);
    return {
      ...CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM],
      ...((active?.configurationValues as Record<string, any>) || {}),
    };
  }

  private isCircuitOpen(cfg: { circuitOpenUntil?: Date | null }, now: Date): boolean {
    if (!cfg?.circuitOpenUntil) return false;
    return new Date(cfg.circuitOpenUntil).getTime() > now.getTime();
  }

  async getRuntimeStatusSummary(): Promise<AiRuntimeStatusSummary> {
    const now = this.clockService.now();
    const [pointCfg, cfg] = await Promise.all([
      this.resolvePointSystemPolicy(),
      (this.prisma as any).aiProviderConfig?.findUnique
        ? (this.prisma as any).aiProviderConfig.findUnique({
            where: { singletonKey: 'DEFAULT' },
          })
        : Promise.resolve(null),
    ]);

    const currentFingerprint = computeEncryptionKeyFingerprint();
    const hasKey = Boolean(cfg?.encryptedApiKey);
    const needsRekey = Boolean(
      hasKey &&
        ((!isAiEncryptionKeyConfigured() && cfg?.lastTestStatus === 'NEEDS_REKEY') ||
          (currentFingerprint &&
            cfg?.encryptionKeyFingerprint &&
            cfg.encryptionKeyFingerprint !== currentFingerprint) ||
          cfg?.lastTestStatus === 'NEEDS_REKEY'),
    );
    const circuitOpen = Boolean(cfg && this.isCircuitOpen(cfg, now));
    const configured = Boolean(cfg && hasKey && cfg.baseUrl && cfg.modelName);
    const isEnabled = Boolean(configured && cfg.isEnabled && !needsRekey && isAiEncryptionKeyConfigured());
    const activeValidationMode = pointCfg.validationMode || 'MODE_1_MANUAL';

    return {
      configured,
      isEnabled,
      isCircuitOpen: circuitOpen,
      circuitOpenUntil: circuitOpen && cfg?.circuitOpenUntil ? new Date(cfg.circuitOpenUntil).toISOString() : null,
      needsRekey,
      lastTestStatus: cfg?.lastTestStatus || null,
      activeValidationMode,
      aiSuggestEnabled: activeValidationMode === 'MODE_2_AI' && isEnabled && !circuitOpen,
    };
  }

  /**
   * Endpoint tombol "Minta Saran Bobot AI" di 3 formulir harian.
   * Hanya aktif saat Mode 2 menyala (disembunyikan penuh pada Mode 1 & Uji Akurasi di Belakang Layar).
   */
  async suggestWeightForUser(userId: string, dto: SuggestTaskWeightDto) {
    const pointCfg = await this.resolvePointSystemPolicy();
    if (pointCfg.validationMode !== 'MODE_2_AI') {
      return {
        available: false,
        status: AiEvaluationStatus.FALLBACK_DISABLED,
        message: 'Saran bobot AI hanya aktif apabila Mode 2 diaktifkan pada Pengaturan Kebijakan.',
      };
    }

    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const todayDate = new Date(todayStr);

    const activeOrg = (this.prisma as any).organizationalAssignment?.findFirst
      ? await (this.prisma as any).organizationalAssignment.findFirst({
          where: {
            userId,
            effectiveDate: { lte: todayDate },
            OR: [{ endDate: null }, { endDate: { gte: todayDate } }],
          },
          orderBy: { effectiveDate: 'desc' },
          select: { function: true, jobTitle: true },
        })
      : null;

    let blockerContext: string | null = null;
    if (dto.blockerId && (this.prisma as any).blockerTicket?.findUnique) {
      const blk = await (this.prisma as any).blockerTicket.findUnique({
        where: { id: dto.blockerId },
        select: { type: true, severity: true, description: true },
      });
      if (blk) {
        blockerContext = `Severity ${blk.severity}, Kategori ${blk.type}: ${String(blk.description || '').slice(0, 160)}`;
      }
    }

    const evalResult = await this.evaluateTaskWeight({
      userId,
      workDateStr: todayStr,
      division: activeOrg?.function || getDefaultFallbackDivisionCode(),
      jobTitle: activeOrg?.jobTitle || 'Staf',
      taskText: dto.taskText,
      projectCode: dto.projectCode || null,
      blockerContext,
      sourceStage: dto.sourceStage || 'FORM_DRAFT',
      enforceUserQuota: true,
    });

    if (!evalResult.ok) {
      return {
        available: false,
        status: evalResult.status,
        message: evalResult.message,
      };
    }

    return {
      available: true,
      status: evalResult.status,
      recommendedWeight: evalResult.recommendedWeight,
      confidence: evalResult.confidence,
      reason: evalResult.reason,
      fromCache: evalResult.fromCache,
      latencyMs: evalResult.latencyMs,
      confidenceThreshold: Number(pointCfg.aiConfidenceThreshold ?? 75),
    };
  }

  /**
   * Mesin terpusat evaluasi bobot AI:
   * - Cek sakelar aktif, dekripsi aman, & circuit breaker
   * - Muat contoh divisi aktif + hitung versi contoh (invalidasi cache otomatis saat contoh berubah)
   * - Cek cache 24 jam (0 panggilan API luar saat cocok)
   * - Cek kuota harian karyawan & global perusahaan
   * - Panggil adapter sesuai merek AI, catat hasil, dan kelola circuit breaker + notifikasi gangguan
   */
  async evaluateTaskWeight(params: EvaluateTaskWeightParams): Promise<EvaluateTaskWeightResult> {
    const now = this.clockService.now();
    const pointCfg = await this.resolvePointSystemPolicy();
    const cfg = (this.prisma as any).aiProviderConfig?.findUnique
      ? await (this.prisma as any).aiProviderConfig.findUnique({
          where: { singletonKey: 'DEFAULT' },
        })
      : null;

    if (!cfg || !cfg.encryptedApiKey || !cfg.baseUrl || !cfg.modelName) {
      return {
        ok: false,
        status: AiEvaluationStatus.FALLBACK_UNCONFIGURED,
        message: 'Layanan AI belum dikonfigurasi. Tugas akan diperiksa atasan seperti biasa.',
        fromCache: false,
        latencyMs: 0,
      };
    }

    if (!cfg.isEnabled) {
      return {
        ok: false,
        status: AiEvaluationStatus.FALLBACK_DISABLED,
        message: 'Layanan AI sedang dinonaktifkan sementara. Tugas akan diperiksa atasan.',
        fromCache: false,
        latencyMs: 0,
      };
    }

    if (this.isCircuitOpen(cfg, now)) {
      return {
        ok: false,
        status: AiEvaluationStatus.FALLBACK_CIRCUIT_OPEN,
        message: 'Layanan AI sedang jeda sementara karena gangguan. Pemilihan manual tetap berjalan normal.',
        fromCache: false,
        latencyMs: 0,
      };
    }

    const decrypted = decryptAiApiKey(cfg.encryptedApiKey);
    if (!decrypted.ok) {
      if (
        decrypted.code === 'ENCRYPTION_KEY_MISMATCH' &&
        (this.prisma as any).aiProviderConfig?.update
      ) {
        await (this.prisma as any).aiProviderConfig
          .update({
            where: { id: cfg.id },
            data: {
              lastTestStatus: 'NEEDS_REKEY',
              lastTestMessage: decrypted.message.slice(0, 300),
            },
          })
          .catch(() => null);
      }
      return {
        ok: false,
        status: AiEvaluationStatus.FALLBACK_UNCONFIGURED,
        message: 'Kunci API layanan AI tidak dapat dibaca. Tugas akan diperiksa atasan.',
        fromCache: false,
        latencyMs: 0,
      };
    }

    const urlCheck = await validateAiEndpointUrl(cfg.baseUrl);
    if (!urlCheck.ok) {
      return {
        ok: false,
        status: AiEvaluationStatus.FALLBACK_PROVIDER_ERROR,
        message: 'Alamat URL layanan AI tidak memenuhi syarat keamanan.',
        fromCache: false,
        latencyMs: 0,
      };
    }

    const examples = (this.prisma as any).workWeightExample?.findMany
      ? await (this.prisma as any).workWeightExample.findMany({
          where: { function: params.division, isActive: true },
          orderBy: [{ weight: 'asc' }, { sortOrder: 'asc' }],
          select: {
            id: true,
            weight: true,
            exampleText: true,
            roleTitleScope: true,
            updatedAt: true,
          },
        })
      : [];

    const maxExampleUpdatedMs = (examples || []).reduce((max: number, ex: any) => {
      const ms = ex?.updatedAt ? new Date(ex.updatedAt).getTime() : 0;
      return ms > max ? ms : max;
    }, 0);
    const examplesVersion = `${maxExampleUpdatedMs}|${(examples || []).length}`;

    const builtPrompt = buildAiWeightPrompt({
      divisionLabel: formatCanonicalDivisionLabel(params.division),
      jobTitle: params.jobTitle,
      taskText: params.taskText,
      projectCode: params.projectCode,
      blockerContext: params.blockerContext,
      examples: examples || [],
    });

    const inputHash = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          division: params.division,
          jobTitle: String(params.jobTitle || '')
            .trim()
            .toLowerCase(),
          task: builtPrompt.sanitizedTaskText.toLowerCase(),
          projectCode: params.projectCode || '',
          blockerContext: params.blockerContext || '',
          adapterType: cfg.adapterType,
          modelName: cfg.modelName,
          examplesVersion,
        }),
        'utf8',
      )
      .digest('hex');

    const workDateObj = new Date(params.workDateStr);
    const cacheTtlHours = Math.max(1, Math.min(72, Number(pointCfg.aiCacheTtlHours ?? 24)));
    const expiresAt = new Date(now.getTime() + cacheTtlHours * 60 * 60 * 1000);

    // 1. Cek Cache 24 jam (0 panggilan API luar, tidak memotong kuota)
    const cached = (this.prisma as any).aiWeightEvaluation?.findFirst
      ? await (this.prisma as any).aiWeightEvaluation.findFirst({
          where: {
            inputHash,
            status: AiEvaluationStatus.OK,
            expiresAt: { gt: now },
          },
          orderBy: { createdAt: 'desc' },
        })
      : null;

    if (cached && cached.recommendedWeight) {
      let evaluationId: string | null = cached.id || null;
      if (params.entityType && params.entityId && (this.prisma as any).aiWeightEvaluation?.create) {
        const linked = await (this.prisma as any).aiWeightEvaluation
          .create({
            data: {
              inputHash,
              userId: params.userId,
              workDate: workDateObj,
              division: params.division,
              jobTitle: params.jobTitle ? String(params.jobTitle).slice(0, 120) : null,
              sourceStage: params.sourceStage,
              providerPreset: cfg.presetCode || 'CUSTOM',
              modelName: cfg.modelName,
              examplesVersion,
              recommendedWeight: cached.recommendedWeight,
              confidence: cached.confidence,
              reason: cached.reason,
              analysisJson: cached.analysisJson,
              status: AiEvaluationStatus.OK,
              latencyMs: 0,
              fromCache: true,
              entityType: params.entityType,
              entityId: params.entityId,
              employeeChosenWeight: params.employeeChosenWeight || null,
              expiresAt: cached.expiresAt || expiresAt,
            },
            select: { id: true },
          })
          .catch(() => null);
        if (linked?.id) evaluationId = linked.id;
      }

      return {
        ok: true,
        status: AiEvaluationStatus.OK,
        recommendedWeight: cached.recommendedWeight,
        confidence: Number(cached.confidence ?? 0),
        reason: String(cached.reason || ''),
        fromCache: true,
        latencyMs: 0,
        modelName: cfg.modelName,
        evaluationId,
      };
    }

    // 2. Cek Kuota Global Harian & Kuota Per Karyawan (hanya untuk panggilan baru non-cache)
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const todayDate = new Date(todayStr);

    if ((this.prisma as any).aiWeightEvaluation?.count) {
      const globalUsedToday = await (this.prisma as any).aiWeightEvaluation.count({
        where: {
          workDate: todayDate,
          fromCache: false,
          status: AiEvaluationStatus.OK,
        },
      });
      if (globalUsedToday >= Number(cfg.dailyGlobalQuota ?? 500)) {
        return {
          ok: false,
          status: AiEvaluationStatus.FALLBACK_QUOTA_EXCEEDED,
          message:
            'Batas panggilan layanan AI harian perusahaan sudah tercapai. Pemilihan manual tetap berjalan normal.',
          fromCache: false,
          latencyMs: 0,
        };
      }

      if (params.enforceUserQuota) {
        const userDailyLimit = Math.max(5, Math.min(50, Number(pointCfg.aiDailyUserLimit ?? 15)));
        const userUsedToday = await (this.prisma as any).aiWeightEvaluation.count({
          where: {
            userId: params.userId,
            workDate: todayDate,
            fromCache: false,
            sourceStage: { in: DRAFT_SOURCE_STAGES },
          },
        });
        if (userUsedToday >= userDailyLimit) {
          return {
            ok: false,
            status: AiEvaluationStatus.FALLBACK_QUOTA_EXCEEDED,
            message: `Batas permintaan saran AI harian (${userDailyLimit} kali/hari) sudah tercapai. Anda tetap dapat memilih bobot secara manual.`,
            fromCache: false,
            latencyMs: 0,
          };
        }
      }
    }

    // 3. Panggil Adapter AI (dengan 1x coba ulang singkat khusus gangguan sementara HTTP 429/502/503/504)
    const adapter = this.resolveAdapter(cfg.adapterType);
    const invokePayload = {
      baseUrl: urlCheck.normalizedUrl,
      modelName: cfg.modelName,
      apiKey: decrypted.apiKey,
      timeoutMs: Math.max(2000, Math.min(25000, Number(cfg.timeoutMs ?? 8000))),
      useStrictJsonMode: Boolean(cfg.useStrictJsonMode),
      useZeroTemperature: Boolean(cfg.useZeroTemperature),
      systemPrompt: builtPrompt.systemPrompt,
      userPrompt: builtPrompt.userPrompt,
    };
    let invokeRes = await adapter.invoke(invokePayload);
    if (!invokeRes.ok && isTransientProviderHttpError(invokeRes)) {
      await pauseTransientRetry(TRANSIENT_RETRY_DELAY_MS);
      invokeRes = await adapter.invoke(invokePayload);
    }

    if (invokeRes.ok) {
      if (cfg.consecutiveFailures > 0 || cfg.circuitOpenUntil) {
        await (this.prisma as any).aiProviderConfig
          ?.update({
            where: { id: cfg.id },
            data: { consecutiveFailures: 0, circuitOpenUntil: null },
          })
          .catch(() => null);
      }

      const saved = (this.prisma as any).aiWeightEvaluation?.create
        ? await (this.prisma as any).aiWeightEvaluation
            .create({
              data: {
                inputHash,
                userId: params.userId,
                workDate: workDateObj,
                division: params.division,
                jobTitle: params.jobTitle ? String(params.jobTitle).slice(0, 120) : null,
                sourceStage: params.sourceStage,
                providerPreset: cfg.presetCode || 'CUSTOM',
                modelName: cfg.modelName,
                examplesVersion,
                recommendedWeight: invokeRes.data.recommendedWeight,
                confidence: invokeRes.data.confidence,
                reason: invokeRes.data.reason,
                analysisJson: invokeRes.data.analysis as any,
                status: AiEvaluationStatus.OK,
                latencyMs: invokeRes.latencyMs,
                fromCache: false,
                entityType: params.entityType || null,
                entityId: params.entityId || null,
                employeeChosenWeight: params.employeeChosenWeight || null,
                expiresAt,
              },
              select: { id: true },
            })
            .catch(() => null)
        : null;

      return {
        ok: true,
        status: AiEvaluationStatus.OK,
        recommendedWeight: invokeRes.data.recommendedWeight,
        confidence: invokeRes.data.confidence,
        reason: invokeRes.data.reason,
        fromCache: false,
        latencyMs: invokeRes.latencyMs,
        modelName: cfg.modelName,
        evaluationId: saved?.id || null,
      };
    }

    // 4. Penanganan Kegagalan + Circuit Breaker (5x gagal beruntun -> jeda 10 menit + 1 notifikasi)
    const nextFailures = Number(cfg.consecutiveFailures || 0) + 1;
    const shouldOpenCircuit = nextFailures >= CIRCUIT_BREAKER_THRESHOLD;
    const newCircuitOpenUntil = shouldOpenCircuit
      ? new Date(now.getTime() + CIRCUIT_OPEN_DURATION_MS)
      : cfg.circuitOpenUntil;

    const shouldSendAlert =
      shouldOpenCircuit &&
      (!cfg.lastCircuitAlertAt ||
        now.getTime() - new Date(cfg.lastCircuitAlertAt).getTime() >= CIRCUIT_ALERT_COOLDOWN_MS);

    if ((this.prisma as any).aiProviderConfig?.update) {
      await (this.prisma as any).aiProviderConfig
        .update({
          where: { id: cfg.id },
          data: {
            consecutiveFailures: nextFailures,
            circuitOpenUntil: newCircuitOpenUntil,
            ...(shouldSendAlert ? { lastCircuitAlertAt: now } : {}),
          },
        })
        .catch(() => null);
    }

    if (shouldSendAlert) {
      await this.notifyAdminsAboutCircuitOpen(cfg.presetCode || 'AI', cfg.modelName, invokeRes.errorSummary);
    }

    if ((this.prisma as any).aiWeightEvaluation?.create) {
      await (this.prisma as any).aiWeightEvaluation
        .create({
          data: {
            inputHash,
            userId: params.userId,
            workDate: workDateObj,
            division: params.division,
            jobTitle: params.jobTitle ? String(params.jobTitle).slice(0, 120) : null,
            sourceStage: params.sourceStage,
            providerPreset: cfg.presetCode || 'CUSTOM',
            modelName: cfg.modelName,
            examplesVersion,
            status: invokeRes.status as AiEvaluationStatus,
            latencyMs: invokeRes.latencyMs,
            fromCache: false,
            entityType: params.entityType || null,
            entityId: params.entityId || null,
            employeeChosenWeight: params.employeeChosenWeight || null,
            expiresAt: now,
          },
        })
        .catch(() => null);
    }

    return {
      ok: false,
      status: invokeRes.status as AiEvaluationStatus,
      message: `${invokeRes.errorSummary} Pemilihan manual tetap berjalan normal.`,
      fromCache: false,
      latencyMs: invokeRes.latencyMs,
    };
  }

  private async notifyAdminsAboutCircuitOpen(
    providerLabel: string,
    modelName: string,
    errorSummary: string,
  ): Promise<void> {
    if (!(this.prisma as any).organizationalAssignment?.findMany || !(this.prisma as any).notification?.createMany) {
      return;
    }
    try {
      const todayDate = new Date(this.clockService.todayString('Asia/Jakarta'));
      const admins = await (this.prisma as any).organizationalAssignment.findMany({
        where: {
          role: { in: [CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT] },
          effectiveDate: { lte: todayDate },
          OR: [{ endDate: null }, { endDate: { gte: todayDate } }],
          user: { status: UserStatus.ACTIVE },
        },
        select: { userId: true },
        distinct: ['userId'],
      });

      const recipientIds: string[] = (admins || []).map((a: any) => a.userId).filter(Boolean);
      if (recipientIds.length === 0) return;

      const sentAt = this.clockService.now();
      const alertTitle = 'Gangguan Layanan AI — Beralih Sementara ke Pemeriksaan Atasan';
      const alertMessage = `Layanan AI (${providerLabel} · ${modelName}) gagal merespons 5 kali beruntun (${errorSummary}). WorkPulse otomatis beralih sementara ke Mode 1 selama 10 menit agar pengiriman laporan karyawan tetap lancar.`;
      await (this.prisma as any).notification.createMany({
        data: recipientIds.map((uid) => ({
          recipientUserId: uid,
          channel: NotificationChannel.IN_APP_CENTER,
          status: NotificationStatus.SENT,
          triggerType: 'AI_SERVICE_CIRCUIT_OPEN',
          title: alertTitle,
          message: alertMessage,
          actionUrl: '/admin/ai-settings',
          sentAt,
        })),
      });
      this.outboundNotificationService?.dispatchOperationalEventAsync({
        triggerType: 'AI_SERVICE_CIRCUIT_OPEN',
        recipientUserIds: recipientIds,
        title: alertTitle,
        message: alertMessage,
        actionUrl: '/admin/ai-settings',
        actionLabel: 'Buka Pengaturan Layanan AI',
      });
    } catch {
      // Jangan pernah menggagalkan alur kerja utama karyawan bila notifikasi gagal dikirim
    }
  }

  /**
   * Memperbarui catatan kesesuaian AI vs keputusan akhir atasan
   * (dipanggil dari PointReviewsService maupun TeamPointsRecapService revisi pasca-persetujuan).
   */
  async recordManagerFinalDecision(params: {
    entityType: 'commitments' | 'additional_works' | 'overtime_reports';
    entityId: string;
    managerFinalWeight: WorkWeight;
  }): Promise<void> {
    if (
      !(this.prisma as any).aiWeightEvaluation?.findFirst ||
      !(this.prisma as any).aiWeightEvaluation?.update
    ) {
      return;
    }
    try {
      const latest = await (this.prisma as any).aiWeightEvaluation.findFirst({
        where: {
          entityType: params.entityType,
          entityId: params.entityId,
          status: AiEvaluationStatus.OK,
          recommendedWeight: { not: null },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, recommendedWeight: true },
      });
      if (!latest?.id) return;

      await (this.prisma as any).aiWeightEvaluation.update({
        where: { id: latest.id },
        data: {
          managerFinalWeight: params.managerFinalWeight,
          matchedManagerDecision: latest.recommendedWeight === params.managerFinalWeight,
        },
      });
    } catch {
      // Jangan gagalkan keputusan atasan bila pencatatan statistik AI gagal
    }
  }
}
