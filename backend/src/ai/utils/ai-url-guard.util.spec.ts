import { describe, expect, it, vi } from 'vitest';
import { isPrivateOrReservedIp, validateAiEndpointUrl } from './ai-url-guard.util';

describe('ai-url-guard.util (Anti-SSRF & Anti-DNS Rebinding)', () => {
  it('mendeteksi seluruh rentang IP lokal, privat, dan metadata cloud', () => {
    expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('10.0.0.5')).toBe(true);
    expect(isPrivateOrReservedIp('172.16.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('192.168.1.10')).toBe(true);
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('::1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('fe80::1')).toBe(true);
    expect(isPrivateOrReservedIp('fc00::1')).toBe(true);

    expect(isPrivateOrReservedIp('142.250.190.46')).toBe(false);
    expect(isPrivateOrReservedIp('104.18.6.192')).toBe(false);
  });

  it('menerima URL HTTPS publik yang semua hasil DNS-nya IP publik', async () => {
    const dnsLookup = vi.fn().mockResolvedValue([{ address: '142.250.190.46', family: 4 }]);
    const res = await validateAiEndpointUrl('https://api.openai.com/v1/', {
      nodeEnv: 'production',
      allowedPrivateHosts: [],
      dnsLookup,
    });
    expect(res).toEqual({
      ok: true,
      normalizedUrl: 'https://api.openai.com/v1',
      hostname: 'api.openai.com',
    });
  });

  it('memblokir HTTP di produksi, localhost, IP metadata, dan kredensial di URL', async () => {
    const dnsLookup = vi.fn().mockResolvedValue([{ address: '142.250.190.46', family: 4 }]);

    expect(
      (await validateAiEndpointUrl('http://api.openai.com/v1', { nodeEnv: 'production', allowedPrivateHosts: [], dnsLookup })).ok,
    ).toBe(false);
    expect(
      (await validateAiEndpointUrl('https://localhost:11434/v1', { nodeEnv: 'production', allowedPrivateHosts: [], dnsLookup })).ok,
    ).toBe(false);
    expect(
      (await validateAiEndpointUrl('https://169.254.169.254/latest/meta-data', { nodeEnv: 'production', allowedPrivateHosts: [], dnsLookup })).ok,
    ).toBe(false);
    expect(
      (await validateAiEndpointUrl('https://user:pass@api.openai.com/v1', { nodeEnv: 'production', allowedPrivateHosts: [], dnsLookup })).ok,
    ).toBe(false);
  });

  it('memblokir serangan DNS Rebinding jika salah satu IP DNS mengarah ke IP privat', async () => {
    const dnsLookup = vi.fn().mockResolvedValue([
      { address: '104.18.6.192', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ]);
    const res = await validateAiEndpointUrl('https://evil-rebind.example.com/v1', {
      nodeEnv: 'production',
      allowedPrivateHosts: [],
      dnsLookup,
    });
    expect(res.ok).toBe(false);
  });

  it('mengizinkan host internal HANYA jika terdaftar eksplisit di AI_ALLOWED_PRIVATE_HOSTS', async () => {
    const dnsLookup = vi.fn();
    const res = await validateAiEndpointUrl('http://ollama.internal:11434/v1', {
      nodeEnv: 'production',
      allowedPrivateHosts: ['ollama.internal'],
      dnsLookup,
    });
    expect(res.ok).toBe(true);
    expect(dnsLookup).not.toHaveBeenCalled();
  });
});
