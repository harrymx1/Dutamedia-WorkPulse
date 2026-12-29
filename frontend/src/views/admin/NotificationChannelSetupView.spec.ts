import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import NotificationChannelSetupView from './NotificationChannelSetupView.vue';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';

function makeChannelsPayload(canEditCredentials = true) {
  return {
    canEditCredentials,
    encryptionReady: true,
    needsRekey: false,
    frontendPublicUrl: 'https://dutamedia-workpulse.vercel.app',
    webhookPreview: {
      baseUrl: 'https://dutamedia-workpulse-backend.onrender.com',
      source: 'BACKEND_PUBLIC_URL',
      targetUrl: 'https://dutamedia-workpulse-backend.onrender.com/api/v1/webhooks/telegram',
      isHttps: true,
    },
    presets: [
      {
        code: 'BREVO_HTTP_API',
        label: 'Brevo (Layanan API HTTPS — Disarankan untuk Cloud)',
        transport: 'BREVO_API',
        smtpHost: '',
        smtpPort: 443,
        smtpSecure: true,
        helperNote: 'HTTPS port 443.',
        secretLabel: 'Kunci API Brevo',
      },
      {
        code: 'GMAIL_WORKSPACE_SMTP',
        label: 'Gmail / Google Workspace (SMTP)',
        transport: 'SMTP',
        smtpHost: 'smtp.gmail.com',
        smtpPort: 587,
        smtpSecure: false,
        helperNote: 'Gunakan App Password.',
        secretLabel: 'Sandi Aplikasi',
      },
    ],
    channels: [
      {
        id: 'IN_APP_CENTER',
        name: 'Notifikasi Dalam Aplikasi',
        provider: 'Pusat Notifikasi WorkPulse',
        status: 'ACTIVE',
        statusLabel: 'Aktif',
        detailLabel: 'Selalu aktif',
        description: 'Tampil di lonceng aplikasi.',
        isConfigured: true,
        enabled: true,
      },
      {
        id: 'EMAIL',
        name: 'Email (SMTP / HTTP API)',
        provider: 'Brevo',
        status: 'ACTIVE',
        statusLabel: 'Aktif',
        detailLabel: 'noreply@dutamedia.com',
        description: 'Kirim undangan ke Email Pribadi & reset sandi.',
        isConfigured: true,
        enabled: true,
      },
      {
        id: 'TELEGRAM',
        name: 'Telegram Bot',
        provider: '@workpulse_bot',
        status: 'UNCONFIGURED',
        statusLabel: 'Belum Diatur',
        detailLabel: 'Belum ada token',
        description: 'Kirim pengingat dan kendala kritis ke Telegram.',
        isConfigured: false,
        enabled: false,
      },
    ],
    emailConfig: {
      emailEnabled: true,
      emailTransport: 'BREVO_API',
      emailPresetCode: 'BREVO_HTTP_API',
      smtpHost: '',
      smtpPort: 443,
      smtpSecure: true,
      smtpUsername: '',
      hasSecret: true,
      secretMasked: '****9999',
      emailFromName: 'WorkPulse',
      emailFromAddress: 'noreply@dutamedia.com',
      emailReplyTo: '',
      emailTimeoutMs: 8000,
      circuitOpen: false,
    },
    telegramConfig: {
      telegramEnabled: false,
      hasBotToken: false,
      botTokenMasked: null,
      botUsername: null,
      webhookActive: false,
      webhookUrl: null,
      telegramTimeoutMs: 8000,
      circuitOpen: false,
    },
    triggerMatrix: [
      {
        trigger: 'ACCOUNT_INVITATION',
        label: 'Undangan & Aktivasi Akun Baru',
        description: 'Kirim undangan 72 jam',
        recipient: 'Calon karyawan',
        inApp: false,
        email: true,
        telegram: true,
        emailLocked: true,
      },
      {
        trigger: 'MORNING_REMINDER',
        label: 'Pengingat Komitmen Pagi',
        description: 'Dinamis sebelum batas tepat waktu',
        recipient: 'Karyawan wajib lapor',
        inApp: true,
        email: false,
        telegram: true,
      },
    ],
    recentLogs: [
      {
        id: 'log-1',
        timestamp: '2026-12-29T02:00:00Z',
        channel: 'EMAIL',
        channelLabel: 'Email',
        triggerType: 'ACCOUNT_INVITATION',
        title: 'Undangan Aktivasi',
        recipient: 'bu***@gmail.com',
        status: 'SENT',
        success: true,
        statusLabel: 'Terkirim',
        message: 'Tautan aktivasi akun dikirim.',
        latencyMs: 220,
      },
    ],
  };
}

