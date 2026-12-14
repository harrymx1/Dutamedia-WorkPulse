import { CanonicalFunction, PolicyCategory } from '@prisma/client';

export interface DivisionCommitmentLimit {
  minCommitmentsPerDay: number;
  maxCommitmentsPerDay: number;
}

export const DEFAULT_DIVISION_COMMITMENT_LIMIT: DivisionCommitmentLimit = {
  minCommitmentsPerDay: 1,
  maxCommitmentsPerDay: 3,
};

export const CANONICAL_DIVISION_KEYS: CanonicalFunction[] = [
  CanonicalFunction.Engineering,
  CanonicalFunction.Quality,
  CanonicalFunction.OperationsInfrastructure,
  CanonicalFunction.RnD,
  CanonicalFunction.Delivery,
  CanonicalFunction.BusinessDevelopment,
  CanonicalFunction.SalesEnablementPresales,
  CanonicalFunction.Finance,
  CanonicalFunction.HRGA,
  CanonicalFunction.Management,
];

export function formatCanonicalDivisionLabel(fn?: string | null): string {
  if (!fn) return 'Umum';
  switch (fn) {
    case CanonicalFunction.OperationsInfrastructure:
    case 'Operations & Infrastructure':
      return 'Operations & Infrastructure';
    case CanonicalFunction.RnD:
    case 'R&D':
      return 'R&D';
    case CanonicalFunction.BusinessDevelopment:
    case 'Business Development':
      return 'Business Development';
    case CanonicalFunction.SalesEnablementPresales:
    case 'Sales Enablement & Presales':
      return 'Sales Enablement & Presales';
    default:
      return fn;
  }
}

export function buildDefaultDivisionCommitmentLimits(): Record<string, DivisionCommitmentLimit> {
  const result: Record<string, DivisionCommitmentLimit> = {};
  for (const key of CANONICAL_DIVISION_KEYS) {
    result[key] = { ...DEFAULT_DIVISION_COMMITMENT_LIMIT };
  }
  return result;
}

export function resolveDivisionCommitmentLimit(
  complianceConfig: Record<string, any> | null | undefined,
  divisionKey: string | null | undefined,
): { min: number; max: number; division: string | null; divisionLabel: string } {
  const normalizedInput = typeof divisionKey === 'string' ? divisionKey.trim() : '';
  let matchedDivisionKey: string | null = normalizedInput || null;

  if (normalizedInput) {
    const exactMatch = CANONICAL_DIVISION_KEYS.find(
      (k) => k.toLowerCase() === normalizedInput.toLowerCase(),
    );
    if (exactMatch) {
      matchedDivisionKey = exactMatch;
    }
  }

  const limitsMap =
    complianceConfig?.divisionCommitmentLimits &&
    typeof complianceConfig.divisionCommitmentLimits === 'object' &&
    !Array.isArray(complianceConfig.divisionCommitmentLimits)
      ? complianceConfig.divisionCommitmentLimits
      : null;

  let rawEntry: any = null;
  if (limitsMap && matchedDivisionKey) {
    rawEntry = limitsMap[matchedDivisionKey];
    if (!rawEntry) {
      const foundKey = Object.keys(limitsMap).find(
        (k) => k.toLowerCase() === matchedDivisionKey!.toLowerCase(),
      );
      if (foundKey) rawEntry = limitsMap[foundKey];
    }
  }

  const parseValidInt = (val: unknown, fallback: number): number => {
    const n = Number(val);
    return Number.isInteger(n) && n >= 1 && n <= 10 ? n : fallback;
  };

  const fallbackMax = parseValidInt(
    complianceConfig?.maxCommitmentsPerDay,
    DEFAULT_DIVISION_COMMITMENT_LIMIT.maxCommitmentsPerDay,
  );
  const fallbackMin = Math.min(
    fallbackMax,
    DEFAULT_DIVISION_COMMITMENT_LIMIT.minCommitmentsPerDay,
  );

  let min = fallbackMin;
  let max = fallbackMax;
  if (rawEntry && typeof rawEntry === 'object') {
    const entryMin = parseValidInt(rawEntry.minCommitmentsPerDay, fallbackMin);
    const entryMax = parseValidInt(rawEntry.maxCommitmentsPerDay, fallbackMax);
    if (entryMin <= entryMax) {
      min = entryMin;
      max = entryMax;
    }
  }

  return {
    min,
    max,
    division: matchedDivisionKey,
    divisionLabel: formatCanonicalDivisionLabel(matchedDivisionKey),
  };
}

