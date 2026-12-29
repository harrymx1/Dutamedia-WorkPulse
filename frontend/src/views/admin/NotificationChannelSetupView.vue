<script setup lang="ts">
import ToastPopup from '../../components/ToastPopup.vue';
import TopBar from '../../components/TopBar.vue';
import { ref, computed, onMounted } from 'vue';
import { apiClient } from '../../api/client';
import { useAuthStore } from '../../stores/auth';
import { formatDateTimeWib } from '../../utils/dateTime';
import {
  Bell,
  Mail,
  Send,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Trash2,
  Eye,
  EyeOff,
  Link2,
  Unlink,
  Shield,
  Sliders,
  History,
  FlaskConical,
} from 'lucide-vue-next';

interface ChannelSummaryCard {
  id: 'IN_APP_CENTER' | 'EMAIL' | 'TELEGRAM';
  name: string;
  provider: string;
  status: string;
  statusLabel: string;
  detailLabel: string;
  description: string;
  isConfigured: boolean;
  enabled: boolean;
}

interface EmailPresetItem {
  code: string;
  label: string;
  transport: 'SMTP' | 'BREVO_API' | 'RESEND_API';
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  helperNote: string;
  secretLabel: string;
  usernameLabel?: string;
}

interface TriggerMatrixRow {
  trigger: string;
  label: string;
  description: string;
  recipient: string;
  inApp: boolean;
  email: boolean;
  telegram: boolean;
  emailLocked?: boolean;
}

interface DeliveryLogItem {
  id: string;
  timestamp: string;
  channel: string;
  channelLabel: string;
  triggerType: string;
  title: string;
  recipient: string;
  status: string;
  success: boolean;
  statusLabel: string;
  message: string;
  latencyMs?: number;
}

const auth = useAuthStore();
const loading = ref(false);
const activeTab = ref<'SETUP' | 'MATRIX' | 'LOGS'>('SETUP');

const canEditCredentials = ref(false);
const encryptionReady = ref(true);
const needsRekey = ref(false);
const webhookPreview = ref<{
  baseUrl: string | null;
  source: string;
  targetUrl: string | null;
  isHttps: boolean;
}>({
  baseUrl: null,
  source: 'NONE',
  targetUrl: null,
  isHttps: false,
});

const presets = ref<EmailPresetItem[]>([]);
const channels = ref<ChannelSummaryCard[]>([]);
const triggerMatrix = ref<TriggerMatrixRow[]>([]);
const recentLogs = ref<DeliveryLogItem[]>([]);

// Form Email
const emailForm = ref({
  emailEnabled: false,
  emailTransport: 'SMTP' as 'SMTP' | 'BREVO_API' | 'RESEND_API',
  emailPresetCode: 'CUSTOM_SMTP',
  smtpHost: '',
  smtpPort: 587,
  smtpSecure: false,
  smtpUsername: '',
  emailSecret: '',
  emailFromName: 'WorkPulse',
  emailFromAddress: '',
  emailReplyTo: '',
  emailTimeoutMs: 8000,
});
const emailMeta = ref({
  hasSecret: false,
  secretMasked: null as string | null,
  lastTestStatus: null as string | null,
  lastTestMessage: null as string | null,
  lastTestLatencyMs: null as number | null,
  lastTestedAt: null as string | null,
  circuitOpen: false,
  circuitOpenUntil: null as string | null,
});
const showEmailSecret = ref(false);
const savingEmail = ref(false);
const deletingEmailSecret = ref(false);

// Form Telegram
const telegramForm = ref({
  telegramEnabled: false,
  telegramBotToken: '',
  telegramTimeoutMs: 8000,
});
const telegramMeta = ref({
  hasBotToken: false,
  botTokenMasked: null as string | null,
  botUsername: null as string | null,
  webhookActive: false,
  webhookUrl: null as string | null,
  lastTestStatus: null as string | null,
  lastTestMessage: null as string | null,
  lastTestLatencyMs: null as number | null,
  lastTestedAt: null as string | null,
  circuitOpen: false,
  circuitOpenUntil: null as string | null,
});
const showTelegramToken = ref(false);
const savingTelegram = ref(false);
const deletingTelegramSecret = ref(false);
const managingWebhook = ref(false);
const syncingManual = ref(false);

// Form Matriks
const savingMatrix = ref(false);

// Form Uji Kirim Nyata
const testChannel = ref<'EMAIL' | 'TELEGRAM'>('EMAIL');
const testRecipient = ref(auth.user?.email || '');
const testSending = ref(false);
const testResult = ref<{
  success: boolean;
  channel: string;
  statusLabel: string;
  message: string;
  latencyMs?: number;
} | null>(null);

const toastMessage = ref('');
const errorMessage = ref('');

function showToast(msg: string, isError = false) {
  if (isError) errorMessage.value = msg;
  else toastMessage.value = msg;
}

const selectedEmailPreset = computed(() =>
  presets.value.find((p) => p.code === emailForm.value.emailPresetCode) || null,
);

function onPresetChange() {
  const preset = selectedEmailPreset.value;
  if (!preset) return;
  emailForm.value.emailTransport = preset.transport;
  if (preset.transport === 'SMTP') {
    if (preset.smtpHost) emailForm.value.smtpHost = preset.smtpHost;
    emailForm.value.smtpPort = preset.smtpPort;
    emailForm.value.smtpSecure = preset.smtpSecure;
  } else {
    emailForm.value.smtpHost = '';
    emailForm.value.smtpPort = 443;
    emailForm.value.smtpSecure = true;
  }
}

