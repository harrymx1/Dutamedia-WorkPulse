import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as path from 'path';
import { EvidenceStorageProvider } from '@prisma/client';
import {
  ObjectStorageAdapter,
  StorageHealthCheckResult,
  StoredObjectLocation,
} from './storage-provider.interface';
import { LocalDiskStorageAdapter } from './adapters/local-disk-storage.adapter';
import { SupabaseStorageAdapter } from './adapters/supabase-storage.adapter';
import { S3StorageAdapter } from './adapters/s3-storage.adapter';
import { assertValidFileMagicBytes } from './utils/file-magic-bytes.util';

export interface StorageFileValidation {
  mimetype: string;
  size: number;
  originalname?: string;
  buffer?: Buffer;
}

export const WORK_EVIDENCE_MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB limit per berkas bukti kerja
export const WORK_EVIDENCE_ALLOWED_MIME_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/markdown',
  'text/x-markdown',
];

const MARKDOWN_FILE_EXT_REGEX = /\.(md|markdown)$/i;

const MIME_TO_SAFE_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'text/plain': '.txt',
  'text/markdown': '.md',
  'text/x-markdown': '.md',
};

export function resolveConfiguredSupabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const direct = (env.SUPABASE_URL || '').trim();
  if (direct) return direct.replace(/\/+$/, '');
  const ref = (env.SUPABASE_PROJECT_REF || '').trim();
  if (ref && ref !== 'your-supabase-project-ref' && ref !== 'workpulse-storage') {
    return `https://${ref}.supabase.co`;
  }
  return '';
}

