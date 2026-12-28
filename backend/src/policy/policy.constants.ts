import { CanonicalFunction, CanonicalRole, PolicyCategory } from '@prisma/client';

export type CalendarDayCategory =
  | 'REGULAR_WORKDAY'
  | 'WEEKEND'
  | 'HOLIDAY_EXPECTED_WORK'
  | 'HOLIDAY_OPTIONAL_WORK';

export interface HolidayWorkExpectationsConfig {
  divisions: string[];
  roles: string[];
  userIds: string[];
}

export interface CalendarDayContext {
  dayCategory: CalendarDayCategory;
  holidayName: string | null;
  isOptionalWorkday: boolean;
  effectiveMorningOnTimeCutoff: string;
  effectiveMorningLockCutoff: string;
  effectiveEodOnTimeCutoff: string;
  effectiveEodLockCutoff: string;
}

export const DEFAULT_HOLIDAY_WORK_EXPECTATIONS: HolidayWorkExpectationsConfig = {
  divisions: [],
  roles: [],
  userIds: [],
};

export const CANONICAL_ROLE_KEYS: CanonicalRole[] = [
  CanonicalRole.EMPLOYEE,
  CanonicalRole.SUPERVISOR,
  CanonicalRole.HEAD,
  CanonicalRole.PROJECT_MANAGER,
  CanonicalRole.HRGA,
  CanonicalRole.CEO_MANAGEMENT,
  CanonicalRole.SYSTEM_ADMIN,
];

export function normalizeHolidayWorkExpectations(
  raw: any,
): HolidayWorkExpectationsConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { divisions: [], roles: [], userIds: [] };
  }
  const toUniqueStrings = (arr: any): string[] =>
    Array.isArray(arr)
      ? Array.from(
          new Set(
            arr
              .map((v) => (typeof v === 'string' ? v.trim() : ''))
              .filter(Boolean),
          ),
        )
      : [];
  return {
    divisions: toUniqueStrings(raw.divisions),
    roles: toUniqueStrings(raw.roles),
    userIds: toUniqueStrings(raw.userIds),
  };
}

/**
 * Resolusi kategori hari kalender & batas jam pagi yang berlaku untuk seorang pengguna (Fase 1.5 / R-04):
 * - Sabtu/Minggu selalu berstatus WEEKEND (bukan Tanggal Merah), batas pagi longgar s.d. optionalWorkdayMorningLockCutoff.
 * - Tanggal Merah (CompanyHoliday): cek kecocokan dengan kelompok diwajarkan masuk (override tanggal libur -> global).
 *   - Bila cocok: HOLIDAY_EXPECTED_WORK (batas pagi 12:00 / 12:30 WIB, configurable).
 *   - Bila tidak cocok: HOLIDAY_OPTIONAL_WORK (batas pagi longgar s.d. optionalWorkdayMorningLockCutoff).
 * - Senin-Jumat non-libur: REGULAR_WORKDAY (batas pagi normal 09:00 / 09:30 WIB).
 */