function applyChannelViewPayload(data: any) {
  if (!data) return;
  canEditCredentials.value = Boolean(data.canEditCredentials);
  encryptionReady.value = data.encryptionReady !== false;
  needsRekey.value = Boolean(data.needsRekey);
  if (data.webhookPreview) webhookPreview.value = data.webhookPreview;
  if (Array.isArray(data.presets)) presets.value = data.presets;
  if (Array.isArray(data.channels)) channels.value = data.channels;
  if (Array.isArray(data.triggerMatrix)) {
    triggerMatrix.value = data.triggerMatrix.map((row: any) => ({ ...row }));
  }
  if (Array.isArray(data.recentLogs)) recentLogs.value = data.recentLogs;

  if (data.emailConfig) {
    emailForm.value.emailEnabled = Boolean(data.emailConfig.emailEnabled);
    emailForm.value.emailTransport = data.emailConfig.emailTransport || 'SMTP';
    emailForm.value.emailPresetCode = data.emailConfig.emailPresetCode || 'CUSTOM_SMTP';
    emailForm.value.smtpHost = data.emailConfig.smtpHost || '';
    emailForm.value.smtpPort = Number(data.emailConfig.smtpPort || 587);
    emailForm.value.smtpSecure = Boolean(data.emailConfig.smtpSecure);
    emailForm.value.smtpUsername = data.emailConfig.smtpUsername || '';
    emailForm.value.emailSecret = '';
    emailForm.value.emailFromName = data.emailConfig.emailFromName || 'WorkPulse';
    emailForm.value.emailFromAddress = data.emailConfig.emailFromAddress || '';
    emailForm.value.emailReplyTo = data.emailConfig.emailReplyTo || '';
    emailForm.value.emailTimeoutMs = Number(data.emailConfig.emailTimeoutMs || 8000);
    showEmailSecret.value = false;

    emailMeta.value = {
      hasSecret: Boolean(data.emailConfig.hasSecret),
      secretMasked: data.emailConfig.secretMasked || null,
      lastTestStatus: data.emailConfig.lastTestStatus || null,
      lastTestMessage: data.emailConfig.lastTestMessage || null,
      lastTestLatencyMs: data.emailConfig.lastTestLatencyMs ?? null,
      lastTestedAt: data.emailConfig.lastTestedAt || null,
      circuitOpen: Boolean(data.emailConfig.circuitOpen),
      circuitOpenUntil: data.emailConfig.circuitOpenUntil || null,
    };
  }

  if (data.telegramConfig) {
    telegramForm.value.telegramEnabled = Boolean(data.telegramConfig.telegramEnabled);
    telegramForm.value.telegramBotToken = '';
    telegramForm.value.telegramTimeoutMs = Number(data.telegramConfig.telegramTimeoutMs || 8000);
    showTelegramToken.value = false;

    telegramMeta.value = {
      hasBotToken: Boolean(data.telegramConfig.hasBotToken),
      botTokenMasked: data.telegramConfig.botTokenMasked || null,
      botUsername: data.telegramConfig.botUsername || null,
      webhookActive: Boolean(data.telegramConfig.webhookActive),
      webhookUrl: data.telegramConfig.webhookUrl || null,
      lastTestStatus: data.telegramConfig.lastTestStatus || null,
      lastTestMessage: data.telegramConfig.lastTestMessage || null,
      lastTestLatencyMs: data.telegramConfig.lastTestLatencyMs ?? null,
      lastTestedAt: data.telegramConfig.lastTestedAt || null,
      circuitOpen: Boolean(data.telegramConfig.circuitOpen),
      circuitOpenUntil: data.telegramConfig.circuitOpenUntil || null,
    };
  }
}

async function loadChannelConfig() {
  loading.value = true;
  try {
    const res = await apiClient<any>('/notifications/channels');
    applyChannelViewPayload(res?.data ?? res);
  } catch (err: any) {
    showToast(err.message || 'Gagal memuat pengaturan saluran notifikasi.', true);
  } finally {
    loading.value = false;
  }
}

