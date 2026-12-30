<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useAuthStore } from '../../stores/auth';
import { getLandingRouteForRole } from '../../router/navigation';
import { Eye, EyeOff, ShieldCheck, AlertCircle, AlertTriangle, Info, Target, Flag, Users } from 'lucide-vue-next';
import { APP_CONFIG } from '../../config/app';

const REMEMBERED_EMAIL_KEY = 'wp_remembered_email';

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();

const email = ref('');
const password = ref('');
const rememberMe = ref(false);
const showPassword = ref(false);
const showForgotPasswordInfo = ref(false);
const errorMessage = ref<string | null>(null);
const noticeMessage = ref<string | null>(null);
const emailError = ref<string | null>(null);
const passwordError = ref<string | null>(null);

// Client-side rate-limit lockout guard (Defense-in-depth: max 5 failed attempts)
const failedAttempts = ref(0);
const lockoutSecondsRemaining = ref(0);
let lockoutTimer: any = null;

onMounted(() => {
  if (route.query.activated === '1') {
    noticeMessage.value = 'Aktivasi berhasil! Silakan masuk dengan kata sandi baru Anda.';
  } else if (route.query.reset === '1') {
    noticeMessage.value = 'Kata sandi baru berhasil disimpan! Silakan masuk dengan kata sandi baru Anda.';
  }

  const queryEmail = typeof route.query.email === 'string' ? route.query.email.trim() : '';
  if (queryEmail) {
    email.value = queryEmail;
  } else if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const remembered = window.localStorage.getItem(REMEMBERED_EMAIL_KEY);
      if (remembered) {
        email.value = remembered;
        rememberMe.value = true;
      }
    } catch {
      // Abaikan error storage
    }
  }
});

watch(rememberMe, (checked) => {
  if (!checked && typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    } catch {
      // Abaikan error storage
    }
  }
});

function triggerLockout(durationSeconds = 30) {
  lockoutSecondsRemaining.value = durationSeconds;
  errorMessage.value = null;

  if (lockoutTimer) clearInterval(lockoutTimer);
  lockoutTimer = setInterval(() => {
    lockoutSecondsRemaining.value--;
    if (lockoutSecondsRemaining.value <= 0) {
      clearInterval(lockoutTimer);
      lockoutTimer = null;
      failedAttempts.value = 0;
      errorMessage.value = null;
    }
  }, 1000);
}

onUnmounted(() => {
  if (lockoutTimer) {
    clearInterval(lockoutTimer);
  }
});

function validate(): boolean {
  let valid = true;
  emailError.value = null;
  passwordError.value = null;
  errorMessage.value = null;

  if (!email.value.trim()) {
    emailError.value = 'Alamat email wajib diisi.';
    valid = false;
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
    emailError.value = 'Format alamat email tidak valid.';
    valid = false;
  }

  if (!password.value) {
    passwordError.value = 'Kata sandi wajib diisi.';
    valid = false;
  } else if (password.value.length < 8) {
    passwordError.value = 'Kata sandi minimal 8 karakter.';
    valid = false;
  }

  return valid;
}

