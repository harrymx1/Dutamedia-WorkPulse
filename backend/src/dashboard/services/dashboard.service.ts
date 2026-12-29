import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { toJakartaDateOnly } from '../../common/time/date-only.util';
import {
  WORK_EVIDENCE_METADATA_SELECT,
  enrichWorkItemWithEvidences,
} from '../../daily/services/work-evidence.service';
import { extractBalancedBracketPrefix } from '../../daily/services/blocker-dependency-sla.service';
import { formatCanonicalDivisionLabel } from '../../policy/policy.constants';
import {
  BlockerSeverity,
  BlockerStatus,
  CanonicalRole,
  CommitmentOutcome,
  CommitmentRisk,
  LeaveStatus,
  TimingStatus,
  UserStatus,
} from '@prisma/client';

export type DashboardPeriod = 'today' | 'yesterday' | 'week' | 'month';

export interface PulseQueryOptions {
  userId?: string;
  userRole?: string;
  userFunction?: string;
  scope?: string;
  filterFunction?: string;
  projectCode?: string;
  employmentStatus?: string;
  period?: string;
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
  ) {}

  private resolvePeriodRange(period?: string): {
    period: DashboardPeriod;
    startDate: Date;
    endDate: Date;
    startStr: string;
    endStr: string;
    startTimestamp: Date;
    endTimestamp: Date;
  } {
    const todayStr = this.clockService?.todayString
      ? this.clockService.todayString('Asia/Jakarta')
      : this.clockService.currentDate().toISOString().slice(0, 10);

    const normalizedPeriod: DashboardPeriod =
      period === 'yesterday' || period === 'week' || period === 'month' ? period : 'today';

    const endDate = new Date(`${todayStr}T00:00:00.000Z`);
    let startDate = new Date(endDate);

    if (normalizedPeriod === 'yesterday') {
      startDate.setUTCDate(startDate.getUTCDate() - 1);
      endDate.setUTCDate(endDate.getUTCDate() - 1);
    } else if (normalizedPeriod === 'week') {
      startDate.setUTCDate(startDate.getUTCDate() - 6);
    } else if (normalizedPeriod === 'month') {
      startDate.setUTCDate(startDate.getUTCDate() - 29);
    }

    const startStr = startDate.toISOString().slice(0, 10);
    const endStr = endDate.toISOString().slice(0, 10);

    return {
      period: normalizedPeriod,
      startDate,
      endDate,
      startStr,
      endStr,
      startTimestamp: new Date(`${startStr}T00:00:00+07:00`),
      endTimestamp: new Date(`${endStr}T23:59:59.999+07:00`),
    };
  }

  private async resolveHeadAllowedFunctions(
    userId: string | undefined,
    callerFunction: string | null | undefined,
    today: Date,
  ): Promise<string[]> {
    const allowed = new Set<string>();
    if (callerFunction) {
      allowed.add(callerFunction);
    }
    if (userId && this.prisma.temporaryReviewerAssignment?.findMany) {
      try {
        const tempReviews =
          (await this.prisma.temporaryReviewerAssignment.findMany({
            where: {
              delegateUserId: userId,
              effectiveDate: { lte: today },
              expiryDate: { gte: today },
            },
            select: { targetFunction: true },
          })) || [];
        for (const tr of tempReviews) {
          if (tr?.targetFunction) {
            allowed.add(String(tr.targetFunction));
          }
        }
      } catch {
        // Abaikan jika mock uji tidak menyediakan tabel temporaryReviewerAssignment
      }
    }
    return Array.from(allowed);
  }

  private assertHeadDivisionScope(
    scope: string | undefined,
    callerRole: string | null | undefined,
    allowedFunctions: string[],
    filterFunction?: string,
  ) {
    if (
      scope === 'function' &&
      callerRole === CanonicalRole.HEAD &&
      filterFunction &&
      filterFunction !== 'ALL' &&
      allowedFunctions.length > 0 &&
      !allowedFunctions.includes(filterFunction)
    ) {
      const allowedLabel = allowedFunctions
        .map((fn) => formatCanonicalDivisionLabel(fn))
        .join(', ');
      throw new AppException({
        statusCode: HttpStatus.FORBIDDEN,
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: `Sebagai Head Divisi ${allowedLabel}, Anda tidak memiliki akses ke data Divisi ${formatCanonicalDivisionLabel(filterFunction)}.`,
      });
    }
  }

  /**
   * Mengambil metrik harian Pulse Dashboard (Prototipe 08) dengan penyaringan Scope:
   * - management (Seluruh Perusahaan): Khusus CEO_MANAGEMENT / SYSTEM_ADMIN / HRGA, dapat difilter per Divisi & Proyek
   * - function (Divisi Saya): Khusus HEAD (terkunci pada divisinya sendiri) / CEO_MANAGEMENT / SYSTEM_ADMIN
   * - team (Tim Proyek): Khusus Project Lead (siapapun yang memimpin proyek di ProjectAuthorityMapping / PM) / CEO
   */
  async getPulseMetrics(options?: PulseQueryOptions) {
    const today = this.clockService.currentDate();
    const range = this.resolvePeriodRange(options?.period);

    // Ambil pemetaan proyek aktif murni dari basis data (tanpa daftar proyek contoh bawaan)
    let projectMappings: any[] = [];
    if ((this.prisma as any).projectAuthorityMapping?.findMany) {
      projectMappings =
        (await (this.prisma as any).projectAuthorityMapping.findMany({
          where: {
            effectiveDate: { lte: today },
            OR: [{ endDate: null }, { endDate: { gt: today } }],
          },
        })) || [];
    }

    const projectMap = new Map<string, string>();
    for (const p of projectMappings) {
      if (p.projectCode && !projectMap.has(p.projectCode)) {
        projectMap.set(p.projectCode, p.projectName || p.projectCode);
      }
    }
    const availableProjects = Array.from(projectMap.entries()).map(([projectCode, projectName]) => ({
      projectCode,
      projectName,
    }));

    // Tentukan apakah pemanggil adalah Project Lead langsung (projectManagerId)
    // Catatan: escalationReviewerId adalah atasan eskalasi struktural (Head/CEO), bukan Project Lead harian
    const callerLedMappings = options?.userId
      ? projectMappings.filter((m) => m.projectManagerId === options.userId)
      : [];
    const isProjectLead =
      callerLedMappings.length > 0 ||
      options?.userRole === CanonicalRole.PROJECT_MANAGER ||
      options?.userRole === CanonicalRole.SUPERVISOR;

    // Resolusi penugasan organisasi aktif bila tersedia
    let activeAssignments: any[] = [];
    if ((this.prisma as any).organizationalAssignment?.findMany) {
      activeAssignments =
        (await (this.prisma as any).organizationalAssignment.findMany({
          where: {
            effectiveDate: { lte: today },
            OR: [{ endDate: null }, { endDate: { gte: today } }],
            user: { status: UserStatus.ACTIVE },
          },
          include: {
            user: { select: { id: true, fullName: true, email: true } },
          },
        })) || [];
    }

    const callerAssignment = options?.userId
      ? activeAssignments.find((a) => a.userId === options.userId)
      : null;
    const callerFunction = callerAssignment?.function || options?.userFunction || null;
    const callerRole = callerAssignment?.role || options?.userRole || null;
    const headAllowedFunctions =
      callerRole === CanonicalRole.HEAD
        ? await this.resolveHeadAllowedFunctions(options?.userId, callerFunction, today)
        : callerFunction
          ? [callerFunction]
          : [];

    // Penegakan otorisasi lintas divisi untuk HEAD pada scope=function (termasuk divisi Reviewer Sementara aktif)
    this.assertHeadDivisionScope(
      options?.scope,
      callerRole,
      headAllowedFunctions,
      options?.filterFunction,
    );

    // Total karyawan aktif (baseline)
    let totalEmployees = await this.prisma.user.count({
      where: { status: UserStatus.ACTIVE },
    });

    // Record akuntabilitas sesuai periode yang dipilih
    const workDateFilter =
      range.startStr === range.endStr
        ? range.startDate
        : { gte: range.startDate, lte: range.endDate };

    let todayRecords = await this.prisma.dailyAccountabilityRecord.findMany({
      where: { workDate: workDateFilter },
      include: {
        commitments: {
          include: {
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
          orderBy: { sequenceNo: 'asc' },
        },
        additionalWorks: {
          include: {
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        user: { select: { id: true, fullName: true } },
        zeroCommitmentReviewedBy: { select: { id: true, fullName: true } },
      },
      orderBy: { workDate: 'desc' },
    });

    // Data cuti disetujui & dispensasi aktif yang beririsan dengan periode terpilih (FR-27)
    let approvedLeaves: Array<{ userId: string; startDate?: Date | string; endDate?: Date | string }> = [];
    if ((this.prisma as any).leaveRequest?.findMany) {
      approvedLeaves =
        (await (this.prisma as any).leaveRequest.findMany({
          where: {
            status: LeaveStatus.APPROVED,
            startDate: { lte: range.endDate },
            endDate: { gte: range.startDate },
            user: { status: UserStatus.ACTIVE },
          },
          select: { userId: true, startDate: true, endDate: true },
        })) || [];
    }

    let activeExemptions: Array<{ userId: string; startDate?: Date | string; endDate?: Date | string | null }> = [];
    if ((this.prisma as any).boundedExemption?.findMany) {
      activeExemptions =
        (await (this.prisma as any).boundedExemption.findMany({
          where: {
            startDate: { lte: range.endDate },
            OR: [{ endDate: null }, { endDate: { gte: range.startDate } }],
            user: { status: UserStatus.ACTIVE },
          },
          select: { userId: true, startDate: true, endDate: true },
        })) || [];
    }

    // Blocker Aktif (termasuk yang Dijeda Sementara agar tetap terpantau akuntabel)
    let openBlockers = await this.prisma.blockerTicket.findMany({
      where: {
        status: {
          in: [
            BlockerStatus.OPEN,
            BlockerStatus.ACKNOWLEDGED,
            BlockerStatus.IN_PROGRESS,
            BlockerStatus.PAUSED,
          ],
        },
      },
      include: {
        raisedBy: { select: { id: true, fullName: true } },
      },
    });

    // Filter berdasarkan Scope / Divisi / Proyek bila konteks organisasi tersedia
    let targetDivision: string | null = null;
    let targetDivisionsMulti: string[] | null = null;
    if (options?.scope === 'function') {
      if (callerRole === CanonicalRole.HEAD) {
        if (options.filterFunction && options.filterFunction !== 'ALL') {
          targetDivision = options.filterFunction;
        } else if (headAllowedFunctions.length > 1) {
          targetDivisionsMulti = headAllowedFunctions;
        } else {
          targetDivision = callerFunction;
        }
      } else {
        targetDivision =
          options.filterFunction && options.filterFunction !== 'ALL'
            ? options.filterFunction
            : callerFunction;
      }
    } else if (options?.scope === 'management') {
      if (options.filterFunction && options.filterFunction !== 'ALL') {
        targetDivision = options.filterFunction;
      }
    }

    const targetProject =
      options?.projectCode && options.projectCode !== 'ALL' ? options.projectCode : null;

    // Inisialisasi peta profil penugasan aktif
    const userFunctionMap = new Map<string, { function: string; jobTitle: string; fullName: string }>();
    for (const a of activeAssignments) {
      userFunctionMap.set(a.userId, {
        function: a.function,
        jobTitle: a.jobTitle,
        fullName: a.user?.fullName || 'Karyawan',
      });
    }

    // 1. Tentukan himpunan userId berdasarkan filter Divisi (jika ada)
    let divisionUserIds: Set<string> | null = null;
    if (targetDivisionsMulti && targetDivisionsMulti.length > 0) {
      const normalizedTargets = targetDivisionsMulti.map((d) =>
        d.toLowerCase().replace(/[^a-z0-9]/g, ''),
      );
      divisionUserIds = new Set(
        activeAssignments
          .filter((a) => {
            if (options?.userId && a.directManagerId === options.userId) return true;
            if (!a.function) return false;
            if (targetDivisionsMulti!.includes(a.function)) return true;
            const normFunc = String(a.function).toLowerCase().replace(/[^a-z0-9]/g, '');
            return normalizedTargets.some(
              (nt) => normFunc === nt || normFunc.includes(nt) || nt.includes(normFunc),
            );
          })
          .map((a) => a.userId),
      );
    } else if (targetDivision) {
      const normalizedTarget = targetDivision.toLowerCase().replace(/[^a-z0-9]/g, '');
      divisionUserIds = new Set(
        activeAssignments
          .filter((a) => {
            if (
              options?.scope === 'function' &&
              callerRole === CanonicalRole.HEAD &&
              options?.userId &&
              (!options.filterFunction || options.filterFunction === 'ALL') &&
              a.directManagerId === options.userId
            ) {
              return true;
            }
            if (!a.function) return false;
            if (a.function === targetDivision) return true;
            const normFunc = String(a.function).toLowerCase().replace(/[^a-z0-9]/g, '');
            return (
              normFunc === normalizedTarget ||
              normFunc.includes(normalizedTarget) ||
              normalizedTarget.includes(normFunc)
            );
          })
          .map((a) => a.userId),
      );
    }

    // 2. Tentukan himpunan userId berdasarkan filter Proyek / Cakupan Tim (jika ada)
    let projectUserIds: Set<string> | null = null;
    const isTeamScope = options?.scope === 'team';
    if (isTeamScope || targetProject) {
      const activeProjectCodes = targetProject
        ? new Set([targetProject.toUpperCase()])
        : callerLedMappings.length > 0
          ? new Set(callerLedMappings.map((m) => m.projectCode.toUpperCase()))
          : new Set(availableProjects.map((p) => p.projectCode.toUpperCase()));

      const involvedFunctions = new Set<string>();
      for (const m of projectMappings) {
        if (!activeProjectCodes.has(m.projectCode.toUpperCase())) continue;
        const divs: string[] =
          Array.isArray((m as any).involvedFunctions) && (m as any).involvedFunctions.length > 0
            ? (m as any).involvedFunctions
            : m.involvedFunction
              ? [m.involvedFunction]
              : [];
        for (const d of divs) involvedFunctions.add(d);
      }

      const pUsers = new Set<string>();

      for (const a of activeAssignments) {
        if (a.function && involvedFunctions.has(a.function)) {
          pUsers.add(a.userId);
        }
      }

      for (const m of projectMappings) {
        if (activeProjectCodes.has(m.projectCode.toUpperCase())) {
          if (m.projectManagerId) pUsers.add(m.projectManagerId);
          if (m.escalationReviewerId) pUsers.add(m.escalationReviewerId);
        }
      }

      for (const r of todayRecords) {
        const snap = (r.orgContextSnapshot as any) || {};
        const cMeta = snap.commitmentMeta || {};
        const hasProjectCommitment = (r.commitments || []).some((c: any) => {
          const pCode = cMeta[String(c.sequenceNo)]?.projectCode || null;
          if (pCode && activeProjectCodes.has(pCode.toUpperCase())) return true;
          if (c.referenceLink) {
            return Array.from(activeProjectCodes).some((code) =>
              String(c.referenceLink).toUpperCase().includes(code),
            );
          }
          return false;
        });
        if (hasProjectCommitment) {
          pUsers.add(r.userId);
        }
      }

      for (const b of openBlockers) {
        if (
          b.projectCodeReference &&
          activeProjectCodes.has(b.projectCodeReference.toUpperCase())
        ) {
          if (b.raisedByUserId) pUsers.add(b.raisedByUserId);
          if (b.assignedOwnerId) pUsers.add(b.assignedOwnerId);
        }
      }

      projectUserIds = pUsers;
    }

    // 3. Set Intersection: Gabungkan kriteria filter secara matematis presisi
    let effectiveUserIds: Set<string> | null = null;
    if (divisionUserIds !== null && projectUserIds !== null) {
      effectiveUserIds = new Set(
        [...divisionUserIds].filter((id) => projectUserIds!.has(id)),
      );
    } else if (divisionUserIds !== null) {
      effectiveUserIds = divisionUserIds;
    } else if (projectUserIds !== null) {
      effectiveUserIds = projectUserIds;
    }

    // 3B. Filter Status Karyawan (Paket #1: ALL / PERMANENT / CONTRACT / INTERN)
    const targetEmploymentStatus =
      options?.employmentStatus && options.employmentStatus !== 'ALL'
        ? options.employmentStatus.toUpperCase()
        : null;
    if (targetEmploymentStatus && activeAssignments.length > 0) {
      const empStatusUserIds = new Set(
        activeAssignments
          .filter(
            (a) =>
              String((a as any).employmentStatus || 'PERMANENT').toUpperCase() ===
              targetEmploymentStatus,
          )
          .map((a) => a.userId),
      );
      effectiveUserIds =
        effectiveUserIds !== null
          ? new Set([...effectiveUserIds].filter((id) => empStatusUserIds.has(id)))
          : empStatusUserIds;
    }

    if (effectiveUserIds !== null) {
      totalEmployees = effectiveUserIds.size;
      todayRecords = todayRecords.filter((r: any) => effectiveUserIds!.has(r.userId));
      openBlockers = openBlockers.filter(
        (b: any) =>
          effectiveUserIds!.has(b.raisedByUserId) || effectiveUserIds!.has(b.assignedOwnerId),
      );
    }

    // 4. Jika filter proyek spesifik dipilih, lakukan penyaringan granular komitmen & blocker
    if (targetProject) {
      const pCodeUpper = targetProject.toUpperCase();
      todayRecords = todayRecords
        .map((r: any) => {
          const snap = (r.orgContextSnapshot as any) || {};
          const cMeta = snap.commitmentMeta || {};
          const filteredCommitments = (r.commitments || []).filter((c: any) => {
            const pCode = cMeta[String(c.sequenceNo)]?.projectCode || null;
            if (pCode) return pCode.toUpperCase() === pCodeUpper;
            if (c.referenceLink) {
              return String(c.referenceLink).toUpperCase().includes(pCodeUpper);
            }
            return false;
          });
          return {
            ...r,
            commitments: filteredCommitments,
          };
        });

      openBlockers = openBlockers.filter(
        (b: any) =>
          b.projectCodeReference &&
          b.projectCodeReference.toUpperCase() === pCodeUpper,
      );
    }

    const submittedRecords = todayRecords.filter((r: any) => {
      const isSubmitted = r.isMorningSubmitted || Boolean(r.morningSubmittedAt);
      if (!isSubmitted) return false;
      if (targetProject) {
        return (r.commitments || []).length > 0;
      }
      return true;
    });
    const submittedUserKeys = new Set(
      submittedRecords.map((r: any, idx: number) => String(r.userId || r.id || `sub-${idx}`)),
    );
    const checkedInCount = submittedUserKeys.size;
    const eodSubmittedCount = todayRecords.filter(
      (r: any) => r.isEodSubmitted || Boolean(r.eodSubmittedAt),
    ).length;

    // Pengecualian FR-27: karyawan dengan Cuti Disetujui atau Dispensasi aktif pada periode ini tidak dihitung "Belum Mengisi"
    const toDateKey = (val: unknown): string | null => {
      if (!val) return null;
      if (val instanceof Date) return val.toISOString().slice(0, 10);
      return String(val).slice(0, 10);
    };

    const excusedUserIds = new Set<string>();
    const excusedOnEndDateUserIds = new Set<string>();
    for (const lr of approvedLeaves) {
      if (!lr?.userId) continue;
      excusedUserIds.add(lr.userId);
      const s = toDateKey(lr.startDate);
      const e = toDateKey(lr.endDate);
      if ((!s || s <= range.endStr) && (!e || e >= range.endStr)) {
        excusedOnEndDateUserIds.add(lr.userId);
      }
    }
    for (const ex of activeExemptions) {
      if (!ex?.userId) continue;
      excusedUserIds.add(ex.userId);
      const s = toDateKey(ex.startDate);
      const e = toDateKey(ex.endDate);
      if ((!s || s <= range.endStr) && (!e || e >= range.endStr)) {
        excusedOnEndDateUserIds.add(ex.userId);
      }
    }
    for (const r of todayRecords as any[]) {
      if (
        r?.userId &&
        (r.morningTiming === TimingStatus.APPROVED_LEAVE ||
          r.morningTiming === TimingStatus.EXEMPTED)
      ) {
        excusedUserIds.add(r.userId);
        const recDate = toDateKey(r.workDate);
        if (!recDate || recDate === range.endStr) {
          excusedOnEndDateUserIds.add(r.userId);
        }
      }
    }
    const relevantExcusedIds = [...excusedUserIds].filter(
      (id) =>
        (effectiveUserIds === null || effectiveUserIds.has(id)) &&
        !submittedUserKeys.has(id),
    );
    const exemptedOrLeaveCount = relevantExcusedIds.length;
    const eligibleEmployees = Math.max(0, totalEmployees - exemptedOrLeaveCount);

    // Breakdown Komitmen
    const allCommitments = todayRecords.flatMap((r: any) => r.commitments || []);
    const greenCount = allCommitments.filter((c: any) => c.initialRisk === CommitmentRisk.GREEN).length;
    const amberCount = allCommitments.filter((c: any) => c.initialRisk === CommitmentRisk.AMBER).length;
    const redCount = allCommitments.filter((c: any) => c.initialRisk === CommitmentRisk.RED).length;

    // Breakdown Outcome EOD & Tugas Tambahan
    const completedCount = allCommitments.filter(
      (c: any) => c.outcome === CommitmentOutcome.COMPLETED,
    ).length;
    const partialCount = allCommitments.filter(
      (c: any) => c.outcome === CommitmentOutcome.PARTIALLY_COMPLETED,
    ).length;
    const notCompletedCount = allCommitments.filter(
      (c: any) => c.outcome === CommitmentOutcome.NOT_COMPLETED,
    ).length;
    const cancelledCount = allCommitments.filter(
      (c: any) => c.outcome === CommitmentOutcome.CANCELLED,
    ).length;
    const pendingOutcomeCount = allCommitments.filter((c: any) => !c.outcome).length;

    const allAdditionalWorks = todayRecords.flatMap((r: any) => r.additionalWorks || []);
    const additionalWorksCount = allAdditionalWorks.length;
    const additionalCompletedCount = allAdditionalWorks.filter(
      (w: any) => w.outcome === CommitmentOutcome.COMPLETED,
    ).length;

    const evaluableCommitmentsCount = Math.max(0, allCommitments.length - cancelledCount);
    const outputCompletionRatioPct =
      evaluableCommitmentsCount > 0
        ? Math.round((completedCount / evaluableCommitmentsCount) * 100)
        : 0;
    const totalCarryOverCount = allCommitments.filter(
      (c: any) => Boolean(c.isCarryOver) || Number(c.carryOverDaysCount ?? 0) > 0,
    ).length;
    const recurringCarryOverCount = allCommitments.filter(
      (c: any) => Number(c.carryOverDaysCount ?? 0) >= 2,
    ).length;

    const outputSummary = {
      totalCommitments: allCommitments.length,
      completedCount,
      partialCount,
      notCompletedCount,
      cancelledCount,
      pendingOutcomeCount,
      additionalWorksCount,
      additionalCompletedCount,
      evaluableCount: evaluableCommitmentsCount,
      outputCompletionRatioPct,
      totalCarryOverCount,
      recurringCarryOverCount,
    };

    const criticalBlockersCount = openBlockers.filter(
      (b: any) => b.severity === BlockerSeverity.CRITICAL,
    ).length;
    const unacknowledgedBlockersCount = openBlockers.filter(
      (b: any) => b.status === BlockerStatus.OPEN,
    ).length;

    // Cek apakah tanggal akhir periode (range.endStr) adalah Akhir Pekan (Sabtu/Minggu) atau Tanggal Merah Resmi (Fase 1.5 / R-04)
    const endMiddayWib = new Date(`${range.endStr}T12:00:00+07:00`);
    const endDayOfWeek = Number.isNaN(endMiddayWib.getTime())
      ? range.endDate.getUTCDay()
      : endMiddayWib.getUTCDay();
    const isEndDateWeekend = endDayOfWeek === 0 || endDayOfWeek === 6;
    let endDateHoliday: { holidayName: string } | null = null;
    if ((this.prisma as any).companyHoliday?.findFirst) {
      try {
        endDateHoliday = await (this.prisma as any).companyHoliday.findFirst({
          where: { holidayDate: range.endDate },
          select: { holidayName: true },
        });
      } catch {
        endDateHoliday = null;
      }
    }
    const isEndDateNonMandatoryDay = isEndDateWeekend || Boolean(endDateHoliday);

    const participationRate =
      eligibleEmployees > 0
        ? Math.min(100, Math.round((checkedInCount / eligibleEmployees) * 100))
        : 0;
    const isSingleDayView = range.startStr === range.endStr;
    const noSubmissionCount =
      isSingleDayView && isEndDateNonMandatoryDay
        ? 0
        : Math.max(0, eligibleEmployees - checkedInCount);

    // Susun daftar personil butuh perhatian secara dinamis dari record & blocker nyata
    const userJobMap = new Map<
      string,
      { fullName: string; jobTitle: string; function: string; employmentStatus: string }
    >();
    for (const a of activeAssignments) {
      userJobMap.set(a.userId, {
        fullName: a.user?.fullName || 'Karyawan',
        jobTitle: a.jobTitle || a.function,
        function: a.function,
        employmentStatus: (a as any).employmentStatus || 'PERMANENT',
      });
    }

    const attentionItems: Array<{
      id: string;
      userName: string;
      jobTitle: string;
      function: string;
      employmentStatus: string;
      projectCode: string | null;
      level: 'RED' | 'AMBER';
      badgeLabel: string;
      description: string;
      supportNote: string;
      actionUrl: string;
      actionLabel: string;
    }> = [];

    // 1. Masukkan tiket kendala aktif (blockers) yang sedang berjalan
    for (const b of openBlockers as any[]) {
      const uInfo = userJobMap.get(b.raisedByUserId);
      const userName = b.raisedBy?.fullName || uInfo?.fullName || 'Anggota Tim';
      const jobTitle = uInfo?.jobTitle || 'Staf';
      const funcName = uInfo?.function || 'ENGINEERING';
      const empStatus = uInfo?.employmentStatus || 'PERMANENT';
      const isRed =
        b.severity === BlockerSeverity.CRITICAL || b.severity === BlockerSeverity.HIGH;

      attentionItems.push({
        id: `blocker-${b.id}`,
        userName,
        jobTitle,
        function: funcName,
        employmentStatus: empStatus,
        projectCode: b.projectCodeReference || null,
        level: isRed ? 'RED' : 'AMBER',
        badgeLabel:
          b.severity === BlockerSeverity.CRITICAL
            ? 'Blocker Kritis (P0)'
            : b.severity === BlockerSeverity.HIGH
              ? 'Blocker Tinggi (P1)'
              : 'Kendala Aktif',
        description: this.formatBlockerSummaryText(b.description),
        supportNote:
          b.status === BlockerStatus.OPEN
            ? 'Kendala aktif (Menunggu Respons) — butuh tindakan pimpinan'
            : b.status === BlockerStatus.PAUSED
              ? 'Kendala Dijeda Sementara (jam SLA dibekukan)'
              : 'Kendala aktif (Sedang Ditangani)',
        actionUrl: b.id ? `/blockers?ticketId=${b.id}` : '/blockers',
        actionLabel: 'Bantu Tangani',
      });
    }

    // 2. Masukkan komitmen harian yang berisiko Amber atau Merah (hanya yang BELUM terselesaikan)
    const linkedCommitmentIdsFromBlockers = new Set(
      openBlockers.map((b: any) => b.linkedCommitmentId).filter(Boolean),
    );
    const activeBlockerIds = new Set(openBlockers.map((b: any) => b.id).filter(Boolean));

    // Deteksi komitmen / tiket blocker tertaut yang sudah diselesaikan (RESOLVED / CLOSED / ACCEPTED_RISK)
    // agar tidak muncul kembali di daftar "Personil Butuh Bantuan Hari Ini" setelah blocker-nya beres.
    const resolvedCommitmentIds = new Set<string>();
    const resolvedBlockerIds = new Set<string>();
    const candidateCommitmentIds: string[] = [];
    const candidateLinkedBlockerIds: string[] = [];
    for (const r of todayRecords as any[]) {
      const cMeta = (r.orgContextSnapshot as any)?.commitmentMeta || {};
      for (const c of r.commitments || []) {
        if (c.initialRisk === CommitmentRisk.RED || c.initialRisk === CommitmentRisk.AMBER) {
          if (c.id) candidateCommitmentIds.push(c.id);
          const metaBlockerId = cMeta[String(c.sequenceNo)]?.linkedBlockerId;
          if (metaBlockerId) candidateLinkedBlockerIds.push(metaBlockerId);
        }
      }
    }

    if (
      (candidateCommitmentIds.length > 0 || candidateLinkedBlockerIds.length > 0) &&
      (this.prisma as any).blockerTicket?.findMany
    ) {
      try {
        const orFilters: any[] = [];
        if (candidateCommitmentIds.length > 0) {
          orFilters.push({ linkedCommitmentId: { in: candidateCommitmentIds } });
        }
        if (candidateLinkedBlockerIds.length > 0) {
          orFilters.push({ id: { in: candidateLinkedBlockerIds } });
        }
        const resolvedBlockers =
          (await this.prisma.blockerTicket.findMany({
            where: {
              status: {
                in: [BlockerStatus.RESOLVED, BlockerStatus.CLOSED, BlockerStatus.ACCEPTED_RISK],
              },
              OR: orFilters,
            },
            select: { id: true, linkedCommitmentId: true },
          })) || [];
        for (const rb of resolvedBlockers) {
          if (rb.id) resolvedBlockerIds.add(rb.id);
          if (rb.linkedCommitmentId) resolvedCommitmentIds.add(rb.linkedCommitmentId);
        }
      } catch {
        // Abaikan bila mock pengujian tidak mendukung query tambahan ini
      }
    }

    for (const r of todayRecords as any[]) {
      // Jika karyawan sudah menutup Evaluasi Sore dengan refleksi akhir GREEN, tidak butuh bantuan lagi
      if (
        (r.isEodSubmitted || Boolean(r.eodSubmittedAt)) &&
        String(r.finalDailyStatus || '').toUpperCase() === 'GREEN'
      ) {
        continue;
      }

      const uInfo = userJobMap.get(r.userId);
      const userName = r.user?.fullName || uInfo?.fullName || 'Anggota Tim';
      const jobTitle = uInfo?.jobTitle || (r.orgContextSnapshot as any)?.jobTitle || 'Staf';
      const funcName = uInfo?.function || (r.orgContextSnapshot as any)?.function || 'ENGINEERING';
      const empStatus = uInfo?.employmentStatus || 'PERMANENT';
      const cMeta = (r.orgContextSnapshot as any)?.commitmentMeta || {};

      for (const c of r.commitments || []) {
        // Lewati jika sudah tercakup oleh tiket blocker aktif di atas
        if (c.id && linkedCommitmentIdsFromBlockers.has(c.id)) {
          continue;
        }
        const metaBlockerId = cMeta[String(c.sequenceNo)]?.linkedBlockerId || null;
        if (metaBlockerId && activeBlockerIds.has(metaBlockerId)) {
          continue;
        }

        // Pilihan 1: Lewati komitmen yang sudah Selesai/Dibatalkan pada EOD, atau yang blocker tertautnya sudah terselesaikan
        if (
          c.outcome === CommitmentOutcome.COMPLETED ||
          c.outcome === CommitmentOutcome.CANCELLED
        ) {
          continue;
        }
        if (
          (c.id && resolvedCommitmentIds.has(c.id)) ||
          (metaBlockerId && resolvedBlockerIds.has(metaBlockerId))
        ) {
          continue;
        }

        if (
          c.initialRisk === CommitmentRisk.RED ||
          c.initialRisk === CommitmentRisk.AMBER ||
          (c.supportNeeded && String(c.supportNeeded).trim().length > 0)
        ) {
          const pCode = cMeta[String(c.sequenceNo)]?.projectCode || null;
          const isRed = c.initialRisk === CommitmentRisk.RED;
          const isYellow = c.initialRisk === CommitmentRisk.AMBER;
          attentionItems.push({
            id: c.id || `${r.id}-${c.sequenceNo}`,
            userName,
            jobTitle,
            function: funcName,
            employmentStatus: empStatus,
            projectCode: pCode,
            level: isRed ? 'RED' : 'AMBER',
            badgeLabel: isRed
              ? 'Komitmen Merah (Kritis)'
              : isYellow
                ? 'Komitmen Kuning (Waspada)'
                : 'Membutuhkan Bantuan',
            description: c.knownBlockerNote || c.taskText,
            supportNote: c.supportNeeded || `Tugas: ${c.taskText}`,
            actionUrl: isRed ? '/blockers' : '/coaching',
            actionLabel: isRed ? 'Bantu' : 'Catat',
          });
        }
      }
    }

    // =========================================================================
    // GELOMBANG 2A: Daily Team Pulse Lengkap
    // 1. notSubmittedList · 2. carryOverList · 3. warnings (termasuk Hidden Risk) · 4. teamOutputs
    // =========================================================================
    const nonOperationalRoles = new Set<string>([
      CanonicalRole.CEO_MANAGEMENT,
      CanonicalRole.SYSTEM_ADMIN,
    ]);

    const assignmentByUserId = new Map<string, any>();
    for (const a of activeAssignments) {
      if (a?.userId && !assignmentByUserId.has(a.userId)) {
        assignmentByUserId.set(a.userId, a);
      }
    }

    const recordsByUserId = new Map<string, any[]>();
    for (const r of todayRecords as any[]) {
      const uid = String(r.userId || r.id || '');
      if (!uid) continue;
      if (!recordsByUserId.has(uid)) recordsByUserId.set(uid, []);
      recordsByUserId.get(uid)!.push(r);
    }

    // Daftar user operasional dalam cakupan (jika activeAssignments tersedia, pakai itu; jika mock minimal, fallback ke todayRecords)
    const candidateUserIds: string[] = [];
    if (activeAssignments.length > 0) {
      for (const a of activeAssignments) {
        if (!a?.userId) continue;
        if (effectiveUserIds !== null && !effectiveUserIds.has(a.userId)) continue;
        if (nonOperationalRoles.has(String(a.role || ''))) continue;
        if (!candidateUserIds.includes(a.userId)) candidateUserIds.push(a.userId);
      }
    } else {
      for (const uid of recordsByUserId.keys()) {
        if (effectiveUserIds !== null && !effectiveUserIds.has(uid)) continue;
        candidateUserIds.push(uid);
      }
    }

    // 1. Siapa saja yang belum submit (Morning / EOD pada range.endStr)
    const notSubmittedList: Array<{
      userId: string;
      fullName: string;
      jobTitle: string;
      function: string;
      employmentStatus: string;
      hasSubmittedMorning: boolean;
      hasSubmittedEod: boolean;
      missingStatus: 'BOTH' | 'MORNING_ONLY' | 'EOD_ONLY';
      missingLabel: string;
    }> = [];

    for (const uid of candidateUserIds) {
      if (isEndDateNonMandatoryDay) break;
      if (excusedOnEndDateUserIds.has(uid)) continue;
      const userRecs = recordsByUserId.get(uid) || [];
      const endDateRec =
        userRecs.find((r) => toDateKey(r.workDate) === range.endStr) ||
        (range.startStr === range.endStr ? userRecs[0] : null);

      const hasSubmittedMorning = Boolean(
        endDateRec && (endDateRec.isMorningSubmitted || endDateRec.morningSubmittedAt),
      );
      const isApprovedZeroNoAddWork = Boolean(
        endDateRec &&
          endDateRec.initialDailyStatus === 'NOT_APPLICABLE_NO_COMMITMENT' &&
          endDateRec.zeroCommitmentReviewStatus === 'APPROVED' &&
          ((endDateRec as any).additionalWorks?.length || 0) === 0,
      );
      const hasSubmittedEod = Boolean(
        (endDateRec && (endDateRec.isEodSubmitted || endDateRec.eodSubmittedAt)) ||
          (hasSubmittedMorning && isApprovedZeroNoAddWork),
      );

      if (!hasSubmittedMorning || !hasSubmittedEod) {
        const a = assignmentByUserId.get(uid);
        const uInfo = userJobMap.get(uid);
        const missingStatus: 'BOTH' | 'MORNING_ONLY' | 'EOD_ONLY' =
          !hasSubmittedMorning && !hasSubmittedEod
            ? 'BOTH'
            : !hasSubmittedMorning
              ? 'MORNING_ONLY'
              : 'EOD_ONLY';
        const missingLabel =
          missingStatus === 'BOTH'
            ? 'Belum Morning & EOD'
            : missingStatus === 'MORNING_ONLY'
              ? 'Belum Morning'
              : 'Belum EOD';

        notSubmittedList.push({
          userId: uid,
          fullName: a?.user?.fullName || uInfo?.fullName || 'Karyawan',
          jobTitle: a?.jobTitle || uInfo?.jobTitle || 'Staf',
          function: a?.function || uInfo?.function || 'Engineering',
          employmentStatus: a?.employmentStatus || uInfo?.employmentStatus || 'PERMANENT',
          hasSubmittedMorning,
          hasSubmittedEod,
          missingStatus,
          missingLabel,
        });
      }
    }

    const missingOrderRank = { BOTH: 0, MORNING_ONLY: 1, EOD_ONLY: 2 } as const;
    notSubmittedList.sort(
      (a, b) =>
        missingOrderRank[a.missingStatus] - missingOrderRank[b.missingStatus] ||
        a.fullName.localeCompare(b.fullName),
    );

    // 2. Daftar Carry-Over & Sorotan Berulang (terdeduplikasi per rantai komitmen)
    const carryOverChainMap = new Map<
      string,
      {
        id: string;
        userId: string;
        userName: string;
        jobTitle: string;
        function: string;
        workDate: string;
        taskText: string;
        projectCode: string | null;
        carryOverDaysCount: number;
        isRecurring: boolean;
        initialRisk: string;
        outcome: string | null;
        continuationReason: string | null;
        hasActiveBlocker: boolean;
        linkedBlockerId: string | null;
      }
    >();

    for (const r of todayRecords as any[]) {
      const uInfo = userJobMap.get(r.userId);
      const userName = r.user?.fullName || uInfo?.fullName || 'Anggota Tim';
      const jobTitle = uInfo?.jobTitle || (r.orgContextSnapshot as any)?.jobTitle || 'Staf';
      const funcName = uInfo?.function || (r.orgContextSnapshot as any)?.function || 'Engineering';
      const cMeta = (r.orgContextSnapshot as any)?.commitmentMeta || {};
      const recDate = toDateKey(r.workDate) || range.endStr;

      for (const c of r.commitments || []) {
        const daysCount = Number(c.carryOverDaysCount ?? 0);
        if (!c.isCarryOver && daysCount <= 0) continue;

        const metaBlockerId = cMeta[String(c.sequenceNo)]?.linkedBlockerId || null;
        const hasActiveBlocker = Boolean(
          (c.id && linkedCommitmentIdsFromBlockers.has(c.id)) ||
            (metaBlockerId && activeBlockerIds.has(metaBlockerId)),
        );
        const chainKey = String(c.originCommitmentId || c.id || `${r.userId}-${c.taskText}`);
        const candidateItem = {
          id: String(c.id || `${r.id}-${c.sequenceNo}`),
          userId: String(r.userId || ''),
          userName,
          jobTitle,
          function: funcName,
          workDate: recDate,
          taskText: c.taskText,
          projectCode: cMeta[String(c.sequenceNo)]?.projectCode || null,
          carryOverDaysCount: daysCount > 0 ? daysCount : 1,
          isRecurring: daysCount >= 2,
          initialRisk: String(c.initialRisk || 'GREEN'),
          outcome: c.outcome || null,
          continuationReason: c.continuationReason || null,
          hasActiveBlocker,
          linkedBlockerId: metaBlockerId,
        };

        const existing = carryOverChainMap.get(chainKey);
        if (
          !existing ||
          candidateItem.carryOverDaysCount > existing.carryOverDaysCount ||
          (candidateItem.carryOverDaysCount === existing.carryOverDaysCount &&
            candidateItem.workDate > existing.workDate)
        ) {
          carryOverChainMap.set(chainKey, candidateItem);
        }
      }
    }

    const carryOverList = Array.from(carryOverChainMap.values()).sort(
      (a, b) =>
        b.carryOverDaysCount - a.carryOverDaysCount ||
        Number(a.hasActiveBlocker) - Number(b.hasActiveBlocker) ||
        a.userName.localeCompare(b.userName),
    );

    // 3. Panel Warning Otomatis (termasuk Deteksi Indikasi Risiko Disembunyikan — Pres #2 #11 non-poin)
    const warnings: Array<{
      id: string;
      type:
        | 'HIDDEN_RISK_SUSPECTED'
        | 'RECURRING_CARRY_OVER_NO_BLOCKER'
        | 'SLA_CRITICAL_OR_BREACHED'
        | 'MISSING_SUBMISSIONS';
      severity: 'CRITICAL' | 'WARNING';
      title: string;
      userName: string;
      function: string;
      description: string;
      recommendation: string;
      actionUrl: string;
      actionLabel: string;
    }> = [];

    // 3a. Kumpulkan rantai pendahulu untuk mendeteksi pola "GREEN terus tanpa blocker → mendadak gagal/kritis di hari H"
    const originIds = Array.from(
      new Set(
        allCommitments
          .map((c: any) => c.originCommitmentId)
          .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0),
      ),
    );
    const predecessorMap = new Map<string, any>();
    if (originIds.length > 0 && (this.prisma as any).commitment?.findMany) {
      try {
        const predecessors =
          (await (this.prisma as any).commitment.findMany({
            where: {
              OR: [{ id: { in: originIds } }, { originCommitmentId: { in: originIds } }],
            },
            select: {
              id: true,
              originCommitmentId: true,
              initialRisk: true,
              outcome: true,
              carryOverDaysCount: true,
              knownBlockerNote: true,
            },
          })) || [];
        for (const p of predecessors) {
          if (p?.id) predecessorMap.set(p.id, p);
        }
      } catch {
        // Abaikan bila mock pengujian tidak menyediakan commitment.findMany
      }
    }
    for (const c of allCommitments) {
      if (c?.id && !predecessorMap.has(c.id)) predecessorMap.set(c.id, c);
    }

    const flaggedHiddenChains = new Set<string>();
    const nowTime = this.clockService?.now ? this.clockService.now() : today;
    for (const r of todayRecords as any[]) {
      const uInfo = userJobMap.get(r.userId);
      const userName = r.user?.fullName || uInfo?.fullName || 'Anggota Tim';
      const funcName = uInfo?.function || (r.orgContextSnapshot as any)?.function || 'Engineering';
      const cMeta = (r.orgContextSnapshot as any)?.commitmentMeta || {};
      const finalDailyRed = String(r.finalDailyStatus || '').toUpperCase() === 'RED';

      for (const c of r.commitments || []) {
        const daysCount = Number(c.carryOverDaysCount ?? 0);
        const chainKey = String(c.originCommitmentId || c.id || `${r.userId}-${c.taskText}`);
        if (flaggedHiddenChains.has(chainKey)) continue;

        const metaBlockerId = cMeta[String(c.sequenceNo)]?.linkedBlockerId || null;
        const linkedBlocker = openBlockers.find(
          (b: any) =>
            (c.id && b.linkedCommitmentId === c.id) || (metaBlockerId && b.id === metaBlockerId),
        );
        const isHighCritBlocker =
          linkedBlocker &&
          (linkedBlocker.severity === BlockerSeverity.HIGH ||
            linkedBlocker.severity === BlockerSeverity.CRITICAL);

        const pred = c.originCommitmentId ? predecessorMap.get(c.originCommitmentId) : null;
        const predWasCleanGreen =
          pred &&
          pred.initialRisk === CommitmentRisk.GREEN &&
          (!pred.knownBlockerNote || String(pred.knownBlockerNote).trim().length === 0);

        const isCurrentFailOrRed =
          c.outcome === CommitmentOutcome.NOT_COMPLETED ||
          (finalDailyRed && c.outcome !== CommitmentOutcome.COMPLETED);

        const hiddenFromPredecessor =
          Boolean(predWasCleanGreen) && (isCurrentFailOrRed || Boolean(isHighCritBlocker));
        const hiddenSameGreenRecurringFail =
          daysCount >= 2 &&
          c.initialRisk === CommitmentRisk.GREEN &&
          c.outcome === CommitmentOutcome.NOT_COMPLETED &&
          !linkedBlocker;

        if (hiddenFromPredecessor || hiddenSameGreenRecurringFail) {
          flaggedHiddenChains.add(chainKey);
          warnings.push({
            id: `hidden-risk-${chainKey}`,
            type: 'HIDDEN_RISK_SUSPECTED',
            severity: 'CRITICAL',
            title: 'Indikasi Risiko Disembunyikan (Perlu Verifikasi Atasan)',
            userName,
            function: funcName,
            description: `Komitmen "${c.taskText}" sebelumnya dilaporkan GREEN tanpa catatan kendala, namun berakhir ${
              c.outcome === CommitmentOutcome.NOT_COMPLETED
                ? 'Belum Selesai'
                : isHighCritBlocker
                  ? `Blocker ${linkedBlocker.severity}`
                  : 'Status Merah (RED)'
            }${daysCount > 0 ? ` (Hari ke-${daysCount})` : ''}.`,
            recommendation:
              'Periksa fakta lapangan bersama karyawan terkait — pastikan hambatan tidak ditahan dalam status GREEN sampai hari H.',
            actionUrl: linkedBlocker?.id ? `/blockers?ticketId=${linkedBlocker.id}` : '/coaching',
            actionLabel: linkedBlocker?.id ? 'Periksa Blocker' : 'Tinjau & Catat',
          });
        }
      }
    }

    // 3b. Carry-over berulang >= 2 hari tanpa tiket blocker aktif (hanya untuk tugas yang belum selesai/dibatalkan)
    for (const co of carryOverList
      .filter(
        (item) =>
          item.isRecurring &&
          !item.hasActiveBlocker &&
          item.outcome !== CommitmentOutcome.COMPLETED &&
          item.outcome !== CommitmentOutcome.CANCELLED,
      )
      .slice(0, 8)) {
      warnings.push({
        id: `recurring-co-${co.id}`,
        type: 'RECURRING_CARRY_OVER_NO_BLOCKER',
        severity: 'WARNING',
        title: `Carry-Over Berulang (Hari ke-${co.carryOverDaysCount}) Tanpa Blocker`,
        userName: co.userName,
        function: co.function,
        description: `Tugas "${co.taskText}" terus berlanjut ${co.carryOverDaysCount} hari tanpa tiket kendala aktif.`,
        recommendation: 'Tanyakan hambatan sebenarnya atau bantu pecahkan tugas bersama anggota tim.',
        actionUrl: '/coaching',
        actionLabel: 'Diskusi / Coaching',
      });
    }

    // 3c. Blocker CRITICAL atau lewat target waktu (tidak sedang paused)
    for (const b of openBlockers as any[]) {
      if (b.status === BlockerStatus.PAUSED) continue;
      const isOverdue = b.targetResolutionAt && new Date(b.targetResolutionAt) < nowTime;
      if (b.severity === BlockerSeverity.CRITICAL || isOverdue) {
        const uInfo = userJobMap.get(b.raisedByUserId);
        warnings.push({
          id: `sla-warn-${b.id}`,
          type: 'SLA_CRITICAL_OR_BREACHED',
          severity: 'CRITICAL',
          title: isOverdue ? 'Blocker Melewati Batas Waktu (SLA)' : 'Blocker Kritis Aktif',
          userName: b.raisedBy?.fullName || uInfo?.fullName || 'Anggota Tim',
          function: uInfo?.function || 'Engineering',
          description: this.formatBlockerSummaryText(b.description),
          recommendation: 'Segera pantau progres PIC atau aktifkan bantuan lintas tim agar tidak menahan target.',
          actionUrl: `/blockers?ticketId=${b.id}`,
          actionLabel: 'Buka Tiket',
        });
      }
    }

    // 3d. Ringkasan anggota belum mengisi laporan
    if (notSubmittedList.length > 0 && activeAssignments.length > 0) {
      const sampleNames = notSubmittedList
        .slice(0, 3)
        .map((n) => n.fullName)
        .join(', ');
      warnings.push({
        id: `missing-sub-${range.endStr}`,
        type: 'MISSING_SUBMISSIONS',
        severity: 'WARNING',
        title: `${notSubmittedList.length} Anggota Belum Lengkap Mengisi Laporan`,
        userName: sampleNames + (notSubmittedList.length > 3 ? ` +${notSubmittedList.length - 3} lainnya` : ''),
        function: targetDivision || callerFunction || 'Tim',
        description: `Terdapat ${notSubmittedList.length} anggota wajib lapor yang belum mengirimkan Morning/EOD pada ${range.endStr}.`,
        recommendation: 'Buka tab "Belum Submit" untuk melihat rincian nama dan mengingatkan tim terkait.',
        actionUrl: '#not-submitted',
        actionLabel: 'Lihat Daftar',
      });
    }

    // 4. Output Tim Lengkap per Anggota (beserta bukti Before-After terstruktur)
    const activeBlockersByUserId = new Map<string, number>();
    for (const b of openBlockers as any[]) {
      if (b.raisedByUserId) {
        activeBlockersByUserId.set(
          b.raisedByUserId,
          (activeBlockersByUserId.get(b.raisedByUserId) || 0) + 1,
        );
      }
    }

    const teamOutputs = candidateUserIds.map((uid) => {
      const a = assignmentByUserId.get(uid);
      const uInfo = userJobMap.get(uid);
      const userRecs = (recordsByUserId.get(uid) || []).sort((x, y) =>
        String(toDateKey(y.workDate) || '').localeCompare(String(toDateKey(x.workDate) || '')),
      );

      let submittedMorningDays = 0;
      let submittedEodDays = 0;
      let memberTotalCommitments = 0;
      let memberCompleted = 0;
      let memberPartial = 0;
      let memberNotCompleted = 0;
      let memberCancelled = 0;
      let memberPending = 0;
      let memberAddCount = 0;
      let memberAddCompleted = 0;
      let memberCarryOver = 0;
      let memberRecurringCarryOver = 0;

      const items: any[] = [];

      for (const r of userRecs) {
        const recDate = toDateKey(r.workDate) || range.endStr;
        if (r.isMorningSubmitted || r.morningSubmittedAt) submittedMorningDays += 1;
        if (r.isEodSubmitted || r.eodSubmittedAt) submittedEodDays += 1;
        const cMeta = (r.orgContextSnapshot as any)?.commitmentMeta || {};

        for (const c of r.commitments || []) {
          memberTotalCommitments += 1;
          if (c.outcome === CommitmentOutcome.COMPLETED) memberCompleted += 1;
          else if (c.outcome === CommitmentOutcome.PARTIALLY_COMPLETED) memberPartial += 1;
          else if (c.outcome === CommitmentOutcome.NOT_COMPLETED) memberNotCompleted += 1;
          else if (c.outcome === CommitmentOutcome.CANCELLED) memberCancelled += 1;
          else memberPending += 1;

          const coDays = Number(c.carryOverDaysCount ?? 0);
          if (c.isCarryOver || coDays > 0) memberCarryOver += 1;
          if (coDays >= 2) memberRecurringCarryOver += 1;

          const enriched = enrichWorkItemWithEvidences(c);
          items.push({
            id: String(c.id || `${r.id}-c-${c.sequenceNo}`),
            kind: 'COMMITMENT',
            workDate: recDate,
            sequenceNo: c.sequenceNo,
            taskText: c.taskText,
            projectCode: cMeta[String(c.sequenceNo)]?.projectCode || null,
            initialRisk: c.initialRisk,
            outcome: c.outcome || null,
            outcomeReason: c.outcomeReason || null,
            continuation: c.continuation || null,
            continuationReason: c.continuationReason || null,
            supportNeeded: c.supportNeeded || null,
            isCarryOver: Boolean(c.isCarryOver || coDays > 0),
            carryOverDaysCount: coDays,
            noBeforeEvidenceDeclared: Boolean(c.noBeforeEvidenceDeclared),
            beforeEvidences: enriched.beforeEvidences || [],
            afterEvidences: enriched.afterEvidences || [],
          });
        }

        for (const w of r.additionalWorks || []) {
          memberAddCount += 1;
          if (w.outcome === CommitmentOutcome.COMPLETED) memberAddCompleted += 1;
          const enriched = enrichWorkItemWithEvidences(w);
          items.push({
            id: String(w.id || `${r.id}-w-${memberAddCount}`),
            kind: 'ADDITIONAL_WORK',
            workDate: recDate,
            taskText: w.taskText,
            reason: w.reason,
            outcome: w.outcome || null,
            outcomeReason: w.outcomeReason || null,
            continuation: w.continuation || null,
            continuationReason: w.continuationReason || null,
            noBeforeEvidenceDeclared: Boolean(w.noBeforeEvidenceDeclared),
            beforeEvidences: enriched.beforeEvidences || [],
            afterEvidences: enriched.afterEvidences || [],
          });
        }
      }

      const endDateRec =
        userRecs.find((r) => toDateKey(r.workDate) === range.endStr) || userRecs[0] || null;
      const latestRiskStatus = endDateRec
        ? String(
            endDateRec.finalDailyStatus ||
              endDateRec.initialDailyStatus ||
              'NONE',
          )
        : 'NONE';

      const evaluable = Math.max(0, memberTotalCommitments - memberCancelled);
      const completionRatioPct =
        evaluable > 0 ? Math.round((memberCompleted / evaluable) * 100) : 0;

      return {
        userId: uid,
        fullName: a?.user?.fullName || userRecs[0]?.user?.fullName || uInfo?.fullName || 'Karyawan',
        jobTitle: a?.jobTitle || uInfo?.jobTitle || 'Staf',
        function: a?.function || uInfo?.function || 'Engineering',
        employmentStatus: a?.employmentStatus || uInfo?.employmentStatus || 'PERMANENT',
        isExcusedToday: excusedOnEndDateUserIds.has(uid),
        submittedMorningDays,
        submittedEodDays,
        latestMorningSubmitted: Boolean(
          endDateRec && (endDateRec.isMorningSubmitted || endDateRec.morningSubmittedAt),
        ),
        latestEodSubmitted: Boolean(
          endDateRec && (endDateRec.isEodSubmitted || endDateRec.eodSubmittedAt),
        ),
        latestRiskStatus,
        totalCommitments: memberTotalCommitments,
        completedCount: memberCompleted,
        partialCount: memberPartial,
        notCompletedCount: memberNotCompleted,
        cancelledCount: memberCancelled,
        pendingCount: memberPending,
        additionalWorksCount: memberAddCount,
        additionalCompletedCount: memberAddCompleted,
        carryOverCount: memberCarryOver,
        recurringCarryOverCount: memberRecurringCarryOver,
        activeBlockersCount: activeBlockersByUserId.get(uid) || 0,
        completionRatioPct,
        items: items.slice(0, 30),
      };
    });

    teamOutputs.sort(
      (a, b) =>
        b.recurringCarryOverCount - a.recurringCarryOverCount ||
        b.activeBlockersCount - a.activeBlockersCount ||
        a.completionRatioPct - b.completionRatioPct ||
        a.fullName.localeCompare(b.fullName),
    );

    // Daftar pemeriksaan pengajuan 0 Komitmen (Fase 1.4 / R-01, K-04, K-06)
    const nowInstant =
      typeof this.clockService.now === 'function' ? this.clockService.now() : new Date();
    const todayWibStr =
      typeof this.clockService.todayString === 'function'
        ? this.clockService.todayString('Asia/Jakarta')
        : range.endStr;
    const currentWibTimeStr = nowInstant.toLocaleTimeString('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    const zeroCommitmentReviews = (todayRecords as any[])
      .filter(
        (r) =>
          r.morningSubmittedAt != null &&
          r.initialDailyStatus === 'NOT_APPLICABLE_NO_COMMITMENT' &&
          (!Array.isArray(r.commitments) || r.commitments.length === 0),
      )
      .map((r) => {
        const uid = String(r.userId || '');
        const a = assignmentByUserId.get(uid);
        const uInfo = userJobMap.get(uid);
        const workDateStr = toDateKey(r.workDate) || todayWibStr;
        const reviewStatus = String(r.zeroCommitmentReviewStatus || 'PENDING');
        const reopenedUntilIso = r.morningReopenedUntil
          ? new Date(r.morningReopenedUntil).toISOString()
          : null;
        const isReopenExpired =
          reviewStatus === 'REJECTED_REOPENED' &&
          r.morningReopenedUntil != null &&
          new Date(r.morningReopenedUntil) <= nowInstant;
        const eodLockCutoff = String(
          (r.policySnapshot as any)?.eodLockCutoff || '21:00',
        );
        const canReopenToday =
          workDateStr === todayWibStr &&
          !r.eodSubmittedAt &&
          currentWibTimeStr <= eodLockCutoff;

        return {
          recordId: r.id,
          userId: uid,
          fullName: r.user?.fullName || a?.user?.fullName || uInfo?.fullName || 'Karyawan',
          jobTitle: a?.jobTitle || (r.orgContextSnapshot as any)?.jobTitle || uInfo?.jobTitle || 'Staf',
          function: a?.function || (r.orgContextSnapshot as any)?.function || uInfo?.function || 'Engineering',
          workDate: workDateStr,
          morningSubmittedAt: r.morningSubmittedAt
            ? new Date(r.morningSubmittedAt).toISOString()
            : null,
          zeroCommitmentReason: r.zeroCommitmentReason || '',
          reviewStatus,
          reviewedByName: r.zeroCommitmentReviewedBy?.fullName || null,
          reviewedAt: r.zeroCommitmentReviewedAt
            ? new Date(r.zeroCommitmentReviewedAt).toISOString()
            : null,
          reviewNote: r.zeroCommitmentReviewNote || null,
          morningReopenedUntil: reopenedUntilIso,
          isReopenExpired,
          canReopenToday,
          canReview: Boolean(!options?.userId || uid !== options.userId),
          additionalWorksCount: Array.isArray(r.additionalWorks) ? r.additionalWorks.length : 0,
        };
      });

    const zeroReviewOrderRank = (item: { reviewStatus: string; isReopenExpired: boolean }) => {
      if (item.reviewStatus === 'PENDING') return 0;
      if (item.reviewStatus === 'REJECTED_REOPENED' && item.isReopenExpired) return 1;
      if (item.reviewStatus === 'REJECTED_REOPENED') return 2;
      if (item.reviewStatus === 'REJECTED_VIOLATION') return 3;
      return 4;
    };
    zeroCommitmentReviews.sort(
      (a, b) =>
        zeroReviewOrderRank(a) - zeroReviewOrderRank(b) ||
        b.workDate.localeCompare(a.workDate) ||
        a.fullName.localeCompare(b.fullName),
    );

    return {
      date: range.endStr,
      period: range.period,
      dateRange: { startDate: range.startStr, endDate: range.endStr },
      dayContext: {
        dayCategory: isEndDateWeekend
          ? 'WEEKEND'
          : endDateHoliday
            ? 'HOLIDAY'
            : 'REGULAR_WORKDAY',
        holidayName: endDateHoliday?.holidayName || null,
        isOptionalWorkday: isEndDateNonMandatoryDay,
      },
      totalEmployees: eligibleEmployees,
      exemptedOrLeaveCount,
      checkedInCount,
      eodSubmittedCount,
      participationRate,
      // Field kompatibel untuk frontend PulseDashboardView.vue:
      submittedCount: checkedInCount,
      noSubmissionCount,
      amberCommitmentsCount: amberCount,
      redCommitmentsCount: redCount,
      unacknowledgedBlockersCount,
      completionRatePercent: participationRate,
      isProjectLead,
      callerFunction,
      accessibleDivisions: headAllowedFunctions.map((fn) => ({
        value: fn,
        label: formatCanonicalDivisionLabel(fn),
      })),
      ledProjects: callerLedMappings.map((m) => ({
        projectCode: m.projectCode,
        projectName: m.projectName,
      })),
      availableProjects,
      attentionItems,
      outputSummary,
      notSubmittedList,
      carryOverList,
      warnings,
      teamOutputs,
      zeroCommitmentReviews,
      commitments: {
        total: allCommitments.length,
        greenCount,
        amberCount,
        redCount,
      },
      outcomes: {
        completedCount,
        partialCount,
        notCompletedCount,
        cancelledCount,
      },
      blockers: {
        totalOpen: openBlockers.length,
        criticalCount: criticalBlockersCount,
      },
    };
  }

  /**
   * Mengambil pemantauan risiko portofolio proyek (Prototipe 13).
   */
  async getProjectRiskOverview(actor?: { userId?: string; userRole?: string }) {
    const nowDate = this.clockService?.now
      ? this.clockService.now()
      : this.clockService?.currentDate
        ? this.clockService.currentDate()
        : new Date();
    const today = toJakartaDateOnly(nowDate);

    // 1. Ambil seluruh project authority mappings aktif pada tanggal WIB hari ini
    const mappings = await this.prisma.projectAuthorityMapping.findMany({
      where: {
        effectiveDate: { lte: today },
        OR: [{ endDate: null }, { endDate: { gt: today } }],
      },
      include: {
        projectManager: { select: { id: true, fullName: true, email: true } },
        escalationReviewer: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { projectCode: 'asc' },
    });

    const managerialRoles = new Set<string>([
      CanonicalRole.SUPERVISOR,
      CanonicalRole.HEAD,
      CanonicalRole.HRGA,
      CanonicalRole.CEO_MANAGEMENT,
      CanonicalRole.SYSTEM_ADMIN,
    ]);
    if (actor?.userRole && !managerialRoles.has(actor.userRole)) {
      const isActiveLead = mappings.some(
        (m) => Boolean(actor.userId) && m.projectManagerId === actor.userId,
      );
      if (!isActiveLead) {
        throw new AppException({
          statusCode: HttpStatus.FORBIDDEN,
          code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
          message: 'Anda tidak memiliki kewenangan untuk mengakses Radar Risiko Proyek.',
        });
      }
    }

    // 2. Ambil seluruh open blockers
    const allOpenBlockers = await this.prisma.blockerTicket.findMany({
      where: {
        status: {
          in: [
            BlockerStatus.OPEN,
            BlockerStatus.ACKNOWLEDGED,
            BlockerStatus.IN_PROGRESS,
            BlockerStatus.PAUSED,
          ],
        },
      },
      include: {
        assignedOwner: { select: { id: true, fullName: true } },
      },
    });

    // 3. Ambil komitmen aktif hari ini (tanggal kalender WIB)
    const todayRecords = await this.prisma.dailyAccountabilityRecord.findMany({
      where: { workDate: today },
      include: { commitments: true },
    });

    const severityLabels: Record<string, string> = {
      CRITICAL: 'Kritis',
      HIGH: 'Tinggi',
      MEDIUM: 'Sedang',
      LOW: 'Rendah',
    };

    return mappings.map((prj) => {
      // Hitung komitmen aktif pada proyek ini
      let activeCommitmentsCount = 0;
      for (const r of todayRecords) {
        const snap = (r.orgContextSnapshot as any) || {};
        const cMeta = snap.commitmentMeta || {};
        for (const c of r.commitments || []) {
          const pCode = cMeta[String(c.sequenceNo)]?.projectCode || null;
          if (pCode && pCode.toUpperCase() === prj.projectCode.toUpperCase()) {
            activeCommitmentsCount++;
          }
        }
      }

      // Hitung blocker terbuka untuk proyek ini
      const prjBlockers = allOpenBlockers.filter(
        (b) => b.projectCodeReference && b.projectCodeReference.toUpperCase() === prj.projectCode.toUpperCase(),
      );
      const criticalCount = prjBlockers.filter((b) => b.severity === BlockerSeverity.CRITICAL).length;
      const highCount = prjBlockers.filter((b) => b.severity === BlockerSeverity.HIGH).length;

      let riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'LOW';
      if (criticalCount > 0) riskLevel = 'CRITICAL';
      else if (highCount > 0 || prjBlockers.length >= 3) riskLevel = 'HIGH';
      else if (prjBlockers.length > 0) riskLevel = 'MEDIUM';

      // Health Score: 100 base, dikurangi penalti blocker (CRITICAL -40, HIGH -25, MEDIUM -15, LOW -5)
      let penalty = 0;
      for (const b of prjBlockers) {
        if (b.severity === BlockerSeverity.CRITICAL) penalty += 40;
        else if (b.severity === BlockerSeverity.HIGH) penalty += 25;
        else if (b.severity === BlockerSeverity.MEDIUM) penalty += 15;
        else penalty += 5;
      }
      const healthScore = Math.max(0, 100 - penalty);

      const topBlocker = [...prjBlockers].sort((a, b) => {
        const ranks = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
        return ranks[b.severity] - ranks[a.severity];
      })[0];

      const divisions: string[] =
        Array.isArray((prj as any).involvedFunctions) && (prj as any).involvedFunctions.length > 0
          ? (prj as any).involvedFunctions
          : prj.involvedFunction
            ? [prj.involvedFunction]
            : [];
      const divisionLabels = divisions.map((d) => formatCanonicalDivisionLabel(d));

      return {
        id: prj.id,
        code: prj.projectCode,
        projectCode: prj.projectCode,
        name: prj.projectName,
        projectName: prj.projectName,
        involvedFunctions: divisions,
        clientName: divisionLabels.join(', '),
        leadName: prj.projectManager?.fullName || 'Project Lead',
        activeCommitmentsCount,
        openBlockersCount: prjBlockers.length,
        totalBlockers: prjBlockers.length,
        criticalCount,
        highCount,
        riskLevel,
        healthScore,
        topBlockerTitle: topBlocker
          ? `[${severityLabels[topBlocker.severity] || topBlocker.severity}] ${this.formatBlockerSummaryText(topBlocker.description).slice(0, 80)}`
          : undefined,
      };
    });
  }

  /**
   * Mengambil Feed Dukungan Lintas Fungsi hari ini (WIB) dari tabel support_contributions.
   * Hanya menampilkan kontribusi bantuan nyata (PEER_SUPPORT), tidak mencampur entri sistem
   * (seperti penutupan tiket, pengembalian tiket, solusi PIC, atau terima risiko), serta
   * menyaring sesuai cakupan (team / function / management) & filter proyek/divisi.
   */
  async getSupportFeed(options?: PulseQueryOptions) {
    if (!(this.prisma as any).supportContribution?.findMany) {
      return [];
    }

    const range = this.resolvePeriodRange(options?.period);
    const today = this.clockService?.currentDate
      ? this.clockService.currentDate()
      : new Date(range.endStr);

    let activeAssignments: any[] = [];
    if ((this.prisma as any).organizationalAssignment?.findMany) {
      activeAssignments =
        (await (this.prisma as any).organizationalAssignment.findMany({
          where: {
            effectiveDate: { lte: today },
            OR: [{ endDate: null }, { endDate: { gte: today } }],
            user: { status: UserStatus.ACTIVE },
          },
          select: { userId: true, function: true, role: true, employmentStatus: true, directManagerId: true },
        })) || [];
    }

    const callerAssignment = options?.userId
      ? activeAssignments.find((a) => a.userId === options.userId)
      : null;
    const callerFunction = callerAssignment?.function || options?.userFunction || null;
    const callerRole = callerAssignment?.role || options?.userRole || null;
    const headAllowedFunctions =
      callerRole === CanonicalRole.HEAD
        ? await this.resolveHeadAllowedFunctions(options?.userId, callerFunction, today)
        : callerFunction
          ? [callerFunction]
          : [];

    this.assertHeadDivisionScope(
      options?.scope,
      callerRole,
      headAllowedFunctions,
      options?.filterFunction,
    );

    const rows =
      (await this.prisma.supportContribution.findMany({
        where: {
          createdAt: {
            gte: range.startTimestamp,
            lte: range.endTimestamp,
          },
        },
        include: {
          supporter: { select: { id: true, fullName: true } },
          blocker: {
            select: {
              id: true,
              description: true,
              raisedByUserId: true,
              assignedOwnerId: true,
              projectCodeReference: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      })) || [];

    const SYSTEM_ACTION_LABELS = new Set([
      'Dikembalikan oleh Pelapor (Belum Memadai)',
      'Solusi Diberikan oleh Penanggung Jawab',
      'Dikonfirmasi & Ditutup oleh Pelapor',
    ]);

    const peerRows = rows.filter((row: any) => {
      const act = String(row?.actionTaken || '').trim();
      if (!act) return false;
      if (SYSTEM_ACTION_LABELS.has(act)) return false;
      if (act.startsWith('[PIC_ACCEPTED_RISK]')) return false;
      if (
        act.startsWith('[TICKET_PAUSED]') ||
        act.startsWith('[TICKET_RESUMED]') ||
        act.startsWith('[SLA_MODE_CHANGED]')
      )
        return false;
      return true;
    });

    if (peerRows.length === 0) {
      return [];
    }

    let projectMappings: any[] = [];
    if ((this.prisma as any).projectAuthorityMapping?.findMany) {
      projectMappings =
        (await (this.prisma as any).projectAuthorityMapping.findMany({
          where: {
            effectiveDate: { lte: today },
            OR: [{ endDate: null }, { endDate: { gt: today } }],
          },
          select: {
            projectCode: true,
            projectManagerId: true,
            involvedFunction: true,
            involvedFunctions: true,
          },
        })) || [];
    }
    const effectiveScope =
      options?.scope ||
      (callerRole === CanonicalRole.HEAD
        ? 'function'
        : callerRole === CanonicalRole.CEO_MANAGEMENT ||
            callerRole === CanonicalRole.SYSTEM_ADMIN ||
            callerRole === CanonicalRole.HRGA
          ? 'management'
          : 'team');

    const normalizeFn = (val?: string | null) => String(val || '').trim().toLowerCase();
    const targetProject =
      options?.projectCode && options.projectCode !== 'ALL'
        ? options.projectCode.trim().toUpperCase()
        : null;

    let filteredRows = peerRows;

    // Filter per proyek eksplisit jika dipilih
    if (targetProject) {
      filteredRows = filteredRows.filter(
        (r: any) =>
          String(r.blocker?.projectCodeReference || '')
            .trim()
            .toUpperCase() === targetProject,
      );
    }

    // Filter per Status Karyawan jika dipilih
    const targetEmpStatus =
      options?.employmentStatus && options.employmentStatus !== 'ALL'
        ? options.employmentStatus.toUpperCase()
        : null;
    if (targetEmpStatus && activeAssignments.length > 0) {
      const empIds = new Set(
        activeAssignments
          .filter(
            (a) =>
              String((a as any).employmentStatus || 'PERMANENT').toUpperCase() ===
              targetEmpStatus,
          )
          .map((a) => a.userId),
      );
      filteredRows = filteredRows.filter(
        (r: any) =>
          empIds.has(r.supporterUserId) || empIds.has(r.blocker?.raisedByUserId),
      );
    }

    if (effectiveScope === 'function') {
      const headAllowed =
        callerRole === CanonicalRole.HEAD
          ? await this.resolveHeadAllowedFunctions(options?.userId, callerFunction, today)
          : callerFunction
            ? [callerFunction]
            : [];
      const targetDivs: string[] =
        callerRole === CanonicalRole.HEAD
          ? options?.filterFunction &&
            options.filterFunction !== 'ALL' &&
            headAllowed.includes(options.filterFunction)
            ? [options.filterFunction]
            : headAllowed
          : options?.filterFunction && options.filterFunction !== 'ALL'
            ? [options.filterFunction]
            : callerFunction
              ? [callerFunction]
              : [];
      if (targetDivs.length > 0 && activeAssignments.length > 0) {
        const normalizedTargetDivs = targetDivs.map((d) => normalizeFn(d));
        const divUserIds = new Set(
          activeAssignments
            .filter(
              (a) =>
                normalizedTargetDivs.includes(normalizeFn(a.function)) ||
                (callerRole === CanonicalRole.HEAD &&
                  options?.userId &&
                  a.directManagerId === options.userId),
            )
            .map((a) => a.userId),
        );
        if (options?.userId) divUserIds.add(options.userId);
        filteredRows = filteredRows.filter(
          (r: any) =>
            divUserIds.has(r.supporterUserId) ||
            divUserIds.has(r.blocker?.raisedByUserId) ||
            divUserIds.has(r.blocker?.assignedOwnerId),
        );
      }
    } else if (effectiveScope === 'management') {
      if (options?.filterFunction && options.filterFunction !== 'ALL' && activeAssignments.length > 0) {
        const divUserIds = new Set(
          activeAssignments
            .filter((a) => normalizeFn(a.function) === normalizeFn(options.filterFunction))
            .map((a) => a.userId),
        );
        filteredRows = filteredRows.filter(
          (r: any) =>
            divUserIds.has(r.supporterUserId) ||
            divUserIds.has(r.blocker?.raisedByUserId) ||
            divUserIds.has(r.blocker?.assignedOwnerId),
        );
      }
    } else if (effectiveScope === 'team' && options?.userId) {
      const ledProjectCodes = new Set(
        projectMappings
          .filter((m) => m.projectManagerId === options.userId && m.projectCode)
          .map((m) => String(m.projectCode).trim().toUpperCase()),
      );
      const callerDivUserIds = new Set(
        callerFunction
          ? activeAssignments
              .filter((a) => normalizeFn(a.function) === normalizeFn(callerFunction))
              .map((a) => a.userId)
          : [],
      );
      callerDivUserIds.add(options.userId);

      if (ledProjectCodes.size > 0 || callerDivUserIds.size > 0) {
        filteredRows = filteredRows.filter((r: any) => {
          const pCode = String(r.blocker?.projectCodeReference || '')
            .trim()
            .toUpperCase();
          if (pCode && ledProjectCodes.has(pCode)) return true;
          return (
            r.supporterUserId === options.userId ||
            r.blocker?.raisedByUserId === options.userId ||
            r.blocker?.assignedOwnerId === options.userId ||
            (ledProjectCodes.size === 0 &&
              (callerDivUserIds.has(r.supporterUserId) ||
                callerDivUserIds.has(r.blocker?.raisedByUserId) ||
                callerDivUserIds.has(r.blocker?.assignedOwnerId)))
          );
        });
      }
    }

    const cleanActionTaken = (raw?: string | null): string => {
      let text = String(raw || '').trim();
      for (const prefix of [
        '[SUPPORT_RESOLVED_CLOSED]',
        '[SUPPORT_ACCEPTED_PROGRESS]',
        '[SUPPORT_REJECTED]',
      ]) {
        if (text.startsWith(prefix)) {
          text = text.slice(prefix.length).trim();
        }
      }
      return text;
    };

    const cleanResultNote = (raw?: string | null): string => {
      let text = String(raw || '').trim();
      for (const marker of ['\n[CATATAN_PROGRES_PELAPOR]: ', '\n[CATATAN_PENOLAKAN_PELAPOR]: ']) {
        const idx = text.indexOf(marker);
        if (idx !== -1) {
          text = text.slice(0, idx).trim();
        }
      }
      return text;
    };

    const extractBlockerTitle = (rawDescription?: string | null): string => {
      const raw = String(rawDescription || '').trim();
      if (!raw) return 'Tiket Kendala';
      const withoutExpectation = raw.replace(/\s*\(Ekspektasi:\s*[^)]*\)\s*$/i, '').trim();
      const parsed = extractBalancedBracketPrefix(withoutExpectation);
      if (parsed && parsed.title) {
        return parsed.title;
      }
      return withoutExpectation.slice(0, 120);
    };

    return filteredRows.slice(0, 20).map((row: any) => ({
      id: row.id,
      supporterName: row.supporter?.fullName || 'Rekan Tim',
      blockerTitle: extractBlockerTitle(row.blocker?.description),
      actionTaken: cleanActionTaken(row.actionTaken),
      resultNote: cleanResultNote(row.resultNote),
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : String(row.createdAt || new Date().toISOString()),
    }));
  }

  private formatBlockerSummaryText(rawDescription?: string | null): string {
    const raw = (rawDescription || '').trim();
    if (!raw) return '';
    const withoutExpectation = raw.replace(/\s*\(Ekspektasi:\s*[^)]*\)\s*$/i, '').trim();
    const parsed = extractBalancedBracketPrefix(withoutExpectation);
    if (parsed) {
      return parsed.body ? `${parsed.title} — ${parsed.body}` : parsed.title;
    }
    return withoutExpectation;
  }
}