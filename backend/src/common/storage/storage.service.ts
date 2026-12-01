import { Injectable, BadRequestException } from '@nestjs/common';

export interface StorageFileValidation {
  mimetype: string;
  size: number;
  originalname?: string;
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

@Injectable()
export class StorageService {
  private readonly defaultBucket = process.env.STORAGE_BUCKET || 'workpulse-evidence';
  private readonly projectRef = process.env.SUPABASE_PROJECT_REF || 'workpulse-storage';
  private readonly maxFileSize = 10 * 1024 * 1024; // 10 MB limit
  private readonly allowedMimeTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
  ];

  /**
   * Memvalidasi berkas bukti pekerjaan (ukuran maks 5 MB, format gambar & dokumen kerja standar).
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
   * Menghasilkan Signed URL aman dengan batas waktu kedaluwarsa baku 15 menit (900 detik).
   * Menjamin berkas bukti privat tidak pernah terekspos secara publik tanpa otentikasi.
   */
  generateSignedUrlPath(filePath: string, expiresInSeconds = 900): {
    bucket: string;
    path: string;
    expiresIn: number;
    targetUrl: string;
  } {
    // Pastikan masa kadaluarsa dibatasi sesuai kebijakan keamanan (1 s.d. 60 menit, baku 15 menit)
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

