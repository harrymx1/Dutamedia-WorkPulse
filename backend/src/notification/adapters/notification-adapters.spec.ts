import { afterEach, describe, expect, it, vi } from 'vitest';
import { SmtpEmailAdapter } from './smtp-email.adapter';
import { BrevoHttpEmailAdapter } from './brevo-http-email.adapter';
import { ResendHttpEmailAdapter } from './resend-http-email.adapter';
import { TelegramBotClient } from './telegram-bot.client';

describe('Notification Outbound Adapters (Fase 6)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const sampleEmail = {
    to: 'budi@gmail.com',
    toName: 'Budi',
    subject: 'Uji Email',
    html: '<p>Halo</p>',
    text: 'Halo',
    fromName: 'WorkPulse',
    fromAddress: 'noreply@dutamedia.com',
  };

  it('SmtpEmailAdapter mengirim email melalui transporter dan menangani error dengan rapi', async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: '<msg-1@smtp>' });
    const adapter = new SmtpEmailAdapter({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      username: 'noreply@dutamedia.com',
      password: 'app-password',
      transporterOverride: { sendMail },
    });

    const okRes = await adapter.sendEmail(sampleEmail);
    expect(okRes.ok).toBe(true);
    expect(okRes.messageId).toBe('<msg-1@smtp>');

    const failAdapter = new SmtpEmailAdapter({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      username: 'noreply@dutamedia.com',
      password: 'wrong',
      transporterOverride: {
        sendMail: vi.fn().mockRejectedValue(Object.assign(new Error('Invalid login'), { code: 'EAUTH' })),
      },
    });
    const failRes = await failAdapter.sendEmail(sampleEmail);
    expect(failRes.ok).toBe(false);
    expect(failRes.errorCode).toBe('EAUTH');
  });

  it('BrevoHttpEmailAdapter dan ResendHttpEmailAdapter mengirim payload HTTPS dengan header otentikasi tepat', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ messageId: '<brevo-1>' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ id: 're_12345' }),
      });
    vi.stubGlobal('fetch', mockFetch);

    const brevo = new BrevoHttpEmailAdapter({ apiKey: 'xkeysib-test' });
    const bRes = await brevo.sendEmail(sampleEmail);
    expect(bRes.ok).toBe(true);
    expect(bRes.messageId).toBe('<brevo-1>');
    expect(mockFetch.mock.calls[0][1].headers['api-key']).toBe('xkeysib-test');

    const resend = new ResendHttpEmailAdapter({ apiKey: 're_test' });
    const rRes = await resend.sendEmail(sampleEmail);
    expect(rRes.ok).toBe(true);
    expect(rRes.messageId).toBe('re_12345');
    expect(mockFetch.mock.calls[1][1].headers['Authorization']).toBe('Bearer re_test');
  });

  it('TelegramBotClient mendeteksi 403 botBlocked dan 429 retryAfterSeconds secara akurat', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({ ok: false, description: 'Forbidden: bot was blocked by the user' }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({
          ok: false,
          description: 'Too Many Requests: retry after 12',
          parameters: { retry_after: 12 },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true, result: { id: 1001, username: 'workpulse_bot', first_name: 'WorkPulse' } }),
      });
    vi.stubGlobal('fetch', mockFetch);

    const client = new TelegramBotClient({ botToken: '12345:token' });
    const blocked = await client.sendMessage({ chatId: '777', html: '<b>Halo</b>' });
    expect(blocked.ok).toBe(false);
    expect(blocked.botBlocked).toBe(true);
    expect(blocked.errorCode).toBe('TELEGRAM_BOT_BLOCKED');

    const limited = await client.sendMessage({ chatId: '777', html: '<b>Halo</b>' });
    expect(limited.ok).toBe(false);
    expect(limited.retryAfterSeconds).toBe(12);
    expect(limited.errorCode).toBe('TELEGRAM_RATE_LIMITED');

    const me = await client.getMe();
    expect(me.ok).toBe(true);
    expect(me.bot?.username).toBe('workpulse_bot');
  });
});
