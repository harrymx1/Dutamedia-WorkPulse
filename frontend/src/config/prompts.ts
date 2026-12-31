/**
 * Kamus Resmi 8 Fungsi Kanonikal CV CIPTA DUTA TEKNOLOGI (DUTAMEDIA) untuk Role-Based Output Prompt.
 *
 * Panduan kontekstual sesuai fungsi organisasi pengguna saat pengisian Morning Check-in.
 * Murni inline hint non-binding berorientasi aksi (action-oriented) dalam Bahasa Indonesia.
 */

export const CANONICAL_PROMPT_HINTS: Record<string, string> = {
  Engineering:
    'Menyelesaikan implementasi fitur dan memastikan perubahan siap diuji',
  'Operations & Infrastructure':
    'Menyelesaikan konfigurasi atau pekerjaan infrastruktur yang direncanakan hari ini',
  'R&D':
    'Menyelesaikan eksplorasi teknis, evaluasi arsitektur, atau penyusunan rekomendasi riset hari ini',
  Delivery:
    'Menyelesaikan koordinasi atau pekerjaan yang mendukung delivery proyek hari ini',
  Sales:
    'Menyelesaikan tindak lanjut prospek, penawaran, atau materi pendukung penjualan hari ini',
  Finance:
    'Menyelesaikan rekonsiliasi atau proses administrasi keuangan yang menjadi prioritas hari ini',
  HRGA:
    'Menyelesaikan proses administrasi atau kebutuhan operasional karyawan hari ini',
  Management:
    'Menyelesaikan prioritas koordinasi atau keputusan yang perlu ditindaklanjuti hari ini',
};

/**
 * Fallback netral resmi PRD v1.6 FR-12 jika fungsi kosong, null, atau belum terpetakan.
 */
export const DEFAULT_FALLBACK_PROMPT =
  'Tuliskan rencana pekerjaan yang ingin Anda selesaikan hari ini';

const FUNCTION_ALIAS_MAP: Record<string, string> = {
  engineering: 'Engineering',
  operationsinfrastructure: 'Operations & Infrastructure',
  'operations&infrastructure': 'Operations & Infrastructure',
  operations_infrastructure: 'Operations & Infrastructure',
  ops: 'Operations & Infrastructure',
  rnd: 'R&D',
  'r&d': 'R&D',
  'r&d&technicaladvisory': 'R&D',
  delivery: 'Delivery',
  sales: 'Sales',
  commercial: 'Sales',
  finance: 'Finance',
  hrga: 'HRGA',
  'hr&ga': 'HRGA',
  management: 'Management',
  ceo: 'Management',
};

export function normalizeCanonicalFunction(func: string | undefined | null): string | null {
  if (!func) return null;
  const trimmed = func.trim();
  if (!trimmed) return null;
  if (CANONICAL_PROMPT_HINTS[trimmed]) return trimmed;
  const compactKey = trimmed.toLowerCase().replace(/\s+/g, '');
  if (FUNCTION_ALIAS_MAP[compactKey]) return FUNCTION_ALIAS_MAP[compactKey];
  const lowerKey = trimmed.toLowerCase();
  return FUNCTION_ALIAS_MAP[lowerKey] || null;
}

export function getPromptHintForFunction(func: string | undefined | null): string {
  const normalized = normalizeCanonicalFunction(func);
  if (!normalized) return DEFAULT_FALLBACK_PROMPT;
  return CANONICAL_PROMPT_HINTS[normalized] || DEFAULT_FALLBACK_PROMPT;
}

import { formatDynamicDivisionLabel } from '../stores/divisions';

export function resolveUserFunction(
  user: { function?: string | null; role?: string; email?: string } | null | undefined,
): string {
  if (!user) return 'Engineering';
  const normalizedFn = normalizeCanonicalFunction(user.function);
  if (normalizedFn) return normalizedFn;
  if (user.function && String(user.function).trim()) {
    return formatDynamicDivisionLabel(user.function);
  }

  switch (user.role) {
    case 'HRGA':
      return 'HRGA';
    case 'CEO_MANAGEMENT':
    case 'CEO':
      return 'Management';
    case 'SYSTEM_ADMIN':
      return 'Operations & Infrastructure';
    default:
      return 'Engineering';
  }
}

