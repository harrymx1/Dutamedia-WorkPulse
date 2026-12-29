import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CanonicalRole, EmailTransportType } from '@prisma/client';
import { NotificationChannelConfigService } from './notification-channel-config.service';
import {
  computeNotificationEncryptionKeyFingerprint,
  encryptNotificationSecret,
} from '../utils/notification-secret-crypto.util';

describe('NotificationChannelConfigService (Fase 6 — Siklus 6.3)', () => {
  const prevKey = process.env.NOTIFICATION_ENCRYPTION_KEY;
  const testKey = 'f1e2d3c4b5a697887766554433221100ffeeddccbbaa99887766554433221100';

  let mockPrisma: any;
  let mockClock: any;
  let service: NotificationChannelConfigService;
  let storedConfig: any;

  beforeEach(() => {
    process.env.NOTIFICATION_ENCRYPTION_KEY = testKey;
    storedConfig = {
      id: 'cfg-1',
      singletonKey: 'DEFAULT',
      emailEnabled: false,
      emailTransport: EmailTransportType.SMTP,
      emailPresetCode: 'CUSTOM_SMTP',
      smtpHost: null,
      smtpPort: 587,
      smtpSecure: false,
      smtpUsername: null,
      encryptedEmailSecret: null,
      emailSecretLast4: null,
      emailFromName: 'WorkPulse',
      emailFromAddress: null,
      emailReplyTo: null,
      emailTimeoutMs: 8000,
      emailLastTestStatus: null,
      emailLastTestMessage: null,
      emailLastTestLatencyMs: null,
      emailLastTestedAt: null,
      emailConsecutiveFailures: 0,
      emailCircuitOpenUntil: null,
      emailLastCircuitAlertAt: null,
      telegramEnabled: false,
      encryptedTelegramBotToken: null,
      telegramBotTokenLast4: null,
      telegramBotUsername: null,
      encryptedWebhookSecret: null,
      telegramWebhookActive: false,
      telegramWebhookUrl: null,
      telegramTimeoutMs: 8000,
      telegramLastTestStatus: null,
      telegramLastTestMessage: null,
      telegramLastTestLatencyMs: null,
      telegramLastTestedAt: null,
      telegramConsecutiveFailures: 0,
      telegramCircuitOpenUntil: null,
      telegramLastCircuitAlertAt: null,
      encryptionKeyFingerprint: null,
      triggerMatrixJson: null,
      updatedByUserId: null,
      updatedAt: new Date('2026-12-29T02:00:00Z'),
    };

    mockPrisma = {
      notificationChannelConfig: {
        findUnique: vi.fn(async () => storedConfig),
        create: vi.fn(async ({ data }: any) => {
          storedConfig = { ...storedConfig, ...data };
          return storedConfig;
        }),
        update: vi.fn(async ({ data }: any) => {
          storedConfig = { ...storedConfig, ...data };
          return storedConfig;
        }),
      },
      notification: {
        findMany: vi.fn(async () => []),
      },
      auditLog: {
        create: vi.fn(async () => ({ id: 'aud-1' })),
      },
    };
    mockClock = { now: vi.fn(() => new Date('2026-12-29T02:00:00Z')) };
    service = new NotificationChannelConfigService(mockPrisma, mockClock);
  });

  afterEach(() => {
    if (prevKey === undefined) delete process.env.NOTIFICATION_ENCRYPTION_KEY;
    else process.env.NOTIFICATION_ENCRYPTION_KEY = prevKey;
  });

  it('memisahkan wewenang HRGA (canEditCredentials=false) vs Admin Sistem (canEditCredentials=true)', async () => {
    const hrgaView = await service.getChannelView(CanonicalRole.HRGA);
    expect(hrgaView.canEditCredentials).toBe(false);
    expect(hrgaView.channels.map((c) => c.id)).toEqual(['IN_APP_CENTER', 'EMAIL', 'TELEGRAM']);
    expect(hrgaView.triggerMatrix).toHaveLength(12);

    const adminView = await service.getChannelView(CanonicalRole.SYSTEM_ADMIN);
    expect(adminView.canEditCredentials).toBe(true);
  });

  it('menolak mengaktifkan Email atau Telegram saat status NEEDS_REKEY tanpa input kredensial baru', async () => {
    const oldEnc = encryptNotificationSecret(
      'old-secret-1234',
      '1111111111111111111111111111111111111111111111111111111111111111',
    );
    if (!oldEnc.ok) throw new Error('expected ok');
    storedConfig.encryptedEmailSecret = oldEnc.encrypted;
    storedConfig.emailSecretLast4 = oldEnc.last4;
    storedConfig.emailFromAddress = 'noreply@dutamedia.com';
    storedConfig.encryptionKeyFingerprint = 'old-fp';

    await expect(
      service.updateEmailConfig('admin-1', {
        emailEnabled: true,
        emailTransport: EmailTransportType.BREVO_API,
        emailPresetCode: 'BREVO_HTTP_API',
        emailFromName: 'WorkPulse',
        emailFromAddress: 'noreply@dutamedia.com',
      }),
    ).rejects.toMatchObject({ status: 400 });

    storedConfig.encryptedTelegramBotToken = oldEnc.encrypted;
    await expect(
      service.updateTelegramConfig('admin-1', { telegramEnabled: true }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('menyimpan Token Bot Telegram ke DB lebih dulu lalu getMe best-effort, dan memanggil deleteWebhook saat hapus token', async () => {
    const getMe = vi.fn().mockResolvedValue({
      ok: true,
      latencyMs: 120,
      bot: { id: 1, username: 'workpulse_qa_bot', firstName: 'WorkPulse QA' },
    });
    const deleteWebhook = vi.fn().mockResolvedValue({ ok: true, latencyMs: 80 });
    const fakeFactory = () => ({ getMe, deleteWebhook }) as any;

    const afterSave = await service.updateTelegramConfig(
      'admin-1',
      { telegramEnabled: true, telegramBotToken: '98765:TOKEN-RAHASIA-1234' },
      fakeFactory,
    );

    expect(afterSave.telegramConfig.hasBotToken).toBe(true);
    expect(afterSave.telegramConfig.botTokenMasked).toBe('****1234');
    expect(afterSave.telegramConfig.botUsername).toBe('workpulse_qa_bot');
    expect(storedConfig.encryptionKeyFingerprint).toBe(
      computeNotificationEncryptionKeyFingerprint(testKey),
    );
    expect(JSON.stringify(mockPrisma.auditLog.create.mock.calls)).not.toContain('TOKEN-RAHASIA');

    await service.deleteTelegramSecret('admin-1', fakeFactory);
    expect(deleteWebhook).toHaveBeenCalledTimes(1);
    expect(storedConfig.encryptedTelegramBotToken).toBeNull();
    expect(storedConfig.telegramEnabled).toBe(false);
  });

  it('mengunci ACCOUNT_INVITATION dan PASSWORD_RESET Email tetap aktif saat HRGA menyimpan Matriks Pemicu', async () => {
    const view = await service.updateTriggerMatrix('hrga-1', CanonicalRole.HRGA, {
      items: [
        { trigger: 'ACCOUNT_INVITATION', email: false, telegram: false },
        { trigger: 'PASSWORD_RESET', email: false, telegram: true },
        { trigger: 'MORNING_REMINDER', email: true, telegram: false },
      ],
    });

    const inv = view.triggerMatrix.find((r) => r.trigger === 'ACCOUNT_INVITATION');
    const rst = view.triggerMatrix.find((r) => r.trigger === 'PASSWORD_RESET');
    const mrn = view.triggerMatrix.find((r) => r.trigger === 'MORNING_REMINDER');
    expect(inv?.email).toBe(true);
    expect(inv?.telegram).toBe(false);
    expect(rst?.email).toBe(true);
    expect(mrn).toMatchObject({ email: true, telegram: false });
  });
});
