import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { EvidenceStorageProvider } from '@prisma/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalDiskStorageAdapter } from './local-disk-storage.adapter';
import { SupabaseStorageAdapter } from './supabase-storage.adapter';
import { S3StorageAdapter } from './s3-storage.adapter';

describe('Object Storage Adapters (Fase 5 — LOCAL_DISK, SUPABASE, S3)', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    vi.unstubAllGlobals();
    for (const dir of tempDirs.splice(0)) {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  });

  it('LocalDiskStorageAdapter dapat upload, download, delete, healthCheck, dan menolak path traversal', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'workpulse-storage-test-'));
    tempDirs.push(tmpDir);

    const adapter = new LocalDiskStorageAdapter({ rootDir: tmpDir, bucket: 'local-test' });
    const payload = Buffer.from('isi-berkas-uji-lokal', 'utf8');

    const loc = await adapter.upload('evidences/2026/12/usr-1/file.txt', payload, 'text/plain');
    expect(loc).toEqual({
      provider: EvidenceStorageProvider.LOCAL_DISK,
      bucket: 'local-test',
      key: 'evidences/2026/12/usr-1/file.txt',
    });

    const downloaded = await adapter.download('evidences/2026/12/usr-1/file.txt');
    expect(downloaded.equals(payload)).toBe(true);

    const health = await adapter.healthCheck();
    expect(health.ok).toBe(true);

    await adapter.delete('evidences/2026/12/usr-1/file.txt');
    await expect(adapter.download('evidences/2026/12/usr-1/file.txt')).rejects.toThrow();

    // Hapus kunci yang tidak ada tidak boleh melempar error
    await expect(adapter.delete('evidences/2026/12/usr-1/tidak-ada.txt')).resolves.toBeUndefined();

    // Anti path-traversal
    await expect(adapter.download('../../etc/passwd')).rejects.toThrow(/tidak valid|ditolak/i);
  });

  it('SupabaseStorageAdapter mengirim apikey saja untuk sb_secret_ dan Bearer+apikey untuk kunci JWT lama', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 200, text: async () => '' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () => Uint8Array.from([1, 2, 3, 4]).buffer,
      })
      .mockResolvedValueOnce({ ok: true, status: 200 })
      .mockResolvedValueOnce({ ok: true, status: 200 })
      .mockResolvedValueOnce({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);

    // 1. Format baru sb_secret_... -> hanya apikey (tanpa Authorization: Bearer)
    const modernAdapter = new SupabaseStorageAdapter({
      supabaseUrl: 'https://demo-ref.supabase.co',
      serviceRoleKey: 'sb_secret_modern_key_123',
      bucket: 'workpulse-evidence',
    });

    const loc = await modernAdapter.upload(
      'evidences/2026/12/u1/a.png',
      Buffer.from([1, 2, 3, 4]),
      'image/png',
    );
    expect(loc.provider).toBe(EvidenceStorageProvider.SUPABASE);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://demo-ref.supabase.co/storage/v1/object/workpulse-evidence/evidences/2026/12/u1/a.png',
    );
    expect(fetchMock.mock.calls[0][1].headers.apikey).toBe('sb_secret_modern_key_123');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();

    const downloaded = await modernAdapter.download('evidences/2026/12/u1/a.png');
    expect(Array.from(downloaded)).toEqual([1, 2, 3, 4]);

    await modernAdapter.delete('evidences/2026/12/u1/a.png');
    const health = await modernAdapter.healthCheck();
    expect(health.ok).toBe(true);

    // 2. Format lama JWT (eyJ...) -> tetap mengirim apikey + Authorization: Bearer
    const legacyAdapter = new SupabaseStorageAdapter({
      supabaseUrl: 'https://demo-ref.supabase.co',
      serviceRoleKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.legacy',
      bucket: 'workpulse-evidence',
    });
    const legacyHealth = await legacyAdapter.healthCheck();
    expect(legacyHealth.ok).toBe(true);
    expect(fetchMock.mock.calls[4][1].headers.apikey).toBe(
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.legacy',
    );
    expect(fetchMock.mock.calls[4][1].headers.Authorization).toBe(
      'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.legacy',
    );
  });

  it('S3StorageAdapter mengirim Put/Get/Delete/HeadBucket lewat @aws-sdk/client-s3', async () => {
    const sendMock = vi
      .fn()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: { transformToByteArray: async () => new Uint8Array([9, 8, 7]) },
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});

    const adapter = new S3StorageAdapter({
      endpoint: 'https://r2.example.com',
      region: 'auto',
      accessKeyId: 'ak',
      secretAccessKey: 'sk',
      bucket: 'workpulse-prod',
      clientOverride: { send: sendMock } as any,
    });

    const loc = await adapter.upload('evidences/2026/12/u1/doc.pdf', Buffer.from('%PDF-1.7'), 'application/pdf');
    expect(loc.provider).toBe(EvidenceStorageProvider.S3);

    const data = await adapter.download('evidences/2026/12/u1/doc.pdf');
    expect(Array.from(data)).toEqual([9, 8, 7]);

    await adapter.delete('evidences/2026/12/u1/doc.pdf');
    const health = await adapter.healthCheck();
    expect(health.ok).toBe(true);
    expect(sendMock).toHaveBeenCalledTimes(4);
  });
});
