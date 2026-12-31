import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { PolicyService } from '../../policy/services/policy.service';
import {
  CalendarDayContext,
  CANONICAL_POLICY_FALLBACKS,
  formatCanonicalDivisionLabel,
  normalizeCanonicalDivisionKey,
  resolveCalendarDayContext,
  resolveDivisionCommitmentLimit,
} from '../../policy/policy.constants';
import { WorkdayService } from './workday.service';
import {
  WORK_EVIDENCE_METADATA_SELECT,
  WorkEvidenceService,
  assertSmartMandatoryAfterEvidence,
  assertSmartMandatoryBeforeEvidence,
  enrichWorkItemWithEvidences,
  normalizeEvidenceLinks,
} from './work-evidence.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { assertUserIsNotIntern } from '../../organization/utils/employment-status.util';
import { toJakartaDateOnly } from '../../common/time/date-only.util';
import { getDefaultFallbackDivisionCode } from '../../organization/constants/division.defaults';
import {
  canViewerAccessBlocker,
  filterBlockersByVisibilityScope,
} from '../utils/blocker-visibility.util';
import {
  AdditionalWorkReason,
  BlockerSeverity,
  CanonicalRole,
  CommitmentOutcome,
  CommitmentRisk,
  ComplianceEventStage,
  ContinuationStatus,
  DailyRiskStatus,
  EvidenceStage,
  LeaveStatus,
  NotificationChannel,
  NotificationStatus,
  PointApprovalStatus,
  PolicyCategory,
  TaskPriorityLevel,
  TimingStatus,
  UserStatus,
  WorkWeight,
  ZeroCommitmentReviewStatus,
} from '@prisma/client';
import { SubmitMorningCheckinDto } from '../dto/submit-morning-checkin.dto';
import { SubmitAdditionalWorkDto } from '../dto/submit-additional-work.dto';
import { SubmitEodOutcomeDto } from '../dto/submit-eod-outcome.dto';
import { ReviewZeroCommitmentDto } from '../dto/review-zero-commitment.dto';
import { ScopeResolverService } from '../../organization/services/scope-resolver.service';
import { PointLedgerEngineService } from '../../points/services/point-ledger-engine.service';
import { AiWeightRecommendationService } from '../../ai/services/ai-weight-recommendation.service';
import { OutboundNotificationService } from '../../notification/services/outbound-notification.service';

const ACTIVE_BLOCKER_STATUS_LIST = ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'PAUSED'];

const SELF_CREATED_ADDITIONAL_REASONS = new Set<AdditionalWorkReason>([
  AdditionalWorkReason.MISSED_IN_PLANNING,
  AdditionalWorkReason.MORNING_CUTOFF_MISSED,
  AdditionalWorkReason.PRIORITY_CHANGE,
  AdditionalWorkReason.OTHER,
]);

const MISSED_MORNING_REASONS = new Set<AdditionalWorkReason>([
  AdditionalWorkReason.MISSED_IN_PLANNING,
  AdditionalWorkReason.MORNING_CUTOFF_MISSED,
]);

