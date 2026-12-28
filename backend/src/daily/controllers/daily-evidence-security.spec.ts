import { describe, expect, it, vi } from 'vitest';
import { DailyController } from './daily.controller';
import { AuthController } from '../../auth/auth.controller';

describe('Evidence Download & Logout Cache Security Headers', () => {
  it('DailyController.downloadEvidenceFile selalu mengirim Cache-Control no-store agar berkas privat tidak tersimpan di cache browser lintas sesi', async () => {
    const workEvidenceService = {
      getEvidenceFileForDownload: vi.fn().mockResolvedValue({
        fileName: 'bukti-sah.png',
        mimeType: 'image/png',
        fileSize: 70,
        fileData: Buffer.from('fake-png-bytes'),
        inlinePreview: true,
      }),
    };
    const controller = new DailyController(
      {} as any,
      {} as any,
      workEvidenceService as any,
    );

    const headers: Record<string, string> = {};
    const res = {
      setHeader: vi.fn((k: string, v: string) => {
        headers[k.toLowerCase()] = v;
      }),
      send: vi.fn(),
    };

    await controller.downloadEvidenceFile(
      { user: { id: 'user-1' } },
      'ev-1',
      res,
    );

    expect(workEvidenceService.getEvidenceFileForDownload).toHaveBeenCalledWith(
      'user-1',
      'ev-1',
    );
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['cache-control']).toBe(
      'private, no-store, no-cache, must-revalidate',
    );
    expect(headers['pragma']).toBe('no-cache');
    expect(headers['expires']).toBe('0');
    expect(res.send).toHaveBeenCalledTimes(1);
  });

  it('AuthController.logout membersihkan cookie sesi (atribut produksi cocok) dan mengirim Clear-Site-Data: "cache"', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const authService = { logout: vi.fn().mockResolvedValue(undefined) };
      const controller = new AuthController(authService as any);

      const clearedCookies: Array<{ name: string; options: Record<string, unknown> }> = [];
      const headers: Record<string, string> = {};
      const res = {
        clearCookie: vi.fn((name: string, options: Record<string, unknown>) => {
          clearedCookies.push({ name, options });
        }),
        setHeader: vi.fn((k: string, v: string) => {
          headers[k.toLowerCase()] = v;
        }),
      };

      const result = await controller.logout(
        { sessionId: 'sess-123' } as any,
        res as any,
      );

      expect(authService.logout).toHaveBeenCalledWith('sess-123');
      expect(clearedCookies).toEqual([
        {
          name: 'access_token',
          options: { httpOnly: true, secure: true, sameSite: 'strict', path: '/' },
        },
        {
          name: 'csrf_token',
          options: { httpOnly: false, secure: true, sameSite: 'strict', path: '/' },
        },
      ]);
      expect(headers['clear-site-data']).toBe('"cache"');
      expect(result.message).toContain('berhasil keluar');
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });
});
