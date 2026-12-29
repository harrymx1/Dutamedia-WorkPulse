import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import AiSettingsView from './AiSettingsView.vue';
import { apiClient } from '../../api/client';

vi.mock('../../api/client', () => ({
  apiClient: vi.fn(),
}));

const mockedApi = vi.mocked(apiClient);

const sampleConfigPayload = {
  encryptionReady: true,
  needsRekey: false,
  activeValidationMode: 'MODE_1_SHADOW_AI',
  presets: [
    {
      code: 'GEMINI',
      label: 'Google Gemini (AI Studio)',
      adapterType: 'GEMINI',
      defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      defaultModelName: 'gemini-flash-lite-latest',
      supportsStrictJsonMode: true,
      supportsZeroTemperature: true,
      recommendedNote: 'Cepat dan ekonomis.',
    },
    {
      code: 'DEEPSEEK',
      label: 'DeepSeek API',
      adapterType: 'OPENAI_COMPATIBLE',
      defaultBaseUrl: 'https://api.deepseek.com/v1',
      defaultModelName: 'deepseek-chat',
      supportsStrictJsonMode: true,
      supportsZeroTemperature: true,
      recommendedNote: 'Kompatibel OpenAI.',
    },
    {
      code: 'CUSTOM',
      label: 'Penyedia Kustom / Server Lokal',
      adapterType: 'OPENAI_COMPATIBLE',
      defaultBaseUrl: '',
      defaultModelName: '',
      supportsStrictJsonMode: true,
      supportsZeroTemperature: true,
      recommendedNote: 'Untuk server internal atau penyedia OpenAI-Compatible lain.',
    },
  ],
  config: {
    id: 'cfg-1',
    presetCode: 'GEMINI',
    adapterType: 'GEMINI',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    modelName: 'gemini-flash-lite-latest',
    hasApiKey: true,
    maskedApiKey: '****1234',
    timeoutMs: 8000,
    dailyGlobalQuota: 500,
    useStrictJsonMode: true,
    useZeroTemperature: true,
    isEnabled: true,
    lastTestStatus: 'PASSED',
    lastTestMessage: 'Koneksi sah.',
    lastTestLatencyMs: 420,
    lastTestAccuracyPercent: 88,
    lastTestedAt: '2026-12-28T07:00:00Z',
    consecutiveFailures: 0,
    isCircuitOpen: false,
    circuitOpenUntil: null,
    updatedByName: 'Admin',
    updatedAt: '2026-12-28T07:00:00Z',
  },
};

const sampleStatsPayload = {
  periodMonth: '2026-12',
  activeValidationMode: 'MODE_1_SHADOW_AI',
  divisionReadiness: {
    readyDivisionsCount: 1,
    totalDivisionsCount: 10,
    items: [
      {
        division: 'Engineering',
        divisionLabel: 'Engineering',
        counts: { LOW: 4, MEDIUM: 4, HIGH: 4, VERY_HIGH: 3 },
        totalCount: 15,
        isReady: true,
      },
    ],
  },
  quotaUsage: {
    todayCalls: 12,
    dailyGlobalQuota: 500,
    monthCalls: 140,
    monthCacheHits: 60,
    cacheHitRatePercent: 30,
    monthFallbacks: 2,
  },
  accuracyStats: {
    totalCompared: 20,
    exactMatchCount: 17,
    exactMatchPercent: 85,
    aiLowerCount: 2,
    aiHigherCount: 1,
    byDivision: [
      {
        division: 'Engineering',
        divisionLabel: 'Engineering',
        total: 20,
        exactMatch: 17,
        aiLower: 2,
        aiHigher: 1,
        exactMatchPercent: 85,
      },
    ],
  },
};

