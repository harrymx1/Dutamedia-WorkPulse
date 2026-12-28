import { EvidenceStorageProvider } from '@prisma/client';
import {
  ObjectStorageAdapter,
  StorageHealthCheckResult,
  StoredObjectLocation,
} from '../storage-provider.interface';

export interface SupabaseStorageAdapterOptions {
  supabaseUrl: string;
  serviceRoleKey: string;
  bucket: string;
  timeoutMs?: number;
}

export class SupabaseStorageAdapter implements ObjectStorageAdapter {
  readonly provider = EvidenceStorageProvider.SUPABASE;
  readonly bucket: string;
  private readonly baseUrl: string;
  private readonly serviceRoleKey: string;
  private readonly timeoutMs: number;

  constructor(options: SupabaseStorageAdapterOptions) {
    this.baseUrl = options.supabaseUrl.replace(/\/+$/, '');
    this.serviceRoleKey = options.serviceRoleKey;
    this.bucket = options.bucket;
    this.timeoutMs = Math.max(3000, options.timeoutMs ?? 15000);
  }

  private encodeKeyPath(key: string): string {
    return key
      .replace(/^\/+/, '')
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      apikey: this.serviceRoleKey,
      ...(extra || {}),
    };
    // Format kunci baru Supabase (sb_secret_...) bukan JWT sehingga hanya dikirim lewat header apikey.
    // Format kunci service_role lama (JWT eyJ...) tetap menyertakan Authorization: Bearer.
    if (!this.serviceRoleKey.startsWith('sb_secret_')) {
      headers.Authorization = `Bearer ${this.serviceRoleKey}`;
    }
    return headers;
  }

  async upload(
    key: string,
    buffer: Buffer,
    contentType: string,
  ): Promise<StoredObjectLocation> {
    const encodedKey = this.encodeKeyPath(key);
    const url = `${this.baseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodedKey}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: this.buildHeaders({
        'Content-Type': contentType || 'application/octet-stream',
        'x-upsert': 'true',
      }),
      body: new Uint8Array(buffer),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(
        `Gagal mengunggah berkas ke Supabase Storage (HTTP ${res.status})${errText ? `: ${errText.slice(0, 180)}` : ''}`,
      );
    }

    return {
      provider: this.provider,
      bucket: this.bucket,
      key,
    };
  }

  async download(key: string): Promise<Buffer> {
    const encodedKey = this.encodeKeyPath(key);
    const url = `${this.baseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodedKey}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: this.buildHeaders(),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!res.ok) {
      throw new Error(`Gagal mengunduh berkas dari Supabase Storage (HTTP ${res.status}).`);
    }

    const arrayBuf = await res.arrayBuffer();
    return Buffer.from(arrayBuf);
  }

  async delete(key: string): Promise<void> {
    const encodedKey = this.encodeKeyPath(key);
    const url = `${this.baseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodedKey}`;

    const res = await fetch(url, {
      method: 'DELETE',
      headers: this.buildHeaders(),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!res.ok && res.status !== 404) {
      throw new Error(`Gagal menghapus berkas dari Supabase Storage (HTTP ${res.status}).`);
    }
  }

  async healthCheck(): Promise<StorageHealthCheckResult> {
    try {
      const url = `${this.baseUrl}/storage/v1/bucket/${encodeURIComponent(this.bucket)}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: this.buildHeaders(),
        signal: AbortSignal.timeout(Math.min(this.timeoutMs, 6000)),
      });
      if (!res.ok) {
        return {
          ok: false,
          provider: this.provider,
          detail: `Supabase Storage bucket tidak dapat dijangkau (HTTP ${res.status}).`,
        };
      }
      return { ok: true, provider: this.provider };
    } catch (err: any) {
      return {
        ok: false,
        provider: this.provider,
        detail: err?.message || 'Gagal menghubungi Supabase Storage.',
      };
    }
  }
}
