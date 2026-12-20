import { CanonicalRole, EmploymentStatus, PointTargetTier } from '@prisma/client';

/**
 * Menentukan kelompok target poin otomatis berdasarkan peran jabatan, status karyawan, dan nama jabatan.
 * Urutan prioritas:
 * 1. Direktur / CEO & Admin Sistem -> EXEMPT (Dikecualikan)
 * 2. Karyawan Magang (INTERN) -> JUNIOR_INTERN
 * 3. Supervisor / Manajer Proyek / Kepala Divisi -> LEAD_MANAGEMENT
 * 4. Nama jabatan mengandung kata Junior, Jr, Trainee, Magang, atau Intern -> JUNIOR_INTERN
 * 5. Lainnya -> STAFF_SENIOR
 */
export function resolveDefaultPointTargetTier(
  role?: CanonicalRole | string | null,
  employmentStatus?: EmploymentStatus | string | null,
  jobTitle?: string | null,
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

  if (
    typeof jobTitle === 'string' &&
    /\b(junior|jr\.?|trainee|magang|intern)\b/i.test(jobTitle)
  ) {
    return PointTargetTier.JUNIOR_INTERN;
  }

  return PointTargetTier.STAFF_SENIOR;
}

export function formatPointTargetTierLabel(
  tier?: PointTargetTier | string | null,
): string {
  switch (tier) {
    case PointTargetTier.JUNIOR_INTERN:
      return 'Magang / Junior';
    case PointTargetTier.STAFF_SENIOR:
      return 'Staf / Senior / Spesialis';
    case PointTargetTier.LEAD_MANAGEMENT:
      return 'Lead / Manager / Head / PM';
    case PointTargetTier.EXEMPT:
      return 'Dikecualikan Target Poin';
    default:
      return 'Staf / Senior / Spesialis';
  }
}
