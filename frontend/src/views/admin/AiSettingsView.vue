<script setup lang="ts">
import { ref, computed, onMounted, nextTick, watch } from 'vue';
import TopBar from '../../components/TopBar.vue';
import ToastPopup from '../../components/ToastPopup.vue';
import { apiClient } from '../../api/client';
import { formatDateTimeWib, getTodayIsoWib } from '../../utils/dateTime';
import {
  Sparkles,
  KeyRound,
  Eye,
  EyeOff,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  FlaskConical,
  ShieldCheck,
  ExternalLink,
  Sliders,
  BarChart3,
  Info,
  ChevronDown,
} from 'lucide-vue-next';

interface AiPreset {
  code: string;
  label: string;
  adapterType: 'OPENAI_COMPATIBLE' | 'GEMINI' | 'ANTHROPIC';
  defaultBaseUrl: string;
  defaultModelName: string;
  supportsStrictJsonMode: boolean;
  supportsZeroTemperature: boolean;
  recommendedNote: string;
}

interface AiConfigPayload {
  encryptionReady: boolean;
  needsRekey: boolean;
  activeValidationMode: string;
  presets: AiPreset[];
  config: {
    id: string;
    presetCode: string;
    adapterType: 'OPENAI_COMPATIBLE' | 'GEMINI' | 'ANTHROPIC';
    baseUrl: string;
    modelName: string;
    hasApiKey: boolean;
    maskedApiKey: string | null;
    timeoutMs: number;
    dailyGlobalQuota: number;
    useStrictJsonMode: boolean;
    useZeroTemperature: boolean;
    isEnabled: boolean;
    lastTestStatus: string | null;
    lastTestMessage: string | null;
    lastTestLatencyMs: number | null;
    lastTestAccuracyPercent: number | null;
    lastTestedAt: string | null;
    consecutiveFailures: number;
    isCircuitOpen: boolean;
    circuitOpenUntil: string | null;
    updatedByName: string | null;
    updatedAt: string;
  } | null;
}

interface AccuracySample {
  kind: 'EXAMPLE' | 'AMBIGUOUS';
  sampleText: string;
  expectedWeight: string | null;
  recommendedWeight: string | null;
  confidence: number | null;
  reason: string;
  latencyMs: number;
  passed: boolean;
  connectionError?: boolean;
}

interface AccuracyResult {
  division: string;
  divisionLabel: string;
  totalExampleSamples: number;
  answeredExampleSamples?: number;
  matchedExampleSamples: number;
  accuracyPercent: number;
  totalAmbiguousSamples: number;
  answeredAmbiguousSamples?: number;
  ambiguousHandledCount: number;
  connectionErrorCount?: number;
  testIncomplete?: boolean;
  avgLatencyMs: number;
  meetsRecommendedThreshold: boolean;
  samples: AccuracySample[];
}

interface AiStatsPayload {
  periodMonth: string;
  activeValidationMode: string;
  divisionReadiness: {
    readyDivisionsCount: number;
    totalDivisionsCount: number;
    items: Array<{
      division: string;
      divisionLabel: string;
      counts: { LOW: number; MEDIUM: number; HIGH: number; VERY_HIGH: number };
      totalCount: number;
      isReady: boolean;
    }>;
  };
  quotaUsage: {
    todayCalls: number;
    dailyGlobalQuota: number;
    monthCalls: number;
    monthCacheHits: number;
    cacheHitRatePercent: number;
    monthFallbacks: number;
  };
  accuracyStats: {
    totalCompared: number;
    exactMatchCount: number;
    exactMatchPercent: number | null;
    aiLowerCount: number;
    aiHigherCount: number;
    byDivision: Array<{
      division: string;
      divisionLabel: string;
      total: number;
      exactMatch: number;
      aiLower: number;
      aiHigher: number;
      exactMatchPercent: number;
    }>;
  };
}

const loading = ref(false);
const saving = ref(false);
const deletingKey = ref(false);
const testingConnection = ref(false);
const testingAccuracy = ref(false);
const loadingStats = ref(false);

const toastMessage = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

const configData = ref<AiConfigPayload | null>(null);
const statsData = ref<AiStatsPayload | null>(null);
const statsPeriodMonth = ref(getTodayIsoWib().slice(0, 7));

const showApiKey = ref(false);
const showAdvancedSettings = ref(false);
const form = ref({
  presetCode: 'GEMINI',
  adapterType: 'GEMINI' as 'OPENAI_COMPATIBLE' | 'GEMINI' | 'ANTHROPIC',
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
  modelName: 'gemini-flash-lite-latest',
  apiKey: '',
  timeoutMs: 8000,
  dailyGlobalQuota: 500,
  useStrictJsonMode: true,
  useZeroTemperature: true,
  isEnabled: false,
});

watch(
  () => form.value.apiKey,
  (val) => {
    if (!val) showApiKey.value = false;
  },
);

const connectionTestResult = ref<{
  passed: boolean;
  latencyMs?: number;
  recommendedWeight?: string;
  confidence?: number;
  reason?: string;
  message: string;
} | null>(null);

const selectedAccuracyDivision = ref('Engineering');
const accuracyResult = ref<AccuracyResult | null>(null);

const DIVISION_OPTIONS = [
  { value: 'Engineering', label: 'Engineering' },
  { value: 'Quality', label: 'Quality' },
  { value: 'OperationsInfrastructure', label: 'Operations & Infrastructure' },
  { value: 'RnD', label: 'R&D' },
  { value: 'Delivery', label: 'Delivery' },
  { value: 'BusinessDevelopment', label: 'Business Development' },
  { value: 'SalesEnablementPresales', label: 'Sales Enablement & Presales' },
  { value: 'Finance', label: 'Finance' },
  { value: 'HRGA', label: 'HRGA' },
  { value: 'Management', label: 'Management' },
];

const presets = computed(() => configData.value?.presets || []);