async function handleSaveEmailConfig() {
  savingEmail.value = true;
  try {
    const payload: Record<string, any> = {
      emailEnabled: emailForm.value.emailEnabled,
      emailTransport: emailForm.value.emailTransport,
      emailPresetCode: emailForm.value.emailPresetCode,
      smtpHost: emailForm.value.smtpHost.trim() || undefined,
      smtpPort: Number(emailForm.value.smtpPort) || 587,
      smtpSecure: Boolean(emailForm.value.smtpSecure),
      smtpUsername: emailForm.value.smtpUsername.trim() || undefined,
      emailFromName: emailForm.value.emailFromName.trim() || 'WorkPulse',
      emailFromAddress: emailForm.value.emailFromAddress.trim() || undefined,
      emailReplyTo: emailForm.value.emailReplyTo.trim() || undefined,
      emailTimeoutMs: Number(emailForm.value.emailTimeoutMs) || 8000,
    };
    if (emailForm.value.emailSecret.trim()) {
      payload.emailSecret = emailForm.value.emailSecret.trim();
    }
    const res = await apiClient<any>('/notifications/channels/email', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    applyChannelViewPayload(res?.data ?? res);
    showToast('Konfigurasi saluran Email berhasil disimpan.');
  } catch (err: any) {
    showToast(err.message || 'Gagal menyimpan konfigurasi saluran Email.', true);
  } finally {
    savingEmail.value = false;
  }
}

async function handleDeleteEmailSecret() {
  deletingEmailSecret.value = true;
  try {
    const res = await apiClient<any>('/notifications/channels/email/secret', {
      method: 'DELETE',
    });
    applyChannelViewPayload(res?.data ?? res);
    showToast('Kredensial Email berhasil dihapus dan saluran Email dinonaktifkan.');
  } catch (err: any) {
    showToast(err.message || 'Gagal menghapus kredensial Email.', true);
  } finally {
    deletingEmailSecret.value = false;
  }
}

async function handleSaveTelegramConfig() {
  savingTelegram.value = true;
  try {
    const payload: Record<string, any> = {
      telegramEnabled: telegramForm.value.telegramEnabled,
      telegramTimeoutMs: Number(telegramForm.value.telegramTimeoutMs) || 8000,
    };
    if (telegramForm.value.telegramBotToken.trim()) {
      payload.telegramBotToken = telegramForm.value.telegramBotToken.trim();
    }
    const res = await apiClient<any>('/notifications/channels/telegram', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    applyChannelViewPayload(res?.data ?? res);
    showToast('Konfigurasi saluran Telegram Bot berhasil disimpan.');
  } catch (err: any) {
    showToast(err.message || 'Gagal menyimpan konfigurasi Telegram Bot.', true);
  } finally {
    savingTelegram.value = false;
  }
}

async function handleDeleteTelegramSecret() {
  deletingTelegramSecret.value = true;
  try {
    const res = await apiClient<any>('/notifications/channels/telegram/secret', {
      method: 'DELETE',
    });
    applyChannelViewPayload(res?.data ?? res);
    showToast('Token Bot Telegram dan Webhook berhasil dihapus.');
  } catch (err: any) {
    showToast(err.message || 'Gagal menghapus Token Bot Telegram.', true);
  } finally {
    deletingTelegramSecret.value = false;
  }
}

async function handleRegisterWebhook() {
  managingWebhook.value = true;
  try {
    const res = await apiClient<any>('/notifications/channels/telegram/webhook/register', {
      method: 'POST',
    });
    const data = res?.data ?? res;
    if (data?.configView) applyChannelViewPayload(data.configView);
    else await loadChannelConfig();
    showToast('Webhook Telegram berhasil didaftarkan. Tombol Hubungkan Telegram karyawan kini siap dipakai.');
  } catch (err: any) {
    showToast(err.message || 'Gagal mendaftarkan Webhook Telegram.', true);
  } finally {
    managingWebhook.value = false;
  }
}

async function handleDeleteWebhook() {
  managingWebhook.value = true;
  try {
    const res = await apiClient<any>('/notifications/channels/telegram/webhook', {
      method: 'DELETE',
    });
    applyChannelViewPayload(res?.data ?? res);
    showToast('Webhook Telegram berhasil dinonaktifkan.');
  } catch (err: any) {
    showToast(err.message || 'Gagal menghapus Webhook Telegram.', true);
  } finally {
    managingWebhook.value = false;
  }
}

async function handleSyncTelegramManual() {
  syncingManual.value = true;
  try {
    const res = await apiClient<any>('/notifications/channels/telegram/sync-manual', {
      method: 'POST',
    });
    const data = res?.data ?? res;
    showToast(data?.message || 'Sinkronisasi manual pesan bot selesai.');
  } catch (err: any) {
    showToast(err.message || 'Gagal menyinkronkan pesan bot secara manual.', true);
  } finally {
    syncingManual.value = false;
  }
}

async function handleSaveTriggerMatrix() {
  savingMatrix.value = true;
  try {
    const res = await apiClient<any>('/notifications/channels/trigger-matrix', {
      method: 'PUT',
      body: JSON.stringify({
        items: triggerMatrix.value.map((row) => ({
          trigger: row.trigger,
          email: row.emailLocked ? true : Boolean(row.email),
          telegram: Boolean(row.telegram),
        })),
      }),
    });
    applyChannelViewPayload(res?.data ?? res);
    showToast('Matriks pemicu saluran berhasil disimpan.');
  } catch (err: any) {
    showToast(err.message || 'Gagal menyimpan matriks pemicu.', true);
  } finally {
    savingMatrix.value = false;
  }
}

async function handleTestDelivery() {
  const recipient = testRecipient.value.trim();
  if (!recipient) {
    showToast('Target penerima uji wajib diisi.', true);
    return;
  }
  if (testChannel.value === 'EMAIL' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    showToast('Masukkan alamat email tujuan yang valid.', true);
    return;
  }
  if (testChannel.value === 'TELEGRAM' && !/^-?\d{5,20}$/.test(recipient)) {
    showToast('Telegram Chat ID harus berupa angka 5 sampai 20 digit.', true);
    return;
  }

  testSending.value = true;
  testResult.value = null;
  try {
    const res = await apiClient<any>('/notifications/channels/test', {
      method: 'POST',
      body: JSON.stringify({
        channel: testChannel.value,
        recipient,
        eventType: 'CHANNEL_TEST',
      }),
    });
    const data = res?.data ?? res;
    testResult.value = {
      success: Boolean(data?.success),
      channel: data?.channel || testChannel.value,
      statusLabel: data?.statusLabel || (data?.success ? 'Terkirim' : 'Gagal'),
      message: data?.message || 'Pengujian selesai.',
      latencyMs: data?.latencyMs,
    };
    showToast(data?.message || 'Pengujian kirim selesai.', !data?.success);
    await loadChannelConfig();
  } catch (err: any) {
    testResult.value = {
      success: false,
      channel: testChannel.value,
      statusLabel: 'Gagal',
      message: err.message || 'Pengujian kirim gagal.',
    };
    showToast(err.message || 'Pengujian kirim gagal.', true);
  } finally {
    testSending.value = false;
  }
}

function getCardBadgeClass(status: string): string {
  if (status === 'ACTIVE') return 'badge-green';
  if (status === 'CIRCUIT_OPEN') return 'badge-red';
  if (status === 'INACTIVE') return 'badge-amber';
  return 'badge-slate';
}

function formatTriggerLabel(code: string): string {
  const found = triggerMatrix.value.find((t) => t.trigger === code);
  if (found) return found.label;
  if (code === 'CHANNEL_TEST') return 'Uji Kirim Saluran';
  return code;
}

onMounted(() => {
  loadChannelConfig();
});
</script>

<template>
  <div class="channel-page">
    <TopBar breadcrumb="Administration / Saluran Notifikasi" />

    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = ''"
      @clear-error="errorMessage = ''"
    />

    <div class="page-content">
      <div class="page-head">
        <div>
          <p class="eyebrow">INTEGRASI EMAIL &amp; TELEGRAM BOT</p>
          <h1>Pengaturan Saluran Notifikasi</h1>
          <p class="subtitle">
            Kelola sambungan Email (SMTP / HTTP API), Bot Telegram kantor, matriks 12 pemicu, dan riwayat pengiriman keluar.
          </p>
        </div>
        <button type="button" class="btn btn-secondary" :disabled="loading" @click="loadChannelConfig">
          <RefreshCw :size="15" :class="{ spin: loading }" />
          <span>Muat Ulang</span>
        </button>
      </div>

      <!-- Spanduk Peringatan Cerdas -->
      <div v-if="!encryptionReady" class="alert-banner alert-danger" data-testid="banner-encryption-missing">
        <AlertCircle :size="18" />
        <div>
          <strong>Kunci Enkripsi Server Belum Diatur:</strong> Variabel <code>NOTIFICATION_ENCRYPTION_KEY</code> atau
          <code>AI_CONFIG_ENCRYPTION_KEY</code> minimal 32 karakter belum dipasang di server, sehingga sandi Email dan Token Bot belum dapat disimpan.
        </div>
      </div>

      <div v-if="needsRekey" class="alert-banner alert-danger" data-testid="banner-needs-rekey">
        <AlertTriangle :size="18" />
        <div>
          <strong>Kunci Enkripsi Server Berubah:</strong> Kredensial tersimpan tidak dapat dibuka dengan kunci saat ini.
          Masukkan ulang sandi Email dan/atau Token Bot Telegram lalu klik Simpan.
        </div>
      </div>

      <div
        v-if="emailMeta.circuitOpen || telegramMeta.circuitOpen"
        class="alert-banner alert-warning"
        data-testid="banner-circuit-open"
      >
        <AlertTriangle :size="18" />
        <div>
          <strong>Jeda Gangguan Sementara Aktif:</strong>
          <span v-if="emailMeta.circuitOpen">
            Saluran Email dijeda sementara sampai {{ formatDateTimeWib(emailMeta.circuitOpenUntil || '') }}.
          </span>
          <span v-if="telegramMeta.circuitOpen">
            Saluran Telegram Bot dijeda sementara sampai {{ formatDateTimeWib(telegramMeta.circuitOpenUntil || '') }}.
          </span>
          Periksa kredensial lalu jalankan Uji Kirim untuk memulihkan.
        </div>
      </div>

      <!-- 3 Kartu Status Saluran Nyata -->
      <div class="cards-grid">
        <div
          v-for="ch in channels"
          :key="ch.id"
          class="status-card"
          :data-channel-card="ch.id"
        >
          <div class="status-card-top">
            <div class="card-icon">
              <Bell v-if="ch.id === 'IN_APP_CENTER'" :size="18" />
              <Mail v-else-if="ch.id === 'EMAIL'" :size="18" />
              <Send v-else :size="18" />
            </div>
            <span class="status-badge" :class="getCardBadgeClass(ch.status)">
              {{ ch.statusLabel }}
            </span>
          </div>
          <h3>{{ ch.name }}</h3>
          <p class="card-detail">{{ ch.detailLabel }}</p>
          <p class="card-desc">{{ ch.description }}</p>
        </div>
      </div>

      <!-- 3 Tab Rapi -->
      <div class="nav-tabs" role="tablist">
        <button
          id="tabSetup"
          type="button"
          class="nav-tab"
          :class="{ active: activeTab === 'SETUP' }"
          @click="activeTab = 'SETUP'"
        >
          <Shield :size="15" />
          <span>Pengaturan &amp; Uji Saluran</span>
        </button>
        <button
          id="tabMatrix"
          type="button"
          class="nav-tab"
          :class="{ active: activeTab === 'MATRIX' }"
          @click="activeTab = 'MATRIX'"
        >
          <Sliders :size="15" />
          <span>Matriks Pemicu ({{ triggerMatrix.length }})</span>
        </button>
        <button
          id="tabLogs"
          type="button"
          class="nav-tab"
          :class="{ active: activeTab === 'LOGS' }"
          @click="activeTab = 'LOGS'"
        >
          <History :size="15" />
          <span>Riwayat Pengiriman ({{ recentLogs.length }})</span>
        </button>
      </div>

      <!-- TAB 1: PENGATURAN & UJI SALURAN -->
      <div v-if="activeTab === 'SETUP'" class="tab-section">
        <div v-if="!canEditCredentials" class="info-box" data-testid="hrga-readonly-notice">
          <Shield :size="18" />
          <div>
            <strong>Akses Pemantauan HRGA:</strong> Pengaturan kredensial rahasia (Kata Sandi SMTP, Kunci API Email, dan Token Bot Telegram)
            dikelola khusus oleh <strong>Admin Sistem</strong> dan <strong>Direktur</strong>. Anda tetap dapat memantau status saluran,
            melakukan uji kirim di bawah, mengatur <strong>Matriks Pemicu</strong>, serta melihat <strong>Riwayat Pengiriman</strong>.
          </div>
        </div>

        <div v-if="canEditCredentials" class="config-grid">
          <!-- Panel 1: Konfigurasi Email -->
          <section class="panel" data-testid="email-config-panel">
            <div class="panel-head">
              <div>
                <h2><Mail :size="17" /> Pengaturan Saluran Email</h2>
                <p class="panel-sub">Mendukung SMTP kantor/Gmail/Microsoft 365 serta Brevo / Resend HTTP API.</p>
              </div>
              <label class="toggle-wrap">
                <input v-model="emailForm.emailEnabled" type="checkbox" />
                <span>Aktifkan Email</span>
              </label>
            </div>

            <form class="form-body" @submit.prevent="handleSaveEmailConfig">
              <div class="field">
                <label for="emailPreset">Pilihan Penyedia Email</label>
                <select id="emailPreset" v-model="emailForm.emailPresetCode" @change="onPresetChange">
                  <option v-for="p in presets" :key="p.code" :value="p.code">
                    {{ p.label }}
                  </option>
                </select>
                <small v-if="selectedEmailPreset" class="field-hint">{{ selectedEmailPreset.helperNote }}</small>
              </div>

              <div v-if="emailForm.emailTransport === 'SMTP'" class="field-row-2">
                <div class="field">
                  <label for="smtpHost">Host Server SMTP</label>
                  <input id="smtpHost" v-model="emailForm.smtpHost" type="text" placeholder="smtp.gmail.com" />
                </div>
                <div class="field-row-compact">
                  <div class="field">
                    <label for="smtpPort">Port</label>
                    <input id="smtpPort" v-model.number="emailForm.smtpPort" type="number" min="1" max="65535" />
                  </div>
                  <div class="field checkbox-inline">
                    <label>
                      <input v-model="emailForm.smtpSecure" type="checkbox" />
                      <span>SSL/TLS (465)</span>
                    </label>
                  </div>
                </div>
              </div>

              <div v-if="emailForm.emailTransport === 'SMTP'" class="field">
                <label for="smtpUsername">{{ selectedEmailPreset?.usernameLabel || 'Nama Pengguna SMTP' }}</label>
                <input id="smtpUsername" v-model="emailForm.smtpUsername" type="text" placeholder="noreply@perusahaan.com" />
              </div>

              <div class="field">
                <label for="emailSecret">
                  {{ selectedEmailPreset?.secretLabel || 'Kata Sandi SMTP / Kunci API Email' }}
                  <span v-if="emailMeta.hasSecret" class="saved-chip">Tersimpan {{ emailMeta.secretMasked }}</span>
                </label>
                <div class="secret-input-row">
                  <input
                    id="emailSecret"
                    v-model="emailForm.emailSecret"
                    :type="showEmailSecret ? 'text' : 'password'"
                    autocomplete="new-password"
                    :placeholder="emailMeta.hasSecret ? 'Kosongkan jika tidak ingin mengganti' : 'Masukkan sandi atau Kunci API'"
                  />
                  <button
                    v-if="emailForm.emailSecret.length > 0"
                    type="button"
                    class="icon-btn"
                    title="Lihat / sembunyikan"
                    @click="showEmailSecret = !showEmailSecret"
                  >
                    <EyeOff v-if="showEmailSecret" :size="16" />
                    <Eye v-else :size="16" />
                  </button>
                </div>
              </div>

              <div class="field-row-2">
                <div class="field">
                  <label for="emailFromName">Nama Pengirim</label>
                  <input id="emailFromName" v-model="emailForm.emailFromName" type="text" placeholder="WorkPulse Dutamedia" />
                </div>
                <div class="field">
                  <label for="emailFromAddress">Alamat Email Pengirim</label>
                  <input id="emailFromAddress" v-model="emailForm.emailFromAddress" type="email" placeholder="noreply@perusahaan.com" />
                </div>
              </div>

              <div class="field-row-2">
                <div class="field">
                  <label for="emailReplyTo">Alamat Balas / Reply-To (Opsional)</label>
                  <input id="emailReplyTo" v-model="emailForm.emailReplyTo" type="email" placeholder="hrga@perusahaan.com" />
                </div>
                <div class="field">
                  <label for="emailTimeoutMs">Batas Waktu Tunggu (ms)</label>
                  <input id="emailTimeoutMs" v-model.number="emailForm.emailTimeoutMs" type="number" min="3000" max="20000" />
                </div>
              </div>

              <div class="form-actions">
                <button type="submit" class="btn btn-primary" :disabled="savingEmail || !encryptionReady">
                  {{ savingEmail ? 'Menyimpan...' : 'Simpan Konfigurasi Email' }}
                </button>
                <button
                  v-if="emailMeta.hasSecret"
                  type="button"
                  class="btn btn-danger-outline"
                  :disabled="deletingEmailSecret"
                  @click="handleDeleteEmailSecret"
                >
                  <Trash2 :size="14" />
                  <span>{{ deletingEmailSecret ? 'Menghapus...' : 'Hapus Kredensial Email' }}</span>
                </button>
              </div>
            </form>
          </section>

          <!-- Panel 2: Konfigurasi Telegram Bot -->
          <section class="panel" data-testid="telegram-config-panel">
            <div class="panel-head">
              <div>
                <h2><Send :size="17" /> Pengaturan Telegram Bot</h2>
                <p class="panel-sub">Sambungkan Bot Telegram kantor dari @BotFather agar karyawan cukup klik 1 tombol dari Profil Saya.</p>
              </div>
              <label class="toggle-wrap">
                <input v-model="telegramForm.telegramEnabled" type="checkbox" />
                <span>Aktifkan Telegram</span>
              </label>
            </div>

            <form class="form-body" @submit.prevent="handleSaveTelegramConfig">
              <div class="field">
                <label for="telegramBotToken">
                  Token Bot Telegram (@BotFather)
                  <span v-if="telegramMeta.hasBotToken" class="saved-chip">Tersimpan {{ telegramMeta.botTokenMasked }}</span>
                </label>
                <div class="secret-input-row">
                  <input
                    id="telegramBotToken"
                    v-model="telegramForm.telegramBotToken"
                    :type="showTelegramToken ? 'text' : 'password'"
                    autocomplete="new-password"
                    :placeholder="telegramMeta.hasBotToken ? 'Kosongkan jika tidak ingin mengganti token' : 'Contoh: 123456789:AAH...'"
                  />
                  <button
                    v-if="telegramForm.telegramBotToken.length > 0"
                    type="button"
                    class="icon-btn"
                    title="Lihat / sembunyikan"
                    @click="showTelegramToken = !showTelegramToken"
                  >
                    <EyeOff v-if="showTelegramToken" :size="16" />
                    <Eye v-else :size="16" />
                  </button>
                </div>
                <small v-if="telegramMeta.botUsername" class="field-hint text-ok">
                  Bot terverifikasi: <strong>@{{ telegramMeta.botUsername }}</strong>
                </small>
              </div>

              <div class="field">
                <label for="telegramTimeoutMs">Batas Waktu Tunggu (ms)</label>
                <input id="telegramTimeoutMs" v-model.number="telegramForm.telegramTimeoutMs" type="number" min="3000" max="20000" />
              </div>

              <div class="webhook-box">
                <div class="webhook-head">
                  <strong>Penerima Pesan Otomatis Bot (Webhook)</strong>
                  <span class="status-badge" :class="telegramMeta.webhookActive ? 'badge-green' : 'badge-slate'">
                    {{ telegramMeta.webhookActive ? 'Aktif' : 'Belum Aktif' }}
                  </span>
                </div>
                <p class="field-hint">
                  Webhook membuat tombol <strong>Hubungkan Telegram</strong> di Profil Saya otomatis mengenali akun saat karyawan menekan tombol Start di Telegram.
                </p>
                <div class="webhook-url">
                  <span>Alamat Tujuan Server:</span>
                  <code>{{ webhookPreview.targetUrl || 'Belum diatur (isi BACKEND_PUBLIC_URL / APP_PUBLIC_URL berawalan https://)' }}</code>
                </div>
                <div class="webhook-actions">
                  <button
                    type="button"
                    class="btn btn-secondary"
                    :disabled="managingWebhook || !telegramMeta.hasBotToken || !webhookPreview.isHttps"
                    @click="handleRegisterWebhook"
                  >
                    <Link2 :size="14" />
                    <span>{{ telegramMeta.webhookActive ? 'Daftarkan Ulang Webhook' : 'Daftarkan Webhook' }}</span>
                  </button>
                  <button
                    v-if="telegramMeta.webhookActive"
                    type="button"
                    class="btn btn-danger-outline"
                    :disabled="managingWebhook"
                    @click="handleDeleteWebhook"
                  >
                    <Unlink :size="14" />
                    <span>Hapus Webhook</span>
                  </button>
                  <button
                    v-if="!telegramMeta.webhookActive && telegramMeta.hasBotToken"
                    type="button"
                    class="btn btn-secondary"
                    :disabled="syncingManual"
                    @click="handleSyncTelegramManual"
                  >
                    <RefreshCw :size="14" :class="{ spin: syncingManual }" />
                    <span>Sinkronkan Pesan Bot (Manual)</span>
                  </button>
                </div>
              </div>

              <div class="form-actions">
                <button type="submit" class="btn btn-primary" :disabled="savingTelegram || !encryptionReady">
                  {{ savingTelegram ? 'Menyimpan...' : 'Simpan Konfigurasi Telegram' }}
                </button>
                <button
                  v-if="telegramMeta.hasBotToken"
                  type="button"
                  class="btn btn-danger-outline"
                  :disabled="deletingTelegramSecret"
                  @click="handleDeleteTelegramSecret"
                >
                  <Trash2 :size="14" />
                  <span>{{ deletingTelegramSecret ? 'Menghapus...' : 'Hapus Token Bot' }}</span>
                </button>
              </div>
            </form>
          </section>
        </div>

        <!-- Panel 3: Uji Kirim Nyata (Admin Sistem, Direktur, & HRGA) -->
        <section class="panel test-panel" data-testid="test-delivery-panel">
          <div class="panel-head">
            <div>
              <h2><FlaskConical :size="17" /> Uji Kirim Pesan Nyata</h2>
              <p class="panel-sub">Kirim 1 pesan percobaan langsung ke Email atau Chat ID Telegram tujuan untuk memastikan sambungan bekerja.</p>
            </div>
          </div>

          <form class="test-form" @submit.prevent="handleTestDelivery">
            <div class="field">
              <label for="testChannel">Saluran Uji</label>
              <select id="testChannel" v-model="testChannel">
                <option value="EMAIL">Email (SMTP / HTTP API)</option>
                <option value="TELEGRAM">Telegram Bot (Chat ID)</option>
              </select>
            </div>
            <div class="field flex-grow">
              <label for="testRecipient">
                {{ testChannel === 'EMAIL' ? 'Alamat Email Tujuan' : 'Telegram Chat ID Tujuan (Angka)' }}
              </label>
              <input
                id="testRecipient"
                v-model="testRecipient"
                type="text"
                :placeholder="testChannel === 'EMAIL' ? 'nama@gmail.com' : 'Contoh: 123456789'"
              />
            </div>
            <button type="submit" class="btn btn-primary" :disabled="testSending">
              <Send :size="14" />
              <span>{{ testSending ? 'Mengirim...' : 'Kirim Pesan Uji Nyata' }}</span>
            </button>
          </form>

          <div
            v-if="testResult"
            class="test-result-box"
            :class="testResult.success ? 'res-ok' : 'res-fail'"
            data-testid="test-result-box"
          >
            <CheckCircle2 v-if="testResult.success" :size="18" />
            <AlertCircle v-else :size="18" />
            <div>
              <strong>Hasil Uji Kirim: {{ testResult.statusLabel }}</strong>
              <span v-if="testResult.latencyMs !== undefined"> ({{ testResult.latencyMs }} ms)</span>
              <p>{{ testResult.message }}</p>
            </div>
          </div>
        </section>
      </div>

      <!-- TAB 2: MATRIKS 12 PEMICU -->
      <div v-else-if="activeTab === 'MATRIX'" class="tab-section">
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Matriks 12 Pemicu Saluran Notifikasi</h2>
              <p class="panel-sub">
                Tentukan kejadian penting mana saja yang diteruskan ke Email Perusahaan dan Telegram agar karyawan tidak dibanjiri pesan ringan.
              </p>
            </div>
            <button
              id="btnSaveMatrix"
              type="button"
              class="btn btn-primary"
              :disabled="savingMatrix"
              @click="handleSaveTriggerMatrix"
            >
              {{ savingMatrix ? 'Menyimpan...' : 'Simpan Matriks Pemicu' }}
            </button>
          </div>

          <div class="table-scroll">
            <table class="data-table matrix-table">
              <thead>
                <tr>
                  <th>Kejadian Pemicu &amp; Penerima</th>
                  <th class="col-center">Dalam Aplikasi</th>
                  <th class="col-center">Email</th>
                  <th class="col-center">Telegram</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in triggerMatrix" :key="row.trigger">
                  <td>
                    <strong>{{ row.label }}</strong>
                    <div class="cell-sub">{{ row.description }}</div>
                    <div class="cell-meta">Penerima: {{ row.recipient }}</div>
                  </td>
                  <td class="col-center">
                    <span class="status-badge" :class="row.inApp ? 'badge-green' : 'badge-slate'">
                      {{ row.inApp ? 'Selalu Aktif' : 'Akun Belum Aktif' }}
                    </span>
                  </td>
                  <td class="col-center">
                    <input
                      v-model="row.email"
                      type="checkbox"
                      :disabled="row.emailLocked"
                      :aria-label="`Email untuk ${row.label}`"
                    />
                    <div v-if="row.emailLocked" class="locked-note">Wajib</div>
                  </td>
                  <td class="col-center">
                    <input
                      v-model="row.telegram"
                      type="checkbox"
                      :aria-label="`Telegram untuk ${row.label}`"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <!-- TAB 3: RIWAYAT PENGIRIMAN (30 TERAKHIR) -->
      <div v-else class="tab-section">
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Riwayat Pengiriman Saluran Luar (30 Terakhir)</h2>
              <p class="panel-sub">
                Catatan pengiriman Email dan Telegram dengan alamat penerima tersamar (tanpa menyimpan token atau tautan rahasia).
              </p>
            </div>
          </div>

          <div class="table-scroll">
            <table class="data-table log-table">
              <thead>
                <tr>
                  <th>Waktu (WIB)</th>
                  <th>Saluran</th>
                  <th>Pemicu</th>
                  <th>Penerima</th>
                  <th>Status</th>
                  <th>Respon</th>
                  <th>Ringkasan / Catatan</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="recentLogs.length === 0">
                  <td colspan="7" class="empty-cell">Belum ada riwayat pengiriman Email atau Telegram.</td>
                </tr>
                <tr v-for="log in recentLogs" :key="log.id">
                  <td class="nowrap">{{ formatDateTimeWib(log.timestamp) }}</td>
                  <td>{{ log.channelLabel }}</td>
                  <td>{{ formatTriggerLabel(log.triggerType) }}</td>
                  <td><code>{{ log.recipient }}</code></td>
                  <td>
                    <span class="status-badge" :class="log.success ? 'badge-green' : 'badge-red'">
                      {{ log.statusLabel }}
                    </span>
                  </td>
                  <td class="nowrap">{{ log.latencyMs !== undefined ? `${log.latencyMs} ms` : '-' }}</td>
                  <td class="log-msg">{{ log.message }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.channel-page {
  min-height: 100vh;
  background: var(--bg-page, #f8fafc);
}
.page-content {
  max-width: 1200px;
  margin: 0 auto;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.page-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}
.eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #0f766e;
  margin: 0 0 4px;
}
h1 {
  margin: 0;
  font-size: 24px;
  color: #0f172a;
}
.subtitle {
  margin: 6px 0 0;
  color: #475569;
  font-size: 14px;
}
.alert-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 16px;
  border-radius: 10px;
  font-size: 13px;
  line-height: 1.5;
}
.alert-danger {
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #991b1b;
}
.alert-warning {
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #92400e;
}
.info-box {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 16px;
  background: #f0fdfa;
  border: 1px solid #99f6e4;
  border-radius: 10px;
  color: #134e4a;
  font-size: 13px;
  line-height: 1.5;
}
.cards-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.status-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.status-card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}
.card-icon {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: #f0fdfa;
  color: #0f766e;
  display: flex;
  align-items: center;
  justify-content: center;
}
.status-card h3 {
  margin: 0;
  font-size: 15px;
  color: #0f172a;
}
.card-detail {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: #334155;
}
.card-desc {
  margin: 0;
  font-size: 12px;
  color: #64748b;
  line-height: 1.45;
}
.status-badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}
.badge-green { background: #dcfce7; color: #166534; }
.badge-amber { background: #fef3c7; color: #92400e; }
.badge-red { background: #fee2e2; color: #991b1b; }
.badge-slate { background: #f1f5f9; color: #475569; }
.nav-tabs {
  display: flex;
  gap: 8px;
  border-bottom: 1px solid #e2e8f0;
  padding-bottom: 8px;
  flex-wrap: wrap;
}
.nav-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: #475569;
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
}
.nav-tab.active {
  background: #0f766e;
  color: #ffffff;
}
.tab-section {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.config-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}
.panel {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  overflow: hidden;
}
.panel-head {
  padding: 16px 20px;
  border-bottom: 1px solid #f1f5f9;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}
.panel-head h2 {
  margin: 0;
  font-size: 16px;
  color: #0f172a;
  display: flex;
  align-items: center;
  gap: 8px;
}
.panel-sub {
  margin: 4px 0 0;
  font-size: 12px;
  color: #64748b;
}
.toggle-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #0f172a;
  cursor: pointer;
}
.form-body {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.field label {
  font-size: 12px;
  font-weight: 600;
  color: #334155;
  display: flex;
  align-items: center;
  gap: 8px;
}
.field input[type='text'],
.field input[type='email'],
.field input[type='password'],
.field input[type='number'],
.field select {
  padding: 9px 11px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-size: 13px;
  color: #0f172a;
  background: #ffffff;
}
.field-hint {
  font-size: 12px;
  color: #64748b;
  line-height: 1.4;
}
.text-ok {
  color: #166534;
}
.saved-chip {
  font-size: 11px;
  background: #dcfce7;
  color: #166534;
  padding: 2px 7px;
  border-radius: 6px;
  font-weight: 600;
}
.field-row-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.field-row-compact {
  display: grid;
  grid-template-columns: 90px 1fr;
  gap: 10px;
  align-items: end;
}
.checkbox-inline label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 0;
  cursor: pointer;
}
.secret-input-row {
  display: flex;
  gap: 6px;
}
.secret-input-row input {
  flex: 1;
}
.icon-btn {
  padding: 0 10px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  background: #f8fafc;
  color: #334155;
  cursor: pointer;
}
.webhook-box {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.webhook-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
}
.webhook-url {
  font-size: 12px;
  color: #334155;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.webhook-url code {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 6px 8px;
  word-break: break-all;
  font-size: 11px;
}
.webhook-actions,
.form-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 4px;
}
.test-form {
  padding: 16px 20px;
  display: flex;
  align-items: flex-end;
  gap: 12px;
  flex-wrap: wrap;
}
.flex-grow {
  flex: 1;
  min-width: 220px;
}
.test-result-box {
  margin: 0 20px 18px;
  padding: 12px 14px;
  border-radius: 8px;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-size: 13px;
}
.test-result-box p {
  margin: 4px 0 0;
}
.res-ok {
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  color: #166534;
}
.res-fail {
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #991b1b;
}
.table-scroll {
  overflow-x: auto;
}
.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.data-table th,
.data-table td {
  padding: 12px 16px;
  border-bottom: 1px solid #f1f5f9;
  text-align: left;
  vertical-align: top;
}
.data-table th {
  background: #f8fafc;
  color: #475569;
  font-weight: 600;
  font-size: 12px;
}
.col-center {
  text-align: center !important;
  white-space: nowrap;
}
.cell-sub {
  font-size: 12px;
  color: #475569;
  margin-top: 2px;
}
.cell-meta {
  font-size: 11px;
  color: #64748b;
  margin-top: 2px;
}
.locked-note {
  font-size: 10px;
  color: #64748b;
  margin-top: 2px;
}
.empty-cell {
  text-align: center !important;
  color: #64748b;
  padding: 28px !important;
}
.nowrap {
  white-space: nowrap;
}
.log-msg {
  max-width: 340px;
  font-size: 12px;
  color: #334155;
}
.btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  border: 1px solid transparent;
  cursor: pointer;
}
.btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.btn-primary {
  background: #0f766e;
  color: #ffffff;
}
.btn-secondary {
  background: #ffffff;
  border-color: #cbd5e1;
  color: #0f172a;
}
.btn-danger-outline {
  background: #ffffff;
  border-color: #fca5a5;
  color: #b91c1c;
}
.spin {
  animation: spin 1s linear infinite;
}
@keyframes spin {
  to { transform: rotate(360deg); }
}
@media (max-width: 960px) {
  .cards-grid,
  .config-grid,
  .field-row-2 {
    grid-template-columns: 1fr;
  }
}
</style>
