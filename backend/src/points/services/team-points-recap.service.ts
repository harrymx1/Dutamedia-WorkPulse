import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import {
  CanonicalFunction,
  CanonicalRole,
  CommitmentOutcome,
  NotificationChannel,
  NotificationStatus,
  OvertimeOutcome,
  OvertimeReportType,
  PointApprovalStatus,
  PointLedgerStatus,
  PointSourceType,
  UserStatus,
  WorkWeight,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  CANONICAL_DIVISION_KEYS,
  formatCanonicalDivisionLabel,
} from '../../policy/policy.constants';
import { PointTargetCalculatorService } from './point-target-calculator.service';
import { PointLedgerEngineService } from './point-ledger-engine.service';
import { PointDailySchedulerService } from './point-daily-scheduler.service';
import { AiWeightRecommendationService } from '../../ai/services/ai-weight-recommendation.service';
import {
  CloseMonthlyPointsDto,
  CreateManualPointAdjustmentDto,
  PointAdjustmentMode,
} from '../dto/team-points-recap.dto';

const MANUAL_BONUS_REASON_CATEGORIES = new Set<string>([
  'PERFORMANCE_SCALE_BONUS',
  'BLOCKER_IMPACT_COMPENSATION',
  'SPECIAL_CONTRIBUTION',
  'PROJECT_CONTRIBUTION',
  'PROJECT_DELIVERY_BONUS',
]);

function toIsoDateOnly(d: Date | string): string {
  return (d instanceof Date ? d : new Date(d)).toISOString().split('T')[0];
}

function getMonthDateBounds(periodMonth: string): { firstDate: Date; lastDate: Date } {
  const [yStr, mStr] = periodMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, '0');
  const dd = String(lastDay).padStart(2, '0');
  return {
    firstDate: new Date(`${year}-${mm}-01`),
    lastDate: new Date(`${year}-${mm}-${dd}`),
  };
}