async function handleLogin() {
  if (lockoutSecondsRemaining.value > 0) {
    return;
  }
  if (!validate()) return;

  try {
    await authStore.login(email.value, password.value);
    failedAttempts.value = 0;

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        if (rememberMe.value) {
          window.localStorage.setItem(REMEMBERED_EMAIL_KEY, email.value.trim());
        } else {
          window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
      } catch {
        // Abaikan error storage
      }
    }

    // Kembali ke halaman yang semula dituju (bila ada & aman), jika tidak ke landing page peran
    const redirect = route.query.redirect;
    const safeRedirect =
      typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : null;
    const landing = getLandingRouteForRole(authStore.user);
    router.push(safeRedirect || landing);
  } catch (err: any) {
    if (err?.code === 'UPSTREAM_RATE_LIMIT') {
      // JANGAN kunci form: pembatasan sementara berasal dari penghubung/hosting (429 non-backend)
      errorMessage.value =
        err.message ||
        'Permintaan sementara dibatasi oleh layanan penghubung/hosting (kode 429). Silakan tunggu sebentar lalu coba kembali.';
    } else if (
      err?.code === 'AUTH_RATE_LIMIT_EXCEEDED' ||
      (typeof err?.message === 'string' && err.message.includes('ThrottlerException'))
    ) {
      triggerLockout(30);
    } else if (
      err?.statusCode === 401 ||
      err?.code === 'AUTH_INVALID_CREDENTIALS' ||
      (typeof err?.message === 'string' && err.message.includes('kata sandi tidak valid'))
    ) {
      failedAttempts.value++;
      if (failedAttempts.value >= 5) {
        triggerLockout(30);
      } else {
        errorMessage.value = err.message || 'Alamat email atau kata sandi tidak valid.';
      }
    } else if (err?.code === 'NETWORK_ERROR' || err?.statusCode === 0 || !err?.statusCode) {
      // Tidak ada balasan sama sekali dari server (jaringan terputus): JANGAN dihitung salah kata sandi
      errorMessage.value =
        'Tidak dapat terhubung ke server. Periksa koneksi internet Anda atau coba kembali beberapa saat lagi.';
    } else {
      // Tampilkan pesan asli untuk error HTTP lainnya (400, 403, 500, 502, 503, 504)
      errorMessage.value =
        (typeof err?.message === 'string' && err.message.trim()) ||
        'Terjadi kesalahan saat memproses permintaan masuk. Silakan coba kembali.';
    }
  }
}
</script>

