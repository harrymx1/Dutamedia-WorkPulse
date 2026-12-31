import { HttpStatus, Injectable } from '@nestjs/common';
import {
  AiAdapterType,
  AiEvaluationStatus,
  PolicyCategory,
  WorkWeight,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { PolicyService } from '../../policy/services/policy.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  CANONICAL_POLICY_FALLBACKS,
  formatCanonicalDivisionLabel,
} from '../../policy/policy.constants';
import { getActiveDivisionCodes } from '../../organization/constants/division.defaults';
import { AI_PROVIDER_PRESETS } from '../constants/ai-provider.presets';
import {
  computeEncryptionKeyFingerprint,
  decryptAiApiKey,
  encryptAiApiKey,
  formatMaskedApiKey,
  isAiEncryptionKeyConfigured,
} from '../utils/ai-secret-crypto.util';
import { validateAiEndpointUrl } from '../utils/ai-url-guard.util';
import { buildAiWeightPrompt } from '../utils/ai-prompt-builder.util';
import { UpdateAiProviderConfigDto } from '../dto/ai-config.dto';
import { AiAdapterInvocationResult } from '../adapters/ai-provider.adapter.interface';
import { AiWeightRecommendationService } from './ai-weight-recommendation.service';

const AMBIGUOUS_TEST_CASES = [
  'Kerjakan laporan harian',
  'Lanjutkan tugas kemarin',
];

const ACCURACY_INTER_SAMPLE_DELAY_MS = 350;
const ACCURACY_RETRY_BACKOFF_MS = [1500, 3000];

const WEIGHT_RANK: Record<WorkWeight, number> = {
  [WorkWeight.LOW]: 1,
  [WorkWeight.MEDIUM]: 2,
  [WorkWeight.HIGH]: 3,
  [WorkWeight.VERY_HIGH]: 4,
};

function isTransientAccuracyError(res: AiAdapterInvocationResult): boolean {
  if (res.ok) return false;
  if (res.status === 'FALLBACK_TIMEOUT') return true;
  return (
    res.httpStatus === 429 ||
    res.httpStatus === 502 ||
    res.httpStatus === 503 ||
    res.httpStatus === 504
  );
}

async function pauseMs(ms: number): Promise<void> {
  if (ms <= 0 || process.env.VITEST) return;
  await new Promise((resolve) => setTimeout(resolve, ms));
}