export function resolveStorageDriverFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): EvidenceStorageProvider {
  const raw = String(env.STORAGE_DRIVER || '')
    .trim()
    .toUpperCase();
  if (raw === 'SUPABASE') return EvidenceStorageProvider.SUPABASE;
  if (raw === 'S3') return EvidenceStorageProvider.S3;
  if (raw === 'LOCAL_DISK' || raw === 'LOCAL') return EvidenceStorageProvider.LOCAL_DISK;

  // Deteksi otomatis ringan bila STORAGE_DRIVER belum diisi secara eksplisit
  if (resolveConfiguredSupabaseUrl(env) && (env.SUPABASE_SERVICE_ROLE_KEY || '').trim()) {
    return EvidenceStorageProvider.SUPABASE;
  }
  if (
    (env.STORAGE_ENDPOINT || '').trim() &&
    (env.STORAGE_ACCESS_KEY || '').trim() &&
    (env.STORAGE_SECRET_KEY || '').trim() &&
    !String(env.STORAGE_ACCESS_KEY || '').startsWith('ganti-dengan-')
  ) {
    return EvidenceStorageProvider.S3;
  }

  return EvidenceStorageProvider.LOCAL_DISK;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly defaultBucket = process.env.STORAGE_BUCKET || 'workpulse-evidence';
  private readonly projectRef = process.env.SUPABASE_PROJECT_REF || 'workpulse-storage';
  private readonly maxFileSize = 10 * 1024 * 1024; // 10 MB limit (legacy)
  private readonly allowedMimeTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
  ];

  private adapterCache = new Map<EvidenceStorageProvider, ObjectStorageAdapter>();

  /**
   * Mengembalikan driver penyimpanan aktif sesuai konfigurasi variabel lingkungan.
   */
  getActiveStorageProvider(): EvidenceStorageProvider {
    return resolveStorageDriverFromEnv(process.env);
  }

  private getAdapterForProvider(provider: EvidenceStorageProvider): ObjectStorageAdapter {
    const cached = this.adapterCache.get(provider);
    if (cached) return cached;

    let adapter: ObjectStorageAdapter;
    if (provider === EvidenceStorageProvider.SUPABASE) {
      const supabaseUrl = resolveConfiguredSupabaseUrl(process.env);
      const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
      if (!supabaseUrl || !serviceRoleKey) {
        throw new Error(
          'Konfigurasi SUPABASE_URL (atau SUPABASE_PROJECT_REF) dan SUPABASE_SERVICE_ROLE_KEY wajib diisi untuk STORAGE_DRIVER=SUPABASE.',
        );
      }
      adapter = new SupabaseStorageAdapter({
        supabaseUrl,
        serviceRoleKey,
        bucket: process.env.STORAGE_BUCKET || this.defaultBucket,
      });
    } else if (provider === EvidenceStorageProvider.S3) {
      const endpoint = (process.env.STORAGE_ENDPOINT || '').trim();
      const accessKeyId = (process.env.STORAGE_ACCESS_KEY || '').trim();
      const secretAccessKey = (process.env.STORAGE_SECRET_KEY || '').trim();
      const bucket = (process.env.STORAGE_BUCKET || this.defaultBucket).trim();
      if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
        throw new Error(
          'Konfigurasi STORAGE_ENDPOINT, STORAGE_ACCESS_KEY, STORAGE_SECRET_KEY, dan STORAGE_BUCKET wajib diisi untuk STORAGE_DRIVER=S3.',
        );
      }
      adapter = new S3StorageAdapter({
        endpoint,
        region: (process.env.STORAGE_REGION || 'auto').trim(),
        accessKeyId,
        secretAccessKey,
        bucket,
        forcePathStyle: String(process.env.STORAGE_FORCE_PATH_STYLE || '').toLowerCase() === 'true',
      });
    } else {
      adapter = new LocalDiskStorageAdapter({
        rootDir: (process.env.LOCAL_STORAGE_DIR || '').trim() || undefined,
        bucket: process.env.STORAGE_BUCKET || 'local-disk',
      });
    }

    this.adapterCache.set(provider, adapter);
    return adapter;
  }

  /**
   * Khusus untuk unit test atau penyuntikan adapter kustom saat pengujian.
   */
  registerAdapterForTest(adapter: ObjectStorageAdapter): void {
    this.adapterCache.set(adapter.provider, adapter);
  }

  /**
   * Memvalidasi berkas bukti pekerjaan (ukuran maks 5 MB, format gambar/dokumen standar,
   * serta verifikasi magic bytes apabila buffer tersedia).
   */
  validateWorkEvidenceFile(file: StorageFileValidation): void {
    if (!file) {
      throw new BadRequestException('Berkas bukti pekerjaan tidak ditemukan.');
    }

    if (file.size <= 0) {
      throw new BadRequestException('Berkas bukti pekerjaan kosong dan tidak dapat diunggah.');
    }

    if (file.size > WORK_EVIDENCE_MAX_FILE_SIZE) {
      throw new BadRequestException(
        `Ukuran berkas (${(file.size / 1024 / 1024).toFixed(1)} MB) melebihi batas maksimum 5 MB.`,
      );
    }

    const isAllowedMime = WORK_EVIDENCE_ALLOWED_MIME_TYPES.includes(file.mimetype);
    // Browser Windows sering mengirim file .md sebagai application/octet-stream atau kosong
    const isMarkdownByExt =
      MARKDOWN_FILE_EXT_REGEX.test(file.originalname || '') &&
      (!file.mimetype || file.mimetype === 'application/octet-stream' || file.mimetype.startsWith('text/'));

    if (!isAllowedMime && !isMarkdownByExt) {
      throw new BadRequestException(
        `Format berkas (${file.mimetype || 'tidak dikenal'}) tidak didukung. Gunakan JPG, PNG, WEBP, PDF, DOCX, XLSX, MD, atau TXT.`,
      );
    }

    if (file.buffer) {
      assertValidFileMagicBytes({
        buffer: file.buffer,
        mimetype: isMarkdownByExt ? 'text/markdown' : file.mimetype,
        originalname: file.originalname,
      });
    }
  }

  /**
   * Membersihkan nama berkas agar aman untuk header Content-Disposition dan penyimpanan.
   */
  sanitizeFileName(rawName?: string): string {
    const base = (rawName || 'bukti-pekerjaan')
      .replace(/[\\/:*?"<>|\r\n]+/g, '_')
      .trim();
    if (!base) return 'bukti-pekerjaan';
    return base.length <= 200 ? base : base.slice(0, 200);
  }

  /**
   * Membentuk kunci penyimpanan aman & terstruktur: evidences/YYYY/MM/<userId>/<uuid><ext>
   */
  buildWorkEvidenceStorageKey(params: {
    userId: string;
    mimeType: string;
    originalName?: string;
    now?: Date;
  }): string {
    const date = params.now || new Date();
    const yyyy = String(date.getUTCFullYear());
    const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
    const safeUserId = String(params.userId || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '');
    const extFromMime = MIME_TO_SAFE_EXT[(params.mimeType || '').toLowerCase()];
    const rawExt = path.extname(params.originalName || '').toLowerCase();
    const safeExt =
      extFromMime || (/^\.[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : '.bin');
    return `evidences/${yyyy}/${mm}/${safeUserId}/${randomUUID()}${safeExt}`;
  }

  async uploadWorkEvidence(params: {
    userId: string;
    buffer: Buffer;
    mimeType: string;
    originalName?: string;
  }): Promise<StoredObjectLocation> {
    const provider = this.getActiveStorageProvider();
    const adapter = this.getAdapterForProvider(provider);
    const key = this.buildWorkEvidenceStorageKey({
      userId: params.userId,
      mimeType: params.mimeType,
      originalName: params.originalName,
    });
    return adapter.upload(key, params.buffer, params.mimeType);
  }

  async downloadWorkEvidence(params: {
    provider: EvidenceStorageProvider;
    key: string;
  }): Promise<Buffer> {
    if (params.provider === EvidenceStorageProvider.DATABASE_LEGACY) {
      throw new Error('Provider DATABASE_LEGACY dibaca langsung dari kolom file_data.');
    }
    const adapter = this.getAdapterForProvider(params.provider);
    return adapter.download(params.key);
  }

  async deleteWorkEvidence(params: {
    provider?: EvidenceStorageProvider | null;
    key?: string | null;
  }): Promise<void> {
    if (
      !params.key ||
      !params.provider ||
      params.provider === EvidenceStorageProvider.DATABASE_LEGACY
    ) {
      return;
    }
    try {
      const adapter = this.getAdapterForProvider(params.provider);
      await adapter.delete(params.key);
    } catch (err: any) {
      this.logger.warn(
        `Gagal menghapus berkas fisik (${params.provider}:${params.key}): ${err?.message || err}`,
      );
    }
  }

  async healthCheck(): Promise<StorageHealthCheckResult> {
    const provider = this.getActiveStorageProvider();
    try {
      const adapter = this.getAdapterForProvider(provider);
      return await adapter.healthCheck();
    } catch (err: any) {
      return {
        ok: false,
        provider,
        detail: err?.message || 'Konfigurasi penyimpanan berkas belum siap.',
      };
    }
  }

  /**
   * Memvalidasi berkas bukti (ukuran maksimum 10MB dan tipe MIME yang diizinkan).
   */
  validateEvidenceFile(file: StorageFileValidation): void {
    if (!file) {
      throw new BadRequestException('Berkas lampiran tidak ditemukan.');
    }

    if (file.size > this.maxFileSize) {
      throw new BadRequestException(
        `Ukuran berkas (${(file.size / 1024 / 1024).toFixed(1)} MB) melebihi batas maksimum 10 MB.`,
      );
    }

    if (!this.allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        `Format berkas (${file.mimetype}) tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF.`,
      );
    }
  }

  /**
   * @deprecated Pengunduhan bukti kerja resmi sekarang melewati endpoint backend terotentikasi
   * (`/api/daily/evidences/:id/file`) agar bucket tetap 100% privat dan terlindungi RBAC.
   */
  generateSignedUrlPath(filePath: string, expiresInSeconds = 900): {
    bucket: string;
    path: string;
    expiresIn: number;
    targetUrl: string;
  } {
    const effectiveTtl = Math.min(Math.max(expiresInSeconds, 60), 3600);
    const sanitizedPath = filePath.replace(/^\/+/, '');

    const targetUrl = `https://${this.projectRef}.supabase.co/storage/v1/object/sign/${this.defaultBucket}/${sanitizedPath}?token=signed&expires=${effectiveTtl}`;

    return {
      bucket: this.defaultBucket,
      path: sanitizedPath,
      expiresIn: effectiveTtl,
      targetUrl,
    };
  }

  getDefaultBucket(): string {
    return this.defaultBucket;
  }
}
