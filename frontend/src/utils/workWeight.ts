export type WorkWeightKey = 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';
export type TaskPriorityKey = 'NORMAL' | 'HIGH';

export interface PointSystemSummary {
  validationMode?: string;
  isTrialPeriod?: boolean;
  aiSuggestEnabled?: boolean;
  aiConfidenceThreshold?: number;
  basePoints: Record<WorkWeightKey, number>;
  priorityBonusLowMedium: number;
  priorityBonusHighVeryHigh: number;
  maxSelfHighPriorityPerDay: number;
  overtimeBonusPoints: number;
  holidayWorkBonusPoints: number;
}

export interface DivisionWeightExampleItem {
  id: string;
  function: string;
  roleTitleScope?: string | null;
  weight: WorkWeightKey;
  exampleText: string;
  hintNote?: string | null;
  sortOrder?: number;
}

export interface DivisionExamplesSummary {
  function: string;
  divisionLabel: string;
  totalCount: number;
  grouped: Record<WorkWeightKey, DivisionWeightExampleItem[]>;
}

export const WORK_WEIGHT_OPTIONS: Array<{
  value: WorkWeightKey;
  label: string;
  defaultPoints: number;
  shortDesc: string;
}> = [
  {
    value: 'LOW',
    label: 'Low',
    defaultPoints: 5,
    shortDesc: 'Rutin, langkah jelas, langsung dikerjakan sendiri tanpa koordinasi rumit.',
  },
  {
    value: 'MEDIUM',
    label: 'Medium',
    defaultPoints: 10,
    shortDesc: 'Butuh analisis atau pengerjaan bertahap, menghasilkan 1 hasil kerja utuh.',
  },
  {
    value: 'HIGH',
    label: 'High',
    defaultPoints: 20,
    shortDesc: 'Rumit, menyentuh beberapa bagian atau data, berdampak besar pada target proyek atau divisi.',
  },
  {
    value: 'VERY_HIGH',
    label: 'Very High',
    defaultPoints: 30,
    shortDesc: 'Risiko tinggi, lintas divisi, atau hasil kerja penting bagi perusahaan maupun klien.',
  },
];

export const DEFAULT_POINT_SYSTEM_SUMMARY: PointSystemSummary = {
  validationMode: 'MODE_1_MANUAL',
  isTrialPeriod: true,
  basePoints: {
    LOW: 5,
    MEDIUM: 10,
    HIGH: 20,
    VERY_HIGH: 30,
  },
  priorityBonusLowMedium: 5,
  priorityBonusHighVeryHigh: 10,
  maxSelfHighPriorityPerDay: 2,
  overtimeBonusPoints: 5,
  holidayWorkBonusPoints: 5,
};

export function normalizeWorkWeight(val: unknown): WorkWeightKey {
  if (val === 'LOW' || val === 'MEDIUM' || val === 'HIGH' || val === 'VERY_HIGH') {
    return val;
  }
  return 'MEDIUM';
}

export function normalizePriorityLevel(val: unknown): TaskPriorityKey {
  return val === 'HIGH' ? 'HIGH' : 'NORMAL';
}

export function getWorkWeightLabel(weight: unknown): string {
  switch (weight) {
    case 'LOW':
      return 'Low';
    case 'MEDIUM':
      return 'Medium';
    case 'HIGH':
      return 'High';
    case 'VERY_HIGH':
      return 'Very High';
    default:
      return 'Medium';
  }
}

export function getWorkWeightBasePoints(
  weight: unknown,
  basePoints?: Partial<Record<WorkWeightKey, number>> | null,
): number {
  const w = normalizeWorkWeight(weight);
  const custom = basePoints?.[w];
  if (typeof custom === 'number' && Number.isFinite(custom)) {
    return custom;
  }
  return DEFAULT_POINT_SYSTEM_SUMMARY.basePoints[w];
}

export function getPriorityBonusPoints(
  weight: unknown,
  priority: unknown,
  pointSystem?: Partial<PointSystemSummary> | null,
): number {
  if (normalizePriorityLevel(priority) !== 'HIGH') return 0;
  const w = normalizeWorkWeight(weight);
  if (w === 'HIGH' || w === 'VERY_HIGH') {
    return typeof pointSystem?.priorityBonusHighVeryHigh === 'number'
      ? pointSystem.priorityBonusHighVeryHigh
      : DEFAULT_POINT_SYSTEM_SUMMARY.priorityBonusHighVeryHigh;
  }
  return typeof pointSystem?.priorityBonusLowMedium === 'number'
    ? pointSystem.priorityBonusLowMedium
    : DEFAULT_POINT_SYSTEM_SUMMARY.priorityBonusLowMedium;
}

export function getWorkWeightBadgeClass(weight: unknown): string {
  switch (normalizeWorkWeight(weight)) {
    case 'LOW':
      return 'badge-weight-low';
    case 'MEDIUM':
      return 'badge-weight-medium';
    case 'HIGH':
      return 'badge-weight-high';
    case 'VERY_HIGH':
      return 'badge-weight-very-high';
  }
}
