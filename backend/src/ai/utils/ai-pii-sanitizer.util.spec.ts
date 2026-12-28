import { describe, expect, it } from 'vitest';
import { sanitizeTaskTextForAi } from './ai-pii-sanitizer.util';

describe('ai-pii-sanitizer.util', () => {
  it('menyaring email, nomor HP/rekening, tautan, dan token rahasia tanpa mengubah arti tugas', () => {
    const raw =
      'Hubungi klien budi.santoso@klien.co.id di +62 812-3456-7890 untuk verifikasi transfer rekening 1234567890123 dan cek dokumen https://drive.internal.co.id/doc/123 memakai Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123def456 serta kunci sk-proj-1234567890abcdef';
    const sanitized = sanitizeTaskTextForAi(raw);

    expect(sanitized).toContain('[EMAIL]');
    expect(sanitized).toContain('[NOMOR]');
    expect(sanitized).toContain('[TAUTAN]');
    expect(sanitized).toContain('[RAHASIA]');
    expect(sanitized).not.toContain('budi.santoso@klien.co.id');
    expect(sanitized).not.toContain('812-3456-7890');
    expect(sanitized).not.toContain('1234567890123');
    expect(sanitized).not.toContain('https://drive.internal.co.id');
    expect(sanitized).not.toContain('sk-proj-1234567890abcdef');
  });

  it('mempertahankan angka singkat non-sensitif seperti kode tiket, jumlah item, atau versi', () => {
    const raw = 'Perbaiki 3 bug pada modul v2.1.4 untuk 5 layar rekap harian tahun 2026';
    const sanitized = sanitizeTaskTextForAi(raw);
    expect(sanitized).toBe(raw);
  });
});
