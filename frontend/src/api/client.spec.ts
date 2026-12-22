import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiClient, ApiError } from './client';

describe('apiClient error handling (429 proxy vs backend rate-limit, 5xx, dan putus jaringan)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('memperlakukan 429 berformat HTML sebagai UPSTREAM_RATE_LIMIT dengan pesan faktual tanpa menebak mode hening', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        headers: new Headers({ 'content-type': 'text/html' }),
        text: async () => '<!doctype html><html><body>Too Many Requests</body></html>',
      }),
    );

    let caught: any = null;
    try {
      await apiClient('/v1/auth/login', { method: 'POST' });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect(caught.code).toBe('UPSTREAM_RATE_LIMIT');
    expect(caught.statusCode).toBe(429);
    expect(caught.message).toBe(
      'Permintaan sementara dibatasi oleh layanan penghubung/hosting (kode 429). Silakan tunggu sebentar lalu coba kembali.',
    );
    expect(caught.message.toLowerCase()).not.toContain('mode hening');
    expect(caught.message.toLowerCase()).not.toContain('render');
  });

  it('memperlakukan 429 teks polos "Too Many Requests" tanpa rincian tambahan sebagai UPSTREAM_RATE_LIMIT bersih', async () => {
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
      code: 'UPSTREAM_RATE_LIMIT',
      statusCode: 429,
      message:
        'Permintaan sementara dibatasi oleh layanan penghubung/hosting (kode 429). Silakan tunggu sebentar lalu coba kembali.',
    });
  });

  it('menyertakan teks asli non-HTML dan header Retry-After saat 429 dari penghubung/hosting memilikinya', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        headers: new Headers({
          'content-type': 'text/plain',
          'retry-after': '30',
        }),
        text: async () => 'Rate limit reached for this IP',
      }),
    );

    await expect(apiClient('/v1/auth/login', { method: 'POST' })).rejects.toMatchObject({
      code: 'UPSTREAM_RATE_LIMIT',
      statusCode: 429,
      message:
        'Permintaan sementara dibatasi oleh layanan penghubung/hosting (kode 429: Rate limit reached for this IP). Silakan tunggu sekitar 30 detik lalu coba kembali.',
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

  it('mengembalikan SERVER_UNAVAILABLE dengan kode status asli untuk HTTP 503', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        headers: new Headers({ 'content-type': 'text/html' }),
        text: async () => '<html><body>Service Unavailable</body></html>',
      }),
    );

    await expect(apiClient('/v1/auth/login', { method: 'POST' })).rejects.toMatchObject({
      code: 'SERVER_UNAVAILABLE',
      statusCode: 503,
      message:
        'Layanan server sementara tidak tersedia (kode 503). Silakan tunggu beberapa saat lalu coba kembali.',
    });
  });

  it('mengembalikan NETWORK_ERROR dengan pesan putus koneksi saat fetch melempar error jaringan', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(apiClient('/v1/auth/login', { method: 'POST' })).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      statusCode: 0,
      message:
        'Tidak dapat terhubung ke server. Periksa koneksi internet Anda atau coba kembali beberapa saat lagi.',
    });
  });
});
