import { HttpStatus, Injectable } from '@nestjs/common';
import {
  CanonicalFunction,
  CanonicalRole,
  CommitmentOutcome,
  NotificationChannel,
  NotificationStatus,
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
import {
  CloseMonthlyPointsDto,
  CreateManualPointAdjustmentDto,
} from '../dto/team-points-recap.dto';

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
  canClosePeriod: boolean;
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
    const [activeOrg, subordinates, ledProjectRows, pointCfg] = await Promise.all([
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
      isDirector || isHead || isSupervisor || directSubordinateIds.size > 0;
    const maxManualLimit = isDirector
      ? null
      : Math.abs(Number(pointCfg.managerManualAdjustmentLimit ?? 30));
    const canProjectAdjust =
      ledProjects.length > 0 || role === CanonicalRole.PROJECT_MANAGER || isDirector;
    const maxProjectLimit = Math.abs(Number(pointCfg.pmProjectAdjustmentLimit ?? 20));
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
      canClosePeriod,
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

    // Tentukan filter user berdasarkan cakupan wewenang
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
      for (const lp of scope.ledProjects) {
        for (const fn of lp.involvedFunctions) {
          allowedFunctions.add(fn);
        }
      }

      const orFilters: any[] = [];
      if (allowedFunctions.size > 0) {
        orFilters.push({ function: { in: Array.from(allowedFunctions) } });
      }
      if (scope.directSubordinateIds.size > 0) {
        orFilters.push({ userId: { in: Array.from(scope.directSubordinateIds) } });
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

    // Cek status Tutup Buku & item tertunda di periode ini (untuk indikator K-06)
    const [closings, pendingManagerInPeriod, pendingDirectorInPeriod] = await Promise.all([
      (this.prisma as any).monthlyPointClosing?.findMany
        ? (this.prisma as any).monthlyPointClosing.findMany({
            where: { periodMonth },
          })
        : Promise.resolve([]),
      (this.prisma as any).pointLedgerEntry?.count
        ? (this.prisma as any).pointLedgerEntry.count({
            where: {
              periodMonth,
              status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
            },
          })
        : Promise.resolve(0),
      (this.prisma as any).pointLedgerEntry?.count
        ? (this.prisma as any).pointLedgerEntry.count({
            where: {
              periodMonth,
              status: PointLedgerStatus.PENDING_DIRECTOR_APPROVAL,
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
    const [allLedgerEntries, allCommitments, allAdditionalWorks] =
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
                  select: { userId: true, pointsDelta: true, status: true },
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
          ])
        : [[], [], []];

    const ledgerAggByUser = new Map<
      string,
      { gross: number; penalty: number; pendingCount: number }
    >();
    for (const le of allLedgerEntries || []) {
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

    const rows: any[] = [];
    const adjustableEmployees: Array<{
      userId: string;
      fullName: string;
      jobTitle: string;
      division: string;
      divisionLabel: string;
    }> = [];

    for (const uid of userIds) {
      const org = userOrgMap.get(uid);
      const fullName = org?.user?.fullName || 'Karyawan';
      const jobTitle = org?.jobTitle || 'Karyawan';
      const division = org?.function || 'Engineering';
      const divisionLabel = formatCanonicalDivisionLabel(division);

      const canAdjustThisUser =
        uid !== actorUserId &&
        ((scope.canManualAdjust &&
          (scope.isDirector ||
            (scope.isHead && scope.functionName === division) ||
            scope.directSubordinateIds.has(uid))) ||
          scope.canProjectAdjust);

      if (canAdjustThisUser) {
        adjustableEmployees.push({
          userId: uid,
          fullName,
          jobTitle,
          division,
          divisionLabel,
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

    for (const r of rows) {
      if (categoryCounts[r.performanceCategory] !== undefined) {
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
          allowedFunctions.has(opt.value as CanonicalFunction),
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
        categoryCounts,
        totalWeightDistribution,
      },
      availableDivisions,
      ledProjects: scope.ledProjects,
      adjustableEmployees,
      capabilities: {
        canViewAllDivisions: scope.canViewAllDivisions,
        canManualAdjust: scope.canManualAdjust,
        maxManualLimit: scope.maxManualLimit,
        canProjectAdjust: scope.canProjectAdjust,
        maxProjectLimit: scope.maxProjectLimit,
        canClosePeriod: scope.canClosePeriod,
        canClosePeriodNow,
      },
      rows,
    };
  }

  /**
   * Penyesuaian Poin Manual oleh Atasan/Head (±30), PM Kontribusi Proyek (±20), atau Direktur (lintas divisi, boleh > ±30).
   * Mematuhi 4 pengaman: anti-self-adjustment, larangan HRGA/rekan/bawahan, wajib catatan min. 15 karakter, & notifikasi + hak klarifikasi 2 hari kerja.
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

    if (dto.pointsDelta === 0) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Nilai penyesuaian poin tidak boleh 0.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const trimmedNote = dto.reasonNote.trim();
    if (trimmedNote.length < 15) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Catatan alasan penyesuaian poin minimal 15 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const scope = await this.resolveActorScope(actorUserId);
    const absDelta = Math.abs(dto.pointsDelta);

    // HRGA tidak mengatur poin teknis tugas
    if (scope.isHrga && !scope.isDirector) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'HRGA bertugas mengawasi pola lintas divisi dan menengahi banding, bukan memberi penyesuaian poin teknis tugas.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const targetOrg = (this.prisma as any).organizationalAssignment?.findFirst
      ? await (this.prisma as any).organizationalAssignment.findFirst({
          where: {
            userId: dto.targetUserId,
            effectiveDate: { lte: new Date(dto.workDate) },
            OR: [{ endDate: null }, { endDate: { gte: new Date(dto.workDate) } }],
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

    let resolvedProjectCode: string | null = null;
    if (dto.adjustmentType === 'PROJECT_CONTRIBUTION') {
      if (!scope.canProjectAdjust) {
        throw new AppException({
          code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
          message: 'Hanya Project Manager proyek aktif atau Direktur yang dapat memberikan Penyesuaian Kontribusi Proyek.',
          statusCode: HttpStatus.FORBIDDEN,
        });
      }
      const reqProj = (dto.projectCode || '').trim();
      if (!reqProj) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Kode proyek wajib dipilih untuk Penyesuaian Kontribusi Proyek.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (
        !scope.isDirector &&
        !scope.ledProjects.some((p) => p.projectCode === reqProj)
      ) {
        throw new AppException({
          code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
          message: 'Anda hanya dapat memberikan penyesuaian kontribusi untuk proyek aktif yang Anda pimpin.',
          statusCode: HttpStatus.FORBIDDEN,
        });
      }
      if (!scope.isDirector && absDelta > scope.maxProjectLimit) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Batas penyesuaian kontribusi proyek oleh Project Manager maksimal ±${scope.maxProjectLimit} poin.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      resolvedProjectCode = reqProj;
    } else {
      // MANUAL_ADJUSTMENT
      if (!scope.canManualAdjust) {
        throw new AppException({
          code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
          message: 'Anda tidak memiliki wewenang memberikan Penyesuaian Poin Manual.',
          statusCode: HttpStatus.FORBIDDEN,
        });
      }
      const inManagerScope =
        scope.isDirector ||
        (scope.isHead && scope.functionName === targetOrg.function) ||
        scope.directSubordinateIds.has(dto.targetUserId);
      if (!inManagerScope) {
        throw new AppException({
          code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
          message: 'Anda hanya dapat memberi penyesuaian manual kepada bawahan atau anggota divisi Anda sendiri.',
          statusCode: HttpStatus.FORBIDDEN,
        });
      }
      if (scope.maxManualLimit !== null && absDelta > scope.maxManualLimit) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Batas penyesuaian manual atasan/Head maksimal ±${scope.maxManualLimit} poin. Nilai di atas batas memerlukan wewenang Direktur.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const now = this.clockService.now();
    const sourceType =
      dto.adjustmentType === 'PROJECT_CONTRIBUTION'
        ? PointSourceType.PROJECT_CONTRIBUTION
        : PointSourceType.MANUAL_ADJUSTMENT;

    const entry = await this.pointLedgerEngine.recordLedgerEntryIdempotent(this.prisma, {
      userId: dto.targetUserId,
      workDateStr: dto.workDate,
      sourceType,
      sourceEntityType: 'users',
      sourceEntityId: dto.targetUserId,
      idempotencyKey: `manual-adj:${actorUserId}:${dto.targetUserId}:${now.getTime()}`,
      pointsDelta: dto.pointsDelta,
      status: PointLedgerStatus.APPROVED,
      projectCode: resolvedProjectCode,
      reasonCategory: dto.reasonCategory.trim().toUpperCase(),
      reasonNote: trimmedNote,
      actorUserId,
      approvedByUserId: actorUserId,
      approvedAt: now,
    });

    if ((this.prisma as any).auditLog?.create) {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId,
          actionCode:
            dto.adjustmentType === 'PROJECT_CONTRIBUTION'
              ? 'POINT_PROJECT_CONTRIBUTION_ADJUSTED'
              : 'POINT_MANUAL_ADJUSTED',
          relatedEntityType: 'point_ledger_entries',
          relatedEntityId: entry?.id || dto.targetUserId,
          valueAfter: {
            targetUserId: dto.targetUserId,
            workDate: dto.workDate,
            pointsDelta: dto.pointsDelta,
            projectCode: resolvedProjectCode,
            reasonCategory: dto.reasonCategory.trim(),
            reasonNote: trimmedNote,
          },
          ipAddress: auditMeta?.ipAddress || null,
          userAgent: auditMeta?.userAgent || null,
        },
      });
    }

    if ((this.prisma as any).notification?.create) {
      try {
        const sign = dto.pointsDelta > 0 ? `+${dto.pointsDelta}` : `${dto.pointsDelta}`;
        const label =
          dto.adjustmentType === 'PROJECT_CONTRIBUTION'
            ? `Penyesuaian Kontribusi Proyek ${resolvedProjectCode}`
            : 'Penyesuaian Poin Manual Atasan';
        const MANUAL_ADJUSTMENT_CATEGORY_LABELS: Record<string, string> = {
          SPECIAL_CONTRIBUTION: 'Kontribusi Khusus / Inisiatif Tambahan',
          PROJECT_DELIVERY_BONUS: 'Kontribusi Penting Proyek',
          QUALITY_REWORK_CORRECTION: 'Koreksi Kualitas Hasil Kerja',
          BLOCKER_IMPACT_COMPENSATION: 'Kompensasi Hambatan Blocker di Luar Kendali',
          DATA_CORRECTION: 'Penyesuaian Koreksi Data Poin',
          OTHER_OFFICIAL_NOTE: 'Pertimbangan Resmi Pimpinan Lainnya',
        };
        const categoryKey = dto.reasonCategory.trim().toUpperCase();
        const categoryLabel =
          MANUAL_ADJUSTMENT_CATEGORY_LABELS[categoryKey] || dto.reasonCategory.trim();
        await (this.prisma as any).notification.create({
          data: {
            recipientUserId: dto.targetUserId,
            triggerType: 'POINT_MANUAL_ADJUSTMENT_RECORDED',
            channel: NotificationChannel.IN_APP_CENTER,
            title: `${label} (${sign} Poin)`,
            message: `Tercatat ${label} sebesar ${sign} poin untuk tanggal ${dto.workDate}. Kategori: ${categoryLabel}. Alasan: "${trimmedNote}". Anda memiliki hak klarifikasi dalam 2 hari kerja melalui halaman Rapor Poin Saya.`,
            actionUrl: '/points/me',
            relatedEntityType: 'point_ledger_entries',
            relatedEntityId: entry?.id || null,
            status: NotificationStatus.SENT,
            sentAt: now,
          },
        });
      } catch {
        // Jangan gagalkan respons utama
      }
    }

    return {
      entry,
      message: `Penyesuaian poin (${dto.pointsDelta > 0 ? '+' : ''}${dto.pointsDelta} poin) untuk ${targetOrg.user?.fullName || 'karyawan'} berhasil dicatat permanen.`,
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
      lines.push(
        [
          r.fullName,
          r.jobTitle,
          r.divisionLabel,
          r.targetTierSummary,
          r.activeWorkdays,
          r.isExempt ? 'Dikecualikan' : r.monthlyTargetPoints,
          r.grossPositivePoints,
          r.totalPenaltyPoints > 0 ? -r.totalPenaltyPoints : 0,
          r.netPoints,
          r.isExempt ? 'Dikecualikan' : `${r.achievementPercent}%`,
          r.performanceCategory,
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