@Injectable()
export class DailyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly policyService: PolicyService,
    private readonly workdayService: WorkdayService,
    @Optional() private readonly workEvidenceService?: WorkEvidenceService,
    @Optional() private readonly scopeResolver?: ScopeResolverService,
    @Optional() private readonly pointLedgerEngine?: PointLedgerEngineService,
    @Optional() private readonly aiWeightService?: AiWeightRecommendationService,
    @Optional() private readonly outboundNotificationService?: OutboundNotificationService,
  ) {}

  private async resolveActivePointPolicy(targetDate?: Date) {
    const fallback = CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM];
    try {
      const policy = await this.policyService.getActivePolicy(
        PolicyCategory.POINT_SYSTEM,
        targetDate,
      );
      return {
        ...fallback,
        ...(policy?.configurationValues && typeof policy.configurationValues === 'object'
          ? policy.configurationValues
          : {}),
      };
    } catch {
      return fallback;
    }
  }

  private async resolveDivisionExamplesForForm(divisionKey?: string | null) {
    const normalized = normalizeCanonicalDivisionKey(divisionKey);
    const targetFn = normalized || getDefaultFallbackDivisionCode();
    const grouped: Record<WorkWeight, any[]> = {
      LOW: [],
      MEDIUM: [],
      HIGH: [],
      VERY_HIGH: [],
    };
    let items: any[] = [];
    if ((this.prisma as any).workWeightExample?.findMany) {
      try {
        items = await (this.prisma as any).workWeightExample.findMany({
          where: {
            function: targetFn,
            isActive: true,
          },
          orderBy: [{ weight: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: {
            id: true,
            function: true,
            roleTitleScope: true,
            weight: true,
            exampleText: true,
            hintNote: true,
            sortOrder: true,
          },
        });
      } catch {
        items = [];
      }
    }
    for (const item of items || []) {
      const w = item?.weight as WorkWeight;
      if (grouped[w]) grouped[w].push(item);
    }
    return {
      function: targetFn,
      divisionLabel: formatCanonicalDivisionLabel(targetFn),
      totalCount: (items || []).length,
      grouped,
    };
  }

  private async validateBlockerIfProvided(
    linkedBlockerId: string | null,
    itemLabel: string,
  ): Promise<{ id: string; description: string; status: string; severity: string } | null> {
    if (!linkedBlockerId) return null;
    if (!(this.prisma as any).blockerTicket?.findUnique) return null;
    const blocker = await (this.prisma as any).blockerTicket.findUnique({
      where: { id: linkedBlockerId },
      select: { id: true, description: true, status: true, severity: true },
    });
    if (!blocker) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Tiket Blocker yang dikaitkan pada ${itemLabel} tidak ditemukan di sistem.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    return blocker;
  }

  private async isCriticalBlockerId(blockerId?: string | null): Promise<boolean> {
    if (!blockerId || !(this.prisma as any).blockerTicket?.findUnique) return false;
    try {
      const blk = await (this.prisma as any).blockerTicket.findUnique({
        where: { id: blockerId },
        select: { severity: true },
      });
      return blk?.severity === BlockerSeverity.CRITICAL;
    } catch {
      return false;
    }
  }

  private async countSelfHighAdditionalWorks(
    dailyRecordId: string | undefined,
    excludeWorkId?: string,
  ): Promise<number> {
    if (!dailyRecordId || !(this.prisma as any).additionalWork?.findMany) return 0;
    try {
      const rows = await (this.prisma as any).additionalWork.findMany({
        where: {
          dailyRecordId,
          priorityLevel: TaskPriorityLevel.HIGH,
        },
        select: {
          id: true,
          reason: true,
          linkedBlockerId: true,
          linkedBlocker: { select: { severity: true } },
        },
      });
      let count = 0;
      for (const row of rows || []) {
        if (excludeWorkId && row.id === excludeWorkId) continue;
        if (
          row.reason === AdditionalWorkReason.NEWLY_ASSIGNED ||
          row.reason === AdditionalWorkReason.OPERATIONAL_INCIDENT
        ) {
          continue;
        }
        if (row.linkedBlocker?.severity === BlockerSeverity.CRITICAL) continue;
        count += 1;
      }
      return count;
    } catch {
      return 0;
    }
  }

  private async validateResolvingBlocker(params: {
    userId: string;
    blockerId: string | null;
    itemLabel: string;
  }): Promise<{
    id: string;
    description: string;
    status: string;
    severity: string;
    raisedByUserId?: string | null;
    assignedOwnerId?: string | null;
  } | null> {
    if (!params.blockerId) return null;
    if (!(this.prisma as any).blockerTicket?.findUnique) return null;
    const blocker = await (this.prisma as any).blockerTicket.findUnique({
      where: { id: params.blockerId },
      select: {
        id: true,
        type: true,
        description: true,
        status: true,
        severity: true,
        projectCodeReference: true,
        waitingForFunction: true,
        raisedByUserId: true,
        assignedOwnerId: true,
      },
    });
    if (!blocker || !ACTIVE_BLOCKER_STATUS_LIST.includes(String(blocker.status))) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Tiket Blocker yang dipilih pada ${params.itemLabel} tidak ditemukan atau sudah tidak aktif.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    const canSeeResolving = await canViewerAccessBlocker({
      prisma: this.prisma,
      today: toJakartaDateOnly(this.clockService.now()),
      ticket: blocker,
      viewerUserId: params.userId,
      mode: 'COLLABORATION_QUEUE',
    });
    if (!canSeeResolving) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: `Anda tidak memiliki wewenang mengakses tiket Blocker kategori sensitif pada ${params.itemLabel}.`,
        statusCode: HttpStatus.FORBIDDEN,
      });
    }
    if (
      blocker.raisedByUserId &&
      blocker.raisedByUserId === params.userId &&
      blocker.assignedOwnerId !== params.userId
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Tiket Blocker yang Anda laporkan sendiri tidak dapat dipilih sebagai Blocker yang Dikerjakan. Jika tugas Anda tertahan tiket tersebut, pilih pada kolom Tiket Blocker Penyebab Hambatan.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    return blocker;
  }

  private async validateHinderingBlocker(
    blockerId: string | null,
    itemLabel: string,
    viewerUserId?: string,
  ): Promise<{ id: string; description: string; status: string; severity: string } | null> {
    if (!blockerId) return null;
    if (!(this.prisma as any).blockerTicket?.findUnique) return null;
    const blocker = await (this.prisma as any).blockerTicket.findUnique({
      where: { id: blockerId },
      select: {
        id: true,
        type: true,
        description: true,
        status: true,
        severity: true,
        projectCodeReference: true,
        waitingForFunction: true,
        raisedByUserId: true,
        assignedOwnerId: true,
      },
    });
    if (!blocker || !ACTIVE_BLOCKER_STATUS_LIST.includes(String(blocker.status))) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Tiket Blocker yang dikaitkan pada ${itemLabel} tidak ditemukan atau sudah tidak aktif. Pilih tiket Blocker yang masih berjalan.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    if (viewerUserId) {
      const canSeeHindering = await canViewerAccessBlocker({
        prisma: this.prisma,
        today: toJakartaDateOnly(this.clockService.now()),
        ticket: blocker,
        viewerUserId,
        mode: 'COLLABORATION_QUEUE',
      });
      if (!canSeeHindering) {
        throw new AppException({
          code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
          message: `Anda tidak memiliki wewenang mengakses tiket Blocker kategori sensitif pada ${itemLabel}.`,
          statusCode: HttpStatus.FORBIDDEN,
        });
      }
    }
    return blocker;
  }

  private async assertNoDuplicateResolvingBlockerOnRecord(params: {
    dailyRecordId?: string;
    orgContextSnapshot?: any;
    blockerId: string | null;
    excludeCommitments?: boolean;
    excludeAdditionalWorkId?: string;
  }): Promise<void> {
    if (!params.dailyRecordId || !params.blockerId) return;

    if (!params.excludeCommitments) {
      const cMetaMap = (params.orgContextSnapshot as any)?.commitmentMeta || {};
      const usedInCommitment = Object.values(cMetaMap).some(
        (m: any) => m?.resolvingBlockerId === params.blockerId,
      );
      if (usedInCommitment) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Tiket Blocker ini sudah tercatat sebagai Blocker yang Dikerjakan pada tugas lain di tanggal kerja yang sama. Gunakan 1 tugas terpadu atau lanjutkan tugas tersebut.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    if ((this.prisma as any).additionalWork?.findFirst) {
      try {
        const dupAw = await (this.prisma as any).additionalWork.findFirst({
          where: {
            dailyRecordId: params.dailyRecordId,
            linkedBlockerId: params.blockerId,
            ...(params.excludeAdditionalWorkId
              ? { id: { not: params.excludeAdditionalWorkId } }
              : {}),
          },
          select: { id: true },
        });
        if (dupAw) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message:
              'Tiket Blocker ini sudah tercatat sebagai Blocker yang Dikerjakan pada tugas lain di tanggal kerja yang sama. Gunakan 1 tugas terpadu atau lanjutkan tugas tersebut.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      } catch (err) {
        if (err instanceof AppException) throw err;
      }
    }

    if ((this.prisma as any).overtimeReport?.findFirst) {
      try {
        const dupOt = await (this.prisma as any).overtimeReport.findFirst({
          where: {
            dailyRecordId: params.dailyRecordId,
            reportType: 'NEW_OVERTIME_TASK',
            linkedBlockerId: params.blockerId,
          },
          select: { id: true },
        });
        if (dupOt) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message:
              'Tiket Blocker ini sudah tercatat sebagai Blocker yang Dikerjakan pada tugas lain di tanggal kerja yang sama. Gunakan 1 tugas terpadu atau lanjutkan tugas tersebut.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      } catch (err) {
        if (err instanceof AppException) throw err;
      }
    }
  }

  private async countSelfHighNewOvertimeTasks(
    dailyRecordId: string | undefined,
    orgContextSnapshot?: any,
  ): Promise<number> {
    if (!dailyRecordId || !(this.prisma as any).overtimeReport?.findMany) return 0;
    try {
      const rows = await (this.prisma as any).overtimeReport.findMany({
        where: {
          dailyRecordId,
          reportType: 'NEW_OVERTIME_TASK',
          priorityLevel: TaskPriorityLevel.HIGH,
        },
        select: {
          id: true,
          isOperationalIncident: true,
          linkedBlocker: { select: { severity: true } },
        },
      });
      if (!rows || rows.length === 0) return 0;
      let snap = orgContextSnapshot;
      if (snap === undefined && (this.prisma as any).dailyAccountabilityRecord?.findUnique) {
        const rec = await (this.prisma as any).dailyAccountabilityRecord.findUnique({
          where: { id: dailyRecordId },
          select: { orgContextSnapshot: true },
        });
        snap = rec?.orgContextSnapshot;
      }
      const otMetaMap = (snap as any)?.overtimeReportMeta || {};
      let count = 0;
      for (const row of rows) {
        if (row.isOperationalIncident) continue;
        if (otMetaMap[String(row.id)]?.isManagerAssigned) continue;
        if (row.linkedBlocker?.severity === BlockerSeverity.CRITICAL) continue;
        count += 1;
      }
      return count;
    } catch {
      return 0;
    }
  }

  private async countSelfHighCommitments(
    dailyRecordId: string | undefined,
    orgContextSnapshot?: any,
  ): Promise<number> {
    if (!dailyRecordId || !(this.prisma as any).commitment?.findMany) return 0;
    try {
      const rows = await (this.prisma as any).commitment.findMany({
        where: {
          dailyRecordId,
          priorityLevel: TaskPriorityLevel.HIGH,
        },
        select: {
          id: true,
          sequenceNo: true,
          blockers: { select: { severity: true } },
        },
      });
      const meta = (orgContextSnapshot as any)?.commitmentMeta || {};
      let count = 0;
      for (const row of rows || []) {
        const directCrit = Array.isArray(row.blockers)
          ? row.blockers.some((b: any) => b?.severity === BlockerSeverity.CRITICAL)
          : false;
        if (directCrit) continue;
        const slotMeta = meta[String(row.sequenceNo)] || {};
        if (slotMeta.linkedBlockerId && (await this.isCriticalBlockerId(slotMeta.linkedBlockerId))) {
          continue;
        }
        if (
          slotMeta.resolvingBlockerId &&
          (await this.isCriticalBlockerId(slotMeta.resolvingBlockerId))
        ) {
          continue;
        }
        count += 1;
      }
      return count;
    } catch {
      return 0;
    }
  }

  private async validateAndNormalizeTimeBonusClaim(params: {
    userId: string;
    recordDateStr: string;
    timingConfig: Record<string, any>;
    activeOrg?: { role?: string | null; function?: string | null } | null;
    reason?: AdditionalWorkReason | null;
    isOvertimeClaim?: boolean;
    overtimeNote?: string | null;
    overtimeWorkDate?: string | Date | null;
    isHolidayWorkClaim?: boolean;
    holidayWorkNote?: string | null;
    itemLabel: string;
  }): Promise<{
    isOvertimeClaim: boolean;
    overtimeNote: string | null;
    overtimeWorkDate: Date | null;
    isHolidayWorkClaim: boolean;
    holidayWorkNote: string | null;
  }> {
    const wantsOvertime = Boolean(params.isOvertimeClaim);
    const wantsHoliday = Boolean(params.isHolidayWorkClaim);

    if (wantsOvertime) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Klaim lembur kini dilaporkan terpisah melalui tab Laporan Lembur setelah Evaluasi Sore dikirim.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (wantsOvertime && wantsHoliday) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `${params.itemLabel}: Klaim Lembur dan Klaim Kerja Tanggal Merah tidak boleh dipilih bersamaan pada 1 tugas yang sama.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if ((wantsOvertime || wantsHoliday) && params.reason && MISSED_MORNING_REASONS.has(params.reason)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `${params.itemLabel}: Tugas dengan alasan terlewat catat pagi tidak berhak mengajukan Klaim Lembur maupun Klaim Kerja Tanggal Merah.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (!wantsOvertime && !wantsHoliday) {
      return {
        isOvertimeClaim: false,
        overtimeNote: null,
        overtimeWorkDate: null,
        isHolidayWorkClaim: false,
        holidayWorkNote: null,
      };
    }

    let rawActualDateStr: string | null = null;
    if (params.overtimeWorkDate) {
      rawActualDateStr =
        params.overtimeWorkDate instanceof Date
          ? params.overtimeWorkDate.toISOString().split('T')[0]
          : String(params.overtimeWorkDate).split('T')[0].trim();

      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawActualDateStr)) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `${params.itemLabel}: Format Tanggal Aktual Pengerjaan tidak valid (harus YYYY-MM-DD).`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (rawActualDateStr > params.recordDateStr) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `${params.itemLabel}: Tanggal aktual pengerjaan (${rawActualDateStr}) tidak boleh melebihi tanggal pencatatan (${params.recordDateStr}).`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const diffDays = Math.floor(
        (new Date(params.recordDateStr).getTime() - new Date(rawActualDateStr).getTime()) /
          (24 * 60 * 60 * 1000),
      );
      if (diffDays > 14) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `${params.itemLabel}: Tanggal aktual pengerjaan tidak boleh lebih dari 14 hari kalender sebelum tanggal pencatatan.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const effectiveDateStr = rawActualDateStr || params.recordDateStr;
    const actualDayCtx = await this.resolveDayContextForUser(
      params.userId,
      effectiveDateStr,
      params.timingConfig,
      params.activeOrg,
    );

    if (wantsHoliday) {
      if (actualDayCtx.dayCategory !== 'HOLIDAY_OPTIONAL_WORK') {
        const msg =
          actualDayCtx.dayCategory === 'WEEKEND'
            ? `${params.itemLabel}: Tanggal ${effectiveDateStr} adalah hari Sabtu/Minggu (bukan Tanggal Merah), sehingga tidak ada tambahan Klaim Kerja Tanggal Merah.`
            : actualDayCtx.dayCategory === 'HOLIDAY_EXPECTED_WORK'
              ? `${params.itemLabel}: Anda termasuk kelompok yang diwajarkan masuk pada Tanggal Merah (${effectiveDateStr}), sehingga tetap mendapat poin dasar penuh tanpa tambahan Klaim Kerja Tanggal Merah.`
              : `${params.itemLabel}: Klaim Kerja Tanggal Merah hanya berlaku pada Tanggal Merah resmi perusahaan (${effectiveDateStr} tercatat sebagai hari kerja biasa).`;
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: msg,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const cleanNote = (params.holidayWorkNote || '').trim();
      if (cleanNote.length < 5) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `${params.itemLabel}: Keterangan kerja tanggal merah wajib diisi minimal 5 karakter.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      return {
        isOvertimeClaim: false,
        overtimeNote: null,
        overtimeWorkDate: rawActualDateStr ? new Date(rawActualDateStr) : null,
        isHolidayWorkClaim: true,
        holidayWorkNote: cleanNote,
      };
    }

    // wantsOvertime
    if (actualDayCtx.dayCategory === 'HOLIDAY_OPTIONAL_WORK') {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `${params.itemLabel}: Tanggal ${effectiveDateStr} adalah Tanggal Merah resmi — gunakan pilihan "Klaim Kerja Tanggal Merah", bukan Klaim Lembur.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    if (actualDayCtx.dayCategory === 'WEEKEND') {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `${params.itemLabel}: Hari Sabtu dan Minggu bukan hari tambahan poin lembur; tugas tetap mendapat poin dasar penuh tanpa Klaim Lembur.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    if (actualDayCtx.dayCategory === 'HOLIDAY_EXPECTED_WORK') {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `${params.itemLabel}: Kelompok yang diwajarkan masuk pada tanggal merah tetap mendapat poin dasar penuh tanpa tambahan Klaim Lembur.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const cleanOvertimeNote = (params.overtimeNote || '').trim();
    if (cleanOvertimeNote.length < 5) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `${params.itemLabel}: Keterangan lembur wajib diisi minimal 5 karakter (misal jam pengerjaan dan ringkasan tugas).`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    return {
      isOvertimeClaim: true,
      overtimeNote: cleanOvertimeNote,
      overtimeWorkDate: rawActualDateStr ? new Date(rawActualDateStr) : null,
      isHolidayWorkClaim: false,
      holidayWorkNote: null,
    };
  }

  /**
   * Resolusi batas minimal dan maksimal Komitmen Pagi sesuai divisi aktif pengguna
   * berdasarkan kebijakan COMMITMENT_QUOTA (fallback kompatibilitas ke COMPLIANCE_THRESHOLD) (R-01, K-10).
   */
  private async resolveUserCommitmentLimits(
    userId: string,
    workDate: Date,
    activeOrgOverride?: { function?: string | null } | null,
  ): Promise<{ min: number; max: number; division: string | null; divisionLabel: string }> {
    let quotaConfig: Record<string, any> = {};
    try {
      const quotaPolicy = await this.policyService.getActivePolicy(
        PolicyCategory.COMMITMENT_QUOTA,
        workDate,
      );
      if (quotaPolicy && !(quotaPolicy as any).isFallback && quotaPolicy.configurationValues?.divisionCommitmentLimits) {
        quotaConfig = quotaPolicy.configurationValues;
      } else {
        const legacyComp = await this.policyService.getActivePolicy(
          PolicyCategory.COMPLIANCE_THRESHOLD,
          workDate,
        );
        quotaConfig = legacyComp?.configurationValues?.divisionCommitmentLimits
          ? legacyComp.configurationValues
          : quotaPolicy?.configurationValues || {};
      }
    } catch {
      quotaConfig = {};
    }

    let divisionKey: string | null = activeOrgOverride?.function || null;
    if (activeOrgOverride === undefined && this.prisma.organizationalAssignment?.findFirst) {
      const activeOrg = await this.prisma.organizationalAssignment.findFirst({
        where: {
          userId,
          effectiveDate: { lte: workDate },
          OR: [{ endDate: null }, { endDate: { gte: workDate } }],
        },
        orderBy: { effectiveDate: 'desc' },
        select: { function: true },
      });
      divisionKey = activeOrg?.function || null;
    }

    return resolveDivisionCommitmentLimit(quotaConfig, divisionKey);
  }

  /**
   * Resolusi konteks kalender hari (REGULAR_WORKDAY / WEEKEND / HOLIDAY_EXPECTED_WORK / HOLIDAY_OPTIONAL_WORK)
   * beserta batas jam pagi yang berlaku untuk pengguna dari HOLIDAY_WORK_POLICY & CHECKIN_TIMING (Fase 1.5 / R-04).
   */
  private async resolveDayContextForUser(
    userId: string,
    dateStr: string,
    timingConfig: Record<string, any>,
    activeOrgOverride?: { role?: string | null; function?: string | null } | null,
  ): Promise<CalendarDayContext> {
    const targetDate = new Date(dateStr);
    let holiday: { holidayName?: string | null; expectedWorkOverride?: any } | null = null;
    if ((this.prisma as any).companyHoliday?.findFirst) {
      try {
        holiday = await (this.prisma as any).companyHoliday.findFirst({
          where: { holidayDate: targetDate },
          select: { holidayName: true, expectedWorkOverride: true },
        });
      } catch {
        holiday = null;
      }
    }

    let holidayConfig: Record<string, any> = {};
    try {
      const holidayPolicy = await this.policyService.getActivePolicy(
        PolicyCategory.HOLIDAY_WORK_POLICY,
        targetDate,
      );
      if (holidayPolicy && !(holidayPolicy as any).isFallback && holidayPolicy.configurationValues) {
        holidayConfig = holidayPolicy.configurationValues;
      }
    } catch {
      holidayConfig = {};
    }

    let userRole: string | null = activeOrgOverride?.role || null;
    let userFunction: string | null = activeOrgOverride?.function || null;
    if (activeOrgOverride === undefined && this.prisma.organizationalAssignment?.findFirst) {
      const activeOrg = await this.prisma.organizationalAssignment.findFirst({
        where: {
          userId,
          effectiveDate: { lte: targetDate },
          OR: [{ endDate: null }, { endDate: { gte: targetDate } }],
        },
        orderBy: { effectiveDate: 'desc' },
        select: { role: true, function: true },
      });
      userRole = activeOrg?.role || null;
      userFunction = activeOrg?.function || null;
    }

    return resolveCalendarDayContext({
      dateStr,
      holiday,
      timingConfig,
      holidayConfig,
      user: { id: userId, role: userRole, function: userFunction },
    });
  }

  /**
   * Mengambil status komitmen harian user (hari ini), status cutoff jam kerja,
   * dan daftar tugas carry-over yang tersedia dari hari kerja sebelumnya.
   */
  async getTodayState(userId: string, targetDate?: Date) {
    const todayStr = targetDate
      ? targetDate.toISOString().split('T')[0]
      : this.clockService.todayString('Asia/Jakarta');

    const todayDate = new Date(todayStr);

    // Ambil kebijakan waktu checkin aktif
    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      todayDate,
    );
    const timingConfig = timingPolicy.configurationValues;

    // Evaluasi jam saat ini
    const currentTimeStr = this.clockService
      .now()
      .toLocaleTimeString('en-GB', {
        timeZone: timingConfig.timezone || 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

    // Ambil konteks organisasi aktif sekali untuk resolusi kategori hari & batas divisi
    const activeOrgForToday = this.prisma.organizationalAssignment?.findFirst
      ? await this.prisma.organizationalAssignment.findFirst({
          where: {
            userId,
            effectiveDate: { lte: todayDate },
            OR: [{ endDate: null }, { endDate: { gte: todayDate } }],
          },
          orderBy: { effectiveDate: 'desc' },
          select: { role: true, function: true },
        })
      : null;

    const dayContext = await this.resolveDayContextForUser(
      userId,
      todayStr,
      timingConfig,
      activeOrgForToday || null,
    );

    const morningOnTimeCutoff = dayContext.effectiveMorningOnTimeCutoff;
    const morningLockCutoff = dayContext.effectiveMorningLockCutoff;
    const eodLockCutoff = dayContext.effectiveEodLockCutoff;
    const eodOnTimeCutoff = dayContext.effectiveEodOnTimeCutoff;

    const isMorningLocked = currentTimeStr > morningLockCutoff;
    const isEodLocked = currentTimeStr > eodLockCutoff;

    // Ambil permohonan cuti resmi & dispensasi aktif hari ini (DEC-007, DEC-008, DEC-018)
    const { activeLeave, activeExemption } = await this.getActiveLeaveAndExemption(
      userId,
      todayDate,
    );

    // Ambil record hari ini jika sudah pernah dibuat
    const record = await this.prisma.dailyAccountabilityRecord.findUnique({
      where: {
        userId_workDate: {
          userId,
          workDate: todayDate,
        },
      },
      include: {
        zeroCommitmentReviewedBy: {
          select: { id: true, fullName: true },
        },
        commitments: {
          orderBy: { sequenceNo: 'asc' },
          include: {
            originCommitment: true,
            blockers: true,
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
        additionalWorks: {
          orderBy: { createdAt: 'asc' },
          include: {
            assignedByUser: { select: { id: true, fullName: true } },
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });

    // Ambil prioritas esok hari (H-1) & komitmen carry-over dari hari kerja sebelumnya + hari libur/akhir pekan yang ada CONTINUE (FR-11, DEC-013, K-03B)
    let availableCarryOvers: any[] = [];
    let tomorrowPriority: string | null = null;
    const carryOverSourceDates =
      typeof (this.workdayService as any).getCarryOverSourceDates === 'function'
        ? await (this.workdayService as any).getCarryOverSourceDates(userId, todayDate)
        : [await this.workdayService.getPreviousWorkday(userId, todayDate)];

    const continuedOriginIds = new Set<string>();
    const continuedAdditionalWorkIds = new Set<string>();
    const continuedOvertimeReportIds = new Set<string>();
    const seenCarryOverKeys = new Set<string>();
    let previousWorkdayOvertimeReminder: {
      eligible: true;
      workDate: string;
      cutoffTime: string;
      continuableCount: number;
    } | null = null;

    for (const srcDateStr of carryOverSourceDates) {
      const prevRecord = await this.prisma.dailyAccountabilityRecord.findUnique({
        where: {
          userId_workDate: {
            userId,
            workDate: new Date(srcDateStr),
          },
        },
        include: {
          commitments: true,
          additionalWorks: true,
          overtimeReports: true,
        },
      });

      if (!prevRecord) continue;
      if (!tomorrowPriority) {
        tomorrowPriority = (prevRecord.orgContextSnapshot as any)?.tomorrowPriority || null;
      }

      // Butir 2.6: Pengingat pagi jika kemarin (Hari Kerja Normal) punya tugas berlanjut sah lembur yang belum dilaporkan & masih <= morningLockCutoff
      if (
        !previousWorkdayOvertimeReminder &&
        !record?.morningSubmittedAt &&
        !activeLeave &&
        !activeExemption &&
        currentTimeStr <= morningLockCutoff &&
        Boolean(prevRecord.eodSubmittedAt)
      ) {
        const prevDayCtx = await this.resolveDayContextForUser(
          userId,
          srcDateStr,
          timingConfig,
          activeOrgForToday || null,
        );
        if (prevDayCtx.dayCategory === 'REGULAR_WORKDAY') {
          const reportedCmtIds = new Set<string>(
            ((prevRecord as any).overtimeReports || [])
              .map((ot: any) => ot.sourceCommitmentId)
              .filter(Boolean),
          );
          const reportedAwIds = new Set<string>(
            ((prevRecord as any).overtimeReports || [])
              .map((ot: any) => ot.sourceAdditionalWorkId)
              .filter(Boolean),
          );
          let continuableCount = 0;
          for (const c of prevRecord.commitments || []) {
            if (
              (c.outcome === 'PARTIALLY_COMPLETED' || c.outcome === 'NOT_COMPLETED') &&
              c.continuation !== ContinuationStatus.DO_NOT_CONTINUE &&
              !reportedCmtIds.has(c.id) &&
              !continuedOriginIds.has(c.id)
            ) {
              continuableCount += 1;
            }
          }
          for (const aw of (prevRecord as any).additionalWorks || []) {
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
              !continuedAdditionalWorkIds.has(aw.id)
            ) {
              continuableCount += 1;
            }
          }
          if (continuableCount > 0) {
            previousWorkdayOvertimeReminder = {
              eligible: true,
              workDate: srcDateStr,
              cutoffTime: morningLockCutoff,
              continuableCount,
            };
          }
        }
      }

      const completedOvertimeCommitIds = new Set<string>(
        ((prevRecord as any).overtimeReports || [])
          .filter((ot: any) => ot.outcome === 'COMPLETED' && ot.sourceCommitmentId)
          .map((ot: any) => ot.sourceCommitmentId),
      );
      const completedOvertimeAwIds = new Set<string>(
        ((prevRecord as any).overtimeReports || [])
          .filter((ot: any) => ot.outcome === 'COMPLETED' && ot.sourceAdditionalWorkId)
          .map((ot: any) => ot.sourceAdditionalWorkId),
      );

      // Catat originCommitmentId, originAdditionalWorkId, & originOvertimeReportId yang sudah dilanjutkan pada hari yang lebih baru
      for (const c of prevRecord.commitments || []) {
        if (c.originCommitmentId) {
          continuedOriginIds.add(c.originCommitmentId);
        }
        if ((c as any).originAdditionalWorkId) {
          continuedAdditionalWorkIds.add((c as any).originAdditionalWorkId);
        }
        if ((c as any).originOvertimeReportId) {
          continuedOvertimeReportIds.add((c as any).originOvertimeReportId);
        }
      }

      if (!record || record.commitments.length === 0) {
        const prevMeta = (prevRecord.orgContextSnapshot as any)?.commitmentMeta || {};
        const prevAwMeta = (prevRecord.orgContextSnapshot as any)?.additionalWorkMeta || {};

        const commitmentCarryOvers = (prevRecord.commitments || [])
          .filter(
            (c) =>
              c.continuation === ContinuationStatus.CONTINUE &&
              !continuedOriginIds.has(c.id) &&
              !completedOvertimeCommitIds.has(c.id) &&
              !seenCarryOverKeys.has(`cmt:${c.id}`),
          )
          .map((c: any) => {
            seenCarryOverKeys.add(`cmt:${c.id}`);
            const nextCount = c.carryOverDaysCount + 1;
            const cMeta = prevMeta[String(c.sequenceNo)] || {};
            const effectiveHinderedId = cMeta.eodHindranceUpdated
              ? cMeta.eodHinderedByBlockerId || null
              : cMeta.linkedBlockerId || c.blockers?.[0]?.id || null;
            return {
              draftKey: `cmt:${c.id}`,
              originType: 'COMMITMENT' as const,
              originCommitmentId: c.id,
              originAdditionalWorkId: null,
              originOvertimeReportId: null,
              chainRootId: c.chainRootId || c.id,
              taskText: c.taskText,
              referenceLink: c.referenceLink,
              projectCode: cMeta.projectCode || null,
              resolvingBlockerId: cMeta.resolvingBlockerId || null,
              linkedBlockerId: effectiveHinderedId,
              weight: c.approvedWeight || c.weight || WorkWeight.MEDIUM,
              priorityLevel: c.priorityLevel || TaskPriorityLevel.NORMAL,
              carryOverDaysCount: nextCount,
              suggestedRisk:
                nextCount >= 2 || effectiveHinderedId ? CommitmentRisk.AMBER : c.initialRisk,
              isAmberWarningAdvised: nextCount >= 2, // DEC-003: Saran AMBER jika carry-over berlanjut
              continuationReason: c.continuationReason || null,
            };
          });

        const awCarryOvers = ((prevRecord as any).additionalWorks || [])
          .filter(
            (aw: any) =>
              aw.continuation === ContinuationStatus.CONTINUE &&
              !continuedAdditionalWorkIds.has(aw.id) &&
              !completedOvertimeAwIds.has(aw.id) &&
              !seenCarryOverKeys.has(`aw:${aw.id}`),
          )
          .map((aw: any) => {
            seenCarryOverKeys.add(`aw:${aw.id}`);
            const awMeta = prevAwMeta[String(aw.id)] || {};
            const resolvingBlockerId = aw.linkedBlockerId || awMeta.linkedBlockerId || null;
            const hinderedId = awMeta.eodHinderedByBlockerId || null;
            return {
              draftKey: `aw:${aw.id}`,
              originType: 'ADDITIONAL_WORK' as const,
              originCommitmentId: null,
              originAdditionalWorkId: aw.id,
              originOvertimeReportId: null,
              chainRootId: aw.chainRootId || aw.id,
              taskText: aw.taskText,
              referenceLink: awMeta.referenceLink || null,
              projectCode: awMeta.projectCode || null,
              resolvingBlockerId,
              linkedBlockerId: hinderedId,
              weight: aw.approvedWeight || aw.weight || WorkWeight.MEDIUM,
              priorityLevel: aw.priorityLevel || TaskPriorityLevel.NORMAL,
              carryOverDaysCount: 1,
              suggestedRisk: hinderedId ? CommitmentRisk.AMBER : CommitmentRisk.GREEN,
              isAmberWarningAdvised: false,
              continuationReason: aw.continuationReason || null,
            };
          });

        const otCarryOvers = ((prevRecord as any).overtimeReports || [])
          .filter(
            (ot: any) =>
              ot.reportType === 'NEW_OVERTIME_TASK' &&
              ot.continuation === ContinuationStatus.CONTINUE &&
              ot.outcome !== 'COMPLETED' &&
              !continuedOvertimeReportIds.has(ot.id) &&
              !seenCarryOverKeys.has(`ot:${ot.id}`),
          )
          .map((ot: any) => {
            seenCarryOverKeys.add(`ot:${ot.id}`);
            return {
              draftKey: `ot:${ot.id}`,
              originType: 'OVERTIME_REPORT' as const,
              originCommitmentId: null,
              originAdditionalWorkId: null,
              originOvertimeReportId: ot.id,
              chainRootId: ot.chainRootId || ot.id,
              taskText: ot.taskText,
              referenceLink: null,
              projectCode: ot.projectCode || null,
              resolvingBlockerId: ot.linkedBlockerId || null,
              linkedBlockerId: null,
              weight: ot.approvedWeight || ot.weight || WorkWeight.MEDIUM,
              priorityLevel: ot.priorityLevel || TaskPriorityLevel.NORMAL,
              carryOverDaysCount: 1,
              suggestedRisk: CommitmentRisk.GREEN,
              isAmberWarningAdvised: false,
              continuationReason: ot.overtimeNote || null,
            };
          });

        availableCarryOvers.push(...commitmentCarryOvers, ...awCarryOvers, ...otCarryOvers);
      }
    }

    // Ambil daftar proyek aktif murni dari ProjectAuthorityMapping di basis data
    let dbProjects: Array<{ projectCode: string; projectName: string }> = [];
    if ((this.prisma as any).projectAuthorityMapping?.findMany) {
      const mappings = await (this.prisma as any).projectAuthorityMapping.findMany({
        where: {
          effectiveDate: { lte: todayDate },
          OR: [{ endDate: null }, { endDate: { gt: todayDate } }],
        },
        select: { projectCode: true, projectName: true },
      });
      dbProjects = mappings || [];
    }
    const projectMap = new Map<string, string>();
    for (const p of dbProjects) {
      if (p.projectCode && !projectMap.has(p.projectCode)) {
        projectMap.set(p.projectCode, p.projectName || p.projectCode);
      }
    }
    const availableProjects = Array.from(projectMap.entries()).map(([projectCode, projectName]) => ({
      projectCode,
      projectName,
    }));

    // Ambil daftar blocker aktif (OPEN / ACKNOWLEDGED / IN_PROGRESS / PAUSED)
    let activeBlockers: Array<{
      id: string;
      code: string;
      description: string;
      severity: string;
      projectCodeReference: string | null;
      status: string;
      raisedByUserId: string | null;
      assignedOwnerId: string | null;
      isReporter: boolean;
      isAssignedOwner: boolean;
    }> = [];
    let myActiveBlockers: Array<{
      id: string;
      code: string;
      description: string;
      severity: string;
      type: string;
      status: string;
    }> = [];
    if ((this.prisma as any).blockerTicket?.findMany) {
      const [openBlockers, userBlockers] = await Promise.all([
        (this.prisma as any).blockerTicket.findMany({
          where: {
            status: { in: ACTIVE_BLOCKER_STATUS_LIST },
          },
          orderBy: { raisedAt: 'desc' },
          take: 100,
        }),
        (this.prisma as any).blockerTicket.findMany({
          where: {
            raisedByUserId: userId,
            status: { in: ACTIVE_BLOCKER_STATUS_LIST },
          },
          orderBy: { raisedAt: 'desc' },
          select: {
            id: true,
            description: true,
            severity: true,
            type: true,
            status: true,
          },
        }),
      ]);
      const visibleOpenBlockers = await filterBlockersByVisibilityScope({
        prisma: this.prisma,
        today: toJakartaDateOnly(this.clockService.now()),
        tickets: openBlockers || [],
        viewerUserId: userId,
        mode: 'COLLABORATION_QUEUE',
      });
      activeBlockers = visibleOpenBlockers.map((b: any) => ({
        id: b.id,
        code: `#BLK-${String(b.id).slice(0, 6).toUpperCase()}`,
        description: b.description,
        severity: b.severity,
        projectCodeReference: b.projectCodeReference || null,
        status: b.status,
        raisedByUserId: b.raisedByUserId || null,
        assignedOwnerId: b.assignedOwnerId || null,
        isReporter: Boolean(b.raisedByUserId && b.raisedByUserId === userId),
        isAssignedOwner: Boolean(b.assignedOwnerId && b.assignedOwnerId === userId),
      }));
      myActiveBlockers = (userBlockers || []).map((b: any) => ({
        id: b.id,
        code: `#BLK-${String(b.id).slice(0, 6).toUpperCase()}`,
        description: b.description,
        severity: b.severity,
        type: b.type,
        status: b.status,
      }));
    }

    // Perkaya record dengan metadata projectCode, resolvingBlockerId, linkedBlockerId (penghambat), & eodHinderedByBlockerId
    let enrichedRecord: any = record;
    if (record) {
      const snap = (record.orgContextSnapshot as any) || {};
      const commitmentMeta = snap.commitmentMeta || {};
      const additionalWorkMeta = snap.additionalWorkMeta || {};

      enrichedRecord = {
        ...record,
        commitments: (record.commitments || []).map((c: any) => {
          const meta = commitmentMeta[String(c.sequenceNo)] || {};
          const morningHinderedId = meta.linkedBlockerId || c.blockers?.[0]?.id || null;
          return enrichWorkItemWithEvidences(
            {
              ...c,
              projectCode: meta.projectCode || null,
              resolvingBlockerId: meta.resolvingBlockerId || null,
              linkedBlockerId: morningHinderedId,
              eodHinderedByBlockerId: meta.eodHindranceUpdated
                ? meta.eodHinderedByBlockerId || null
                : morningHinderedId,
              eodHindranceUpdated: Boolean(meta.eodHindranceUpdated),
            },
            c.referenceLink,
          );
        }),
        additionalWorks: (record.additionalWorks || []).map((aw: any) => {
          const meta = additionalWorkMeta[String(aw.id)] || {};
          const legacyRef = meta.referenceLink || null;
          return enrichWorkItemWithEvidences(
            {
              ...aw,
              projectCode: meta.projectCode || null,
              linkedBlockerId: aw.linkedBlockerId || meta.linkedBlockerId || null,
              eodHinderedByBlockerId: meta.eodHinderedByBlockerId || null,
              eodHindranceUpdated: Boolean(meta.eodHindranceUpdated),
              exceededSelfHighQuota: Boolean(meta.exceededSelfHighQuota),
              highPriorityReason: meta.highPriorityReason || null,
              referenceLink: legacyRef,
            },
            legacyRef,
          );
        }),
      };
    }

    // Resolusi batas minimal & maksimal komitmen per divisi (R-01, K-10)
    const liveCommitmentLimits = await this.resolveUserCommitmentLimits(
      userId,
      todayDate,
      activeOrgForToday || null,
    );
    const snapLimits =
      record?.morningSubmittedAt != null &&
      (record.policySnapshot as any)?.commitmentLimits &&
      Number.isInteger(Number((record.policySnapshot as any).commitmentLimits.min)) &&
      Number.isInteger(Number((record.policySnapshot as any).commitmentLimits.max))
        ? (record.policySnapshot as any).commitmentLimits
        : null;
    const commitmentLimits = snapLimits || liveCommitmentLimits;

    const now = this.clockService.now();
    const isMorningReopenedActive = Boolean(
      record &&
        record.zeroCommitmentReviewStatus === ZeroCommitmentReviewStatus.REJECTED_REOPENED &&
        record.morningReopenedUntil != null &&
        new Date(record.morningReopenedUntil) > now &&
        record.eodSubmittedAt == null &&
        currentTimeStr <= eodLockCutoff,
    );
    const effectiveMorningLocked = isMorningReopenedActive ? false : isMorningLocked;

    const [pointCfg, divisionExamples, aiRuntime] = await Promise.all([
      this.resolveActivePointPolicy(todayDate),
      this.resolveDivisionExamplesForForm(activeOrgForToday?.function || null),
      this.aiWeightService?.getRuntimeStatusSummary
        ? this.aiWeightService.getRuntimeStatusSummary().catch(() => null)
        : Promise.resolve(null),
    ]);

    return {
      workDate: todayStr,
      currentTime: currentTimeStr,
      dayContext,
      pointSystem: {
        validationMode: pointCfg.validationMode,
        aiSuggestEnabled: Boolean(aiRuntime?.aiSuggestEnabled),
        aiConfidenceThreshold: Number(pointCfg.aiConfidenceThreshold ?? 75),
        isTrialPeriod: pointCfg.isTrialPeriod,
        basePoints: pointCfg.basePoints,
        priorityBonusLowMedium: pointCfg.priorityBonusLowMedium,
        priorityBonusHighVeryHigh: pointCfg.priorityBonusHighVeryHigh,
        maxSelfHighPriorityPerDay: pointCfg.maxSelfHighPriorityPerDay,
        overtimeBonusPoints: pointCfg.overtimeBonusPoints,
        holidayWorkBonusPoints: pointCfg.holidayWorkBonusPoints,
      },
      divisionExamples,
      cutoffTimings: {
        morningOnTimeCutoff,
        morningLockCutoff,
        eodOnTimeCutoff,
        eodLockCutoff,
        isMorningLocked: effectiveMorningLocked,
        isEodLocked,
        isMorningReopenedActive,
        morningReopenedUntil: record?.morningReopenedUntil
          ? new Date(record.morningReopenedUntil).toISOString()
          : null,
      },
      commitmentLimits,
      activeLeave: activeLeave
        ? {
            id: activeLeave.id,
            leaveType: activeLeave.leaveType,
            startDate: activeLeave.startDate.toISOString().split('T')[0],
            endDate: activeLeave.endDate.toISOString().split('T')[0],
            reason: activeLeave.reason,
          }
        : null,
      activeExemption: activeExemption
        ? {
            id: activeExemption.id,
            exemptionCategory: activeExemption.exemptionCategory,
            officialReferenceNumber: activeExemption.officialReferenceNumber || null,
            startDate: activeExemption.startDate.toISOString().split('T')[0],
            endDate: activeExemption.endDate
              ? activeExemption.endDate.toISOString().split('T')[0]
              : null,
            isPermanent: !activeExemption.endDate,
            reason: activeExemption.reason,
          }
        : null,
      record: enrichedRecord,
      availableCarryOvers,
      previousWorkdayOvertimeReminder,
      availableProjects,
      activeBlockers,
      myActiveBlockers,
      tomorrowPriority,
    };
  }

  /**
   * Mengirimkan Morning Commitment (0–3 komitmen) dengan penegakan DEC-002, DEC-004, DEC-008, DEC-013.
   */
  async submitMorningCheckin(userId: string, dto: SubmitMorningCheckinDto) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const inputWorkDate = dto.workDate.split('T')[0];

    // Penegakan DEC-008: Dilarang Backdating
    if (inputWorkDate < todayStr) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_BACKDATING_FORBIDDEN,
        message: `Pengisian komitmen pagi tidak boleh menggunakan tanggal masa lampau (${inputWorkDate} < ${todayStr}).`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const workDate = new Date(inputWorkDate);

    // Penegakan DEC-008 & DEC-018: Pembebasan otomatis pengisian komitmen saat cuti resmi atau dispensasi aktif
    await this.assertNotOnLeaveOrExemption(userId, workDate, 'komitmen harian');

    // Ambil kebijakan waktu checkin
    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      workDate,
    );
    const timingConfig = timingPolicy.configurationValues;

    const currentTimeStr = this.clockService
      .now()
      .toLocaleTimeString('en-GB', {
        timeZone: timingConfig.timezone || 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

    // Periksa apakah ada record yang sudah terbuka ulang melalui keputusan REJECT_AND_REOPEN (K-04)
    const existing = await this.prisma.dailyAccountabilityRecord.findUnique({
      where: {
        userId_workDate: {
          userId,
          workDate,
        },
      },
    });

    const now = this.clockService.now();
    const eodLockCutoff = timingConfig.eodLockCutoff || '21:00';
    const isReopenedWindow = Boolean(
      existing &&
        existing.zeroCommitmentReviewStatus === ZeroCommitmentReviewStatus.REJECTED_REOPENED &&
        existing.morningReopenedUntil != null &&
        new Date(existing.morningReopenedUntil) > now &&
        existing.eodSubmittedAt == null &&
        currentTimeStr <= eodLockCutoff,
    );

    if (existing && existing.morningSubmittedAt != null && !isReopenedWindow) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: 'Morning Commitment hari ini telah diserahkan dan terkunci. Perubahan data wajib melalui alur permohonan koreksi resmi.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    // Ambil snapshot konteks organisasi user saat ini terlebih dahulu untuk resolusi hari & batas divisi (R-01, R-04)
    const activeOrg = await this.prisma.organizationalAssignment.findFirst({
      where: {
        userId,
        effectiveDate: { lte: workDate },
        OR: [{ endDate: null }, { endDate: { gte: workDate } }],
      },
      orderBy: { effectiveDate: 'desc' },
    });

    const dayContext = await this.resolveDayContextForUser(
      userId,
      inputWorkDate,
      timingConfig,
      activeOrg || null,
    );

    // Penegakan DEC-002 & R-04: Penguncian cut-off sesuai kategori hari (dikecualikan selama jendela buka ulang 60 menit aktif)
    if (currentTimeStr > dayContext.effectiveMorningLockCutoff && !isReopenedWindow) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
        message: `Batas waktu pengisian Morning Commitment telah terlewati (${dayContext.effectiveMorningLockCutoff} WIB) dan formulir terkunci. Silakan ajukan permohonan koreksi jika diperlukan.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const commitmentLimits = await this.resolveUserCommitmentLimits(
      userId,
      workDate,
      activeOrg || null,
    );

    // Validasi daftar komitmen sesuai batas divisi aktif (R-01)
    if (!Array.isArray(dto.commitments)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Daftar komitmen harian wajib berupa array yang valid.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    // Kasus 0 Komitmen (tetap dibuka secara universal dengan syarat wajib alasan, kecuali pada jendela isi ulang pasca-penolakan)
    if (dto.commitments.length === 0) {
      if (isReopenedWindow) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Pengajuan 0 Komitmen Anda telah ditolak atasan. Pada jendela pengisian ulang ini, Anda wajib mengisi komitmen kerja harian sesuai batas divisi Anda.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (!dto.zeroCommitmentReason || dto.zeroCommitmentReason.trim().length < 10) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Pengisian 0 komitmen WAJIB menyertakan alasan sah minimal 10 karakter.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    } else if (
      dto.commitments.length < commitmentLimits.min ||
      dto.commitments.length > commitmentLimits.max
    ) {
      const rangeMsg =
        commitmentLimits.min === commitmentLimits.max
          ? `wajib tepat ${commitmentLimits.min} tugas`
          : `harus berada di antara ${commitmentLimits.min} hingga ${commitmentLimits.max} tugas`;
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Jumlah komitmen harian untuk divisi ${commitmentLimits.divisionLabel} ${rangeMsg} (atau pilih 0 Komitmen dengan alasan sah).`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    // Evaluasi status timing (On-Time vs Late; pengisian ulang pasca penolakan 0 Komitmen selalu dicatat LATE sesuai K-04)
    const morningTiming = isReopenedWindow
      ? TimingStatus.LATE
      : currentTimeStr <= dayContext.effectiveMorningOnTimeCutoff
        ? TimingStatus.ON_TIME
        : TimingStatus.LATE;

    // Evaluasi initial daily status (resolvingBlockerId TIDAK membuat status menjadi YELLOW)
    let initialDailyStatus: DailyRiskStatus = DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT;
    if (dto.commitments.length > 0) {
      const hasRed = dto.commitments.some((c) => c.initialRisk === CommitmentRisk.RED);
      const hasAmber = dto.commitments.some(
        (c) =>
          c.initialRisk === CommitmentRisk.AMBER ||
          (c.initialRisk !== CommitmentRisk.GREEN && !!c.linkedBlockerId),
      );
      if (hasRed) {
        initialDailyStatus = DailyRiskStatus.RED;
      } else if (hasAmber) {
        initialDailyStatus = DailyRiskStatus.AMBER;
      } else {
        initialDailyStatus = DailyRiskStatus.GREEN;
      }
    }

    const pointCfg = await this.resolveActivePointPolicy(workDate);

    const orgContextSnapshot = {
      role: activeOrg?.role || 'EMPLOYEE',
      function: activeOrg?.function || 'Engineering',
      jobTitle: activeOrg?.jobTitle || 'Anggota Tim',
      directManagerId: activeOrg?.directManagerId || null,
    };

    const morningPolicySnapshot = {
      ...timingConfig,
      commitmentLimits,
      dayContext,
      pointSystem: pointCfg,
    };

    // Validasi & resolusi copy-forward komitmen (DEC-013 & K-03B)
    const carryOverSourceDates: string[] =
      typeof (this.workdayService as any).getCarryOverSourceDates === 'function'
        ? await (this.workdayService as any).getCarryOverSourceDates(userId, workDate)
        : [await this.workdayService.getPreviousWorkday(userId, workDate)];
    const carryOverSourceSet = new Set<string>(carryOverSourceDates);
    const prevWorkdayStr = carryOverSourceDates[0] || (await this.workdayService.getPreviousWorkday(userId, workDate));
    const resolvedCommitments: any[] = [];
    const commitmentMeta: Record<
      string,
      {
        projectCode?: string | null;
        linkedBlockerId?: string | null;
        resolvingBlockerId?: string | null;
      }
    > = {};
    const seenResolvingIds = new Set<string>();
    let selfHighPriorityCount = existing?.id
      ? (await this.countSelfHighAdditionalWorks(existing.id)) +
        (await this.countSelfHighNewOvertimeTasks(existing.id, (existing as any).orgContextSnapshot))
      : 0;

    for (let i = 0; i < dto.commitments.length; i++) {
      const item = dto.commitments[i];
      if (item.originCommitmentId && item.originAdditionalWorkId) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Komitmen #${i + 1} tidak boleh merujuk ke komitmen dan pekerjaan tambahan asal sekaligus.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      let resolvedKnownBlockerNote = item.knownBlockerNote
        ? item.knownBlockerNote.trim()
        : null;
      const resolvingBlockerId =
        item.resolvingBlockerId && item.resolvingBlockerId.trim()
          ? item.resolvingBlockerId.trim()
          : null;
      const rawLinkedBlockerId =
        item.linkedBlockerId && item.linkedBlockerId.trim()
          ? item.linkedBlockerId.trim()
          : null;
      const linkedBlockerId =
        item.initialRisk === CommitmentRisk.GREEN ? null : rawLinkedBlockerId;
      let isCriticalBlocker = false;

      if (resolvingBlockerId) {
        if (seenResolvingIds.has(resolvingBlockerId)) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Tiket Blocker yang sama tidak boleh dipilih sebagai Blocker yang Dikerjakan pada lebih dari 1 komitmen di hari yang sama (Komitmen #${i + 1}).`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        seenResolvingIds.add(resolvingBlockerId);
        const resolvingBlk = await this.validateResolvingBlocker({
          userId,
          blockerId: resolvingBlockerId,
          itemLabel: `Komitmen #${i + 1}`,
        });
        await this.assertNoDuplicateResolvingBlockerOnRecord({
          dailyRecordId: existing?.id,
          orgContextSnapshot: existing?.orgContextSnapshot,
          blockerId: resolvingBlockerId,
          excludeCommitments: true,
        });
        if (resolvingBlk?.severity === BlockerSeverity.CRITICAL) {
          isCriticalBlocker = true;
        }
      }

      if (resolvingBlockerId && linkedBlockerId && resolvingBlockerId === linkedBlockerId) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Tiket Blocker penyebab hambatan tidak boleh sama dengan Blocker yang sedang dikerjakan pada Komitmen #${i + 1}.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      // Penegakan DEC-020: Risiko RED wajib menautkan tiket Blocker aktif penyebab hambatan
      if (item.initialRisk === CommitmentRisk.RED) {
        if (!linkedBlockerId) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Komitmen #${i + 1} dengan tingkat risiko RED wajib mengaitkan tiket Blocker penyebab hambatan. Pilih tiket pada kolom Tiket Blocker Penyebab Hambatan atau buat tiket baru terlebih dahulu.`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }

        const blocker = await this.validateHinderingBlocker(
          linkedBlockerId,
          `Komitmen #${i + 1}`,
          userId,
        );
        if (blocker) {
          if (blocker.severity === BlockerSeverity.CRITICAL) {
            isCriticalBlocker = true;
          }
          if (!resolvedKnownBlockerNote) {
            const blkCode = `#BLK-${String(blocker.id).slice(0, 6).toUpperCase()}`;
            resolvedKnownBlockerNote = `Terkait kendala aktif ${blkCode}: ${blocker.description}`;
          }
        }
      } else if (linkedBlockerId) {
        const blocker = await this.validateHinderingBlocker(
          linkedBlockerId,
          `Komitmen #${i + 1}`,
          userId,
        );
        if (blocker?.severity === BlockerSeverity.CRITICAL) {
          isCriticalBlocker = true;
        }
      }

      // Penegakan DEC-021: Risiko AMBER/RED wajib menyertakan uraian potensi kendala
      if (
        (item.initialRisk === CommitmentRisk.AMBER ||
          item.initialRisk === CommitmentRisk.RED) &&
        (!resolvedKnownBlockerNote || resolvedKnownBlockerNote.length === 0)
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Komitmen #${i + 1} dengan risiko ${item.initialRisk} wajib menyertakan catatan potensi kendala (known blocker note).`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      let isCarryOver = false;
      let carryOverDaysCount = 0;
      let originCommitmentId: string | null = null;
      let originAdditionalWorkId: string | null = null;
      let originOvertimeReportId: string | null = null;
      let chainRootId: string | null = null;
      let inheritedWeight: WorkWeight | null = null;
      let inheritedPriority: TaskPriorityLevel | null = null;

      if (item.originCommitmentId) {
        const parentCommitment: any = await this.prisma.commitment.findUnique({
          where: { id: item.originCommitmentId },
          include: { dailyRecord: true },
        });

        if (
          !parentCommitment ||
          parentCommitment.dailyRecord.userId !== userId ||
          !carryOverSourceSet.has(parentCommitment.dailyRecord.workDate.toISOString().split('T')[0])
        ) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Komitmen #${i + 1} merujuk ke tugas carry-over yang tidak valid atau bukan berasal dari hari kerja sebelumnya (${prevWorkdayStr}).`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }

        isCarryOver = true;
        originCommitmentId = parentCommitment.id;
        carryOverDaysCount = parentCommitment.carryOverDaysCount + 1;
        chainRootId = parentCommitment.chainRootId || parentCommitment.id;
        inheritedWeight =
          parentCommitment.approvedWeight || parentCommitment.weight || WorkWeight.MEDIUM;
        inheritedPriority = parentCommitment.priorityLevel || TaskPriorityLevel.NORMAL;
      } else if (item.originAdditionalWorkId) {
        if (!(this.prisma as any).additionalWork?.findUnique) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Komitmen #${i + 1} merujuk ke pekerjaan tambahan asal yang tidak ditemukan.`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        const parentAw: any = await (this.prisma as any).additionalWork.findUnique({
          where: { id: item.originAdditionalWorkId },
          include: { dailyRecord: true },
        });

        if (
          !parentAw ||
          parentAw.dailyRecord?.userId !== userId ||
          !carryOverSourceSet.has(parentAw.dailyRecord.workDate.toISOString().split('T')[0])
        ) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Komitmen #${i + 1} merujuk ke pekerjaan tambahan lanjutan yang tidak valid atau bukan berasal dari hari kerja sebelumnya (${prevWorkdayStr}).`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }

        isCarryOver = true;
        originAdditionalWorkId = parentAw.id;
        carryOverDaysCount = 1;
        chainRootId = parentAw.chainRootId || parentAw.id;
        inheritedWeight = parentAw.approvedWeight || parentAw.weight || WorkWeight.MEDIUM;
        inheritedPriority = parentAw.priorityLevel || TaskPriorityLevel.NORMAL;
      } else if (item.originOvertimeReportId && (this.prisma as any).overtimeReport?.findUnique) {
        const parentOt: any = await (this.prisma as any).overtimeReport.findUnique({
          where: { id: item.originOvertimeReportId },
        });
        if (
          !parentOt ||
          parentOt.userId !== userId ||
          !carryOverSourceSet.has(new Date(parentOt.workDate).toISOString().split('T')[0])
        ) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Komitmen #${i + 1} merujuk ke tugas lembur lanjutan yang tidak valid atau bukan berasal dari hari kerja sebelumnya (${prevWorkdayStr}).`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        isCarryOver = true;
        originOvertimeReportId = parentOt.id;
        carryOverDaysCount = 1;
        chainRootId = parentOt.chainRootId || parentOt.id;
        inheritedWeight = parentOt.approvedWeight || parentOt.weight || WorkWeight.MEDIUM;
        inheritedPriority = parentOt.priorityLevel || TaskPriorityLevel.NORMAL;
      }

      const weight = item.weight || inheritedWeight || WorkWeight.MEDIUM;
      const priorityLevel = item.priorityLevel || inheritedPriority || TaskPriorityLevel.NORMAL;

      if (priorityLevel === TaskPriorityLevel.HIGH && !isCriticalBlocker) {
        selfHighPriorityCount += 1;
        const maxSelfHigh = Number(pointCfg.maxSelfHighPriorityPerDay ?? 2);
        if (selfHighPriorityCount > maxSelfHigh) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Maksimal ${maxSelfHigh} tugas Prioritas Tinggi pilihan sendiri per hari telah terlewati pada Komitmen #${i + 1} (tugas terkait Blocker Critical atau penugasan atasan dikecualikan).`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }

      const seqNo = i + 1;
      const projectCode = item.projectCode && item.projectCode.trim() ? item.projectCode.trim() : null;
      if (projectCode || linkedBlockerId || resolvingBlockerId) {
        commitmentMeta[String(seqNo)] = {
          projectCode,
          linkedBlockerId,
          resolvingBlockerId,
        };
      }

      // Validasi Wajib Cerdas (Smart Mandatory) Bukti Sebelum (Gelombang 2)
      const normalizedBeforeLinks = normalizeEvidenceLinks(item.beforeEvidenceLinks);
      const beforeEvidenceIds = Array.isArray(item.beforeEvidenceIds)
        ? item.beforeEvidenceIds.filter(Boolean)
        : [];
      assertSmartMandatoryBeforeEvidence({
        itemLabel: `Komitmen #${seqNo}`,
        beforeEvidenceIds,
        beforeEvidenceLinks: normalizedBeforeLinks,
        referenceLink: item.referenceLink,
        noBeforeEvidenceDeclared: item.noBeforeEvidenceDeclared,
      });

      resolvedCommitments.push({
        sequenceNo: seqNo,
        taskText: item.taskText.trim(),
        referenceLink: item.referenceLink ? item.referenceLink.trim() : null,
        noBeforeEvidenceDeclared: Boolean(item.noBeforeEvidenceDeclared),
        beforeEvidenceIds,
        beforeEvidenceLinks: normalizedBeforeLinks,
        initialRisk: item.initialRisk,
        knownBlockerNote: resolvedKnownBlockerNote,
        supportNeeded: item.supportNeeded ? item.supportNeeded.trim() : null,
        isCarryOver,
        carryOverDaysCount,
        originCommitmentId,
        originAdditionalWorkId,
        originOvertimeReportId,
        chainRootId,
        weight,
        priorityLevel,
        projectCode,
        linkedBlockerId,
      });
    }

    if (Object.keys(commitmentMeta).length > 0) {
      (orgContextSnapshot as any).commitmentMeta = commitmentMeta;
    }

    let savedRecord: any;

    const isZeroSubmission = resolvedCommitments.length === 0;
    const nextZeroReviewStatus = isZeroSubmission
      ? ZeroCommitmentReviewStatus.PENDING
      : isReopenedWindow
        ? ZeroCommitmentReviewStatus.REJECTED_REOPENED
        : null;

    // Jika record sudah ada dengan morningSubmittedAt == null atau sedang dalam jendela buka ulang (K-04)
    if (existing) {
      savedRecord = await this.executeMorningUpdate(
        existing.id,
        userId,
        morningPolicySnapshot,
        orgContextSnapshot,
        morningTiming,
        initialDailyStatus,
        isReopenedWindow ? undefined : dto.zeroCommitmentReason,
        resolvedCommitments,
        {
          isReopenedWindow,
          zeroCommitmentReviewStatus: nextZeroReviewStatus,
        },
      );
    } else {
      // 2. Jika record belum ada: jalankan transaksi pembuatan baru dengan proteksi P2002 bersih di luar tx
      try {
        savedRecord = await this.prisma.$transaction(async (tx) => {
          const created = await tx.dailyAccountabilityRecord.create({
            data: {
              userId,
              workDate,
              orgContextSnapshot,
              policySnapshot: morningPolicySnapshot,
              morningSubmittedAt: this.clockService.now(),
              morningTiming,
              initialDailyStatus,
              zeroCommitmentReason: dto.zeroCommitmentReason ? dto.zeroCommitmentReason.trim() : null,
              zeroCommitmentReviewStatus: nextZeroReviewStatus,
            },
          });

          for (const c of resolvedCommitments) {
            const createdCommitment = await tx.commitment.create({
              data: {
                dailyRecordId: created.id,
                sequenceNo: c.sequenceNo,
                taskText: c.taskText,
                referenceLink: c.referenceLink,
                noBeforeEvidenceDeclared: Boolean(c.noBeforeEvidenceDeclared),
                initialRisk: c.initialRisk,
                knownBlockerNote: c.knownBlockerNote,
                supportNeeded: c.supportNeeded,
                isCarryOver: c.isCarryOver,
                carryOverDaysCount: c.carryOverDaysCount,
                originCommitmentId: c.originCommitmentId,
                originAdditionalWorkId: c.originAdditionalWorkId || null,
                originOvertimeReportId: c.originOvertimeReportId || null,
                chainRootId: c.chainRootId || null,
                weight: c.weight || WorkWeight.MEDIUM,
                priorityLevel: c.priorityLevel || TaskPriorityLevel.NORMAL,
              },
            });

            if (createdCommitment?.id && !c.chainRootId && (tx as any).commitment?.update) {
              await (tx as any).commitment.update({
                where: { id: createdCommitment.id },
                data: { chainRootId: createdCommitment.id },
              });
            }

            if (createdCommitment?.id && this.workEvidenceService) {
              await this.workEvidenceService.attachEvidencesInTx(tx, {
                userId,
                stage: EvidenceStage.BEFORE,
                commitmentId: createdCommitment.id,
                evidenceIds: c.beforeEvidenceIds,
                evidenceLinks: c.beforeEvidenceLinks,
              });
            }
          }

          return tx.dailyAccountabilityRecord.findUniqueOrThrow({
            where: { id: created.id },
            include: {
              commitments: {
                orderBy: { sequenceNo: 'asc' },
                include: {
                  evidences: {
                    select: WORK_EVIDENCE_METADATA_SELECT,
                    orderBy: { createdAt: 'asc' },
                  },
                },
              },
              additionalWorks: true,
            },
          });
        });
      } catch (err: any) {
        if (err.code === 'P2002') {
          // Transaksi gagal telah di-rollback penuh oleh Prisma.
          // Query di bawah dijalankan di luar transaksi pada koneksi bersih:
          const conflicting = await this.prisma.dailyAccountabilityRecord.findUnique({
            where: {
              userId_workDate: {
                userId,
                workDate,
              },
            },
          });

          if (conflicting && conflicting.morningSubmittedAt != null) {
            throw new AppException({
              code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
              message: 'Morning Commitment hari ini telah diserahkan dan terkunci. Perubahan data wajib melalui alur permohonan koreksi resmi.',
              statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            });
          }

          if (conflicting && conflicting.morningSubmittedAt == null) {
            savedRecord = await this.executeMorningUpdate(
              conflicting.id,
              userId,
              morningPolicySnapshot,
              orgContextSnapshot,
              morningTiming,
              initialDailyStatus,
              dto.zeroCommitmentReason,
              resolvedCommitments,
              {
                isReopenedWindow: false,
                zeroCommitmentReviewStatus: nextZeroReviewStatus,
              },
            );
          } else {
            throw new AppException({
              code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
              message: 'Morning Commitment hari ini telah diserahkan dan terkunci. Perubahan data wajib melalui alur permohonan koreksi resmi.',
              statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            });
          }
        } else {
          throw err;
        }
      }
    }

    if (resolvedCommitments.length === 0 && dto.zeroCommitmentReason?.trim()) {
      await this.notifyZeroCommitmentToManager({
        actorUserId: userId,
        directManagerId: orgContextSnapshot.directManagerId,
        functionName: orgContextSnapshot.function,
        jobTitle: orgContextSnapshot.jobTitle,
        workDate,
        workDateStr: inputWorkDate,
        reason: dto.zeroCommitmentReason.trim(),
        recordId: savedRecord.id,
      });
    } else if (isReopenedWindow && existing?.zeroCommitmentReviewedById) {
      await this.notifyReopenedMorningResubmitted({
        actorUserId: userId,
        reviewerUserId: existing.zeroCommitmentReviewedById,
        workDateStr: inputWorkDate,
        commitmentCount: resolvedCommitments.length,
        recordId: savedRecord.id,
      });
    }

    if (savedRecord?.commitments) {
      return {
        ...savedRecord,
        commitments: savedRecord.commitments.map((c: any) =>
          enrichWorkItemWithEvidences(c, c.referenceLink),
        ),
      };
    }

    return savedRecord;
  }

  /**
   * Helper internal: Memperbarui record harian yang telah ada dengan atomic guard
   */
  private async executeMorningUpdate(
    recordId: string,
    userId: string,
    timingConfig: any,
    orgContextSnapshot: any,
    morningTiming: TimingStatus,
    initialDailyStatus: DailyRiskStatus,
    zeroCommitmentReason: string | undefined,
    resolvedCommitments: Array<{
      sequenceNo: number;
      taskText: string;
      referenceLink: string | null;
      noBeforeEvidenceDeclared?: boolean;
      beforeEvidenceIds?: string[];
      beforeEvidenceLinks?: string[];
      initialRisk: CommitmentRisk;
      knownBlockerNote: string | null;
      supportNeeded: string | null;
      isCarryOver: boolean;
      carryOverDaysCount: number;
      originCommitmentId?: string;
      originAdditionalWorkId?: string | null;
      chainRootId?: string | null;
      weight?: WorkWeight;
      priorityLevel?: TaskPriorityLevel;
    }>,
    reopenOptions?: {
      isReopenedWindow?: boolean;
      zeroCommitmentReviewStatus?: ZeroCommitmentReviewStatus | null;
    },
  ) {
    const now = this.clockService.now();
    const isReopened = Boolean(reopenOptions?.isReopenedWindow);
    return this.prisma.$transaction(async (tx) => {
      const updateWhere = isReopened
        ? {
            id: recordId,
            zeroCommitmentReviewStatus: ZeroCommitmentReviewStatus.REJECTED_REOPENED,
            morningReopenedUntil: { gt: now },
          }
        : {
            id: recordId,
            morningSubmittedAt: null, // ATOMIC GUARD: Hanya update jika belum pernah disubmit
          };

      const updateResult = await tx.dailyAccountabilityRecord.updateMany({
        where: updateWhere,
        data: {
          morningSubmittedAt: now,
          morningTiming,
          initialDailyStatus,
          zeroCommitmentReason: zeroCommitmentReason ? zeroCommitmentReason.trim() : null,
          ...(reopenOptions?.zeroCommitmentReviewStatus !== undefined
            ? { zeroCommitmentReviewStatus: reopenOptions.zeroCommitmentReviewStatus }
            : {}),
          morningReopenedUntil: null,
          policySnapshot: timingConfig,
          orgContextSnapshot,
        },
      });

      if (updateResult.count === 0) {
        throw new AppException({
          code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
          message: 'Morning Commitment hari ini telah diserahkan dan terkunci. Perubahan data wajib melalui alur permohonan koreksi resmi.',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }

      for (const c of resolvedCommitments) {
        const createdCommitment = await tx.commitment.create({
          data: {
            dailyRecordId: recordId,
            sequenceNo: c.sequenceNo,
            taskText: c.taskText,
            referenceLink: c.referenceLink,
            noBeforeEvidenceDeclared: Boolean(c.noBeforeEvidenceDeclared),
            initialRisk: c.initialRisk,
            knownBlockerNote: c.knownBlockerNote,
            supportNeeded: c.supportNeeded,
            isCarryOver: c.isCarryOver,
            carryOverDaysCount: c.carryOverDaysCount,
            originCommitmentId: c.originCommitmentId,
            originAdditionalWorkId: c.originAdditionalWorkId || null,
            chainRootId: c.chainRootId || null,
            weight: c.weight || WorkWeight.MEDIUM,
            priorityLevel: c.priorityLevel || TaskPriorityLevel.NORMAL,
          },
        });

        if (createdCommitment?.id && !c.chainRootId && (tx as any).commitment?.update) {
          await (tx as any).commitment.update({
            where: { id: createdCommitment.id },
            data: { chainRootId: createdCommitment.id },
          });
        }

        if (createdCommitment?.id && this.workEvidenceService) {
          await this.workEvidenceService.attachEvidencesInTx(tx, {
            userId,
            stage: EvidenceStage.BEFORE,
            commitmentId: createdCommitment.id,
            evidenceIds: c.beforeEvidenceIds,
            evidenceLinks: c.beforeEvidenceLinks,
          });
        }
      }

      return tx.dailyAccountabilityRecord.findUniqueOrThrow({
        where: { id: recordId },
        include: {
          commitments: {
            orderBy: { sequenceNo: 'asc' },
            include: {
              evidences: {
                select: WORK_EVIDENCE_METADATA_SELECT,
                orderBy: { createdAt: 'asc' },
              },
            },
          },
          additionalWorks: true,
        },
      });
    });
  }

  private formatWibTime(timingPolicyConfig?: any): {
    currentTimeStr: string;
    morningLockCutoff: string;
    eodLockCutoff: string;
  } {
    const config = timingPolicyConfig || {};
    const currentTimeStr = this.clockService.now().toLocaleTimeString('en-GB', {
      timeZone: config.timezone || 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return {
      currentTimeStr,
      morningLockCutoff: config.morningLockCutoff || '09:30',
      eodLockCutoff: config.eodLockCutoff || '21:00',
    };
  }

  private async getActiveLeaveAndExemption(userId: string, targetDate: Date) {
    let activeLeave: any = null;
    if ((this.prisma as any).leaveRequest?.findFirst) {
      activeLeave = await this.prisma.leaveRequest.findFirst({
        where: {
          userId,
          status: LeaveStatus.APPROVED,
          startDate: { lte: targetDate },
          endDate: { gte: targetDate },
        },
        select: {
          id: true,
          leaveType: true,
          startDate: true,
          endDate: true,
          reason: true,
        },
      });
    }

    let activeExemption: any = null;
    if ((this.prisma as any).boundedExemption?.findFirst) {
      activeExemption = await (this.prisma as any).boundedExemption.findFirst({
        where: {
          userId,
          startDate: { lte: targetDate },
          OR: [{ endDate: null }, { endDate: { gte: targetDate } }],
        },
        select: {
          id: true,
          exemptionCategory: true,
          officialReferenceNumber: true,
          startDate: true,
          endDate: true,
          reason: true,
        },
      });
    }

    return { activeLeave, activeExemption };
  }

  private async assertNotOnLeaveOrExemption(
    userId: string,
    targetDate: Date,
    activityLabel: string,
  ) {
    const { activeLeave, activeExemption } = await this.getActiveLeaveAndExemption(
      userId,
      targetDate,
    );
    if (activeLeave) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: `Anda sedang dalam masa cuti resmi tercatat. Pengisian ${activityLabel} dinonaktifkan otomatis tanpa perlu memilih 0 komitmen.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }
    if (activeExemption) {
      const label = !activeExemption.endDate
        ? `pengecualian permanen (${activeExemption.exemptionCategory})`
        : `masa dispensasi resmi (${activeExemption.exemptionCategory})`;
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: `Anda mendapat ${label}. Pengisian ${activityLabel} dinonaktifkan otomatis tanpa perlu memilih 0 komitmen.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }
  }

  private async buildActiveOrgSnapshot(userId: string, workDate: Date) {
    const activeOrg = this.prisma.organizationalAssignment?.findFirst
      ? await this.prisma.organizationalAssignment.findFirst({
          where: {
            userId,
            effectiveDate: { lte: workDate },
            OR: [{ endDate: null }, { endDate: { gte: workDate } }],
          },
        })
      : null;

    return {
      role: activeOrg?.role || 'EMPLOYEE',
      function: activeOrg?.function || 'ENGINEERING',
      jobTitle: activeOrg?.jobTitle || 'Anggota Tim',
      directManagerId: activeOrg?.directManagerId || null,
    };
  }

  private async ensureTodayRecordPostMorningCutoff(
    userId: string,
    workDate: Date,
    timingConfig: any,
    includeRelations = false,
  ) {
    const orgContextSnapshot = await this.buildActiveOrgSnapshot(userId, workDate);
    const includeObj = includeRelations
      ? { commitments: true, additionalWorks: true }
      : undefined;

    try {
      return await this.prisma.dailyAccountabilityRecord.create({
        data: {
          userId,
          workDate,
          orgContextSnapshot,
          policySnapshot: timingConfig,
          morningSubmittedAt: null,
          morningTiming: TimingStatus.NO_SUBMISSION,
          initialDailyStatus: DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT,
          zeroCommitmentReason:
            'Komitmen Pagi tidak diisi hingga melewati batas waktu cut-off (dicatat melalui Pekerjaan Tambahan / Evaluasi Sore).',
          morningCutoffLockedAt: this.clockService.now(),
        },
        ...(includeObj ? { include: includeObj } : {}),
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        const existing = await this.prisma.dailyAccountabilityRecord.findUnique({
          where: { userId_workDate: { userId, workDate } },
          ...(includeObj ? { include: includeObj } : {}),
        });
        if (existing) return existing;
      }
      throw err;
    }
  }

  private async assertAdditionalWorkWindowOpen(record: {
    workDate?: Date | string | null;
    eodSubmittedAt?: Date | null;
    eodCutoffLockedAt?: Date | null;
  }) {
    if (record.eodSubmittedAt) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message:
          'Evaluasi Sore (EOD) hari ini sudah dikirim dan ditutup sehingga pekerjaan tambahan baru tidak dapat ditambahkan. Jika ada pekerjaan lembur mendadak setelah Evaluasi Sore (EOD) ditutup, silakan catat pada hari kerja berikutnya.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    if (record.eodCutoffLockedAt) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
        message:
          'Batas waktu EOD hari ini telah berakhir dan formulir terkunci sehingga pekerjaan tambahan tidak dapat ditambah, diubah, atau dihapus.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const recordDateStr = record.workDate
      ? new Date(record.workDate).toISOString().split('T')[0]
      : todayStr;
    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      new Date(recordDateStr),
    );
    const timingConfig = timingPolicy.configurationValues;
    const { currentTimeStr, eodLockCutoff } = this.formatWibTime(timingConfig);

    if (recordDateStr < todayStr || (recordDateStr === todayStr && currentTimeStr > eodLockCutoff)) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
        message: `Batas waktu EOD hari ini telah berakhir (${eodLockCutoff} WIB) dan formulir terkunci sehingga pekerjaan tambahan tidak dapat ditambah, diubah, atau dihapus.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }
  }

  private async writeAdditionalWorkAuditLog(
    actorUserId: string,
    actionCode: string,
    workId: string,
    valueBefore: any,
    valueAfter: any,
  ) {
    if (!(this.prisma as any).auditLog?.create) return;
    try {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId,
          actionCode,
          relatedEntityType: 'additional_works',
          relatedEntityId: workId,
          valueBefore: valueBefore ?? undefined,
          valueAfter: valueAfter ?? undefined,
        },
      });
    } catch {
      // Abaikan jika tabel audit sedang tidak tersedia pada mock uji
    }
  }

  private async notifyAssigningManager(params: {
    recipientUserId?: string | null;
    actorUserId: string;
    triggerType: 'ADDITIONAL_WORK_UPDATED' | 'ADDITIONAL_WORK_DELETED';
    title: string;
    message: string;
    workId: string;
  }) {
    if (!params.recipientUserId || params.recipientUserId === params.actorUserId) return;
    if (!(this.prisma as any).notification?.create) return;
    const safeTitle =
      params.title.length <= 200 ? params.title : `${params.title.slice(0, 197)}...`;
    try {
      await (this.prisma as any).notification.create({
        data: {
          recipientUserId: params.recipientUserId,
          triggerType: params.triggerType,
          channel: NotificationChannel.IN_APP_CENTER,
          title: safeTitle,
          message: params.message,
          actionUrl: '/dashboard',
          relatedEntityType: 'additional_works',
          relatedEntityId: params.workId,
          status: NotificationStatus.SENT,
        },
      });
    } catch {
      // Abaikan jika pembuatan notifikasi gagal agar operasi utama tetap aman
    }
  }

  private async isUserOnApprovedLeave(userId: string, workDate: Date): Promise<boolean> {
    if (!(this.prisma as any).leaveRequest?.findFirst) return false;
    try {
      const leave = await (this.prisma as any).leaveRequest.findFirst({
        where: {
          userId,
          status: LeaveStatus.APPROVED,
          startDate: { lte: workDate },
          endDate: { gte: workDate },
        },
        select: { id: true },
      });
      return Boolean(leave);
    } catch {
      return false;
    }
  }

  private async resolveZeroCommitmentReviewRecipients(params: {
    actorUserId: string;
    directManagerId?: string | null;
    functionName?: string | null;
    workDate: Date;
  }): Promise<string[]> {
    const recipientIds = new Set<string>();

    // 1. Cari Reviewer Sementara aktif untuk divisi karyawan (DEC-014 / K-06)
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
        for (const del of delegations || []) {
          if (del?.delegateUserId && del.delegateUserId !== params.actorUserId) {
            const delegateOnLeave = await this.isUserOnApprovedLeave(
              del.delegateUserId,
              params.workDate,
            );
            if (!delegateOnLeave) {
              recipientIds.add(del.delegateUserId);
            }
          }
        }
      } catch {
        // Abaikan jika lookup delegasi gagal
      }
    }

    // 2. Cek atasan langsung; bila sedang cuti resmi, naik vertikal N+1 -> Head -> CEO (DEC-014)
    let cursorManagerId = params.directManagerId || null;
    const visited = new Set<string>([params.actorUserId]);
    let depth = 0;

    while (cursorManagerId && !visited.has(cursorManagerId) && depth < 5) {
      visited.add(cursorManagerId);
      depth += 1;
      const managerOnLeave = await this.isUserOnApprovedLeave(cursorManagerId, params.workDate);
      if (!managerOnLeave) {
        recipientIds.add(cursorManagerId);
        break;
      }

      // Atasan sedang cuti -> cari atasan tingkat di atasnya
      if ((this.prisma as any).organizationalAssignment?.findFirst) {
        try {
          const upperOrg = await (this.prisma as any).organizationalAssignment.findFirst({
            where: {
              userId: cursorManagerId,
              effectiveDate: { lte: params.workDate },
              OR: [{ endDate: null }, { endDate: { gte: params.workDate } }],
            },
            orderBy: { effectiveDate: 'desc' },
            select: { directManagerId: true },
          });
          cursorManagerId = upperOrg?.directManagerId || null;
        } catch {
          cursorManagerId = null;
        }
      } else {
        cursorManagerId = null;
      }
    }

    // 3. Fallback terakhir ke Direktur (CEO_MANAGEMENT) bila belum ada penerima aktif
    if (recipientIds.size === 0 && (this.prisma as any).organizationalAssignment?.findMany) {
      try {
        const ceoAssignments = await (this.prisma as any).organizationalAssignment.findMany({
          where: {
            role: CanonicalRole.CEO_MANAGEMENT,
            effectiveDate: { lte: params.workDate },
            OR: [{ endDate: null }, { endDate: { gte: params.workDate } }],
            user: { status: UserStatus.ACTIVE },
          },
          select: { userId: true },
        });
        for (const c of ceoAssignments || []) {
          if (c?.userId && c.userId !== params.actorUserId) {
            recipientIds.add(c.userId);
          }
        }
      } catch {
        // Abaikan jika lookup CEO gagal
      }
    }

    return Array.from(recipientIds);
  }

  private async notifyZeroCommitmentToManager(params: {
    actorUserId: string;
    directManagerId?: string | null;
    functionName?: string | null;
    jobTitle: string;
    workDate: Date;
    workDateStr: string;
    reason: string;
    recordId: string;
  }) {
    if (!(this.prisma as any).notification?.create) return;

    let actorName = 'Anggota Tim';
    if ((this.prisma as any).user?.findUnique) {
      try {
        const actor = await (this.prisma as any).user.findUnique({
          where: { id: params.actorUserId },
          select: { fullName: true },
        });
        if (actor?.fullName) {
          actorName = actor.fullName;
        }
      } catch {
        // Gunakan nama bawaan jika lookup gagal
      }
    }

    const recipientIds = await this.resolveZeroCommitmentReviewRecipients({
      actorUserId: params.actorUserId,
      directManagerId: params.directManagerId,
      functionName: params.functionName,
      workDate: params.workDate,
    });

    if (recipientIds.length === 0) return;

    const rawTitle = `Perlu Pemeriksaan 0 Komitmen: ${actorName}`;
    const safeTitle = rawTitle.length <= 200 ? rawTitle : `${rawTitle.slice(0, 197)}...`;
    const message = `${actorName} (${params.jobTitle}) mengajukan 0 Komitmen untuk tanggal ${params.workDateStr} dengan alasan: "${params.reason}". Silakan periksa di Pulse Dashboard untuk menyetujui, membuka ulang pengisian komitmen (60 menit), atau mencatat sebagai pelanggaran.`;

    for (const recipientUserId of recipientIds) {
      try {
        await (this.prisma as any).notification.create({
          data: {
            recipientUserId,
            triggerType: 'ZERO_COMMITMENT_SUBMITTED',
            channel: NotificationChannel.IN_APP_CENTER,
            title: safeTitle,
            message,
            actionUrl: '/dashboard',
            relatedEntityType: 'daily_accountability_records',
            relatedEntityId: params.recordId,
            status: NotificationStatus.SENT,
            sentAt: this.clockService.now(),
          },
        });
      } catch {
        // Abaikan jika pembuatan notifikasi gagal agar operasi utama tetap aman
      }
    }

    this.outboundNotificationService?.dispatchOperationalEventAsync({
      triggerType: 'ZERO_COMMITMENT_SUBMITTED',
      recipientUserIds: recipientIds,
      title: safeTitle,
      message,
      actionUrl: '/dashboard',
      actionLabel: 'Periksa di Pulse Dashboard',
      relatedEntityType: 'daily_accountability_records',
      relatedEntityId: params.recordId,
    });
  }

  private async notifyReopenedMorningResubmitted(params: {
    actorUserId: string;
    reviewerUserId: string;
    workDateStr: string;
    commitmentCount: number;
    recordId: string;
  }) {
    if (!(this.prisma as any).notification?.create) return;
    if (!params.reviewerUserId || params.reviewerUserId === params.actorUserId) return;

    let actorName = 'Anggota Tim';
    if ((this.prisma as any).user?.findUnique) {
      try {
        const actor = await (this.prisma as any).user.findUnique({
          where: { id: params.actorUserId },
          select: { fullName: true },
        });
        if (actor?.fullName) actorName = actor.fullName;
      } catch {
        // Gunakan nama bawaan
      }
    }

    try {
      await (this.prisma as any).notification.create({
        data: {
          recipientUserId: params.reviewerUserId,
          triggerType: 'ZERO_COMMITMENT_REOPENED_SUBMITTED',
          channel: NotificationChannel.IN_APP_CENTER,
          title: `Komitmen Ulang Terkirim: ${actorName}`,
          message: `${actorName} telah mengisi ${params.commitmentCount} Komitmen Pagi pada tanggal ${params.workDateStr} setelah pembukaan ulang pengisian (tercatat status Terlambat).`,
          actionUrl: '/dashboard',
          relatedEntityType: 'daily_accountability_records',
          relatedEntityId: params.recordId,
          status: NotificationStatus.SENT,
          sentAt: this.clockService.now(),
        },
      });
    } catch {
      // Abaikan jika notifikasi gagal
    }
  }

  /**
   * Pemeriksaan & keputusan atasan atas pengajuan 0 Komitmen (Fase 1.4 / R-01, K-04, K-06):
   * 1. APPROVE: disetujui, bebas kewajiban EOD kosong kecuali ada Pekerjaan Tambahan.
   * 2. REJECT_AND_REOPEN: membuka ulang formulir Komitmen Pagi selama 60 menit di hari yang sama.
   * 3. REJECT_AS_VIOLATION: mencatat pelanggaran NO_SUBMISSION ke ComplianceEvent & notifikasi HRGA.
   */
  async reviewZeroCommitment(
    reviewerUserId: string,
    recordId: string,
    dto: ReviewZeroCommitmentDto,
  ) {
    const record = await this.prisma.dailyAccountabilityRecord.findUnique({
      where: { id: recordId },
      include: {
        user: { select: { id: true, fullName: true } },
        commitments: { select: { id: true } },
        additionalWorks: { select: { id: true } },
      },
    });

    if (!record) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Catatan harian tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (record.userId === reviewerUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_ROLE,
        message: 'Anda tidak dapat memeriksa atau menyetujui pengajuan 0 Komitmen milik Anda sendiri.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (this.scopeResolver) {
      await this.scopeResolver.enforceReviewerScope(
        reviewerUserId,
        record.userId,
        new Date(record.workDate),
      );
    }

    if (
      record.morningSubmittedAt == null ||
      record.initialDailyStatus !== DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT ||
      (record.commitments && record.commitments.length > 0)
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Catatan harian ini bukan merupakan pengajuan 0 Komitmen yang dapat diperiksa.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const now = this.clockService.now();
    const currentStatus = record.zeroCommitmentReviewStatus;
    const isReopenExpired =
      currentStatus === ZeroCommitmentReviewStatus.REJECTED_REOPENED &&
      record.morningReopenedUntil != null &&
      new Date(record.morningReopenedUntil) <= now;

    const canDecide =
      currentStatus === null ||
      currentStatus === ZeroCommitmentReviewStatus.PENDING ||
      (isReopenExpired && dto.decision === 'REJECT_AS_VIOLATION');

    if (!canDecide) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: 'Pengajuan 0 Komitmen ini sudah diputuskan sebelumnya.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const trimmedNote = dto.note?.trim() || '';
    if (
      (dto.decision === 'REJECT_AND_REOPEN' || dto.decision === 'REJECT_AS_VIOLATION') &&
      trimmedNote.length < 5
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Alasan atau catatan penolakan wajib diisi minimal 5 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const recordDateStr = new Date(record.workDate).toISOString().split('T')[0];

    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      new Date(recordDateStr),
    );
    const timingConfig = timingPolicy.configurationValues;
    const { currentTimeStr, eodLockCutoff } = this.formatWibTime(timingConfig);

    let reviewerName = 'Atasan';
    if ((this.prisma as any).user?.findUnique) {
      try {
        const rev = await (this.prisma as any).user.findUnique({
          where: { id: reviewerUserId },
          select: { fullName: true },
        });
        if (rev?.fullName) reviewerName = rev.fullName;
      } catch {
        // Gunakan label bawaan
      }
    }

    const employeeName = (record as any).user?.fullName || 'Karyawan';

    if (dto.decision === 'APPROVE') {
      const updated = await this.prisma.$transaction(async (tx: any) => {
        const saved = await tx.dailyAccountabilityRecord.update({
          where: { id: record.id },
          data: {
            zeroCommitmentReviewStatus: ZeroCommitmentReviewStatus.APPROVED,
            zeroCommitmentReviewedById: reviewerUserId,
            zeroCommitmentReviewedAt: now,
            zeroCommitmentReviewNote: trimmedNote || null,
            morningReopenedUntil: null,
          },
        });

        if (tx.auditLog?.create) {
          await tx.auditLog.create({
            data: {
              actorUserId: reviewerUserId,
              actionCode: 'ZERO_COMMITMENT_APPROVED',
              relatedEntityType: 'daily_accountability_records',
              relatedEntityId: record.id,
              valueAfter: {
                targetUserId: record.userId,
                workDate: recordDateStr,
                decision: dto.decision,
                note: trimmedNote || null,
              },
            },
          });
        }
        return saved;
      });

      if ((this.prisma as any).notification?.create) {
        try {
          await (this.prisma as any).notification.create({
            data: {
              recipientUserId: record.userId,
              triggerType: 'ZERO_COMMITMENT_APPROVED',
              channel: NotificationChannel.IN_APP_CENTER,
              title: 'Pengajuan 0 Komitmen Disetujui',
              message: `Pengajuan 0 Komitmen Anda pada ${recordDateStr} telah disetujui oleh ${reviewerName}.${trimmedNote ? ` Catatan: "${trimmedNote}"` : ''} Anda tidak wajib mengirim Evaluasi Sore kosong hari ini kecuali ada Pekerjaan Tambahan.`,
              actionUrl: '/daily/morning',
              relatedEntityType: 'daily_accountability_records',
              relatedEntityId: record.id,
              status: NotificationStatus.SENT,
              sentAt: now,
            },
          });
        } catch {
          // Abaikan error notifikasi
        }
      }

      return {
        recordId: updated.id,
        reviewStatus: ZeroCommitmentReviewStatus.APPROVED,
        reviewedAt: now.toISOString(),
        reviewNote: trimmedNote || null,
        morningReopenedUntil: null,
        message: `Pengajuan 0 Komitmen milik ${employeeName} telah disetujui.`,
      };
    }

    if (dto.decision === 'REJECT_AND_REOPEN') {
      if (recordDateStr !== todayStr || record.eodSubmittedAt != null || currentTimeStr > eodLockCutoff) {
        throw new AppException({
          code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
          message:
            'Pembukaan ulang pengisian Komitmen Pagi hanya berlaku di hari yang sama sebelum batas kunci Evaluasi Sore. Gunakan pilihan "Tolak sebagai Pelanggaran" jika hari kerja sudah berakhir.',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }

      const [eodHour, eodMin] = eodLockCutoff.split(':').map((v) => Number(v) || 0);
      const eodCutoffDate = new Date(
        `${recordDateStr}T${String(eodHour).padStart(2, '0')}:${String(eodMin).padStart(2, '0')}:00+07:00`,
      );
      const plus60Min = new Date(now.getTime() + 60 * 60 * 1000);
      const reopenedUntil = plus60Min < eodCutoffDate ? plus60Min : eodCutoffDate;

      const reopenDeadlineWib = reopenedUntil.toLocaleTimeString('en-GB', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

      const updated = await this.prisma.$transaction(async (tx: any) => {
        const saved = await tx.dailyAccountabilityRecord.update({
          where: { id: record.id },
          data: {
            zeroCommitmentReviewStatus: ZeroCommitmentReviewStatus.REJECTED_REOPENED,
            zeroCommitmentReviewedById: reviewerUserId,
            zeroCommitmentReviewedAt: now,
            zeroCommitmentReviewNote: trimmedNote,
            morningReopenedUntil: reopenedUntil,
          },
        });

        if (tx.auditLog?.create) {
          await tx.auditLog.create({
            data: {
              actorUserId: reviewerUserId,
              actionCode: 'ZERO_COMMITMENT_REJECTED_REOPENED',
              relatedEntityType: 'daily_accountability_records',
              relatedEntityId: record.id,
              valueAfter: {
                targetUserId: record.userId,
                workDate: recordDateStr,
                decision: dto.decision,
                note: trimmedNote,
                morningReopenedUntil: reopenedUntil.toISOString(),
              },
            },
          });
        }
        return saved;
      });

      if ((this.prisma as any).notification?.create) {
        try {
          await (this.prisma as any).notification.create({
            data: {
              recipientUserId: record.userId,
              triggerType: 'ZERO_COMMITMENT_REJECTED_REOPENED',
              channel: NotificationChannel.IN_APP_CENTER,
              title: '0 Komitmen Ditolak — Segera Isi Komitmen Pagi',
              message: `${reviewerName} menolak pengajuan 0 Komitmen Anda (${recordDateStr}) dan membuka kembali formulir Komitmen Pagi selama 60 menit hingga pukul ${reopenDeadlineWib} WIB. Catatan atasan: "${trimmedNote}". Pengiriman akan tercatat dengan status Terlambat.`,
              actionUrl: '/daily/morning',
              relatedEntityType: 'daily_accountability_records',
              relatedEntityId: record.id,
              status: NotificationStatus.SENT,
              sentAt: now,
            },
          });
        } catch {
          // Abaikan error notifikasi
        }
      }

      return {
        recordId: updated.id,
        reviewStatus: ZeroCommitmentReviewStatus.REJECTED_REOPENED,
        reviewedAt: now.toISOString(),
        reviewNote: trimmedNote,
        morningReopenedUntil: reopenedUntil.toISOString(),
        message: `Formulir Komitmen Pagi milik ${employeeName} dibuka kembali hingga pukul ${reopenDeadlineWib} WIB.`,
      };
    }

    // Branch 3: REJECT_AS_VIOLATION
    const updated = await this.prisma.$transaction(async (tx: any) => {
      const saved = await tx.dailyAccountabilityRecord.update({
        where: { id: record.id },
        data: {
          zeroCommitmentReviewStatus: ZeroCommitmentReviewStatus.REJECTED_VIOLATION,
          zeroCommitmentReviewedById: reviewerUserId,
          zeroCommitmentReviewedAt: now,
          zeroCommitmentReviewNote: trimmedNote,
          morningReopenedUntil: null,
        },
      });

      // Catat peristiwa pelanggaran NO_SUBMISSION ke ComplianceEvent (idempoten per dailyRecord)
      if (tx.complianceEvent?.create) {
        const existingEvent = tx.complianceEvent.findFirst
          ? await tx.complianceEvent.findFirst({
              where: {
                relatedDailyRecordId: record.id,
                stage: ComplianceEventStage.NO_SUBMISSION,
              },
              select: { id: true },
            })
          : null;

        if (!existingEvent) {
          await tx.complianceEvent.create({
            data: {
              userId: record.userId,
              eventDate: new Date(recordDateStr),
              stage: ComplianceEventStage.NO_SUBMISSION,
              relatedDailyRecordId: record.id,
              policySnapshot: {
                source: 'ZERO_COMMITMENT_REJECTED_VIOLATION',
                reviewedByUserId: reviewerUserId,
                reviewerName,
                reviewNote: trimmedNote,
                pointDeductionEligible: true,
              },
              followUpStatus: 'OPEN',
            },
          });
        }
      }

      if (tx.auditLog?.create) {
        await tx.auditLog.create({
          data: {
            actorUserId: reviewerUserId,
            actionCode: 'ZERO_COMMITMENT_REJECTED_VIOLATION',
            relatedEntityType: 'daily_accountability_records',
            relatedEntityId: record.id,
            valueAfter: {
              targetUserId: record.userId,
              workDate: recordDateStr,
              decision: dto.decision,
              note: trimmedNote,
              complianceStage: ComplianceEventStage.NO_SUBMISSION,
            },
          },
        });
      }

      return saved;
    });

    // Pengurangan #1 (0 Komitmen ditolak sebagai pelanggaran -> langsung -5 poin 1 sesi)
    if (this.pointLedgerEngine) {
      try {
        await this.pointLedgerEngine.recordNoSubmissionPenalty({
          userId: record.userId,
          workDateStr: recordDateStr,
          dailyRecordId: record.id,
          scope: 'ONE_SESSION',
          isZeroCommitmentViolation: true,
          actorUserId: reviewerUserId,
          note: `Pengajuan 0 Komitmen (${recordDateStr}) ditolak sebagai pelanggaran oleh ${reviewerName}: "${trimmedNote}".`,
        });
      } catch {
        // Jangan gagalkan pencatatan pelanggaran bila pencatatan poin bermasalah
      }
    }

    // Notifikasi ke karyawan dan seluruh tim HRGA aktif
    if ((this.prisma as any).notification?.create) {
      try {
        await (this.prisma as any).notification.create({
          data: {
            recipientUserId: record.userId,
            triggerType: 'ZERO_COMMITMENT_VIOLATION',
            channel: NotificationChannel.IN_APP_CENTER,
            title: '0 Komitmen Ditolak sebagai Pelanggaran',
            message: `${reviewerName} menolak pengajuan 0 Komitmen Anda (${recordDateStr}) dan mencatatnya sebagai pelanggaran kepatuhan (Tidak Lapor). Catatan atasan: "${trimmedNote}".`,
            actionUrl: '/daily/morning',
            relatedEntityType: 'daily_accountability_records',
            relatedEntityId: record.id,
            status: NotificationStatus.SENT,
            sentAt: now,
          },
        });
      } catch {
        // Abaikan error notifikasi
      }

      if ((this.prisma as any).organizationalAssignment?.findMany) {
        try {
          const hrgaRows = await (this.prisma as any).organizationalAssignment.findMany({
            where: {
              role: CanonicalRole.HRGA,
              effectiveDate: { lte: new Date(todayStr) },
              OR: [{ endDate: null }, { endDate: { gte: new Date(todayStr) } }],
              user: { status: UserStatus.ACTIVE },
            },
            select: { userId: true },
          });
          const hrgaIds = new Set<string>(
            (hrgaRows || [])
              .map((h: any) => h?.userId)
              .filter((id: any) => Boolean(id) && id !== record.userId && id !== reviewerUserId),
          );
          for (const hrgaUserId of hrgaIds) {
            await (this.prisma as any).notification.create({
              data: {
                recipientUserId: hrgaUserId,
                triggerType: 'ZERO_COMMITMENT_VIOLATION',
                channel: NotificationChannel.IN_APP_CENTER,
                title: `Pelanggaran 0 Komitmen: ${employeeName}`,
                message: `${reviewerName} menolak pengajuan 0 Komitmen milik ${employeeName} (${recordDateStr}) sebagai pelanggaran (Tidak Lapor). Catatan: "${trimmedNote}". Peristiwa telah masuk ke Antrean Kepatuhan HRGA.`,
                actionUrl: '/compliance',
                relatedEntityType: 'daily_accountability_records',
                relatedEntityId: record.id,
                status: NotificationStatus.SENT,
                sentAt: now,
              },
            });
          }
        } catch {
          // Abaikan error notifikasi HRGA
        }
      }
    }

    return {
      recordId: updated.id,
      reviewStatus: ZeroCommitmentReviewStatus.REJECTED_VIOLATION,
      reviewedAt: now.toISOString(),
      reviewNote: trimmedNote,
      morningReopenedUntil: null,
      message: `Pengajuan 0 Komitmen milik ${employeeName} ditolak dan dicatat ke Antrean Kepatuhan HRGA.`,
    };
  }

  async submitTodayAdditionalWork(userId: string, dto: SubmitAdditionalWorkDto) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const workDate = new Date(todayStr);

    await this.assertNotOnLeaveOrExemption(userId, workDate, 'pekerjaan tambahan');

    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      workDate,
    );
    const timingConfig = timingPolicy.configurationValues;
    const { currentTimeStr, morningLockCutoff, eodLockCutoff } = this.formatWibTime(timingConfig);

    let record = await this.prisma.dailyAccountabilityRecord.findUnique({
      where: {
        userId_workDate: { userId, workDate },
      },
    });

    if (!record) {
      if (currentTimeStr <= morningLockCutoff) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Silakan kirimkan Morning Commitment terlebih dahulu sebelum menambahkan pekerjaan tambahan.',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }

      if (currentTimeStr > eodLockCutoff) {
        throw new AppException({
          code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
          message: `Batas waktu EOD hari ini telah berakhir (${eodLockCutoff} WIB) dan formulir terkunci sehingga pekerjaan tambahan tidak dapat ditambahkan.`,
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }

      record = await this.ensureTodayRecordPostMorningCutoff(userId, workDate, timingConfig);
    }

    return this.submitAdditionalWork(userId, record.id, dto);
  }

  async submitAdditionalWork(userId: string, recordId: string, dto: SubmitAdditionalWorkDto) {
    const record = await this.prisma.dailyAccountabilityRecord.findUnique({
      where: { id: recordId },
    });

    if (!record || record.userId !== userId) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Catatan akuntabilitas harian tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (record.workDate) {
      await this.assertNotOnLeaveOrExemption(
        userId,
        new Date(record.workDate),
        'pekerjaan tambahan',
      );
    }

    await this.assertAdditionalWorkWindowOpen(record);

    const recordDateStr = record.workDate
      ? new Date(record.workDate).toISOString().split('T')[0]
      : this.clockService.todayString('Asia/Jakarta');

    if (
      dto.reason === AdditionalWorkReason.MORNING_CUTOFF_MISSED &&
      record.morningSubmittedAt != null
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Alasan "Komitmen Pagi Terlewat" hanya dapat dipilih apabila pengisian Komitmen Pagi hari ini memang terlewat batas waktu.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const existingCount = await this.prisma.additionalWork.count({
      where: { dailyRecordId: record.id },
    });

    if (existingCount >= 10) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Batas maksimal total 10 pekerjaan tambahan per hari kerja telah terpenuhi.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    if (SELF_CREATED_ADDITIONAL_REASONS.has(dto.reason)) {
      let selfCreatedCount = existingCount;
      if ((this.prisma.additionalWork as any).findMany) {
        try {
          const rows = await (this.prisma.additionalWork as any).findMany({
            where: { dailyRecordId: record.id },
            select: { reason: true },
          });
          if (Array.isArray(rows) && rows.length > 0) {
            selfCreatedCount = rows.filter((r: any) =>
              SELF_CREATED_ADDITIONAL_REASONS.has(r?.reason),
            ).length;
          }
        } catch {
          selfCreatedCount = existingCount;
        }
      }
      if (selfCreatedCount >= 5) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Maksimum 5 tugas tambahan buatan sendiri per hari kerja telah terpenuhi (Penugasan Baru Atasan & Perbaikan Error / Bug Kritis tetap dapat dicatat hingga total 10 tugas).',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }
    }

    if (dto.reason === AdditionalWorkReason.NEWLY_ASSIGNED && !dto.assignedByUserId) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Pekerjaan dengan alasan Penugasan Baru (NEWLY_ASSIGNED) wajib menyertakan atasan yang menugaskan.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (dto.assignedByUserId) {
      await assertUserIsNotIntern(this.prisma, dto.assignedByUserId, 'atasan penugas');
    }

    if (MISSED_MORNING_REASONS.has(dto.reason) && dto.priorityLevel === TaskPriorityLevel.HIGH) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Tugas dengan alasan terlewat catat pagi tidak berhak memilih Prioritas Tinggi. Gunakan pilihan Normal.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const linkedBlockerId =
      dto.linkedBlockerId && dto.linkedBlockerId.trim() ? dto.linkedBlockerId.trim() : null;
    const linkedBlocker = await this.validateResolvingBlocker({
      userId,
      blockerId: linkedBlockerId,
      itemLabel: 'pekerjaan tambahan',
    });
    await this.assertNoDuplicateResolvingBlockerOnRecord({
      dailyRecordId: record.id,
      orgContextSnapshot: record.orgContextSnapshot,
      blockerId: linkedBlockerId,
    });
    const isCriticalBlocker = linkedBlocker?.severity === BlockerSeverity.CRITICAL;

    const resolvedWeight = dto.weight || WorkWeight.MEDIUM;
    const resolvedPriorityLevel =
      dto.reason === AdditionalWorkReason.OPERATIONAL_INCIDENT
        ? TaskPriorityLevel.HIGH
        : MISSED_MORNING_REASONS.has(dto.reason)
          ? TaskPriorityLevel.NORMAL
          : dto.priorityLevel || TaskPriorityLevel.NORMAL;

    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      new Date(recordDateStr),
    );
    const timingConfig = timingPolicy.configurationValues;
    const activeOrg = (this.prisma as any).organizationalAssignment?.findFirst
      ? await (this.prisma as any).organizationalAssignment.findFirst({
          where: {
            userId,
            effectiveDate: { lte: new Date(recordDateStr) },
            OR: [{ endDate: null }, { endDate: { gte: new Date(recordDateStr) } }],
          },
          orderBy: { effectiveDate: 'desc' },
          select: { role: true, function: true },
        })
      : null;
    const pointCfg = await this.resolveActivePointPolicy(new Date(recordDateStr));

    const isSelfCreatedPriority =
      resolvedPriorityLevel === TaskPriorityLevel.HIGH &&
      dto.reason !== AdditionalWorkReason.NEWLY_ASSIGNED &&
      dto.reason !== AdditionalWorkReason.OPERATIONAL_INCIDENT &&
      !isCriticalBlocker;
    let exceededSelfHighQuota = false;
    let highPriorityReason: string | null = null;
    if (isSelfCreatedPriority) {
      const [cmtHigh, awHigh, otHigh] = await Promise.all([
        this.countSelfHighCommitments(record.id, record.orgContextSnapshot),
        this.countSelfHighAdditionalWorks(record.id),
        this.countSelfHighNewOvertimeTasks(record.id, record.orgContextSnapshot),
      ]);
      const maxSelfHigh = Number(pointCfg.maxSelfHighPriorityPerDay ?? 2);
      if (cmtHigh + awHigh + otHigh + 1 > maxSelfHigh) {
        exceededSelfHighQuota = true;
        const explicitReason = (dto.highPriorityReason || '').trim();
        const otherMatch =
          dto.reason === AdditionalWorkReason.OTHER
            ? dto.taskText.match(/\(Alasan:\s*(.+)\)\s*$/)
            : null;
        highPriorityReason = explicitReason || (otherMatch ? otherMatch[1].trim() : '');
        if (!highPriorityReason || highPriorityReason.length < 5) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Pekerjaan tambahan Prioritas Tinggi yang melebihi kuota ${maxSelfHigh} tugas mandiri per hari wajib menyertakan alasan mendesak minimal 5 karakter.`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }
    }

    const timeClaim = await this.validateAndNormalizeTimeBonusClaim({
      userId,
      recordDateStr,
      timingConfig,
      activeOrg,
      reason: dto.reason,
      isOvertimeClaim: dto.isOvertimeClaim,
      overtimeNote: dto.overtimeNote,
      overtimeWorkDate: dto.overtimeWorkDate,
      isHolidayWorkClaim: dto.isHolidayWorkClaim,
      holidayWorkNote: dto.holidayWorkNote,
      itemLabel: 'Pekerjaan tambahan',
    });

    // Validasi Wajib Cerdas (Smart Mandatory) Bukti Sebelum (Gelombang 2)
    const normalizedBeforeLinks = normalizeEvidenceLinks(dto.beforeEvidenceLinks);
    const beforeEvidenceIds = Array.isArray(dto.beforeEvidenceIds)
      ? dto.beforeEvidenceIds.filter(Boolean)
      : [];
    assertSmartMandatoryBeforeEvidence({
      itemLabel: 'Pekerjaan tambahan',
      beforeEvidenceIds,
      beforeEvidenceLinks: normalizedBeforeLinks,
      referenceLink: dto.referenceLink,
      noBeforeEvidenceDeclared: dto.noBeforeEvidenceDeclared,
    });

    const createdAw = await this.prisma.additionalWork.create({
      data: {
        dailyRecordId: record.id,
        taskText: dto.taskText.trim(),
        reason: dto.reason,
        noBeforeEvidenceDeclared: Boolean(dto.noBeforeEvidenceDeclared),
        assignedByUserId:
          dto.reason === AdditionalWorkReason.NEWLY_ASSIGNED ? dto.assignedByUserId || null : null,
        linkedBlockerId,
        weight: resolvedWeight,
        priorityLevel: resolvedPriorityLevel,
        isOvertimeClaim: timeClaim.isOvertimeClaim,
        overtimeNote: timeClaim.overtimeNote,
        overtimeWorkDate: timeClaim.overtimeWorkDate,
        isHolidayWorkClaim: timeClaim.isHolidayWorkClaim,
        holidayWorkNote: timeClaim.holidayWorkNote,
      },
      include: {
        assignedByUser: { select: { id: true, fullName: true, email: true } },
        evidences: {
          select: WORK_EVIDENCE_METADATA_SELECT,
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (createdAw?.id && (this.prisma.additionalWork as any).update && !(createdAw as any).chainRootId) {
      await (this.prisma.additionalWork as any).update({
        where: { id: createdAw.id },
        data: { chainRootId: createdAw.id },
      });
    }

    if (createdAw?.id && this.workEvidenceService) {
      await this.workEvidenceService.attachEvidencesInTx(this.prisma, {
        userId,
        stage: EvidenceStage.BEFORE,
        additionalWorkId: createdAw.id,
        evidenceIds: beforeEvidenceIds,
        evidenceLinks: normalizedBeforeLinks,
      });
    }

    const refreshedEvidences =
      createdAw?.id && (this.prisma as any).workEvidence?.findMany
        ? await (this.prisma as any).workEvidence.findMany({
            where: { additionalWorkId: createdAw.id },
            select: WORK_EVIDENCE_METADATA_SELECT,
            orderBy: { createdAt: 'asc' },
          })
        : createdAw?.evidences || [];

    const projectCode = dto.projectCode && dto.projectCode.trim() ? dto.projectCode.trim() : null;
    const referenceLink = dto.referenceLink && dto.referenceLink.trim() ? dto.referenceLink.trim() : null;

    if (
      (projectCode || linkedBlockerId || referenceLink || exceededSelfHighQuota) &&
      createdAw?.id &&
      this.prisma.dailyAccountabilityRecord.update
    ) {
      const currentSnap = (record.orgContextSnapshot as any) || {};
      const additionalWorkMeta = {
        ...(currentSnap.additionalWorkMeta || {}),
        [String(createdAw.id)]: {
          projectCode,
          linkedBlockerId,
          referenceLink,
          ...(exceededSelfHighQuota
            ? { exceededSelfHighQuota: true, highPriorityReason }
            : {}),
        },
      };
      await this.prisma.dailyAccountabilityRecord.update({
        where: { id: record.id },
        data: {
          orgContextSnapshot: {
            ...currentSnap,
            additionalWorkMeta,
          },
        },
      });
    }

    if (createdAw?.id) {
      await this.writeAdditionalWorkAuditLog(
        userId,
        'ADDITIONAL_WORK_CREATED',
        createdAw.id,
        null,
        {
          dailyRecordId: record.id,
          taskText: createdAw.taskText,
          reason: createdAw.reason,
          assignedByUserId: createdAw.assignedByUserId || null,
          projectCode,
          linkedBlockerId,
          referenceLink,
          weight: resolvedWeight,
          priorityLevel: resolvedPriorityLevel,
          isOvertimeClaim: timeClaim.isOvertimeClaim,
          isHolidayWorkClaim: timeClaim.isHolidayWorkClaim,
          overtimeWorkDate: timeClaim.overtimeWorkDate
            ? timeClaim.overtimeWorkDate.toISOString().split('T')[0]
            : null,
          noBeforeEvidenceDeclared: Boolean(dto.noBeforeEvidenceDeclared),
        },
      );
    }

    if (!createdAw) return createdAw;
    return enrichWorkItemWithEvidences(
      {
        ...createdAw,
        evidences: refreshedEvidences,
        projectCode,
        linkedBlockerId,
        referenceLink,
      },
      referenceLink,
    );
  }

  async updateAdditionalWork(userId: string, workId: string, dto: SubmitAdditionalWorkDto) {
    const existing = await (this.prisma.additionalWork as any).findUnique({
      where: { id: workId },
      include: {
        dailyRecord: {
          include: {
            user: { select: { id: true, fullName: true } },
          },
        },
        assignedByUser: { select: { id: true, fullName: true, email: true } },
        evidences: {
          select: WORK_EVIDENCE_METADATA_SELECT,
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!existing || existing.dailyRecord?.userId !== userId) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pekerjaan tambahan tidak ditemukan atau bukan milik Anda.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    await this.assertAdditionalWorkWindowOpen(existing.dailyRecord);

    if (
      dto.reason === AdditionalWorkReason.MORNING_CUTOFF_MISSED &&
      existing.dailyRecord.morningSubmittedAt != null
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Alasan "Komitmen Pagi Terlewat" hanya dapat dipilih apabila pengisian Komitmen Pagi hari ini memang terlewat batas waktu.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (dto.reason === AdditionalWorkReason.NEWLY_ASSIGNED && !dto.assignedByUserId) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Pekerjaan dengan alasan Penugasan Baru (NEWLY_ASSIGNED) wajib menyertakan atasan yang menugaskan.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (dto.assignedByUserId) {
      await assertUserIsNotIntern(this.prisma, dto.assignedByUserId, 'atasan penugas');
    }

    if (
      SELF_CREATED_ADDITIONAL_REASONS.has(dto.reason) &&
      !SELF_CREATED_ADDITIONAL_REASONS.has(existing.reason) &&
      (this.prisma.additionalWork as any).findMany
    ) {
      try {
        const rows = await (this.prisma.additionalWork as any).findMany({
          where: { dailyRecordId: existing.dailyRecordId },
          select: { id: true, reason: true },
        });
        const selfCountExcludingCurrent = (rows || []).filter(
          (r: any) => r.id !== workId && SELF_CREATED_ADDITIONAL_REASONS.has(r?.reason),
        ).length;
        if (selfCountExcludingCurrent >= 5) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message:
              'Maksimum 5 tugas tambahan buatan sendiri per hari kerja telah terpenuhi sehingga alasan tugas ini tidak dapat diubah ke kategori buatan sendiri.',
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          });
        }
      } catch (err: any) {
        if (err instanceof AppException) throw err;
      }
    }

    if (MISSED_MORNING_REASONS.has(dto.reason) && dto.priorityLevel === TaskPriorityLevel.HIGH) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Tugas dengan alasan terlewat catat pagi tidak berhak memilih Prioritas Tinggi. Gunakan pilihan Normal.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const recordDateStr = existing.dailyRecord?.workDate
      ? new Date(existing.dailyRecord.workDate).toISOString().split('T')[0]
      : this.clockService.todayString('Asia/Jakarta');
    const linkedBlockerId =
      dto.linkedBlockerId && dto.linkedBlockerId.trim() ? dto.linkedBlockerId.trim() : null;
    const linkedBlocker = await this.validateResolvingBlocker({
      userId,
      blockerId: linkedBlockerId,
      itemLabel: 'pekerjaan tambahan',
    });
    await this.assertNoDuplicateResolvingBlockerOnRecord({
      dailyRecordId: existing.dailyRecordId,
      orgContextSnapshot: existing.dailyRecord?.orgContextSnapshot,
      blockerId: linkedBlockerId,
      excludeAdditionalWorkId: workId,
    });
    const isCriticalBlocker = linkedBlocker?.severity === BlockerSeverity.CRITICAL;

    const resolvedWeight = dto.weight || existing.weight || WorkWeight.MEDIUM;
    const resolvedPriorityLevel =
      dto.reason === AdditionalWorkReason.OPERATIONAL_INCIDENT
        ? TaskPriorityLevel.HIGH
        : MISSED_MORNING_REASONS.has(dto.reason)
          ? TaskPriorityLevel.NORMAL
          : dto.priorityLevel || existing.priorityLevel || TaskPriorityLevel.NORMAL;

    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      new Date(recordDateStr),
    );
    const timingConfig = timingPolicy.configurationValues;
    const activeOrg = (this.prisma as any).organizationalAssignment?.findFirst
      ? await (this.prisma as any).organizationalAssignment.findFirst({
          where: {
            userId,
            effectiveDate: { lte: new Date(recordDateStr) },
            OR: [{ endDate: null }, { endDate: { gte: new Date(recordDateStr) } }],
          },
          orderBy: { effectiveDate: 'desc' },
          select: { role: true, function: true },
        })
      : null;
    const pointCfg = await this.resolveActivePointPolicy(new Date(recordDateStr));

    const isSelfCreatedPriority =
      resolvedPriorityLevel === TaskPriorityLevel.HIGH &&
      dto.reason !== AdditionalWorkReason.NEWLY_ASSIGNED &&
      dto.reason !== AdditionalWorkReason.OPERATIONAL_INCIDENT &&
      !isCriticalBlocker;
    let exceededSelfHighQuota = false;
    let highPriorityReason: string | null = null;
    if (isSelfCreatedPriority) {
      const [cmtHigh, awHigh, otHigh] = await Promise.all([
        this.countSelfHighCommitments(existing.dailyRecordId, existing.dailyRecord?.orgContextSnapshot),
        this.countSelfHighAdditionalWorks(existing.dailyRecordId, workId),
        this.countSelfHighNewOvertimeTasks(
          existing.dailyRecordId,
          existing.dailyRecord?.orgContextSnapshot,
        ),
      ]);
      const maxSelfHigh = Number(pointCfg.maxSelfHighPriorityPerDay ?? 2);
      if (cmtHigh + awHigh + otHigh + 1 > maxSelfHigh) {
        exceededSelfHighQuota = true;
        const explicitReason = (dto.highPriorityReason || '').trim();
        const otherMatch =
          dto.reason === AdditionalWorkReason.OTHER
            ? dto.taskText.match(/\(Alasan:\s*(.+)\)\s*$/)
            : null;
        highPriorityReason = explicitReason || (otherMatch ? otherMatch[1].trim() : '');
        if (!highPriorityReason || highPriorityReason.length < 5) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Pekerjaan tambahan Prioritas Tinggi yang melebihi kuota ${maxSelfHigh} tugas mandiri per hari wajib menyertakan alasan mendesak minimal 5 karakter.`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }
    }

    const timeClaim = await this.validateAndNormalizeTimeBonusClaim({
      userId,
      recordDateStr,
      timingConfig,
      activeOrg,
      reason: dto.reason,
      isOvertimeClaim:
        dto.isOvertimeClaim !== undefined ? dto.isOvertimeClaim : existing.isOvertimeClaim,
      overtimeNote:
        dto.overtimeNote !== undefined ? dto.overtimeNote : existing.overtimeNote,
      overtimeWorkDate:
        dto.overtimeWorkDate !== undefined ? dto.overtimeWorkDate : existing.overtimeWorkDate,
      isHolidayWorkClaim:
        dto.isHolidayWorkClaim !== undefined
          ? dto.isHolidayWorkClaim
          : existing.isHolidayWorkClaim,
      holidayWorkNote:
        dto.holidayWorkNote !== undefined ? dto.holidayWorkNote : existing.holidayWorkNote,
      itemLabel: 'Pekerjaan tambahan',
    });

    const normalizedBeforeLinks = normalizeEvidenceLinks(dto.beforeEvidenceLinks);
    const existingBeforeFileIds = (existing.evidences || [])
      .filter((e: any) => e.stage === EvidenceStage.BEFORE && e.evidenceType === 'FILE')
      .map((e: any) => e.id);
    const effectiveBeforeIds =
      dto.beforeEvidenceIds !== undefined
        ? dto.beforeEvidenceIds.filter(Boolean)
        : existingBeforeFileIds;

    assertSmartMandatoryBeforeEvidence({
      itemLabel: 'Pekerjaan tambahan',
      beforeEvidenceIds: effectiveBeforeIds,
      beforeEvidenceLinks: normalizedBeforeLinks,
      referenceLink: dto.referenceLink,
      noBeforeEvidenceDeclared: dto.noBeforeEvidenceDeclared,
    });

    const currentSnap = (existing.dailyRecord.orgContextSnapshot as any) || {};
    const prevMeta = currentSnap.additionalWorkMeta?.[String(workId)] || {};
    const valueBefore = {
      taskText: existing.taskText,
      reason: existing.reason,
      assignedByUserId: existing.assignedByUserId || null,
      projectCode: prevMeta.projectCode || null,
      linkedBlockerId: existing.linkedBlockerId || prevMeta.linkedBlockerId || null,
      referenceLink: prevMeta.referenceLink || null,
      weight: existing.weight || WorkWeight.MEDIUM,
      priorityLevel: existing.priorityLevel || TaskPriorityLevel.NORMAL,
      isOvertimeClaim: Boolean(existing.isOvertimeClaim),
      isHolidayWorkClaim: Boolean(existing.isHolidayWorkClaim),
    };

    const nextAssignedByUserId =
      dto.reason === AdditionalWorkReason.NEWLY_ASSIGNED ? dto.assignedByUserId || null : null;

    const updatedAw = await this.prisma.additionalWork.update({
      where: { id: workId },
      data: {
        taskText: dto.taskText.trim(),
        reason: dto.reason,
        noBeforeEvidenceDeclared: Boolean(dto.noBeforeEvidenceDeclared),
        assignedByUserId: nextAssignedByUserId,
        linkedBlockerId,
        weight: resolvedWeight,
        priorityLevel: resolvedPriorityLevel,
        isOvertimeClaim: timeClaim.isOvertimeClaim,
        overtimeNote: timeClaim.overtimeNote,
        overtimeWorkDate: timeClaim.overtimeWorkDate,
        isHolidayWorkClaim: timeClaim.isHolidayWorkClaim,
        holidayWorkNote: timeClaim.holidayWorkNote,
      },
      include: {
        assignedByUser: { select: { id: true, fullName: true, email: true } },
        evidences: {
          select: WORK_EVIDENCE_METADATA_SELECT,
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (this.workEvidenceService) {
      await this.workEvidenceService.attachEvidencesInTx(this.prisma, {
        userId,
        stage: EvidenceStage.BEFORE,
        additionalWorkId: workId,
        evidenceIds: effectiveBeforeIds,
        evidenceLinks: normalizedBeforeLinks,
        replaceExistingLinks: dto.beforeEvidenceLinks !== undefined,
      });
    }

    const refreshedEvidences = (this.prisma as any).workEvidence?.findMany
      ? await (this.prisma as any).workEvidence.findMany({
          where: { additionalWorkId: workId },
          select: WORK_EVIDENCE_METADATA_SELECT,
          orderBy: { createdAt: 'asc' },
        })
      : updatedAw?.evidences || [];

    const projectCode = dto.projectCode && dto.projectCode.trim() ? dto.projectCode.trim() : null;
    const referenceLink = dto.referenceLink && dto.referenceLink.trim() ? dto.referenceLink.trim() : null;

    if (this.prisma.dailyAccountabilityRecord.update) {
      const nextMetaMap = { ...(currentSnap.additionalWorkMeta || {}) };
      if (
        projectCode ||
        linkedBlockerId ||
        referenceLink ||
        prevMeta.eodHinderedByBlockerId ||
        exceededSelfHighQuota
      ) {
        nextMetaMap[String(workId)] = {
          ...prevMeta,
          projectCode,
          linkedBlockerId,
          referenceLink,
          exceededSelfHighQuota,
          highPriorityReason: exceededSelfHighQuota ? highPriorityReason : null,
          priorityDowngradedToNormal: false,
        };
      } else {
        delete nextMetaMap[String(workId)];
      }
      await this.prisma.dailyAccountabilityRecord.update({
        where: { id: existing.dailyRecordId },
        data: {
          orgContextSnapshot: {
            ...currentSnap,
            additionalWorkMeta: nextMetaMap,
          },
        },
      });
    }

    const valueAfter = {
      taskText: updatedAw.taskText,
      reason: updatedAw.reason,
      assignedByUserId: updatedAw.assignedByUserId || null,
      projectCode,
      linkedBlockerId,
      referenceLink,
      weight: resolvedWeight,
      priorityLevel: resolvedPriorityLevel,
      isOvertimeClaim: timeClaim.isOvertimeClaim,
      isHolidayWorkClaim: timeClaim.isHolidayWorkClaim,
    };

    await this.writeAdditionalWorkAuditLog(
      userId,
      'ADDITIONAL_WORK_UPDATED',
      workId,
      valueBefore,
      valueAfter,
    );

    const prevManagerId =
      existing.reason === AdditionalWorkReason.NEWLY_ASSIGNED ? existing.assignedByUserId : null;
    const nextManagerId = nextAssignedByUserId;
    const notifyTargets = Array.from(
      new Set([prevManagerId, nextManagerId].filter((id): id is string => Boolean(id))),
    );
    const actorName = existing.dailyRecord?.user?.fullName || 'Anggota Tim';

    for (const targetManagerId of notifyTargets) {
      const isReassignedAway = prevManagerId === targetManagerId && nextManagerId !== targetManagerId;
      const message = isReassignedAway
        ? `${actorName} mengubah rincian atau kategori penugasan tambahan yang sebelumnya merujuk kepada Anda.\nTugas Sebelumnya: "${existing.taskText}"\nTugas Terbaru: "${updatedAw.taskText}"`
        : `${actorName} memperbarui pekerjaan tambahan dari Anda.\nTugas Sebelumnya: "${existing.taskText}"\nTugas Terbaru: "${updatedAw.taskText}"`;

      await this.notifyAssigningManager({
        recipientUserId: targetManagerId,
        actorUserId: userId,
        triggerType: 'ADDITIONAL_WORK_UPDATED',
        title: 'Pekerjaan Tambahan dari Anda Diubah',
        message,
        workId,
      });
    }

    return enrichWorkItemWithEvidences(
      {
        ...updatedAw,
        evidences: refreshedEvidences,
        projectCode,
        linkedBlockerId,
        referenceLink,
      },
      referenceLink,
    );
  }

  async deleteAdditionalWork(userId: string, workId: string, deleteReason: string) {
    const cleanReason = (deleteReason || '').trim();
    if (cleanReason.length < 5) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Alasan penghapusan pekerjaan tambahan wajib diisi minimal 5 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const existing = await (this.prisma.additionalWork as any).findUnique({
      where: { id: workId },
      include: {
        dailyRecord: {
          include: {
            user: { select: { id: true, fullName: true } },
          },
        },
        assignedByUser: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!existing || existing.dailyRecord?.userId !== userId) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pekerjaan tambahan tidak ditemukan atau bukan milik Anda.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    await this.assertAdditionalWorkWindowOpen(existing.dailyRecord);

    const currentSnap = (existing.dailyRecord.orgContextSnapshot as any) || {};
    const prevMeta = currentSnap.additionalWorkMeta?.[String(workId)] || {};
    const valueBefore = {
      dailyRecordId: existing.dailyRecordId,
      taskText: existing.taskText,
      reason: existing.reason,
      assignedByUserId: existing.assignedByUserId || null,
      projectCode: prevMeta.projectCode || null,
      linkedBlockerId: prevMeta.linkedBlockerId || null,
      referenceLink: prevMeta.referenceLink || null,
    };

    const attachedStorageFiles = (this.prisma as any).workEvidence?.findMany
      ? await (this.prisma as any).workEvidence.findMany({
          where: {
            additionalWorkId: workId,
            storageKey: { not: null },
          },
          select: { storageProvider: true, storageKey: true },
        })
      : [];

    await (this.prisma.additionalWork as any).delete({
      where: { id: workId },
    });

    if (attachedStorageFiles.length > 0 && this.workEvidenceService) {
      await this.workEvidenceService.cleanupStorageObjects(attachedStorageFiles);
    }

    if (
      currentSnap.additionalWorkMeta?.[String(workId)] &&
      this.prisma.dailyAccountabilityRecord.update
    ) {
      const nextMetaMap = { ...(currentSnap.additionalWorkMeta || {}) };
      delete nextMetaMap[String(workId)];
      await this.prisma.dailyAccountabilityRecord.update({
        where: { id: existing.dailyRecordId },
        data: {
          orgContextSnapshot: {
            ...currentSnap,
            additionalWorkMeta: nextMetaMap,
          },
        },
      });
    }

    await this.writeAdditionalWorkAuditLog(
      userId,
      'ADDITIONAL_WORK_DELETED',
      workId,
      valueBefore,
      {
        deleted: true,
        deleteReason: cleanReason,
      },
    );

    if (
      existing.reason === AdditionalWorkReason.NEWLY_ASSIGNED &&
      existing.assignedByUserId
    ) {
      const actorName = existing.dailyRecord?.user?.fullName || 'Anggota Tim';
      await this.notifyAssigningManager({
        recipientUserId: existing.assignedByUserId,
        actorUserId: userId,
        triggerType: 'ADDITIONAL_WORK_DELETED',
        title: 'Pekerjaan Tambahan dari Anda Dihapus',
        message: `${actorName} menghapus pekerjaan tambahan yang Anda tugaskan: "${existing.taskText}".\nAlasan Penghapusan: "${cleanReason}"`,
        workId,
      });
    }

    return {
      deleted: true,
      id: workId,
    };
  }

  private prepareEodOutcomeData(
    item: {
      outcome: CommitmentOutcome;
      outcomeReason?: string;
      continuation?: ContinuationStatus;
      continuationReason?: string;
    },
    itemLabel: string,
  ) {
    if (
      item.outcome === CommitmentOutcome.CANCELLED &&
      (!item.outcomeReason || !item.outcomeReason.trim())
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `${itemLabel} yang dibatalkan (CANCELLED) wajib menyertakan alasan pembatalan.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const allowsContinuation =
      item.outcome === CommitmentOutcome.PARTIALLY_COMPLETED ||
      item.outcome === CommitmentOutcome.NOT_COMPLETED;

    if (
      allowsContinuation &&
      item.continuation === ContinuationStatus.DO_NOT_CONTINUE &&
      (!item.continuationReason || !item.continuationReason.trim())
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `${itemLabel} yang tidak dilanjutkan (DO_NOT_CONTINUE) wajib menyertakan alasan tidak dilanjutkan.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    return {
      outcome: item.outcome,
      outcomeReason: item.outcomeReason?.trim() ? item.outcomeReason.trim() : null,
      continuation: allowsContinuation ? item.continuation || null : null,
      continuationReason:
        allowsContinuation && item.continuationReason?.trim()
          ? item.continuationReason.trim()
          : null,
      isEodLocked: true,
    };
  }

  /**
   * Mengirimkan evaluasi hasil akhir hari (EOD Outcome, Prototipe 04).
   * Menegakkan DEC-002, DEC-003 (Larangan keras lock status GREEN!), FR-08..10.
   */
  async submitEodOutcome(userId: string, dto: SubmitEodOutcomeDto) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const inputWorkDate = dto.workDate.split('T')[0];

    const workDate = new Date(inputWorkDate);

    // Penegakan DEC-008 & DEC-018: Pembebasan pelaporan EOD saat cuti resmi atau dispensasi aktif
    await this.assertNotOnLeaveOrExemption(userId, workDate, 'evaluasi sore (EOD)');

    const existingRecord = await this.prisma.dailyAccountabilityRecord.findUnique({
      where: {
        userId_workDate: {
          userId,
          workDate,
        },
      },
      include: {
        zeroCommitmentReviewedBy: {
          select: { id: true, fullName: true },
        },
        commitments: {
          include: {
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
        additionalWorks: {
          include: {
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });

    // Ambil kebijakan waktu sebelum evaluasi EOD (mendukung Opsi A bila pagi terlewat pasca Cut-Off)
    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      workDate,
    );
    const timingConfig = timingPolicy.configurationValues;
    const { currentTimeStr, morningLockCutoff, eodLockCutoff } = this.formatWibTime(timingConfig);

    const record =
      existingRecord ||
      (inputWorkDate === todayStr &&
      currentTimeStr > morningLockCutoff &&
      currentTimeStr <= eodLockCutoff
        ? await this.ensureTodayRecordPostMorningCutoff(userId, workDate, timingConfig, true)
        : null);

    if (!record) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Catatan akuntabilitas untuk tanggal tersebut tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    // Penegakan DEF-002: Tolak jika EOD Outcome sudah pernah disubmit
    if (record.eodSubmittedAt != null) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: 'EOD Outcome hari ini telah diserahkan dan terkunci. Perubahan data wajib melalui alur permohonan koreksi resmi.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    // Penegakan DEC-002: EOD Cut-off Lock pasca 21:00
    if (currentTimeStr > eodLockCutoff) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
        message: `Batas waktu pengisian EOD Outcome telah terlewati (${eodLockCutoff} WIB) dan formulir terkunci.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    // Penegakan FR-10: Penjelasan risiko harian wajib minimal 10 karakter bila status akhir AMBER atau RED
    const requiresDailyRiskExplanation =
      dto.finalDailyStatus === DailyRiskStatus.AMBER ||
      dto.finalDailyStatus === DailyRiskStatus.RED;
    const normalizedDailyRiskExplanation = dto.dailyRiskExplanation?.trim() || '';
    if (requiresDailyRiskExplanation && normalizedDailyRiskExplanation.length < 10) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Penjelasan risiko atau kendala harian wajib diisi minimal 10 karakter ketika status akhir hari YELLOW (Waspada) atau RED (Kritis).',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const existingCommitmentsMap = new Map<string, any>(
      ((record as any).commitments || []).map((c: any) => [c.id, c]),
    );
    const existingAwMap = new Map<string, any>(
      ((record as any).additionalWorks || []).map((aw: any) => [aw.id, aw]),
    );

    const activeOrgForEod = (this.prisma as any).organizationalAssignment?.findFirst
      ? await (this.prisma as any).organizationalAssignment.findFirst({
          where: {
            userId,
            effectiveDate: { lte: workDate },
            OR: [{ endDate: null }, { endDate: { gte: workDate } }],
          },
          orderBy: { effectiveDate: 'desc' },
          select: { role: true, function: true },
        })
      : null;

    const baseSnapForEod = ((record.orgContextSnapshot as any) || {});
    const eodCommitmentMeta: Record<string, any> = {
      ...(baseSnapForEod.commitmentMeta && typeof baseSnapForEod.commitmentMeta === 'object'
        ? baseSnapForEod.commitmentMeta
        : {}),
    };
    const eodAwMeta: Record<string, any> = {
      ...(baseSnapForEod.additionalWorkMeta && typeof baseSnapForEod.additionalWorkMeta === 'object'
        ? baseSnapForEod.additionalWorkMeta
        : {}),
    };
    let eodMetaMutated = false;

    const preparedCommitments: Array<{
      commitmentId: string;
      data: any;
      afterEvidenceIds: string[];
      afterEvidenceLinks: string[];
    }> = [];

    for (let idx = 0; idx < dto.commitmentOutcomes.length; idx++) {
      const item = dto.commitmentOutcomes[idx];
      const existingC = existingCommitmentsMap.get(item.commitmentId) || {};
      const slotKey = existingC.sequenceNo ? String(existingC.sequenceNo) : '';
      const prevCMeta =
        slotKey && eodCommitmentMeta[slotKey] && typeof eodCommitmentMeta[slotKey] === 'object'
          ? { ...eodCommitmentMeta[slotKey] }
          : {};
      if (slotKey) {
        if (item.outcome === CommitmentOutcome.COMPLETED) {
          if (prevCMeta.eodHinderedByBlockerId || prevCMeta.eodHindranceUpdated) {
            eodCommitmentMeta[slotKey] = {
              ...prevCMeta,
              eodHinderedByBlockerId: null,
              eodHindranceUpdated: false,
            };
            eodMetaMutated = true;
          }
        } else if (item.hinderedByBlockerId !== undefined) {
          const cleanHindered = (item.hinderedByBlockerId || '').trim() || null;
          if (cleanHindered) {
            if (prevCMeta.resolvingBlockerId && cleanHindered === prevCMeta.resolvingBlockerId) {
              throw new AppException({
                code: ErrorCode.VALIDATION_FAILED,
                message: `Tiket Blocker penyebab hambatan tidak boleh sama dengan Blocker yang sedang dikerjakan pada Komitmen #${existingC.sequenceNo || idx + 1}.`,
                statusCode: HttpStatus.BAD_REQUEST,
              });
            }
            await this.validateHinderingBlocker(
              cleanHindered,
              `Komitmen #${existingC.sequenceNo || idx + 1}`,
              userId,
            );
          }
          eodCommitmentMeta[slotKey] = {
            ...prevCMeta,
            eodHinderedByBlockerId: cleanHindered,
            eodHindranceUpdated: true,
          };
          eodMetaMutated = true;
        }
      }
      const baseData = this.prepareEodOutcomeData(item, 'Komitmen');
      const afterEvidenceLinks = normalizeEvidenceLinks(item.afterEvidenceLinks);
      const afterEvidenceIds = Array.isArray(item.afterEvidenceIds)
        ? item.afterEvidenceIds.filter(Boolean)
        : [];
      const existingAfterCount = (existingC.evidences || []).filter(
        (e: any) => e.stage === EvidenceStage.AFTER,
      ).length;

      assertSmartMandatoryAfterEvidence({
        itemLabel: `Komitmen #${idx + 1}`,
        outcome: item.outcome,
        afterEvidenceIds,
        afterEvidenceLinks,
        existingAfterCount,
      });

      const hasPositiveOutcome =
        item.outcome === CommitmentOutcome.COMPLETED ||
        item.outcome === CommitmentOutcome.PARTIALLY_COMPLETED;

      const preservedWeightStatus =
        existingC.weightApprovalStatus === PointApprovalStatus.APPROVED ||
        existingC.weightApprovalStatus === PointApprovalStatus.REVISED
          ? existingC.weightApprovalStatus
          : hasPositiveOutcome
            ? PointApprovalStatus.PENDING
            : PointApprovalStatus.NOT_REQUIRED;

      let timeClaimFields: Record<string, any> = {
        isOvertimeClaim: false,
        overtimeNote: null,
        overtimeApprovalStatus: null,
        isHolidayWorkClaim: false,
        holidayWorkNote: null,
        holidayApprovalStatus: null,
      };

      if (hasPositiveOutcome) {
        const claimed = await this.validateAndNormalizeTimeBonusClaim({
          userId,
          recordDateStr: inputWorkDate,
          timingConfig,
          activeOrg: activeOrgForEod,
          reason: null,
          isOvertimeClaim:
            item.isOvertimeClaim !== undefined
              ? item.isOvertimeClaim
              : Boolean(existingC.isOvertimeClaim),
          overtimeNote:
            item.overtimeNote !== undefined ? item.overtimeNote : existingC.overtimeNote,
          overtimeWorkDate: null,
          isHolidayWorkClaim:
            item.isHolidayWorkClaim !== undefined
              ? item.isHolidayWorkClaim
              : Boolean(existingC.isHolidayWorkClaim),
          holidayWorkNote:
            item.holidayWorkNote !== undefined ? item.holidayWorkNote : existingC.holidayWorkNote,
          itemLabel: `Komitmen #${idx + 1}`,
        });
        timeClaimFields = {
          isOvertimeClaim: claimed.isOvertimeClaim,
          overtimeNote: claimed.overtimeNote,
          overtimeApprovalStatus: claimed.isOvertimeClaim ? PointApprovalStatus.PENDING : null,
          isHolidayWorkClaim: claimed.isHolidayWorkClaim,
          holidayWorkNote: claimed.holidayWorkNote,
          holidayApprovalStatus: claimed.isHolidayWorkClaim ? PointApprovalStatus.PENDING : null,
        };
      }

      preparedCommitments.push({
        commitmentId: item.commitmentId,
        data: {
          ...baseData,
          weightApprovalStatus: preservedWeightStatus,
          ...timeClaimFields,
        },
        afterEvidenceIds,
        afterEvidenceLinks,
      });
    }

    const preparedAdditionalWorks: Array<{
      additionalWorkId: string;
      data: any;
      afterEvidenceIds: string[];
      afterEvidenceLinks: string[];
    }> = [];

    const awOutcomeItems = dto.additionalWorkOutcomes || [];
    for (let idx = 0; idx < awOutcomeItems.length; idx++) {
      const item = awOutcomeItems[idx];
      const existingAw = existingAwMap.get(item.additionalWorkId) || {};
      const awKey = existingAw.id ? String(existingAw.id) : '';
      const prevAwMeta =
        awKey && eodAwMeta[awKey] && typeof eodAwMeta[awKey] === 'object'
          ? { ...eodAwMeta[awKey] }
          : {};
      const awResolvingId = existingAw.linkedBlockerId || prevAwMeta.linkedBlockerId || null;
      if (awKey) {
        if (item.outcome === CommitmentOutcome.COMPLETED) {
          if (prevAwMeta.eodHinderedByBlockerId || prevAwMeta.eodHindranceUpdated) {
            eodAwMeta[awKey] = {
              ...prevAwMeta,
              eodHinderedByBlockerId: null,
              eodHindranceUpdated: false,
            };
            eodMetaMutated = true;
          }
        } else if (item.hinderedByBlockerId !== undefined) {
          const cleanHindered = (item.hinderedByBlockerId || '').trim() || null;
          if (cleanHindered) {
            if (awResolvingId && cleanHindered === awResolvingId) {
              throw new AppException({
                code: ErrorCode.VALIDATION_FAILED,
                message:
                  'Tiket Blocker penyebab hambatan tidak boleh sama dengan Blocker yang sedang dikerjakan pada Pekerjaan Tambahan ini.',
                statusCode: HttpStatus.BAD_REQUEST,
              });
            }
            await this.validateHinderingBlocker(
              cleanHindered,
              `Pekerjaan tambahan #${idx + 1}`,
              userId,
            );
          }
          eodAwMeta[awKey] = {
            ...prevAwMeta,
            eodHinderedByBlockerId: cleanHindered,
            eodHindranceUpdated: true,
          };
          eodMetaMutated = true;
        }
      }
      const baseData = this.prepareEodOutcomeData(item, 'Pekerjaan tambahan');
      const afterEvidenceLinks = normalizeEvidenceLinks(item.afterEvidenceLinks);
      const afterEvidenceIds = Array.isArray(item.afterEvidenceIds)
        ? item.afterEvidenceIds.filter(Boolean)
        : [];
      const existingAfterCount = (existingAw.evidences || []).filter(
        (e: any) => e.stage === EvidenceStage.AFTER,
      ).length;

      assertSmartMandatoryAfterEvidence({
        itemLabel: `Pekerjaan tambahan #${idx + 1}`,
        outcome: item.outcome,
        afterEvidenceIds,
        afterEvidenceLinks,
        existingAfterCount,
      });

      const hasPositiveOutcome =
        item.outcome === CommitmentOutcome.COMPLETED ||
        item.outcome === CommitmentOutcome.PARTIALLY_COMPLETED;

      const preservedWeightStatus =
        existingAw.weightApprovalStatus === PointApprovalStatus.APPROVED ||
        existingAw.weightApprovalStatus === PointApprovalStatus.REVISED
          ? existingAw.weightApprovalStatus
          : hasPositiveOutcome
            ? PointApprovalStatus.PENDING
            : PointApprovalStatus.NOT_REQUIRED;

      let timeClaimFields: Record<string, any> = {
        isOvertimeClaim: false,
        overtimeNote: null,
        overtimeApprovalStatus: null,
        isHolidayWorkClaim: false,
        holidayWorkNote: null,
        holidayApprovalStatus: null,
      };

      if (hasPositiveOutcome) {
        const claimed = await this.validateAndNormalizeTimeBonusClaim({
          userId,
          recordDateStr: inputWorkDate,
          timingConfig,
          activeOrg: activeOrgForEod,
          reason: existingAw.reason || null,
          isOvertimeClaim:
            item.isOvertimeClaim !== undefined
              ? item.isOvertimeClaim
              : Boolean(existingAw.isOvertimeClaim),
          overtimeNote:
            item.overtimeNote !== undefined ? item.overtimeNote : existingAw.overtimeNote,
          overtimeWorkDate: existingAw.overtimeWorkDate || null,
          isHolidayWorkClaim:
            item.isHolidayWorkClaim !== undefined
              ? item.isHolidayWorkClaim
              : Boolean(existingAw.isHolidayWorkClaim),
          holidayWorkNote:
            item.holidayWorkNote !== undefined
              ? item.holidayWorkNote
              : existingAw.holidayWorkNote,
          itemLabel: `Pekerjaan tambahan #${idx + 1}`,
        });
        timeClaimFields = {
          isOvertimeClaim: claimed.isOvertimeClaim,
          overtimeNote: claimed.overtimeNote,
          overtimeApprovalStatus: claimed.isOvertimeClaim ? PointApprovalStatus.PENDING : null,
          isHolidayWorkClaim: claimed.isHolidayWorkClaim,
          holidayWorkNote: claimed.holidayWorkNote,
          holidayApprovalStatus: claimed.isHolidayWorkClaim ? PointApprovalStatus.PENDING : null,
        };
      }

      preparedAdditionalWorks.push({
        additionalWorkId: item.additionalWorkId,
        data: {
          ...baseData,
          weightApprovalStatus: preservedWeightStatus,
          ...timeClaimFields,
        },
        afterEvidenceIds,
        afterEvidenceLinks,
      });
    }

    const eodDayContext = await this.resolveDayContextForUser(userId, inputWorkDate, timingConfig);
    const eodTiming =
      currentTimeStr <= eodDayContext.effectiveEodOnTimeCutoff
        ? TimingStatus.ON_TIME
        : TimingStatus.LATE;

    const savedEodRecord = await this.prisma.$transaction(async (tx) => {
      for (const item of preparedCommitments) {
        await tx.commitment.update({
          where: { id: item.commitmentId },
          data: item.data,
        });
        if (this.workEvidenceService) {
          await this.workEvidenceService.attachEvidencesInTx(tx, {
            userId,
            stage: EvidenceStage.AFTER,
            commitmentId: item.commitmentId,
            evidenceIds: item.afterEvidenceIds,
            evidenceLinks: item.afterEvidenceLinks,
          });
        }
      }

      for (const item of preparedAdditionalWorks) {
        await tx.additionalWork.update({
          where: { id: item.additionalWorkId },
          data: item.data,
        });
        if (this.workEvidenceService) {
          await this.workEvidenceService.attachEvidencesInTx(tx, {
            userId,
            stage: EvidenceStage.AFTER,
            additionalWorkId: item.additionalWorkId,
            evidenceIds: item.afterEvidenceIds,
            evidenceLinks: item.afterEvidenceLinks,
          });
        }
      }

      // Update record EOD secara atomic dengan conditional guard (eodSubmittedAt: null)
      // DEC-003: Hak opsi GREEN tetap sah dan dilarang dikunci
      const updatedOrgContext: Record<string, any> = {
        ...((record.orgContextSnapshot as any) || {}),
      };
      if (eodMetaMutated) {
        updatedOrgContext.commitmentMeta = eodCommitmentMeta;
        updatedOrgContext.additionalWorkMeta = eodAwMeta;
      }
      if (requiresDailyRiskExplanation && normalizedDailyRiskExplanation) {
        updatedOrgContext.dailyRiskExplanation = normalizedDailyRiskExplanation;
      } else {
        delete updatedOrgContext.dailyRiskExplanation;
      }
      if (dto.tomorrowPriority && dto.tomorrowPriority.trim()) {
        updatedOrgContext.tomorrowPriority = dto.tomorrowPriority.trim();
      }

      const updateResult = await tx.dailyAccountabilityRecord.updateMany({
        where: {
          id: record.id,
          eodSubmittedAt: null, // KRITERIA ATOMIC GUARD: Hanya update jika belum pernah disubmit
        },
        data: {
          eodSubmittedAt: this.clockService.now(),
          eodTiming,
          finalDailyStatus: dto.finalDailyStatus,
          orgContextSnapshot: updatedOrgContext,
        },
      });

      if (updateResult.count === 0) {
        throw new AppException({
          code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
          message: 'Evaluasi EOD Outcome hari ini telah ditutup secara resmi dan terkunci. Perubahan data wajib melalui alur permohonan koreksi EOD.',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }

      // Query data segar terbaru yang benar-benar tersimpan di database
      return tx.dailyAccountabilityRecord.findUniqueOrThrow({
        where: { id: record.id },
        include: {
          commitments: {
            orderBy: { sequenceNo: 'asc' },
            include: {
              evidences: {
                select: WORK_EVIDENCE_METADATA_SELECT,
                orderBy: { createdAt: 'asc' },
              },
            },
          },
          additionalWorks: {
            orderBy: { createdAt: 'asc' },
            include: {
              assignedByUser: { select: { id: true, fullName: true } },
              evidences: {
                select: WORK_EVIDENCE_METADATA_SELECT,
                orderBy: { createdAt: 'asc' },
              },
            },
          },
        },
      });
    });

    // Mesin Hitung Poin Otomatis (Sumber A, Sumber C Disiplin, Pengurangan #2 Carry-Over, & Notifikasi Gabungan K-01)
    if (this.pointLedgerEngine && savedEodRecord?.id) {
      try {
        await this.pointLedgerEngine.processEodSubmissionPoints(savedEodRecord.id);
      } catch {
        // Jangan gagalkan pengiriman Evaluasi Sore bila mesin poin mengalami gangguan sementara
      }
    }

    const snap = (savedEodRecord?.orgContextSnapshot as any) || {};
    const awMeta = snap.additionalWorkMeta || {};
    return {
      ...savedEodRecord,
      commitments: (savedEodRecord?.commitments || []).map((c: any) =>
        enrichWorkItemWithEvidences(c, c.referenceLink),
      ),
      additionalWorks: (savedEodRecord?.additionalWorks || []).map((aw: any) =>
        enrichWorkItemWithEvidences(aw, awMeta[String(aw.id)]?.referenceLink || null),
      ),
    };
  }

  /**
   * Mengambil riwayat log mingguan karyawan.
   */
  async getWeeklyHistory(userId: string, startDate?: string, endDate?: string) {
    let start: Date;
    let end: Date;

    if (startDate && endDate) {
      start = new Date(startDate);
      end = new Date(endDate);
    } else {
      // Default: 7 hari terakhir berdasarkan tanggal hari ini di Asia/Jakarta (WIB)
      const todayStr = this.clockService.todayString('Asia/Jakarta');
      end = new Date(`${todayStr}T00:00:00.000Z`);
      start = new Date(end);
      start.setUTCDate(start.getUTCDate() - 6);
    }

    const rawRecords = await this.prisma.dailyAccountabilityRecord.findMany({
      where: {
        userId,
        workDate: {
          gte: start,
          lte: end,
        },
      },
      include: {
        zeroCommitmentReviewedBy: {
          select: { id: true, fullName: true },
        },
        commitments: {
          orderBy: { sequenceNo: 'asc' },
          include: {
            blockers: true,
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
        additionalWorks: {
          orderBy: { createdAt: 'asc' },
          include: {
            assignedByUser: { select: { id: true, fullName: true } },
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
        overtimeReports: {
          orderBy: { createdAt: 'asc' },
          include: {
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
      orderBy: { workDate: 'desc' },
    });

    const records = (rawRecords || []).map((r: any) => {
      const snap = (r.orgContextSnapshot as any) || {};
      const cmtMeta = snap.commitmentMeta || {};
      const awMeta = snap.additionalWorkMeta || {};
      return {
        ...r,
        commitments: (r.commitments || []).map((c: any) => {
          const meta = cmtMeta[String(c.sequenceNo)] || {};
          const morningHinderedId = meta.linkedBlockerId || null;
          return enrichWorkItemWithEvidences(
            {
              ...c,
              projectCode: meta.projectCode || null,
              resolvingBlockerId: meta.resolvingBlockerId || null,
              linkedBlockerId: morningHinderedId,
              eodHinderedByBlockerId: meta.eodHindranceUpdated
                ? meta.eodHinderedByBlockerId || null
                : morningHinderedId,
              eodHindranceUpdated: Boolean(meta.eodHindranceUpdated),
            },
            c.referenceLink,
          );
        }),
        additionalWorks: (r.additionalWorks || []).map((aw: any) => {
          const meta = awMeta[String(aw.id)] || {};
          const legacyRef = meta.referenceLink || null;
          return enrichWorkItemWithEvidences(
            {
              ...aw,
              projectCode: meta.projectCode || null,
              linkedBlockerId: aw.linkedBlockerId || meta.linkedBlockerId || null,
              eodHinderedByBlockerId: meta.eodHinderedByBlockerId || null,
              eodHindranceUpdated: Boolean(meta.eodHindranceUpdated),
              exceededSelfHighQuota: Boolean(meta.exceededSelfHighQuota),
              highPriorityReason: meta.highPriorityReason || null,
              referenceLink: legacyRef,
            },
            legacyRef,
          );
        }),
        overtimeReports: (r.overtimeReports || []).map((ot: any) =>
          enrichWorkItemWithEvidences(
            {
              ...ot,
              workDate: ot.workDate instanceof Date ? ot.workDate.toISOString().split('T')[0] : ot.workDate,
            },
            null,
          ),
        ),
      };
    });

    // Ringkasan KPI
    const totalDays = records.length;
    const onTimeSubmissions = records.filter(
      (r) => r.morningTiming === TimingStatus.ON_TIME,
    ).length;
    const greenDays = records.filter(
      (r) => r.finalDailyStatus === DailyRiskStatus.GREEN,
    ).length;
    const amberDays = records.filter(
      (r) => r.finalDailyStatus === DailyRiskStatus.AMBER,
    ).length;
    const redDays = records.filter(
      (r) => r.finalDailyStatus === DailyRiskStatus.RED,
    ).length;

    const [recordedLeaves, recordedExemptions] = await Promise.all([
      (this.prisma as any).leaveRequest?.findMany
        ? this.prisma.leaveRequest.findMany({
            where: {
              userId,
              status: LeaveStatus.APPROVED,
            },
            include: {
              reviewedBy: { select: { id: true, fullName: true } },
            },
            orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
            take: 25,
          })
        : Promise.resolve([]),
      (this.prisma as any).boundedExemption?.findMany
        ? (this.prisma as any).boundedExemption.findMany({
            where: { userId },
            include: {
              createdByUser: { select: { id: true, fullName: true } },
            },
            orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
            take: 25,
          })
        : Promise.resolve([]),
    ]);

    return {
      dateRange: {
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0],
      },
      kpi: {
        totalDays,
        onTimeSubmissions,
        onTimeRate: totalDays > 0 ? Math.round((onTimeSubmissions / totalDays) * 100) : 0,
        greenDays,
        amberDays,
        redDays,
      },
      records,
      recordedLeaves: recordedLeaves || [],
      recordedExemptions: recordedExemptions || [],
    };
  }
}