export interface CheckinTimingConfig {
  morningOnTimeCutoff: string; // e.g. "09:00"
  morningLockCutoff: string;   // e.g. "09:30"
  eodOnTimeCutoff: string;       // e.g. "17:00"
  eodLockCutoff: string;         // e.g. "21:00"
  timezone: string;              // "Asia/Jakarta"
}

export interface BlockerSlaConfig {
  level1Hours: number;           // 4 jam kerja
  level2Hours: number;           // 8 jam kerja
  autoEscalateAfterHours: number;// 4 jam kerja tanpa respon
  operatingHoursStart: string;   // "09:00"
  operatingHoursEnd: string;     // "17:00"
  countWeekends: boolean;        // false
  operatingDays?: number[];      // [1, 2, 3, 4, 5] (Senin-Jumat, 0=Minggu)
  autoEmergencyImpacts?: string[]; // ["PRODUCTION"]
  severityMinutes?: Record<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', number>; // Target respons per severity (menit)
}

export interface ComplianceThresholdConfig {
  carryOverAmberDays: number;            // 3 hari berturut-turut
  allowGreenWithCarryOver: boolean;      // true (DEC-003: Dilarang Lock Green)
  maxConsecutiveNoSubmissions: number;   // 2
  minCommitmentsPerDay: number;          // 0 (DEC-004)
  maxCommitmentsPerDay: number;          // 3 (DEC-004)
  zeroCommitmentRequiresReason: boolean; // true
  divisionCommitmentLimits?: Record<string, DivisionCommitmentLimit>;
}

export interface CorrectionWindowConfig {
  maxCorrectionDays: number;
  requireDirectManagerApproval: boolean;
  requireHrgaApproval: boolean;
}

export interface NotificationReminderConfig {
  morningReminderMinutesBefore: number; // 60 menit
  eodReminderMinutesBefore: number;     // 60 menit
  slaWarningPercent: number;            // 75% durasi target penanganan kendala
}

export const CANONICAL_POLICY_FALLBACKS: Record<PolicyCategory, any> = {
  [PolicyCategory.CHECKIN_TIMING]: {
    morningOnTimeCutoff: '09:00',
    morningLockCutoff: '09:30',
    eodOnTimeCutoff: '17:00',
    eodLockCutoff: '21:00',
    timezone: 'Asia/Jakarta',
  } as CheckinTimingConfig,

  [PolicyCategory.BLOCKER_SLA]: {
    level1Hours: 4,
    level2Hours: 8,
    autoEscalateAfterHours: 4,
    operatingHoursStart: '09:00',
    operatingHoursEnd: '17:00',
    countWeekends: false,
    operatingDays: [1, 2, 3, 4, 5],
    autoEmergencyImpacts: ['PRODUCTION'],
    severityMinutes: { CRITICAL: 120, HIGH: 240, MEDIUM: 480, LOW: 1440 },
  } as BlockerSlaConfig,

  [PolicyCategory.COMPLIANCE_THRESHOLD]: {
    carryOverAmberDays: 3,
    allowGreenWithCarryOver: true,
    maxConsecutiveNoSubmissions: 2,
    minCommitmentsPerDay: 0,
    maxCommitmentsPerDay: 3,
    zeroCommitmentRequiresReason: true,
    divisionCommitmentLimits: buildDefaultDivisionCommitmentLimits(),
  } as ComplianceThresholdConfig,

  [PolicyCategory.CORRECTION_WINDOW]: {
    maxCorrectionDays: 7,
    requireDirectManagerApproval: true,
    requireHrgaApproval: true,
  } as CorrectionWindowConfig,

  [PolicyCategory.NOTIFICATION_REMINDER_THRESHOLD]: {
    morningReminderMinutesBefore: 60,
    eodReminderMinutesBefore: 60,
    slaWarningPercent: 75,
  } as NotificationReminderConfig,
};