<template>
  <div class="app-container">
    <!-- Kolom Kiri: Brand Hero & Narasi Sistem -->
    <aside class="brand-story">
      <div class="brand-header">
        <div class="brand-mark">WP</div>
        <div>
          <div class="brand-title">WorkPulse</div>
          <div class="brand-tagline">{{ APP_CONFIG.organization }}</div>
        </div>
      </div>

      <div class="brand-content">
        <h1>Komitmen jelas,<br>hambatan tuntas</h1>
        <p>
          Platform transparansi kerja harian untuk mengenali risiko sejak dini dan memastikan hambatan operasional ditangani secara objektif dan terukur
        </p>

        <div class="feature-pillars">
          <div class="pillar-item">
            <div class="pillar-icon">
              <Target :size="16" />
            </div>
            <div class="pillar-text">
              <strong>Komitmen Harian</strong>
              <span>Tetapkan 1–3 komitmen kerja utama yang realistis untuk diselesaikan hari ini.</span>
            </div>
          </div>
          <div class="pillar-item">
            <div class="pillar-icon">
              <Flag :size="16" />
            </div>
            <div class="pillar-text">
              <strong>Pelaporan Hambatan Kerja</strong>
              <span>Sampaikan hal yang menghambat pekerjaan atau koordinasi agar dapat segera ditindaklanjuti.</span>
            </div>
          </div>
          <div class="pillar-item">
            <div class="pillar-icon">
              <Users :size="16" />
            </div>
            <div class="pillar-text">
              <strong>Kemitraan & Dukungan Tim</strong>
              <span>Bangun keselarasan kerja dan saling dukung untuk mencapai tujuan bersama.</span>
            </div>
          </div>
        </div>
      </div>

      <div class="brand-footer">
        <span>{{ APP_CONFIG.name }} {{ APP_CONFIG.version }}</span>
        <span>Internal Workspace Environment</span>
      </div>
    </aside>

    <!-- Kolom Kanan: Interactive Form Area -->
    <main class="interactive-main">
      <div class="card-wrapper">
        <div class="mobile-brand-header" data-testid="mobile-brand-header">
          <div class="brand-mark">WP</div>
          <div>
            <div class="mobile-brand-title">WorkPulse</div>
            <div class="mobile-brand-sub">{{ APP_CONFIG.organization }}</div>
          </div>
        </div>
        <div class="form-card">
          <!-- Tab Switcher -->
          <div class="tab-switcher">
            <button class="tab-btn active" type="button">Masuk Sistem</button>
            <router-link to="/activate" class="tab-btn">Aktivasi Akun</router-link>
          </div>

          <h2>Masuk ke WorkPulse</h2>
          <p class="lead-text">Masukkan alamat email akun WorkPulse dan kata sandi Anda.</p>

          <!-- Banner Info Sambutan Pasca-Aktivasi -->
          <div v-if="noticeMessage" class="alert-banner info" data-testid="login-notice-banner" role="status">
            <Info :size="18" class="alert-icon" />
            <div>{{ noticeMessage }}</div>
          </div>

          <!-- Banner Kuning Saat Terkunci Batas Percobaan -->
          <div v-if="lockoutSecondsRemaining > 0" class="alert-banner warning" data-testid="login-lockout-banner" role="alert">
            <AlertTriangle :size="18" class="alert-icon" />
            <div>
              <strong>Batas Percobaan Terlampaui</strong><br />
              Terlalu banyak percobaan masuk. Demi keamanan sistem, silakan tunggu <span class="mono-num">{{ lockoutSecondsRemaining }}</span> detik sebelum mencoba kembali.
            </div>
          </div>

          <!-- Banner Galat Validasi/Autentikasi -->
          <div v-else-if="errorMessage" class="alert-banner error" role="alert">
            <AlertCircle :size="18" class="alert-icon" />
            <div>{{ errorMessage }}</div>
          </div>

          <form @submit.prevent="handleLogin" novalidate>
            <!-- Field Email -->
            <div class="field-group">
              <div class="field-label-row">
                <label for="login-email">Alamat Email Akun</label>
              </div>
              <div class="input-container">
                <input
                  id="login-email"
                  v-model="email"
                  type="email"
                  placeholder="nama@dutamedia.com atau email terdaftar"
                  autocomplete="username"
                  :aria-invalid="!!emailError"
                  required
                />
              </div>
              <p v-if="emailError" class="field-error-msg show">{{ emailError }}</p>
            </div>

            <!-- Field Password -->
            <div class="field-group">
              <div class="field-label-row">
                <label for="login-password">Kata Sandi</label>
                <button
                  type="button"
                  class="forgot-link forgot-link-btn"
                  data-testid="forgot-password-link"
                  @click="showForgotPasswordInfo = !showForgotPasswordInfo"
                >
                  Lupa kata sandi?
                </button>
              </div>
              <div class="input-container">
                <input
                  id="login-password"
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  class="has-trailing-icon"
                  placeholder="••••••••"
                  autocomplete="current-password"
                  :aria-invalid="!!passwordError"
                  required
                />
                <button
                  type="button"
                  class="input-icon-btn"
                  :aria-label="showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'"
                  @click="showPassword = !showPassword"
                >
                  <EyeOff v-if="showPassword" :size="18" />
                  <Eye v-else :size="18" />
                </button>
              </div>
              <p v-if="passwordError" class="field-error-msg show">{{ passwordError }}</p>
              <div
                v-if="showForgotPasswordInfo"
                class="forgot-info-box"
                role="status"
                data-testid="forgot-password-info"
              >
                Hubungi <strong>Admin Sistem</strong> atau <strong>Tim HRGA</strong> untuk meminta tautan atur ulang kata sandi (berlaku 72 jam). Anda cukup mengklik tautan yang dikirimkan untuk membuat kata sandi baru.
              </div>
            </div>

            <!-- Opsi Tambahan -->
            <div class="form-options-row">
              <label class="checkbox-label">
                <input v-model="rememberMe" type="checkbox" data-testid="remember-email-checkbox" />
                <span>Ingat email di perangkat ini</span>
              </label>
              <router-link to="/activate" class="forgot-link">Belum aktivasi akun?</router-link>
            </div>

            <!-- Tombol Submit -->
            <button
              type="submit"
              class="btn btn-primary"
              :disabled="authStore.isLoading || lockoutSecondsRemaining > 0"
            >
              <ShieldCheck v-if="!authStore.isLoading && lockoutSecondsRemaining === 0" :size="18" />
              <span>{{ authStore.isLoading ? 'Memverifikasi Kredensial...' : (lockoutSecondsRemaining > 0 ? `Terkunci (${lockoutSecondsRemaining}s)` : 'Masuk ke Sistem') }}</span>
            </button>
          </form>

          <div class="divider-rule"></div>

          <div class="help-hint">
            <span>Kendala akses akun? Hubungi Admin System atau Tim HRGA.</span>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.app-container {
  height: 100vh;
  min-height: 100vh;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(360px, 0.95fr) minmax(460px, 1.05fr);
}

