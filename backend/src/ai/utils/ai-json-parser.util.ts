import { WorkWeight } from '@prisma/client';
import { z } from 'zod';

export interface ParsedAiWeightResponse {
  analysis:
    | string
    | {
        complexity?: string;
        dependencies?: string;
        impact?: string;
      };
  closestExample: string;
  recommendedWeight: WorkWeight;
  confidence: number;
  reason: string;
}

export type ParseAiJsonResult =
  | { ok: true; data: ParsedAiWeightResponse }
  | { ok: false; error: string };

const AnalysisSchema = z.union([
  z.string().trim().min(3).max(600),
  z
    .object({
      complexity: z.string().trim().max(250).optional(),
      dependencies: z.string().trim().max(250).optional(),
      impact: z.string().trim().max(250).optional(),
    })
    .refine(
      (obj) => Boolean(obj.complexity || obj.dependencies || obj.impact),
      'Objek analysis wajib memuat minimal satu aspek penilaian.',
    ),
]);

const AiWeightPayloadSchema = z.object({
  analysis: AnalysisSchema,
  closestExample: z.string().trim().max(400).optional().default('-'),
  recommendedWeight: z.enum(['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH']),
  confidence: z.number().int().min(0).max(100),
  reason: z.string().trim().min(10).max(300),
});

function extractFirstBalancedJsonObject(input: string): string | null {
  const start = input.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < input.length; i++) {
    const ch = input[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return input.slice(start, i + 1);
      }
    }
  }
  return null;
}

/**
 * Membersihkan keluaran mentah model AI (termasuk tag <think>...</think> dan blok markdown)
 * lalu memvalidasi struktur JSON ketat memakai zod.
 */
export function parseAndValidateAiWeightJson(rawContent: string): ParseAiJsonResult {
  if (!rawContent || typeof rawContent !== 'string') {
    return { ok: false, error: 'Jawaban layanan AI kosong.' };
  }

  let cleaned = rawContent.trim();
  // Hapus blok <think>...</think> yang kadang dikeluarkan model reasoning
  cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  // Hapus pembungkus markdown ```json ... ```
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  const jsonSnippet = extractFirstBalancedJsonObject(cleaned);
  if (!jsonSnippet) {
    return { ok: false, error: 'Tidak ditemukan objek JSON yang sah pada jawaban layanan AI.' };
  }

  let parsedRaw: any;
  try {
    parsedRaw = JSON.parse(jsonSnippet);
  } catch {
    return { ok: false, error: 'Objek JSON dari layanan AI tidak dapat diuraikan.' };
  }

  if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
    return { ok: false, error: 'Format jawaban layanan AI bukan objek JSON.' };
  }

  const normalizedWeight =
    typeof parsedRaw.recommendedWeight === 'string'
      ? parsedRaw.recommendedWeight.trim().toUpperCase().replace(/\s+/g, '_')
      : parsedRaw.recommendedWeight;

  const rawConfidence = Number(parsedRaw.confidence);
  const normalizedConfidence = Number.isFinite(rawConfidence)
    ? Math.max(0, Math.min(100, Math.round(rawConfidence)))
    : parsedRaw.confidence;

  const rawReason =
    typeof parsedRaw.reason === 'string'
      ? parsedRaw.reason.trim().replace(/\s+/g, ' ').slice(0, 300)
      : parsedRaw.reason;

  const rawClosest =
    typeof parsedRaw.closestExample === 'string'
      ? parsedRaw.closestExample.trim().slice(0, 400) || '-'
      : '-';

  const validated = AiWeightPayloadSchema.safeParse({
    analysis: parsedRaw.analysis,
    closestExample: rawClosest,
    recommendedWeight: normalizedWeight,
    confidence: normalizedConfidence,
    reason: rawReason,
  });

  if (!validated.success) {
    return {
      ok: false,
      error: 'Struktur bidang JSON layanan AI tidak sesuai format wajib.',
    };
  }

  return {
    ok: true,
    data: {
      analysis: validated.data.analysis,
      closestExample: validated.data.closestExample || '-',
      recommendedWeight: validated.data.recommendedWeight as WorkWeight,
      confidence: validated.data.confidence,
      reason: validated.data.reason,
    },
  };
}