describe('NotificationChannelSetupView.vue (Fase 6 — Siklus 6.5)', () => {
  let router: any;
  let pinia: any;

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
    router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/', component: { template: '<div>Home</div>' } },
        { path: '/admin/notifications', component: NotificationChannelSetupView },
      ],
    });
  });

  it('menampilkan 3 saluran nyata (In-App, Email, Telegram), 0 jejak Browser Push, dan form kredensial untuk Admin Sistem', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: makeChannelsPayload(true) }),
      }),
    );

    const wrapper = mount(NotificationChannelSetupView, {
      global: { plugins: [router, pinia], stubs: { RouterLink: true } },
    });
    await new Promise((r) => setTimeout(r, 40));

    expect(wrapper.find('h1').text()).toBe('Pengaturan Saluran Notifikasi');
    expect(wrapper.text()).toContain('Notifikasi Dalam Aplikasi');
    expect(wrapper.text()).toContain('Email (SMTP / HTTP API)');
    expect(wrapper.text()).toContain('Telegram Bot');
    expect(wrapper.text()).not.toContain('Browser Push');
    expect(wrapper.text()).not.toContain('Mode Simulasi Aktif');
    expect(wrapper.find('[data-testid="email-config-panel"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="telegram-config-panel"]').exists()).toBe(true);

    // Pindah ke Tab Matriks Pemicu & Tab Riwayat Pengiriman
    await wrapper.find('#tabMatrix').trigger('click');
    expect(wrapper.find('.matrix-table').text()).toContain('Undangan & Aktivasi Akun Baru');
    expect(wrapper.find('.matrix-table').text()).toContain('Pengingat Komitmen Pagi');

    await wrapper.find('#tabLogs').trigger('click');
    expect(wrapper.find('.log-table').text()).toContain('bu***@gmail.com');
    expect(wrapper.find('.log-table').text()).toContain('220 ms');
  });

  it('menyembunyikan form kredensial rahasia untuk HRGA namun tetap mengizinkan uji kirim dan Matriks Pemicu', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/notifications/channels/test')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              success: true,
              channel: 'EMAIL',
              statusLabel: 'Terkirim',
              message: 'Email uji berhasil dikirim (180 ms).',
              latencyMs: 180,
            },
          }),
        });
      }
      if (url.includes('/notifications/channels/trigger-matrix') && init?.method === 'PUT') {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ success: true, data: makeChannelsPayload(false) }),
        });
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: makeChannelsPayload(false) }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(NotificationChannelSetupView, {
      global: { plugins: [router, pinia], stubs: { RouterLink: true } },
    });
    await new Promise((r) => setTimeout(r, 40));

    expect(wrapper.find('[data-testid="hrga-readonly-notice"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="email-config-panel"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="telegram-config-panel"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="test-delivery-panel"]').exists()).toBe(true);

    // Uji kirim nyata
    await wrapper.find('#testRecipient').setValue('hrga.test@gmail.com');
    await wrapper.find('.test-form').trigger('submit');
    await new Promise((r) => setTimeout(r, 40));
    expect(wrapper.find('[data-testid="test-result-box"]').text()).toContain('Terkirim');

    // Simpan Matriks Pemicu
    await wrapper.find('#tabMatrix').trigger('click');
    await wrapper.find('#btnSaveMatrix').trigger('click');
    await new Promise((r) => setTimeout(r, 40));
    expect(
      fetchMock.mock.calls.some(([u, init]) => String(u).includes('trigger-matrix') && init?.method === 'PUT'),
    ).toBe(true);
  });
});
