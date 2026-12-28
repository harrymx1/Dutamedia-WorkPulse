import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import {
  BlockerStatus,
  CanonicalFunction,
  ContinuationStatus,
  EvidenceStage,
  LeaveStatus,
  NotificationChannel,
  NotificationStatus,
  OvertimeOutcome,
  OvertimeReportType,
  PointApprovalStatus,
  PointLedgerStatus,
  PolicyCategory,
  TaskPriorityLevel,
  WorkWeight,
  ZeroCommitmentReviewStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { PolicyService } from '../../policy/services/policy.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  CANONICAL_POLICY_FALLBACKS,
  PointSystemPolicyConfig,
  resolveCalendarDayContext,
} from '../../policy/policy.constants';
import {
  WorkEvidenceService,
  WORK_EVIDENCE_METADATA_SELECT,
  assertSmartMandatoryBeforeEvidence,
  enrichWorkItemWithEvidences,
  normalizeEvidenceLinks,
  MAX_EVIDENCES_PER_STAGE,
} from './work-evidence.service';
import { PointLedgerEngineService } from '../../points/services/point-ledger-engine.service';
import { AiWeightRecommendationService } from '../../ai/services/ai-weight-recommendation.service';
import { assertUserIsNotIntern } from '../../organization/utils/employment-status.util';
import { CreateOvertimeReportDto, UpdateOvertimeReportDto } from '../dto/overtime-report.dto';
import {
  canViewerAccessBlocker,
  filterBlockersByVisibilityScope,
} from '../utils/blocker-visibility.util';

const ACTIVE_BLOCKER_STATUSES: BlockerStatus[] = [
  BlockerStatus.OPEN,
  BlockerStatus.ACKNOWLEDGED,
  BlockerStatus.IN_PROGRESS,
  BlockerStatus.PAUSED,
];

function toIsoDate(d: Date): string {
  return d.toISOString().split('T')[0];
}