export function resolveCalendarDayContext(params: {
  dateStr: string;
  holiday?: { holidayName?: string | null; expectedWorkOverride?: any } | null;
  timingConfig?: Record<string, any> | null;
  holidayConfig?: Record<string, any> | null;
  user?: { id?: string | null; role?: string | null; function?: string | null } | null;
}): CalendarDayContext {
  const cfg = params.timingConfig || {};
  const hCfg = params.holidayConfig || {};
  const normalOnTime = cfg.morningOnTimeCutoff || '09:00';
  const normalLock = cfg.morningLockCutoff || '09:30';
  const normalEodOnTime = cfg.eodOnTimeCutoff || '17:00';
  const eodLock = cfg.eodLockCutoff || '21:00';
  const holidayExpectedOnTime =
    hCfg.holidayExpectedMorningOnTimeCutoff || cfg.holidayExpectedMorningOnTimeCutoff || '12:00';
  const holidayExpectedLock =
    hCfg.holidayExpectedMorningLockCutoff || cfg.holidayExpectedMorningLockCutoff || '12:30';
  const optionalLock =
    hCfg.optionalWorkdayMorningLockCutoff || cfg.optionalWorkdayMorningLockCutoff || eodLock;

  const wibMidday = new Date(`${params.dateStr}T12:00:00+07:00`);
  const dayOfWeek = Number.isNaN(wibMidday.getTime())
    ? new Date(params.dateStr).getUTCDay()
    : wibMidday.getUTCDay();

  // 1. Sabtu (6) & Minggu (0): selalu WEEKEND (bukan Tanggal Merah)
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return {
      dayCategory: 'WEEKEND',
      holidayName: params.holiday?.holidayName || null,
      isOptionalWorkday: true,
      effectiveMorningOnTimeCutoff: optionalLock,
      effectiveMorningLockCutoff: optionalLock,
      effectiveEodOnTimeCutoff: eodLock,
      effectiveEodLockCutoff: eodLock,
    };
  }

  // 2. Hari Libur Nasional / Tanggal Merah Resmi (Senin-Jumat)
  if (params.holiday) {
    const activeExpectation = normalizeHolidayWorkExpectations(
      params.holiday.expectedWorkOverride ??
        hCfg.holidayWorkExpectations ??
        cfg.holidayWorkExpectations,
    );
    const uid = params.user?.id ? String(params.user.id).trim() : '';
    const uRole = params.user?.role ? String(params.user.role).trim() : '';
    const uFnNorm = normalizeCanonicalDivisionKey(params.user?.function).toLowerCase();

    const matchedByUser = Boolean(uid && activeExpectation.userIds.includes(uid));
    const matchedByRole = Boolean(uRole && activeExpectation.roles.includes(uRole));
    const matchedByDivision = Boolean(
      uFnNorm &&
        activeExpectation.divisions.some(
          (d) => normalizeCanonicalDivisionKey(d).toLowerCase() === uFnNorm,
        ),
    );

    if (matchedByUser || matchedByRole || matchedByDivision) {
      return {
        dayCategory: 'HOLIDAY_EXPECTED_WORK',
        holidayName: params.holiday.holidayName || 'Hari Libur Resmi',
        isOptionalWorkday: true,
        effectiveMorningOnTimeCutoff: holidayExpectedOnTime,
        effectiveMorningLockCutoff: holidayExpectedLock,
        effectiveEodOnTimeCutoff: holidayExpectedLock >= normalEodOnTime ? eodLock : normalEodOnTime,
        effectiveEodLockCutoff: eodLock,
      };
    }

    return {
      dayCategory: 'HOLIDAY_OPTIONAL_WORK',
      holidayName: params.holiday.holidayName || 'Hari Libur Resmi',
      isOptionalWorkday: true,
      effectiveMorningOnTimeCutoff: optionalLock,
      effectiveMorningLockCutoff: optionalLock,
      effectiveEodOnTimeCutoff: eodLock,
      effectiveEodLockCutoff: eodLock,
    };
  }

  // 3. Hari Kerja Normal (Senin-Jumat non-libur)
  return {
    dayCategory: 'REGULAR_WORKDAY',
    holidayName: null,
    isOptionalWorkday: false,
    effectiveMorningOnTimeCutoff: normalOnTime,
    effectiveMorningLockCutoff: normalLock,
    effectiveEodOnTimeCutoff: normalEodOnTime,
    effectiveEodLockCutoff: eodLock,
  };
}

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

