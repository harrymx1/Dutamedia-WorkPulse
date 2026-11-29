import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { toJakartaDateOnly } from '../../common/time/date-only.util';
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

export type DashboardPeriod = 'today' | 'yesterday' | 'week';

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
      period === 'yesterday' || period === 'week' ? period : 'today';

    const endDate = new Date(`${todayStr}T00:00:00.000Z`);
    let startDate = new Date(endDate);

    if (normalizedPeriod === 'yesterday') {
      startDate.setUTCDate(startDate.getUTCDate() - 1);
      endDate.setUTCDate(endDate.getUTCDate() - 1);
    } else if (normalizedPeriod === 'week') {
      startDate.setUTCDate(startDate.getUTCDate() - 6);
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

  private assertHeadDivisionScope(
    scope: string | undefined,
    callerRole: string | null | undefined,
    callerFunction: string | null | undefined,
    filterFunction?: string,
  ) {
    if (
      scope === 'function' &&
      callerRole === CanonicalRole.HEAD &&
      filterFunction &&
      filterFunction !== 'ALL' &&
      callerFunction &&
      filterFunction !== callerFunction
    ) {
      throw new AppException({
        statusCode: HttpStatus.FORBIDDEN,
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: `Sebagai Head Divisi ${callerFunction}, Anda tidak memiliki akses ke data Divisi ${filterFunction}.`,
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

    // Default projects fallback
    const defaultProjects = [
      { projectCode: 'PRJ-PORTAL', projectName: 'Website Customer Portal & Client Billing' },
      { projectCode: 'PRJ-CORE', projectName: 'Enterprise Core Engine & Identity Sync' },
      { projectCode: 'PRJ-MOBILE', projectName: 'WorkPulse Mobile Apps — iOS & Android' },
    ];

    // Ambil pemetaan proyek aktif jika tersedia di Prisma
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
    for (const p of [...projectMappings, ...defaultProjects]) {
      if (p.projectCode && !projectMap.has(p.projectCode)) {
        projectMap.set(p.projectCode, p.projectName);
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

    // Penegakan otorisasi lintas divisi untuk HEAD pada scope=function
    this.assertHeadDivisionScope(
      options?.scope,
      callerRole,
      callerFunction,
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
        commitments: true,
        user: { select: { id: true, fullName: true } },
      },
    });

    // Data cuti disetujui & dispensasi aktif pada periode terpilih (FR-27)
    let approvedLeaves: Array<{ userId: string }> = [];
    if ((this.prisma as any).leaveRequest?.findMany) {
      approvedLeaves =
        (await (this.prisma as any).leaveRequest.findMany({
          where: {
            status: LeaveStatus.APPROVED,
            startDate: { lte: range.startDate },
            endDate: { gte: range.endDate },
            user: { status: UserStatus.ACTIVE },
          },
          select: { userId: true },
        })) || [];
    }

    let activeExemptions: Array<{ userId: string }> = [];
    if ((this.prisma as any).boundedExemption?.findMany) {
      activeExemptions =
        (await (this.prisma as any).boundedExemption.findMany({
          where: {
            startDate: { lte: range.startDate },
            OR: [{ endDate: null }, { endDate: { gte: range.endDate } }],
            user: { status: UserStatus.ACTIVE },
          },
          select: { userId: true },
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
    if (options?.scope === 'function') {
      targetDivision =
        callerRole === CanonicalRole.HEAD
          ? callerFunction
          : options.filterFunction && options.filterFunction !== 'ALL'
            ? options.filterFunction
            : callerFunction;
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
    if (targetDivision) {
      const normalizedTarget = targetDivision.toLowerCase().replace(/[^a-z0-9]/g, '');
      divisionUserIds = new Set(
        activeAssignments
          .filter((a) => {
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

      const involvedFunctions = new Set(
        projectMappings
          .filter((m) => activeProjectCodes.has(m.projectCode.toUpperCase()))
          .map((m) => m.involvedFunction),
      );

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
    const excusedUserIds = new Set<string>();
    for (const lr of approvedLeaves) {
      if (lr?.userId) excusedUserIds.add(lr.userId);
    }
    for (const ex of activeExemptions) {
      if (ex?.userId) excusedUserIds.add(ex.userId);
    }
    for (const r of todayRecords as any[]) {
      if (
        r?.userId &&
        (r.morningTiming === TimingStatus.APPROVED_LEAVE ||
          r.morningTiming === TimingStatus.EXEMPTED)
      ) {
        excusedUserIds.add(r.userId);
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

    // Breakdown Outcome EOD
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

    const criticalBlockersCount = openBlockers.filter(
      (b: any) => b.severity === BlockerSeverity.CRITICAL,
    ).length;
    const unacknowledgedBlockersCount = openBlockers.filter(
      (b: any) => b.status === BlockerStatus.OPEN,
    ).length;

    const participationRate =
      eligibleEmployees > 0
        ? Math.min(100, Math.round((checkedInCount / eligibleEmployees) * 100))
        : 0;
    const noSubmissionCount = Math.max(0, eligibleEmployees - checkedInCount);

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

        if (c.initialRisk === CommitmentRisk.RED || c.initialRisk === CommitmentRisk.AMBER) {
          const pCode = cMeta[String(c.sequenceNo)]?.projectCode || null;
          attentionItems.push({
            id: c.id || `${r.id}-${c.sequenceNo}`,
            userName,
            jobTitle,
            function: funcName,
            employmentStatus: empStatus,
            projectCode: pCode,
            level: c.initialRisk === CommitmentRisk.RED ? 'RED' : 'AMBER',
            badgeLabel:
              c.initialRisk === CommitmentRisk.RED ? 'Komitmen Merah (Kritis)' : 'Komitmen Kuning (Waspada)',
            description: c.knownBlockerNote || c.taskText,
            supportNote: c.supportNeeded || `Tugas: ${c.taskText}`,
            actionUrl: c.initialRisk === CommitmentRisk.RED ? '/blockers' : '/coaching',
            actionLabel: c.initialRisk === CommitmentRisk.RED ? 'Bantu' : 'Catat',
          });
        }
      }
    }

    return {
      date: range.endStr,
      period: range.period,
      dateRange: { startDate: range.startStr, endDate: range.endStr },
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
      ledProjects: callerLedMappings.map((m) => ({
        projectCode: m.projectCode,
        projectName: m.projectName,
      })),
      availableProjects,
      attentionItems,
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

      return {
        id: prj.id,
        code: prj.projectCode,
        projectCode: prj.projectCode,
        name: prj.projectName,
        projectName: prj.projectName,
        clientName: prj.involvedFunction,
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
          select: { userId: true, function: true, role: true, employmentStatus: true },
        })) || [];
    }

    const callerAssignment = options?.userId
      ? activeAssignments.find((a) => a.userId === options.userId)
      : null;
    const callerFunction = callerAssignment?.function || options?.userFunction || null;
    const callerRole = callerAssignment?.role || options?.userRole || null;

    this.assertHeadDivisionScope(
      options?.scope,
      callerRole,
      callerFunction,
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
      if (act.startsWith('[TICKET_PAUSED]') || act.startsWith('[TICKET_RESUMED]')) return false;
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
          select: { projectCode: true, projectManagerId: true, involvedFunction: true },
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
      const targetDiv =
        callerRole === CanonicalRole.HEAD
          ? callerFunction
          : options?.filterFunction && options.filterFunction !== 'ALL'
            ? options.filterFunction
            : callerFunction;
      if (targetDiv && activeAssignments.length > 0) {
        const divUserIds = new Set(
          activeAssignments
            .filter((a) => normalizeFn(a.function) === normalizeFn(targetDiv))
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
      const match = withoutExpectation.match(/^\[(.+?)\]\s*(.*)$/s);
      if (match && match[1]?.trim()) {
        return match[1].trim();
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
    const match = withoutExpectation.match(/^\[(.+?)\]\s*(.*)$/s);
    if (match) {
      const title = match[1].trim();
      const body = match[2].trim();
      return body ? `${title} — ${body}` : title;
    }
    return withoutExpectation;
  }
}