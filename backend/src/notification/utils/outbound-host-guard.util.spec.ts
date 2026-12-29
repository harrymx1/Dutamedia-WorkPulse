import { describe, expect, it } from 'vitest';
import { validateOutboundSmtpHost } from './outbound-host-guard.util';

describe('outbound-host-guard.util (Fase 6 Anti-SSRF SMTP)', () => {
  it('mengizinkan host SMTP publik yang meresolusi ke IP publik pada port 587/465', async () => {
    const res = await validateOutboundSmtpHost('smtp.gmail.com', 587, {
      allowedPrivateHosts: [],
      dnsLookup: async () => [{ address: '142.250.4.108', family: 4 }],
    });
    expect(res).toEqual({ ok: true, normalizedHost: 'smtp.gmail.com' });
  });

  it('menolak port 25, localhost, IP privat, dan metadata cloud', async () => {
    expect((await validateOutboundSmtpHost('smtp.gmail.com', 25, { allowedPrivateHosts: [] })).ok).toBe(false);
    expect((await validateOutboundSmtpHost('localhost', 587, { allowedPrivateHosts: [] })).ok).toBe(false);
    expect((await validateOutboundSmtpHost('169.254.169.254', 587, { allowedPrivateHosts: [] })).ok).toBe(false);
    expect(
      (
        await validateOutboundSmtpHost('evil-rebind.example.com', 587, {
          allowedPrivateHosts: [],
          dnsLookup: async () => [{ address: '127.0.0.1', family: 4 }],
        })
      ).ok,
    ).toBe(false);
  });

  it('mengizinkan host mail internal bila didaftarkan eksplisit di OUTBOUND_ALLOWED_PRIVATE_HOSTS', async () => {
    const res = await validateOutboundSmtpHost('mail.kantor.local', 587, {
      allowedPrivateHosts: ['mail.kantor.local'],
    });
    expect(res).toEqual({ ok: true, normalizedHost: 'mail.kantor.local' });
  });
});
