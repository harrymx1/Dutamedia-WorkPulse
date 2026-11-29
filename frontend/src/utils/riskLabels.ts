/**
 * Pemetaan tunggal label tampilan tingkat risiko dan status harian WorkPulse.
 * Kode internal database/API tetap 'GREEN' | 'AMBER' | 'RED' demi kompatibilitas historis,
 * sementara seluruh tampilan pengguna menggunakan 'YELLOW' / 'Kuning (Waspada)'.
 */
export function formatRiskCode(risk?: string | null): string {
  if (!risk) return '-';
  const normalized = String(risk).trim().toUpperCase();
  if (normalized === 'AMBER') return 'YELLOW';
  return normalized;
}

export function formatRiskShortLabel(risk?: string | null): string {
  if (!risk) return '-';
  switch (String(risk).trim().toUpperCase()) {
    case 'GREEN':
      return 'GREEN (Lancar)';
    case 'AMBER':
    case 'YELLOW':
      return 'YELLOW (Waspada)';
    case 'RED':
      return 'RED (Kritis)';
    default:
      return String(risk);
  }
}

export function formatRiskFriendlyLabel(risk?: string | null): string {
  if (!risk) return '-';
  switch (String(risk).trim().toUpperCase()) {
    case 'GREEN':
      return 'Lancar (GREEN)';
    case 'AMBER':
    case 'YELLOW':
      return 'Waspada (YELLOW)';
    case 'RED':
      return 'Kritis (RED)';
    default:
      return String(risk);
  }
}
