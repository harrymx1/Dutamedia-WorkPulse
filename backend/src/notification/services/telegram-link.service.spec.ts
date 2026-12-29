import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TelegramLinkStatus } from '@prisma/client';
import { TelegramLinkService } from './telegram-link.service';
import {
  encryptNotificationSecret,
  hashSha256Hex,
} from '../utils/notification-secret-crypto.util';

describe('TelegramLinkService (Fase 6 — Siklus 6.3)', () => {
  const prevKey = process.env.NOTIFICATION_ENCRYPTION_KEY;
  const testKey = 'f1e2d3c4b5a697887766554433221100ffeeddccbbaa99887766554433221100';
  const webhookSecretPlain = 'webhook-secret-token-xyz-123456';

  let mockPrisma: any;
  let mockClock: any;
  let mockConfigService: any;
  let service: TelegramLinkService;
  let cfg: any;

  beforeEach(() => {
    process.env.NOTIFICATION_ENCRYPTION_KEY = testKey;
    const encToken = encryptNotificationSecret('12345:bot-secret', testKey);
    const encHook = encryptNotificationSecret(webhookSecretPlain, testKey);
    if (!encToken.ok || !encHook.ok) throw new Error('encrypt failed');

    cfg = {
      telegramEnabled: true,
      encryptedTelegramBotToken: encToken.encrypted,
      telegramBotUsername: 'dutamedia_wp_bot',
      encryptedWebhookSecret: encHook.encrypted,
      telegramWebhookActive: true,
      telegramTimeoutMs: 8000,
    };

    mockPrisma = {
      user: {
        findUnique: vi.fn(),
        findFirst: vi.fn(async () => null),
        update: vi.fn(async () => ({})),
      },
      telegramLinkToken: {
        create: vi.fn(async ({ data }: any) => ({ id: 'tlt-1', ...data })),
        findUnique: vi.fn(),
        update: vi.fn(async () => ({})),
      },
      $transaction: vi.fn(async (ops: any[]) => Promise.all(ops)),
    };
    mockClock = { now: vi.fn(() => new Date('2026-12-29T02:00:00Z')) };
    mockConfigService = { getOrCreateConfig: vi.fn(async () => cfg) };
    service = new TelegramLinkService(mockPrisma, mockClock, mockConfigService);
  });

  afterEach(() => {
    if (prevKey === undefined) delete process.env.NOTIFICATION_ENCRYPTION_KEY;
    else process.env.NOTIFICATION_ENCRYPTION_KEY = prevKey;
  });

  it('menolak Webhook bila header X-Telegram-Bot-Api-Secret-Token salah, dan selalu membalas { ok: true } untuk pesan non-/start', async () => {
    await expect(
      service.handleWebhookUpdate('token-palsu', { update_id: 1, message: { message_id: 1, text: 'halo' } }),
    ).rejects.toMatchObject({ status: 401 });

    const ignoredRes = await service.handleWebhookUpdate(webhookSecretPlain, {
      update_id: 2,
      message: { message_id: 2, text: 'halo bot', chat: { id: 555111 } },
    });
    expect(ignoredRes).toEqual({ ok: true, ignored: true });
  });

  it('menautkan akun karyawan lewat /start <kode> yang sah dan menolak chat_id duplikat', async () => {
    const rawCode = 'kode-link-15-menit';
    const sendMessage = vi.fn().mockResolvedValue({ ok: true, latencyMs: 50 });
    const fakeFactory = () => ({ sendMessage }) as any;

    mockPrisma.telegramLinkToken.findUnique.mockResolvedValue({
      id: 'tlt-1',
      userId: 'usr-1',
      tokenHash: hashSha256Hex(rawCode),
      expiresAt: new Date('2026-12-29T02:15:00Z'),
      usedAt: null,
      user: { id: 'usr-1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
    });

    const linked = await service.handleWebhookUpdate(
      webhookSecretPlain,
      {
        update_id: 10,
        message: {
          message_id: 10,
          text: `/start ${rawCode}`,
          chat: { id: 99887766 },
          from: { id: 99887766, username: 'aditya_dev' },
        },
      },
      fakeFactory,
    );

    expect(linked).toEqual({ ok: true, linked: true });
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: 'usr-1' },
      data: expect.objectContaining({
        telegramChatId: '99887766',
        telegramUsername: 'aditya_dev',
        telegramStatus: TelegramLinkStatus.CONNECTED,
      }),
    });
    expect(sendMessage).toHaveBeenCalledTimes(1);

    // Uji chat_id duplikat -> tidak menautkan ke akun lain
    mockPrisma.user.findFirst.mockResolvedValue({ id: 'usr-other' });
    const dup = await service.handleWebhookUpdate(
      webhookSecretPlain,
      {
        update_id: 11,
        message: {
          message_id: 11,
          text: `/start ${rawCode}`,
          chat: { id: 99887766 },
        },
      },
      fakeFactory,
    );
    expect(dup).toEqual({ ok: true, ignored: true });
  });
});