describe('AiSettingsView (Siklus 4.5)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockedApi.mockReset();
    mockedApi.mockImplementation(async (url: string, opts?: any) => {
      if (url === '/admin/ai-config' && (!opts?.method || opts.method === 'GET')) {
        return { data: sampleConfigPayload } as any;
      }
      if (url.startsWith('/admin/ai-config/stats')) {
        return { data: sampleStatsPayload } as any;
      }
      if (url === '/admin/ai-config/test-connection') {
        return {
          data: {
            passed: true,
            latencyMs: 310,
            recommendedWeight: 'MEDIUM',
            confidence: 88,
            reason: 'Contoh uji standar.',
            message: 'Koneksi dan format JSON sah (310 ms).',
          },
        } as any;
      }
      if (url === '/admin/ai-config/test-accuracy') {
        return {
          data: {
            division: 'Engineering',
            divisionLabel: 'Engineering',
            totalExampleSamples: 4,
            matchedExampleSamples: 4,
            accuracyPercent: 100,
            totalAmbiguousSamples: 2,
            ambiguousHandledCount: 2,
            avgLatencyMs: 280,
            meetsRecommendedThreshold: true,
            samples: [
              {
                kind: 'EXAMPLE',
                sampleText: 'Perbaikan bug halaman login',
                expectedWeight: 'LOW',
                recommendedWeight: 'LOW',
                confidence: 92,
                reason: 'Ringan.',
                latencyMs: 250,
                passed: true,
              },
            ],
          },
        } as any;
      }
      return { data: {} } as any;
    });
  });

  const mountView = () =>
    mount(AiSettingsView, {
      global: {
        stubs: {
          TopBar: { template: '<div><slot name="actions" /></div>' },
          ToastPopup: true,
          RouterLink: { template: '<a><slot /></a>' },
        },
      },
    });

  it('memuat konfigurasi AI, menampilkan masker kunci API, banner Shadow Mode, dan statistik divisi dinamis', async () => {
    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.find('[data-testid="banner-shadow-mode"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="masked-key-badge"]').text()).toContain('****1234');
    // Tombol mata hanya muncul saat kotak input Kunci API sedang diisi teks baru
    expect(wrapper.find('[data-testid="btn-toggle-apikey-visibility"]').exists()).toBe(false);
    await wrapper.find('[data-testid="input-ai-apikey"]').setValue('AIza-test-key');
    expect(wrapper.find('[data-testid="btn-toggle-apikey-visibility"]').exists()).toBe(true);
    await wrapper.find('[data-testid="input-ai-apikey"]').setValue('');
    expect(wrapper.find('[data-testid="btn-toggle-apikey-visibility"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="stat-ready-divisions"]').text()).toContain('1 / 10');
    expect(wrapper.find('[data-testid="stat-real-accuracy"]').text()).toContain('85%');
  });

  it('mengisi otomatis Base URL dan Model saat preset penyedia diubah lalu menjalankan Uji Koneksi & Uji Akurasi', async () => {
    const wrapper = mountView();
    await flushPromises();

    const presetSelect = wrapper.find('[data-testid="select-ai-preset"]');
    // Format Sambungan API tersembunyi untuk penyedia resmi, hanya muncul pada Kustom
    expect(wrapper.find('[data-testid="select-ai-adapter"]').exists()).toBe(false);

    await presetSelect.setValue('DEEPSEEK');
    expect((wrapper.find('[data-testid="input-ai-baseurl"]').element as HTMLInputElement).value).toBe(
      'https://api.deepseek.com/v1',
    );
    expect((wrapper.find('[data-testid="input-ai-model"]').element as HTMLInputElement).value).toBe(
      'deepseek-chat',
    );
    expect(wrapper.find('[data-testid="select-ai-adapter"]').exists()).toBe(false);

    await presetSelect.setValue('CUSTOM');
    expect(wrapper.find('[data-testid="select-ai-adapter"]').exists()).toBe(true);

    await wrapper.find('[data-testid="btn-test-ai-connection"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="connection-test-result"]').text()).toContain('Uji Koneksi Lulus');

    await wrapper.find('[data-testid="btn-run-accuracy-test"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="accuracy-test-result"]').text()).toContain('100%');
  });

  it('menampilkan ToastPopup error tanpa kotak merah statis ganda saat simpan URL lokal ditolak server', async () => {
    mockedApi.mockImplementation(async (url: string, opts?: any) => {
      if (url === '/admin/ai-config' && (!opts?.method || opts.method === 'GET')) {
        return { data: sampleConfigPayload } as any;
      }
      if (url.startsWith('/admin/ai-config/stats')) {
        return { data: sampleStatsPayload } as any;
      }
      if (url === '/admin/ai-config' && opts?.method === 'PUT') {
        throw new Error('Alamat URL lokal atau jaringan privat tidak diizinkan demi keamanan server.');
      }
      return { data: {} } as any;
    });

    const wrapper = mount(AiSettingsView, {
      global: {
        stubs: {
          TopBar: { template: '<div></div>' },
          RouterLink: { template: '<a><slot /></a>' },
        },
      },
    });
    await flushPromises();

    await wrapper.find('[data-testid="input-ai-baseurl"]').setValue('http://127.0.0.1:8080/v1');
    await wrapper.find('[data-testid="btn-save-ai-config"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-testid="config-action-error"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Alamat URL lokal atau jaringan privat tidak diizinkan');
  });

  it('menyembunyikan Pengaturan Teknis Lanjutan secara bawaan dan menampilkannya dengan bahasa baru saat dibuka', async () => {
    const wrapper = mountView();
    await flushPromises();

    // Tertutup secara bawaan, ringkasan tetap terlihat
    expect(wrapper.find('[data-testid="advanced-settings-panel"]').exists()).toBe(false);
    const toggleBtn = wrapper.find('[data-testid="btn-toggle-advanced"]');
    expect(toggleBtn.text()).toContain('Pengaturan Teknis Lanjutan (Opsional)');
    expect(toggleBtn.text()).toContain('Batas tunggu 8000 ms');

    // Klik buka -> menampilkan Batas Waktu Tunggu & 2 pilihan teknis berbahasa jelas
    await toggleBtn.trigger('click');
    const panel = wrapper.find('[data-testid="advanced-settings-panel"]');
    expect(panel.exists()).toBe(true);
    expect(panel.find('[data-testid="input-ai-timeout"]').exists()).toBe(true);
    expect(panel.text()).toContain('Format Jawaban Terstruktur');
    expect(panel.text()).toContain('Jawaban Konsisten (Tanpa Variasi Acak)');
    expect(panel.text()).not.toContain('Suhu Nol');
    expect(panel.text()).not.toContain('Mode Jawaban JSON Ketat');

    // Ubah pilihan dan pastikan tersimpan saat Simpan Konfigurasi diklik (bahkan setelah ditutup kembali)
    await panel.find('[data-testid="checkbox-zero-temp"]').setValue(false);
    await toggleBtn.trigger('click');
    expect(wrapper.find('[data-testid="advanced-settings-panel"]').exists()).toBe(false);
    expect(toggleBtn.text()).toContain('Jawaban konsisten nonaktif');

    await wrapper.find('[data-testid="btn-save-ai-config"]').trigger('click');
    await flushPromises();
    const putCall = mockedApi.mock.calls.find(
      ([url, opts]) => url === '/admin/ai-config' && (opts as any)?.method === 'PUT',
    );
    expect(putCall).toBeDefined();
    const sentBody = JSON.parse((putCall![1] as any).body);
    expect(sentBody.timeoutMs).toBe(8000);
    expect(sentBody.useStrictJsonMode).toBe(true);
    expect(sentBody.useZeroTemperature).toBe(false);
  });

  it('memisahkan status Gagal Sambungan dari Belum Cocok dan menampilkan banner belum lengkap saat uji terkena HTTP 503', async () => {
    mockedApi.mockImplementation(async (url: string, opts?: any) => {
      if (url === '/admin/ai-config' && (!opts?.method || opts.method === 'GET')) {
        return { data: sampleConfigPayload } as any;
      }
      if (url.startsWith('/admin/ai-config/stats')) {
        return { data: sampleStatsPayload } as any;
      }
      if (url === '/admin/ai-config/test-accuracy' && opts?.method === 'POST') {
        return {
          data: {
            division: 'Engineering',
            divisionLabel: 'Engineering',
            totalExampleSamples: 4,
            answeredExampleSamples: 2,
            matchedExampleSamples: 2,
            accuracyPercent: 100,
            totalAmbiguousSamples: 2,
            answeredAmbiguousSamples: 1,
            ambiguousHandledCount: 1,
            connectionErrorCount: 3,
            testIncomplete: true,
            avgLatencyMs: 1200,
            meetsRecommendedThreshold: false,
            samples: [
              {
                kind: 'EXAMPLE',
                sampleText: 'Perbaikan label tombol',
                expectedWeight: 'LOW',
                recommendedWeight: 'LOW',
                confidence: 95,
                reason: 'Ringan.',
                latencyMs: 900,
                passed: true,
                connectionError: false,
              },
              {
                kind: 'EXAMPLE',
                sampleText: 'Migrasi database besar',
                expectedWeight: 'VERY_HIGH',
                recommendedWeight: null,
                confidence: null,
                reason: 'Server penyedia layanan AI sedang mengalami gangguan sementara (HTTP 503).',
                latencyMs: 1500,
                passed: false,
                connectionError: true,
              },
            ],
          },
        } as any;
      }
      return { data: {} } as any;
    });

    const wrapper = mountView();
    await flushPromises();

    await wrapper.find('[data-testid="btn-run-accuracy-test"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-testid="accuracy-incomplete-banner"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="accuracy-conclusion-badge"]').text()).toContain(
      'Belum Lengkap (3 Gangguan Sambungan)',
    );
    expect(wrapper.find('[data-testid="accuracy-test-result"]').text()).toContain('Gagal Sambungan');
    expect(wrapper.find('[data-testid="accuracy-test-result"]').text()).not.toContain(
      'Perlu Lengkapi Contoh Divisi',
    );
  });

  it('menampilkan status koneksi Belum Diatur saat konfigurasi ada tetapi Kunci API kosong / sudah dihapus', async () => {
    mockedApi.mockImplementation(async (url: string, opts?: any) => {
      if (url === '/admin/ai-config' && (!opts?.method || opts.method === 'GET')) {
        return {
          data: {
            ...sampleConfigPayload,
            activeValidationMode: 'MODE_1_MANUAL',
            config: {
              ...sampleConfigPayload.config,
              hasApiKey: false,
              maskedApiKey: null,
              isEnabled: false,
              lastTestStatus: null,
              lastTestMessage: null,
              lastTestedAt: null,
            },
          },
        } as any;
      }
      if (url.startsWith('/admin/ai-config/stats')) {
        return { data: sampleStatsPayload } as any;
      }
      return { data: {} } as any;
    });

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.find('[data-testid="ai-connection-status"]').text()).toBe('Belum Diatur');
  });
});
