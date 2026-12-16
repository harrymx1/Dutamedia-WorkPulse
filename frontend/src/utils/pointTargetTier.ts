export type PointTargetTierCode =
  | 'JUNIOR_INTERN'
  | 'STAFF_SENIOR'
  | 'LEAD_MANAGEMENT'
  | 'EXEMPT';

export interface PointTargetTierOption {
  value: PointTargetTierCode;
  label: string;
}

export const POINT_TARGET_TIER_OPTIONS: PointTargetTierOption[] = [
  { value: 'JUNIOR_INTERN', label: 'Magang / Junior (350 poin)' },
  { value: 'STAFF_SENIOR', label: 'Staf / Senior / Spesialis (500 poin)' },
  { value: 'LEAD_MANAGEMENT', label: 'Lead / Manager / Head / PM (500 poin)' },
  { value: 'EXEMPT', label: 'Dikecualikan Target Poin' },
];

export const OPERATIONAL_POINT_TARGET_TIER_OPTIONS: PointTargetTierOption[] = [
  { value: 'JUNIOR_INTERN', label: 'Magang / Junior (350 poin)' },
  { value: 'STAFF_SENIOR', label: 'Staf / Senior / Spesialis (500 poin)' },
  { value: 'LEAD_MANAGEMENT', label: 'Lead / Manager / Head / PM (500 poin)' },
];

export function resolveDefaultPointTargetTier(
  role?: string | null,
  employmentStatus?: string | null,
): PointTargetTierCode {
  if (role === 'CEO_MANAGEMENT' || role === 'SYSTEM_ADMIN') {
    return 'EXEMPT';
  }
  if (employmentStatus === 'INTERN') {
    return 'JUNIOR_INTERN';
  }
  if (role === 'SUPERVISOR' || role === 'PROJECT_MANAGER' || role === 'HEAD') {
    return 'LEAD_MANAGEMENT';
  }
  return 'STAFF_SENIOR';
}

export function formatPointTargetTierLabel(tier?: string | null): string {
  switch (tier) {
    case 'JUNIOR_INTERN':
      return 'Magang / Junior (350 poin)';
    case 'STAFF_SENIOR':
      return 'Staf / Senior / Spesialis (500 poin)';
    case 'LEAD_MANAGEMENT':
      return 'Lead / Manager / Head / PM (500 poin)';
    case 'EXEMPT':
      return 'Dikecualikan Target Poin';
    default:
      return 'Staf / Senior / Spesialis (500 poin)';
  }
}
