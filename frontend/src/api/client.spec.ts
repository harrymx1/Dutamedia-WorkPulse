import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiClient, ApiError } from './client';

describe('apiClient 429 classification (Render cold-start vs backend rate-limit)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('memperlakukan 429 berformat HTML (Render baru deploy/bangun) sebagai SERVER_HIBERNATING tanpa mengunci login', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        headers: new Headers({ 'content-type': 'text/html' }),
        text: async () => '<!doctype html><html><body>Too Many Requests</body></html>',
      }),
    );

    await expect(apiClient('/v1/auth/login', { method: 'POST' })).rejects.toMatchObject({
      code: 'SERVER_HIBERNATING',
      statusCode: 429,
    });
  });

  it('memperlakukan 429 berformat teks polos dari proxy tanpa amplop JSON backend sebagai SERVER_HIBERNATING', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        headers: new Headers({ 'content-type': 'text/plain' }),
        text: async () => 'Too Many Requests',
      }),
    );

    await expect(apiClient('/v1/auth/login', { method: 'POST' })).rejects.toMatchObject({
      code: 'SERVER_HIBERNATING',
      statusCode: 429,
    });
  });

  it('memperlakukan 429 berformat amplop JSON resmi backend (AUTH_RATE_LIMIT_EXCEEDED) sebagai AUTH_RATE_LIMIT_EXCEEDED', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: false,
          statusCode: 429,
          data: null,
          error: {
            code: 'AUTH_RATE_LIMIT_EXCEEDED',
            message: 'Terlalu banyak percobaan masuk. Demi keamanan sistem, silakan tunggu 1 menit sebelum mencoba kembali.',
            details: [],
          },
        }),
      }),
    );

    let caught: any = null;
    try {
      await apiClient('/v1/auth/login', { method: 'POST' });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect(caught.code).toBe('AUTH_RATE_LIMIT_EXCEEDED');
    expect(caught.statusCode).toBe(429);
  });
});
