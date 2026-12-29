import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';
import ProfileView from './ProfileView.vue';
import { useAuthStore } from '../../stores/auth';

describe('ProfileView.vue (Cycle 2 Group 3: SOL-PROF-LAYO + Audit #24)', () => {
  let router: any;
  let pinia: any;

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
    const authStore = useAuthStore(pinia);
    authStore.user = {
      id: '299830d6-3d3a-4c10-b1e4-ff7d89d13ad4',
      fullName: 'Aditya Nugroho',
      email: 'dev.frontend@dutamedia.com',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
      jobTitle: 'Frontend Engineer',
      function: 'Engineering',
      employmentStatus: 'PERMANENT',
      assignmentEffectiveDate: '2026-02-10',
      managerName: 'Arif Budiman',
      activeExemption: null,
      reminderSchedule: {
        leadMinutes: 60,
        morningReminderTime: '08:00',
        eodReminderTime: '16:00',
        morningOnTimeCutoff: '09:00',
        eodOnTimeCutoff: '17:00',
      },
    };

    router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/', component: { template: '<div>Home</div>' } },
        { path: '/profile', component: ProfileView },
        { path: '/login', component: { template: '<div>Login</div>' } },
        { path: '/notifications', component: { template: '<div>Notifications</div>' } },
      ],
    });
  });

  it('renders global topbar with breadcrumb "Profil Akun" and eliminates redundant branding (IMP-018, IMP-019)', async () => {
    const wrapper = mount(ProfileView, {
      global: {
        plugins: [router, pinia],
      },
    });

    await flushPromises();

    const topbar = wrapper.find('[data-testid="global-topbar"]');
    expect(topbar.exists()).toBe(true);
    expect(topbar.text()).toContain('Profil Akun');

    expect(topbar.find('.brand-badge').exists()).toBe(false);
    expect(topbar.find('.brand-name').exists()).toBe(false);

    expect(topbar.find('[data-testid="topbar-notifications"]').exists()).toBe(true);
    expect(topbar.find('[data-testid="topbar-profile-avatar"]').exists()).toBe(true);
    expect(topbar.find('[data-testid="topbar-profile-avatar"]').text()).toBe('AN');
  });

  it('formats UUID into readable compact #USR code and displays real effective date and active exemption', async () => {
    const authStore = useAuthStore(pinia);
    authStore.user = {
      ...authStore.user!,
      activeExemption: {
        type: 'BOUNDED',
        category: 'Dinas Luar Kota',
        startDate: '2026-11-20',
        endDate: '2026-11-24',
      },
    };

    const wrapper = mount(ProfileView, {
      global: {
        plugins: [router, pinia],
      },
    });

    await flushPromises();

    expect(wrapper.find('[data-testid="profile-hero-avatar"]').text()).toBe('AN');
    expect(wrapper.find('[data-testid="profile-hero-id"]').text()).toBe('#USR-299830D6');
    expect(wrapper.find('[data-testid="info-nik"]').text()).toBe('#USR-299830D6');
    expect(wrapper.find('[data-testid="info-effdate"]').text()).toBe('10 Feb 2026');
    expect(wrapper.find('[data-testid="info-role"]').text()).toBe('Karyawan');
    expect(wrapper.find('[data-testid="info-exemption"]').text()).toContain('Dispensasi Aktif: Dinas Luar Kota');
  });

  it('separates full name and job title/role without parentheses in user profile view (IMP-021)', async () => {
    const wrapper = mount(ProfileView, {
      global: {
        plugins: [router, pinia],
      },
    });

    await flushPromises();

    const heroName = wrapper.find('[data-testid="profile-hero-name"]');
    expect(heroName.text()).toBe('Aditya Nugroho');

    const heroMeta = wrapper.find('[data-testid="profile-hero-meta"]');
    expect(heroMeta.find('.hero-job-title').text()).toBe('Frontend Engineer');
    expect(heroMeta.find('.hero-department').text()).toBe('Engineering');

    const heroCardText = wrapper.find('[data-testid="profile-hero-card"]').text();
    expect(heroCardText).not.toContain('Aditya Nugroho (Frontend Engineer)');
    expect(heroCardText).not.toContain('Aditya Nugroho (EMPLOYEE)');

    expect(wrapper.find('[data-testid="info-fullname"]').text()).toBe('Aditya Nugroho');
    expect(wrapper.find('[data-testid="info-jobtitle"]').text()).toBe('Frontend Engineer');
    expect(wrapper.find('[data-testid="info-manager"]').text()).toBe('Arif Budiman');
  });

  it('sanitizes legacy parenthesized role strings from backend fullName (IMP-021)', async () => {
    const authStore = useAuthStore(pinia);
    authStore.user = {
      id: 'usr-dev-1',
      fullName: 'Aditya Nugroho (Frontend Engineer)',
      email: 'dev.frontend@dutamedia.com',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
    };

    const wrapper = mount(ProfileView, {
      global: {
        plugins: [router, pinia],
      },
    });

    await flushPromises();

    expect(wrapper.find('[data-testid="profile-hero-name"]').text()).toBe('Aditya Nugroho');
    expect(wrapper.find('[data-testid="info-fullname"]').text()).toBe('Aditya Nugroho');
    expect(wrapper.find('[data-testid="profile-hero-avatar"]').text()).toBe('AN');
  });

  it('renders the 3 Indonesian sections without prompt-hint box, technical cookie jargon, or prototype sim bar', async () => {
    const authStore = useAuthStore(pinia);
    authStore.user = {
      ...authStore.user!,
      reminderSchedule: {
        leadMinutes: 60,
        morningReminderTime: '22:58',
        eodReminderTime: '16:30',
        morningOnTimeCutoff: '23:58',
        eodOnTimeCutoff: '17:30',
      },
    };

    const wrapper = mount(ProfileView, {
      global: {
        plugins: [router, pinia],
      },
    });

    await flushPromises();

    expect(wrapper.find('.eyebrow').text()).toBe('Identitas & Konteks Akun');
    expect(wrapper.find('[data-testid="profile-page-title"]').text()).toBe(
      'Profil Pengguna & Keamanan Akun',
    );
    expect(wrapper.text()).not.toContain('pratinjau panduan komitmen');
    expect(wrapper.text()).not.toContain('HttpOnly; Secure; SameSite=Strict');
    expect(wrapper.text()).toContain('Sesi masuk Anda terlindungi secara otomatis pada peramban ini.');

    const panel1 = wrapper.find('[data-testid="panel-identity"]');
    expect(panel1.text()).toContain('1. Kartu Identitas & Penugasan Aktif');
    expect(panel1.find('[data-testid="prompt-hint-box"]').exists()).toBe(false);

    const panel2 = wrapper.find('[data-testid="panel-security"]');
    expect(panel2.find('input[name="username"]').exists()).toBe(true);
    expect(panel2.find('#new-pwd').attributes('placeholder')).toBe('Min. 8 karakter (huruf & angka)');

    const panel3 = wrapper.find('[data-testid="panel-notifications"]');
    expect(panel3.find('[data-testid="card-reminder-desc"]').text()).toContain('22:58 WIB');
    expect(panel3.find('[data-testid="card-reminder-desc"]').text()).toContain('16:30 WIB');
    expect(panel3.text()).not.toContain('Unregister');
    expect(panel3.text()).not.toContain('[Mode Simulasi Prototipe]');
  });

  it('blocks identical new password client-side, clears error on input, and passes revokeOtherSessions checkbox on submit', async () => {
    const authStore = useAuthStore(pinia);
    const changeSpy = vi
      .spyOn(authStore, 'changePassword')
      .mockResolvedValue('Kata sandi berhasil diperbarui dan seluruh sesi aktif di perangkat/peramban lain telah diakhiri.');

    const wrapper = mount(ProfileView, {
      global: {
        plugins: [router, pinia],
      },
    });

    await flushPromises();

    // Same password -> blocked client-side without calling API
    await wrapper.find('#curr-pwd').setValue('Sama1234!');
    await wrapper.find('#new-pwd').setValue('Sama1234!');
    await wrapper.find('#confirm-pwd').setValue('Sama1234!');
    await wrapper.find('form').trigger('submit.prevent');

    expect(changeSpy).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="pwd-error-banner"]').text()).toBe(
      'Kata sandi baru harus berbeda dari kata sandi saat ini.',
    );

    // Typing clears error immediately
    await wrapper.find('#new-pwd').setValue('Baru1234!');
    expect(wrapper.find('[data-testid="pwd-error-banner"]').exists()).toBe(false);

    // Confirm and submit with default checked revokeOtherSessions=true
    await wrapper.find('#confirm-pwd').setValue('Baru1234!');
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(changeSpy).toHaveBeenCalledWith('Sama1234!', 'Baru1234!', true);
    expect(wrapper.find('[data-testid="pwd-success-banner"]').text()).toContain(
      'perangkat/peramban lain telah diakhiri',
    );

    // Submit again with unchecked revokeOtherSessions=false
    await wrapper.find('#curr-pwd').setValue('Baru1234!');
    await wrapper.find('#new-pwd').setValue('LebihBaru99!');
    await wrapper.find('#confirm-pwd').setValue('LebihBaru99!');
    await wrapper.find('[data-testid="chk-revoke-other-sessions"]').setValue(false);
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(changeSpy).toHaveBeenLastCalledWith('Baru1234!', 'LebihBaru99!', false);
  });

  it('displays real Telegram connection states (unconfigured, unlinked + deep link, connected + self-test + unlink, blocked) without Browser Push dummy UI', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    let currentTelegramState: any = {
      botConfigured: true,
      botUsername: 'WorkPulseOfficeBot',
      webhookActive: true,
      status: 'UNLINKED',
      telegramUsername: null,
      chatIdMasked: null,
      connectedAt: null,
    };

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/notifications/telegram/status')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ success: true, data: currentTelegramState }),
        });
      }
      if (url.includes('/notifications/telegram/link-token') && init?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              deepLinkUrl: 'https://t.me/WorkPulseOfficeBot?start=secretcode123',
              botUsername: 'WorkPulseOfficeBot',
              expiresAt: '2026-12-29T10:15:00.000Z',
              expiresInMinutes: 15,
            },
          }),
        });
      }
      if (url.includes('/notifications/telegram/test-me') && init?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ success: true, data: { sent: true } }),
        });
      }
      if (url.includes('/notifications/telegram/unlink') && init?.method === 'DELETE') {
        currentTelegramState = {
          ...currentTelegramState,
          status: 'UNLINKED',
          telegramUsername: null,
          chatIdMasked: null,
          connectedAt: null,
        };
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ success: true, data: { unlinked: true } }),
        });
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: {} }),
      });
    });

    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(ProfileView, {
      global: { plugins: [router, pinia] },
    });
    await flushPromises();

    // Tidak ada lagi Browser Push dummy
    expect(wrapper.text()).not.toContain('Notifikasi Peramban Ini');
    expect(wrapper.find('[data-testid="telegram-status-pill"]').text()).toBe('Belum Terhubung');

    // Klik Hubungkan Telegram -> menampilkan kotak deep link 15 menit
    await wrapper.find('[data-testid="btn-telegram-connect"]').trigger('click');
    await flushPromises();

    expect(openSpy).toHaveBeenCalledWith(
      'https://t.me/WorkPulseOfficeBot?start=secretcode123',
      '_blank',
      'noopener,noreferrer',
    );
    expect(wrapper.find('[data-testid="telegram-deeplink-box"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="link-telegram-deeplink"]').attributes('href')).toBe(
      'https://t.me/WorkPulseOfficeBot?start=secretcode123',
    );

    // Simulasikan sudah menekan Start di Telegram -> Muat Ulang Status
    currentTelegramState = {
      botConfigured: true,
      botUsername: 'WorkPulseOfficeBot',
      webhookActive: true,
      status: 'CONNECTED',
      telegramUsername: 'aditya_dev',
      chatIdMasked: '****9012',
      connectedAt: '2026-12-29T10:05:00.000Z',
    };
    await wrapper.find('[data-testid="btn-telegram-refresh-after-link"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-testid="telegram-status-pill"]').text()).toBe('Terhubung');
    expect(wrapper.find('[data-testid="telegram-connected-info"]').text()).toContain('@aditya_dev');
    expect(wrapper.find('[data-testid="telegram-connected-info"]').text()).toContain('****9012');

    // Uji pesan Telegram
    await wrapper.find('[data-testid="btn-telegram-self-test"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="telegram-success-banner"]').text()).toContain('Pesan uji berhasil dikirim');

    // Putuskan tautan memakai konfirmasi dalam halaman (bukan window.confirm)
    await wrapper.find('[data-testid="btn-telegram-unlink-trigger"]').trigger('click');
    expect(wrapper.find('[data-testid="telegram-confirm-unlink-box"]').exists()).toBe(true);
    await wrapper.find('[data-testid="btn-telegram-unlink-confirm"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="telegram-status-pill"]').text()).toBe('Belum Terhubung');

    openSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it('auto-scrolls smoothly to Panel 3 (#telegram-notifications) when navigated from Notification Center shortcut', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: {
          botConfigured: true,
          botUsername: 'WorkPulseOfficeBot',
          webhookActive: true,
          status: 'UNLINKED',
          telegramUsername: null,
          chatIdMasked: null,
          connectedAt: null,
        },
      }),
    }));

    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    await router.push('/profile#telegram-notifications');
    await router.isReady();

    const wrapper = mount(ProfileView, {
      global: { plugins: [router, pinia] },
    });
    await flushPromises();

    const panel3 = wrapper.find('#telegram-notifications');
    expect(panel3.exists()).toBe(true);
    expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(panel3.classes()).toContain('panel-highlighted');

    vi.unstubAllGlobals();
  });
});