export function normalizeCanonicalDivisionKey(fn?: string | null): string {
  const raw = typeof fn === 'string' ? fn.trim() : '';
  if (!raw) return '';
  const lower = raw.toLowerCase();
  if (lower === 'operationsinfrastructure' || lower === 'operations & infrastructure') {
    return CanonicalFunction.OperationsInfrastructure;
  }
  if (lower === 'rnd' || lower === 'r&d') {
    return CanonicalFunction.RnD;
  }
  if (lower === 'businessdevelopment' || lower === 'business development') {
    return CanonicalFunction.BusinessDevelopment;
  }
  if (lower === 'salesenablementpresales' || lower === 'sales enablement & presales') {
    return CanonicalFunction.SalesEnablementPresales;
  }
  const exact = CANONICAL_DIVISION_KEYS.find((k) => k.toLowerCase() === lower);
  return exact || raw;
}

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
  const normalizedInput = normalizeCanonicalDivisionKey(divisionKey);
  const matchedDivisionKey: string | null = normalizedInput || null;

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

export interface HolidayWorkPolicyConfig {
  holidayExpectedMorningOnTimeCutoff: string; // e.g. "12:00"
  holidayExpectedMorningLockCutoff: string;   // e.g. "12:30"
  optionalWorkdayMorningLockCutoff: string;   // e.g. "21:00"
  holidayWorkExpectations: HolidayWorkExpectationsConfig;
}

export interface CommitmentQuotaConfig {
  minCommitmentsPerDay: number;          // 0 (DEC-004)
  maxCommitmentsPerDay: number;          // 3 (DEC-004)
  zeroCommitmentRequiresReason: boolean; // true
  divisionCommitmentLimits: Record<string, DivisionCommitmentLimit>;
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

export type PointValidationMode = 'MODE_1_MANUAL' | 'MODE_1_SHADOW_AI' | 'MODE_2_AI';

export interface PointSystemPolicyConfig {
  validationMode: PointValidationMode;
  aiConfidenceThreshold: number;
  aiDailyUserLimit?: number;
  aiCacheTtlHours?: number;
  aiRequireReviewOnVeryHigh?: boolean;
  pointsEffectiveStartDate: string;
  isTrialPeriod: boolean;
  monthlyClosingWorkday: number;
  targetPointsJuniorIntern: number;
  targetPointsStaffSenior: number;
  targetPointsLeadManagement: number;
  basePoints: {
    LOW: number;
    MEDIUM: number;
    HIGH: number;
    VERY_HIGH: number;
  };
  partialInstallments: {
    LOW: [number, number];
    MEDIUM: [number, number];
    HIGH: [number, number];
    VERY_HIGH: [number, number];
  };
  priorityBonusLowMedium: number;
  priorityBonusHighVeryHigh: number;
  maxSelfHighPriorityPerDay: number;
  disciplineOnTimePoints: number;
  overtimeBonusPoints: number;
  holidayWorkBonusPoints: number;
  blockerBasePoints: {
    LOW: number;
    MEDIUM: number;
    HIGH: number;
    CRITICAL: number;
  };
  blockerFastBonusLowMedium: number;
  blockerFastBonusHighCritical: number;
  blockerCrossDivisionBonus: number;
  blockerPartialSupportPoints: number;
  blockerAutoApproveWorkdays: number;
  penaltyNoSubmissionOneSession: number;
  penaltyNoSubmissionFullDay: number;
  penaltyCarryOverPerDay: number;
  penaltyBlockerSlaBreach: {
    LOW: number;
    MEDIUM: number;
    HIGH: number;
    CRITICAL: number;
  };
  penaltyBlockerInternalPauseOverdue: number;
  penaltyHiddenRiskTeam: number;
  penaltyHiddenRiskCritical: number;
  penaltyFakeOrSplitManipulation: number;
  maxSelfLowTasksBeforeReview: number;
  sameTopicLowTasksThreshold: number;
  abnormalNewHighPerDayThreshold: number;
  abnormalWeeklyHeavyRatioPercent: number;
  minWeeklyTasksForHeavyRatio: number;
  managerManualAdjustmentLimit: number;
  pmProjectAdjustmentLimit: number;
  monthlySupervisorBonusCap?: number;
  monthlyHeadBonusCap?: number;
  monthlyPmBonusCap?: number;
  disputeWindowWorkdays: number;
  overtimeReportWindowWorkdays: number;
}

export const CANONICAL_POLICY_FALLBACKS: Record<PolicyCategory, any> = {
  [PolicyCategory.CHECKIN_TIMING]: {
    morningOnTimeCutoff: '09:00',
    morningLockCutoff: '09:30',
    eodOnTimeCutoff: '17:00',
    eodLockCutoff: '21:00',
    timezone: 'Asia/Jakarta',
  } as CheckinTimingConfig,

  [PolicyCategory.HOLIDAY_WORK_POLICY]: {
    holidayExpectedMorningOnTimeCutoff: '12:00',
    holidayExpectedMorningLockCutoff: '12:30',
    optionalWorkdayMorningLockCutoff: '21:00',
    holidayWorkExpectations: { divisions: [], roles: [], userIds: [] },
  } as HolidayWorkPolicyConfig,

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
  } as ComplianceThresholdConfig,

