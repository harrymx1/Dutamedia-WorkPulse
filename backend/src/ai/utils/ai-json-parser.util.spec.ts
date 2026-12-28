import { WorkWeight } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { parseAndValidateAiWeightJson } from './ai-json-parser.util';

describe('ai-json-parser.util', () => {
  it('mengurai JSON murni yang valid dengan ketat', () => {
    const raw = JSON.stringify({
      analysis: {
        complexity: 'Butuh analisis query multi-tabel',
        dependencies: 'Berkoordinasi dengan tim backend',
        impact: 'Mempercepat halaman utama proyek klien',
      },
      closestExample: 'Optimasi query laporan bulanan',
      recommendedWeight: 'HIGH',
      confidence: 88,
      reason: 'Tugas mencakup optimasi query lintas tabel yang berdampak langsung pada performa proyek.',
    });

    const res = parseAndValidateAiWeightJson(raw);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.recommendedWeight).toBe(WorkWeight.HIGH);
    expect(res.data.confidence).toBe(88);
  });

  it('membersihkan tag <think>...</think> dan blok markdown ```json sebelum validasi zod', () => {
    const raw = `<think>Mari kita analisis dulu contoh divisi...</think>
\`\`\`json
{
  "analysis": "Perbaikan salah ketik label tombol bersifat rutin dan risiko rendah.",
  "closestExample": "Perbaikan typo teks UI",
  "recommendedWeight": "low",
  "confidence": 91.4,
  "reason": "Perubahan terbatas pada perbaikan teks label tanpa mengubah logika bisnis."
}
\`\`\``;

    const res = parseAndValidateAiWeightJson(raw);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.recommendedWeight).toBe(WorkWeight.LOW);
    expect(res.data.confidence).toBe(91);
  });

  it('menolak jawaban non-JSON, bobot tidak dikenal, atau alasan terlalu pendek', () => {
    expect(parseAndValidateAiWeightJson('Menurut saya ini bobot High').ok).toBe(false);
    expect(
      parseAndValidateAiWeightJson(
        JSON.stringify({
          analysis: 'Cukup rumit',
          recommendedWeight: 'SUPER_HEAVY',
          confidence: 80,
          reason: 'Alasan cukup panjang tetapi bobot salah.',
        }),
      ).ok,
    ).toBe(false);
    expect(
      parseAndValidateAiWeightJson(
        JSON.stringify({
          analysis: 'Singkat',
          recommendedWeight: 'LOW',
          confidence: 80,
          reason: 'Pendek',
        }),
      ).ok,
    ).toBe(false);
  });
});
