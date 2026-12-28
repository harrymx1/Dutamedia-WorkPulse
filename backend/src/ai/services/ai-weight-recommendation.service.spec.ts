import {
  AiAdapterType,
  AiEvaluationStatus,
  CanonicalFunction,
  WorkWeight,
} from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiWeightRecommendationService } from './ai-weight-recommendation.service';
import { encryptAiApiKey } from '../utils/ai-secret-crypto.util';
import * as urlGuard from '../utils/ai-url-guard.util';

describe('AiWeightRecommendationService (Siklus 4.3)', () => {
  const ENV_KEY = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const origEnvKey = process.env.AI_CONFIG_ENCRYPTION_KEY;

  let prisma: any;
  let clock: any;
  let policy: any;
  let openAiAdapter: any;
  let geminiAdapter: any;
  let anthropicAdapter: any;
  let service: AiWeightRecommendationService;
  let activeCfg: any;

  beforeEach(() => {
    process.env.AI_CONFIG_ENCRYPTION_KEY = ENV_KEY;
    vi.spyOn(urlGuard, 'validateAiEndpointUrl').mockResolvedValue({
      ok: true,
      normalizedUrl: 'https://api.openai.com/v1',
      hostname: 'api.openai.com',
    });

    const enc = encryptAiApiKey('sk-valid-key-4321', ENV_KEY);
    activeCfg = {
      id: 'cfg-1',
      presetCode: 'OPENAI',
      adapterType: AiAdapterType.OPENAI_COMPATIBLE,
      baseUrl: 'https://api.openai.com/v1',
      modelName: 'gpt-4o-mini',
      encryptedApiKey: enc.ok ? enc.encrypted : '',
      apiKeyLast4: '4321',
      encryptionKeyFingerprint: enc.ok ? enc.fingerprint : '',
      timeoutMs: 8000,
      dailyGlobalQuota: 500,
      useStrictJsonMode: true,
      useZeroTemperature: true,
      isEnabled: true,
      consecutiveFailures: 0,
      circuitOpenUntil: null,
      lastCircuitAlertAt: null,
    };

    prisma = {
      aiProviderConfig: {
        findUnique: vi.fn().mockImplementation(async () => activeCfg),
        update: vi.fn().mockImplementation(async ({ data }: any) => {
          activeCfg = { ...activeCfg, ...data };
          return activeCfg;
        }),
      },
      workWeightExample: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'ex-1',
            weight: WorkWeight.MEDIUM,
            exampleText: 'Membuat validasi formulir profil',
            roleTitleScope: null,
            updatedAt: new Date('2026-12-28T01:00:00Z'),
          },
        ]),
      },
      aiWeightEvaluation: {
        findFirst: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({ id: 'eval-1' }),
        update: vi.fn().mockResolvedValue({}),
      },
      organizationalAssignment: {
        findFirst: vi.fn().mockResolvedValue({
          function: CanonicalFunction.Engineering,
          jobTitle: 'Frontend Developer',
        }),
        findMany: vi.fn().mockResolvedValue([{ userId: 'admin-1' }, { userId: 'ceo-1' }]),
      },
      notification: { createMany: vi.fn().mockResolvedValue({ count: 2 }) },
    };

    clock = {
      now: vi.fn(() => new Date('2026-12-28T08:00:00Z')),
      todayString: vi.fn(() => '2026-12-28'),
    };
    policy = {
      getActivePolicy: vi.fn().mockResolvedValue({
        configurationValues: {
          validationMode: 'MODE_2_AI',
          aiConfidenceThreshold: 75,
          aiDailyUserLimit: 15,
          aiCacheTtlHours: 24,
        },
      }),
    };
    openAiAdapter = { adapterType: AiAdapterType.OPENAI_COMPATIBLE, invoke: vi.fn() };
    geminiAdapter = { adapterType: AiAdapterType.GEMINI, invoke: vi.fn() };
    anthropicAdapter = { adapterType: AiAdapterType.ANTHROPIC, invoke: vi.fn() };

    service = new AiWeightRecommendationService(
      prisma,
      clock,
      policy,
      openAiAdapter,
      geminiAdapter,
      anthropicAdapter,
    );
  });

  afterEach(() => {
    process.env.AI_CONFIG_ENCRYPTION_KEY = origEnvKey;
    vi.restoreAllMocks();
  });

  it('memblokir endpoint saran tombol karyawan saat Mode 1 maupun Uji Belakang Layar (Keputusan #2)', async () => {
    policy.getActivePolicy.mockResolvedValueOnce({
      configurationValues: { validationMode: 'MODE_1_SHADOW_AI' },
    });
    const res = await service.suggestWeightForUser('usr-1', {
      taskText: 'Mengerjakan validasi formulir profil pengguna',
    });
    expect(res.available).toBe(false);
    expect(res.status).toBe(AiEvaluationStatus.FALLBACK_DISABLED);
    expect(openAiAdapter.invoke).not.toHaveBeenCalled();
  });

  it('mengembalikan hasil dari Cache 24 jam dengan 0 panggilan API luar saat inputHash cocok', async () => {
    prisma.aiWeightEvaluation.findFirst.mockResolvedValueOnce({
      id: 'cached-eval-1',
      recommendedWeight: WorkWeight.MEDIUM,
      confidence: 88,
      reason: 'Cocok dengan contoh validasi formulir profil.',
      analysisJson: { complexity: 'sedang' },
      expiresAt: new Date('2026-12-29T08:00:00Z'),
    });

    const res = await service.evaluateTaskWeight({
      userId: 'usr-1',
      workDateStr: '2026-12-28',
      division: CanonicalFunction.Engineering,
      jobTitle: 'Frontend Developer',
      taskText: 'Membuat validasi formulir profil karyawan',
      sourceStage: 'MORNING_DRAFT',
      enforceUserQuota: true,
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.fromCache).toBe(true);
      expect(res.recommendedWeight).toBe(WorkWeight.MEDIUM);
    }
    expect(openAiAdapter.invoke).not.toHaveBeenCalled();
  });

  it('menolak panggilan baru secara tenang saat kuota harian karyawan atau kuota global tercapai', async () => {
    prisma.aiWeightEvaluation.count
      .mockResolvedValueOnce(10) // global ok (< 500)
      .mockResolvedValueOnce(15); // user == 15

    const res = await service.evaluateTaskWeight({
      userId: 'usr-1',
      workDateStr: '2026-12-28',
      division: CanonicalFunction.Engineering,
      taskText: 'Tugas baru untuk uji kuota harian',
      sourceStage: 'MORNING_DRAFT',
      enforceUserQuota: true,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(AiEvaluationStatus.FALLBACK_QUOTA_EXCEEDED);
    expect(openAiAdapter.invoke).not.toHaveBeenCalled();
  });

  it('membuka Circuit Breaker pada gagal ke-5 beruntun, mengirim 1 notifikasi ke Admin/Direktur, lalu melewati panggilan AI', async () => {
    activeCfg.consecutiveFailures = 4;
    openAiAdapter.invoke.mockResolvedValue({
      ok: false,
      status: 'FALLBACK_PROVIDER_ERROR',
      errorSummary: 'Server penyedia AI gangguan (HTTP 503).',
      latencyMs: 500,
    });

    const fail5 = await service.evaluateTaskWeight({
      userId: 'usr-1',
      workDateStr: '2026-12-28',
      division: CanonicalFunction.Engineering,
      taskText: 'Tugas pemicu kegagalan ke-5 beruntun',
      sourceStage: 'EOD_AUTO',
    });

    expect(fail5.ok).toBe(false);
    expect(activeCfg.consecutiveFailures).toBe(5);
    expect(activeCfg.circuitOpenUntil).toBeTruthy();
    expect(prisma.notification.createMany).toHaveBeenCalledTimes(1);
    const notifData = prisma.notification.createMany.mock.calls[0][0].data;
    expect(notifData[0].triggerType).toBe('AI_SERVICE_CIRCUIT_OPEN');
    expect(notifData[0].actionUrl).toBe('/admin/ai-settings');

    // Panggilan ke-6 langsung dilewati (0 ms, tidak memanggil adapter)
    openAiAdapter.invoke.mockClear();
    const skipped = await service.evaluateTaskWeight({
      userId: 'usr-1',
      workDateStr: '2026-12-28',
      division: CanonicalFunction.Engineering,
      taskText: 'Tugas saat circuit breaker sedang terbuka',
      sourceStage: 'EOD_AUTO',
    });
    expect(skipped.ok).toBe(false);
    if (!skipped.ok) expect(skipped.status).toBe(AiEvaluationStatus.FALLBACK_CIRCUIT_OPEN);
    expect(openAiAdapter.invoke).not.toHaveBeenCalled();
  });

  it('memperbarui managerFinalWeight dan matchedManagerDecision lewat recordManagerFinalDecision', async () => {
    prisma.aiWeightEvaluation.findFirst.mockResolvedValueOnce({
      id: 'eval-99',
      recommendedWeight: WorkWeight.MEDIUM,
    });

    await service.recordManagerFinalDecision({
      entityType: 'commitments',
      entityId: 'cmt-99',
      managerFinalWeight: WorkWeight.HIGH,
    });

    expect(prisma.aiWeightEvaluation.update).toHaveBeenCalledWith({
      where: { id: 'eval-99' },
      data: {
        managerFinalWeight: WorkWeight.HIGH,
        matchedManagerDecision: false,
      },
    });
  });

  it('mencoba ulang 1 kali saat HTTP 503 sementara dan tidak mengulang saat HTTP 401', async () => {
    openAiAdapter.invoke
      .mockResolvedValueOnce({
        ok: false,
        status: 'FALLBACK_PROVIDER_ERROR',
        httpStatus: 503,
        errorSummary: 'Server penyedia layanan AI sedang mengalami gangguan sementara (HTTP 503).',
        latencyMs: 900,
      })
      .mockResolvedValueOnce({
        ok: true,
        latencyMs: 650,
        data: {
          analysis: { complexity: 'Menengah', dependencies: '-', impact: 'Fitur' },
          closestExample: 'Validasi formulir',
          recommendedWeight: WorkWeight.MEDIUM,
          confidence: 88,
          reason: 'Pekerjaan standar pengembangan fitur.',
        },
      });

    const recovered = await service.evaluateTaskWeight({
      userId: 'usr-1',
      workDateStr: '2026-12-29',
      division: CanonicalFunction.Engineering,
      jobTitle: 'Frontend Developer',
      taskText: 'Membangun validasi tanggal pada halaman profil',
      sourceStage: 'EOD_SHADOW_EVALUATION',
    });

    expect(recovered.ok).toBe(true);
    expect(openAiAdapter.invoke).toHaveBeenCalledTimes(2);
    expect(activeCfg.consecutiveFailures).toBe(0);

    // Error permanen HTTP 401 tidak boleh dicoba ulang
    openAiAdapter.invoke.mockReset();
    openAiAdapter.invoke.mockResolvedValueOnce({
      ok: false,
      status: 'FALLBACK_PROVIDER_ERROR',
      httpStatus: 401,
      errorSummary: 'Kunci API ditolak oleh penyedia layanan AI (HTTP 401).',
      latencyMs: 250,
    });

    const authErr = await service.evaluateTaskWeight({
      userId: 'usr-1',
      workDateStr: '2026-12-29',
      division: CanonicalFunction.Engineering,
      jobTitle: 'Frontend Developer',
      taskText: 'Tugas dengan kunci API salah',
      sourceStage: 'EOD_AUTO',
    });

    expect(authErr.ok).toBe(false);
    expect(openAiAdapter.invoke).toHaveBeenCalledTimes(1);
    expect(activeCfg.consecutiveFailures).toBe(1);
  });
});
