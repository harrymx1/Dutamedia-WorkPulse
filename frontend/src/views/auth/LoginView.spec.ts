import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import LoginView from './LoginView.vue';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '../../stores/auth';

describe('LoginView.vue (WP-EP02-TK005 / Prototipe 01)', () => {
  let router: any;

  beforeEach(() => {
    window.localStorage.clear();
    setActivePinia(createPinia());
    router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/', component: { template: '<div>Home</div>' } },
        { path: '/login', component: LoginView },
        { path: '/activate', component: { template: '<div>Activate</div>' } },
        { path: '/reset-password', component: { template: '<div>Reset Password</div>' } },
        { path: '/profile', component: { template: '<div>Profile</div>' } },
      ],
    });
  });

  it('renders login form with email and password inputs', () => {
    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });

    expect(wrapper.find('#login-email').exists()).toBe(true);
    expect(wrapper.find('#login-password').exists()).toBe(true);
    expect(wrapper.find('button[type="submit"]').text()).toContain('Masuk ke Sistem');
  });

  it('validates empty inputs on submit and displays error message', async () => {
    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });

    await wrapper.find('form').trigger('submit.prevent');

    expect(wrapper.find('.field-error-msg').exists()).toBe(true);
    expect(wrapper.text()).toContain('Alamat email wajib diisi');
  });

  it('renders inclusive rhythm headline "Komitmen jelas, hambatan tuntas" without narrow text (IMP-007)', () => {
    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });

    const headline = wrapper.find('h1');
    expect(headline.exists()).toBe(true);
    expect(headline.text()).toContain('Komitmen jelas,');
    expect(headline.text()).toContain('hambatan tuntas');
    expect(wrapper.text()).not.toContain('Fokus pada Hasil, Tuntaskan Kendala.');
  });

  it('renders clean brand tagline "Dutamedia" and version label "WorkPulse v1.5" without redundant labels (IMP-008 / T5-01)', () => {
    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });

    const tagline = wrapper.find('.brand-tagline');
    expect(tagline.exists()).toBe(true);
    expect(tagline.text()).toBe('Dutamedia');
    expect(wrapper.find('.badge-eyebrow').exists()).toBe(false);
    expect(wrapper.find('.screen-tag').exists()).toBe(false);

    const footer = wrapper.find('.brand-footer');
    expect(footer.exists()).toBe(true);
    expect(footer.text()).toContain('WorkPulse v1.5');
    expect(footer.text()).not.toContain('WorkPulse v1.5 · Dutamedia');
    expect(wrapper.text()).not.toContain('Dutamedia Accountability');
    expect(wrapper.text()).not.toContain('Clean-Slate Architecture');
    expect(wrapper.text()).not.toContain('WorkPulse v2.0');
  });

  it('renders workspace environment indicator "Internal Workspace Environment" in hero footer (IMP-009)', () => {
    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });

    const footer = wrapper.find('.brand-footer');
    expect(footer.exists()).toBe(true);
    expect(footer.text()).toContain('Internal Workspace Environment');
    expect(footer.text()).not.toContain('PT Dutamedia Mandiri Pratama');
  });

  it('renders user-friendly access help hint instead of technical security jargon (IMP-010)', () => {
    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });

    const helpHint = wrapper.find('.help-hint');
    expect(helpHint.exists()).toBe(true);
    expect(helpHint.text()).toContain('Kendala akses akun? Hubungi Admin System atau Tim HRGA.');
    expect(wrapper.text()).not.toContain('Tim IT Support');
    expect(wrapper.text()).not.toContain('HttpOnly & CSRF Double-Submit');
  });

  it('renders friendly error message for INACTIVE account status (IMP-013)', async () => {
    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });

    const authStore = useAuthStore();
    vi.spyOn(authStore, 'login').mockRejectedValueOnce({
      statusCode: 401,
      message: 'Akun Anda dinonaktifkan oleh administrator. Hubungi HRGA untuk informasi lebih lanjut.',
    });

    await wrapper.find('#login-email').setValue('inactive.user@dutamedia.com');
    await wrapper.find('#login-password').setValue('ValidPassword123!');
    await wrapper.find('form').trigger('submit.prevent');

    expect(wrapper.find('.alert-banner.error').exists()).toBe(true);
    expect(wrapper.find('.alert-banner.error').text()).toContain(
      'Akun Anda dinonaktifkan oleh administrator. Hubungi HRGA untuk informasi lebih lanjut.',
    );
  });

  it('renders friendly warning banner without technical leakage when rate-limit 429 lockout occurs (IMP-013 & Audit #2)', async () => {
    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });

    const authStore = useAuthStore();
    vi.spyOn(authStore, 'login').mockRejectedValueOnce({
      statusCode: 429,
      code: 'AUTH_RATE_LIMIT_EXCEEDED',
      message: 'ThrottlerException: Too Many Requests',
    });

    await wrapper.find('#login-email').setValue('user@dutamedia.com');
    await wrapper.find('#login-password').setValue('ValidPassword123!');
    await wrapper.find('form').trigger('submit.prevent');

    const lockoutBanner = wrapper.find('[data-testid="login-lockout-banner"]');
    expect(lockoutBanner.exists()).toBe(true);
    expect(lockoutBanner.classes()).toContain('warning');
    expect(lockoutBanner.text()).toContain('Batas Percobaan Terlampaui');
    expect(lockoutBanner.text()).toContain('Terlalu banyak percobaan masuk');
    expect(wrapper.text()).not.toContain('ThrottlerException');
  });

  it('triggers client-side warning lockout banner after 5 consecutive failed login attempts (IMP-013 & Audit #2)', async () => {
    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });

    const authStore = useAuthStore();
    vi.spyOn(authStore, 'login').mockRejectedValue({
      statusCode: 401,
      message: 'Alamat email atau kata sandi tidak valid.',
    });

    await wrapper.find('#login-email').setValue('user@dutamedia.com');
    await wrapper.find('#login-password').setValue('WrongPass123!');

    // 4 failed attempts: not locked out yet
    for (let i = 0; i < 4; i++) {
      await wrapper.find('form').trigger('submit.prevent');
      expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined();
    }

    // 5th failed attempt: triggers lockout banner warning
    await wrapper.find('form').trigger('submit.prevent');

    const lockoutBanner = wrapper.find('[data-testid="login-lockout-banner"]');
    expect(lockoutBanner.exists()).toBe(true);
    expect(lockoutBanner.classes()).toContain('warning');
    expect(lockoutBanner.text()).toContain('Batas Percobaan Terlampaui');
    expect(lockoutBanner.text()).toContain('Terlalu banyak percobaan masuk');
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined();
    expect(wrapper.find('button[type="submit"]').text()).toContain('Terkunci');
  });

  it('renders mobile brand header and supports remember-email & post-activation banner (Audit #2)', async () => {
    await router.push('/login?activated=1&email=fajar%40dutamedia.com');
    await router.isReady();

    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });

    await new Promise((r) => setTimeout(r, 20));

    // 1. Mobile brand header tersedia untuk layar <= 900px
    const mobileHeader = wrapper.find('[data-testid="mobile-brand-header"]');
    expect(mobileHeader.exists()).toBe(true);
    expect(mobileHeader.text()).toContain('WorkPulse');

    // 2. Banner info hijau pasca-aktivasi + email terisi otomatis
    const noticeBanner = wrapper.find('[data-testid="login-notice-banner"]');
    expect(noticeBanner.exists()).toBe(true);
    expect(noticeBanner.text()).toContain('Aktivasi berhasil! Silakan masuk dengan kata sandi baru Anda.');
    expect((wrapper.find('#login-email').element as HTMLInputElement).value).toBe('fajar@dutamedia.com');

    // 3. Centang "Ingat email di perangkat ini" -> login -> tersimpan di localStorage -> pulih saat mount baru
    const authStore = useAuthStore();
    vi.spyOn(authStore, 'login').mockResolvedValueOnce({
      id: 'usr-1',
      email: 'fajar@dutamedia.com',
      fullName: 'Fajar Ramadhan',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
    });
    await wrapper.find('[data-testid="remember-email-checkbox"]').setValue(true);
    await wrapper.find('#login-password').setValue('Password123!');
    await wrapper.find('form').trigger('submit.prevent');
    await new Promise((r) => setTimeout(r, 20));

    expect(window.localStorage.getItem('wp_remembered_email')).toBe('fajar@dutamedia.com');

    // Simulasikan kembali ke /login (tanpa query) -> email tetap pulih otomatis
    await router.push('/login');
    const wrapper2 = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });
    await new Promise((r) => setTimeout(r, 20));
    expect((wrapper2.find('#login-email').element as HTMLInputElement).value).toBe('fajar@dutamedia.com');
  });

  it('shows in-page forgot password info box when clicking Lupa kata sandi? and displays post-reset notice banner (Fase 1.2)', async () => {
    await router.push('/login?reset=1&email=budi%40dutamedia.com');
    await router.isReady();

    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });
    await new Promise((r) => setTimeout(r, 20));

    const forgotBtn = wrapper.find('[data-testid="forgot-password-link"]');
    expect(forgotBtn.exists()).toBe(true);
    expect(forgotBtn.text()).toContain('Lupa kata sandi?');
    expect(wrapper.find('[data-testid="forgot-password-info"]').exists()).toBe(false);

    await forgotBtn.trigger('click');
    const infoBox = wrapper.find('[data-testid="forgot-password-info"]');
    expect(infoBox.exists()).toBe(true);
    expect(infoBox.text()).toContain('Hubungi Admin Sistem atau Tim HRGA');

    const noticeBanner = wrapper.find('[data-testid="login-notice-banner"]');
    expect(noticeBanner.exists()).toBe(true);
    expect(noticeBanner.text()).toContain(
      'Kata sandi baru berhasil disimpan! Silakan masuk dengan kata sandi baru Anda.',
    );
    expect((wrapper.find('#login-email').element as HTMLInputElement).value).toBe(
      'budi@dutamedia.com',
    );
  });

  it('menampilkan pesan asli UPSTREAM_RATE_LIMIT tanpa mengunci form atau menebak mode hening', async () => {
    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });

    const authStore = useAuthStore();
    vi.spyOn(authStore, 'login').mockRejectedValueOnce({
      statusCode: 429,
      code: 'UPSTREAM_RATE_LIMIT',
      message:
        'Permintaan sementara dibatasi oleh layanan penghubung/hosting (kode 429). Silakan tunggu sebentar lalu coba kembali.',
    });

    await wrapper.find('#login-email').setValue('user@dutamedia.com');
    await wrapper.find('#login-password').setValue('ValidPassword123!');
    await wrapper.find('form').trigger('submit.prevent');

    expect(wrapper.find('[data-testid="login-lockout-banner"]').exists()).toBe(false);
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined();
    const errBanner = wrapper.find('.alert-banner.error');
    expect(errBanner.exists()).toBe(true);
    expect(errBanner.text()).toContain(
      'Permintaan sementara dibatasi oleh layanan penghubung/hosting (kode 429).',
    );
    expect(wrapper.text().toLowerCase()).not.toContain('mode hening');
    expect(wrapper.text().toLowerCase()).not.toContain('cold-start');
  });

  it('menampilkan pesan asli untuk error server 500 tanpa menimpanya dengan kalimat mode hening/cold-start Render', async () => {
    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });

    const authStore = useAuthStore();
    vi.spyOn(authStore, 'login').mockRejectedValueOnce({
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      message: 'Terjadi kesalahan internal pada sistem.',
    });

    await wrapper.find('#login-email').setValue('user@dutamedia.com');
    await wrapper.find('#login-password').setValue('ValidPassword123!');
    await wrapper.find('form').trigger('submit.prevent');

    expect(wrapper.find('[data-testid="login-lockout-banner"]').exists()).toBe(false);
    const errBanner = wrapper.find('.alert-banner.error');
    expect(errBanner.exists()).toBe(true);
    expect(errBanner.text()).toContain('Terjadi kesalahan internal pada sistem.');
    expect(wrapper.text().toLowerCase()).not.toContain('mode hening');
    expect(wrapper.text().toLowerCase()).not.toContain('cold-start');
  });

  it('menampilkan pesan tidak dapat terhubung ke server saat NETWORK_ERROR tanpa mengunci form', async () => {
    const wrapper = mount(LoginView, {
      global: {
        plugins: [router],
      },
    });

    const authStore = useAuthStore();
    vi.spyOn(authStore, 'login').mockRejectedValueOnce({
      statusCode: 0,
      code: 'NETWORK_ERROR',
      message: 'Failed to fetch',
    });

    await wrapper.find('#login-email').setValue('user@dutamedia.com');
    await wrapper.find('#login-password').setValue('ValidPassword123!');
    await wrapper.find('form').trigger('submit.prevent');

    expect(wrapper.find('[data-testid="login-lockout-banner"]').exists()).toBe(false);
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined();
    const errBanner = wrapper.find('.alert-banner.error');
    expect(errBanner.exists()).toBe(true);
    expect(errBanner.text()).toContain(
      'Tidak dapat terhubung ke server. Periksa koneksi internet Anda atau coba kembali beberapa saat lagi.',
    );
  });
});
