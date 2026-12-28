import { AiAdapterType, CanonicalFunction, WorkWeight } from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiConfigService } from './ai-config.service';
import { encryptAiApiKey } from '../utils/ai-secret-crypto.util';
import * as urlGuard from '../utils/ai-url-guard.util';

describe('AiConfigService (Siklus 4.3)', () => {
  const ENV_KEY_A = '1111111111111111111111111111111111111111111111111111111111111111';
  const ENV_KEY_B = '2222222222222222222222222222222222222222222222222222222222222222';
  const origEnvKey = process.env.AI_CONFIG_ENCRYPTION_KEY;

  let prisma: any;
  let clock: any;
  let policy: any;
  let recService: any;
  let mockAdapter: any;
  let service: AiConfigService;

  beforeEach(() => {
    process.env.AI_CONFIG_ENCRYPTION_KEY = ENV_KEY_A;
    vi.spyOn(urlGuard, 'validateAiEndpointUrl').mockResolvedValue({
      ok: true,
      normalizedUrl: 'https://api.deepseek.com/v1',
      hostname: 'api.deepseek.com',
    });

    prisma = {
      aiProviderConfig: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert: vi.fn().mockImplementation(async ({ create }: any) => ({
          id: 'cfg-1',
          ...create,
          updatedAt: new Date('2026-12-28T07:00:00Z'),
        })),
        update: vi.fn().mockResolvedValue({}),
      },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
      workWeightExample: { findMany: vi.fn().mockResolvedValue([]) },
      aiWeightEvaluation: { findMany: vi.fn().mockResolvedValue([]), count: vi.fn().mockResolvedValue(0) },
    };
    clock = {
      now: vi.fn(() => new Date('2026-12-28T07:00:00Z')),
      todayString: vi.fn(() => '2026-12-28'),
    };
    policy = {
      getActivePolicy: vi.fn().mockResolvedValue({
        configurationValues: { validationMode: 'MODE_1_MANUAL' },
      }),
    };
    mockAdapter = { invoke: vi.fn() };
    recService = { resolveAdapter: vi.fn(() => mockAdapter) };

    service = new AiConfigService(prisma, clock, policy, recService);
  });

  afterEach(() => {
    process.env.AI_CONFIG_ENCRYPTION_KEY = origEnvKey;
    vi.restoreAllMocks();
  });

  it('menyimpan Kunci API terenkripsi, menampilkan tersamar (****9a2f), dan tidak pernah mencatat kunci di AuditLog', async () => {
    const encResult = encryptAiApiKey('sk-super-secret-9a2f', ENV_KEY_A);
    expect(encResult.ok).toBe(true);

    prisma.aiProviderConfig.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'cfg-1',
        presetCode: 'DEEPSEEK',
        adapterType: AiAdapterType.OPENAI_COMPATIBLE,
        baseUrl: 'https://api.deepseek.com/v1',
        modelName: 'deepseek-chat',
        encryptedApiKey: encResult.ok ? encResult.encrypted : '',
        apiKeyLast4: '9a2f',
        encryptionKeyFingerprint: encResult.ok ? encResult.fingerprint : '',
        timeoutMs: 8000,
        dailyGlobalQuota: 500,
        useStrictJsonMode: true,
        useZeroTemperature: true,
        isEnabled: true,
        consecutiveFailures: 0,
        updatedAt: new Date('2026-12-28T07:00:00Z'),
      });

    const result = await service.updateConfig('admin-1', {
      presetCode: 'DEEPSEEK',
      adapterType: AiAdapterType.OPENAI_COMPATIBLE,
      baseUrl: 'https://api.deepseek.com/v1',
      modelName: 'deepseek-chat',
      apiKey: 'sk-super-secret-9a2f',
      isEnabled: true,
    });

    expect(result.config?.maskedApiKey).toBe('****9a2f');
    expect((result.config as any)?.encryptedApiKey).toBeUndefined();

    const auditPayload = JSON.stringify(prisma.auditLog.create.mock.calls[0][0]);
    expect(auditPayload).not.toContain('sk-super-secret-9a2f');
    expect(auditPayload).not.toContain('9a2f');
  });

  it('Audit #4: menolak DELETE /api-key saat Kebijakan masih MODE_2_AI atau MODE_1_SHADOW_AI', async () => {
    policy.getActivePolicy.mockResolvedValueOnce({
      configurationValues: { validationMode: 'MODE_2_AI' },
    });
    await expect(service.deleteApiKey('admin-1')).rejects.toThrow(/Mode 1 terlebih dahulu/i);

    policy.getActivePolicy.mockResolvedValueOnce({
      configurationValues: { validationMode: 'MODE_1_SHADOW_AI' },
    });
    await expect(service.deleteApiKey('admin-1')).rejects.toThrow(/Mode 1 terlebih dahulu/i);

    policy.getActivePolicy.mockResolvedValueOnce({
      configurationValues: { validationMode: 'MODE_1_MANUAL' },
    });
    prisma.aiProviderConfig.findUnique.mockResolvedValue({ id: 'cfg-1', updatedAt: new Date() });
    await service.deleteApiKey('admin-1');
    expect(prisma.aiProviderConfig.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ encryptedApiKey: null, isEnabled: false }),
      }),
    );
  });

  it('Audit #5: menolak mengaktifkan AI saat status NEEDS_REKEY tanpa memasukkan Kunci API baru', async () => {
    const encOld = encryptAiApiKey('sk-old-key-1234', ENV_KEY_A);
    process.env.AI_CONFIG_ENCRYPTION_KEY = ENV_KEY_B; // Kunci enkripsi server berubah

    prisma.aiProviderConfig.findUnique.mockResolvedValue({
      id: 'cfg-1',
      presetCode: 'DEEPSEEK',
      adapterType: AiAdapterType.OPENAI_COMPATIBLE,
      baseUrl: 'https://api.deepseek.com/v1',
      modelName: 'deepseek-chat',
      encryptedApiKey: encOld.ok ? encOld.encrypted : '',
      apiKeyLast4: '1234',
      encryptionKeyFingerprint: encOld.ok ? encOld.fingerprint : '',
      isEnabled: false,
      updatedAt: new Date(),
    });

    await expect(
      service.updateConfig('admin-1', {
        adapterType: AiAdapterType.OPENAI_COMPATIBLE,
        baseUrl: 'https://api.deepseek.com/v1',
        modelName: 'deepseek-chat',
        isEnabled: true,
      }),
    ).rejects.toThrow(/Kunci enkripsi server telah berubah/i);
  });

  it('Uji Akurasi Leave-One-Out mengeluarkan contoh yang sedang diuji dari daftar acuan + mengecek 2 kalimat kabur', async () => {
    const enc = encryptAiApiKey('sk-test-key-7777', ENV_KEY_A);
    prisma.aiProviderConfig.findUnique.mockResolvedValue({
      id: 'cfg-1',
      adapterType: AiAdapterType.OPENAI_COMPATIBLE,
      baseUrl: 'https://api.deepseek.com/v1',
      modelName: 'deepseek-chat',
      encryptedApiKey: enc.ok ? enc.encrypted : '',
      timeoutMs: 8000,
      useStrictJsonMode: true,
      useZeroTemperature: true,
    });

    const examples = [
      { id: 'ex-low-1', weight: WorkWeight.LOW, exampleText: 'UNIK_LOW_CONTOH_A', roleTitleScope: null },
      { id: 'ex-med-1', weight: WorkWeight.MEDIUM, exampleText: 'UNIK_MED_CONTOH_B', roleTitleScope: null },
      { id: 'ex-high-1', weight: WorkWeight.HIGH, exampleText: 'UNIK_HIGH_CONTOH_C', roleTitleScope: null },
      { id: 'ex-vh-1', weight: WorkWeight.VERY_HIGH, exampleText: 'UNIK_VH_CONTOH_D', roleTitleScope: null },
    ];
    prisma.workWeightExample.findMany.mockResolvedValue(examples);

    mockAdapter.invoke.mockImplementation(async ({ userPrompt }: any) => {
      // Pastikan contoh yang sedang diuji di dalam <DATA_TUGAS_KARYAWAN> TIDAK muncul pada bagian ACUAN CONTOH
      const [refPart, taskPart] = userPrompt.split('=== DATA TUGAS YANG DINILAI');
      if (taskPart.includes('UNIK_LOW_CONTOH_A')) {
        expect(refPart).not.toContain('UNIK_LOW_CONTOH_A');
        return { ok: true, latencyMs: 120, data: { analysis: 'ok', closestExample: '-', recommendedWeight: WorkWeight.LOW, confidence: 88, reason: 'Cocok kategori Low' } };
      }
      if (taskPart.includes('UNIK_MED_CONTOH_B')) {
        expect(refPart).not.toContain('UNIK_MED_CONTOH_B');
        return { ok: true, latencyMs: 120, data: { analysis: 'ok', closestExample: '-', recommendedWeight: WorkWeight.MEDIUM, confidence: 86, reason: 'Cocok kategori Medium' } };
      }
      if (taskPart.includes('UNIK_HIGH_CONTOH_C')) {
        expect(refPart).not.toContain('UNIK_HIGH_CONTOH_C');
        return { ok: true, latencyMs: 120, data: { analysis: 'ok', closestExample: '-', recommendedWeight: WorkWeight.HIGH, confidence: 85, reason: 'Cocok kategori High' } };
      }
      if (taskPart.includes('UNIK_VH_CONTOH_D')) {
        expect(refPart).not.toContain('UNIK_VH_CONTOH_D');
        return { ok: true, latencyMs: 120, data: { analysis: 'ok', closestExample: '-', recommendedWeight: WorkWeight.VERY_HIGH, confidence: 90, reason: 'Cocok kategori Very High' } };
      }
      // 2 kalimat kabur -> confidence < 75
      return { ok: true, latencyMs: 100, data: { analysis: 'kabur', closestExample: '-', recommendedWeight: WorkWeight.LOW, confidence: 45, reason: 'Kalimat terlalu umum dan belum jelas hasil kerjanya.' } };
    });

    const report = await service.testDivisionAccuracy(CanonicalFunction.Engineering);
    expect(report.accuracyPercent).toBe(100);
    expect(report.ambiguousHandledCount).toBe(2);
    expect(report.connectionErrorCount).toBe(0);
    expect(report.testIncomplete).toBe(false);
    expect(report.meetsRecommendedThreshold).toBe(true);
    expect(prisma.aiProviderConfig.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ lastTestAccuracyPercent: 100 }),
      }),
    );
  });

  it('Uji Akurasi mencoba ulang otomatis saat HTTP 503 sementara dan menandai testIncomplete bila tetap gagal sambungan', async () => {
    const enc = encryptAiApiKey('sk-test-key-7777', ENV_KEY_A);
    prisma.aiProviderConfig.findUnique.mockResolvedValue({
      id: 'cfg-1',
      adapterType: AiAdapterType.GEMINI,
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      modelName: 'gemini-flash-lite-latest',
      encryptedApiKey: enc.ok ? enc.encrypted : '',
      timeoutMs: 8000,
      useStrictJsonMode: true,
      useZeroTemperature: true,
    });

    const examples = [
      { id: 'ex-low-1', weight: WorkWeight.LOW, exampleText: 'SAMPEL_1_RETRY_SUKSES', roleTitleScope: null },
      { id: 'ex-med-1', weight: WorkWeight.MEDIUM, exampleText: 'SAMPEL_2_GAGAL_TERUS', roleTitleScope: null },
      { id: 'ex-high-1', weight: WorkWeight.HIGH, exampleText: 'SAMPEL_3_LANGSUNG_OK', roleTitleScope: null },
      { id: 'ex-vh-1', weight: WorkWeight.VERY_HIGH, exampleText: 'SAMPEL_4_LANGSUNG_OK', roleTitleScope: null },
    ];
    prisma.workWeightExample.findMany.mockResolvedValue(examples);

    let sample1Attempts = 0;
    let sample2Attempts = 0;
    mockAdapter.invoke.mockImplementation(async ({ userPrompt }: any) => {
      const [, taskPart = ''] = userPrompt.split('=== DATA TUGAS YANG DINILAI');
      if (taskPart.includes('SAMPEL_1_RETRY_SUKSES')) {
        sample1Attempts += 1;
        if (sample1Attempts === 1) {
          return {
            ok: false,
            status: 'FALLBACK_PROVIDER_ERROR',
            httpStatus: 503,
            errorSummary: 'Server penyedia layanan AI sedang mengalami gangguan sementara (HTTP 503).',
            latencyMs: 300,
          };
        }
        return {
          ok: true,
          latencyMs: 120,
          data: { analysis: 'ok', closestExample: '-', recommendedWeight: WorkWeight.LOW, confidence: 90, reason: 'Cocok Low' },
        };
      }
      if (taskPart.includes('SAMPEL_2_GAGAL_TERUS')) {
        sample2Attempts += 1;
        return {
          ok: false,
          status: 'FALLBACK_PROVIDER_ERROR',
          httpStatus: 503,
          errorSummary: 'Server penyedia layanan AI sedang mengalami gangguan sementara (HTTP 503).',
          latencyMs: 300,
        };
      }
      if (taskPart.includes('SAMPEL_3_LANGSUNG_OK')) {
        return { ok: true, latencyMs: 100, data: { analysis: 'ok', closestExample: '-', recommendedWeight: WorkWeight.HIGH, confidence: 88, reason: 'Cocok High' } };
      }
      if (taskPart.includes('SAMPEL_4_LANGSUNG_OK')) {
        return { ok: true, latencyMs: 100, data: { analysis: 'ok', closestExample: '-', recommendedWeight: WorkWeight.VERY_HIGH, confidence: 91, reason: 'Cocok VH' } };
      }
      return { ok: true, latencyMs: 100, data: { analysis: 'kabur', closestExample: '-', recommendedWeight: WorkWeight.LOW, confidence: 40, reason: 'Kabur' } };
    });

    const report = await service.testDivisionAccuracy(CanonicalFunction.Engineering);

    // Sampel 1 dicoba ulang 1x lalu lulus; sampel 2 dicoba 1 awal + 2 retry = 3x lalu gagal sambungan
    expect(sample1Attempts).toBe(2);
    expect(sample2Attempts).toBe(3);
    expect(report.answeredExampleSamples).toBe(3);
    expect(report.matchedExampleSamples).toBe(3);
    expect(report.accuracyPercent).toBe(100);
    expect(report.connectionErrorCount).toBe(1);
    expect(report.testIncomplete).toBe(true);
    expect(report.meetsRecommendedThreshold).toBe(false);
    expect(report.samples.find((s) => s.sampleText === 'SAMPEL_2_GAGAL_TERUS')?.connectionError).toBe(true);
    // Tidak boleh menimpa lastTestAccuracyPercent dengan hasil uji yang tidak lengkap
    expect(prisma.aiProviderConfig.update).not.toHaveBeenCalled();
  });
});