function getNextPeriodMonth(periodMonth: string): string {
  const [yStr, mStr] = periodMonth.split('-');
  let year = Number(yStr);
  let month = Number(mStr) + 1;
  if (month > 12) {
    month = 1;
    year += 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

function escapeCsvCell(val: unknown): string {
  const raw = String(val ?? '');
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

interface UserProjectContributionSummary {
  projectCodes: Set<string>;
  taskEntityIds: Set<string>;
  projectTasksCount: number;
  weightDistribution: Record<WorkWeight, number>;
  blockedTasksCount: number;
  blockedWorkdayDates: Set<string>;
}

export interface TeamRecapActorScope {
  actorUserId: string;
  role: CanonicalRole | null;
  functionName: CanonicalFunction | null;
  isDirector: boolean;
  isHrga: boolean;
  isSystemAdmin: boolean;
  isHead: boolean;
  isSupervisor: boolean;
  canViewAllDivisions: boolean;
  canManualAdjust: boolean;
  maxManualLimit: number | null; // null = tidak dibatasi (Direktur)
  canProjectAdjust: boolean;
  maxProjectLimit: number;
  canHrgaReversal: boolean;
  canClosePeriod: boolean;
  delegatedFunctions: Set<CanonicalFunction>;
  ledProjects: Array<{
    projectCode: string;
    projectName: string;
    involvedFunctions: CanonicalFunction[];
  }>;
  directSubordinateIds: Set<string>;
}

@Injectable()
export class TeamPointsRecapService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly targetCalculator: PointTargetCalculatorService,
    private readonly pointLedgerEngine: PointLedgerEngineService,
    private readonly pointDailyScheduler: PointDailySchedulerService,
    @Optional() private readonly aiWeightService?: AiWeightRecommendationService,
  ) {}

  private async resolveAutoClosingSchedule(periodMonth: string, pointCfg: any): Promise<{
    nextMonth: string;
    closingWorkdayN: number;
    autoClosingDate: string;
  }> {
    const nextMonth = getNextPeriodMonth(periodMonth);
    const { firstDate: nextFirst, lastDate: nextLast } = getMonthDateBounds(nextMonth);
    const holidays = (this.prisma as any).companyHoliday?.findMany
      ? await (this.prisma as any).companyHoliday.findMany({
          where: { holidayDate: { gte: nextFirst, lte: nextLast } },
          select: { holidayDate: true },
        })
      : [];
    const holidaySet = new Set<string>(
      (holidays || []).map((h: any) => new Date(h.holidayDate).toISOString().slice(0, 10)),
    );
    const closingWorkdayN = Math.max(1, Number(pointCfg?.monthlyClosingWorkday ?? 3));
    const autoClosingDate = this.targetCalculator.getNthWorkdayOfMonth(
      nextMonth,
      closingWorkdayN,
      holidaySet,
    );
    return { nextMonth, closingWorkdayN, autoClosingDate };
  }

  async resolveActorScope(actorUserId: string): Promise<TeamRecapActorScope> {
    const today = new Date(this.clockService.todayString('Asia/Jakarta'));
    const [activeOrg, subordinates, ledProjectRows, tempDelegations, pointCfg] = await Promise.all([
      (this.prisma as any).organizationalAssignment?.findFirst
        ? (this.prisma as any).organizationalAssignment.findFirst({
            where: {
              userId: actorUserId,
              effectiveDate: { lte: today },
              OR: [{ endDate: null }, { endDate: { gte: today } }],
            },
            orderBy: { effectiveDate: 'desc' },
            select: { role: true, function: true },
          })
        : Promise.resolve(null),
      (this.prisma as any).organizationalAssignment?.findMany
        ? (this.prisma as any).organizationalAssignment.findMany({
            where: {
              directManagerId: actorUserId,
              effectiveDate: { lte: today },
              OR: [{ endDate: null }, { endDate: { gte: today } }],
            },
            select: { userId: true },
          })
        : Promise.resolve([]),
      (this.prisma as any).projectAuthorityMapping?.findMany
        ? (this.prisma as any).projectAuthorityMapping.findMany({
            where: {
              projectManagerId: actorUserId,
              effectiveDate: { lte: today },
              OR: [{ endDate: null }, { endDate: { gte: today } }],
            },
            select: {
              projectCode: true,
              projectName: true,
              involvedFunction: true,
              involvedFunctions: true,
            },
          })
        : Promise.resolve([]),
      (this.prisma as any).temporaryReviewerAssignment?.findMany
        ? (this.prisma as any).temporaryReviewerAssignment.findMany({
            where: {
              delegateUserId: actorUserId,
              effectiveDate: { lte: today },
              expiryDate: { gte: today },
            },
            select: { targetFunction: true },
          })
        : Promise.resolve([]),
      this.targetCalculator.resolvePointPolicy(today),
    ]);

    const role: CanonicalRole | null = activeOrg?.role || null;
    const functionName: CanonicalFunction | null = activeOrg?.function || null;
    const isDirector = role === CanonicalRole.CEO_MANAGEMENT;
    const isHrga = role === CanonicalRole.HRGA;
    const isSystemAdmin = role === CanonicalRole.SYSTEM_ADMIN;
    const isHead = role === CanonicalRole.HEAD;
    const isSupervisor = role === CanonicalRole.SUPERVISOR;

    const directSubordinateIds = new Set<string>(
      (subordinates || [])
        .map((s: any) => s?.userId)
        .filter((id: any): id is string => Boolean(id) && id !== actorUserId),
    );
    const delegatedFunctions = new Set<CanonicalFunction>(
      (tempDelegations || [])
        .map((d: any) => d?.targetFunction)
        .filter(Boolean),
    );

    const ledProjects = (ledProjectRows || []).map((p: any) => {
      const fns =
        Array.isArray(p.involvedFunctions) && p.involvedFunctions.length > 0
          ? p.involvedFunctions
          : p.involvedFunction
            ? [p.involvedFunction]
            : [];
      return {
        projectCode: p.projectCode,
        projectName: p.projectName,
        involvedFunctions: fns as CanonicalFunction[],
      };
    });

    const canViewAllDivisions = isDirector || isHrga || isSystemAdmin;
    const canManualAdjust =
      isDirector ||
      isHead ||
      isSupervisor ||
      directSubordinateIds.size > 0 ||
      delegatedFunctions.size > 0;
    const maxManualLimit = isDirector
      ? null
      : Math.abs(Number(pointCfg.managerManualAdjustmentLimit ?? 30));
    const canProjectAdjust =
      ledProjects.length > 0 || role === CanonicalRole.PROJECT_MANAGER || isDirector;
    const maxProjectLimit = Math.abs(Number(pointCfg.pmProjectAdjustmentLimit ?? 20));
    const canHrgaReversal = isHrga && !isDirector;
    const canClosePeriod = isDirector || isHrga || isSystemAdmin;

    return {
      actorUserId,
      role,
      functionName,
      isDirector,
      isHrga,
      isSystemAdmin,
      isHead,
      isSupervisor,
      canViewAllDivisions,
      canManualAdjust,
      maxManualLimit,
      canProjectAdjust,
      maxProjectLimit,
      canHrgaReversal,
      canClosePeriod,
      delegatedFunctions,
      ledProjects,
      directSubordinateIds,
    };
  }

  /**
   * Mengambil Rekap Poin & Beban Kerja Tim (urut alfabetis Divisi -> Nama, TANPA peringkat #1/#2/#3).
   */
  async getTeamPointsRecap(
    actorUserId: string,
    params?: {
      periodMonth?: string;
      division?: string;
      search?: string;
      category?: string;
    },
  ) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const periodMonth = (params?.periodMonth || todayStr.slice(0, 7)).trim();
    if (!/^\d{4}-\d{2}$/.test(periodMonth)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Format bulan periode harus YYYY-MM.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const scope = await this.resolveActorScope(actorUserId);
    const hasAnyAccess =
      scope.canViewAllDivisions ||
      scope.isHead ||
      scope.isSupervisor ||
      scope.directSubordinateIds.size > 0 ||
      scope.ledProjects.length > 0 ||
      scope.role === CanonicalRole.PROJECT_MANAGER;

    if (!hasAnyAccess) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Anda tidak memiliki akses ke halaman Rekap Poin & Beban Kerja Tim.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const { firstDate, lastDate } = getMonthDateBounds(periodMonth);
    const pointCfg = await this.targetCalculator.resolvePointPolicy(firstDate);

    // Muat kontribusi nyata pada proyek yang dipimpin PM (khusus non-Director/HRGA/Admin yang memimpin proyek)
    const ledProjectCodes = scope.ledProjects.map((p) => p.projectCode).filter(Boolean);
    const ledProjectCodeSet = new Set<string>(ledProjectCodes);
    const projectContribMap =
      !scope.canViewAllDivisions && ledProjectCodes.length > 0
        ? await this.loadProjectContributionsForMonth(ledProjectCodes, periodMonth)
        : new Map<string, UserProjectContributionSummary>();

    const projectContributorUserIds = Array.from(projectContribMap.keys()).filter(
      (uid) => uid !== actorUserId,
    );

    // Tentukan filter user berdasarkan cakupan wewenang struktural + kontributor nyata proyek yang dipimpin PM
    const orgWhere: any = {
      effectiveDate: { lte: lastDate },
      OR: [{ endDate: null }, { endDate: { gte: firstDate } }],
      user: { status: UserStatus.ACTIVE },
    };

    const allowedFunctions = new Set<CanonicalFunction>();
    if (!scope.canViewAllDivisions) {
      if (scope.isHead && scope.functionName) {
        allowedFunctions.add(scope.functionName);
      }
      for (const df of scope.delegatedFunctions) {
        allowedFunctions.add(df);
      }

      const orFilters: any[] = [];
      if (allowedFunctions.size > 0) {
        orFilters.push({ function: { in: Array.from(allowedFunctions) } });
      }
      if (scope.directSubordinateIds.size > 0) {
        orFilters.push({ userId: { in: Array.from(scope.directSubordinateIds) } });
      }
      if (projectContributorUserIds.length > 0) {
        orFilters.push({ userId: { in: projectContributorUserIds } });
      }
      if (orFilters.length === 0) {
        orgWhere.userId = { in: [] };
      } else {
        orgWhere.AND = [{ OR: orFilters }];
      }
    }

    const divFilter = (params?.division || '').trim();
    if (divFilter && divFilter !== 'ALL') {
      if (scope.canViewAllDivisions || allowedFunctions.has(divFilter as CanonicalFunction)) {
        orgWhere.function = divFilter as CanonicalFunction;
      } else if (projectContributorUserIds.length > 0) {
        orgWhere.function = divFilter as CanonicalFunction;
      }
    }

    const rawAssignments = (this.prisma as any).organizationalAssignment?.findMany
      ? await (this.prisma as any).organizationalAssignment.findMany({
          where: orgWhere,
          include: {
            user: {
              select: { id: true, fullName: true, email: true, status: true },
            },
          },
          orderBy: { effectiveDate: 'desc' },
        })
      : [];

    // Ambil penugasan terbaru per userId pada bulan tersebut
    const userOrgMap = new Map<string, any>();
    for (const a of rawAssignments || []) {
      if (a?.userId && !userOrgMap.has(a.userId)) {
        userOrgMap.set(a.userId, a);
      }
    }

    const userIds = Array.from(userOrgMap.keys());
    const structuralPendingUserIds = userIds.filter((uid) => {
      if (uid === actorUserId) return false;
      const div = userOrgMap.get(uid)?.function || null;
      return this.isTargetInManagerScope(scope, uid, div);
    });
    const shouldSkipScopedPendingCount =
      !scope.canViewAllDivisions && structuralPendingUserIds.length === 0;
    const pendingUserFilter = scope.canViewAllDivisions
      ? {}
      : { userId: { in: structuralPendingUserIds } };

    // Cek status Tutup Buku & item tertunda di periode ini (disaring sesuai cakupan struktural pembaca)
    const [closings, pendingManagerInPeriod, pendingDirectorInPeriod] = await Promise.all([
      (this.prisma as any).monthlyPointClosing?.findMany
        ? (this.prisma as any).monthlyPointClosing.findMany({
            where: { periodMonth },
          })
        : Promise.resolve([]),
      !shouldSkipScopedPendingCount && (this.prisma as any).pointLedgerEntry?.count
        ? (this.prisma as any).pointLedgerEntry.count({
            where: {
              periodMonth,
              status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
              ...pendingUserFilter,
            },
          })
        : Promise.resolve(0),
      !shouldSkipScopedPendingCount && (this.prisma as any).pointLedgerEntry?.count
        ? (this.prisma as any).pointLedgerEntry.count({
            where: {
              periodMonth,
              status: PointLedgerStatus.PENDING_DIRECTOR_APPROVAL,
              ...pendingUserFilter,
            },
          })
        : Promise.resolve(0),
    ]);

    const closingByUserId = new Map<string, any>();
    let lockedAt: Date | null = null;
    for (const c of closings || []) {
      closingByUserId.set(c.userId, c);
      if (!lockedAt && c.lockedAt) lockedAt = c.lockedAt;
    }
    const isPeriodClosed = closingByUserId.size > 0;

    // Tarik ledger & komposisi ukuran tugas untuk seluruh user sekaligus (hemat query)
    const [allLedgerEntries, allCommitments, allAdditionalWorks, allOvertimeReports] =
      userIds.length > 0
        ? await Promise.all([
            (this.prisma as any).pointLedgerEntry?.findMany
              ? (this.prisma as any).pointLedgerEntry.findMany({
                  where: {
                    userId: { in: userIds },
                    periodMonth,
                    status: {
                      in: [
                        PointLedgerStatus.APPROVED,
                        PointLedgerStatus.PENDING_MANAGER_REVIEW,
                      ],
                    },
                  },
                  select: {
                    userId: true,
                    pointsDelta: true,
                    status: true,
                    sourceType: true,
                    sourceEntityType: true,
                    sourceEntityId: true,
                    projectCode: true,
                    actorUserId: true,
                  },
                })
              : Promise.resolve([]),
            (this.prisma as any).commitment?.findMany
              ? (this.prisma as any).commitment.findMany({
                  where: {
                    outcome: {
                      in: [
                        CommitmentOutcome.COMPLETED,
                        CommitmentOutcome.PARTIALLY_COMPLETED,
                      ],
                    },
                    dailyRecord: {
                      userId: { in: userIds },
                      workDate: { gte: firstDate, lte: lastDate },
                    },
                  },
                  select: {
                    weight: true,
                    approvedWeight: true,
                    dailyRecord: { select: { userId: true } },
                  },
                })
              : Promise.resolve([]),
            (this.prisma as any).additionalWork?.findMany
              ? (this.prisma as any).additionalWork.findMany({
                  where: {
                    outcome: {
                      in: [
                        CommitmentOutcome.COMPLETED,
                        CommitmentOutcome.PARTIALLY_COMPLETED,
                      ],
                    },
                    dailyRecord: {
                      userId: { in: userIds },
                      workDate: { gte: firstDate, lte: lastDate },
                    },
                  },
                  select: {
                    weight: true,
                    approvedWeight: true,
                    dailyRecord: { select: { userId: true } },
                  },
                })
              : Promise.resolve([]),
            (this.prisma as any).overtimeReport?.findMany
              ? (this.prisma as any).overtimeReport.findMany({
                  where: {
                    userId: { in: userIds },
                    reportType: OvertimeReportType.NEW_OVERTIME_TASK,
                    workDate: { gte: firstDate, lte: lastDate },
                    outcome: {
                      in: [
                        OvertimeOutcome.COMPLETED,
                        OvertimeOutcome.ADDITIONAL_PROGRESS,
                      ],
                    },
                    weightApprovalStatus: {
                      in: [
                        PointApprovalStatus.APPROVED,
                        PointApprovalStatus.REVISED,
                      ],
                    },
                  },
                  select: {
                    userId: true,
                    weight: true,
                    approvedWeight: true,
                  },
                })
              : Promise.resolve([]),
          ])
        : [[], [], [], []];

    const ledgerEntriesByUser = new Map<string, any[]>();
    const ledgerAggByUser = new Map<
      string,
      { gross: number; penalty: number; pendingCount: number }
    >();
    for (const le of allLedgerEntries || []) {
      const list = ledgerEntriesByUser.get(le.userId) || [];
      list.push(le);
      ledgerEntriesByUser.set(le.userId, list);

      const cur = ledgerAggByUser.get(le.userId) || {
        gross: 0,
        penalty: 0,
        pendingCount: 0,
      };
      if (le.status === PointLedgerStatus.APPROVED) {
        const d = Number(le.pointsDelta || 0);
        if (d > 0) cur.gross += d;
        else if (d < 0) cur.penalty += Math.abs(d);
      } else if (le.status === PointLedgerStatus.PENDING_MANAGER_REVIEW) {
        cur.pendingCount += 1;
      }
      ledgerAggByUser.set(le.userId, cur);
    }

    const weightDistByUser = new Map<string, Record<WorkWeight, number>>();
    const addWeightToUser = (uid: string, w: WorkWeight) => {
      const cur = weightDistByUser.get(uid) || {
        [WorkWeight.LOW]: 0,
        [WorkWeight.MEDIUM]: 0,
        [WorkWeight.HIGH]: 0,
        [WorkWeight.VERY_HIGH]: 0,
      };
      if (cur[w] !== undefined) cur[w] += 1;
      weightDistByUser.set(uid, cur);
    };
    for (const c of allCommitments || []) {
      const uid = c.dailyRecord?.userId;
      if (uid) addWeightToUser(uid, (c.approvedWeight || c.weight || WorkWeight.MEDIUM) as WorkWeight);
    }
    for (const aw of allAdditionalWorks || []) {
      const uid = aw.dailyRecord?.userId;
      if (uid) addWeightToUser(uid, (aw.approvedWeight || aw.weight || WorkWeight.MEDIUM) as WorkWeight);
    }
    for (const ot of allOvertimeReports || []) {
      if (ot?.userId) {
        addWeightToUser(ot.userId, (ot.approvedWeight || ot.weight || WorkWeight.MEDIUM) as WorkWeight);
      }
    }

    const searchNorm = (params?.search || '').trim().toLowerCase();
    const categoryFilter = (params?.category || '').trim();

    let blockedImpactMap = new Map<
      string,
      { blockedTasksCount: number; blockedWorkdaysCount: number }
    >();
    if (typeof (this.targetCalculator as any).countBlockedImpactForUsersInMonth === 'function') {
      blockedImpactMap = await (this.targetCalculator as any).countBlockedImpactForUsersInMonth(
        userIds,
        periodMonth,
      );
    } else if (typeof this.targetCalculator.countBlockedTasksForUsersInMonth === 'function') {
      const legacyMap = await this.targetCalculator.countBlockedTasksForUsersInMonth(
        userIds,
        periodMonth,
      );
      for (const [k, v] of legacyMap.entries()) {
        blockedImpactMap.set(k, {
          blockedTasksCount: v,
          blockedWorkdaysCount: v,
        });
      }
    }

    const PROJECT_TASK_POINT_SOURCES = new Set<string>([
      PointSourceType.OUTPUT_BASE,
      PointSourceType.OUTPUT_PARTIAL,
      PointSourceType.PRIORITY_BONUS,
      PointSourceType.OVERTIME_BONUS,
      PointSourceType.HOLIDAY_WORK_BONUS,
    ]);

    const rows: any[] = [];
    const adjustableEmployees: Array<{
      userId: string;
      fullName: string;
      jobTitle: string;
      division: string;
      divisionLabel: string;
      isProjectScopedOnly: boolean;
      eligibleProjectCodes: string[];
    }> = [];
    const visibleDivisionsSet = new Set<CanonicalFunction>(allowedFunctions);

    for (const uid of userIds) {
      const org = userOrgMap.get(uid);
      const fullName = org?.user?.fullName || 'Karyawan';
      const jobTitle = org?.jobTitle || 'Karyawan';
      const division = org?.function || 'Engineering';
      const divisionLabel = formatCanonicalDivisionLabel(division);

      const isStructuralMember =
        scope.canViewAllDivisions ||
        this.isTargetInManagerScope(scope, uid, division as CanonicalFunction);
      const isProjectScopedOnly = !isStructuralMember;
      const userProjContrib = projectContribMap.get(uid) || null;
      const eligibleProjectCodes = userProjContrib
        ? Array.from(userProjContrib.projectCodes).sort()
        : [];

      // Pengaman ganda: karyawan di luar garis struktural WAJIB punya >= 1 tugas pada proyek yang dipimpin PM
      if (isProjectScopedOnly && eligibleProjectCodes.length === 0) {
        continue;
      }

      if (division && CANONICAL_DIVISION_KEYS.includes(division as CanonicalFunction)) {
        visibleDivisionsSet.add(division as CanonicalFunction);
      }

      const canAdjustThisUser =
        uid !== actorUserId &&
        (isProjectScopedOnly
          ? scope.canProjectAdjust && eligibleProjectCodes.length > 0
          : (scope.canManualAdjust &&
              (scope.isDirector ||
                (scope.isHead && scope.functionName === division) ||
                scope.directSubordinateIds.has(uid) ||
                scope.delegatedFunctions.has(division as CanonicalFunction))) ||
            (scope.canProjectAdjust && (scope.isDirector || eligibleProjectCodes.length > 0)) ||
            scope.canHrgaReversal);

      if (canAdjustThisUser) {
        adjustableEmployees.push({
          userId: uid,
          fullName,
          jobTitle,
          division,
          divisionLabel,
          isProjectScopedOnly,
          eligibleProjectCodes,
        });
      }

      if (
        searchNorm &&
        !fullName.toLowerCase().includes(searchNorm) &&
        !jobTitle.toLowerCase().includes(searchNorm) &&
        !divisionLabel.toLowerCase().includes(searchNorm)
      ) {
        continue;
      }

      if (isProjectScopedOnly && userProjContrib) {
        let projectGrossPoints = 0;
        let projectPendingCount = 0;
        const userEntries = ledgerEntriesByUser.get(uid) || [];
        for (const le of userEntries) {
          const isAllowedProjectTaskEntry =
            PROJECT_TASK_POINT_SOURCES.has(String(le.sourceType || '')) &&
            Boolean(le.sourceEntityId && userProjContrib.taskEntityIds.has(le.sourceEntityId));
          const isOwnPmBonusEntry =
            le.sourceType === PointSourceType.PROJECT_CONTRIBUTION &&
            Boolean(le.projectCode && ledProjectCodeSet.has(le.projectCode)) &&
            le.actorUserId === actorUserId;

          if (!isAllowedProjectTaskEntry && !isOwnPmBonusEntry) continue;

          if (le.status === PointLedgerStatus.APPROVED) {
            const d = Number(le.pointsDelta || 0);
            if (d > 0) projectGrossPoints += d;
          } else if (le.status === PointLedgerStatus.PENDING_MANAGER_REVIEW) {
            projectPendingCount += 1;
          }
        }

        const performanceCategory = 'Cakupan Proyek';
        if (categoryFilter && categoryFilter !== 'ALL' && performanceCategory !== categoryFilter) {
          continue;
        }

        rows.push({
          userId: uid,
          fullName,
          email: org?.user?.email || '',
          jobTitle,
          division,
          divisionLabel,
          isProjectScopedOnly: true,
          scopedProjectCodes: eligibleProjectCodes,
          projectTasksCount: userProjContrib.projectTasksCount,
          targetTierSummary: `Hanya poin proyek ${eligibleProjectCodes.join(', ')}`,
          activeWorkdays: 0,
          monthlyTargetPoints: 0,
          isExempt: false,
          grossPositivePoints: projectGrossPoints,
          totalPenaltyPoints: 0,
          netPoints: projectGrossPoints,
          achievementPercent: null,
          performanceCategory,
          weightDistribution: userProjContrib.weightDistribution,
          pendingReviewCount: projectPendingCount,
          blockedTasksCount: userProjContrib.blockedTasksCount,
          blockedWorkdaysCount: userProjContrib.blockedWorkdayDates.size,
          canAdjustThisUser,
        });
        continue;
      }

      const closed = closingByUserId.get(uid);
      const agg = ledgerAggByUser.get(uid) || { gross: 0, penalty: 0, pendingCount: 0 };
      const liveDist = weightDistByUser.get(uid) || {
        [WorkWeight.LOW]: 0,
        [WorkWeight.MEDIUM]: 0,
        [WorkWeight.HIGH]: 0,
        [WorkWeight.VERY_HIGH]: 0,
      };

      let targetTierSummary: string;
      let activeWorkdays: number;
      let monthlyTargetPoints: number;
      let isExempt: boolean;
      let grossPositivePoints: number;
      let totalPenaltyPoints: number;
      let netPoints: number;
      let achievementPercent: number;
      let performanceCategory: string;
      let weightDistribution: Record<WorkWeight, number>;

      if (closed) {
        targetTierSummary = closed.targetTierSummary;
        activeWorkdays = Number(closed.activeWorkdays || 0);
        monthlyTargetPoints = Number(closed.monthlyTargetPoints || 0);
        isExempt = Boolean(closed.isExempt);
        grossPositivePoints = Number(closed.grossPositivePoints || 0);
        totalPenaltyPoints = Number(closed.totalPenaltyPoints || 0);
        netPoints = Number(closed.netPoints || 0);
        achievementPercent = Number(closed.achievementPercent || 0);
        performanceCategory = String(closed.performanceCategory || 'Di Bawah Standar');
        weightDistribution = (closed.weightDistribution as Record<WorkWeight, number>) || liveDist;
      } else {
        const target = await this.targetCalculator.calculateMonthlyTarget(
          uid,
          periodMonth,
          pointCfg,
        );
        targetTierSummary = target.targetTierSummary;
        activeWorkdays = target.activeWorkdays;
        monthlyTargetPoints = target.monthlyTargetPoints;
        isExempt = target.isExempt;
        grossPositivePoints = agg.gross;
        totalPenaltyPoints = agg.penalty;
        netPoints = grossPositivePoints - totalPenaltyPoints;
        achievementPercent = this.targetCalculator.calculateAchievementPercent(
          netPoints,
          monthlyTargetPoints,
          isExempt,
        );
        performanceCategory = this.targetCalculator.classifyPerformanceCategory(
          achievementPercent,
          isExempt,
        );
        weightDistribution = liveDist;
      }

      if (categoryFilter && categoryFilter !== 'ALL' && performanceCategory !== categoryFilter) {
        continue;
      }

      rows.push({
        userId: uid,
        fullName,
        email: org?.user?.email || '',
        jobTitle,
        division,
        divisionLabel,
        isProjectScopedOnly: false,
        scopedProjectCodes: [],
        projectTasksCount: 0,
        targetTierSummary,
        activeWorkdays,
        monthlyTargetPoints,
        isExempt,
        grossPositivePoints,
        totalPenaltyPoints,
        netPoints,
        achievementPercent,
        performanceCategory,
        weightDistribution,
        pendingReviewCount: agg.pendingCount,
        blockedTasksCount: blockedImpactMap.get(uid)?.blockedTasksCount || 0,
        blockedWorkdaysCount: blockedImpactMap.get(uid)?.blockedWorkdaysCount || 0,
        canAdjustThisUser,
      });
    }

    // WAJIB: Urut alfabetis Divisi -> Nama Karyawan (BUKAN peringkat skor #1, #2, #3!)
    rows.sort((a, b) => {
      const divCmp = a.divisionLabel.localeCompare(b.divisionLabel, 'id');
      if (divCmp !== 0) return divCmp;
      return a.fullName.localeCompare(b.fullName, 'id');
    });
    adjustableEmployees.sort((a, b) => {
      const divCmp = a.divisionLabel.localeCompare(b.divisionLabel, 'id');
      if (divCmp !== 0) return divCmp;
      return a.fullName.localeCompare(b.fullName, 'id');
    });

    const categoryCounts: Record<string, number> = {
      'Sangat Baik': 0,
      Baik: 0,
      'Perlu Pembinaan': 0,
      'Di Bawah Standar': 0,
      Dikecualikan: 0,
    };
    const totalWeightDistribution: Record<WorkWeight, number> = {
      [WorkWeight.LOW]: 0,
      [WorkWeight.MEDIUM]: 0,
      [WorkWeight.HIGH]: 0,
      [WorkWeight.VERY_HIGH]: 0,
    };
    let projectScopedEmployeesCount = 0;

    for (const r of rows) {
      if (r.isProjectScopedOnly) {
        projectScopedEmployeesCount += 1;
      } else if (categoryCounts[r.performanceCategory] !== undefined) {
        categoryCounts[r.performanceCategory] += 1;
      }
      totalWeightDistribution.LOW += Number(r.weightDistribution?.LOW || 0);
      totalWeightDistribution.MEDIUM += Number(r.weightDistribution?.MEDIUM || 0);
      totalWeightDistribution.HIGH += Number(r.weightDistribution?.HIGH || 0);
      totalWeightDistribution.VERY_HIGH += Number(r.weightDistribution?.VERY_HIGH || 0);
    }

    const allDivisionOptions = CANONICAL_DIVISION_KEYS.map((fn) => ({
      value: fn,
      label: formatCanonicalDivisionLabel(fn),
    }));
    const availableDivisions = scope.canViewAllDivisions
      ? allDivisionOptions
      : allDivisionOptions.filter((opt) =>
          visibleDivisionsSet.has(opt.value as CanonicalFunction),
        );

    const currentMonth = todayStr.slice(0, 7);
    const { autoClosingDate } = await this.resolveAutoClosingSchedule(periodMonth, pointCfg);
    const canClosePeriodNow = Boolean(
      scope.canClosePeriod &&
        !isPeriodClosed &&
        periodMonth < currentMonth &&
        todayStr >= autoClosingDate,
    );

    return {
      periodMonth,
      isPeriodClosed,
      lockedAt,
      autoClosingDate,
      isTrialPeriod: Boolean(pointCfg.isTrialPeriod),
      pendingClosingBlocker: {
        pendingManagerCount: Number(pendingManagerInPeriod || 0),
        pendingDirectorCount: Number(pendingDirectorInPeriod || 0),
        totalPending:
          Number(pendingManagerInPeriod || 0) + Number(pendingDirectorInPeriod || 0),
      },
      summary: {
        totalEmployees: rows.length,
        projectScopedEmployeesCount,
        categoryCounts,
        totalWeightDistribution,
      },
      availableDivisions,
      ledProjects: scope.ledProjects,
      adjustableEmployees,
      capabilities: {
        isDirector: scope.isDirector,
        canReviewDaily: scope.canManualAdjust,
        canViewAllDivisions: scope.canViewAllDivisions,
        canManualAdjust: scope.canManualAdjust,
        maxManualLimit: scope.maxManualLimit,
        canProjectAdjust: scope.canProjectAdjust,
        maxProjectLimit: scope.maxProjectLimit,
        canHrgaReversal: scope.canHrgaReversal,
        canClosePeriod: scope.canClosePeriod,
        canClosePeriodNow,
      },
      rows,
    };
  }

  /**
   * Memuat kontribusi nyata (Komitmen Pagi, Pekerjaan Tambahan, & Laporan Lembur)
   * yang memiliki kode proyek dalam `projectCodes` pada bulan `periodMonth`.
   */
  private async loadProjectContributionsForMonth(
    projectCodes: string[],
    periodMonth: string,
    targetUserId?: string,
  ): Promise<Map<string, UserProjectContributionSummary>> {
    const result = new Map<string, UserProjectContributionSummary>();
    const cleanCodes = projectCodes.map((c) => String(c || '').trim()).filter(Boolean);
    if (cleanCodes.length === 0) return result;
    if (!(this.prisma as any).dailyAccountabilityRecord?.findMany) return result;

    const codeSet = new Set<string>(cleanCodes);
    const { firstDate, lastDate } = getMonthDateBounds(periodMonth);

    const records: any[] = await (this.prisma as any).dailyAccountabilityRecord.findMany({
      where: {
        ...(targetUserId ? { userId: targetUserId } : {}),
        workDate: { gte: firstDate, lte: lastDate },
      },
      include: {
        commitments: {
          select: {
            id: true,
            sequenceNo: true,
            outcome: true,
            weight: true,
            approvedWeight: true,
            blockers: { select: { id: true } },
          },
        },
        additionalWorks: {
          select: {
            id: true,
            outcome: true,
            weight: true,
            approvedWeight: true,
          },
        },
        overtimeReports: {
          select: {
            id: true,
            projectCode: true,
            reportType: true,
            sourceCommitmentId: true,
            sourceAdditionalWorkId: true,
            outcome: true,
            weight: true,
            approvedWeight: true,
          },
        },
      },
    });

    const getOrInit = (uid: string): UserProjectContributionSummary => {
      let cur = result.get(uid);
      if (!cur) {
        cur = {
          projectCodes: new Set<string>(),
          taskEntityIds: new Set<string>(),
          projectTasksCount: 0,
          weightDistribution: {
            [WorkWeight.LOW]: 0,
            [WorkWeight.MEDIUM]: 0,
            [WorkWeight.HIGH]: 0,
            [WorkWeight.VERY_HIGH]: 0,
          },
          blockedTasksCount: 0,
          blockedWorkdayDates: new Set<string>(),
        };
        result.set(uid, cur);
      }
      return cur;
    };

    for (const rec of records || []) {
      const uid = rec?.userId;
      if (!uid) continue;
      const wd = rec.workDate ? toIsoDateOnly(new Date(rec.workDate)) : '';
      const snap = (rec.orgContextSnapshot as any) || {};
      const cMeta = snap.commitmentMeta || {};
      const awMeta = snap.additionalWorkMeta || {};
      const otMeta = snap.overtimeReportMeta || {};

      const commitProjectById = new Map<string, string>();
      const awProjectById = new Map<string, string>();

      for (const c of rec.commitments || []) {
        const meta = cMeta[String(c.sequenceNo)] || {};
        const pc = String(meta.projectCode || c.projectCode || '').trim();
        if (pc && c.id) commitProjectById.set(c.id, pc);
        if (!pc || !codeSet.has(pc)) continue;

        const entry = getOrInit(uid);
        entry.projectCodes.add(pc);
        if (c.id) entry.taskEntityIds.add(c.id);
        entry.projectTasksCount += 1;

        if (
          c.outcome === CommitmentOutcome.COMPLETED ||
          c.outcome === CommitmentOutcome.PARTIALLY_COMPLETED
        ) {
          const w = (c.approvedWeight || c.weight || WorkWeight.MEDIUM) as WorkWeight;
          if (entry.weightDistribution[w] !== undefined) entry.weightDistribution[w] += 1;
        }

        const hinderedId = meta.eodHindranceUpdated
          ? meta.eodHinderedByBlockerId || null
          : meta.linkedBlockerId || c.blockers?.[0]?.id || null;
        if (hinderedId) {
          entry.blockedTasksCount += 1;
          if (wd) entry.blockedWorkdayDates.add(wd);
        }
      }

      for (const aw of rec.additionalWorks || []) {
        const meta = awMeta[String(aw.id)] || {};
        const pc = String(meta.projectCode || aw.projectCode || '').trim();
        if (pc && aw.id) awProjectById.set(aw.id, pc);
        if (!pc || !codeSet.has(pc)) continue;

        const entry = getOrInit(uid);
        entry.projectCodes.add(pc);
        if (aw.id) entry.taskEntityIds.add(aw.id);
        entry.projectTasksCount += 1;

        if (
          aw.outcome === CommitmentOutcome.COMPLETED ||
          aw.outcome === CommitmentOutcome.PARTIALLY_COMPLETED
        ) {
          const w = (aw.approvedWeight || aw.weight || WorkWeight.MEDIUM) as WorkWeight;
          if (entry.weightDistribution[w] !== undefined) entry.weightDistribution[w] += 1;
        }

        if (meta.eodHinderedByBlockerId) {
          entry.blockedTasksCount += 1;
          if (wd) entry.blockedWorkdayDates.add(wd);
        }
      }

      for (const ot of rec.overtimeReports || []) {
        const meta = otMeta[String(ot.id)] || {};
        const pc = String(
          ot.projectCode ||
            meta.projectCode ||
            (ot.sourceCommitmentId ? commitProjectById.get(ot.sourceCommitmentId) : '') ||
            (ot.sourceAdditionalWorkId ? awProjectById.get(ot.sourceAdditionalWorkId) : '') ||
            '',
        ).trim();
        if (!pc || !codeSet.has(pc)) continue;

        const entry = getOrInit(uid);
        entry.projectCodes.add(pc);
        if (ot.id) entry.taskEntityIds.add(ot.id);
        if (ot.reportType === 'NEW_OVERTIME_TASK') {
          entry.projectTasksCount += 1;
          if (ot.outcome === 'COMPLETED' || ot.outcome === 'ADDITIONAL_PROGRESS') {
            const w = (ot.approvedWeight || ot.weight || WorkWeight.MEDIUM) as WorkWeight;
            if (entry.weightDistribution[w] !== undefined) entry.weightDistribution[w] += 1;
          }
        }
      }
    }

    return result;
  }

  private isTargetInManagerScope(
    scope: TeamRecapActorScope,
    targetUserId: string,
    targetFunction?: CanonicalFunction | null,
  ): boolean {
    if (scope.isDirector) return true;
    if (scope.isHead && targetFunction && scope.functionName === targetFunction) return true;
    if (scope.directSubordinateIds.has(targetUserId)) return true;
    if (targetFunction && scope.delegatedFunctions.has(targetFunction)) return true;
    return false;
  }

  private resolveAllowedAdjustmentModes(
    scope: TeamRecapActorScope,
    targetUserId: string,
    targetFunction?: CanonicalFunction | null,
    hasEligibleLedProject = true,
  ): PointAdjustmentMode[] {
    if (targetUserId === scope.actorUserId) return [];
    if (scope.isDirector) {
      return [
        'TASK_WEIGHT_OR_CLAIM_REVISION',
        'TASK_QUALITY_ADJUSTMENT',
        'PERFORMANCE_SCALE_BONUS',
        'PROJECT_CONTRIBUTION',
        'BLOCKER_IMPACT_COMPENSATION',
        'REVERSAL_WRONG_ENTRY',
      ];
    }
    if (scope.isHrga) {
      return ['REVERSAL_WRONG_ENTRY'];
    }
    const modes: PointAdjustmentMode[] = [];
    const inMgrScope = this.isTargetInManagerScope(scope, targetUserId, targetFunction);
    if (scope.canManualAdjust && inMgrScope) {
      modes.push(
        'TASK_WEIGHT_OR_CLAIM_REVISION',
        'TASK_QUALITY_ADJUSTMENT',
        'PERFORMANCE_SCALE_BONUS',
        'BLOCKER_IMPACT_COMPENSATION',
      );
      if (scope.isHead && scope.functionName === targetFunction) {
        modes.push('REVERSAL_WRONG_ENTRY');
      }
    }
    if (scope.canProjectAdjust && scope.ledProjects.length > 0 && hasEligibleLedProject) {
      modes.push('PROJECT_CONTRIBUTION');
    }
    return modes;
  }

  private resolveSingleBonusCap(scope: TeamRecapActorScope, mode: PointAdjustmentMode): number | null {
    if (scope.isDirector) return null;
    if (mode === 'PROJECT_CONTRIBUTION') return scope.maxProjectLimit;
    if (scope.isHead) return scope.maxManualLimit ?? 30;
    return Math.min(20, scope.maxManualLimit ?? 20);
  }

  private resolveMonthlyBonusCap(scope: TeamRecapActorScope, pointCfg: any): number | null {
    if (scope.isDirector) return null;
    if (scope.isHead) return Math.max(10, Number(pointCfg?.monthlyHeadBonusCap ?? 50));
    if (scope.canManualAdjust) return Math.max(10, Number(pointCfg?.monthlySupervisorBonusCap ?? 40));
    if (scope.canProjectAdjust) return Math.max(10, Number(pointCfg?.monthlyPmBonusCap ?? 30));
    return 0;
  }

  private async computeMonthlyBonusBudget(
    scope: TeamRecapActorScope,
    targetUserId: string,
    periodMonth: string,
    pointCfg: any,
  ): Promise<{ usedThisMonth: number; cap: number | null; remaining: number | null }> {
    const cap = this.resolveMonthlyBonusCap(scope, pointCfg);
    let usedThisMonth = 0;
    if ((this.prisma as any).pointLedgerEntry?.findMany) {
      const entries = await (this.prisma as any).pointLedgerEntry.findMany({
        where: {
          userId: targetUserId,
          periodMonth,
          actorUserId: scope.actorUserId,
          status: PointLedgerStatus.APPROVED,
          sourceType: {
            in: [PointSourceType.MANUAL_ADJUSTMENT, PointSourceType.PROJECT_CONTRIBUTION],
          },
        },
        select: { sourceType: true, reasonCategory: true, pointsDelta: true },
      });
      for (const e of entries || []) {
        const delta = Number(e?.pointsDelta || 0);
        if (delta <= 0) continue;
        const cat = String(e?.reasonCategory || '').toUpperCase();
        if (
          e.sourceType === PointSourceType.PROJECT_CONTRIBUTION ||
          MANUAL_BONUS_REASON_CATEGORIES.has(cat)
        ) {
          usedThisMonth += delta;
        }
      }
    }
    return {
      usedThisMonth,
      cap,
      remaining: cap === null ? null : Math.max(0, cap - usedThisMonth),
    };
  }

  private async loadHinderingBlockersForUserMonth(
    targetUserId: string,
    periodMonth: string,
  ): Promise<
    Array<{
      blockerId: string;
      blockerCode: string;
      title: string;
      severity: string;
      status: string;
      impactedTasksCount: number;
      alreadyCompensated: boolean;
    }>
  > {
    const { firstDate, lastDate } = getMonthDateBounds(periodMonth);
    const records: any[] = (this.prisma as any).dailyAccountabilityRecord?.findMany
      ? await (this.prisma as any).dailyAccountabilityRecord.findMany({
          where: {
            userId: targetUserId,
            workDate: { gte: firstDate, lte: lastDate },
          },
          include: {
            commitments: { include: { blockers: { select: { id: true } } } },
            additionalWorks: true,
          },
        })
      : [];

    const countByBlockerId = new Map<string, number>();
    const bump = (id?: string | null) => {
      const clean = String(id || '').trim();
      if (!clean) return;
      countByBlockerId.set(clean, (countByBlockerId.get(clean) || 0) + 1);
    };

    for (const rec of records || []) {
      const snap = (rec.orgContextSnapshot as any) || {};
      const cMeta = snap.commitmentMeta || {};
      const awMeta = snap.additionalWorkMeta || {};
      for (const c of rec.commitments || []) {
        const meta = cMeta[String(c.sequenceNo)] || {};
        const ids = new Set<string>();
        if (meta.eodHinderedByBlockerId) ids.add(meta.eodHinderedByBlockerId);
        if (meta.linkedBlockerId) ids.add(meta.linkedBlockerId);
        for (const b of c.blockers || []) {
          if (b?.id) ids.add(b.id);
        }
        ids.forEach((id) => bump(id));
      }
      for (const aw of rec.additionalWorks || []) {
        const meta = awMeta[String(aw.id)] || {};
        if (meta.eodHinderedByBlockerId) bump(meta.eodHinderedByBlockerId);
      }
    }

    const blockerIds = Array.from(countByBlockerId.keys());
    if (blockerIds.length === 0) return [];

    const [blockers, existingCompEntries] = await Promise.all([
      (this.prisma as any).blockerTicket?.findMany
        ? (this.prisma as any).blockerTicket.findMany({
            where: { id: { in: blockerIds } },
            select: { id: true, description: true, severity: true, status: true },
          })
        : Promise.resolve([]),
      (this.prisma as any).pointLedgerEntry?.findMany
        ? (this.prisma as any).pointLedgerEntry.findMany({
            where: {
              userId: targetUserId,
              periodMonth,
              sourceEntityType: 'blocker_tickets',
              sourceEntityId: { in: blockerIds },
              reasonCategory: 'BLOCKER_IMPACT_COMPENSATION',
              status: PointLedgerStatus.APPROVED,
            },
            select: { sourceEntityId: true },
          })
        : Promise.resolve([]),
    ]);

    const compensatedSet = new Set<string>(
      (existingCompEntries || []).map((e: any) => e?.sourceEntityId).filter(Boolean),
    );

    return (blockers || []).map((b: any) => {
      const rawDesc = String(b.description || '').trim();
      const bracketMatch = rawDesc.match(/^\[([^\]]+)\]/);
      const title = bracketMatch ? bracketMatch[1].trim() : rawDesc.slice(0, 90) || 'Tiket Blocker';
      return {
        blockerId: b.id,
        blockerCode: `#BLK-${String(b.id).slice(0, 6).toUpperCase()}`,
        title,
        severity: String(b.severity || 'MEDIUM'),
        status: String(b.status || 'OPEN'),
        impactedTasksCount: countByBlockerId.get(b.id) || 1,
        alreadyCompensated: compensatedSet.has(b.id),
      };
    });
  }

  /**
   * Butir 2.14: Mengambil konteks lengkap objek nyata untuk modal `Sesuaikan Poin`
   * (Tugas disetujui, Tiket Blocker penghambat, Catatan Poin bulan terpilih, Proyek Aktif, & Sisa Kuota Bulanan).
   */
  async getAdjustmentContext(
    actorUserId: string,
    targetUserId: string,
    periodMonthParam?: string,
  ) {
    if (!targetUserId || targetUserId === actorUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Tidak dapat memuat konteks penyesuaian poin untuk diri sendiri atau karyawan tidak valid.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const currentOpenPeriodMonth = todayStr.slice(0, 7);
    const periodMonth = (periodMonthParam || currentOpenPeriodMonth).trim();
    if (!/^\d{4}-\d{2}$/.test(periodMonth)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Format bulan periode harus YYYY-MM.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const scope = await this.resolveActorScope(actorUserId);
    const { firstDate, lastDate } = getMonthDateBounds(periodMonth);
    const [targetOrg, pointCfg, closingCount] = await Promise.all([
      (this.prisma as any).organizationalAssignment?.findFirst
        ? (this.prisma as any).organizationalAssignment.findFirst({
            where: {
              userId: targetUserId,
              effectiveDate: { lte: lastDate },
              OR: [{ endDate: null }, { endDate: { gte: firstDate } }],
            },
            orderBy: { effectiveDate: 'desc' },
            include: { user: { select: { id: true, fullName: true, email: true } } },
          })
        : Promise.resolve(null),
      this.targetCalculator.resolvePointPolicy(firstDate),
      (this.prisma as any).monthlyPointClosing?.count
        ? (this.prisma as any).monthlyPointClosing.count({ where: { periodMonth } })
        : Promise.resolve(0),
    ]);

    if (!targetOrg) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Karyawan target penyesuaian poin tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    // Bagi PM non-Direktur, saring proyek aktif hanya ke proyek yang benar-benar dikerjakan karyawan ini di bulan terpilih
    let eligibleLedProjectsForTarget = scope.ledProjects;
    if (!scope.isDirector && scope.canProjectAdjust && scope.ledProjects.length > 0) {
      const targetProjContrib = await this.loadProjectContributionsForMonth(
        scope.ledProjects.map((p) => p.projectCode),
        periodMonth,
        targetUserId,
      );
      const workedCodes = targetProjContrib.get(targetUserId)?.projectCodes || new Set<string>();
      eligibleLedProjectsForTarget = scope.ledProjects.filter((p) =>
        workedCodes.has(p.projectCode),
      );
    }

    const allowedModes = this.resolveAllowedAdjustmentModes(
      scope,
      targetUserId,
      targetOrg.function,
      scope.isDirector || eligibleLedProjectsForTarget.length > 0,
    );
    if (allowedModes.length === 0) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message:
          'Anda tidak memiliki wewenang menyesuaikan poin untuk karyawan ini (karyawan bukan bawahan struktural dan belum memiliki tugas tercatat pada proyek yang Anda pimpin pada bulan ini).',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const isPeriodClosed = Number(closingCount || 0) > 0;
    const [monthlyBonusBudget, hinderingBlockers, monthLedgerEntries, records, allProjects] =
      await Promise.all([
        this.computeMonthlyBonusBudget(scope, targetUserId, periodMonth, pointCfg),
        allowedModes.includes('BLOCKER_IMPACT_COMPENSATION')
          ? this.loadHinderingBlockersForUserMonth(targetUserId, periodMonth)
          : Promise.resolve([]),
        (this.prisma as any).pointLedgerEntry?.findMany
          ? (this.prisma as any).pointLedgerEntry.findMany({
              where: { userId: targetUserId, periodMonth },
              orderBy: [{ workDate: 'desc' }, { createdAt: 'desc' }],
            })
          : Promise.resolve([]),
        allowedModes.includes('TASK_WEIGHT_OR_CLAIM_REVISION') ||
        allowedModes.includes('TASK_QUALITY_ADJUSTMENT')
          ? (this.prisma as any).dailyAccountabilityRecord?.findMany
            ? (this.prisma as any).dailyAccountabilityRecord.findMany({
                where: {
                  userId: targetUserId,
                  workDate: { gte: firstDate, lte: lastDate },
                },
                include: {
                  commitments: {
                    orderBy: { sequenceNo: 'asc' },
                    include: { evidences: { select: { id: true } } },
                  },
                  additionalWorks: {
                    orderBy: { createdAt: 'asc' },
                    include: { evidences: { select: { id: true } } },
                  },
                  overtimeReports: {
                    orderBy: { createdAt: 'asc' },
                    include: { evidences: { select: { id: true } } },
                  },
                },
                orderBy: { workDate: 'desc' },
              })
            : Promise.resolve([])
          : Promise.resolve([]),
        scope.isDirector && (this.prisma as any).projectAuthorityMapping?.findMany
          ? (this.prisma as any).projectAuthorityMapping.findMany({
              where: {
                effectiveDate: { lte: lastDate },
                OR: [{ endDate: null }, { endDate: { gte: firstDate } }],
              },
              select: { projectCode: true, projectName: true },
            })
          : Promise.resolve([]),
      ]);

    const earnedPointsByTaskKey = new Map<string, number>();
    const reversedEntryIds = new Set<string>();
    for (const le of monthLedgerEntries || []) {
      if (le.reversedEntryId && le.status === PointLedgerStatus.APPROVED) {
        reversedEntryIds.add(le.reversedEntryId);
      }
      if (le.status === PointLedgerStatus.APPROVED && le.sourceEntityType && le.sourceEntityId) {
        const key = `${le.sourceEntityType}:${le.sourceEntityId}`;
        earnedPointsByTaskKey.set(
          key,
          (earnedPointsByTaskKey.get(key) || 0) + Number(le.pointsDelta || 0),
        );
      }
    }

    const approvedTasks: Array<{
      entityType: 'commitments' | 'additional_works' | 'overtime_reports';
      entityId: string;
      workDate: string;
      title: string;
      outcome: string | null;
      currentWeight: WorkWeight;
      priorityLevel: string;
      hasTimeBonusClaim: boolean;
      timeBonusType: 'OVERTIME' | 'HOLIDAY' | null;
      timeBonusApprovalStatus: string | null;
      totalEarnedPointsForTask: number;
      evidencesCount: number;
    }> = [];

    const isSettledStatus = (s?: string | null) =>
      s === 'APPROVED' || s === 'REVISED' || s === 'REJECTED';

    for (const rec of records || []) {
      const wd = toIsoDateOnly(rec.workDate);
      for (const c of rec.commitments || []) {
        if (!isSettledStatus(c.weightApprovalStatus) && !isSettledStatus(c.holidayApprovalStatus)) {
          continue;
        }
        approvedTasks.push({
          entityType: 'commitments',
          entityId: c.id,
          workDate: wd,
          title: c.taskText,
          outcome: c.outcome || null,
          currentWeight: (c.approvedWeight || c.weight || WorkWeight.MEDIUM) as WorkWeight,
          priorityLevel: c.priorityLevel || 'NORMAL',
          hasTimeBonusClaim: Boolean(c.isHolidayWorkClaim || c.isOvertimeClaim),
          timeBonusType: c.isHolidayWorkClaim ? 'HOLIDAY' : c.isOvertimeClaim ? 'OVERTIME' : null,
          timeBonusApprovalStatus: c.isHolidayWorkClaim
            ? c.holidayApprovalStatus || null
            : c.overtimeApprovalStatus || null,
          totalEarnedPointsForTask: Math.max(
            0,
            earnedPointsByTaskKey.get(`commitments:${c.id}`) || 0,
          ),
          evidencesCount: Array.isArray(c.evidences) ? c.evidences.length : 0,
        });
      }
      for (const aw of rec.additionalWorks || []) {
        if (!isSettledStatus(aw.weightApprovalStatus) && !isSettledStatus(aw.holidayApprovalStatus)) {
          continue;
        }
        approvedTasks.push({
          entityType: 'additional_works',
          entityId: aw.id,
          workDate: wd,
          title: aw.taskText,
          outcome: aw.outcome || null,
          currentWeight: (aw.approvedWeight || aw.weight || WorkWeight.MEDIUM) as WorkWeight,
          priorityLevel: aw.priorityLevel || 'NORMAL',
          hasTimeBonusClaim: Boolean(aw.isHolidayWorkClaim || aw.isOvertimeClaim),
          timeBonusType: aw.isHolidayWorkClaim ? 'HOLIDAY' : aw.isOvertimeClaim ? 'OVERTIME' : null,
          timeBonusApprovalStatus: aw.isHolidayWorkClaim
            ? aw.holidayApprovalStatus || null
            : aw.overtimeApprovalStatus || null,
          totalEarnedPointsForTask: Math.max(
            0,
            earnedPointsByTaskKey.get(`additional_works:${aw.id}`) || 0,
          ),
          evidencesCount: Array.isArray(aw.evidences) ? aw.evidences.length : 0,
        });
      }
      for (const ot of rec.overtimeReports || []) {
        if (!isSettledStatus(ot.weightApprovalStatus) && !isSettledStatus(ot.overtimeApprovalStatus)) {
          continue;
        }
        approvedTasks.push({
          entityType: 'overtime_reports',
          entityId: ot.id,
          workDate: wd,
          title: ot.taskText,
          outcome: ot.outcome || null,
          currentWeight: (ot.approvedWeight || ot.weight || WorkWeight.MEDIUM) as WorkWeight,
          priorityLevel: ot.priorityLevel || 'NORMAL',
          hasTimeBonusClaim: ot.overtimeApprovalStatus !== 'NOT_REQUIRED',
          timeBonusType: ot.overtimeApprovalStatus !== 'NOT_REQUIRED' ? 'OVERTIME' : null,
          timeBonusApprovalStatus: ot.overtimeApprovalStatus || null,
          totalEarnedPointsForTask: Math.max(
            0,
            earnedPointsByTaskKey.get(`overtime_reports:${ot.id}`) || 0,
          ),
          evidencesCount: Array.isArray(ot.evidences) ? ot.evidences.length : 0,
        });
      }
    }

    const reversibleEntries = allowedModes.includes('REVERSAL_WRONG_ENTRY')
      ? (monthLedgerEntries || [])
          .filter((le: any) => {
            if (le.status !== PointLedgerStatus.APPROVED) return false;
            if (le.sourceType === PointSourceType.CORRECTION_REVERSAL) return false;
            if (reversedEntryIds.has(le.id)) return false;
            if (scope.isHrga && !scope.isDirector) {
              return le.sourceType === PointSourceType.PENALTY_NOSUB;
            }
            return true;
          })
          .map((le: any) => ({
            entryId: le.id,
            workDate: toIsoDateOnly(le.workDate),
            sourceType: le.sourceType,
            pointsDelta: Number(le.pointsDelta || 0),
            reasonCategory: le.reasonCategory,
            reasonNote: le.reasonNote,
            projectCode: le.projectCode || null,
            alreadyReversed: false,
          }))
      : [];

    const effectiveLedProjects = scope.isDirector
      ? Array.from(
          new Map(
            [...scope.ledProjects, ...(allProjects || [])].map((p: any) => [
              p.projectCode,
              { projectCode: p.projectCode, projectName: p.projectName || p.projectCode },
            ]),
          ).values(),
        )
      : eligibleLedProjectsForTarget.map((p) => ({
          projectCode: p.projectCode,
          projectName: p.projectName,
        }));

    return {
      targetUser: {
        userId: targetUserId,
        fullName: targetOrg.user?.fullName || 'Karyawan',
        jobTitle: targetOrg.jobTitle || 'Karyawan',
        division: targetOrg.function || 'Engineering',
        divisionLabel: formatCanonicalDivisionLabel(targetOrg.function || 'Engineering'),
      },
      periodMonth,
      isPeriodClosed,
      currentOpenPeriodMonth,
      allowedModes,
      roleMaxSingleBonus: this.resolveSingleBonusCap(scope, 'PERFORMANCE_SCALE_BONUS'),
      pmMaxSingleBonus: this.resolveSingleBonusCap(scope, 'PROJECT_CONTRIBUTION'),
      monthlyBonusBudget,
      basePoints: pointCfg.basePoints,
      priorityBonusLowMedium: Number(pointCfg.priorityBonusLowMedium ?? 5),
      priorityBonusHighVeryHigh: Number(pointCfg.priorityBonusHighVeryHigh ?? 10),
      overtimeBonusPoints: Number(pointCfg.overtimeBonusPoints ?? 5),
      holidayWorkBonusPoints: Number(pointCfg.holidayWorkBonusPoints ?? 5),
      approvedTasks,
      hinderingBlockers,
      reversibleEntries,
      ledProjects: effectiveLedProjects,
    };
  }

  /**
   * Butir 2.14: Penyesuaian Poin Terikat Objek Nyata & Skala Performa Baku (4 Jenis / 6 Mode).
   * - Jenis 1A (`TASK_WEIGHT_OR_CLAIM_REVISION`): revisi bobot/klaim waktu tugas yang sudah disetujui (selisih otomatis).
   * - Jenis 1B (`TASK_QUALITY_ADJUSTMENT`): penyesuaian kualitas hasil pada tugas tertentu (kelipatan 5, potongan <= total poin tugas).
   * - Jenis 2A (`PERFORMANCE_SCALE_BONUS`) & 2B (`PROJECT_CONTRIBUTION`): terkunci positif (+), skala baku kelipatan 5, batas akumulasi bulanan.
   * - Jenis 3 (`BLOCKER_IMPACT_COMPENSATION`): terkunci positif (+), wajib tiket Blocker penghambat nyata, anti-dobel 1x/tiket/bulan.
   * - Jenis 4 (`REVERSAL_WRONG_ENTRY`): pembatalan catatan poin keliru otomatis 1:1 (HRGA khusus PENALTY_NOSUB).
   */
  async createManualPointAdjustment(
    actorUserId: string,
    dto: CreateManualPointAdjustmentDto,
    auditMeta?: { ipAddress?: string; userAgent?: string },
  ) {
    if (dto.targetUserId === actorUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Anda tidak diperbolehkan memberikan penyesuaian poin untuk diri sendiri.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const trimmedNote = (dto.reasonNote || '').trim();
    if (trimmedNote.length < 15) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Catatan alasan penyesuaian poin minimal 15 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const mode: PointAdjustmentMode =
      dto.adjustmentMode ||
      (dto.adjustmentType === 'PROJECT_CONTRIBUTION'
        ? 'PROJECT_CONTRIBUTION'
        : 'PERFORMANCE_SCALE_BONUS');

    const scope = await this.resolveActorScope(actorUserId);
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const todayDate = new Date(todayStr);
    const pointCfg = await this.targetCalculator.resolvePointPolicy(todayDate);
    const effectiveStartDate = String(pointCfg?.pointsEffectiveStartDate || '2026-12-16');

    const requestedWorkDate = (dto.workDate || todayStr).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedWorkDate)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tanggal kejadian harus berformat YYYY-MM-DD.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    if (requestedWorkDate > todayStr) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tanggal kejadian penyesuaian poin tidak boleh melebihi hari ini (tanggal masa depan ditolak).',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    if (requestedWorkDate < effectiveStartDate && mode !== 'REVERSAL_WRONG_ENTRY') {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Tanggal kejadian tidak boleh lebih awal dari tanggal mulai berlaku Sistem Poin (${effectiveStartDate}).`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    // HRGA non-Direktur hanya diizinkan melakukan Jenis 4 (REVERSAL_WRONG_ENTRY) khusus PENALTY_NOSUB
    if (scope.isHrga && !scope.isDirector && mode !== 'REVERSAL_WRONG_ENTRY') {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message:
          'HRGA hanya dapat melakukan Pembatalan Pengurangan Kepatuhan (No Submission), bukan mengatur poin teknis tugas atau bonus performa.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const targetOrg = (this.prisma as any).organizationalAssignment?.findFirst
      ? await (this.prisma as any).organizationalAssignment.findFirst({
          where: {
            userId: dto.targetUserId,
            effectiveDate: { lte: new Date(requestedWorkDate) },
            OR: [{ endDate: null }, { endDate: { gte: new Date(requestedWorkDate) } }],
          },
          orderBy: { effectiveDate: 'desc' },
          include: { user: { select: { id: true, fullName: true } } },
        })
      : null;

    if (!targetOrg) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Karyawan target penyesuaian poin tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const targetFullName = targetOrg.user?.fullName || 'karyawan';
    const targetPeriodMonth = requestedWorkDate.slice(0, 7);
    const currentOpenPeriodMonth = todayStr.slice(0, 7);
    const isTargetPeriodClosed = (this.prisma as any).monthlyPointClosing?.count
      ? (await (this.prisma as any).monthlyPointClosing.count({
          where: { periodMonth: targetPeriodMonth },
        })) > 0
      : false;

    const now = this.clockService.now();
    const inManagerScope = this.isTargetInManagerScope(scope, dto.targetUserId, targetOrg.function);

    const assertMultipleOfFive = (val: number) => {
      if (!Number.isInteger(val) || val === 0 || val % 5 !== 0) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Nilai skala penyesuaian poin wajib berupa kelipatan 5 (bukan 0).',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    };

    const sendAdjustmentAuditAndNotif = async (params: {
      actionCode: string;
      relatedEntityId: string;
      pointsDelta: number;
      titleLabel: string;
      objectDetail: string;
      workDateUsed: string;
      extraAudit?: Record<string, any>;
    }) => {
      if ((this.prisma as any).auditLog?.create) {
        await (this.prisma as any).auditLog.create({
          data: {
            actorUserId,
            actionCode: params.actionCode,
            relatedEntityType: 'point_ledger_entries',
            relatedEntityId: params.relatedEntityId,
            valueAfter: {
              targetUserId: dto.targetUserId,
              adjustmentMode: mode,
              workDate: params.workDateUsed,
              pointsDelta: params.pointsDelta,
              objectDetail: params.objectDetail,
              reasonNote: trimmedNote,
              ...(params.extraAudit || {}),
            },
            ipAddress: auditMeta?.ipAddress || null,
            userAgent: auditMeta?.userAgent || null,
          },
        });
      }
      if ((this.prisma as any).notification?.create) {
        try {
          const sign =
            params.pointsDelta > 0 ? `+${params.pointsDelta}` : `${params.pointsDelta}`;
          await (this.prisma as any).notification.create({
            data: {
              recipientUserId: dto.targetUserId,
              triggerType: 'POINT_MANUAL_ADJUSTMENT_RECORDED',
              channel: NotificationChannel.IN_APP_CENTER,
              title: `${params.titleLabel} (${sign} Poin)`,
              message: `Tercatat ${params.titleLabel} sebesar ${sign} poin. Dasar objek: ${params.objectDetail}. Alasan: "${trimmedNote}". Anda memiliki hak klarifikasi dalam 2 hari kerja melalui halaman Rapor Poin Saya.`,
              actionUrl: '/points/me',
              relatedEntityType: 'point_ledger_entries',
              relatedEntityId: params.relatedEntityId,
              status: NotificationStatus.SENT,
              sentAt: now,
            },
          });
        } catch {
          // Jangan gagalkan respons utama
        }
      }
    };

    // ===== JENIS 1A: REVISI BOBOT / KLAIM WAKTU PADA TUGAS YANG SUDAH DISETUJUI =====
    if (mode === 'TASK_WEIGHT_OR_CLAIM_REVISION') {
      if (!scope.canManualAdjust || !inManagerScope) {
        throw new AppException({
          code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
          message: 'Anda hanya dapat merevisi bobot/klaim tugas milik bawahan atau anggota divisi Anda.',
          statusCode: HttpStatus.FORBIDDEN,
        });
      }
      if (!dto.sourceEntityType || !dto.sourceEntityId) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Wajib memilih 1 tugas nyata yang akan direvisi bobot atau klaim waktunya.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (!dto.revisedWeight && !dto.timeBonusDecision) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Pilih minimal satu perubahan (Bobot Baru atau Keputusan Klaim Lembur/Tanggal Merah).',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const taskObj = await this.loadOwnedTaskForAdjustment(
        dto.targetUserId,
        dto.sourceEntityType,
        dto.sourceEntityId,
      );

      const recResult = await this.pointLedgerEngine.reconcilePostApprovalTaskRevision({
        entityType: dto.sourceEntityType,
        entityId: dto.sourceEntityId,
        reviewerUserId: actorUserId,
        revisedWeight: dto.revisedWeight,
        timeBonusDecision: dto.timeBonusDecision,
        reasonNote: trimmedNote,
      });

      // Fase 4: Perbarui akurasi AI bila atasan merevisi bobot tugas (termasuk tugas yang sebelumnya sah otomatis AI)
      if (dto.revisedWeight && this.aiWeightService) {
        await this.aiWeightService
          .recordManagerFinalDecision({
            entityType: dto.sourceEntityType,
            entityId: dto.sourceEntityId,
            managerFinalWeight: dto.revisedWeight,
          })
          .catch(() => undefined);
      }

      // Fase 4: Opsional simpan tugas yang direvisi ke Daftar Contoh Acuan Divisi (anti-duplikat per sourceTaskId)
      let savedExampleId: string | null = null;
      if (
        dto.revisedWeight &&
        dto.saveAsDivisionExample === true &&
        (this.prisma as any).workWeightExample?.create
      ) {
        try {
          const existingEx = (this.prisma as any).workWeightExample.findFirst
            ? await (this.prisma as any).workWeightExample.findFirst({
                where: { sourceTaskId: dto.sourceEntityId },
                select: { id: true },
              })
            : null;
          if (!existingEx) {
            const createdEx = await (this.prisma as any).workWeightExample.create({
              data: {
                function: (targetOrg.function || CanonicalFunction.Engineering) as CanonicalFunction,
                roleTitleScope: targetOrg.jobTitle || null,
                weight: dto.revisedWeight,
                exampleText: String(taskObj.title || '').trim().slice(0, 500),
                hintNote: `Disimpan dari revisi atasan: ${trimmedNote}`,
                sortOrder: 50,
                isActive: true,
                isSystemDefault: false,
                sourceTaskId: dto.sourceEntityId,
                createdByUserId: actorUserId,
                updatedByUserId: actorUserId,
              },
              select: { id: true },
            });
            savedExampleId = createdEx?.id || null;
          }
        } catch {
          // Jangan gagalkan revisi poin bila contoh sudah tersimpan
        }
      }

      await sendAdjustmentAuditAndNotif({
        actionCode: 'POINT_TASK_REVISION_ADJUSTED',
        relatedEntityId: dto.sourceEntityId,
        pointsDelta: recResult.netDelta,
        titleLabel: 'Revisi Bobot / Klaim Tugas',
        objectDetail: `Tugas "${taskObj.title.slice(0, 100)}" (${taskObj.workDate})`,
        workDateUsed: taskObj.workDate,
        extraAudit: {
          sourceEntityType: dto.sourceEntityType,
          sourceEntityId: dto.sourceEntityId,
          revisedWeight: dto.revisedWeight || null,
          timeBonusDecision: dto.timeBonusDecision || null,
          beforeNet: recResult.beforeNet,
          afterNet: recResult.afterNet,
          savedExampleId,
        },
      });

      const sign = recResult.netDelta >= 0 ? `+${recResult.netDelta}` : `${recResult.netDelta}`;
      return {
        adjustmentMode: mode,
        reconciliation: recResult,
        savedExampleId,
        message: `Revisi bobot/klaim tugas "${taskObj.title.slice(0, 80)}" untuk ${targetFullName} berhasil dicatat (selisih ${sign} poin).`,
      };
    }

    // ===== JENIS 1B: PENYESUAIAN KUALITAS HASIL PADA TUGAS TERTENTU =====
    if (mode === 'TASK_QUALITY_ADJUSTMENT') {
      if (!scope.canManualAdjust || !inManagerScope) {
        throw new AppException({
          code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
          message: 'Anda hanya dapat menyesuaikan kualitas hasil tugas milik bawahan atau anggota divisi Anda.',
          statusCode: HttpStatus.FORBIDDEN,
        });
      }
      if (!dto.sourceEntityType || !dto.sourceEntityId) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Wajib memilih 1 tugas nyata yang akan disesuaikan kualitas hasilnya.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const delta = Number(dto.pointsDelta ?? 0);
      assertMultipleOfFive(delta);
      if (delta > 15) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Penambahan kualitas hasil pada 1 tugas maksimal +15 poin (+5 / +10 / +15).',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const taskObj = await this.loadOwnedTaskForAdjustment(
        dto.targetUserId,
        dto.sourceEntityType,
        dto.sourceEntityId,
      );

      if (delta < 0) {
        const taskEntries = (this.prisma as any).pointLedgerEntry?.findMany
          ? await (this.prisma as any).pointLedgerEntry.findMany({
              where: {
                userId: dto.targetUserId,
                sourceEntityType: dto.sourceEntityType,
                sourceEntityId: dto.sourceEntityId,
                status: PointLedgerStatus.APPROVED,
              },
              select: { pointsDelta: true },
            })
          : [];
        const earnedForTask = Math.max(
          0,
          (taskEntries || []).reduce((acc: number, e: any) => acc + Number(e?.pointsDelta || 0), 0),
        );
        if (Math.abs(delta) > earnedForTask) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Pengurangan kualitas tugas (${delta} poin) tidak boleh melebihi total poin yang diterima dari tugas tersebut (${earnedForTask} poin).`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }

      const taskMonth = taskObj.workDate.slice(0, 7);
      const taskMonthClosed = (this.prisma as any).monthlyPointClosing?.count
        ? (await (this.prisma as any).monthlyPointClosing.count({
            where: { periodMonth: taskMonth },
          })) > 0
        : false;

      const entry = await this.pointLedgerEngine.recordLedgerEntryIdempotent(this.prisma, {
        userId: dto.targetUserId,
        workDateStr: taskMonthClosed ? todayStr : taskObj.workDate,
        ...(taskMonthClosed ? { periodMonthOverride: currentOpenPeriodMonth } : {}),
        sourceType: PointSourceType.MANUAL_ADJUSTMENT,
        sourceEntityType: dto.sourceEntityType,
        sourceEntityId: dto.sourceEntityId,
        idempotencyKey: `task-quality:${actorUserId}:${dto.sourceEntityId}:${now.getTime()}`,
        pointsDelta: delta,
        status: PointLedgerStatus.APPROVED,
        projectCode: taskObj.projectCode || null,
        reasonCategory: 'TASK_QUALITY_ADJUSTMENT',
        reasonNote: `Penyesuaian Kualitas Tugas "${taskObj.title.slice(0, 100)}" (${taskObj.workDate}${taskMonthClosed ? ' · dicatat pada bulan berjalan pasca-Tutup Buku' : ''}): ${trimmedNote}`,
        actorUserId,
        approvedByUserId: actorUserId,
        approvedAt: now,
      });

      await sendAdjustmentAuditAndNotif({
        actionCode: 'POINT_TASK_QUALITY_ADJUSTED',
        relatedEntityId: entry?.id || dto.sourceEntityId,
        pointsDelta: delta,
        titleLabel: 'Penyesuaian Kualitas Hasil Tugas',
        objectDetail: `Tugas "${taskObj.title.slice(0, 100)}" (${taskObj.workDate})`,
        workDateUsed: taskObj.workDate,
        extraAudit: {
          sourceEntityType: dto.sourceEntityType,
          sourceEntityId: dto.sourceEntityId,
        },
      });

      return {
        adjustmentMode: mode,
        entry,
        message: `Penyesuaian kualitas tugas (${delta > 0 ? '+' : ''}${delta} poin) untuk ${targetFullName} berhasil dicatat permanen.`,
      };
    }

    // ===== JENIS 2A & 2B: SKALA PERFORMA & KONTRIBUSI PROYEK (TERKUNCI POSITIF +) =====
    if (mode === 'PERFORMANCE_SCALE_BONUS' || mode === 'PROJECT_CONTRIBUTION') {
      if (isTargetPeriodClosed) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: `Periode ${targetPeriodMonth} sudah dikunci (Tutup Buku). Penambahan poin skala performa / kontribusi proyek tidak dapat ditambahkan mundur ke bulan terkunci.`,
          statusCode: HttpStatus.CONFLICT,
        });
      }
      const delta = Number(dto.pointsDelta ?? 0);
      if (delta <= 0) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Penambahan poin Skala Performa dan Kontribusi Proyek terkunci bernilai positif (+). Pengurangan poin hanya melalui revisi kualitas tugas nyata, pembatalan catatan keliru, atau pelanggaran resmi.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      assertMultipleOfFive(delta);

      let resolvedProjectCode: string | null = (dto.projectCode || '').trim() || null;
      if (mode === 'PROJECT_CONTRIBUTION') {
        if (!scope.canProjectAdjust) {
          throw new AppException({
            code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
            message:
              'Hanya Project Manager proyek aktif atau Direktur yang dapat memberikan Apresiasi Kontribusi Proyek.',
            statusCode: HttpStatus.FORBIDDEN,
          });
        }
        if (!resolvedProjectCode) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Kode proyek aktif wajib dipilih untuk Apresiasi Kontribusi Proyek.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        if (
          !scope.isDirector &&
          !scope.ledProjects.some((p) => p.projectCode === resolvedProjectCode)
        ) {
          throw new AppException({
            code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
            message:
              'Anda hanya dapat memberikan apresiasi kontribusi untuk proyek aktif yang Anda pimpin.',
            statusCode: HttpStatus.FORBIDDEN,
          });
        }
        if (!scope.isDirector) {
          const targetProjectContrib = await this.loadProjectContributionsForMonth(
            [resolvedProjectCode],
            targetPeriodMonth,
            dto.targetUserId,
          );
          if (!targetProjectContrib.has(dto.targetUserId)) {
            throw new AppException({
              code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
              message: `Karyawan ini belum memiliki tugas tercatat pada proyek ${resolvedProjectCode} di bulan ${targetPeriodMonth}, sehingga belum dapat menerima Apresiasi Kontribusi Proyek.`,
              statusCode: HttpStatus.FORBIDDEN,
            });
          }
        }
      } else {
        if (!scope.canManualAdjust || !inManagerScope) {
          throw new AppException({
            code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
            message:
              'Anda hanya dapat memberikan penambahan poin skala performa kepada bawahan atau anggota divisi Anda sendiri.',
            statusCode: HttpStatus.FORBIDDEN,
          });
        }
      }

      const singleCap = this.resolveSingleBonusCap(scope, mode);
      if (singleCap !== null && delta > singleCap) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Batas maksimal 1 kali pemberian untuk peran Anda adalah +${singleCap} poin. Nilai di atas batas memerlukan wewenang lebih tinggi.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const budget = await this.computeMonthlyBonusBudget(
        scope,
        dto.targetUserId,
        targetPeriodMonth,
        pointCfg,
      );
      if (budget.cap !== null && budget.usedThisMonth + delta > budget.cap) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Melebihi batas akumulasi bulanan (+${budget.cap} poin/bulan untuk karyawan ini). Terpakai: +${budget.usedThisMonth} poin, tersisa: +${budget.remaining} poin.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const sourceType =
        mode === 'PROJECT_CONTRIBUTION'
          ? PointSourceType.PROJECT_CONTRIBUTION
          : PointSourceType.MANUAL_ADJUSTMENT;
      const sourceEntityType =
        mode === 'PROJECT_CONTRIBUTION' || resolvedProjectCode
          ? 'projects'
          : 'performance_reviews';
      const reasonCategory =
        mode === 'PROJECT_CONTRIBUTION' ? 'PROJECT_CONTRIBUTION' : 'PERFORMANCE_SCALE_BONUS';

      const entry = await this.pointLedgerEngine.recordLedgerEntryIdempotent(this.prisma, {
        userId: dto.targetUserId,
        workDateStr: requestedWorkDate,
        sourceType,
        sourceEntityType,
        sourceEntityId: dto.targetUserId,
        idempotencyKey: `scale-bonus:${mode}:${actorUserId}:${dto.targetUserId}:${now.getTime()}`,
        pointsDelta: delta,
        status: PointLedgerStatus.APPROVED,
        projectCode: resolvedProjectCode,
        reasonCategory,
        reasonNote: trimmedNote,
        actorUserId,
        approvedByUserId: actorUserId,
        approvedAt: now,
      });

      await sendAdjustmentAuditAndNotif({
        actionCode:
          mode === 'PROJECT_CONTRIBUTION'
            ? 'POINT_PROJECT_CONTRIBUTION_ADJUSTED'
            : 'POINT_PERFORMANCE_SCALE_ADJUSTED',
        relatedEntityId: entry?.id || dto.targetUserId,
        pointsDelta: delta,
        titleLabel:
          mode === 'PROJECT_CONTRIBUTION'
            ? `Apresiasi Kontribusi Proyek ${resolvedProjectCode}`
            : 'Penambahan Poin Skala Performa',
        objectDetail:
          mode === 'PROJECT_CONTRIBUTION'
            ? `Proyek Aktif ${resolvedProjectCode}`
            : resolvedProjectCode
              ? `Evaluasi Performa (Proyek ${resolvedProjectCode})`
              : `Evaluasi Performa Bulan ${targetPeriodMonth}`,
        workDateUsed: requestedWorkDate,
        extraAudit: { projectCode: resolvedProjectCode },
      });

      return {
        adjustmentMode: mode,
        entry,
        message: `Penyesuaian poin (+${delta} poin) untuk ${targetFullName} berhasil dicatat permanen.`,
      };
    }

    // ===== JENIS 3: KOMPENSASI HAMBATAN BLOCKER DI LUAR KENDALI (TERKUNCI +, ANTI-DOBEL) =====
    if (mode === 'BLOCKER_IMPACT_COMPENSATION') {
      if (!scope.canManualAdjust || !inManagerScope) {
        throw new AppException({
          code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
          message:
            'Anda hanya dapat memberikan kompensasi hambatan Blocker kepada bawahan atau anggota divisi Anda sendiri.',
          statusCode: HttpStatus.FORBIDDEN,
        });
      }
      if (isTargetPeriodClosed) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: `Periode ${targetPeriodMonth} sudah dikunci (Tutup Buku). Kompensasi hambatan Blocker tidak dapat ditambahkan mundur ke bulan terkunci.`,
          statusCode: HttpStatus.CONFLICT,
        });
      }
      const delta = Number(dto.pointsDelta ?? 0);
      if (delta <= 0) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Kompensasi hambatan Blocker terkunci bernilai positif (+).',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      assertMultipleOfFive(delta);

      const singleCap = this.resolveSingleBonusCap(scope, mode);
      if (singleCap !== null && delta > singleCap) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Batas maksimal 1 kali kompensasi Blocker untuk peran Anda adalah +${singleCap} poin.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const blockerId = (dto.blockerId || '').trim();
      if (!blockerId) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Wajib memilih 1 tiket Blocker nyata yang menahan pekerjaan karyawan bulan ini.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const hinderingList = await this.loadHinderingBlockersForUserMonth(
        dto.targetUserId,
        targetPeriodMonth,
      );
      const matchedBlocker = hinderingList.find((b) => b.blockerId === blockerId);
      if (!matchedBlocker) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Tiket Blocker yang dipilih tidak tercatat sebagai penghambat tugas karyawan tersebut pada bulan ini.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (matchedBlocker.alreadyCompensated) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: `Tiket ${matchedBlocker.blockerCode} sudah pernah dikompensasi untuk ${targetFullName} pada bulan ${targetPeriodMonth} (maks. 1x per tiket per bulan).`,
          statusCode: HttpStatus.CONFLICT,
        });
      }

      const budget = await this.computeMonthlyBonusBudget(
        scope,
        dto.targetUserId,
        targetPeriodMonth,
        pointCfg,
      );
      if (budget.cap !== null && budget.usedThisMonth + delta > budget.cap) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Melebihi batas akumulasi bulanan (+${budget.cap} poin/bulan untuk karyawan ini). Terpakai: +${budget.usedThisMonth} poin, tersisa: +${budget.remaining} poin.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const entry = await this.pointLedgerEngine.recordLedgerEntryIdempotent(this.prisma, {
        userId: dto.targetUserId,
        workDateStr: requestedWorkDate,
        sourceType: PointSourceType.MANUAL_ADJUSTMENT,
        sourceEntityType: 'blocker_tickets',
        sourceEntityId: blockerId,
        idempotencyKey: `blocker-comp:${dto.targetUserId}:${blockerId}:${targetPeriodMonth}`,
        pointsDelta: delta,
        status: PointLedgerStatus.APPROVED,
        projectCode: null,
        reasonCategory: 'BLOCKER_IMPACT_COMPENSATION',
        reasonNote: `Kompensasi Hambatan ${matchedBlocker.blockerCode} ("${matchedBlocker.title.slice(0, 80)}"): ${trimmedNote}`,
        actorUserId,
        approvedByUserId: actorUserId,
        approvedAt: now,
      });

      await sendAdjustmentAuditAndNotif({
        actionCode: 'POINT_BLOCKER_COMPENSATION_ADJUSTED',
        relatedEntityId: entry?.id || blockerId,
        pointsDelta: delta,
        titleLabel: `Kompensasi Hambatan ${matchedBlocker.blockerCode}`,
        objectDetail: `Tiket Blocker ${matchedBlocker.blockerCode} — ${matchedBlocker.title}`,
        workDateUsed: requestedWorkDate,
        extraAudit: { blockerId, blockerCode: matchedBlocker.blockerCode },
      });

      return {
        adjustmentMode: mode,
        entry,
        message: `Kompensasi hambatan ${matchedBlocker.blockerCode} (+${delta} poin) untuk ${targetFullName} berhasil dicatat permanen.`,
      };
    }

    // ===== JENIS 4: PEMBATALAN CATATAN POIN / PENGURANGAN YANG KELIRU (OTOMATIS 1:1) =====
    if (mode === 'REVERSAL_WRONG_ENTRY') {
      const canReverseAny =
        scope.isDirector || (scope.isHead && scope.functionName === targetOrg.function);
      const canReverseComplianceOnly = scope.isHrga && !scope.isDirector;
      if (!canReverseAny && !canReverseComplianceOnly) {
        throw new AppException({
          code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
          message:
            'Pembatalan catatan poin hanya dapat dilakukan oleh Head Divisi, Direktur, atau HRGA (khusus pengurangan kepatuhan No Submission).',
          statusCode: HttpStatus.FORBIDDEN,
        });
      }

      const targetEntryId = (dto.targetLedgerEntryId || '').trim();
      if (!targetEntryId) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Wajib memilih 1 catatan poin nyata yang akan dibatalkan.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const targetEntry = (this.prisma as any).pointLedgerEntry?.findUnique
        ? await (this.prisma as any).pointLedgerEntry.findUnique({
            where: { id: targetEntryId },
          })
        : null;
      if (!targetEntry || targetEntry.userId !== dto.targetUserId) {
        throw new AppException({
          code: ErrorCode.RESOURCE_NOT_FOUND,
          message: 'Catatan poin yang dipilih tidak ditemukan pada akun karyawan ini.',
          statusCode: HttpStatus.NOT_FOUND,
        });
      }
      if (targetEntry.status !== PointLedgerStatus.APPROVED) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: 'Catatan poin ini sudah tidak berstatus disetujui atau sudah pernah dibatalkan sebelumnya.',
          statusCode: HttpStatus.CONFLICT,
        });
      }
      if (targetEntry.sourceType === PointSourceType.CORRECTION_REVERSAL) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Entri pembatalan/koreksi tidak dapat dibatalkan ulang secara berantai.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (
        canReverseComplianceOnly &&
        targetEntry.sourceType !== PointSourceType.PENALTY_NOSUB
      ) {
        throw new AppException({
          code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
          message:
            'HRGA hanya berwenang membatalkan pengurangan kepatuhan (No Submission / Tidak Mengisi Laporan), bukan catatan poin teknis tugas.',
          statusCode: HttpStatus.FORBIDDEN,
        });
      }

      // Cek anti-pembatalan ganda (termasuk pasca-Tutup Buku)
      if ((this.prisma as any).pointLedgerEntry?.findFirst) {
        const dupRev = await (this.prisma as any).pointLedgerEntry.findFirst({
          where: {
            reversedEntryId: targetEntry.id,
            status: PointLedgerStatus.APPROVED,
          },
          select: { id: true },
        });
        if (dupRev) {
          throw new AppException({
            code: ErrorCode.RESOURCE_CONFLICT,
            message: 'Catatan poin ini sudah pernah dibatalkan sebelumnya (anti-pembatalan ganda).',
            statusCode: HttpStatus.CONFLICT,
          });
        }
      }

      const reversalDelta = -Number(targetEntry.pointsDelta || 0);
      const revResult = await this.pointLedgerEngine.reverseLedgerEntrySafely(
        this.prisma,
        targetEntry,
        actorUserId,
        'REVERSAL_WRONG_ENTRY',
        trimmedNote,
      );

      await sendAdjustmentAuditAndNotif({
        actionCode: 'POINT_ENTRY_REVERSED',
        relatedEntityId: revResult?.id || targetEntry.id,
        pointsDelta: reversalDelta,
        titleLabel: 'Pembatalan Catatan Poin Keliru',
        objectDetail: `Catatan poin tanggal ${toIsoDateOnly(targetEntry.workDate)} (${targetEntry.pointsDelta > 0 ? '+' : ''}${targetEntry.pointsDelta} poin: "${String(targetEntry.reasonNote || '').slice(0, 90)}")`,
        workDateUsed: toIsoDateOnly(targetEntry.workDate),
        extraAudit: { reversedEntryId: targetEntry.id },
      });

      return {
        adjustmentMode: mode,
        entry: revResult,
        reversalDelta,
        message: `Catatan poin berhasil dibatalkan (selisih otomatis ${reversalDelta > 0 ? '+' : ''}${reversalDelta} poin) untuk ${targetFullName}.`,
      };
    }

    throw new AppException({
      code: ErrorCode.VALIDATION_FAILED,
      message: 'Jenis tujuan penyesuaian poin tidak dikenali.',
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }

  private async loadOwnedTaskForAdjustment(
    targetUserId: string,
    entityType: 'commitments' | 'additional_works' | 'overtime_reports',
    entityId: string,
  ): Promise<{ title: string; workDate: string; projectCode: string | null }> {
    if (entityType === 'commitments') {
      const c = (this.prisma as any).commitment?.findUnique
        ? await (this.prisma as any).commitment.findUnique({
            where: { id: entityId },
            include: { dailyRecord: { select: { userId: true, workDate: true, orgContextSnapshot: true } } },
          })
        : null;
      if (!c || c.dailyRecord?.userId !== targetUserId) {
        throw new AppException({
          code: ErrorCode.RESOURCE_NOT_FOUND,
          message: 'Komitmen Pagi target tidak ditemukan pada akun karyawan ini.',
          statusCode: HttpStatus.NOT_FOUND,
        });
      }
      const cMeta = (c.dailyRecord?.orgContextSnapshot as any)?.commitmentMeta?.[String(c.sequenceNo)] || {};
      return {
        title: c.taskText || 'Komitmen Pagi',
        workDate: toIsoDateOnly(c.dailyRecord.workDate),
        projectCode: cMeta.projectCode || null,
      };
    }
    if (entityType === 'additional_works') {
      const aw = (this.prisma as any).additionalWork?.findUnique
        ? await (this.prisma as any).additionalWork.findUnique({
            where: { id: entityId },
            include: { dailyRecord: { select: { userId: true, workDate: true, orgContextSnapshot: true } } },
          })
        : null;
      if (!aw || aw.dailyRecord?.userId !== targetUserId) {
        throw new AppException({
          code: ErrorCode.RESOURCE_NOT_FOUND,
          message: 'Pekerjaan Tambahan target tidak ditemukan pada akun karyawan ini.',
          statusCode: HttpStatus.NOT_FOUND,
        });
      }
      const awMeta = (aw.dailyRecord?.orgContextSnapshot as any)?.additionalWorkMeta?.[String(aw.id)] || {};
      return {
        title: aw.taskText || 'Pekerjaan Tambahan',
        workDate: toIsoDateOnly(aw.dailyRecord.workDate),
        projectCode: awMeta.projectCode || null,
      };
    }
    const ot = (this.prisma as any).overtimeReport?.findUnique
      ? await (this.prisma as any).overtimeReport.findUnique({
          where: { id: entityId },
        })
      : null;
    if (!ot || ot.userId !== targetUserId) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Laporan Lembur target tidak ditemukan pada akun karyawan ini.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }
    return {
      title: ot.taskText || 'Laporan Lembur',
      workDate: toIsoDateOnly(ot.workDate),
      projectCode: ot.projectCode || null,
    };
  }

  /**
   * Tutup Buku Akhir Bulan manual oleh HRGA, Direktur, atau System Admin.
   * Menolak penguncian (409) bila masih ada item PENDING_MANAGER_REVIEW atau PENDING_DIRECTOR_APPROVAL (K-06).
   */
  async closeMonthlyPeriod(
    actorUserId: string,
    dto: CloseMonthlyPointsDto,
    auditMeta?: { ipAddress?: string; userAgent?: string },
  ) {
    const scope = await this.resolveActorScope(actorUserId);
    if (!scope.canClosePeriod) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Hanya HRGA, Direktur, atau System Admin yang dapat menjalankan Tutup Buku Akhir Bulan.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const currentMonth = todayStr.slice(0, 7);
    const { firstDate } = getMonthDateBounds(dto.periodMonth);
    const pointCfg = await this.targetCalculator.resolvePointPolicy(firstDate);
    const { closingWorkdayN, autoClosingDate } = await this.resolveAutoClosingSchedule(
      dto.periodMonth,
      pointCfg,
    );

    if (dto.periodMonth >= currentMonth) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Periode ${dto.periodMonth} belum berakhir. Rapor bulanan dikunci otomatis pada Hari Kerja ke-${closingWorkdayN} bulan berikutnya (${autoClosingDate}).`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (todayStr < autoClosingDate) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Jadwal penguncian otomatis rapor ${dto.periodMonth} baru berjalan pada ${autoClosingDate} (Hari Kerja ke-${closingWorkdayN} bulan berikutnya). Tombol ini hanya digunakan apabila penguncian otomatis tertahan.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const existingCount = (this.prisma as any).monthlyPointClosing?.count
      ? await (this.prisma as any).monthlyPointClosing.count({
          where: { periodMonth: dto.periodMonth },
        })
      : 0;
    if (existingCount > 0) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: `Periode bulan ${dto.periodMonth} sudah dikunci (Tutup Buku) sebelumnya.`,
        statusCode: HttpStatus.CONFLICT,
      });
    }

    // K-06: Pastikan 0 item tertunda sebelum mengunci buku bulan
    const pendingCount = (this.prisma as any).pointLedgerEntry?.count
      ? await (this.prisma as any).pointLedgerEntry.count({
          where: {
            periodMonth: dto.periodMonth,
            status: {
              in: [
                PointLedgerStatus.PENDING_MANAGER_REVIEW,
                PointLedgerStatus.PENDING_DIRECTOR_APPROVAL,
              ],
            },
          },
        })
      : 0;

    if (pendingCount > 0) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: `Tutup Buku periode ${dto.periodMonth} ditahan karena masih ada ${pendingCount} item poin yang belum selesai diperiksa di halaman Pemeriksaan Poin Tim.`,
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const locked = await this.pointDailyScheduler.lockMonthlyPointPeriod(
      dto.periodMonth,
      actorUserId,
    );

    if ((this.prisma as any).auditLog?.create) {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId,
          actionCode: 'POINT_MONTHLY_PERIOD_CLOSED',
          relatedEntityType: 'monthly_point_closings',
          relatedEntityId: actorUserId,
          valueAfter: {
            periodMonth: dto.periodMonth,
            usersLocked: locked.usersLocked,
          },
          ipAddress: auditMeta?.ipAddress || null,
          userAgent: auditMeta?.userAgent || null,
        },
      });
    }

    return {
      ...locked,
      message: `Tutup Buku Poin periode ${dto.periodMonth} berhasil dikunci permanen untuk ${locked.usersLocked} karyawan.`,
    };
  }

  /**
   * Menghasilkan berkas ekspor CSV Rekap Poin & Beban Kerja Tim (urut alfabetis, tanpa peringkat adu skor).
   */
  async exportTeamPointsCsv(
    actorUserId: string,
    params?: { periodMonth?: string; division?: string; search?: string; category?: string },
  ) {
    const recap = await this.getTeamPointsRecap(actorUserId, params);
    const isPureProjectScoped =
      recap.rows.length > 0 && recap.rows.every((r: any) => Boolean(r.isProjectScopedOnly));

    if (isPureProjectScoped) {
      const pmHeaders = [
        'Nama Karyawan',
        'Jabatan',
        'Divisi',
        'Proyek',
        'Jumlah Tugas Proyek',
        'Poin Proyek (+)',
        'Tugas Low',
        'Tugas Medium',
        'Tugas High',
        'Tugas Very High',
        'Tugas Tertahan Blocker',
        'Hari Kerja Terdampak Blocker',
        'Menunggu Pemeriksaan',
      ];
      const pmLines = [pmHeaders.map(escapeCsvCell).join(',')];
      for (const r of recap.rows) {
        const projectCodesLabel = Array.isArray(r.scopedProjectCodes)
          ? r.scopedProjectCodes.join(', ')
          : '';
        pmLines.push(
          [
            r.fullName,
            r.jobTitle,
            r.divisionLabel,
            projectCodesLabel,
            r.projectTasksCount || 0,
            r.grossPositivePoints,
            r.weightDistribution?.LOW || 0,
            r.weightDistribution?.MEDIUM || 0,
            r.weightDistribution?.HIGH || 0,
            r.weightDistribution?.VERY_HIGH || 0,
            r.blockedTasksCount || 0,
            r.blockedWorkdaysCount || 0,
            r.pendingReviewCount || 0,
          ]
            .map(escapeCsvCell)
            .join(','),
        );
      }
      return {
        filename: `rekap-poin-proyek-${recap.periodMonth}.csv`,
        mimeType: 'text/csv;charset=utf-8',
        csvContent: `\uFEFF${pmLines.join('\r\n')}`,
        rowCount: recap.rows.length,
      };
    }

    const headers = [
      'Nama Karyawan',
      'Jabatan',
      'Divisi',
      'Kelompok Target',
      'Hari Kerja Aktif',
      'Target Bulanan',
      'Poin Kinerja (+)',
      'Pengurangan (-)',
      'Skor Bersih',
      '% Capaian',
      'Kategori Rapor',
      'Tugas Low',
      'Tugas Medium',
      'Tugas High',
      'Tugas Very High',
      'Tugas Tertahan Blocker',
      'Hari Kerja Terdampak Blocker',
      'Menunggu Pemeriksaan',
    ];

    const lines = [headers.map(escapeCsvCell).join(',')];
    for (const r of recap.rows) {
      const projectCodesLabel = Array.isArray(r.scopedProjectCodes)
        ? r.scopedProjectCodes.join(', ')
        : '';
      lines.push(
        [
          r.fullName,
          r.jobTitle,
          r.divisionLabel,
          r.isProjectScopedOnly ? '-' : r.targetTierSummary,
          r.isProjectScopedOnly ? '-' : r.activeWorkdays,
          r.isProjectScopedOnly ? '-' : r.isExempt ? 'Dikecualikan' : r.monthlyTargetPoints,
          r.grossPositivePoints,
          r.isProjectScopedOnly ? '-' : r.totalPenaltyPoints > 0 ? -r.totalPenaltyPoints : 0,
          r.netPoints,
          r.isProjectScopedOnly ? '-' : r.isExempt ? 'Dikecualikan' : `${r.achievementPercent}%`,
          r.isProjectScopedOnly
            ? `Hanya poin proyek ${projectCodesLabel} (${r.projectTasksCount || 0} tugas proyek)`
            : r.performanceCategory,
          r.weightDistribution?.LOW || 0,
          r.weightDistribution?.MEDIUM || 0,
          r.weightDistribution?.HIGH || 0,
          r.weightDistribution?.VERY_HIGH || 0,
          r.blockedTasksCount || 0,
          r.blockedWorkdaysCount || 0,
          r.pendingReviewCount || 0,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }

    return {
      filename: `rekap-poin-tim-${recap.periodMonth}.csv`,
      mimeType: 'text/csv;charset=utf-8',
      csvContent: `\uFEFF${lines.join('\r\n')}`,
      rowCount: recap.rows.length,
    };
  }
}