function getJakartaTimeHHmm(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const h = parts.find((p) => p.type === 'hour')?.value || '00';
  const m = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${h === '24' ? '00' : h}:${m}`;
}

function isWeekendDateStr(dateStr: string): boolean {
  const day = new Date(`${dateStr}T12:00:00+07:00`).getUTCDay();
  return day === 0 || day === 6;
}

function countWorkdaysAfter(
  fromDateStr: string,
  toDateStr: string,
  holidaySet: Set<string>,
): number {
  if (toDateStr <= fromDateStr) return 0;
  const cursor = new Date(`${fromDateStr}T12:00:00+07:00`);
  const end = new Date(`${toDateStr}T12:00:00+07:00`);
  let count = 0;
  cursor.setUTCDate(cursor.getUTCDate() + 1);
  while (cursor <= end) {
    const ds = toIsoDate(cursor);
    if (!isWeekendDateStr(ds) && !holidaySet.has(ds)) {
      count += 1;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

function computeDurationMinutes(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(':').map((n) => Number(n));
  const [eh, em] = endTime.split(':').map((n) => Number(n));
  const startMin = sh * 60 + sm;
  let endMin = eh * 60 + em;
  if (endMin <= startMin) {
    // Melewati tengah malam (mis. 22:00 -> 01:00)
    endMin += 1440;
  }
  return endMin - startMin;
}

function assertOvertimeAfterEvidence(params: {
  afterEvidenceIds?: string[] | null;
  afterEvidenceLinks?: string[] | null;
}): void {
  const fileCount = Array.isArray(params.afterEvidenceIds)
    ? params.afterEvidenceIds.filter(Boolean).length
    : 0;
  const linkCount = Array.isArray(params.afterEvidenceLinks)
    ? params.afterEvidenceLinks.filter((l) => Boolean(String(l || '').trim())).length
    : 0;

  if (fileCount > MAX_EVIDENCES_PER_STAGE) {
    throw new AppException({
      code: ErrorCode.VALIDATION_FAILED,
      message: `Maksimal ${MAX_EVIDENCES_PER_STAGE} berkas bukti hasil lembur.`,
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }
  if (fileCount + linkCount === 0) {
    throw new AppException({
      code: ErrorCode.VALIDATION_FAILED,
      message:
        'Laporan Lembur wajib menyertakan minimal 1 bukti pekerjaan lembur (berkas, gambar, atau tautan) pada tahap Sesudah.',
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }
}

function enrichOvertimeReportWithMeta(report: any, orgContextSnapshot: any) {
  const otMeta = orgContextSnapshot?.overtimeReportMeta?.[String(report?.id)] || {};
  const { dailyRecord: _dailyRecord, ...rest } = report || {};
  return {
    ...enrichWorkItemWithEvidences(rest, null),
    workDate: toIsoDate(new Date(report.workDate)),
    isManagerAssigned: Boolean(otMeta.isManagerAssigned),
    assignedByUserId: otMeta.assignedByUserId || null,
    assignedByName: otMeta.assignedByName || null,
  };
}

@Injectable()
export class OvertimeReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly policyService: PolicyService,
    private readonly workEvidenceService: WorkEvidenceService,
    @Optional() private readonly pointLedgerEngine?: PointLedgerEngineService,
    @Optional() private readonly aiWeightService?: AiWeightRecommendationService,
  ) {}

  private async resolvePointSystemConfig(targetDate: Date): Promise<PointSystemPolicyConfig> {
    try {
      const pol = await this.policyService.getActivePolicy(PolicyCategory.POINT_SYSTEM, targetDate);
      return {
        ...CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM],
        ...(pol?.configurationValues || {}),
      };
    } catch {
      return CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM];
    }
  }

  private async resolveTimingAndHolidayConfigs(targetDate: Date) {
    const [timingPol, holidayPol] = await Promise.all([
      this.policyService.getActivePolicy(PolicyCategory.CHECKIN_TIMING, targetDate).catch(() => null),
      this.policyService
        .getActivePolicy(PolicyCategory.HOLIDAY_WORK_POLICY, targetDate)
        .catch(() => null),
    ]);
    return {
      timingConfig: timingPol?.configurationValues || CANONICAL_POLICY_FALLBACKS[PolicyCategory.CHECKIN_TIMING],
      holidayConfig:
        holidayPol?.configurationValues || CANONICAL_POLICY_FALLBACKS[PolicyCategory.HOLIDAY_WORK_POLICY],
    };
  }

  private async loadHolidaysMap(startStr: string, endStr: string) {
    const holidays = (this.prisma as any).companyHoliday?.findMany
      ? await (this.prisma as any).companyHoliday.findMany({
          where: {
            holidayDate: {
              gte: new Date(startStr),
              lte: new Date(endStr),
            },
          },
        })
      : [];
    const map = new Map<string, any>();
    for (const h of holidays || []) {
      map.set(toIsoDate(new Date(h.holidayDate)), h);
    }
    return map;
  }

  private async resolveActiveOrg(userId: string, targetDate: Date) {
    if (!(this.prisma as any).organizationalAssignment?.findFirst) return null;
    return (this.prisma as any).organizationalAssignment.findFirst({
      where: {
        userId,
        effectiveDate: { lte: targetDate },
        OR: [{ endDate: null }, { endDate: { gte: targetDate } }],
      },
      orderBy: { effectiveDate: 'desc' },
      select: {
        role: true,
        function: true,
        jobTitle: true,
        directManagerId: true,
      },
    });
  }

  private async resolveLeaveOrExemption(userId: string, date: Date): Promise<string | null> {
    const [leave, exemption] = await Promise.all([
      (this.prisma as any).leaveRequest?.findFirst
        ? (this.prisma as any).leaveRequest.findFirst({
            where: {
              userId,
              status: LeaveStatus.APPROVED,
              startDate: { lte: date },
              endDate: { gte: date },
            },
            select: { leaveType: true },
          })
        : Promise.resolve(null),
      (this.prisma as any).boundedExemption?.findFirst
        ? (this.prisma as any).boundedExemption.findFirst({
            where: {
              userId,
              startDate: { lte: date },
              OR: [{ endDate: null }, { endDate: { gte: date } }],
            },
            select: { exemptionCategory: true },
          })
        : Promise.resolve(null),
    ]);
    if (leave) return 'Cuti Resmi';
    if (exemption) return exemption.exemptionCategory || 'Dispensasi Resmi';
    return null;
  }

  private async resolveReviewerRecipients(params: {
    actorUserId: string;
    directManagerId?: string | null;
    functionName?: CanonicalFunction | string | null;
    workDate: Date;
  }): Promise<string[]> {
    const recipientIds = new Set<string>();

    if (
      params.functionName &&
      (this.prisma as any).temporaryReviewerAssignment?.findMany
    ) {
      try {
        const delegations = await (this.prisma as any).temporaryReviewerAssignment.findMany({
          where: {
            targetFunction: params.functionName,
            effectiveDate: { lte: params.workDate },
            expiryDate: { gte: params.workDate },
          },
          select: { delegateUserId: true },
        });
        for (const d of delegations || []) {
          if (d?.delegateUserId && d.delegateUserId !== params.actorUserId) {
            recipientIds.add(d.delegateUserId);
          }
        }
      } catch {
        // Lewati jika tabel belum tersedia pada mock test
      }
    }

    let cursorManagerId = params.directManagerId || null;
    const visited = new Set<string>([params.actorUserId]);
    let depth = 0;

    while (cursorManagerId && !visited.has(cursorManagerId) && depth < 5) {
      visited.add(cursorManagerId);
      depth += 1;

      const onLeave = (this.prisma as any).leaveRequest?.findFirst
        ? await (this.prisma as any).leaveRequest.findFirst({
            where: {
              userId: cursorManagerId,
              status: LeaveStatus.APPROVED,
              startDate: { lte: params.workDate },
              endDate: { gte: params.workDate },
            },
            select: { id: true },
          })
        : null;

      if (!onLeave) {
        recipientIds.add(cursorManagerId);
        break;
      }

      const upperOrg = (this.prisma as any).organizationalAssignment?.findFirst
        ? await (this.prisma as any).organizationalAssignment.findFirst({
            where: {
              userId: cursorManagerId,
              effectiveDate: { lte: params.workDate },
              OR: [{ endDate: null }, { endDate: { gte: params.workDate } }],
            },
            orderBy: { effectiveDate: 'desc' },
            select: { directManagerId: true },
          })
        : null;
      cursorManagerId = upperOrg?.directManagerId || null;
    }

    return Array.from(recipientIds);
  }

  /**
   * Konteks halaman Laporan Lembur (`/daily/overtime`).
   * Menampilkan daftar tanggal Hari Kerja Normal dalam batas `overtimeReportWindowWorkdays`
   * beserta status kelayakan (Keputusan 1A, 2A, 3A), tugas yang bisa dilanjutkan lembur,
   * laporan terkirim, proyek aktif, tiket Blocker aktif, dan konfigurasi poin.
   */
  async getContext(userId: string, requestedWorkDate?: string) {
    const now = this.clockService.now();
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const todayDate = new Date(todayStr);

    const pointCfg = await this.resolvePointSystemConfig(todayDate);
    const windowWorkdays = Math.max(1, Math.min(5, Number(pointCfg.overtimeReportWindowWorkdays ?? 1)));
    const { timingConfig, holidayConfig } = await this.resolveTimingAndHolidayConfigs(todayDate);
    const currentTimeStr = getJakartaTimeHHmm(now);
    const nextWorkdayCutoff = String(timingConfig?.morningLockCutoff || '09:30');

    // Pindai 14 hari kalender ke belakang untuk mencari seluruh tanggal dalam batas hari kerja
    const scanStart = new Date(`${todayStr}T12:00:00+07:00`);
    scanStart.setUTCDate(scanStart.getUTCDate() - 14);
    const scanStartStr = toIsoDate(scanStart);

    const holidayMap = await this.loadHolidaysMap(scanStartStr, todayStr);
    const holidaySet = new Set<string>(Array.from(holidayMap.keys()));

    const candidateDates: string[] = [];
    const cursor = new Date(`${todayStr}T12:00:00+07:00`);
    for (let i = 0; i <= 14; i++) {
      const ds = toIsoDate(cursor);
      const dist = countWorkdaysAfter(ds, todayStr, holidaySet);
      if (dist <= windowWorkdays) {
        candidateDates.push(ds);
      } else {
        break;
      }
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }

    const activeOrg = await this.resolveActiveOrg(userId, todayDate);

    const dateStatuses: Array<{
      workDate: string;
      dayCategory: string;
      holidayName: string | null;
      isRegularWorkday: boolean;
      hasEodSubmitted: boolean;
      hasApprovedZeroCommitment: boolean;
      exemptionReason: string | null;
      isEligible: boolean;
      ineligibleReason: string | null;
      submittedCount: number;
    }> = [];

    for (const ds of candidateDates) {
      const dObj = new Date(ds);
      const dayCtx = resolveCalendarDayContext({
        dateStr: ds,
        holiday: holidayMap.get(ds) || null,
        timingConfig,
        holidayConfig,
        user: {
          id: userId,
          function: activeOrg?.function || null,
        },
      });
      const isRegularWorkday = dayCtx.dayCategory === 'REGULAR_WORKDAY';
      const exemptionReason = isRegularWorkday
        ? await this.resolveLeaveOrExemption(userId, dObj)
        : null;

      const rec = (this.prisma as any).dailyAccountabilityRecord?.findUnique
        ? await (this.prisma as any).dailyAccountabilityRecord.findUnique({
            where: { userId_workDate: { userId, workDate: dObj } },
            select: {
              id: true,
              eodSubmittedAt: true,
              zeroCommitmentReviewStatus: true,
            },
          })
        : null;

      const hasEodSubmitted = Boolean(rec?.eodSubmittedAt);
      const hasApprovedZeroCommitment =
        rec?.zeroCommitmentReviewStatus === ZeroCommitmentReviewStatus.APPROVED;

      const submittedCount = (this.prisma as any).overtimeReport?.count
        ? await (this.prisma as any).overtimeReport.count({
            where: { userId, workDate: dObj },
          })
        : 0;

      const workdaysPassedForDate = countWorkdaysAfter(ds, todayStr, holidaySet);
      const isPastNextWorkdayCutoff =
        workdaysPassedForDate === windowWorkdays && currentTimeStr > nextWorkdayCutoff;

      let ineligibleReason: string | null = null;
      if (!isRegularWorkday) {
        ineligibleReason =
          dayCtx.dayCategory === 'WEEKEND'
            ? 'Sabtu dan Minggu bukan hari tambahan poin lembur.'
            : dayCtx.dayCategory === 'HOLIDAY_EXPECTED_WORK'
              ? `Anda masuk kelompok yang diwajarkan bertugas pada Tanggal Merah (${dayCtx.holidayName || 'Hari Libur'}).`
              : `Tanggal Merah (${dayCtx.holidayName || 'Hari Libur'}) memakai Klaim Kerja Tanggal Merah di Evaluasi Sore, bukan Laporan Lembur.`;
      } else if (isPastNextWorkdayCutoff) {
        ineligibleReason = `Batas pengiriman susulan Laporan Lembur untuk tanggal ${ds} sudah lewat (maksimal pukul ${nextWorkdayCutoff} WIB pada hari kerja berikutnya).`;
      } else if (exemptionReason) {
        ineligibleReason = `Anda tercatat ${exemptionReason} pada tanggal ini.`;
      } else if (!hasEodSubmitted && !hasApprovedZeroCommitment) {
        ineligibleReason =
          'Kirim Evaluasi Sore pada tanggal ini terlebih dahulu sebelum mengisi Laporan Lembur.';
      }

      dateStatuses.push({
        workDate: ds,
        dayCategory: dayCtx.dayCategory,
        holidayName: dayCtx.holidayName,
        isRegularWorkday,
        hasEodSubmitted,
        hasApprovedZeroCommitment,
        exemptionReason,
        isEligible: ineligibleReason === null,
        ineligibleReason,
        submittedCount,
      });
    }

    // Butir 2.6: Tanggal hari ini selalu tampil; tanggal lampau hanya tampil bila masih layak diisi (isEligible === true)
    const visibleDates = dateStatuses.filter(
      (d) => d.workDate === todayStr || d.isEligible === true,
    );

    const validRequested =
      requestedWorkDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedWorkDate)
        ? dateStatuses.find((d) => d.workDate === requestedWorkDate)
        : null;
    const selectedStatus =
      validRequested ||
      visibleDates.find((d) => d.isEligible) ||
      visibleDates[0] ||
      dateStatuses[0] || {
        workDate: todayStr,
        dayCategory: 'REGULAR_WORKDAY',
        holidayName: null,
        isRegularWorkday: true,
        hasEodSubmitted: false,
        hasApprovedZeroCommitment: false,
        exemptionReason: null,
        isEligible: false,
        ineligibleReason: 'Kirim Evaluasi Sore terlebih dahulu sebelum mengisi Laporan Lembur.',
        submittedCount: 0,
      };

    const selectedDateObj = new Date(selectedStatus.workDate);

    // Tugas yang dapat dilanjutkan secara lembur pada selectedWorkDate
    const continuableTasks: Array<{
      reportType: OvertimeReportType;
      sourceId: string;
      sequenceNo: number | null;
      taskText: string;
      outcome: string;
      weight: string;
      priorityLevel: string;
      projectCode: string | null;
      linkedBlockerId: string | null;
    }> = [];

    let submittedReports: any[] = [];
    if ((this.prisma as any).dailyAccountabilityRecord?.findUnique) {
      const rec: any = await (this.prisma as any).dailyAccountabilityRecord.findUnique({
        where: { userId_workDate: { userId, workDate: selectedDateObj } },
        include: {
          commitments: { orderBy: { sequenceNo: 'asc' } },
          additionalWorks: { orderBy: { createdAt: 'asc' } },
          overtimeReports: {
            orderBy: { createdAt: 'desc' },
            include: {
              evidences: {
                select: WORK_EVIDENCE_METADATA_SELECT,
                orderBy: { createdAt: 'asc' },
              },
              linkedBlocker: {
                select: { id: true, severity: true, status: true, description: true },
              },
            },
          },
        },
      });

      if (rec) {
        const snap = (rec.orgContextSnapshot as any) || {};
        const reportedCommitIds = new Set<string>(
          (rec.overtimeReports || [])
            .map((r: any) => r.sourceCommitmentId)
            .filter(Boolean),
        );
        const reportedAwIds = new Set<string>(
          (rec.overtimeReports || [])
            .map((r: any) => r.sourceAdditionalWorkId)
            .filter(Boolean),
        );
        const { copiedCommitmentIds, copiedAdditionalWorkIds } =
          await this.findAlreadyCopiedOriginIds(
            userId,
            selectedDateObj,
            (rec.commitments || []).map((c: any) => c.id).filter(Boolean),
            (rec.additionalWorks || []).map((aw: any) => aw.id).filter(Boolean),
          );

        for (const c of rec.commitments || []) {
          if (
            (c.outcome === 'PARTIALLY_COMPLETED' || c.outcome === 'NOT_COMPLETED') &&
            c.continuation !== ContinuationStatus.DO_NOT_CONTINUE &&
            !reportedCommitIds.has(c.id) &&
            !copiedCommitmentIds.has(c.id)
          ) {
            const cMeta = snap.commitmentMeta?.[String(c.sequenceNo)] || {};
            continuableTasks.push({
              reportType: OvertimeReportType.CONTINUE_COMMITMENT,
              sourceId: c.id,
              sequenceNo: c.sequenceNo,
              taskText: c.taskText,
              outcome: c.outcome,
              weight: c.approvedWeight || c.weight || WorkWeight.MEDIUM,
              priorityLevel: c.priorityLevel || TaskPriorityLevel.NORMAL,
              projectCode: cMeta.projectCode || null,
              linkedBlockerId: cMeta.resolvingBlockerId || null,
            });
          }
        }

        for (const aw of rec.additionalWorks || []) {
          if (
            aw.reason === 'MISSED_IN_PLANNING' ||
            aw.reason === 'MORNING_CUTOFF_MISSED'
          ) {
            continue;
          }
          if (
            (aw.outcome === 'PARTIALLY_COMPLETED' || aw.outcome === 'NOT_COMPLETED') &&
            aw.continuation !== ContinuationStatus.DO_NOT_CONTINUE &&
            !reportedAwIds.has(aw.id) &&
            !copiedAdditionalWorkIds.has(aw.id)
          ) {
            const awMeta = snap.additionalWorkMeta?.[String(aw.id)] || {};
            continuableTasks.push({
              reportType: OvertimeReportType.CONTINUE_ADDITIONAL_WORK,
              sourceId: aw.id,
              sequenceNo: null,
              taskText: aw.taskText,
              outcome: aw.outcome,
              weight: aw.approvedWeight || aw.weight || WorkWeight.MEDIUM,
              priorityLevel: aw.priorityLevel || TaskPriorityLevel.NORMAL,
              projectCode: awMeta.projectCode || null,
              linkedBlockerId: aw.linkedBlockerId || awMeta.linkedBlockerId || null,
            });
          }
        }

        submittedReports = (rec.overtimeReports || []).map((r: any) =>
          enrichOvertimeReportWithMeta(r, rec.orgContextSnapshot),
        );
      }
    }

    // 10 laporan lembur terakhir milik user
    const recentRaw = (this.prisma as any).overtimeReport?.findMany
      ? await (this.prisma as any).overtimeReport.findMany({
          where: { userId },
          orderBy: [{ workDate: 'desc' }, { createdAt: 'desc' }],
          take: 10,
          include: {
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
            dailyRecord: {
              select: { orgContextSnapshot: true },
            },
          },
        })
      : [];
    const recentReports = (recentRaw || []).map((r: any) =>
      enrichOvertimeReportWithMeta(r, r.dailyRecord?.orgContextSnapshot),
    );

    // Proyek aktif & Blocker aktif
    const [mappings, blockers] = await Promise.all([
      (this.prisma as any).projectAuthorityMapping?.findMany
        ? (this.prisma as any).projectAuthorityMapping.findMany({
            where: {
              effectiveDate: { lte: todayDate },
              OR: [{ endDate: null }, { endDate: { gt: todayDate } }],
            },
            select: { projectCode: true, projectName: true },
          })
        : Promise.resolve([]),
      (this.prisma as any).blockerTicket?.findMany
        ? (this.prisma as any).blockerTicket.findMany({
            where: { status: { in: ACTIVE_BLOCKER_STATUSES } },
            orderBy: { raisedAt: 'desc' },
            take: 100,
            select: {
              id: true,
              type: true,
              severity: true,
              status: true,
              description: true,
              projectCodeReference: true,
              waitingForFunction: true,
              raisedByUserId: true,
              assignedOwnerId: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const visibleBlockers = await filterBlockersByVisibilityScope({
      prisma: this.prisma,
      today: todayDate,
      tickets: blockers || [],
      viewerUserId: userId,
      mode: 'COLLABORATION_QUEUE',
    });

    const projMap = new Map<string, string>();
    for (const p of mappings || []) {
      if (p.projectCode && !projMap.has(p.projectCode)) {
        projMap.set(p.projectCode, p.projectName || p.projectCode);
      }
    }

    const activeBlockerSeverityMap = new Map<string, string>();
    for (const b of visibleBlockers || []) {
      if (b?.id) activeBlockerSeverityMap.set(b.id, String(b.severity || ''));
    }

    // Hitung pemakaian kuota Prioritas Tinggi mandiri pada tanggal terpilih
    let selfHighPriorityUsed = 0;
    const usedResolvingBlockerIds: string[] = [];
    if (selectedStatus.isEligible && (this.prisma as any).dailyAccountabilityRecord?.findUnique) {
      const selectedRec: any = await (this.prisma as any).dailyAccountabilityRecord.findUnique({
        where: { userId_workDate: { userId, workDate: selectedDateObj } },
        select: {
          orgContextSnapshot: true,
          commitments: {
            select: {
              sequenceNo: true,
              priorityLevel: true,
              blockers: { select: { severity: true } },
            },
          },
          additionalWorks: {
            select: {
              reason: true,
              priorityLevel: true,
              linkedBlockerId: true,
              linkedBlocker: { select: { severity: true } },
            },
          },
          overtimeReports: {
            select: {
              id: true,
              reportType: true,
              priorityLevel: true,
              isOperationalIncident: true,
              linkedBlockerId: true,
              linkedBlocker: { select: { severity: true } },
            },
          },
        },
      });
      if (selectedRec) {
        const sSnap = (selectedRec.orgContextSnapshot as any) || {};
        const cMetaMap = sSnap.commitmentMeta || {};
        const otMetaMap = sSnap.overtimeReportMeta || {};
        for (const c of selectedRec.commitments || []) {
          const cm = cMetaMap[String(c.sequenceNo)] || {};
          if (cm.resolvingBlockerId) usedResolvingBlockerIds.push(cm.resolvingBlockerId);
          if (c.priorityLevel !== TaskPriorityLevel.HIGH) continue;
          const hasCritDirect = Array.isArray(c.blockers)
            ? c.blockers.some((b: any) => b?.severity === 'CRITICAL')
            : false;
          const hasCritMeta =
            activeBlockerSeverityMap.get(cm.linkedBlockerId) === 'CRITICAL' ||
            activeBlockerSeverityMap.get(cm.resolvingBlockerId) === 'CRITICAL';
          if (!hasCritDirect && !hasCritMeta) selfHighPriorityUsed += 1;
        }
        for (const aw of selectedRec.additionalWorks || []) {
          if (aw.linkedBlockerId) usedResolvingBlockerIds.push(aw.linkedBlockerId);
          if (aw.priorityLevel !== TaskPriorityLevel.HIGH) continue;
          if (aw.reason === 'NEWLY_ASSIGNED' || aw.reason === 'OPERATIONAL_INCIDENT') continue;
          if (aw.linkedBlocker?.severity === 'CRITICAL') continue;
          selfHighPriorityUsed += 1;
        }
        for (const ot of selectedRec.overtimeReports || []) {
          if (ot.reportType === OvertimeReportType.NEW_OVERTIME_TASK && ot.linkedBlockerId) {
            usedResolvingBlockerIds.push(ot.linkedBlockerId);
          }
          if (ot.reportType !== OvertimeReportType.NEW_OVERTIME_TASK) continue;
          if (ot.priorityLevel !== TaskPriorityLevel.HIGH) continue;
          if (ot.isOperationalIncident) continue;
          if (otMetaMap[String(ot.id)]?.isManagerAssigned) continue;
          if (ot.linkedBlocker?.severity === 'CRITICAL') continue;
          selfHighPriorityUsed += 1;
        }
      }
    }

    const hasDailyOvertimeBonusClaimed = submittedReports.some(
      (r: any) =>
        r.overtimeApprovalStatus === PointApprovalStatus.PENDING ||
        r.overtimeApprovalStatus === PointApprovalStatus.APPROVED,
    );

    return {
      todayStr,
      selectedWorkDate: selectedStatus.workDate,
      selectedDateStatus: selectedStatus,
      availableDates: visibleDates,
      continuableTasks,
      submittedReports,
      hasDailyOvertimeBonusClaimed,
      recentReports,
      selfHighPriorityUsed,
      usedResolvingBlockerIds: Array.from(new Set(usedResolvingBlockerIds)),
      availableProjects: Array.from(projMap.entries()).map(([projectCode, projectName]) => ({
        projectCode,
        projectName,
      })),
      activeBlockers: (visibleBlockers || []).map((b: any) => ({
        id: b.id,
        code: `#BLK-${String(b.id).slice(0, 6).toUpperCase()}`,
        severity: b.severity,
        status: b.status,
        description: b.description,
        projectCodeReference: b.projectCodeReference || null,
        raisedByUserId: b.raisedByUserId || null,
        assignedOwnerId: b.assignedOwnerId || null,
        isReporter: Boolean(b.raisedByUserId && b.raisedByUserId === userId),
        isAssignedOwner: Boolean(b.assignedOwnerId && b.assignedOwnerId === userId),
      })),
      division: activeOrg?.function || 'Engineering',
      pointSystem: {
        validationMode: pointCfg.validationMode,
        aiSuggestEnabled: Boolean(
          this.aiWeightService?.getRuntimeStatusSummary
            ? (await this.aiWeightService.getRuntimeStatusSummary().catch(() => null))?.aiSuggestEnabled
            : false,
        ),
        aiConfidenceThreshold: Number(pointCfg.aiConfidenceThreshold ?? 75),
        overtimeReportWindowWorkdays: windowWorkdays,
        overtimeNextWorkdayCutoff: nextWorkdayCutoff,
        overtimeBonusPoints: Number(pointCfg.overtimeBonusPoints ?? 5),
        holidayWorkBonusPoints: Number(pointCfg.holidayWorkBonusPoints ?? 5),
        basePoints: pointCfg.basePoints,
        partialInstallments: pointCfg.partialInstallments,
        priorityBonusLowMedium: Number(pointCfg.priorityBonusLowMedium ?? 5),
        priorityBonusHighVeryHigh: Number(pointCfg.priorityBonusHighVeryHigh ?? 10),
        maxSelfHighPriorityPerDay: Number(pointCfg.maxSelfHighPriorityPerDay ?? 2),
      },
      now: now.toISOString(),
    };
  }

  /**
   * Butir 2.6: Mendeteksi tugas pada `selectedDateObj` yang sudah terlanjur disalin ke
   * Morning Commitment pada tanggal kerja lebih baru agar tidak bisa dilaporkan dobel sebagai lembur kemarin.
   */
  private async findAlreadyCopiedOriginIds(
    userId: string,
    selectedDateObj: Date,
    commitmentIds: string[],
    additionalWorkIds: string[],
  ): Promise<{ copiedCommitmentIds: Set<string>; copiedAdditionalWorkIds: Set<string> }> {
    const copiedCommitmentIds = new Set<string>();
    const copiedAdditionalWorkIds = new Set<string>();
    if (
      (commitmentIds.length === 0 && additionalWorkIds.length === 0) ||
      !(this.prisma as any).commitment?.findMany
    ) {
      return { copiedCommitmentIds, copiedAdditionalWorkIds };
    }
    const orFilters: any[] = [];
    if (commitmentIds.length > 0) {
      orFilters.push({ originCommitmentId: { in: commitmentIds } });
    }
    if (additionalWorkIds.length > 0) {
      orFilters.push({ originAdditionalWorkId: { in: additionalWorkIds } });
    }
    try {
      const rows = await (this.prisma as any).commitment.findMany({
        where: {
          dailyRecord: {
            userId,
            workDate: { gt: selectedDateObj },
          },
          OR: orFilters,
        },
        select: {
          originCommitmentId: true,
          originAdditionalWorkId: true,
        },
      });
      for (const row of rows || []) {
        if (row.originCommitmentId) copiedCommitmentIds.add(row.originCommitmentId);
        if (row.originAdditionalWorkId) copiedAdditionalWorkIds.add(row.originAdditionalWorkId);
      }
    } catch {
      // Abaikan jika mock uji tidak menyediakan commitment.findMany
    }
    return { copiedCommitmentIds, copiedAdditionalWorkIds };
  }

  /**
   * Menyimpan Laporan Lembur baru (Jenis A: lanjutan tugas dari Evaluasi Sore, atau Jenis B: tugas baru malam hari).
   */
  async createOvertimeReport(userId: string, dto: CreateOvertimeReportDto) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const workDateStr = dto.workDate.trim();
    if (workDateStr > todayStr) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tanggal lembur tidak boleh melebihi hari ini.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const workDateObj = new Date(workDateStr);
    const pointCfg = await this.resolvePointSystemConfig(workDateObj);
    const windowWorkdays = Math.max(1, Math.min(5, Number(pointCfg.overtimeReportWindowWorkdays ?? 1)));

    const scanStart = new Date(`${workDateStr}T12:00:00+07:00`);
    const holidayMap = await this.loadHolidaysMap(toIsoDate(scanStart), todayStr);
    const holidaySet = new Set<string>(Array.from(holidayMap.keys()));

    // Keputusan 1A: batas hari kerja pengiriman
    const workdaysPassed = countWorkdaysAfter(workDateStr, todayStr, holidaySet);
    if (workdaysPassed > windowWorkdays) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Batas pengiriman Laporan Lembur untuk tanggal ${workDateStr} sudah lewat (maksimal ${windowWorkdays} hari kerja berikutnya). Hubungi atasan untuk penyesuaian manual bila ada keadaan darurat.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const todayDate = new Date(todayStr);
    const { timingConfig, holidayConfig } = await this.resolveTimingAndHolidayConfigs(workDateObj);
    const { timingConfig: todayTimingConfig } =
      workDateStr === todayStr
        ? { timingConfig }
        : await this.resolveTimingAndHolidayConfigs(todayDate);
    const activeOrg = await this.resolveActiveOrg(userId, workDateObj);

    // Keputusan 3A: khusus Hari Kerja Normal (bukan Sabtu/Minggu & bukan Tanggal Merah)
    const dayCtx = resolveCalendarDayContext({
      dateStr: workDateStr,
      holiday: holidayMap.get(workDateStr) || null,
      timingConfig,
      holidayConfig,
      user: {
        id: userId,
        function: activeOrg?.function || null,
      },
    });
    if (dayCtx.dayCategory !== 'REGULAR_WORKDAY') {
      const msg =
        dayCtx.dayCategory === 'WEEKEND'
          ? 'Hari Sabtu dan Minggu bukan hari tambahan poin lembur; tidak perlu mengisi Laporan Lembur.'
          : dayCtx.dayCategory === 'HOLIDAY_EXPECTED_WORK'
            ? `Kelompok Anda diwajarkan masuk pada Tanggal Merah (${workDateStr}), sehingga tidak menggunakan Laporan Lembur.`
            : `Tanggal ${workDateStr} adalah Tanggal Merah (${dayCtx.holidayName || 'Hari Libur'}). Gunakan pilihan Klaim Kerja Tanggal Merah di Evaluasi Sore, bukan Laporan Lembur.`;
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: msg,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    // Butir 2.6: Batas pengiriman susulan pada hari kerja berikutnya mengikuti morningLockCutoff HARI INI (default 09:30 WIB)
    const currentTimeStr = getJakartaTimeHHmm(this.clockService.now());
    const nextWorkdayCutoff = String(todayTimingConfig?.morningLockCutoff || '09:30');
    if (workdaysPassed === windowWorkdays && currentTimeStr > nextWorkdayCutoff) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Batas pengiriman susulan Laporan Lembur untuk tanggal ${workDateStr} sudah lewat (maksimal pukul ${nextWorkdayCutoff} WIB pada hari kerja berikutnya). Hubungi atasan untuk penyesuaian manual bila ada keadaan darurat.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    // Tolak jika sedang Cuti Resmi / Dispensasi Resmi
    const exemptionReason = await this.resolveLeaveOrExemption(userId, workDateObj);
    if (exemptionReason) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Tidak dapat mengirim Laporan Lembur karena Anda tercatat ${exemptionReason} pada ${workDateStr}.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    // Keputusan 2A: wajib sudah kirim Evaluasi Sore (atau 0 Komitmen disetujui)
    const record: any = await (this.prisma as any).dailyAccountabilityRecord.findUnique({
      where: { userId_workDate: { userId, workDate: workDateObj } },
      include: {
        commitments: true,
        additionalWorks: true,
        overtimeReports: true,
      },
    });
    const hasEodSubmitted = Boolean(record?.eodSubmittedAt);
    const hasApprovedZeroCommitment =
      record?.zeroCommitmentReviewStatus === ZeroCommitmentReviewStatus.APPROVED;
    if (!record || (!hasEodSubmitted && !hasApprovedZeroCommitment)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Kirim Evaluasi Sore untuk tanggal ${workDateStr} terlebih dahulu sebelum mengajukan Laporan Lembur.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if ((record.overtimeReports || []).length >= 5) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Maksimal 5 Laporan Lembur per tanggal kerja.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const durationMinutes = computeDurationMinutes(dto.startTime, dto.endTime);
    if (durationMinutes < 15 || durationMinutes > 720) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Durasi lembur harus antara 15 menit hingga 12 jam (720 menit).',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const cleanNote = (dto.overtimeNote || '').trim();
    if (cleanNote.length < 10) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Catatan pekerjaan lembur wajib diisi minimal 10 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    // Bukti After wajib untuk ketiga hasil lembur
    assertOvertimeAfterEvidence({
      afterEvidenceIds: dto.afterEvidenceIds,
      afterEvidenceLinks: dto.afterEvidenceLinks,
    });
    normalizeEvidenceLinks(dto.afterEvidenceLinks);

    const snap = (record.orgContextSnapshot as any) || {};

    let sourceCommitmentId: string | null = null;
    let sourceAdditionalWorkId: string | null = null;
    let chainRootId: string | null = null;
    let taskText = '';
    let projectCode: string | null = null;
    let linkedBlockerId: string | null = null;
    let isOperationalIncident = false;
    let isManagerAssigned = false;
    let assignedManagerUser: { id: string; fullName: string } | null = null;
    let weight: WorkWeight = dto.weight || WorkWeight.MEDIUM;
    let priorityLevel: TaskPriorityLevel = dto.priorityLevel || TaskPriorityLevel.NORMAL;
    let weightApprovalStatus: PointApprovalStatus = PointApprovalStatus.NOT_REQUIRED;
    let continuation: ContinuationStatus =
      dto.outcome === OvertimeOutcome.COMPLETED
        ? ContinuationStatus.DO_NOT_CONTINUE
        : dto.continuation || ContinuationStatus.CONTINUE;
    let noBeforeEvidenceDeclared = false;

    if (dto.reportType === OvertimeReportType.CONTINUE_COMMITMENT) {
      if (!dto.sourceCommitmentId) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Pilih Komitmen Pagi yang dilanjutkan secara lembur.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const src = (record.commitments || []).find((c: any) => c.id === dto.sourceCommitmentId);
      if (!src) {
        throw new AppException({
          code: ErrorCode.RESOURCE_NOT_FOUND,
          message: 'Komitmen Pagi sumber tidak ditemukan pada tanggal tersebut.',
          statusCode: HttpStatus.NOT_FOUND,
        });
      }
      if (
        src.reason === 'MISSED_IN_PLANNING' ||
        src.reason === 'MORNING_CUTOFF_MISSED'
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Pekerjaan dengan alasan Terlewat Catat Pagi atau Komitmen Pagi Terlewat tidak dapat diajukan sebagai klaim lembur.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (src.outcome !== 'PARTIALLY_COMPLETED' && src.outcome !== 'NOT_COMPLETED') {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Hanya tugas yang berstatus Selesai Sebagian atau Belum Selesai di Evaluasi Sore yang dapat dilanjutkan sebagai Laporan Lembur.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (src.continuation === ContinuationStatus.DO_NOT_CONTINUE) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Tugas yang sudah dinyatakan Tidak Dilanjutkan pada Evaluasi Sore tidak dapat dilanjutkan sebagai Laporan Lembur.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const dup = (record.overtimeReports || []).some(
        (r: any) => r.sourceCommitmentId === src.id,
      );
      if (dup) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: 'Komitmen Pagi ini sudah memiliki Laporan Lembur pada tanggal tersebut.',
          statusCode: HttpStatus.CONFLICT,
        });
      }
      const { copiedCommitmentIds } = await this.findAlreadyCopiedOriginIds(
        userId,
        workDateObj,
        [src.id],
        [],
      );
      if (copiedCommitmentIds.has(src.id)) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: `Tugas ini sudah disalin ke Morning Commitment hari berikutnya sehingga tidak dapat lagi dilaporkan sebagai lanjutan lembur tanggal ${workDateStr}.`,
          statusCode: HttpStatus.CONFLICT,
        });
      }

      const cMeta = snap.commitmentMeta?.[String(src.sequenceNo)] || {};
      sourceCommitmentId = src.id;
      chainRootId = src.chainRootId || src.id;
      taskText = src.taskText;
      projectCode = cMeta.projectCode || null;
      linkedBlockerId = cMeta.resolvingBlockerId || null;
      weight = src.approvedWeight || src.weight || WorkWeight.MEDIUM;
      priorityLevel = src.priorityLevel || TaskPriorityLevel.NORMAL;
      noBeforeEvidenceDeclared = Boolean(src.noBeforeEvidenceDeclared);
      if (
        dto.outcome === OvertimeOutcome.COMPLETED ||
        (dto.outcome === OvertimeOutcome.ADDITIONAL_PROGRESS && src.outcome === 'NOT_COMPLETED')
      ) {
        weightApprovalStatus = PointApprovalStatus.PENDING;
      }
    } else if (dto.reportType === OvertimeReportType.CONTINUE_ADDITIONAL_WORK) {
      if (!dto.sourceAdditionalWorkId) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Pilih Pekerjaan Tambahan yang dilanjutkan secara lembur.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const src = (record.additionalWorks || []).find(
        (aw: any) => aw.id === dto.sourceAdditionalWorkId,
      );
      if (!src) {
        throw new AppException({
          code: ErrorCode.RESOURCE_NOT_FOUND,
          message: 'Pekerjaan Tambahan sumber tidak ditemukan pada tanggal tersebut.',
          statusCode: HttpStatus.NOT_FOUND,
        });
      }
      if (
        src.reason === 'MISSED_IN_PLANNING' ||
        src.reason === 'MORNING_CUTOFF_MISSED'
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Pekerjaan dengan alasan Terlewat Catat Pagi atau Komitmen Pagi Terlewat tidak dapat diajukan sebagai klaim lembur.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (src.outcome !== 'PARTIALLY_COMPLETED' && src.outcome !== 'NOT_COMPLETED') {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Hanya tugas yang berstatus Selesai Sebagian atau Belum Selesai di Evaluasi Sore yang dapat dilanjutkan sebagai Laporan Lembur.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (src.continuation === ContinuationStatus.DO_NOT_CONTINUE) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Tugas yang sudah dinyatakan Tidak Dilanjutkan pada Evaluasi Sore tidak dapat dilanjutkan sebagai Laporan Lembur.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const dup = (record.overtimeReports || []).some(
        (r: any) => r.sourceAdditionalWorkId === src.id,
      );
      if (dup) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: 'Pekerjaan Tambahan ini sudah memiliki Laporan Lembur pada tanggal tersebut.',
          statusCode: HttpStatus.CONFLICT,
        });
      }
      const { copiedAdditionalWorkIds } = await this.findAlreadyCopiedOriginIds(
        userId,
        workDateObj,
        [],
        [src.id],
      );
      if (copiedAdditionalWorkIds.has(src.id)) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: `Tugas ini sudah disalin ke Morning Commitment hari berikutnya sehingga tidak dapat lagi dilaporkan sebagai lanjutan lembur tanggal ${workDateStr}.`,
          statusCode: HttpStatus.CONFLICT,
        });
      }

      const awMeta = snap.additionalWorkMeta?.[String(src.id)] || {};
      sourceAdditionalWorkId = src.id;
      chainRootId = src.chainRootId || src.id;
      taskText = src.taskText;
      projectCode = awMeta.projectCode || null;
      linkedBlockerId = src.linkedBlockerId || awMeta.linkedBlockerId || null;
      isOperationalIncident = src.reason === 'OPERATIONAL_INCIDENT';
      weight = src.approvedWeight || src.weight || WorkWeight.MEDIUM;
      priorityLevel = src.priorityLevel || TaskPriorityLevel.NORMAL;
      noBeforeEvidenceDeclared = Boolean(src.noBeforeEvidenceDeclared);
      if (
        dto.outcome === OvertimeOutcome.COMPLETED ||
        (dto.outcome === OvertimeOutcome.ADDITIONAL_PROGRESS && src.outcome === 'NOT_COMPLETED')
      ) {
        weightApprovalStatus = PointApprovalStatus.PENDING;
      }
    } else {
      // NEW_OVERTIME_TASK
      const cleanTaskText = (dto.taskText || '').trim();
      if (cleanTaskText.length < 5) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Deskripsi tugas lembur baru wajib diisi minimal 5 karakter.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      assertSmartMandatoryBeforeEvidence({
        itemLabel: 'Tugas lembur baru',
        beforeEvidenceIds: dto.beforeEvidenceIds,
        beforeEvidenceLinks: dto.beforeEvidenceLinks,
        noBeforeEvidenceDeclared: Boolean(dto.noBeforeEvidenceDeclared),
      });
      normalizeEvidenceLinks(dto.beforeEvidenceLinks);

      taskText = cleanTaskText;
      projectCode = dto.projectCode?.trim() || null;
      linkedBlockerId = dto.linkedBlockerId?.trim() || null;
      isOperationalIncident = Boolean(dto.isOperationalIncident);
      if (isOperationalIncident) {
        priorityLevel = TaskPriorityLevel.HIGH;
      }

      isManagerAssigned = Boolean(dto.isManagerAssigned);
      const cleanAssignedByUserId = isManagerAssigned ? (dto.assignedByUserId || '').trim() : '';
      if (isManagerAssigned) {
        if (!cleanAssignedByUserId) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Pilih nama atasan, Lead, atau PM yang menugaskan pekerjaan lembur baru ini.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        if (cleanAssignedByUserId === userId) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Anda tidak dapat memilih diri sendiri sebagai atasan pemberi tugas lembur.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        const managerUser = (this.prisma as any).user?.findUnique
          ? await (this.prisma as any).user.findUnique({
              where: { id: cleanAssignedByUserId },
              select: { id: true, fullName: true, status: true },
            })
          : null;
        if (!managerUser || (managerUser.status && managerUser.status !== 'ACTIVE')) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Atasan pemberi tugas lembur tidak ditemukan atau sudah tidak aktif.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        await assertUserIsNotIntern(this.prisma, cleanAssignedByUserId, 'atasan penugas');
        assignedManagerUser = {
          id: managerUser.id,
          fullName: managerUser.fullName || 'Atasan',
        };
      }

      let isCriticalBlocker = false;
      if (linkedBlockerId) {
        if ((this.prisma as any).blockerTicket?.findUnique) {
          const blk = await (this.prisma as any).blockerTicket.findUnique({
            where: { id: linkedBlockerId },
            select: {
              id: true,
              type: true,
              status: true,
              severity: true,
              projectCodeReference: true,
              waitingForFunction: true,
              raisedByUserId: true,
              assignedOwnerId: true,
            },
          });
          if (!blk || !ACTIVE_BLOCKER_STATUSES.includes(blk.status)) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message:
                'Tiket Blocker yang dipilih pada Tugas Lembur Baru tidak ditemukan atau sudah tidak aktif.',
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
          const canSeeOtBlocker = await canViewerAccessBlocker({
            prisma: this.prisma,
            today: new Date(todayStr),
            ticket: blk,
            viewerUserId: userId,
            mode: 'COLLABORATION_QUEUE',
          });
          if (!canSeeOtBlocker) {
            throw new AppException({
              code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
              message:
                'Anda tidak memiliki wewenang mengakses tiket Blocker kategori sensitif tersebut.',
              statusCode: HttpStatus.FORBIDDEN,
            });
          }
          if (
            blk.raisedByUserId &&
            blk.raisedByUserId === userId &&
            blk.assignedOwnerId !== userId
          ) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message:
                'Tiket Blocker yang Anda laporkan sendiri tidak dapat dipilih sebagai Blocker yang Dikerjakan.',
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
          isCriticalBlocker = blk.severity === 'CRITICAL';
        }

        const cMetaMap = snap.commitmentMeta || {};
        const usedInCommit = Object.values(cMetaMap).some(
          (m: any) => m?.resolvingBlockerId === linkedBlockerId,
        );
        const usedInAw = (record.additionalWorks || []).some(
          (aw: any) => aw.linkedBlockerId === linkedBlockerId,
        );
        const usedInOt = (record.overtimeReports || []).some(
          (ot: any) =>
            ot.reportType === OvertimeReportType.NEW_OVERTIME_TASK &&
            ot.linkedBlockerId === linkedBlockerId,
        );
        if (usedInCommit || usedInAw || usedInOt) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message:
              'Tiket Blocker ini sudah tercatat sebagai Blocker yang Dikerjakan pada tugas lain di tanggal kerja yang sama. Gunakan fitur Lanjutkan Tugas Hari Ini bila melanjutkan tugas tersebut.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }

      if (
        priorityLevel === TaskPriorityLevel.HIGH &&
        !isOperationalIncident &&
        !isManagerAssigned &&
        !isCriticalBlocker
      ) {
        const maxSelfHigh = Number(pointCfg.maxSelfHighPriorityPerDay ?? 2);
        const cMetaMap = snap.commitmentMeta || {};
        const otMetaMap = snap.overtimeReportMeta || {};
        let usedSelfHigh = 0;

        for (const c of record.commitments || []) {
          if (c.priorityLevel !== TaskPriorityLevel.HIGH) continue;
          const cm = cMetaMap[String(c.sequenceNo)] || {};
          const ids = [cm.linkedBlockerId, cm.resolvingBlockerId].filter(Boolean);
          let crit = false;
          if (ids.length > 0 && (this.prisma as any).blockerTicket?.findFirst) {
            const hit = await (this.prisma as any).blockerTicket.findFirst({
              where: { id: { in: ids }, severity: 'CRITICAL' },
              select: { id: true },
            });
            crit = Boolean(hit);
          }
          if (!crit) usedSelfHigh += 1;
        }
        for (const aw of record.additionalWorks || []) {
          if (aw.priorityLevel !== TaskPriorityLevel.HIGH) continue;
          if (aw.reason === 'NEWLY_ASSIGNED' || aw.reason === 'OPERATIONAL_INCIDENT') continue;
          let crit = false;
          if (aw.linkedBlockerId && (this.prisma as any).blockerTicket?.findUnique) {
            const blk = await (this.prisma as any).blockerTicket.findUnique({
              where: { id: aw.linkedBlockerId },
              select: { severity: true },
            });
            crit = blk?.severity === 'CRITICAL';
          }
          if (!crit) usedSelfHigh += 1;
        }
        for (const ot of record.overtimeReports || []) {
          if (ot.reportType !== OvertimeReportType.NEW_OVERTIME_TASK) continue;
          if (ot.priorityLevel !== TaskPriorityLevel.HIGH) continue;
          if (ot.isOperationalIncident) continue;
          if (otMetaMap[String(ot.id)]?.isManagerAssigned) continue;
          let crit = false;
          if (ot.linkedBlockerId && (this.prisma as any).blockerTicket?.findUnique) {
            const blk = await (this.prisma as any).blockerTicket.findUnique({
              where: { id: ot.linkedBlockerId },
              select: { severity: true },
            });
            crit = blk?.severity === 'CRITICAL';
          }
          if (!crit) usedSelfHigh += 1;
        }

        if (usedSelfHigh + 1 > maxSelfHigh) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Maksimal ${maxSelfHigh} tugas Prioritas Tinggi pilihan sendiri per hari telah tercapai (Penugasan Baru dari Atasan, Perbaikan Error / Bug Kritis, dan Blocker Critical dikecualikan).`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }

      noBeforeEvidenceDeclared = Boolean(dto.noBeforeEvidenceDeclared);
      if (dto.outcome !== OvertimeOutcome.UNRESOLVED_ATTEMPT) {
        weightApprovalStatus = PointApprovalStatus.PENDING;
      }
    }

    const alreadyHasDailyOvertimeClaim = (record.overtimeReports || []).some(
      (r: any) =>
        r.overtimeApprovalStatus === PointApprovalStatus.PENDING ||
        r.overtimeApprovalStatus === PointApprovalStatus.APPROVED,
    );
    const overtimeApprovalStatus = alreadyHasDailyOvertimeClaim
      ? PointApprovalStatus.NOT_REQUIRED
      : PointApprovalStatus.PENDING;

    const created = await this.prisma.$transaction(async (tx: any) => {
      const row = await tx.overtimeReport.create({
        data: {
          dailyRecordId: record.id,
          userId,
          workDate: workDateObj,
          reportType: dto.reportType,
          sourceCommitmentId,
          sourceAdditionalWorkId,
          chainRootId,
          taskText,
          projectCode,
          linkedBlockerId,
          isOperationalIncident,
          startTime: dto.startTime,
          endTime: dto.endTime,
          durationMinutes,
          outcome: dto.outcome,
          continuation,
          overtimeNote: cleanNote,
          noBeforeEvidenceDeclared,
          weight,
          weightApprovalStatus,
          priorityLevel,
          overtimeApprovalStatus,
        },
      });

      if (!row.chainRootId) {
        await tx.overtimeReport.update({
          where: { id: row.id },
          data: { chainRootId: row.id },
        });
        row.chainRootId = row.id;
      }

      if (dto.reportType === OvertimeReportType.NEW_OVERTIME_TASK) {
        await this.workEvidenceService.attachEvidencesInTx(tx, {
          userId,
          stage: EvidenceStage.BEFORE,
          overtimeReportId: row.id,
          evidenceIds: dto.beforeEvidenceIds,
          evidenceLinks: dto.beforeEvidenceLinks,
        });
      }

      if (
        dto.reportType === OvertimeReportType.NEW_OVERTIME_TASK &&
        isManagerAssigned &&
        assignedManagerUser &&
        tx.dailyAccountabilityRecord?.update
      ) {
        await tx.dailyAccountabilityRecord.update({
          where: { id: record.id },
          data: {
            orgContextSnapshot: {
              ...snap,
              overtimeReportMeta: {
                ...(snap.overtimeReportMeta || {}),
                [row.id]: {
                  isManagerAssigned: true,
                  assignedByUserId: assignedManagerUser.id,
                  assignedByName: assignedManagerUser.fullName,
                },
              },
            },
          },
        });
      }

      await this.workEvidenceService.attachEvidencesInTx(tx, {
        userId,
        stage: EvidenceStage.AFTER,
        overtimeReportId: row.id,
        evidenceIds: dto.afterEvidenceIds,
        evidenceLinks: dto.afterEvidenceLinks,
      });

      return row;
    });

    if (this.pointLedgerEngine?.processOvertimeReportSubmitted) {
      await this.pointLedgerEngine.processOvertimeReportSubmitted(created.id);
    }

    // Kirim 1 notifikasi terpisah ke atasan peninjau
    if ((this.prisma as any).notification?.createMany) {
      try {
        const recipients = await this.resolveReviewerRecipients({
          actorUserId: userId,
          directManagerId: activeOrg?.directManagerId || null,
          functionName: activeOrg?.function || null,
          workDate: workDateObj,
        });
        const actor = (this.prisma as any).user?.findUnique
          ? await (this.prisma as any).user.findUnique({
              where: { id: userId },
              select: { fullName: true },
            })
          : null;
        const actorName = actor?.fullName || 'Anggota Tim';
        const notifItems = recipients.map((recipientUserId) => ({
          recipientUserId,
          triggerType: 'OVERTIME_REPORT_SUBMITTED',
          channel: NotificationChannel.IN_APP_CENTER,
          title: `Laporan Lembur Baru: ${actorName}`,
          message: `${actorName} mengirim Laporan Lembur tanggal ${workDateStr} (${dto.startTime}–${dto.endTime} WIB) untuk "${taskText.slice(0, 120)}". Silakan periksa di halaman Pemeriksaan Poin Tim.`,
          actionUrl: '/points/reviews',
          relatedEntityType: 'overtime_reports',
          relatedEntityId: created.id,
          status: NotificationStatus.SENT,
        }));
        if (
          isManagerAssigned &&
          assignedManagerUser &&
          !recipients.includes(assignedManagerUser.id)
        ) {
          notifItems.push({
            recipientUserId: assignedManagerUser.id,
            triggerType: 'OVERTIME_REPORT_SUBMITTED',
            channel: NotificationChannel.IN_APP_CENTER,
            title: `Penugasan Lembur Dicatat: ${actorName}`,
            message: `${actorName} mencatat Anda sebagai pemberi tugas pada Laporan Lembur baru tanggal ${workDateStr} (${dto.startTime}–${dto.endTime} WIB): "${taskText.slice(0, 120)}".`,
            actionUrl: '/points/reviews',
            relatedEntityType: 'overtime_reports',
            relatedEntityId: created.id,
            status: NotificationStatus.SENT,
          });
        }
        if (notifItems.length > 0) {
          await (this.prisma as any).notification.createMany({
            data: notifItems,
          });
        }
      } catch {
        // Kegagalan notifikasi tidak membatalkan penyimpanan laporan
      }
    }

    // Fase 4 Keputusan #1: Untuk Tugas Lembur Baru di Mode 2 / Uji Belakang Layar,
    // AI hanya menyimpan saran pembanding (di luar transaksi DB), pengesahan bobot tetap di atasan bersama klaim +5.
    if (
      dto.reportType === OvertimeReportType.NEW_OVERTIME_TASK &&
      dto.outcome !== OvertimeOutcome.UNRESOLVED_ATTEMPT &&
      (pointCfg.validationMode === 'MODE_2_AI' || pointCfg.validationMode === 'MODE_1_SHADOW_AI') &&
      this.aiWeightService?.evaluateTaskWeight
    ) {
      const aiEval = await this.aiWeightService
        .evaluateTaskWeight({
          userId,
          workDateStr,
          division: (activeOrg?.function as CanonicalFunction) || CanonicalFunction.Engineering,
          jobTitle: (record.orgContextSnapshot as any)?.jobTitle || 'Staf',
          taskText,
          projectCode: projectCode || null,
          sourceStage: pointCfg.validationMode === 'MODE_1_SHADOW_AI' ? 'OVERTIME_SHADOW' : 'OVERTIME_ADVISORY',
          entityType: 'overtime_reports',
          entityId: created.id,
          employeeChosenWeight: weight,
          enforceUserQuota: false,
        })
        .catch(() => null);
      if (aiEval?.ok && (this.prisma as any).overtimeReport?.update) {
        await (this.prisma as any).overtimeReport
          .update({
            where: { id: created.id },
            data: {
              aiRecommendedWeight: aiEval.recommendedWeight,
              aiConfidence: aiEval.confidence,
              aiReason: aiEval.reason,
            },
          })
          .catch(() => null);
      }
    }

    return {
      ...created,
      workDate: workDateStr,
      isManagerAssigned,
      assignedByUserId: assignedManagerUser?.id || null,
      assignedByName: assignedManagerUser?.fullName || null,
      message: 'Laporan Lembur berhasil dikirim dan menunggu pemeriksaan atasan.',
    };
  }

  /**
   * Memperbarui Laporan Lembur milik sendiri selama belum diperiksa atasan
   * dan masih berada dalam jendela waktu pengiriman tanggal lembur tersebut.
   */
  async updateOvertimeReport(
    userId: string,
    reportId: string,
    dto: UpdateOvertimeReportDto,
  ) {
    const existing: any = await (this.prisma as any).overtimeReport.findUnique({
      where: { id: reportId },
    });
    if (!existing || existing.userId !== userId) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Laporan Lembur tidak ditemukan atau bukan milik Anda.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const isUnreviewed = (status?: PointApprovalStatus | null) =>
      status === PointApprovalStatus.PENDING ||
      status === PointApprovalStatus.NOT_REQUIRED ||
      !status;
    const stillPending =
      isUnreviewed(existing.overtimeApprovalStatus) &&
      isUnreviewed(existing.weightApprovalStatus);
    if (!stillPending) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: 'Laporan Lembur yang sudah diperiksa atasan tidak dapat diubah.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const workDateStr = toIsoDate(new Date(existing.workDate));
    const workDateObj = new Date(workDateStr);
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const todayDate = new Date(todayStr);

    const pointCfg = await this.resolvePointSystemConfig(todayDate);
    const windowWorkdays = Math.max(
      1,
      Math.min(5, Number(pointCfg.overtimeReportWindowWorkdays ?? 1)),
    );
    const { timingConfig: todayTimingConfig } = await this.resolveTimingAndHolidayConfigs(todayDate);
    const scanStart = new Date(`${workDateStr}T12:00:00+07:00`);
    const holidayMap = await this.loadHolidaysMap(toIsoDate(scanStart), todayStr);
    const holidaySet = new Set<string>(Array.from(holidayMap.keys()));

    const workdaysPassed = countWorkdaysAfter(workDateStr, todayStr, holidaySet);
    const currentTimeStr = getJakartaTimeHHmm(this.clockService.now());
    const nextWorkdayCutoff = String(todayTimingConfig?.morningLockCutoff || '09:30');
    if (
      workdaysPassed > windowWorkdays ||
      (workdaysPassed === windowWorkdays && currentTimeStr > nextWorkdayCutoff)
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Batas waktu perubahan Laporan Lembur untuk tanggal ${workDateStr} sudah lewat (maksimal pukul ${nextWorkdayCutoff} WIB pada hari kerja berikutnya).`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const cleanNote = (dto.overtimeNote || '').trim();
    if (cleanNote.length < 10) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Ringkasan hasil & keterangan lembur wajib diisi minimal 10 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const durationMinutes = computeDurationMinutes(dto.startTime, dto.endTime);
    if (durationMinutes < 15 || durationMinutes > 720) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Durasi lembur harus berada di antara 15 menit hingga 12 jam.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    assertOvertimeAfterEvidence({
      afterEvidenceIds: dto.afterEvidenceIds,
      afterEvidenceLinks: dto.afterEvidenceLinks,
    });
    normalizeEvidenceLinks(dto.afterEvidenceLinks);

    const record: any = await (this.prisma as any).dailyAccountabilityRecord.findUnique({
      where: { id: existing.dailyRecordId },
      include: {
        commitments: true,
        additionalWorks: true,
        overtimeReports: true,
      },
    });
    const snap = (record?.orgContextSnapshot as any) || {};

    let taskText = existing.taskText;
    let projectCode: string | null = existing.projectCode || null;
    let linkedBlockerId: string | null = existing.linkedBlockerId || null;
    let isOperationalIncident = Boolean(existing.isOperationalIncident);
    let isManagerAssigned = Boolean(snap.overtimeReportMeta?.[String(reportId)]?.isManagerAssigned);
    let assignedManagerUser: { id: string; fullName: string } | null = isManagerAssigned
      ? {
          id: snap.overtimeReportMeta?.[String(reportId)]?.assignedByUserId || '',
          fullName: snap.overtimeReportMeta?.[String(reportId)]?.assignedByName || 'Atasan',
        }
      : null;
    let weight: WorkWeight = existing.weight || WorkWeight.MEDIUM;
    let priorityLevel: TaskPriorityLevel = existing.priorityLevel || TaskPriorityLevel.NORMAL;
    let noBeforeEvidenceDeclared = Boolean(existing.noBeforeEvidenceDeclared);
    let weightApprovalStatus: PointApprovalStatus = PointApprovalStatus.NOT_REQUIRED;
    let continuation: ContinuationStatus =
      dto.outcome === OvertimeOutcome.COMPLETED
        ? ContinuationStatus.DO_NOT_CONTINUE
        : dto.continuation || ContinuationStatus.CONTINUE;

    if (existing.reportType === OvertimeReportType.CONTINUE_COMMITMENT) {
      const src = (record?.commitments || []).find(
        (c: any) => c.id === existing.sourceCommitmentId,
      );
      if (
        dto.outcome === OvertimeOutcome.COMPLETED ||
        (dto.outcome === OvertimeOutcome.ADDITIONAL_PROGRESS && src?.outcome === 'NOT_COMPLETED')
      ) {
        weightApprovalStatus = PointApprovalStatus.PENDING;
      }
      continuation =
        dto.outcome === OvertimeOutcome.COMPLETED
          ? ContinuationStatus.DO_NOT_CONTINUE
          : ContinuationStatus.CONTINUE;
    } else if (existing.reportType === OvertimeReportType.CONTINUE_ADDITIONAL_WORK) {
      const src = (record?.additionalWorks || []).find(
        (aw: any) => aw.id === existing.sourceAdditionalWorkId,
      );
      if (
        dto.outcome === OvertimeOutcome.COMPLETED ||
        (dto.outcome === OvertimeOutcome.ADDITIONAL_PROGRESS && src?.outcome === 'NOT_COMPLETED')
      ) {
        weightApprovalStatus = PointApprovalStatus.PENDING;
      }
      continuation =
        dto.outcome === OvertimeOutcome.COMPLETED
          ? ContinuationStatus.DO_NOT_CONTINUE
          : ContinuationStatus.CONTINUE;
    } else {
      // NEW_OVERTIME_TASK
      const cleanTaskText = (dto.taskText ?? existing.taskText ?? '').trim();
      if (cleanTaskText.length < 5) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Deskripsi tugas lembur baru wajib diisi minimal 5 karakter.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      assertSmartMandatoryBeforeEvidence({
        itemLabel: 'Tugas lembur baru',
        beforeEvidenceIds: dto.beforeEvidenceIds,
        beforeEvidenceLinks: dto.beforeEvidenceLinks,
        noBeforeEvidenceDeclared: Boolean(dto.noBeforeEvidenceDeclared),
      });
      normalizeEvidenceLinks(dto.beforeEvidenceLinks);

      taskText = cleanTaskText;
      projectCode = dto.projectCode?.trim() || null;
      linkedBlockerId = dto.linkedBlockerId?.trim() || null;
      weight = dto.weight || existing.weight || WorkWeight.MEDIUM;
      isOperationalIncident = Boolean(dto.isOperationalIncident);
      priorityLevel = isOperationalIncident
        ? TaskPriorityLevel.HIGH
        : dto.priorityLevel || TaskPriorityLevel.NORMAL;
      isManagerAssigned = Boolean(dto.isManagerAssigned);
      assignedManagerUser = null;

      if (isManagerAssigned) {
        const cleanAssignedByUserId = (dto.assignedByUserId || '').trim();
        if (!cleanAssignedByUserId) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Pilih nama atasan, Lead, atau PM yang menugaskan pekerjaan lembur baru ini.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        if (cleanAssignedByUserId === userId) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Anda tidak dapat memilih diri sendiri sebagai atasan pemberi tugas lembur.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        const managerUser = (this.prisma as any).user?.findUnique
          ? await (this.prisma as any).user.findUnique({
              where: { id: cleanAssignedByUserId },
              select: { id: true, fullName: true, status: true },
            })
          : null;
        if (!managerUser || (managerUser.status && managerUser.status !== 'ACTIVE')) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Atasan pemberi tugas lembur tidak ditemukan atau sudah tidak aktif.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        await assertUserIsNotIntern(this.prisma, cleanAssignedByUserId, 'atasan penugas');
        assignedManagerUser = {
          id: managerUser.id,
          fullName: managerUser.fullName || 'Atasan',
        };
      }

      let isCriticalBlocker = false;
      if (linkedBlockerId) {
        if ((this.prisma as any).blockerTicket?.findUnique) {
          const blk = await (this.prisma as any).blockerTicket.findUnique({
            where: { id: linkedBlockerId },
            select: {
              id: true,
              type: true,
              status: true,
              severity: true,
              projectCodeReference: true,
              waitingForFunction: true,
              raisedByUserId: true,
              assignedOwnerId: true,
            },
          });
          if (!blk || (!ACTIVE_BLOCKER_STATUSES.includes(blk.status) && linkedBlockerId !== existing.linkedBlockerId)) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message:
                'Tiket Blocker yang dipilih pada Tugas Lembur Baru tidak ditemukan atau sudah tidak aktif.',
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
          const canSeeOtBlocker = await canViewerAccessBlocker({
            prisma: this.prisma,
            today: new Date(todayStr),
            ticket: blk,
            viewerUserId: userId,
            mode: 'COLLABORATION_QUEUE',
          });
          if (!canSeeOtBlocker) {
            throw new AppException({
              code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
              message:
                'Anda tidak memiliki wewenang mengakses tiket Blocker kategori sensitif tersebut.',
              statusCode: HttpStatus.FORBIDDEN,
            });
          }
          if (
            blk.raisedByUserId &&
            blk.raisedByUserId === userId &&
            blk.assignedOwnerId !== userId
          ) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message:
                'Tiket Blocker yang Anda laporkan sendiri tidak dapat dipilih sebagai Blocker yang Dikerjakan.',
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
          isCriticalBlocker = blk.severity === 'CRITICAL';
        }

        const cMetaMap = snap.commitmentMeta || {};
        const usedInCommit = Object.values(cMetaMap).some(
          (m: any) => m?.resolvingBlockerId === linkedBlockerId,
        );
        const usedInAw = (record?.additionalWorks || []).some(
          (aw: any) => aw.linkedBlockerId === linkedBlockerId,
        );
        const usedInOtherOt = (record?.overtimeReports || []).some(
          (ot: any) =>
            ot.id !== reportId &&
            ot.reportType === OvertimeReportType.NEW_OVERTIME_TASK &&
            ot.linkedBlockerId === linkedBlockerId,
        );
        if (usedInCommit || usedInAw || usedInOtherOt) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message:
              'Tiket Blocker ini sudah tercatat sebagai Blocker yang Dikerjakan pada tugas lain di tanggal kerja yang sama.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }

      if (
        priorityLevel === TaskPriorityLevel.HIGH &&
        !isOperationalIncident &&
        !isManagerAssigned &&
        !isCriticalBlocker
      ) {
        const maxSelfHigh = Number(pointCfg.maxSelfHighPriorityPerDay ?? 2);
        const cMetaMap = snap.commitmentMeta || {};
        const otMetaMap = snap.overtimeReportMeta || {};
        let usedSelfHigh = 0;

        for (const c of record?.commitments || []) {
          if (c.priorityLevel !== TaskPriorityLevel.HIGH) continue;
          const cm = cMetaMap[String(c.sequenceNo)] || {};
          const ids = [cm.linkedBlockerId, cm.resolvingBlockerId].filter(Boolean);
          let crit = false;
          if (ids.length > 0 && (this.prisma as any).blockerTicket?.findFirst) {
            const hit = await (this.prisma as any).blockerTicket.findFirst({
              where: { id: { in: ids }, severity: 'CRITICAL' },
              select: { id: true },
            });
            crit = Boolean(hit);
          }
          if (!crit) usedSelfHigh += 1;
        }
        for (const aw of record?.additionalWorks || []) {
          if (aw.priorityLevel !== TaskPriorityLevel.HIGH) continue;
          if (aw.reason === 'NEWLY_ASSIGNED' || aw.reason === 'OPERATIONAL_INCIDENT') continue;
          let crit = false;
          if (aw.linkedBlockerId && (this.prisma as any).blockerTicket?.findUnique) {
            const blk = await (this.prisma as any).blockerTicket.findUnique({
              where: { id: aw.linkedBlockerId },
              select: { severity: true },
            });
            crit = blk?.severity === 'CRITICAL';
          }
          if (!crit) usedSelfHigh += 1;
        }
        for (const ot of record?.overtimeReports || []) {
          if (ot.id === reportId) continue;
          if (ot.reportType !== OvertimeReportType.NEW_OVERTIME_TASK) continue;
          if (ot.priorityLevel !== TaskPriorityLevel.HIGH) continue;
          if (ot.isOperationalIncident) continue;
          if (otMetaMap[String(ot.id)]?.isManagerAssigned) continue;
          let crit = false;
          if (ot.linkedBlockerId && (this.prisma as any).blockerTicket?.findUnique) {
            const blk = await (this.prisma as any).blockerTicket.findUnique({
              where: { id: ot.linkedBlockerId },
              select: { severity: true },
            });
            crit = blk?.severity === 'CRITICAL';
          }
          if (!crit) usedSelfHigh += 1;
        }

        if (usedSelfHigh + 1 > maxSelfHigh) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Maksimal ${maxSelfHigh} tugas Prioritas Tinggi pilihan sendiri per hari telah tercapai (Penugasan Baru dari Atasan, Perbaikan Error / Bug Kritis, dan Blocker Critical dikecualikan).`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }

      noBeforeEvidenceDeclared = Boolean(dto.noBeforeEvidenceDeclared);
      if (dto.outcome !== OvertimeOutcome.UNRESOLVED_ATTEMPT) {
        weightApprovalStatus = PointApprovalStatus.PENDING;
      }
    }

    const updated = await this.prisma.$transaction(async (tx: any) => {
      if (tx.pointLedgerEntry?.deleteMany) {
        await tx.pointLedgerEntry.deleteMany({
          where: {
            sourceEntityType: 'overtime_reports',
            sourceEntityId: reportId,
            status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
          },
        });
      }

      const row = await tx.overtimeReport.update({
        where: { id: reportId },
        data: {
          taskText,
          projectCode,
          linkedBlockerId,
          isOperationalIncident,
          startTime: dto.startTime,
          endTime: dto.endTime,
          durationMinutes,
          outcome: dto.outcome,
          continuation,
          overtimeNote: cleanNote,
          noBeforeEvidenceDeclared,
          weight,
          weightApprovalStatus,
          priorityLevel,
        },
      });

      if (existing.reportType === OvertimeReportType.NEW_OVERTIME_TASK) {
        const keepBeforeIds = Array.from(new Set((dto.beforeEvidenceIds || []).filter(Boolean)));
        if (tx.workEvidence?.updateMany) {
          await tx.workEvidence.updateMany({
            where: {
              overtimeReportId: reportId,
              stage: EvidenceStage.BEFORE,
              evidenceType: 'FILE',
              ...(keepBeforeIds.length > 0 ? { id: { notIn: keepBeforeIds } } : {}),
            },
            data: { overtimeReportId: null },
          });
        }
        await this.workEvidenceService.attachEvidencesInTx(tx, {
          userId,
          stage: EvidenceStage.BEFORE,
          overtimeReportId: reportId,
          evidenceIds: dto.beforeEvidenceIds,
          evidenceLinks: dto.beforeEvidenceLinks,
          replaceExistingLinks: true,
        });

        if (existing.dailyRecordId && tx.dailyAccountabilityRecord?.update) {
          const nextOtMeta = { ...(snap.overtimeReportMeta || {}) };
          if (isManagerAssigned && assignedManagerUser) {
            nextOtMeta[String(reportId)] = {
              isManagerAssigned: true,
              assignedByUserId: assignedManagerUser.id,
              assignedByName: assignedManagerUser.fullName,
            };
          } else {
            delete nextOtMeta[String(reportId)];
          }
          await tx.dailyAccountabilityRecord.update({
            where: { id: existing.dailyRecordId },
            data: {
              orgContextSnapshot: {
                ...snap,
                overtimeReportMeta: nextOtMeta,
              },
            },
          });
        }
      }

      const keepAfterIds = Array.from(new Set((dto.afterEvidenceIds || []).filter(Boolean)));
      if (tx.workEvidence?.updateMany) {
        await tx.workEvidence.updateMany({
          where: {
            overtimeReportId: reportId,
            stage: EvidenceStage.AFTER,
            evidenceType: 'FILE',
            ...(keepAfterIds.length > 0 ? { id: { notIn: keepAfterIds } } : {}),
          },
          data: { overtimeReportId: null },
        });
      }
      await this.workEvidenceService.attachEvidencesInTx(tx, {
        userId,
        stage: EvidenceStage.AFTER,
        overtimeReportId: reportId,
        evidenceIds: dto.afterEvidenceIds,
        evidenceLinks: dto.afterEvidenceLinks,
        replaceExistingLinks: true,
      });

      return row;
    });

    if (this.pointLedgerEngine?.processOvertimeReportSubmitted) {
      await this.pointLedgerEngine.processOvertimeReportSubmitted(reportId);
    }

    if (
      existing.reportType === OvertimeReportType.NEW_OVERTIME_TASK &&
      dto.outcome !== OvertimeOutcome.UNRESOLVED_ATTEMPT &&
      (pointCfg.validationMode === 'MODE_2_AI' || pointCfg.validationMode === 'MODE_1_SHADOW_AI') &&
      this.aiWeightService?.evaluateTaskWeight
    ) {
      const aiEval = await this.aiWeightService
        .evaluateTaskWeight({
          userId,
          workDateStr,
          division: ((snap.function as CanonicalFunction) || CanonicalFunction.Engineering),
          jobTitle: snap.jobTitle || 'Staf',
          taskText: updated.taskText,
          projectCode: updated.projectCode || null,
          sourceStage: pointCfg.validationMode === 'MODE_1_SHADOW_AI' ? 'OVERTIME_SHADOW' : 'OVERTIME_ADVISORY',
          entityType: 'overtime_reports',
          entityId: reportId,
          employeeChosenWeight: updated.weight,
          enforceUserQuota: false,
        })
        .catch(() => null);
      if (aiEval?.ok && (this.prisma as any).overtimeReport?.update) {
        await (this.prisma as any).overtimeReport
          .update({
            where: { id: reportId },
            data: {
              aiRecommendedWeight: aiEval.recommendedWeight,
              aiConfidence: aiEval.confidence,
              aiReason: aiEval.reason,
            },
          })
          .catch(() => null);
      }
    }

    return {
      ...updated,
      workDate: workDateStr,
      isManagerAssigned,
      assignedByUserId: assignedManagerUser?.id || null,
      assignedByName: assignedManagerUser?.fullName || null,
      message: 'Laporan Lembur berhasil diperbarui.',
    };
  }

  /**
   * Menghapus Laporan Lembur milik sendiri selama belum diperiksa atasan.
   */
  async deleteOvertimeReport(userId: string, reportId: string) {
    const existing: any = await (this.prisma as any).overtimeReport.findUnique({
      where: { id: reportId },
    });
    if (!existing || existing.userId !== userId) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Laporan Lembur tidak ditemukan atau bukan milik Anda.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }
    const isUnreviewed = (status?: PointApprovalStatus | null) =>
      status === PointApprovalStatus.PENDING ||
      status === PointApprovalStatus.NOT_REQUIRED ||
      !status;
    const stillPending =
      isUnreviewed(existing.overtimeApprovalStatus) &&
      isUnreviewed(existing.weightApprovalStatus);
    if (!stillPending) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: 'Laporan Lembur yang sudah diperiksa atasan tidak dapat dihapus.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    let promotedReportId: string | null = null;
    let attachedStorageFiles: Array<{ storageProvider?: any; storageKey?: string | null }> = [];
    await this.prisma.$transaction(async (tx: any) => {
      if (tx.workEvidence?.findMany) {
        attachedStorageFiles = await tx.workEvidence.findMany({
          where: {
            overtimeReportId: reportId,
            storageKey: { not: null },
          },
          select: { storageProvider: true, storageKey: true },
        });
      }
      if (tx.pointLedgerEntry?.deleteMany) {
        await tx.pointLedgerEntry.deleteMany({
          where: {
            sourceEntityType: 'overtime_reports',
            sourceEntityId: reportId,
            status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
          },
        });
      }
      await tx.overtimeReport.delete({ where: { id: reportId } });
      if (
        existing.dailyRecordId &&
        tx.dailyAccountabilityRecord?.findUnique &&
        tx.dailyAccountabilityRecord?.update
      ) {
        const rec = await tx.dailyAccountabilityRecord.findUnique({
          where: { id: existing.dailyRecordId },
          select: { orgContextSnapshot: true },
        });
        const snap = (rec?.orgContextSnapshot as any) || null;
        if (snap?.overtimeReportMeta?.[String(reportId)]) {
          const nextOtMeta = { ...snap.overtimeReportMeta };
          delete nextOtMeta[String(reportId)];
          await tx.dailyAccountabilityRecord.update({
            where: { id: existing.dailyRecordId },
            data: {
              orgContextSnapshot: {
                ...snap,
                overtimeReportMeta: nextOtMeta,
              },
            },
          });
        }
      }

      // Butir 2.7: Bila laporan pertama yang membawa klaim +5 dihapus, pindahkan hak +5 ke laporan tersisa terawal di tanggal yang sama
      if (
        existing.overtimeApprovalStatus === PointApprovalStatus.PENDING &&
        existing.dailyRecordId &&
        tx.overtimeReport?.findFirst
      ) {
        const nextCandidate = await tx.overtimeReport.findFirst({
          where: {
            dailyRecordId: existing.dailyRecordId,
            id: { not: reportId },
            overtimeApprovalStatus: PointApprovalStatus.NOT_REQUIRED,
          },
          orderBy: { createdAt: 'asc' },
          select: { id: true },
        });
        if (nextCandidate?.id && tx.overtimeReport?.update) {
          await tx.overtimeReport.update({
            where: { id: nextCandidate.id },
            data: { overtimeApprovalStatus: PointApprovalStatus.PENDING },
          });
          promotedReportId = nextCandidate.id;
        }
      }
    });

    if (attachedStorageFiles.length > 0 && this.workEvidenceService) {
      await this.workEvidenceService.cleanupStorageObjects(attachedStorageFiles);
    }

    if (promotedReportId && this.pointLedgerEngine?.processOvertimeReportSubmitted) {
      await this.pointLedgerEngine.processOvertimeReportSubmitted(promotedReportId);
    }

    return {
      deleted: true,
      id: reportId,
      promotedOvertimeBonusReportId: promotedReportId,
      message: 'Laporan Lembur berhasil dihapus.',
    };
  }
}