.brand-story {
  background: linear-gradient(165deg, #0B3327 0%, #06221A 100%);
  color: #FFFFFF;
  padding: clamp(28px, 4vh, 48px) clamp(32px, 4.5vw, 64px);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 100vh;
  overflow-y: auto;
}

.brand-header {
  display: flex;
  align-items: center;
  gap: 12px;
  position: relative;
  z-index: 2;
  flex-shrink: 0;
}

.brand-mark {
  width: 42px;
  height: 42px;
  background: var(--color-brand-tint);
  color: var(--color-brand-primary);
  border-radius: 10px;
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 20px;
  flex-shrink: 0;
}

.brand-title {
  font-weight: 800;
  font-size: 22px;
  letter-spacing: -0.04em;
  line-height: 1.1;
}

.brand-tagline {
  font-size: 13px;
  letter-spacing: 0.02em;
  color: #A9C9BC;
  margin-top: 2px;
  font-weight: 600;
}

.brand-content {
  position: relative;
  z-index: 2;
  margin: auto 0;
  padding: 24px 0;
  max-width: 480px;
}

.brand-content h1 {
  font-size: clamp(28px, 3.2vw, 40px);
  line-height: 1.2;
  letter-spacing: -0.03em;
  margin-bottom: 14px;
  font-weight: 800;
}

.brand-content p {
  color: #D0E4DC;
  line-height: 1.6;
  font-size: 14px;
  margin-bottom: 26px;
}

.feature-pillars {
  display: grid;
  gap: 14px;
}

.pillar-item {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  font-size: 13px;
  color: #BFD9CE;
}

.pillar-icon {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.08);
  border-radius: 7px;
  color: #BDE8D7;
  flex-shrink: 0;
  font-size: 13px;
  font-weight: 700;
}

.pillar-text strong {
  display: block;
  color: #FFFFFF;
  font-size: 13.5px;
  margin-bottom: 2px;
}

.brand-footer {
  border-top: 1px solid rgba(255, 255, 255, 0.15);
  padding-top: 16px;
  display: flex;
  justify-content: space-between;
  gap: 16px;
  color: #A9C9BC;
  font-size: 12px;
  flex-shrink: 0;
}

.interactive-main {
  height: 100vh;
  overflow-y: auto;
  scrollbar-gutter: stable;
  display: flex;
  flex-direction: column;
  background: var(--color-canvas);
  padding: 32px 20px;
}

.card-wrapper {
  width: 100%;
  max-width: 440px;
  margin: auto;
}

.form-card {
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-lg);
  padding: 36px 32px;
  box-shadow: 0 4px 16px rgba(14, 33, 27, 0.04);
}

.tab-switcher {
  display: flex;
  background: var(--color-surface-subtle);
  border-radius: var(--radius-sm);
  padding: 4px;
  margin-bottom: 24px;
  gap: 4px;
}

.tab-btn {
  flex: 1;
  padding: 8px 12px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 13px;
  font-weight: 700;
  text-align: center;
  text-decoration: none;
  transition: all 0.15s;
}

