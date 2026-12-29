import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EmailTransportType,
  NotificationChannel,
  NotificationStatus,
  TelegramLinkStatus,
  UserStatus,
} from '@prisma/client';
import { OutboundNotificationService } from './outbound-notification.service';
import { encryptNotificationSecret } from '../utils/notification-secret-crypto.util';

describe('OutboundNotificationService (Fase 6 — Siklus 6.3)', () => {
  const prevKey = process.env.NOTIFICATION_ENCRYPTION_KEY;
  const testKey = 'f1e2d3c4b5a697887766554433221100ffeeddccbbaa99887766554433221100';

  let mockPrisma: any;
  let mockClock: any;
  let mockConfigService: any;
  let service: OutboundNotificationService;
  let cfg: any;

  beforeEach(() => {
    process.env.NOTIFICATION_ENCRYPTION_KEY = testKey;
    const encEmail = encryptNotificationSecret('xkeysib-test-key', testKey);
    const encTg = encryptNotificationSecret('12345:tg-bot-token', testKey);
    if (!encEmail.ok || !encTg.ok) throw new Error('encrypt failed');

    cfg = {
      id: 'cfg-1',
      emailEnabled: true,
      emailTransport: EmailTransportType.BREVO_API,
      emailPresetCode: 'BREVO_HTTP_API',
      encryptedEmailSecret: encEmail.encrypted,
      emailFromName: 'WorkPulse',
      emailFromAddress: 'noreply@dutamedia.com',
      emailReplyTo: null,
      emailTimeoutMs: 8000,
      emailConsecutiveFailures: 0,
      emailCircuitOpenUntil: null,
      emailLastCircuitAlertAt: null,
      telegramEnabled: true,
      encryptedTelegramBotToken: encTg.encrypted,
      telegramBotUsername: 'workpulse_bot',
      telegramTimeoutMs: 8000,
      telegramConsecutiveFailures: 0,
      telegramCircuitOpenUntil: null,
      telegramLastCircuitAlertAt: null,
      triggerMatrixJson: null,
    };

    mockPrisma = {
      notification: {
        create: vi.fn(async ({ data }: any) => ({ id: 'notif-1', ...data })),
        findUnique: vi.fn(async () => null),
      },
      notificationChannelConfig: {
        update: vi.fn(async ({ data }: any) => {
          cfg = { ...cfg, ...data };
          return cfg;
        }),
      },
      user: {
        findMany: vi.fn(async () => []),
        update: vi.fn(async () => ({})),
      },
    };
    mockClock = { now: vi.fn(() => new Date('2026-12-29T02:00:00Z')) };
    mockConfigService = {
      getOrCreateConfig: vi.fn(async () => cfg),
      recordTestOutcome: vi.fn(async () => undefined),
    };
    service = new OutboundNotificationService(mockPrisma, mockClock, mockConfigService);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (prevKey === undefined) delete process.env.NOTIFICATION_ENCRYPTION_KEY;
    else process.env.NOTIFICATION_ENCRYPTION_KEY = prevKey;
  });

  it('mengirim undangan akun baru ke Email Pribadi tanpa mencatat token mentah ke tabel notifications', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ messageId: 'm-1' }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const rawToken = 'SUPER-SECRET-INVITE-TOKEN-99999';
    const res = await service.sendAccountInvitation({
      userId: 'usr-new',
      fullName: 'Budi Santoso',
      companyEmail: 'budi@dutamedia.com',
      personalEmail: 'budi.pribadi@gmail.com',
      rawToken,
      activationUrl: `https://dutamedia-workpulse.vercel.app/activate?token=${rawToken}`,
      expiresAt: new Date('2027-01-01T10:00:00Z'),
    });

    expect(res.email.status).toBe('SENT');
    expect(res.email.target).toBe('budi.pribadi@gmail.com');

    const sentPayload = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(sentPayload.to[0].email).toBe('budi.pribadi@gmail.com');
    expect(sentPayload.htmlContent).toContain('budi@dutamedia.com');
    expect(sentPayload.htmlContent).toContain(rawToken);

    // Log tabel notifications TIDAK BOLEH mengandung token mentah
    const loggedCall = mockPrisma.notification.create.mock.calls[0][0].data;
    expect(loggedCall.channel).toBe(NotificationChannel.EMAIL);
    expect(loggedCall.status).toBe(NotificationStatus.SENT);
    expect(loggedCall.message).not.toContain(rawToken);
    expect(loggedCall.recipientAddress).toBe('bu***@gmail.com');
  });

  it('menandai user BLOCKED pada Telegram 403 dan membuka Circuit Breaker terpisah setelah gagal ke-5', async () => {
    // User aktif dengan Telegram terhubung
    mockPrisma.user.findMany.mockImplementation(async (args: any) => {
      if (args?.where?.id) {
        return [
          {
            id: 'usr-1',
            fullName: 'Aditya',
            email: 'adit@dutamedia.com',
            telegramChatId: '777888999',
            telegramStatus: TelegramLinkStatus.CONNECTED,
          },
        ];
      }
      // Query admin saat circuit breaker terbuka
      return [{ id: 'admin-1' }];
    });

    cfg.emailConsecutiveFailures = 4; // Gagal ke-5 akan membuka circuit Email saja
    const mockFetch = vi.fn(async (url: string) => {
      if (String(url).includes('brevo.com')) {
        return { ok: false, status: 500, text: async () => 'SMTP down' };
      }
      return {
        ok: false,
        status: 403,
        json: async () => ({ ok: false, description: 'Forbidden: bot was blocked by the user' }),
      };
    });
    vi.stubGlobal('fetch', mockFetch);

    await service.dispatchOperationalEvent({
      triggerType: 'BLOCKER_CRITICAL_HIGH',
      recipientUserIds: ['usr-1'],
      title: 'Kendala Kritis',
      message: 'Server API down',
      idempotencyBaseKey: 'blk:1',
    });

    // Email circuit breaker terbuka + alert In-App dikirim ke admin; Telegram circuit tetap tutup, user jadi BLOCKED
    expect(cfg.emailCircuitOpenUntil).toBeInstanceOf(Date);
    expect(cfg.telegramCircuitOpenUntil).toBeNull();
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: 'usr-1' },
      data: { telegramStatus: TelegramLinkStatus.BLOCKED },
    });

    const alertCreated = mockPrisma.notification.create.mock.calls.find(
      (c: any) => c[0].data.triggerType === 'NOTIFICATION_CHANNEL_CIRCUIT_OPEN',
    );
    expect(alertCreated).toBeDefined();
    expect(alertCreated[0].data.channel).toBe(NotificationChannel.IN_APP_CENTER);
  });

  it('tidak mengirim notifikasi operasional ke pengguna INACTIVE (filter status ACTIVE)', async () => {
    mockPrisma.user.findMany.mockResolvedValue([]);
    const res = await service.dispatchOperationalEvent({
      triggerType: 'BLOCKER_ESCALATED',
      recipientUserIds: ['usr-inactive'],
      title: 'Eskalasi',
      message: 'Terlambat',
    });
    expect(res).toEqual({ emailSent: 0, telegramSent: 0 });
    expect(mockPrisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: UserStatus.ACTIVE }),
      }),
    );
  });
});