@Injectable()
export class AiConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly policyService: PolicyService,
    private readonly recommendationService: AiWeightRecommendationService,
  ) {}

  private async getActiveValidationMode(): Promise<string> {
    const active = await this.policyService
      .getActivePolicy(PolicyCategory.POINT_SYSTEM, this.clockService.now())
      .catch(() => null);
    return (
      (active?.configurationValues as any)?.validationMode ||
      CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM].validationMode
    );
  }

  private detectNeedsRekey(cfg: any): boolean {
    if (!cfg?.encryptedApiKey) return false;
    if (cfg.lastTestStatus === 'NEEDS_REKEY') return true;
    const currentFp = computeEncryptionKeyFingerprint();
    if (!currentFp) return false;
    if (cfg.encryptionKeyFingerprint && cfg.encryptionKeyFingerprint !== currentFp) {
      return true;
    }
    const dec = decryptAiApiKey(cfg.encryptedApiKey);
    return !dec.ok && (dec.code === 'ENCRYPTION_KEY_MISMATCH' || dec.code === 'INVALID_CIPHERTEXT');
  }

  async getConfig() {
    const now = this.clockService.now();
    const [cfg, activeValidationMode] = await Promise.all([
      this.prisma.aiProviderConfig.findUnique({
        where: { singletonKey: 'DEFAULT' },
        include: {
          updatedBy: { select: { id: true, fullName: true } },
        },
      }),
      this.getActiveValidationMode(),
    ]);

    const encryptionReady = isAiEncryptionKeyConfigured();
    const needsRekey = this.detectNeedsRekey(cfg);
    const isCircuitOpen = Boolean(
      cfg?.circuitOpenUntil && new Date(cfg.circuitOpenUntil).getTime() > now.getTime(),
    );

    return {
      encryptionReady,
      needsRekey,
      activeValidationMode,
      presets: AI_PROVIDER_PRESETS,
      config: cfg
        ? {
            id: cfg.id,
            presetCode: cfg.presetCode,
            adapterType: cfg.adapterType,
            baseUrl: cfg.baseUrl,
            modelName: cfg.modelName,
            hasApiKey: Boolean(cfg.encryptedApiKey),
            maskedApiKey: formatMaskedApiKey(cfg.apiKeyLast4),
            timeoutMs: cfg.timeoutMs,
            dailyGlobalQuota: cfg.dailyGlobalQuota,
            useStrictJsonMode: cfg.useStrictJsonMode,
            useZeroTemperature: cfg.useZeroTemperature,
            isEnabled: cfg.isEnabled,
            lastTestStatus: needsRekey ? 'NEEDS_REKEY' : cfg.lastTestStatus,
            lastTestMessage: needsRekey
              ? 'Kunci enkripsi server telah berubah. Masukkan ulang Kunci API sebelum mengaktifkan layanan AI.'
              : cfg.lastTestMessage,
            lastTestLatencyMs: cfg.lastTestLatencyMs,
            lastTestAccuracyPercent: cfg.lastTestAccuracyPercent,
            lastTestedAt: cfg.lastTestedAt ? cfg.lastTestedAt.toISOString() : null,
            consecutiveFailures: cfg.consecutiveFailures,
            isCircuitOpen,
            circuitOpenUntil: isCircuitOpen && cfg.circuitOpenUntil ? cfg.circuitOpenUntil.toISOString() : null,
            updatedByName: cfg.updatedBy?.fullName || null,
            updatedAt: cfg.updatedAt.toISOString(),
          }
        : null,
    };
  }

  async updateConfig(
    actorUserId: string,
    dto: UpdateAiProviderConfigDto,
    auditMeta?: { ipAddress?: string; userAgent?: string },
  ) {
    const urlCheck = await validateAiEndpointUrl(dto.baseUrl);
    if (!urlCheck.ok) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: urlCheck.reason,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const existing = await this.prisma.aiProviderConfig.findUnique({
      where: { singletonKey: 'DEFAULT' },
    });

    const trimmedNewKey = String(dto.apiKey || '').trim();
    const currentlyNeedsRekey = this.detectNeedsRekey(existing);
    const nextIsEnabled = dto.isEnabled ?? existing?.isEnabled ?? false;

    // Audit #5: Tolak mengaktifkan layanan AI bila status NEEDS_REKEY dan tidak mengisi ulang Kunci API
    if (currentlyNeedsRekey && !trimmedNewKey && nextIsEnabled) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Kunci enkripsi server telah berubah. Masukkan ulang Kunci API sebelum mengaktifkan layanan AI.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    let encryptedApiKey = existing?.encryptedApiKey ?? null;
    let apiKeyLast4 = existing?.apiKeyLast4 ?? null;
    let encryptionKeyFingerprint = existing?.encryptionKeyFingerprint ?? null;
    let apiKeyChanged = false;

    if (trimmedNewKey) {
      const enc = encryptAiApiKey(trimmedNewKey);
      if (!enc.ok) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: enc.message,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      encryptedApiKey = enc.encrypted;
      apiKeyLast4 = enc.last4;
      encryptionKeyFingerprint = enc.fingerprint;
      apiKeyChanged = true;
    }

    if (nextIsEnabled && !encryptedApiKey) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Kunci API wajib diisi sebelum mengaktifkan layanan AI.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const cleanModelName = dto.modelName.trim();
    const connectionChanged =
      !existing ||
      existing.adapterType !== dto.adapterType ||
      existing.baseUrl !== urlCheck.normalizedUrl ||
      existing.modelName !== cleanModelName ||
      apiKeyChanged;

    const resetTestFields = connectionChanged
      ? {
          lastTestStatus: null,
          lastTestMessage: null,
          lastTestLatencyMs: null,
          lastTestAccuracyPercent: null,
          lastTestedAt: null,
          consecutiveFailures: 0,
          circuitOpenUntil: null,
        }
      : {};

    const saved = await this.prisma.aiProviderConfig.upsert({
      where: { singletonKey: 'DEFAULT' },
      create: {
        singletonKey: 'DEFAULT',
        presetCode: (dto.presetCode || 'CUSTOM').trim().toUpperCase(),
        adapterType: dto.adapterType,
        baseUrl: urlCheck.normalizedUrl,
        modelName: cleanModelName,
        encryptedApiKey,
        apiKeyLast4,
        encryptionKeyFingerprint,
        timeoutMs: dto.timeoutMs ?? 8000,
        dailyGlobalQuota: dto.dailyGlobalQuota ?? 500,
        useStrictJsonMode: dto.useStrictJsonMode ?? true,
        useZeroTemperature: dto.useZeroTemperature ?? true,
        isEnabled: nextIsEnabled,
        updatedByUserId: actorUserId,
      },
      update: {
        presetCode: (dto.presetCode || existing?.presetCode || 'CUSTOM').trim().toUpperCase(),
        adapterType: dto.adapterType,
        baseUrl: urlCheck.normalizedUrl,
        modelName: cleanModelName,
        encryptedApiKey,
        apiKeyLast4,
        encryptionKeyFingerprint,
        timeoutMs: dto.timeoutMs ?? existing?.timeoutMs ?? 8000,
        dailyGlobalQuota: dto.dailyGlobalQuota ?? existing?.dailyGlobalQuota ?? 500,
        useStrictJsonMode: dto.useStrictJsonMode ?? existing?.useStrictJsonMode ?? true,
        useZeroTemperature: dto.useZeroTemperature ?? existing?.useZeroTemperature ?? true,
        isEnabled: nextIsEnabled,
        updatedByUserId: actorUserId,
        ...resetTestFields,
      },
    });

    // Catat AuditLog secara aman — NOL karakter Kunci API pernah masuk ke log
    if (this.prisma.auditLog?.create) {
      await this.prisma.auditLog
        .create({
          data: {
            actorUserId,
            actionCode: 'AI_PROVIDER_CONFIG_UPDATED',
            relatedEntityType: 'ai_provider_configs',
            relatedEntityId: saved.id,
            valueBefore: existing
              ? {
                  presetCode: existing.presetCode,
                  adapterType: existing.adapterType,
                  baseUrl: existing.baseUrl,
                  modelName: existing.modelName,
                  isEnabled: existing.isEnabled,
                  timeoutMs: existing.timeoutMs,
                  dailyGlobalQuota: existing.dailyGlobalQuota,
                }
              : undefined,
            valueAfter: {
              presetCode: saved.presetCode,
              adapterType: saved.adapterType,
              baseUrl: saved.baseUrl,
              modelName: saved.modelName,
              isEnabled: saved.isEnabled,
              timeoutMs: saved.timeoutMs,
              dailyGlobalQuota: saved.dailyGlobalQuota,
              apiKeyUpdated: apiKeyChanged,
            },
            ipAddress: auditMeta?.ipAddress || null,
            userAgent: auditMeta?.userAgent || null,
          },
        })
        .catch(() => null);
    }

    return this.getConfig();
  }

  async deleteApiKey(
    actorUserId: string,
    auditMeta?: { ipAddress?: string; userAgent?: string },
  ) {
    // Audit #4: Tolak hapus Kunci API selama Kebijakan masih menggunakan Mode 2 atau Uji Belakang Layar
    const activeMode = await this.getActiveValidationMode();
    if (activeMode === 'MODE_2_AI' || activeMode === 'MODE_1_SHADOW_AI') {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Kembalikan Mode Validasi di Pengaturan Kebijakan ke Mode 1 terlebih dahulu sebelum menghapus Kunci API.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const existing = await this.prisma.aiProviderConfig.findUnique({
      where: { singletonKey: 'DEFAULT' },
    });
    if (!existing) {
      return this.getConfig();
    }

    await this.prisma.aiProviderConfig.update({
      where: { id: existing.id },
      data: {
        encryptedApiKey: null,
        apiKeyLast4: null,
        encryptionKeyFingerprint: null,
        isEnabled: false,
        lastTestStatus: null,
        lastTestMessage: null,
        lastTestLatencyMs: null,
        lastTestAccuracyPercent: null,
        lastTestedAt: null,
        consecutiveFailures: 0,
        circuitOpenUntil: null,
        updatedByUserId: actorUserId,
      },
    });

    if (this.prisma.auditLog?.create) {
      await this.prisma.auditLog
        .create({
          data: {
            actorUserId,
            actionCode: 'AI_PROVIDER_API_KEY_DELETED',
            relatedEntityType: 'ai_provider_configs',
            relatedEntityId: existing.id,
            valueAfter: { isEnabled: false, apiKeyDeleted: true },
            ipAddress: auditMeta?.ipAddress || null,
            userAgent: auditMeta?.userAgent || null,
          },
        })
        .catch(() => null);
    }

    return this.getConfig();
  }

  private async loadVerifiedRuntimeConfig() {
    const cfg = await this.prisma.aiProviderConfig.findUnique({
      where: { singletonKey: 'DEFAULT' },
    });
    if (!cfg || !cfg.encryptedApiKey || !cfg.baseUrl || !cfg.modelName) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Simpan konfigurasi penyedia AI dan Kunci API terlebih dahulu sebelum menjalankan pengujian.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const urlCheck = await validateAiEndpointUrl(cfg.baseUrl);
    if (!urlCheck.ok) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: urlCheck.reason,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const dec = decryptAiApiKey(cfg.encryptedApiKey);
    if (!dec.ok) {
      if (dec.code === 'ENCRYPTION_KEY_MISMATCH') {
        await this.prisma.aiProviderConfig.update({
          where: { id: cfg.id },
          data: { lastTestStatus: 'NEEDS_REKEY', lastTestMessage: dec.message.slice(0, 300) },
        });
      }
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: dec.message,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    return { cfg, normalizedUrl: urlCheck.normalizedUrl, apiKey: dec.apiKey };
  }

  async testConnection() {
    const { cfg, normalizedUrl, apiKey } = await this.loadVerifiedRuntimeConfig();
    const now = this.clockService.now();

    const prompt = buildAiWeightPrompt({
      divisionLabel: 'Engineering',
      jobTitle: 'Frontend Developer',
      taskText:
        'Menambahkan validasi format tanggal lahir dan pesan kesalahan pada formulir profil pengguna di aplikasi web.',
      examples: [
        { weight: WorkWeight.LOW, exampleText: 'Memperbaiki salah ketik label tombol pada halaman login' },
        { weight: WorkWeight.MEDIUM, exampleText: 'Menambahkan validasi input pada satu formulir halaman profil' },
        { weight: WorkWeight.HIGH, exampleText: 'Merancang ulang alur otorisasi multi-peran dan pengujian menyeluruh' },
        { weight: WorkWeight.VERY_HIGH, exampleText: 'Migrasi arsitektur database produksi tanpa henti layanan' },
      ],
    });

    const adapter = this.recommendationService.resolveAdapter(cfg.adapterType as AiAdapterType);
    const res = await adapter.invoke({
      baseUrl: normalizedUrl,
      modelName: cfg.modelName,
      apiKey,
      timeoutMs: cfg.timeoutMs,
      useStrictJsonMode: cfg.useStrictJsonMode,
      useZeroTemperature: cfg.useZeroTemperature,
      systemPrompt: prompt.systemPrompt,
      userPrompt: prompt.userPrompt,
    });

    if (res.ok) {
      const msg = `Koneksi dan format JSON sah (${res.latencyMs} ms). Saran uji: ${res.data.recommendedWeight} (${res.data.confidence}%).`;
      await this.prisma.aiProviderConfig.update({
        where: { id: cfg.id },
        data: {
          lastTestStatus: 'PASSED',
          lastTestMessage: msg.slice(0, 300),
          lastTestLatencyMs: res.latencyMs,
          lastTestedAt: now,
          consecutiveFailures: 0,
          circuitOpenUntil: null,
        },
      });
      return {
        passed: true,
        latencyMs: res.latencyMs,
        recommendedWeight: res.data.recommendedWeight,
        confidence: res.data.confidence,
        reason: res.data.reason,
        message: msg,
      };
    }

    await this.prisma.aiProviderConfig.update({
      where: { id: cfg.id },
      data: {
        lastTestStatus: 'FAILED',
        lastTestMessage: res.errorSummary.slice(0, 300),
        lastTestLatencyMs: res.latencyMs,
        lastTestedAt: now,
      },
    });

    return {
      passed: false,
      status: res.status,
      latencyMs: res.latencyMs,
      message: res.errorSummary,
    };
  }

  /**
   * Uji Akurasi Jujur (Leave-One-Out):
   * Mengambil maks. 2 contoh per bobot (total maks. 8 contoh divisi) + 2 kalimat kabur.
   * Setiap contoh yang sedang diuji WAJIB dikeluarkan dari daftar contoh acuan agar AI tidak menyontek.
   */
  async testDivisionAccuracy(division: string) {
    const { cfg, normalizedUrl, apiKey } = await this.loadVerifiedRuntimeConfig();
    const allExamples = await this.prisma.workWeightExample.findMany({
      where: { function: division, isActive: true },
      orderBy: [{ weight: 'asc' }, { sortOrder: 'asc' }],
      select: {
        id: true,
        weight: true,
        exampleText: true,
        roleTitleScope: true,
      },
    });

    if (allExamples.length < 4) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Divisi ${formatCanonicalDivisionLabel(division)} baru memiliki ${allExamples.length} contoh aktif. Tambahkan minimal 4 contoh di halaman Contoh Bobot Tugas sebelum menjalankan Uji Akurasi.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const pickedSamples: typeof allExamples = [];
    for (const w of [WorkWeight.LOW, WorkWeight.MEDIUM, WorkWeight.HIGH, WorkWeight.VERY_HIGH]) {
      const group = allExamples.filter((e) => e.weight === w);
      pickedSamples.push(...group.slice(0, 2));
    }

    const adapter = this.recommendationService.resolveAdapter(cfg.adapterType as AiAdapterType);
    const divisionLabel = formatCanonicalDivisionLabel(division);

    type AccuracyCase =
      | { kind: 'EXAMPLE'; id: string; text: string; expectedWeight: WorkWeight; roleTitleScope?: string | null }
      | { kind: 'AMBIGUOUS'; text: string };

    const cases: AccuracyCase[] = [
      ...pickedSamples.map((s) => ({
        kind: 'EXAMPLE' as const,
        id: s.id,
        text: s.exampleText,
        expectedWeight: s.weight,
        roleTitleScope: s.roleTitleScope,
      })),
      ...AMBIGUOUS_TEST_CASES.map((text) => ({ kind: 'AMBIGUOUS' as const, text })),
    ];

    // Jalankan berurutan dengan jeda ringan + coba ulang terbatas untuk HTTP 429/503/timeout
    // agar ramah batas permintaan penyedia AI jalur gratis maupun berbayar
    const results: Array<{
      kind: 'EXAMPLE' | 'AMBIGUOUS';
      sampleText: string;
      expectedWeight: WorkWeight | null;
      recommendedWeight: WorkWeight | null;
      confidence: number | null;
      reason: string;
      latencyMs: number;
      passed: boolean;
      connectionError: boolean;
    }> = [];

    for (let i = 0; i < cases.length; i++) {
      if (i > 0) {
        await pauseMs(ACCURACY_INTER_SAMPLE_DELAY_MS);
      }

      const tc = cases[i];
      // LEAVE-ONE-OUT: keluarkan contoh yang sedang diuji dari daftar referensi!
      const referenceExamples =
        tc.kind === 'EXAMPLE' ? allExamples.filter((ex) => ex.id !== tc.id) : allExamples;

      const prompt = buildAiWeightPrompt({
        divisionLabel,
        jobTitle: tc.kind === 'EXAMPLE' ? tc.roleTitleScope || 'Staf' : 'Staf',
        taskText: tc.text,
        examples: referenceExamples,
      });

      let res: AiAdapterInvocationResult = await adapter.invoke({
        baseUrl: normalizedUrl,
        modelName: cfg.modelName,
        apiKey,
        timeoutMs: cfg.timeoutMs,
        useStrictJsonMode: cfg.useStrictJsonMode,
        useZeroTemperature: cfg.useZeroTemperature,
        systemPrompt: prompt.systemPrompt,
        userPrompt: prompt.userPrompt,
      });

      for (
        let retryIdx = 0;
        !res.ok && isTransientAccuracyError(res) && retryIdx < ACCURACY_RETRY_BACKOFF_MS.length;
        retryIdx++
      ) {
        await pauseMs(ACCURACY_RETRY_BACKOFF_MS[retryIdx]);
        res = await adapter.invoke({
          baseUrl: normalizedUrl,
          modelName: cfg.modelName,
          apiKey,
          timeoutMs: cfg.timeoutMs,
          useStrictJsonMode: cfg.useStrictJsonMode,
          useZeroTemperature: cfg.useZeroTemperature,
          systemPrompt: prompt.systemPrompt,
          userPrompt: prompt.userPrompt,
        });
      }

      if (!res.ok) {
        results.push({
          kind: tc.kind,
          sampleText: tc.text,
          expectedWeight: tc.kind === 'EXAMPLE' ? tc.expectedWeight : null,
          recommendedWeight: null,
          confidence: null,
          reason: res.errorSummary,
          latencyMs: res.latencyMs,
          passed: false,
          connectionError: true,
        });
        continue;
      }

      const passed =
        tc.kind === 'EXAMPLE'
          ? res.data.recommendedWeight === tc.expectedWeight
          : res.data.confidence < 75;

      results.push({
        kind: tc.kind,
        sampleText: tc.text,
        expectedWeight: tc.kind === 'EXAMPLE' ? tc.expectedWeight : null,
        recommendedWeight: res.data.recommendedWeight,
        confidence: res.data.confidence,
        reason: res.data.reason,
        latencyMs: res.latencyMs,
        passed,
        connectionError: false,
      });
    }

    const exampleResults = results.filter((r) => r.kind === 'EXAMPLE');
    const ambiguousResults = results.filter((r) => r.kind === 'AMBIGUOUS');
    const answeredExampleResults = exampleResults.filter((r) => !r.connectionError);
    const answeredAmbiguousResults = ambiguousResults.filter((r) => !r.connectionError);
    const connectionErrorCount = results.filter((r) => r.connectionError).length;
    const matchedExamples = exampleResults.filter((r) => r.passed).length;
    const ambiguousHandledCount = ambiguousResults.filter((r) => r.passed).length;

    // Hitung akurasi dari sampel yang benar-benar terjawab agar gangguan sambungan tidak disalahartikan sebagai salah tebak
    const accuracyPercent =
      answeredExampleResults.length > 0
        ? Math.round((matchedExamples / answeredExampleResults.length) * 100)
        : 0;
    const avgLatencyMs =
      results.length > 0
        ? Math.round(results.reduce((acc, r) => acc + r.latencyMs, 0) / results.length)
        : 0;

    const testIncomplete = connectionErrorCount > 0;
    const meetsRecommendedThreshold =
      !testIncomplete &&
      accuracyPercent >= 80 &&
      ambiguousHandledCount === ambiguousResults.length;

    // Hanya perbarui catatan akurasi terakhir bila seluruh sampel selesai tanpa gangguan sambungan
    if (!testIncomplete) {
      await this.prisma.aiProviderConfig.update({
        where: { id: cfg.id },
        data: {
          lastTestAccuracyPercent: accuracyPercent,
          lastTestedAt: this.clockService.now(),
        },
      });
    }

    return {
      division,
      divisionLabel,
      totalExampleSamples: exampleResults.length,
      answeredExampleSamples: answeredExampleResults.length,
      matchedExampleSamples: matchedExamples,
      accuracyPercent,
      totalAmbiguousSamples: ambiguousResults.length,
      answeredAmbiguousSamples: answeredAmbiguousResults.length,
      ambiguousHandledCount,
      connectionErrorCount,
      testIncomplete,
      avgLatencyMs,
      meetsRecommendedThreshold,
      samples: results,
    };
  }

  async getStats(periodMonthParam?: string) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const periodMonth =
      periodMonthParam && /^\d{4}-\d{2}$/.test(periodMonthParam.trim())
        ? periodMonthParam.trim()
        : todayStr.slice(0, 7);

    const [yearStr, monthStr] = periodMonth.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const monthStart = new Date(Date.UTC(year, month - 1, 1));
    const monthEnd = new Date(Date.UTC(year, month, 0));
    const todayDate = new Date(todayStr);

    const [cfg, activeValidationMode, examples, evalsMonth, todayNonCacheCalls] = await Promise.all([
      this.prisma.aiProviderConfig.findUnique({ where: { singletonKey: 'DEFAULT' } }),
      this.getActiveValidationMode(),
      this.prisma.workWeightExample.findMany({
        where: { isActive: true },
        select: { function: true, weight: true },
      }),
      this.prisma.aiWeightEvaluation.findMany({
        where: { workDate: { gte: monthStart, lte: monthEnd } },
        select: {
          division: true,
          status: true,
          fromCache: true,
          recommendedWeight: true,
          managerFinalWeight: true,
          matchedManagerDecision: true,
        },
      }),
      this.prisma.aiWeightEvaluation.count({
        where: {
          workDate: todayDate,
          fromCache: false,
          status: AiEvaluationStatus.OK,
        },
      }),
    ]);

    // 1. Kesiapan Contoh per Divisi (dinamis sesuai daftar divisi resmi aktif di database)
    if ((this.prisma as any).organizationDivision?.findMany) {
      const dbDivs = await (this.prisma as any).organizationDivision.findMany({
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      });
      if (Array.isArray(dbDivs) && dbDivs.length > 0) {
        const { syncDynamicDivisionRegistry } = await import(
          '../../organization/constants/division.defaults'
        );
        syncDynamicDivisionRegistry(dbDivs);
      }
    }
    const divisionReadiness = getActiveDivisionCodes().map((fnKey) => {
      const rows = examples.filter((e) => e.function === fnKey);
      const counts = {
        LOW: rows.filter((r) => r.weight === WorkWeight.LOW).length,
        MEDIUM: rows.filter((r) => r.weight === WorkWeight.MEDIUM).length,
        HIGH: rows.filter((r) => r.weight === WorkWeight.HIGH).length,
        VERY_HIGH: rows.filter((r) => r.weight === WorkWeight.VERY_HIGH).length,
      };
      const totalCount = rows.length;
      const isReady =
        counts.LOW >= 3 && counts.MEDIUM >= 3 && counts.HIGH >= 3 && counts.VERY_HIGH >= 3;
      return {
        division: fnKey,
        divisionLabel: formatCanonicalDivisionLabel(fnKey),
        counts,
        totalCount,
        isReady,
      };
    });

    // 2. Pemakaian Kuota & Cache
    const monthNonCacheCalls = evalsMonth.filter(
      (e) => !e.fromCache && e.status === AiEvaluationStatus.OK,
    ).length;
    const monthCacheHits = evalsMonth.filter(
      (e) => e.fromCache && e.status === AiEvaluationStatus.OK,
    ).length;
    const monthFallbacks = evalsMonth.filter((e) => e.status !== AiEvaluationStatus.OK).length;
    const totalOkMonth = monthNonCacheCalls + monthCacheHits;
    const cacheHitRatePercent =
      totalOkMonth > 0 ? Math.round((monthCacheHits / totalOkMonth) * 100) : 0;

    // 3. Statistik Akurasi Nyata AI vs Keputusan Atasan
    const compared = evalsMonth.filter(
      (e) => e.status === AiEvaluationStatus.OK && e.recommendedWeight && e.managerFinalWeight,
    );
    const exactMatchCount = compared.filter((e) => e.matchedManagerDecision === true).length;
    const aiLowerCount = compared.filter(
      (e) =>
        WEIGHT_RANK[e.recommendedWeight as WorkWeight] <
        WEIGHT_RANK[e.managerFinalWeight as WorkWeight],
    ).length;
    const aiHigherCount = compared.filter(
      (e) =>
        WEIGHT_RANK[e.recommendedWeight as WorkWeight] >
        WEIGHT_RANK[e.managerFinalWeight as WorkWeight],
    ).length;

    const byDivisionMap = new Map<
      string,
      { division: string; divisionLabel: string; total: number; exactMatch: number; aiLower: number; aiHigher: number }
    >();
    for (const row of compared) {
      const key = row.division;
      const cur = byDivisionMap.get(key) || {
        division: key,
        divisionLabel: formatCanonicalDivisionLabel(key),
        total: 0,
        exactMatch: 0,
        aiLower: 0,
        aiHigher: 0,
      };
      cur.total++;
      if (row.matchedManagerDecision) cur.exactMatch++;
      else if (
        WEIGHT_RANK[row.recommendedWeight as WorkWeight] <
        WEIGHT_RANK[row.managerFinalWeight as WorkWeight]
      ) {
        cur.aiLower++;
      } else {
        cur.aiHigher++;
      }
      byDivisionMap.set(key, cur);
    }

    const byDivision = Array.from(byDivisionMap.values())
      .map((d) => ({
        ...d,
        exactMatchPercent: d.total > 0 ? Math.round((d.exactMatch / d.total) * 100) : 0,
      }))
      .sort((a, b) => a.divisionLabel.localeCompare(b.divisionLabel));

    return {
      periodMonth,
      activeValidationMode,
      divisionReadiness: {
        readyDivisionsCount: divisionReadiness.filter((d) => d.isReady).length,
        totalDivisionsCount: divisionReadiness.length,
        items: divisionReadiness,
      },
      quotaUsage: {
        todayCalls: todayNonCacheCalls,
        dailyGlobalQuota: cfg?.dailyGlobalQuota ?? 500,
        monthCalls: monthNonCacheCalls,
        monthCacheHits,
        cacheHitRatePercent,
        monthFallbacks,
      },
      accuracyStats: {
        totalCompared: compared.length,
        exactMatchCount,
        exactMatchPercent:
          compared.length > 0 ? Math.round((exactMatchCount / compared.length) * 100) : null,
        aiLowerCount,
        aiHigherCount,
        byDivision,
      },
    };
  }
}