.tab-btn.active, .tab-btn.router-link-exact-active {
  background: var(--color-surface);
  color: var(--color-brand-primary);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

h2 {
  font-size: 24px;
  letter-spacing: -0.03em;
  font-weight: 800;
  color: var(--color-text-primary);
  margin-bottom: 6px;
}

.lead-text {
  color: var(--color-text-secondary);
  font-size: 13.5px;
  margin-bottom: 22px;
  line-height: 1.5;
}

.field-group {
  margin-bottom: 18px;
}

.field-label-row {
  display: flex;
  justify-content: space-between;
  margin-bottom: 6px;
}

label {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.input-container {
  position: relative;
}

input:not([type="checkbox"]) {
  width: 100%;
  height: 46px;
  padding: 0 14px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text-primary);
  font-size: 14px;
  transition: border-color 0.15s;
}

input.has-trailing-icon {
  padding-right: 44px;
}

input:not([type="checkbox"]):focus {
  outline: none;
  border-color: var(--color-brand-focus);
  box-shadow: 0 0 0 3px rgba(11, 128, 97, 0.15);
}

input[aria-invalid="true"] {
  border-color: var(--color-status-red-fg) !important;
  background: #FFFDFD;
}

.input-icon-btn {
  position: absolute;
  right: 6px;
  top: 6px;
  width: 34px;
  height: 34px;
  border: 0;
  background: transparent;
  color: var(--color-text-secondary);
  display: grid;
  place-items: center;
  border-radius: var(--radius-sm);
}

.input-icon-btn:hover {
  color: var(--color-brand-primary);
}

.field-error-msg {
  color: var(--color-status-red-fg);
  font-size: 12px;
  margin-top: 4px;
  font-weight: 600;
}

.alert-banner {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  border-radius: var(--radius-sm);
  padding: 10px 14px;
  font-size: 13px;
  line-height: 1.5;
  margin-bottom: 18px;
}

.alert-banner.error {
  background: var(--color-status-red-bg);
  border: 1px solid var(--color-status-red-border);
  color: var(--color-status-red-fg);
}

.alert-banner.warning {
  background: var(--color-status-amber-bg);
  border: 1px solid var(--color-status-amber-border);
  color: var(--color-status-amber-fg);
}

.alert-banner.info {
  background: var(--color-brand-tint);
  border: 1px solid var(--color-brand-secondary);
  color: var(--color-brand-primary);
}

.mono-num {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-weight: 700;
}

.mobile-brand-header {
  display: none;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}

.mobile-brand-title {
  font-size: 19px;
  font-weight: 800;
  color: var(--color-brand-primary);
  line-height: 1.2;
}

.mobile-brand-sub {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.alert-icon {
  flex-shrink: 0;
}

.form-options-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 22px;
  font-size: 13px;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  color: var(--color-text-secondary);
}

.forgot-link {
  font-size: 12.5px;
  font-weight: 600;
}

.forgot-link-btn {
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--color-brand-primary);
  cursor: pointer;
}

.forgot-link-btn:hover {
  text-decoration: underline;
}

.forgot-info-box {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--color-brand-tint);
  border: 1px solid var(--color-border-strong);
  color: var(--color-text-primary);
  font-size: 12.5px;
  line-height: 1.5;
}

.btn {
  width: 100%;
  height: 46px;
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-weight: 700;
  font-size: 14px;
  border: 0;
  transition: background 0.15s;
}

.btn-primary {
  background: var(--color-brand-primary);
  color: #FFFFFF;
}

.btn-primary:hover:not(:disabled) {
  background: var(--color-brand-hover);
}

.divider-rule {
  height: 1px;
  background: var(--color-border-subtle);
  margin: 22px 0 16px;
}

.help-hint {
  text-align: center;
  font-size: 11.5px;
  color: var(--color-text-disabled);
}

@media (max-width: 900px) {
  .app-container {
    height: auto;
    min-height: 100vh;
    overflow: visible;
    grid-template-columns: minmax(0, 1fr);
  }
  .brand-story {
    display: none;
  }
  .interactive-main {
    height: auto;
    min-height: 100vh;
    min-width: 0;
    max-width: 100%;
    overflow-y: visible;
    scrollbar-gutter: auto;
  }
  .card-wrapper {
    min-width: 0;
    max-width: min(440px, 100%);
  }
  .form-card {
    min-width: 0;
    max-width: 100%;
  }
  .mobile-brand-header {
    display: flex;
  }
}

@media (max-width: 480px) {
  .interactive-main {
    padding: 20px 14px;
  }
  .form-card {
    padding: 24px 18px;
  }
}

@media (max-width: 380px) {
  .form-card {
    padding: 22px 14px;
  }
  input:not([type="checkbox"]) {
    font-size: 13px;
    padding: 0 12px;
  }
  input.has-trailing-icon {
    padding-right: 40px;
  }
  .form-options-row {
    gap: 6px;
    font-size: 11.5px;
  }
  .checkbox-label {
    gap: 6px;
    font-size: 11.5px;
    font-weight: 500;
    white-space: nowrap;
  }
  .form-options-row .forgot-link {
    font-size: 11.5px;
    white-space: nowrap;
  }
}
</style>