const activeModeLabel = computed(() => {
  const mode = configData.value?.activeValidationMode || 'MODE_1_MANUAL';
  if (mode === 'MODE_2_AI') return 'Mode 2 — Rekomendasi Layanan AI';
  if (mode === 'MODE_1_SHADOW_AI') return 'Mode 1 + Uji Bayangan AI (Shadow Mode)';
  return 'Mode 1 — Pemeriksaan Penuh Atasan (Tanpa AI)';
});

const isCustomProvider = computed(() => form.value.presetCode === 'CUSTOM');

const selectedPresetNotes = computed(() => {
  const found = presets.value.find((p) => p.code === form.value.presetCode);
  return found?.recommendedNote || '';
});

const advancedSummary = computed(() => {
  const parts = [
    `Batas tunggu ${form.value.timeoutMs} ms`,
    form.value.useStrictJsonMode ? 'Format terstruktur aktif' : 'Format terstruktur nonaktif',
    form.value.useZeroTemperature ? 'Jawaban konsisten aktif' : 'Jawaban konsisten nonaktif',
  ];
  return parts.join(' · ');
});

function formatWeightLabel(w?: string | null): string {
  switch (w) {
    case 'LOW':
      return 'Low';
    case 'MEDIUM':
      return 'Medium';
    case 'HIGH':
      return 'High';
    case 'VERY_HIGH':
      return 'Very High';
    default:
      return '-';
  }
}

async function showFeedback(msg: string, isError = false) {
  if (isError) {
    errorMessage.value = null;
    toastMessage.value = null;
    await nextTick();
    errorMessage.value = msg;
  } else {
    toastMessage.value = null;
    errorMessage.value = null;
    await nextTick();
    toastMessage.value = msg;
  }
}

function applyPreset(presetCode: string) {
  form.value.presetCode = presetCode;
  const found = presets.value.find((p) => p.code === presetCode);
  if (!found) return;
  if (found.code === 'CUSTOM') {
    form.value.adapterType = found.adapterType || 'OPENAI_COMPATIBLE';
    return;
  }
  form.value.adapterType = found.adapterType;
  form.value.baseUrl = found.defaultBaseUrl;
  form.value.modelName = found.defaultModelName;
  form.value.useStrictJsonMode = found.supportsStrictJsonMode;
  form.value.useZeroTemperature = found.supportsZeroTemperature;
}

async function loadConfig() {
  const res = await apiClient<AiConfigPayload>('/admin/ai-config');
  const payload = res.data;
  configData.value = payload;
  if (payload?.config) {
    form.value = {
      presetCode: payload.config.presetCode || 'GEMINI',
      adapterType: payload.config.adapterType || 'GEMINI',
      baseUrl: payload.config.baseUrl || '',
      modelName: payload.config.modelName || '',
      apiKey: '',
      timeoutMs: payload.config.timeoutMs ?? 8000,
      dailyGlobalQuota: payload.config.dailyGlobalQuota ?? 500,
      useStrictJsonMode: payload.config.useStrictJsonMode ?? true,
      useZeroTemperature: payload.config.useZeroTemperature ?? true,
      isEnabled: Boolean(payload.config.isEnabled),
    };
  }
}

async function loadStats() {
  loadingStats.value = true;
  try {
    const res = await apiClient<AiStatsPayload>(
      `/admin/ai-config/stats?periodMonth=${encodeURIComponent(statsPeriodMonth.value)}`,
    );
    statsData.value = res.data;
  } catch (err: any) {
    showFeedback(err?.message || 'Gagal memuat statistik layanan AI.', true);
  } finally {
    loadingStats.value = false;
  }
}

async function loadAll() {
  loading.value = true;
  try {
    await Promise.all([loadConfig(), loadStats()]);
  } catch (err: any) {
    showFeedback(err?.message || 'Gagal memuat pengaturan layanan AI.', true);
  } finally {
    loading.value = false;
  }
}

