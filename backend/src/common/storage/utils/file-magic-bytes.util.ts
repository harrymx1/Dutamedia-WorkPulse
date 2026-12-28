import { BadRequestException } from '@nestjs/common';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);
const PDF_MAGIC = Buffer.from('%PDF-', 'ascii');
const ZIP_SIGNATURES = [
  Buffer.from([0x50, 0x4b, 0x03, 0x04]),
  Buffer.from([0x50, 0x4b, 0x05, 0x06]),
  Buffer.from([0x50, 0x4b, 0x07, 0x08]),
];

function startsWithBuffer(buf: Buffer, sig: Buffer): boolean {
  if (buf.length < sig.length) return false;
  return buf.subarray(0, sig.length).equals(sig);
}

function isWebpBuffer(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  return (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function isZipBasedOfficeBuffer(buf: Buffer): boolean {
  return ZIP_SIGNATURES.some((sig) => startsWithBuffer(buf, sig));
}

function isLikelyPlainTextBuffer(buf: Buffer): boolean {
  const sampleLen = Math.min(buf.length, 4096);
  for (let i = 0; i < sampleLen; i++) {
    // Byte NUL (0x00) menunjukkan berkas biner / eksekusi yang menyamar sebagai teks
    if (buf[i] === 0x00) {
      return false;
    }
  }
  return true;
}

/**
 * Memverifikasi tanda byte awal (magic bytes) agar isi asli berkas sesuai dengan MIME yang diklaim.
 * Mencegah berkas berbahaya/eksekusi yang hanya diganti ekstensinya menjadi .png atau .pdf.
 */
export function assertValidFileMagicBytes(params: {
  buffer: Buffer;
  mimetype: string;
  originalname?: string;
}): void {
  const { buffer, mimetype, originalname } = params;
  if (!buffer || buffer.length === 0) {
    throw new BadRequestException('Isi berkas bukti pekerjaan kosong dan tidak dapat diunggah.');
  }

  const mime = (mimetype || '').toLowerCase().trim();
  const extIsMarkdown = /\.(md|markdown)$/i.test(originalname || '');

  if (mime === 'image/png') {
    if (!startsWithBuffer(buffer, PNG_MAGIC)) {
      throw new BadRequestException(
        'Isi berkas tidak sesuai dengan format gambar PNG yang sah.',
      );
    }
    return;
  }

  if (mime === 'image/jpeg') {
    if (!startsWithBuffer(buffer, JPEG_MAGIC)) {
      throw new BadRequestException(
        'Isi berkas tidak sesuai dengan format gambar JPG/JPEG yang sah.',
      );
    }
    return;
  }

  if (mime === 'image/webp') {
    if (!isWebpBuffer(buffer)) {
      throw new BadRequestException(
        'Isi berkas tidak sesuai dengan format gambar WEBP yang sah.',
      );
    }
    return;
  }

  if (mime === 'application/pdf') {
    if (!startsWithBuffer(buffer, PDF_MAGIC)) {
      throw new BadRequestException(
        'Isi berkas tidak sesuai dengan format dokumen PDF yang sah.',
      );
    }
    return;
  }

  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    if (!isZipBasedOfficeBuffer(buffer)) {
      throw new BadRequestException(
        'Isi berkas tidak sesuai dengan format dokumen Word/Excel (.docx/.xlsx) yang sah.',
      );
    }
    return;
  }

  if (
    mime === 'text/plain' ||
    mime === 'text/markdown' ||
    mime === 'text/x-markdown' ||
    extIsMarkdown
  ) {
    if (!isLikelyPlainTextBuffer(buffer)) {
      throw new BadRequestException(
        'Isi berkas teks/markdown mengandung data biner tidak sah dan ditolak demi keamanan.',
      );
    }
    return;
  }
}