  [PolicyCategory.COMMITMENT_QUOTA]: {
    minCommitmentsPerDay: 0,
    maxCommitmentsPerDay: 3,
    zeroCommitmentRequiresReason: true,
    divisionCommitmentLimits: buildDefaultDivisionCommitmentLimits(),
  } as CommitmentQuotaConfig,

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

  [PolicyCategory.POINT_SYSTEM]: {
    validationMode: 'MODE_1_MANUAL',
    aiConfidenceThreshold: 75,
    aiDailyUserLimit: 15,
    aiCacheTtlHours: 24,
    aiRequireReviewOnVeryHigh: true,
    pointsEffectiveStartDate: '2026-12-16',
    isTrialPeriod: true,
    monthlyClosingWorkday: 3,
    targetPointsJuniorIntern: 350,
    targetPointsStaffSenior: 500,
    targetPointsLeadManagement: 500,
    basePoints: {
      LOW: 5,
      MEDIUM: 10,
      HIGH: 20,
      VERY_HIGH: 30,
    },
    partialInstallments: {
      LOW: [2, 0],
      MEDIUM: [3, 3],
      HIGH: [6, 6],
      VERY_HIGH: [9, 9],
    },
    priorityBonusLowMedium: 5,
    priorityBonusHighVeryHigh: 10,
    maxSelfHighPriorityPerDay: 2,
    disciplineOnTimePoints: 2,
    overtimeBonusPoints: 5,
    holidayWorkBonusPoints: 5,
    blockerBasePoints: {
      LOW: 8,
      MEDIUM: 12,
      HIGH: 20,
      CRITICAL: 30,
    },
    blockerFastBonusLowMedium: 5,
    blockerFastBonusHighCritical: 10,
    blockerCrossDivisionBonus: 5,
    blockerPartialSupportPoints: 5,
    blockerAutoApproveWorkdays: 2,
    penaltyNoSubmissionOneSession: 5,
    penaltyNoSubmissionFullDay: 10,
    penaltyCarryOverPerDay: 5,
    penaltyBlockerSlaBreach: {
      LOW: 5,
      MEDIUM: 10,
      HIGH: 15,
      CRITICAL: 25,
    },
    penaltyBlockerInternalPauseOverdue: 10,
    penaltyHiddenRiskTeam: 25,
    penaltyHiddenRiskCritical: 50,
    penaltyFakeOrSplitManipulation: 20,
    maxSelfLowTasksBeforeReview: 5,
    sameTopicLowTasksThreshold: 3,
    abnormalNewHighPerDayThreshold: 2,
    abnormalWeeklyHeavyRatioPercent: 60,
    minWeeklyTasksForHeavyRatio: 5,
    managerManualAdjustmentLimit: 30,
    pmProjectAdjustmentLimit: 20,
    monthlySupervisorBonusCap: 40,
    monthlyHeadBonusCap: 50,
    monthlyPmBonusCap: 30,
    disputeWindowWorkdays: 2,
    overtimeReportWindowWorkdays: 1,
  } as PointSystemPolicyConfig,
};