async function handleSaveConfig() {
  saving.value = true;
  connectionTestResult.value = null;
  try {
    const payload: Record<string, any> = {
      presetCode: form.value.presetCode,
      adapterType: form.value.adapterType,
      baseUrl: form.value.baseUrl.trim(),
      modelName: form.value.modelName.trim(),
      timeoutMs: Number(form.value.timeoutMs),
      dailyGlobalQuota: Number(form.value.dailyGlobalQuota),
      useStrictJsonMode: Boolean(form.value.useStrictJsonMode),
      useZeroTemperature: Boolean(form.value.useZeroTemperature),
      isEnabled: Boolean(form.value.isEnabled),
    };
    if (form.value.apiKey.trim()) {
      payload.apiKey = form.value.apiKey.trim();
    }

    await apiClient('/admin/ai-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    form.value.apiKey = '';
    showApiKey.value = false;
    await showFeedback('Konfigurasi layanan AI berhasil disimpan. Jalankan Uji Koneksi untuk memastikan sambungan siap dipakai.');
    await Promise.all([loadConfig(), loadStats()]);
  } catch (err: any) {
    await showFeedback(err?.message || 'Gagal menyimpan konfigurasi layanan AI.', true);
  } finally {
    saving.value = false;
  }
}

async function handleDeleteApiKey() {
  if (!configData.value?.config?.hasApiKey) return;
  deletingKey.value = true;
  try {
    await apiClient('/admin/ai-config/api-key', { method: 'DELETE' });
    connectionTestResult.value = null;
    await showFeedback('Kunci API tersimpan berhasil dihapus dan layanan AI dinonaktifkan.');
    await loadConfig();
  } catch (err: any) {
    await showFeedback(err?.message || 'Gagal menghapus Kunci API.', true);
  } finally {
    deletingKey.value = false;
  }
}

async function handleTestConnection() {
  testingConnection.value = true;
  connectionTestResult.value = null;
  try {
    const res = await apiClient<any>('/admin/ai-config/test-connection', {
      method: 'POST',
    });
    connectionTestResult.value = res.data;
    if (res.data?.passed) {
      await showFeedback('Uji Koneksi AI lulus. Format jawaban terverifikasi sah.');
    } else {
      await showFeedback(res.data?.message || 'Uji Koneksi AI gagal.', true);
    }
    await loadConfig();
  } catch (err: any) {
    await showFeedback(err?.message || 'Uji Koneksi AI gagal dijalankan.', true);
  } finally {
    testingConnection.value = false;
  }
}

async function handleTestAccuracy() {
  testingAccuracy.value = true;
  accuracyResult.value = null;
  try {
    const res = await apiClient<AccuracyResult>('/admin/ai-config/test-accuracy', {
      method: 'POST',
      body: JSON.stringify({ division: selectedAccuracyDivision.value }),
    });
    accuracyResult.value = res.data;
    if (res.data.testIncomplete) {
      await showFeedback(
        `Uji Akurasi Divisi ${res.data.divisionLabel} belum lengkap: ${res.data.connectionErrorCount ?? 0} sampel mengalami gangguan sambungan sementara. Silakan ulangi beberapa saat lagi.`,
        true,
      );
    } else {
      await showFeedback(
        `Uji Akurasi Divisi ${res.data.divisionLabel} selesai: kecocokan ${res.data.accuracyPercent}%.`,
      );
    }
    await loadConfig();
  } catch (err: any) {
    await showFeedback(err?.message || 'Gagal menjalankan Uji Akurasi.', true);
  } finally {
    testingAccuracy.value = false;
  }
}

onMounted(() => {
  loadAll();
});
</script>

<template>
  <div class="ai-settings-page" data-testid="ai-settings-page">
    <TopBar breadcrumb="Administration / Pengaturan Layanan AI" />

    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = null"
      @clear-error="errorMessage = null"
    />

    <div class="page-body">
      <header class="page-header">
        <div>
          <span class="page-kicker">ADMINISTRATION · LAYANAN AI</span>
          <h1>Pengaturan Layanan AI</h1>
          <p>
            Atur sambungan penyedia AI untuk rekomendasi bobot pekerjaan, uji akurasi per divisi,
            dan pantau keselarasan keputusan atasan.
          </p>
        </div>
        <div class="page-header-actions">
          <router-link to="/admin/policies" class="btn-outline" data-testid="link-back-policies">
            <Sliders :size="15" />
            <span>Pengaturan Kebijakan</span>
          </router-link>
          <button type="button" class="btn-outline" :disabled="loading" @click="loadAll">
            <RefreshCw :size="15" :class="{ spinning: loading }" />
            <span>Muat Ulang</span>
          </button>
        </div>
      </header>
      <!-- Banner Peringatan Sistem -->
      <div
        v-if="configData && !configData.encryptionReady"
        class="alert-banner alert-danger"
        data-testid="banner-encryption-missing"
      >
        <AlertCircle :size="18" />
        <div>
          <strong>Kunci Enkripsi Server Belum Dipasang</strong>
          <p>
            Variabel lingkungan <code>AI_CONFIG_ENCRYPTION_KEY</code> (minimal 32 karakter acak) belum
            terpasang di server. Penyimpanan Kunci API diblokir demi keamanan sampai kunci server dipasang.
          </p>
        </div>
      </div>

      <div
        v-if="configData?.needsRekey"
        class="alert-banner alert-danger"
        data-testid="banner-needs-rekey"
      >
        <AlertTriangle :size="18" />
        <div>
          <strong>Kunci Enkripsi Server Berubah — Perlu Masukkan Ulang Kunci API</strong>
          <p>
            Kunci API lama tidak dapat dibaca dengan kunci enkripsi server saat ini. Masukkan ulang Kunci
            API baru pada formulir di bawah lalu simpan sebelum mengaktifkan layanan AI kembali.
          </p>
        </div>
      </div>

      <div
        v-if="configData?.config?.isCircuitOpen"
        class="alert-banner alert-warning"
        data-testid="banner-circuit-open"
      >
        <AlertTriangle :size="18" />
        <div>
          <strong>Layanan AI Sedang Jeda Sementara (Gangguan Beruntun)</strong>
          <p>
            Sistem menghentikan panggilan AI sementara hingga
            <strong>{{ formatDateTimeWib(configData.config.circuitOpenUntil || '') }}</strong>.
            Selama masa jeda ini, seluruh tugas otomatis dialihkan ke pemeriksaan atasan. Anda dapat
            menjalankan <strong>Uji Koneksi AI</strong> setelah gangguan penyedia pulih untuk membuka kembali layanan.
          </p>
        </div>
      </div>

      <div
        v-if="configData?.activeValidationMode === 'MODE_1_SHADOW_AI'"
        class="alert-banner alert-info"
        data-testid="banner-shadow-mode"
      >
        <Info :size="18" />
        <div>
          <strong>Mode 1 + Uji Bayangan AI (Shadow Mode) Sedang Aktif</strong>
          <p>
            AI menilai bobot secara diam-diam di latar belakang dan <strong>tidak ditampilkan ke atasan</strong>
            agar penilaian atasan tetap objektif. Pantau hasil perbandingan akurasi nyata pada Kartu 3 di bawah
            sebelum memutuskan beralih ke Mode 2 di halaman Pengaturan Kebijakan.
          </p>
        </div>
      </div>

      <!-- Ringkasan Status Mode Aktif -->
      <section class="status-strip">
        <div class="status-chip">
          <span class="chip-label">Mode Validasi Sistem Poin Aktif</span>
          <strong class="chip-value" data-testid="active-validation-mode">{{ activeModeLabel }}</strong>
        </div>
        <div class="status-chip">
          <span class="chip-label">Status Koneksi AI</span>
          <strong
            class="chip-value"
            :class="{
              'text-ok': configData?.config?.lastTestStatus === 'PASSED' && configData?.config?.isEnabled,
              'text-warn': configData?.config?.lastTestStatus !== 'PASSED',
            }"
            data-testid="ai-connection-status"
          >
            {{
              !configData?.config || !configData.config.hasApiKey
                ? 'Belum Diatur'
                : configData.needsRekey
                  ? 'Perlu Masukkan Ulang Kunci API'
                  : configData.config.lastTestStatus === 'PASSED'
                    ? configData.config.isEnabled
                      ? 'Aktif & Lulus Uji Koneksi'
                      : 'Lulus Uji Koneksi (Nonaktif)'
                    : configData.config.lastTestStatus === 'FAILED'
                      ? 'Uji Koneksi Terakhir Gagal'
                      : 'Belum Diuji'
            }}
          </strong>
        </div>
        <div class="status-chip">
          <span class="chip-label">Model Terpasang</span>
          <strong class="chip-value mono">
            {{ configData?.config?.modelName || '-' }}
          </strong>
        </div>
      </section>

      <!-- KARTU 1: KONFIGURASI PENYEDIA AI -->
      <section class="card" data-testid="card-ai-config">
        <div class="card-header">
          <div class="card-title-group">
            <Sparkles :size="18" class="icon-primary" />
            <div>
              <h2>1. Konfigurasi Penyedia Layanan AI</h2>
              <p>
                WorkPulse mendukung berbagai penyedia AI standar tanpa terikat 1 vendor. Kunci API disimpan
                terenkripsi dan tidak pernah ditampilkan penuh kembali.
              </p>
            </div>
          </div>
          <span
            v-if="configData?.config?.hasApiKey"
            class="badge badge-ok"
            data-testid="masked-key-badge"
          >
            <KeyRound :size="13" />
            <span>Kunci Tersimpan: {{ configData.config.maskedApiKey }}</span>
          </span>
        </div>

        <div class="card-body">
          <div class="form-grid-2">
            <div class="form-field">
              <label for="ai-preset">Penyedia Layanan AI</label>
              <select
                id="ai-preset"
                :value="form.presetCode"
                class="input-control"
                data-testid="select-ai-preset"
                @change="applyPreset(($event.target as HTMLSelectElement).value)"
              >
                <option v-for="p in presets" :key="p.code" :value="p.code">
                  {{ p.label }}
                </option>
              </select>
              <small v-if="selectedPresetNotes" class="field-hint">{{ selectedPresetNotes }}</small>
            </div>

            <div class="form-field">
              <label for="ai-model">Nama Model AI *</label>
              <input
                id="ai-model"
                v-model="form.modelName"
                type="text"
                class="input-control mono"
                placeholder="gemini-flash-lite-latest"
                data-testid="input-ai-model"
              />
            </div>

            <div class="form-field" :class="{ 'span-2': !isCustomProvider }">
              <label for="ai-base-url">Alamat Endpoint (Base URL) *</label>
              <input
                id="ai-base-url"
                v-model="form.baseUrl"
                type="url"
                class="input-control mono"
                placeholder="https://generativelanguage.googleapis.com/v1beta"
                data-testid="input-ai-baseurl"
              />
            </div>

            <div v-if="isCustomProvider" class="form-field">
              <label for="ai-adapter">Format Sambungan API</label>
              <select
                id="ai-adapter"
                v-model="form.adapterType"
                class="input-control"
                data-testid="select-ai-adapter"
              >
                <option value="OPENAI_COMPATIBLE">Standar OpenAI (OpenAI-Compatible)</option>
                <option value="GEMINI">Google Gemini API</option>
                <option value="ANTHROPIC">Anthropic Messages API (Claude)</option>
              </select>
              <small class="field-hint">Pilih format komunikasi yang dipakai oleh server AI kustom Anda.</small>
            </div>

            <div class="form-field span-2">
              <label for="ai-api-key">
                Kunci API Penyedia
                <span v-if="configData?.config?.hasApiKey" class="muted">
                  (Kosongkan bila tidak ingin mengganti kunci tersimpan {{ configData.config.maskedApiKey }})
                </span>
              </label>
              <div class="key-input-row">
                <input
                  id="ai-api-key"
                  v-model="form.apiKey"
                  :type="showApiKey ? 'text' : 'password'"
                  class="input-control mono"
                  autocomplete="new-password"
                  :placeholder="configData?.config?.hasApiKey ? 'Masukkan kunci baru hanya jika ingin mengganti' : 'Tempel Kunci API dari penyedia AI Anda'"
                  data-testid="input-ai-apikey"
                />
                <button
                  v-if="form.apiKey.length > 0"
                  type="button"
                  class="btn-icon"
                  data-testid="btn-toggle-apikey-visibility"
                  :title="showApiKey ? 'Sembunyikan teks yang diketik' : 'Tampilkan teks yang diketik'"
                  @click="showApiKey = !showApiKey"
                >
                  <EyeOff v-if="showApiKey" :size="16" />
                  <Eye v-else :size="16" />
                </button>
                <button
                  v-if="configData?.config?.hasApiKey"
                  type="button"
                  class="btn-danger-outline"
                  :disabled="deletingKey"
                  data-testid="btn-delete-apikey"
                  @click="handleDeleteApiKey"
                >
                  <Trash2 :size="14" />
                  <span>{{ deletingKey ? 'Menghapus...' : 'Hapus Kunci API' }}</span>
                </button>
              </div>
            </div>

            <div class="form-field">
              <label for="ai-quota">Batas Panggilan Harian Perusahaan</label>
              <input
                id="ai-quota"
                v-model.number="form.dailyGlobalQuota"
                type="number"
                min="50"
                max="10000"
                class="input-control"
              />
              <small class="field-hint">
                Batas pengaman biaya per hari (tidak termasuk jawaban ulang dari simpanan sementara).
              </small>
            </div>

            <div class="form-field">
              <span class="field-label-text">Status Sambungan</span>
              <label class="checkbox-card primary-toggle" :class="{ 'is-active': form.isEnabled }">
                <input v-model="form.isEnabled" type="checkbox" data-testid="checkbox-ai-enabled" />
                <div>
                  <strong>Aktifkan Sambungan Layanan AI</strong>
                  <span>Harus aktif dan lulus Uji Koneksi sebelum Shadow Mode atau Mode 2 dapat dinyalakan.</span>
                </div>
              </label>
            </div>
          </div>

          <div class="advanced-section">
            <button
              type="button"
              class="advanced-toggle"
              :aria-expanded="showAdvancedSettings"
              data-testid="btn-toggle-advanced"
              @click="showAdvancedSettings = !showAdvancedSettings"
            >
              <div class="advanced-toggle-left">
                <Sliders :size="15" class="advanced-icon" />
                <div class="advanced-toggle-text">
                  <strong>Pengaturan Teknis Lanjutan (Opsional)</strong>
                  <span>{{ advancedSummary }}</span>
                </div>
              </div>
              <ChevronDown
                :size="16"
                class="advanced-chevron"
                :class="{ 'is-open': showAdvancedSettings }"
              />
            </button>

            <div
              v-if="showAdvancedSettings"
              class="advanced-body"
              data-testid="advanced-settings-panel"
            >
              <div class="form-field advanced-timeout-field">
                <label for="ai-timeout">Batas Waktu Tunggu (milidetik)</label>
                <input
                  id="ai-timeout"
                  v-model.number="form.timeoutMs"
                  type="number"
                  min="2000"
                  max="20000"
                  step="500"
                  class="input-control"
                  data-testid="input-ai-timeout"
                />
                <small class="field-hint">
                  Rekomendasi: 8000 ms (8 detik) agar formulir tetap responsif.
                </small>
              </div>

              <div class="toggle-grid">
                <label class="checkbox-card">
                  <input
                    v-model="form.useStrictJsonMode"
                    type="checkbox"
                    data-testid="checkbox-strict-json"
                  />
                  <div>
                    <strong>Format Jawaban Terstruktur</strong>
                    <span>
                      Meminta AI menjawab dalam format baku sistem agar selalu terbaca rapi. Biarkan aktif
                      kecuali penyedia AI kustom menolaknya.
                    </span>
                  </div>
                </label>
                <label class="checkbox-card">
                  <input
                    v-model="form.useZeroTemperature"
                    type="checkbox"
                    data-testid="checkbox-zero-temp"
                  />
                  <div>
                    <strong>Jawaban Konsisten (Tanpa Variasi Acak)</strong>
                    <span>
                      Menjaga AI memberi bobot yang sama untuk pekerjaan yang serupa. Biarkan aktif kecuali
                      model AI yang dipilih tidak mendukungnya.
                    </span>
                  </div>
                </label>
              </div>
            </div>
          </div>

          <div class="card-actions">
            <button
              type="button"
              class="btn-primary"
              :disabled="saving || Boolean(configData && !configData.encryptionReady && form.apiKey.trim())"
              data-testid="btn-save-ai-config"
              @click="handleSaveConfig"
            >
              <ShieldCheck :size="15" />
              <span>{{ saving ? 'Menyimpan...' : 'Simpan Konfigurasi' }}</span>
            </button>
            <button
              type="button"
              class="btn-outline"
              :disabled="testingConnection || !configData?.config?.hasApiKey"
              data-testid="btn-test-ai-connection"
              @click="handleTestConnection"
            >
              <FlaskConical :size="15" />
              <span>{{ testingConnection ? 'Menguji Koneksi...' : 'Uji Koneksi AI' }}</span>
            </button>
          </div>

          <!-- Hasil Uji Koneksi -->
          <div
            v-if="connectionTestResult"
            class="test-result-box"
            :class="connectionTestResult.passed ? 'result-ok' : 'result-fail'"
            data-testid="connection-test-result"
          >
            <CheckCircle2 v-if="connectionTestResult.passed" :size="18" />
            <AlertCircle v-else :size="18" />
            <div>
              <strong>{{ connectionTestResult.passed ? 'Uji Koneksi Lulus' : 'Uji Koneksi Gagal' }}</strong>
              <p>{{ connectionTestResult.message }}</p>
              <p v-if="connectionTestResult.passed && connectionTestResult.reason" class="muted">
                Alasan contoh uji: "{{ connectionTestResult.reason }}"
              </p>
            </div>
          </div>

          <div v-else-if="configData?.config?.lastTestedAt" class="last-test-note">
            <span>
              Uji terakhir ({{ formatDateTimeWib(configData.config.lastTestedAt) }}):
              <strong>{{ configData.config.lastTestStatus || '-' }}</strong>
              <template v-if="configData.config.lastTestLatencyMs">
                · {{ configData.config.lastTestLatencyMs }} ms
              </template>
              <template v-if="configData.config.lastTestMessage">
                — {{ configData.config.lastTestMessage }}
              </template>
            </span>
          </div>
        </div>
      </section>

      <!-- KARTU 2: UJI AKURASI JUJUR PER DIVISI (LEAVE-ONE-OUT) -->
      <section class="card" data-testid="card-ai-accuracy">
        <div class="card-header">
          <div class="card-title-group">
            <FlaskConical :size="18" class="icon-primary" />
            <div>
              <h2>2. Uji Akurasi Jujur Per Divisi (Leave-One-Out)</h2>
              <p>
                Menguji sampai 8 contoh resmi divisi dengan mengeluarkan contoh yang sedang diuji dari
                daftar acuan agar AI tidak menyontek, ditambah 2 kalimat tugas kabur untuk memastikan AI
                menurunkan keyakinan di bawah 75%.
              </p>
            </div>
          </div>
        </div>

        <div class="card-body">
          <div class="accuracy-toolbar">
            <select
              v-model="selectedAccuracyDivision"
              class="input-control select-div"
              data-testid="select-accuracy-division"
            >
              <option v-for="d in DIVISION_OPTIONS" :key="d.value" :value="d.value">
                Divisi {{ d.label }}
              </option>
            </select>
            <button
              type="button"
              class="btn-primary"
              :disabled="testingAccuracy || !configData?.config?.hasApiKey"
              data-testid="btn-run-accuracy-test"
              @click="handleTestAccuracy"
            >
              <FlaskConical :size="15" />
              <span>{{ testingAccuracy ? 'Menjalankan Uji Akurasi (±15–30 dtk)...' : 'Jalankan Uji Akurasi Jujur' }}</span>
            </button>
          </div>

          <div v-if="accuracyResult" class="accuracy-result" data-testid="accuracy-test-result">
            <div class="accuracy-summary-row">
              <div class="mini-stat">
                <span>Kecocokan Contoh Divisi</span>
                <strong v-if="accuracyResult.testIncomplete">
                  <template v-if="(accuracyResult.answeredExampleSamples ?? 0) > 0">
                    {{ accuracyResult.accuracyPercent }}%
                    <small>({{ accuracyResult.matchedExampleSamples }}/{{ accuracyResult.answeredExampleSamples }} terjawab)</small>
                  </template>
                  <template v-else>
                    -
                    <small>(0/{{ accuracyResult.totalExampleSamples }} terjawab)</small>
                  </template>
                </strong>
                <strong v-else>
                  {{ accuracyResult.accuracyPercent }}%
                  <small>({{ accuracyResult.matchedExampleSamples }}/{{ accuracyResult.totalExampleSamples }})</small>
                </strong>
              </div>
              <div class="mini-stat">
                <span>Penanganan Kalimat Kabur (&lt;75%)</span>
                <strong v-if="accuracyResult.testIncomplete">
                  {{ accuracyResult.ambiguousHandledCount }}/{{ accuracyResult.answeredAmbiguousSamples ?? accuracyResult.totalAmbiguousSamples }} Terjawab Lulus
                </strong>
                <strong v-else>
                  {{ accuracyResult.ambiguousHandledCount }}/{{ accuracyResult.totalAmbiguousSamples }} Lulus
                </strong>
              </div>
              <div class="mini-stat">
                <span>Rata-Rata Respon</span>
                <strong class="mono">{{ accuracyResult.avgLatencyMs }} ms</strong>
              </div>
              <div class="mini-stat">
                <span>Kesimpulan</span>
                <span
                  class="badge"
                  :class="
                    accuracyResult.testIncomplete
                      ? 'badge-warn'
                      : accuracyResult.meetsRecommendedThreshold
                        ? 'badge-ok'
                        : 'badge-warn'
                  "
                  data-testid="accuracy-conclusion-badge"
                >
                  {{
                    accuracyResult.testIncomplete
                      ? `Belum Lengkap (${accuracyResult.connectionErrorCount ?? 0} Gangguan Sambungan)`
                      : accuracyResult.meetsRecommendedThreshold
                        ? 'Memenuhi Rekomendasi (>=80%)'
                        : 'Perlu Lengkapi Contoh Divisi'
                  }}
                </span>
              </div>
            </div>

            <div
              v-if="accuracyResult.testIncomplete"
              class="alert-banner alert-warning"
              data-testid="accuracy-incomplete-banner"
            >
              <AlertTriangle :size="18" />
              <div>
                <strong>Pengujian Belum Lengkap Karena Gangguan Sambungan Penyedia AI</strong>
                <p>
                  {{ accuracyResult.connectionErrorCount }} sampel belum sempat dijawab karena server penyedia
                  sedang sibuk sementara. Hal ini tidak menandakan contoh divisi salah — silakan jalankan ulang
                  pengujian beberapa saat lagi.
                </p>
              </div>
            </div>

            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Jenis Uji</th>
                    <th>Teks Tugas Diuji</th>
                    <th>Target Acuan</th>
                    <th>Saran AI</th>
                    <th>Keyakinan</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(s, idx) in accuracyResult.samples" :key="idx">
                    <td>
                      <span class="pill" :class="s.kind === 'EXAMPLE' ? 'pill-neutral' : 'pill-amber'">
                        {{ s.kind === 'EXAMPLE' ? 'Contoh Resmi' : 'Kalimat Kabur' }}
                      </span>
                    </td>
                    <td>
                      <div class="sample-text">{{ s.sampleText }}</div>
                      <small class="muted">{{ s.reason }}</small>
                    </td>
                    <td>
                      {{ s.kind === 'EXAMPLE' ? formatWeightLabel(s.expectedWeight) : 'Keyakinan < 75%' }}
                    </td>
                    <td>{{ formatWeightLabel(s.recommendedWeight) }}</td>
                    <td class="mono">{{ s.confidence !== null ? `${s.confidence}%` : '-' }}</td>
                    <td>
                      <span
                        class="badge"
                        :class="
                          s.connectionError || (s.recommendedWeight === null && !s.passed)
                            ? 'badge-warn'
                            : s.passed
                              ? 'badge-ok'
                              : 'badge-fail'
                        "
                      >
                        {{
                          s.connectionError || (s.recommendedWeight === null && !s.passed)
                            ? 'Gagal Sambungan'
                            : s.passed
                              ? 'Lulus'
                              : 'Belum Cocok'
                        }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <!-- KARTU 3: KESIAPAN 10 DIVISI, KUOTA & AKURASI NYATA -->
      <section class="card" data-testid="card-ai-stats">
        <div class="card-header">
          <div class="card-title-group">
            <BarChart3 :size="18" class="icon-primary" />
            <div>
              <h2>3. Kesiapan 10 Divisi, Kuota Harian, &amp; Akurasi Nyata</h2>
              <p>
                Pantau kelengkapan contoh bobot per divisi, efisiensi penyimpanan sementara (cache),
                dan tingkat kesesuaian saran AI terhadap keputusan final atasan.
              </p>
            </div>
          </div>
          <div class="month-picker-wrap">
            <label for="ai-stats-month">Bulan Laporan</label>
            <input
              id="ai-stats-month"
              v-model="statsPeriodMonth"
              type="month"
              class="input-control input-month"
              @change="loadStats"
            />
          </div>
        </div>

        <div v-if="statsData" class="card-body">
          <div class="kpi-grid-4">
            <div class="kpi-box">
              <span class="kpi-label">Divisi Siap Contoh (&gt;=3/Bobot)</span>
              <strong class="kpi-val" data-testid="stat-ready-divisions">
                {{ statsData.divisionReadiness.readyDivisionsCount }} / {{ statsData.divisionReadiness.totalDivisionsCount }}
              </strong>
              <router-link to="/point-examples" class="inline-link">
                <span>Kelola Contoh Bobot</span>
                <ExternalLink :size="12" />
              </router-link>
            </div>

            <div class="kpi-box">
              <span class="kpi-label">Pemakaian Hari Ini</span>
              <strong class="kpi-val mono">
                {{ statsData.quotaUsage.todayCalls }} / {{ statsData.quotaUsage.dailyGlobalQuota }}
              </strong>
              <span class="kpi-sub">Panggilan baru ke penyedia AI hari ini</span>
            </div>

            <div class="kpi-box">
              <span class="kpi-label">Hemat Cache Bulan Ini</span>
              <strong class="kpi-val mono">{{ statsData.quotaUsage.cacheHitRatePercent }}%</strong>
              <span class="kpi-sub">
                {{ statsData.quotaUsage.monthCacheHits }} dari cache · {{ statsData.quotaUsage.monthCalls }} panggilan baru · {{ statsData.quotaUsage.monthFallbacks }} dialihkan manual
              </span>
            </div>

            <div class="kpi-box">
              <span class="kpi-label">Akurasi Nyata AI vs Atasan</span>
              <strong class="kpi-val mono" data-testid="stat-real-accuracy">
                {{
                  statsData.accuracyStats.exactMatchPercent !== null
                    ? `${statsData.accuracyStats.exactMatchPercent}%`
                    : 'Belum Ada Data'
                }}
              </strong>
              <span class="kpi-sub">
                {{ statsData.accuracyStats.exactMatchCount }} cocok dari {{ statsData.accuracyStats.totalCompared }} keputusan atasan
              </span>
            </div>
          </div>

          <div class="stats-split-grid">
            <div>
              <h3 class="sub-heading">Kesiapan Contoh Acuan 10 Divisi</h3>
              <div class="table-wrap">
                <table class="data-table compact">
                  <thead>
                    <tr>
                      <th>Divisi</th>
                      <th class="num">Low</th>
                      <th class="num">Med</th>
                      <th class="num">High</th>
                      <th class="num">V.High</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="d in statsData.divisionReadiness.items" :key="d.division">
                      <td>{{ d.divisionLabel }}</td>
                      <td class="num mono">{{ d.counts.LOW }}</td>
                      <td class="num mono">{{ d.counts.MEDIUM }}</td>
                      <td class="num mono">{{ d.counts.HIGH }}</td>
                      <td class="num mono">{{ d.counts.VERY_HIGH }}</td>
                      <td>
                        <span class="badge" :class="d.isReady ? 'badge-ok' : 'badge-warn'">
                          {{ d.isReady ? 'Siap' : 'Perlu Dilengkapi' }}
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 class="sub-heading">Perbandingan Saran AI vs Keputusan Atasan ({{ statsData.periodMonth }})</h3>
              <div v-if="statsData.accuracyStats.byDivision.length === 0" class="empty-box">
                Belum ada keputusan bobot atasan yang dibandingkan dengan saran AI pada bulan ini.
                Aktifkan <strong>Mode 1 + Uji Bayangan AI (Shadow Mode)</strong> untuk mengumpulkan data perbandingan tanpa mengubah alur persetujuan.
              </div>
              <div v-else class="table-wrap">
                <table class="data-table compact">
                  <thead>
                    <tr>
                      <th>Divisi</th>
                      <th class="num">Total</th>
                      <th class="num">Cocok</th>
                      <th class="num">AI &lt; Atasan</th>
                      <th class="num">AI &gt; Atasan</th>
                      <th class="num">Akurasi</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in statsData.accuracyStats.byDivision" :key="row.division">
                      <td>{{ row.divisionLabel }}</td>
                      <td class="num mono">{{ row.total }}</td>
                      <td class="num mono">{{ row.exactMatch }}</td>
                      <td class="num mono">{{ row.aiLower }}</td>
                      <td class="num mono">{{ row.aiHigher }}</td>
                      <td class="num mono"><strong>{{ row.exactMatchPercent }}%</strong></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.ai-settings-page {
  min-height: 100vh;
  background: #f8fafc;
}
.page-body {
  max-width: 1200px;
  margin: 0 auto;
  padding: 20px 24px 48px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}
.page-kicker {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #006b47;
  margin-bottom: 4px;
}
.page-header h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  color: #0f172a;
}
.page-header p {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: #475569;
  max-width: 720px;
}
.page-header-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.alert-banner {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px solid;
  font-size: 13.5px;
  line-height: 1.5;
}
.alert-banner > svg {
  flex-shrink: 0;
  margin-top: 2px;
}
.alert-banner > div > strong {
  display: block;
  margin-bottom: 4px;
}
.alert-banner p {
  margin: 0;
}
.alert-banner p strong {
  display: inline;
  font-weight: 600;
  margin-bottom: 0;
}
.alert-danger {
  background: #fef2f2;
  border-color: #fecaca;
  color: #991b1b;
}
.alert-warning {
  background: #fffbeb;
  border-color: #fde68a;
  color: #92400e;
}
.alert-info {
  background: #eff6ff;
  border-color: #bfdbfe;
  color: #1e40af;
}
.status-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 12px;
}
.status-chip {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.chip-label {
  font-size: 12px;
  color: #64748b;
}
.chip-value {
  font-size: 14px;
  color: #0f172a;
}
.text-ok {
  color: #047857;
}
.text-warn {
  color: #b45309;
}
.card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  overflow: hidden;
}
.card-header {
  padding: 16px 20px;
  border-bottom: 1px solid #f1f5f9;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}
.card-title-group {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.card-title-group h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: #0f172a;
}
.card-title-group p {
  margin: 4px 0 0;
  font-size: 13px;
  color: #475569;
  max-width: 760px;
}
.icon-primary {
  color: #006b47;
  margin-top: 2px;
  flex-shrink: 0;
}
.card-body {
  padding: 18px 20px 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.form-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 16px;
}
.span-2 {
  grid-column: span 2;
}
.form-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.form-field label,
.field-label-text {
  font-size: 13px;
  font-weight: 600;
  color: #1e293b;
}
.input-control {
  height: 38px;
  padding: 0 12px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-size: 13.5px;
  color: #0f172a;
  background-color: #ffffff;
}
select.input-control {
  padding-right: 36px;
  cursor: pointer;
}
.input-control:focus {
  outline: none;
  border-color: #006b47;
  box-shadow: 0 0 0 3px rgba(0, 107, 71, 0.12);
}
.field-hint {
  font-size: 12px;
  color: #64748b;
}
.key-input-row {
  display: flex;
  gap: 8px;
  align-items: center;
}
.key-input-row .input-control {
  flex: 1;
}
.toggle-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 10px;
}
.checkbox-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #f8fafc;
  cursor: pointer;
}
.checkbox-card input {
  margin-top: 3px;
}
.checkbox-card strong {
  display: block;
  font-size: 13px;
  color: #0f172a;
}
.checkbox-card span {
  font-size: 12px;
  color: #64748b;
  line-height: 1.4;
}
.checkbox-card.primary-toggle {
  padding: 10px 12px;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.checkbox-card.primary-toggle.is-active {
  border-color: #a7f3d0;
  background: #ecfdf5;
}
.advanced-section {
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: #f8fafc;
  overflow: hidden;
}
.advanced-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 14px;
  border: none;
  background: transparent;
  text-align: left;
  cursor: pointer;
  color: #1e293b;
  transition: background-color 0.15s ease;
}
.advanced-toggle:hover {
  background: #f1f5f9;
}
.advanced-toggle-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.advanced-icon {
  color: #475569;
  flex-shrink: 0;
}
.advanced-toggle-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.advanced-toggle-text strong {
  font-size: 13px;
  font-weight: 600;
  color: #1e293b;
}
.advanced-toggle-text span {
  font-size: 12px;
  color: #64748b;
}
.advanced-chevron {
  color: #64748b;
  flex-shrink: 0;
  transition: transform 0.2s ease;
}
.advanced-chevron.is-open {
  transform: rotate(180deg);
}
.advanced-body {
  padding: 14px;
  border-top: 1px solid #e2e8f0;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.advanced-timeout-field {
  max-width: 360px;
}
.card-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.btn-primary {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 16px;
  border-radius: 8px;
  border: none;
  background: #006b47;
  color: #ffffff;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
}
.btn-primary:hover:not(:disabled) {
  background: #005437;
}
.btn-primary:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.btn-outline {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #1e293b;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}
.btn-outline:hover:not(:disabled) {
  background: #f8fafc;
}
.btn-outline:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.btn-icon {
  height: 38px;
  width: 38px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #334155;
  cursor: pointer;
}
.btn-danger-outline {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 38px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid #fca5a5;
  background: #fef2f2;
  color: #b91c1c;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.test-result-box {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 8px;
  border: 1px solid;
  font-size: 13px;
}
.test-result-box p {
  margin: 2px 0 0;
}
.result-ok {
  background: #ecfdf5;
  border-color: #a7f3d0;
  color: #065f46;
}
.result-fail {
  background: #fef2f2;
  border-color: #fecaca;
  color: #991b1b;
}
.last-test-note {
  font-size: 12.5px;
  color: #475569;
  padding: 8px 12px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
}
.accuracy-toolbar {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}
.select-div {
  min-width: 260px;
}
.accuracy-result {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.accuracy-summary-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px;
}
.mini-stat {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.mini-stat span {
  font-size: 12px;
  color: #64748b;
}
.mini-stat strong {
  font-size: 15px;
  color: #0f172a;
}
.kpi-grid-4 {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}
.kpi-box {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.kpi-label {
  font-size: 12px;
  color: #64748b;
}
.kpi-val {
  font-size: 20px;
  color: #0f172a;
}
.kpi-sub {
  font-size: 11.5px;
  color: #64748b;
}
.inline-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: #006b47;
  text-decoration: none;
}
.stats-split-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(420px, 1fr));
  gap: 18px;
}
.sub-heading {
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 700;
  color: #1e293b;
}
.table-wrap {
  overflow-x: auto;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
}
.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.data-table th {
  text-align: left;
  padding: 9px 12px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  font-size: 12px;
  font-weight: 600;
  color: #475569;
}
.data-table td {
  padding: 9px 12px;
  border-bottom: 1px solid #f1f5f9;
  color: #0f172a;
  vertical-align: top;
}
.data-table.compact th,
.data-table.compact td {
  padding: 7px 10px;
}
.num {
  text-align: right;
}
.sample-text {
  font-weight: 500;
  margin-bottom: 2px;
}
.badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
}
.badge-ok {
  background: #ecfdf5;
  color: #047857;
}
.badge-warn {
  background: #fffbeb;
  color: #b45309;
}
.badge-fail {
  background: #fef2f2;
  color: #b91c1c;
}
.pill {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
}
.pill-neutral {
  background: #f1f5f9;
  color: #334155;
}
.pill-amber {
  background: #fef3c7;
  color: #92400e;
}
.empty-box {
  padding: 18px;
  border-radius: 8px;
  border: 1px dashed #cbd5e1;
  background: #f8fafc;
  font-size: 13px;
  color: #475569;
  line-height: 1.5;
}
.month-picker-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: #475569;
}
.input-month {
  height: 34px;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
.muted {
  color: #64748b;
  font-weight: 400;
}
.spinning {
  animation: spin 0.9s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@media (max-width: 768px) {
  .form-grid-2 {
    grid-template-columns: 1fr;
  }
  .span-2 {
    grid-column: span 1;
  }
  .stats-split-grid {
    grid-template-columns: 1fr;
  }
  .key-input-row {
    flex-wrap: wrap;
  }
}
</style>
