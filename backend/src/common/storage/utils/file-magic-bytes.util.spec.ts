import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { assertValidFileMagicBytes } from './file-magic-bytes.util';

describe('file-magic-bytes.util (Fase 5 — Validasi Isi Asli Berkas)', () => {
  it('menerima berkas PNG, JPEG, WEBP, PDF, DOCX/XLSX (ZIP), dan TXT/MD yang sah', () => {
    const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const jpgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const webpBuf = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]);
    const pdfBuf = Buffer.from('%PDF-1.7\n1 0 obj', 'ascii');
    const docxBuf = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    const txtBuf = Buffer.from('# Laporan Hasil Kerja\nSelesai diuji.', 'utf8');

    expect(() =>
      assertValidFileMagicBytes({ buffer: pngBuf, mimetype: 'image/png', originalname: 'a.png' }),
    ).not.toThrow();
    expect(() =>
      assertValidFileMagicBytes({ buffer: jpgBuf, mimetype: 'image/jpeg', originalname: 'a.jpg' }),
    ).not.toThrow();
    expect(() =>
      assertValidFileMagicBytes({ buffer: webpBuf, mimetype: 'image/webp', originalname: 'a.webp' }),
    ).not.toThrow();
    expect(() =>
      assertValidFileMagicBytes({
        buffer: pdfBuf,
        mimetype: 'application/pdf',
        originalname: 'a.pdf',
      }),
    ).not.toThrow();
    expect(() =>
      assertValidFileMagicBytes({
        buffer: docxBuf,
        mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        originalname: 'laporan.docx',
      }),
    ).not.toThrow();
    expect(() =>
      assertValidFileMagicBytes({
        buffer: txtBuf,
        mimetype: 'text/markdown',
        originalname: 'catatan.md',
      }),
    ).not.toThrow();
  });

  it('menolak file teks/eksekusi yang disamarkan menjadi PNG, PDF, atau DOCX', () => {
    const fakePng = Buffer.from('console.log("bukan png");', 'utf8');
    const fakePdf = Buffer.from('MZ\x90\x00exe-payload', 'binary');
    const fakeDocx = Buffer.from('<html>bukan docx</html>', 'utf8');
    const fakeTxtWithNul = Buffer.from([0x4d, 0x5a, 0x00, 0x03]);

    expect(() =>
      assertValidFileMagicBytes({ buffer: fakePng, mimetype: 'image/png', originalname: 'palsu.png' }),
    ).toThrow(BadRequestException);
    expect(() =>
      assertValidFileMagicBytes({
        buffer: fakePdf,
        mimetype: 'application/pdf',
        originalname: 'palsu.pdf',
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      assertValidFileMagicBytes({
        buffer: fakeDocx,
        mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        originalname: 'palsu.docx',
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      assertValidFileMagicBytes({
        buffer: fakeTxtWithNul,
        mimetype: 'text/plain',
        originalname: 'palsu.txt',
      }),
    ).toThrow(BadRequestException);
  });
});
