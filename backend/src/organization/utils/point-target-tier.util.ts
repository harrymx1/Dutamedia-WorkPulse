import { CanonicalRole, EmploymentStatus, PointTargetTier } from '@prisma/client';

/**
 * Menentukan kelompok target poin bawaan berdasarkan peran jabatan & status karyawan.
 * - Karyawan Magang (INTERN) -> JUNIOR_INTERN (350 poin / bulan)
 * - Direktur / CEO & Admin Sistem -> EXEMPT (Dikecualikan)
 * - Supervisor / Manajer Proyek / Kepala Divisi -> LEAD_MANAGEMENT (500 poin / bulan)
 * - Lainnya -> STAFF_SENIOR (500 poin / bulan)
 */
export function resolveDefaultPointTargetTier(
  role?: CanonicalRole | string | null,
  employmentStatus?: EmploymentStatus | string | null,
): PointTargetTier {
  if (
    role === CanonicalRole.CEO_MANAGEMENT ||
    role === CanonicalRole.SYSTEM_ADMIN
  ) {
    return PointTargetTier.EXEMPT;
  }

  if (employmentStatus === EmploymentStatus.INTERN) {
    return PointTargetTier.JUNIOR_INTERN;
  }

  if (
    role === CanonicalRole.SUPERVISOR ||
    role === CanonicalRole.PROJECT_MANAGER ||
    role === CanonicalRole.HEAD
  ) {
    return PointTargetTier.LEAD_MANAGEMENT;
  }

  return PointTargetTier.STAFF_SENIOR;
}

export function formatPointTargetTierLabel(
  tier?: PointTargetTier | string | null,
): string {
  switch (tier) {
    case PointTargetTier.JUNIOR_INTERN:
      return 'Magang / Junior (350 poin)';
    case PointTargetTier.STAFF_SENIOR:
      return 'Staf / Senior / Spesialis (500 poin)';
    case PointTargetTier.LEAD_MANAGEMENT:
      return 'Lead / Manager / Head / PM (500 poin)';
    case PointTargetTier.EXEMPT:
      return 'Dikecualikan Target Poin';
    default:
      return 'Staf / Senior / Spesialis (500 poin)';
  }
}
