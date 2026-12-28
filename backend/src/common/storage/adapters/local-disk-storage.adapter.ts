import * as fs from 'fs/promises';
import * as path from 'path';
import { EvidenceStorageProvider } from '@prisma/client';
import {
  ObjectStorageAdapter,
  StorageHealthCheckResult,
  StoredObjectLocation,
} from '../storage-provider.interface';

export class LocalDiskStorageAdapter implements ObjectStorageAdapter {
  readonly provider = EvidenceStorageProvider.LOCAL_DISK;
  readonly bucket: string;
  private readonly rootDir: string;

  constructor(options?: { rootDir?: string; bucket?: string }) {
    this.bucket = options?.bucket || 'local-disk';
    this.rootDir = path.resolve(
      options?.rootDir || path.join(process.cwd(), 'uploads', 'workpulse-evidence'),
    );
  }

  private resolveSafePath(storageKey: string): string {
    const cleaned = String(storageKey || '')
      .replace(/\\/g, '/')
      .replace(/^\/+/, '');
    if (!cleaned || cleaned.includes('..') || cleaned.includes('\0')) {
      throw new Error('Kunci penyimpanan berkas tidak valid.');
    }
    const target = path.resolve(this.rootDir, cleaned);
    const relative = path.relative(this.rootDir, target);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error('Akses jalur penyimpanan di luar direktori yang diizinkan ditolak.');
    }
    return target;
  }

  async upload(
    key: string,
    buffer: Buffer,
    _contentType: string,
  ): Promise<StoredObjectLocation> {
    const targetPath = this.resolveSafePath(key);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, buffer);
    return {
      provider: this.provider,
      bucket: this.bucket,
      key,
    };
  }

  async download(key: string): Promise<Buffer> {
    const targetPath = this.resolveSafePath(key);
    return fs.readFile(targetPath);
  }

  async delete(key: string): Promise<void> {
    const targetPath = this.resolveSafePath(key);
    try {
      await fs.unlink(targetPath);
    } catch (err: any) {
      if (err?.code !== 'ENOENT') {
        throw err;
      }
    }
  }

  async healthCheck(): Promise<StorageHealthCheckResult> {
    try {
      await fs.mkdir(this.rootDir, { recursive: true });
      const probePath = path.join(this.rootDir, `.healthcheck-${process.pid}.tmp`);
      await fs.writeFile(probePath, 'ok');
      await fs.unlink(probePath).catch(() => undefined);
      return { ok: true, provider: this.provider };
    } catch (err: any) {
      return {
        ok: false,
        provider: this.provider,
        detail: err?.message || 'Direktori penyimpanan lokal tidak dapat diakses.',
      };
    }
  }
}
