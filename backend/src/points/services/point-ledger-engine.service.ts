import { Injectable, Optional } from '@nestjs/common';
import {
  AiEvaluationStatus,
  AdditionalWorkReason,
  BlockerPauseCategory,
  BlockerSeverity,
  BlockerStatus,
  CanonicalFunction,
  CanonicalRole,
  CommitmentOutcome,
  CommitmentRisk,
  ContinuationStatus,
  DailyRiskStatus,
  IntegrityAlertStatus,
  IntegrityAlertType,
  LeaveStatus,
  NotificationChannel,
  NotificationStatus,
  OvertimeOutcome,
  PointApprovalStatus,
  PointLedgerStatus,
  PointSourceType,
  PointTargetTier,
  PolicyCategory,
  SlaClockMode,
  SupportReporterDecision,
  TaskPriorityLevel,
  TimingStatus,
  UserStatus,
  WorkWeight,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { PolicyService } from '../../policy/services/policy.service';
import {
  CANONICAL_POLICY_FALLBACKS,
  PointSystemPolicyConfig,
  resolveCalendarDayContext,
} from '../../policy/policy.constants';
import { OperatingHoursCalculator } from '../../daily/services/operating-hours.calculator';
import { resolveDefaultPointTargetTier } from '../../organization/utils/point-target-tier.util';
import { PointTargetCalculatorService } from './point-target-calculator.service';
import { OutboundNotificationService } from '../../notification/services/outbound-notification.service';
import {
  AiWeightRecommendationService,
  EvaluateTaskWeightResult,
} from '../../ai/services/ai-weight-recommendation.service';

const MISSED_MORNING_REASONS = new Set<string>([
  AdditionalWorkReason.MISSED_IN_PLANNING,
  AdditionalWorkReason.MORNING_CUTOFF_MISSED,
]);

const SELF_CREATED_ADDITIONAL_REASONS = new Set<string>([
  AdditionalWorkReason.MISSED_IN_PLANNING,
  AdditionalWorkReason.MORNING_CUTOFF_MISSED,
  AdditionalWorkReason.PRIORITY_CHANGE,
  AdditionalWorkReason.OTHER,
]);

const ACTIVE_BLOCKER_STATUSES = new Set<string>([
  BlockerStatus.OPEN,
  BlockerStatus.ACKNOWLEDGED,
  BlockerStatus.IN_PROGRESS,
  BlockerStatus.PAUSED,
]);

function toIsoDate(d: Date | string): string {
  return (d instanceof Date ? d : new Date(d)).toISOString().split('T')[0];
}

function getWorkWeightLabel(w: WorkWeight | string): string {
  switch (w) {
    case WorkWeight.LOW:
      return 'Low';
    case WorkWeight.MEDIUM:
      return 'Medium';
    case WorkWeight.HIGH:
      return 'High';
    case WorkWeight.VERY_HIGH:
      return 'Very High';
    default:
      return 'Medium';
  }
}

function formatOutcomeLabelId(outcome?: CommitmentOutcome | string | null): string {
  switch (outcome) {
    case CommitmentOutcome.COMPLETED:
      return 'Selesai';
    case CommitmentOutcome.PARTIALLY_COMPLETED:
      return 'Sebagian';
    case CommitmentOutcome.NOT_COMPLETED:
      return 'Belum Selesai';
    case CommitmentOutcome.CANCELLED:
      return 'Dibatalkan';
    default:
      return '-';
  }
}

export interface TaskOutputPointComputation {
  baseSourceType: PointSourceType;
  basePointsDelta: number;
  priorityBonusPoints: number;
  overtimeBonusPoints: number;
  holidayBonusPoints: number;
  finalWeight: WorkWeight;
}

@Injectable()
export class PointLedgerEngineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly policyService: PolicyService,
    private readonly targetCalculator: PointTargetCalculatorService,
    @Optional() private readonly operatingHoursCalculator?: OperatingHoursCalculator,
    @Optional() private readonly aiWeightService?: AiWeightRecommendationService,
    @Optional() private readonly outboundNotificationService?: OutboundNotificationService,
  ) {}

  private getOperatingCalc(): OperatingHoursCalculator {
    return this.operatingHoursCalculator || new OperatingHoursCalculator();
  }

  async resolvePointPolicy(targetDate?: Date): Promise<PointSystemPolicyConfig> {
    return this.targetCalculator.resolvePointPolicy(targetDate);
  }

  isBeforeEffectiveStartDate(workDateStr: string, cfg: PointSystemPolicyConfig): boolean {
    const start = String(cfg.pointsEffectiveStartDate || '2026-12-16').trim();
    return Boolean(start && workDateStr < start);
  }

  /**
   * Menentukan bulan pelaporan efektif: mengikuti tanggal kerja (`workDate`),
   * kecuali bila bulan tersebut sudah dikunci permanen di `monthly_point_closings` -> masuk bulan berjalan (Bagian 2.C).
   */
  async resolveEffectivePeriodMonth(
    userId: string,
    workDateStr: string,
    txOrPrisma: any = this.prisma,
  ): Promise<string> {
    const naturalMonth = workDateStr.slice(0, 7);
    if (txOrPrisma?.monthlyPointClosing?.findUnique) {
      try {
        const closed = await txOrPrisma.monthlyPointClosing.findUnique({
          where: {
            periodMonth_userId: { periodMonth: naturalMonth, userId },
          },
          select: { id: true },
        });
        if (closed) {
          return this.clockService.todayString('Asia/Jakarta').slice(0, 7);
        }
      } catch {
        // Fallback ke naturalMonth
      }
    }
    return naturalMonth;
  }

  async isPeriodMonthLocked(
    userId: string,
    periodMonth: string,
    txOrPrisma: any = this.prisma,
  ): Promise<boolean> {
    if (!txOrPrisma?.monthlyPointClosing?.findUnique) return false;
    try {
      const closed = await txOrPrisma.monthlyPointClosing.findUnique({
        where: { periodMonth_userId: { periodMonth, userId } },
        select: { id: true },
      });
      return Boolean(closed);
    } catch {
      return false;
    }
  }

  async recordLedgerEntryIdempotent(
    txOrPrisma: any,
    params: {
      userId: string;
      workDateStr: string;
      sourceType: PointSourceType;
      sourceEntityType: string;
      sourceEntityId: string;
      chainRootId?: string | null;
      idempotencyKey: string;
      pointsDelta: number;
      status?: PointLedgerStatus;
      projectCode?: string | null;
      reasonCategory: string;
      reasonNote: string;
      actorUserId?: string | null;
      approvedByUserId?: string | null;
      approvedAt?: Date | null;
      reversedEntryId?: string | null;
      periodMonthOverride?: string;
    },
  ) {
    if (!txOrPrisma?.pointLedgerEntry?.create) return null;

    if (txOrPrisma.pointLedgerEntry.findUnique) {
      const existing = await txOrPrisma.pointLedgerEntry.findUnique({
        where: { idempotencyKey: params.idempotencyKey },
      });
      if (existing) return existing;
    }

    const periodMonth =
      params.periodMonthOverride ||
      (await this.resolveEffectivePeriodMonth(
        params.userId,
        params.workDateStr,
        txOrPrisma,
      ));

    const status = params.status ?? PointLedgerStatus.APPROVED;
    const now = this.clockService.now();

    try {
      return await txOrPrisma.pointLedgerEntry.create({
        data: {
          userId: params.userId,
          workDate: new Date(params.workDateStr),
          periodMonth,
          sourceType: params.sourceType,
          sourceEntityType: params.sourceEntityType,
          sourceEntityId: params.sourceEntityId,
          chainRootId: params.chainRootId || null,
          idempotencyKey: params.idempotencyKey,
          pointsDelta: params.pointsDelta,
          status,
          projectCode: params.projectCode || null,
          reasonCategory: params.reasonCategory,
          reasonNote: params.reasonNote,
          actorUserId: params.actorUserId || null,
          approvedByUserId:
            params.approvedByUserId !== undefined
              ? params.approvedByUserId
              : status === PointLedgerStatus.APPROVED
                ? params.actorUserId || null
                : null,
          approvedAt:
            params.approvedAt !== undefined
              ? params.approvedAt
              : status === PointLedgerStatus.APPROVED
                ? now
                : null,
          reversedEntryId: params.reversedEntryId || null,
        },
      });
    } catch (err: any) {
      if (err?.code === 'P2002' && txOrPrisma.pointLedgerEntry.findUnique) {
        return txOrPrisma.pointLedgerEntry.findUnique({
          where: { idempotencyKey: params.idempotencyKey },
        });
      }
      throw err;
    }
  }

  /**
   * Membatalkan catatan poin secara aman:
   * - Jika bulan masih terbuka: ubah status entri menjadi REVERSED (agar laporan rapi tanpa penalti semu).
   * - Jika bulan sudah dikunci (MonthlyPointClosing): biarkan bulan lama tetap utuh & tambahkan entri balik di bulan berjalan.
   */
  async reverseLedgerEntrySafely(
    txOrPrisma: any,
    entry: any,
    actorUserId: string | null,
    reasonCategory: string,
    reasonNote: string,
  ) {
    if (!entry || entry.status === PointLedgerStatus.REVERSED) return null;
    const locked = await this.isPeriodMonthLocked(
      entry.userId,
      entry.periodMonth,
      txOrPrisma,
    );

    if (!locked && txOrPrisma?.pointLedgerEntry?.update) {
      return txOrPrisma.pointLedgerEntry.update({
        where: { id: entry.id },
        data: {
          status: PointLedgerStatus.REVERSED,
          reasonNote: `${entry.reasonNote} [Dibatalkan: ${reasonNote}]`,
        },
      });
    }

    const todayStr = this.clockService.todayString('Asia/Jakarta');
    return this.recordLedgerEntryIdempotent(txOrPrisma, {
      userId: entry.userId,
      workDateStr: todayStr,
      periodMonthOverride: todayStr.slice(0, 7),
      sourceType: PointSourceType.CORRECTION_REVERSAL,
      sourceEntityType: entry.sourceEntityType,
      sourceEntityId: entry.sourceEntityId,
      chainRootId: entry.chainRootId || null,
      idempotencyKey: `reversal:${entry.id}`,
      pointsDelta: -Number(entry.pointsDelta || 0),
      status: PointLedgerStatus.APPROVED,
      projectCode: entry.projectCode || null,
      reasonCategory,
      reasonNote,
      actorUserId,
      approvedByUserId: actorUserId,
      reversedEntryId: entry.id,
    });
  }

  /**
   * Menghitung poin hasil kerja harian (Sumber A) secara deterministik:
   * - Rekonsiliasi cicilan `Sebagian` pada rantai `Carry-Over` (K-03A)
   * - Bonus Prioritas Tinggi mengikuti bobot final (K-02)
   * - Anti-poin dasar dobel dengan Blocker tertaut sambil menjaga +5 Lembur/Tanggal Merah (K-07)
   */
  /**
   * Memeriksa apakah pada hari kerja tertentu terdapat minimal 1 Pekerjaan Tambahan sah
   * yang dapat menggeser komitmen pagi:
   * 1. Alasan `NEWLY_ASSIGNED` (wajib ada `assignedByUserId`) atau `OPERATIONAL_INCIDENT`
   * 2. Hasil EOD `COMPLETED` atau `PARTIALLY_COMPLETED`
   * 3. Memiliki minimal 1 bukti kondisi sesudah (`stage === 'AFTER'`)
   */
  private hasQualifyingDisplacingAdditionalWork(additionalWorks: any[]): boolean {
    if (!Array.isArray(additionalWorks) || additionalWorks.length === 0) return false;
    return additionalWorks.some((aw: any) => {
      if (!aw) return false;
      const validReason =
        (aw.reason === AdditionalWorkReason.NEWLY_ASSIGNED && Boolean(aw.assignedByUserId)) ||
        aw.reason === AdditionalWorkReason.OPERATIONAL_INCIDENT;
      if (!validReason) return false;
      const validOutcome =
        aw.outcome === CommitmentOutcome.COMPLETED ||
        aw.outcome === CommitmentOutcome.PARTIALLY_COMPLETED;
      if (!validOutcome) return false;
      return (
        Array.isArray(aw.evidences) &&
        aw.evidences.some((ev: any) => String(ev?.stage || '') === 'AFTER')
      );
    });
  }

  /**
   * Menghitung jumlah hari sebelumnya pada rantai `chainRootId` di mana komitmen pagi ini
   * belum selesai penuh pada hari yang memiliki Pekerjaan Tambahan darurat / penugasan atasan berbukti.
   */
  private async countPriorDisplacedGraceDaysOnChain(
    userId: string,
    chainRootId: string | null | undefined,
    currentWorkDateStr: string,
    txOrPrisma: any = this.prisma,
  ): Promise<number> {
    if (!chainRootId || !txOrPrisma?.commitment?.findMany) return 0;
    const priorRows = await txOrPrisma.commitment.findMany({
      where: {
        chainRootId,
        outcome: {
          in: [CommitmentOutcome.NOT_COMPLETED, CommitmentOutcome.PARTIALLY_COMPLETED],
        },
        dailyRecord: {
          userId,
          workDate: { lt: new Date(currentWorkDateStr) },
        },
      },
      include: {
        dailyRecord: {
          select: {
            workDate: true,
            additionalWorks: {
              select: {
                reason: true,
                assignedByUserId: true,
                outcome: true,
                evidences: { select: { stage: true } },
              },
            },
          },
        },
      },
    });
    const gracedDates = new Set<string>();
    for (const row of priorRows || []) {
      if (!row?.dailyRecord?.workDate) continue;
      if (this.hasQualifyingDisplacingAdditionalWork(row.dailyRecord.additionalWorks || [])) {
        gracedDates.add(toIsoDate(row.dailyRecord.workDate));
      }
    }
    return gracedDates.size;
  }

  computeTaskOutputPoints(params: {
    outcome: CommitmentOutcome | null | undefined;
    finalWeight: WorkWeight;
    priorityLevel: TaskPriorityLevel;
    carryOverDaysCount: number;
    reason?: AdditionalWorkReason | null;
    hasActiveBlockerForPriorityGrace: boolean;
    priorityGraceDays?: number;
    priorApprovedChainBasePoints: number;
    priorPartialCountOnChain: number;
    blockerBaseAlreadyEarned: number;
    isOvertimeClaim: boolean;
    isHolidayWorkClaim: boolean;
    pointCfg: PointSystemPolicyConfig;
  }): TaskOutputPointComputation {
    const { pointCfg, finalWeight } = params;
    const totalMax = Number(pointCfg.basePoints?.[finalWeight] ?? 10);
    const installments = pointCfg.partialInstallments?.[finalWeight] ?? [3, 3];

    if (
      params.outcome !== CommitmentOutcome.COMPLETED &&
      params.outcome !== CommitmentOutcome.PARTIALLY_COMPLETED
    ) {
      return {
        baseSourceType: PointSourceType.OUTPUT_BASE,
        basePointsDelta: 0,
        priorityBonusPoints: 0,
        overtimeBonusPoints: 0,
        holidayBonusPoints: 0,
        finalWeight,
      };
    }

    let baseSourceType: PointSourceType = PointSourceType.OUTPUT_BASE;
    let rawDelta = 0;

    if (params.outcome === CommitmentOutcome.COMPLETED) {
      baseSourceType = PointSourceType.OUTPUT_BASE;
      // K-03A: Total rantai tugas selalu tepat sebesar bobot final (bisa negatif kecil bila hari sebelumnya terlanjur cair > bobot revisi)
      rawDelta = totalMax - params.priorApprovedChainBasePoints;
    } else {
      baseSourceType = PointSourceType.OUTPUT_PARTIAL;
      const scheduled =
        params.priorPartialCountOnChain === 0
          ? Number(installments[0] ?? 0)
          : params.priorPartialCountOnChain === 1
            ? Number(installments[1] ?? 0)
            : 0;
      const remainingCap = Math.max(0, totalMax - params.priorApprovedChainBasePoints);
      rawDelta = Math.min(scheduled, remainingCap);
    }

    // K-07: Anti-poin dasar dobel dengan tiket Blocker yang sama (ambil nilai dasar tertinggi)
    let adjustedBaseDelta = rawDelta;
    if (params.blockerBaseAlreadyEarned > 0 && rawDelta > 0) {
      const projectedChainTotal = params.priorApprovedChainBasePoints + rawDelta;
      const maxAllowedExtra = Math.max(
        0,
        projectedChainTotal - Math.max(params.priorApprovedChainBasePoints, params.blockerBaseAlreadyEarned),
      );
      adjustedBaseDelta = Math.min(rawDelta, maxAllowedExtra);
    }

    // Bonus Prioritas Tinggi (K-02): hanya saat COMPLETED, bukan alasan terlewat catat pagi, memenuhi batas hari
    let priorityBonusPoints = 0;
    const isMissedReason = Boolean(params.reason && MISSED_MORNING_REASONS.has(params.reason));
    if (
      params.outcome === CommitmentOutcome.COMPLETED &&
      params.priorityLevel === TaskPriorityLevel.HIGH &&
      !isMissedReason
    ) {
      const isHeavy =
        finalWeight === WorkWeight.HIGH || finalWeight === WorkWeight.VERY_HIGH;
      const graceDays = Math.max(0, Number(params.priorityGraceDays || 0));
      const meetsTimeline = isHeavy
        ? params.carryOverDaysCount <= 1 + graceDays || params.hasActiveBlockerForPriorityGrace
        : params.carryOverDaysCount <= 0 + graceDays || params.hasActiveBlockerForPriorityGrace;

      if (meetsTimeline) {
        priorityBonusPoints = isHeavy
          ? Number(pointCfg.priorityBonusHighVeryHigh ?? 10)
          : Number(pointCfg.priorityBonusLowMedium ?? 5);
      }
    }

    // K-07 & K-02: Tambahan waktu (+5) berdiri sendiri di atas poin dasar dan tidak terhapus oleh anti-dobel Blocker
    const overtimeBonusPoints =
      params.isOvertimeClaim && !isMissedReason
        ? Number(pointCfg.overtimeBonusPoints ?? 5)
        : 0;
    const holidayBonusPoints =
      params.isHolidayWorkClaim && !isMissedReason
        ? Number(pointCfg.holidayWorkBonusPoints ?? 5)
        : 0;

    return {
      baseSourceType,
      basePointsDelta: adjustedBaseDelta,
      priorityBonusPoints,
      overtimeBonusPoints,
      holidayBonusPoints,
      finalWeight,
    };
  }

  private async getPriorApprovedChainOutput(
    userId: string,
    chainRootId: string | null | undefined,
    excludeSourceEntityId: string,
    txOrPrisma: any = this.prisma,
    includePending = false,
  ): Promise<{ priorBasePoints: number; priorPartialCount: number }> {
    if (!chainRootId || !txOrPrisma?.pointLedgerEntry?.findMany) {
      return { priorBasePoints: 0, priorPartialCount: 0 };
    }
    const allowedStatuses = includePending
      ? [PointLedgerStatus.APPROVED, PointLedgerStatus.PENDING_MANAGER_REVIEW]
      : [PointLedgerStatus.APPROVED];
    const entries = await txOrPrisma.pointLedgerEntry.findMany({
      where: {
        userId,
        chainRootId,
        status: { in: allowedStatuses },
        sourceType: {
          in: [PointSourceType.OUTPUT_BASE, PointSourceType.OUTPUT_PARTIAL],
        },
        sourceEntityId: { not: excludeSourceEntityId },
      },
      select: { id: true, sourceType: true, pointsDelta: true },
    });
    let priorBasePoints = 0;
    let priorPartialCount = 0;
    const baseEntryIds: string[] = [];
    for (const e of entries || []) {
      priorBasePoints += Number(e.pointsDelta || 0);
      if (e?.id) baseEntryIds.push(e.id);
      if (e.sourceType === PointSourceType.OUTPUT_PARTIAL && Number(e.pointsDelta || 0) > 0) {
        priorPartialCount += 1;
      }
    }
    if (baseEntryIds.length > 0 && txOrPrisma?.pointLedgerEntry?.findMany) {
      const reversals = await txOrPrisma.pointLedgerEntry.findMany({
        where: {
          userId,
          reversedEntryId: { in: baseEntryIds },
          status: PointLedgerStatus.APPROVED,
          sourceType: PointSourceType.CORRECTION_REVERSAL,
        },
        select: { pointsDelta: true },
      });
      for (const rev of reversals || []) {
        priorBasePoints += Number(rev.pointsDelta || 0);
      }
    }
    return { priorBasePoints: Math.max(0, priorBasePoints), priorPartialCount };
  }

  private async findUserResolvingTaskEntityIds(
    userId: string,
    blockerId: string,
    txOrPrisma: any = this.prisma,
  ): Promise<Set<string>> {
    const entityIds = new Set<string>();
    if (!userId || !blockerId) return entityIds;

    if (txOrPrisma?.additionalWork?.findMany) {
      const aws = await txOrPrisma.additionalWork.findMany({
        where: {
          linkedBlockerId: blockerId,
          dailyRecord: { userId },
        },
        select: { id: true },
      });
      for (const aw of aws || []) {
        if (aw?.id) entityIds.add(aw.id);
      }
    }

    if (txOrPrisma?.overtimeReport?.findMany) {
      const ots = await txOrPrisma.overtimeReport.findMany({
        where: {
          userId,
          linkedBlockerId: blockerId,
        },
        select: { id: true },
      });
      for (const ot of ots || []) {
        if (ot?.id) entityIds.add(ot.id);
      }
    }

    if (txOrPrisma?.dailyAccountabilityRecord?.findMany) {
      const records = await txOrPrisma.dailyAccountabilityRecord.findMany({
        where: { userId },
        select: {
          orgContextSnapshot: true,
          commitments: { select: { id: true, sequenceNo: true } },
        },
      });
      for (const r of records || []) {
        const cmtMeta = (r?.orgContextSnapshot as any)?.commitmentMeta || {};
        for (const c of r?.commitments || []) {
          if (cmtMeta[String(c.sequenceNo)]?.resolvingBlockerId === blockerId) {
            entityIds.add(c.id);
          }
        }
      }
    }

    return entityIds;
  }

  private async getBlockerBasePointsEarnedByUser(
    userId: string,
    blockerId: string | null | undefined,
    txOrPrisma: any = this.prisma,
    options?: { excludeEntityId?: string; crossDivBonus?: number },
  ): Promise<number> {
    if (!blockerId || !txOrPrisma?.pointLedgerEntry?.findMany) return 0;
    const crossDivBonus = Number(options?.crossDivBonus ?? 5);

    const blockerEntries = await txOrPrisma.pointLedgerEntry.findMany({
      where: {
        userId,
        sourceEntityType: 'blocker_tickets',
        sourceEntityId: blockerId,
        status: PointLedgerStatus.APPROVED,
        sourceType: {
          in: [PointSourceType.BLOCKER_PIC, PointSourceType.BLOCKER_SUPPORT],
        },
      },
      select: { pointsDelta: true, reasonCategory: true },
    });
    let total = 0;
    for (const e of blockerEntries || []) {
      const delta = Math.max(0, Number(e.pointsDelta || 0));
      if (e.reasonCategory === 'BLOCKER_SUPPORT_RESOLVE_CROSS_DIV') {
        total += Math.max(0, delta - crossDivBonus);
      } else {
        total += delta;
      }
    }

    // Tambahkan poin dasar dari tugas harian/lembur lain milik user yang mengerjakan blockerId yang sama
    const resolvingIds = await this.findUserResolvingTaskEntityIds(userId, blockerId, txOrPrisma);
    if (options?.excludeEntityId) {
      resolvingIds.delete(options.excludeEntityId);
    }
    if (resolvingIds.size > 0) {
      const taskEntries = await txOrPrisma.pointLedgerEntry.findMany({
        where: {
          userId,
          sourceEntityId: { in: Array.from(resolvingIds) },
          status: PointLedgerStatus.APPROVED,
          sourceType: {
            in: [PointSourceType.OUTPUT_BASE, PointSourceType.OUTPUT_PARTIAL],
          },
        },
        select: { id: true, pointsDelta: true },
      });
      const taskEntryIds: string[] = [];
      for (const e of taskEntries || []) {
        total += Math.max(0, Number(e.pointsDelta || 0));
        if (e?.id) taskEntryIds.push(e.id);
      }
      if (taskEntryIds.length > 0) {
        const revs = await txOrPrisma.pointLedgerEntry.findMany({
          where: {
            userId,
            reversedEntryId: { in: taskEntryIds },
            status: PointLedgerStatus.APPROVED,
            sourceType: PointSourceType.CORRECTION_REVERSAL,
          },
          select: { pointsDelta: true },
        });
        for (const r of revs || []) {
          total += Number(r.pointsDelta || 0);
        }
      }
    }

    return Math.max(0, total);
  }

  private async getTaskBasePointsEarnedForBlocker(
    userId: string,
    blockerId: string,
    txOrPrisma: any = this.prisma,
  ): Promise<number> {
    if (!txOrPrisma?.pointLedgerEntry?.findMany) return 0;

    const linkedEntityIds = await this.findUserResolvingTaskEntityIds(
      userId,
      blockerId,
      txOrPrisma,
    );
    if (linkedEntityIds.size === 0) return 0;

    const entries = await txOrPrisma.pointLedgerEntry.findMany({
      where: {
        userId,
        sourceEntityId: { in: Array.from(linkedEntityIds) },
        status: PointLedgerStatus.APPROVED,
        sourceType: {
          in: [PointSourceType.OUTPUT_BASE, PointSourceType.OUTPUT_PARTIAL],
        },
      },
      select: { id: true, pointsDelta: true },
    });
    let total = 0;
    const entryIds: string[] = [];
    for (const e of entries || []) {
      total += Math.max(0, Number(e.pointsDelta || 0));
      if (e?.id) entryIds.push(e.id);
    }
    if (entryIds.length > 0) {
      const revs = await txOrPrisma.pointLedgerEntry.findMany({
        where: {
          userId,
          reversedEntryId: { in: entryIds },
          status: PointLedgerStatus.APPROVED,
          sourceType: PointSourceType.CORRECTION_REVERSAL,
        },
        select: { pointsDelta: true },
      });
      for (const r of revs || []) {
        total += Number(r.pointsDelta || 0);
      }
    }
    return Math.max(0, total);
  }

  private async isBlockerIdActive(
    blockerId: string | null | undefined,
    txOrPrisma: any = this.prisma,
  ): Promise<boolean> {
    if (!blockerId || !txOrPrisma?.blockerTicket?.findUnique) return false;
    const blk = await txOrPrisma.blockerTicket.findUnique({
      where: { id: blockerId },
      select: { status: true },
    });
    return Boolean(blk && ACTIVE_BLOCKER_STATUSES.has(String(blk.status)));
  }

  private resolveCommitmentBlockerContext(
    commitment: any,
    cmtMeta: Record<string, any>,
  ): {
    resolvingBlockerId: string | null;
    effectiveHinderedId: string | null;
    projectCode: string | null;
  } {
    const meta = cmtMeta?.[String(commitment?.sequenceNo)] || {};
    const resolvingBlockerId = meta.resolvingBlockerId || null;
    const morningHinderedId = meta.linkedBlockerId || commitment?.blockers?.[0]?.id || null;
    const effectiveHinderedId = meta.eodHindranceUpdated
      ? meta.eodHinderedByBlockerId || null
      : morningHinderedId;
    return {
      resolvingBlockerId,
      effectiveHinderedId,
      projectCode: meta.projectCode || null,
    };
  }

  private resolveAdditionalWorkBlockerContext(
    aw: any,
    awMeta: Record<string, any>,
  ): {
    resolvingBlockerId: string | null;
    effectiveHinderedId: string | null;
    projectCode: string | null;
  } {
    const meta = awMeta?.[String(aw?.id)] || {};
    return {
      resolvingBlockerId: aw?.linkedBlockerId || meta.linkedBlockerId || null,
      effectiveHinderedId: meta.eodHinderedByBlockerId || null,
      projectCode: meta.projectCode || null,
    };
  }

  private async isUserOnApprovedLeaveOrExemption(
    userId: string,
    workDate: Date,
    txOrPrisma: any = this.prisma,
  ): Promise<boolean> {
    if (txOrPrisma?.leaveRequest?.findFirst) {
      const leave = await txOrPrisma.leaveRequest.findFirst({
        where: {
          userId,
          status: LeaveStatus.APPROVED,
          startDate: { lte: workDate },
          endDate: { gte: workDate },
        },
        select: { id: true },
      });
      if (leave) return true;
    }
    if (txOrPrisma?.boundedExemption?.findFirst) {
      const ex = await txOrPrisma.boundedExemption.findFirst({
        where: {
          userId,
          startDate: { lte: workDate },
          OR: [{ endDate: null }, { endDate: { gte: workDate } }],
        },
        select: { id: true },
      });
      if (ex) return true;
    }
    return false;
  }

  /**
   * Resolusi penerima review poin harian sesuai DEC-014 & K-06:
   * Atasan Langsung -> bila cuti resmi, cari Reviewer Sementara aktif divisi -> naik vertikal Head -> CEO.
   */
  async resolvePointReviewerUserIds(
    employeeUserId: string,
    workDate: Date,
    txOrPrisma: any = this.prisma,
  ): Promise<string[]> {
    const recipients = new Set<string>();
    const org = txOrPrisma?.organizationalAssignment?.findFirst
      ? await txOrPrisma.organizationalAssignment.findFirst({
          where: {
            userId: employeeUserId,
            effectiveDate: { lte: workDate },
            OR: [{ endDate: null }, { endDate: { gte: workDate } }],
          },
          orderBy: { effectiveDate: 'desc' },
          select: { directManagerId: true, function: true },
        })
      : null;

    if (org?.directManagerId && org.directManagerId !== employeeUserId) {
      const mgrOnLeave = await this.isUserOnApprovedLeaveOrExemption(
        org.directManagerId,
        workDate,
        txOrPrisma,
      );
      if (!mgrOnLeave) {
        recipients.add(org.directManagerId);
        return Array.from(recipients);
      }
    }

    // Atasan cuti / belum diatur -> cek Reviewer Sementara aktif divisi
    if (org?.function && txOrPrisma?.temporaryReviewerAssignment?.findMany) {
      const delegations = await txOrPrisma.temporaryReviewerAssignment.findMany({
        where: {
          targetFunction: org.function,
          effectiveDate: { lte: workDate },
          expiryDate: { gte: workDate },
        },
        select: { delegateUserId: true },
      });
      for (const d of delegations || []) {
        if (d?.delegateUserId && d.delegateUserId !== employeeUserId) {
          const delOnLeave = await this.isUserOnApprovedLeaveOrExemption(
            d.delegateUserId,
            workDate,
            txOrPrisma,
          );
          if (!delOnLeave) recipients.add(d.delegateUserId);
        }
      }
      if (recipients.size > 0) return Array.from(recipients);
    }

    // Naik vertikal N+2 -> Head -> CEO
    let cursor = org?.directManagerId || null;
    const visited = new Set<string>([employeeUserId]);
    let depth = 0;
    while (cursor && !visited.has(cursor) && depth < 5) {
      visited.add(cursor);
      depth += 1;
      const upper = txOrPrisma?.organizationalAssignment?.findFirst
        ? await txOrPrisma.organizationalAssignment.findFirst({
            where: {
              userId: cursor,
              effectiveDate: { lte: workDate },
              OR: [{ endDate: null }, { endDate: { gte: workDate } }],
            },
            orderBy: { effectiveDate: 'desc' },
            select: { directManagerId: true },
          })
        : null;
      const nextMgr = upper?.directManagerId || null;
      if (nextMgr && !visited.has(nextMgr)) {
        const onLeave = await this.isUserOnApprovedLeaveOrExemption(nextMgr, workDate, txOrPrisma);
        if (!onLeave) {
          recipients.add(nextMgr);
          return Array.from(recipients);
        }
      }
      cursor = nextMgr;
    }

    if (txOrPrisma?.organizationalAssignment?.findMany) {
      const ceos = await txOrPrisma.organizationalAssignment.findMany({
        where: {
          role: CanonicalRole.CEO_MANAGEMENT,
          effectiveDate: { lte: workDate },
          OR: [{ endDate: null }, { endDate: { gte: workDate } }],
          user: { status: UserStatus.ACTIVE },
        },
        select: { userId: true },
      });
      for (const c of ceos || []) {
        if (c?.userId && c.userId !== employeeUserId) recipients.add(c.userId);
      }
    }

    return Array.from(recipients);
  }

  private async resolveIntegrityAlertNotificationRecipients(
    txOrPrisma: any,
    subjectUserId: string,
    workDate: Date,
    alertType: IntegrityAlertType,
    detailPayload: Record<string, any>,
  ): Promise<{ subjectName: string; recipientIds: string[] }> {
    const recipientSet = new Set<string>();
    let subjectName = 'Karyawan';
    let subjectFn: CanonicalFunction | null = null;
    let subjectRole: CanonicalRole | null = null;

    try {
      if (txOrPrisma?.organizationalAssignment?.findFirst) {
        const subjectOrg = await txOrPrisma.organizationalAssignment.findFirst({
          where: {
            userId: subjectUserId,
            effectiveDate: { lte: workDate },
            OR: [{ endDate: null }, { endDate: { gte: workDate } }],
          },
          orderBy: { effectiveDate: 'desc' },
          select: {
            function: true,
            role: true,
            user: { select: { fullName: true } },
          },
        });
        subjectFn = subjectOrg?.function || null;
        subjectRole = subjectOrg?.role || null;
        if (subjectOrg?.user?.fullName) subjectName = subjectOrg.user.fullName;
      }

      if (subjectFn && subjectRole !== CanonicalRole.HEAD && txOrPrisma?.organizationalAssignment?.findMany) {
        const heads = await txOrPrisma.organizationalAssignment.findMany({
          where: {
            function: subjectFn,
            role: CanonicalRole.HEAD,
            effectiveDate: { lte: workDate },
            OR: [{ endDate: null }, { endDate: { gte: workDate } }],
            user: { status: UserStatus.ACTIVE },
          },
          select: { userId: true },
        });
        for (const h of heads || []) {
          if (h?.userId && h.userId !== subjectUserId) recipientSet.add(h.userId);
        }
      }

      if (recipientSet.size === 0) {
        const fallbackReviewers = await this.resolvePointReviewerUserIds(
          subjectUserId,
          workDate,
          txOrPrisma,
        );
        for (const rid of fallbackReviewers || []) {
          if (rid && rid !== subjectUserId) recipientSet.add(rid);
        }
      }

      const shouldNotifyHrga =
        alertType === IntegrityAlertType.SUPPORT_PAIR_4X ||
        (alertType === IntegrityAlertType.CANCELLED_AFTER_PARTIAL_3X &&
          Number(detailPayload?.monthlyOccurrenceCount || 0) >= 3);

      if (shouldNotifyHrga && txOrPrisma?.organizationalAssignment?.findMany) {
        const hrgas = await txOrPrisma.organizationalAssignment.findMany({
          where: {
            role: CanonicalRole.HRGA,
            effectiveDate: { lte: workDate },
            OR: [{ endDate: null }, { endDate: { gte: workDate } }],
            user: { status: UserStatus.ACTIVE },
          },
          select: { userId: true },
        });
        for (const h of hrgas || []) {
          if (h?.userId && h.userId !== subjectUserId) recipientSet.add(h.userId);
        }
      }
    } catch {
      // Jangan menggagalkan pembuatan peringatan bila resolusi penerima mengalami kendala sementara
    }

    return { subjectName, recipientIds: Array.from(recipientSet) };
  }

  private async createIntegrityAlertIdempotent(
    txOrPrisma: any,
    params: {
      subjectUserId: string;
      workDateStr: string;
      alertType: IntegrityAlertType;
      relatedEntityType: string;
      relatedEntityId: string;
      idempotencyKey: string;
      summaryTitle: string;
      detailPayload: Record<string, any>;
    },
  ) {
    if (!txOrPrisma?.pointIntegrityAlert?.create) return null;
    if (txOrPrisma.pointIntegrityAlert.findUnique) {
      const exists = await txOrPrisma.pointIntegrityAlert.findUnique({
        where: { idempotencyKey: params.idempotencyKey },
      });
      if (exists) return exists;
    }
    try {
      const created = await txOrPrisma.pointIntegrityAlert.create({
        data: {
          subjectUserId: params.subjectUserId,
          workDate: new Date(params.workDateStr),
          periodMonth: params.workDateStr.slice(0, 7),
          alertType: params.alertType,
          status: IntegrityAlertStatus.OPEN,
          relatedEntityType: params.relatedEntityType,
          relatedEntityId: params.relatedEntityId,
          idempotencyKey: params.idempotencyKey,
          summaryTitle: params.summaryTitle.slice(0, 200),
          detailPayload: params.detailPayload,
        },
      });

      // Kirim notifikasi lonceng otomatis ke Head Divisi terkait (dan HRGA untuk kasus berulang lintas tim)
      if (created?.id && txOrPrisma?.notification?.create) {
        const workDate = new Date(params.workDateStr);
        const { subjectName, recipientIds } =
          await this.resolveIntegrityAlertNotificationRecipients(
            txOrPrisma,
            params.subjectUserId,
            workDate,
            params.alertType,
            params.detailPayload || {},
          );
        const now = this.clockService.now();
        const title = `Peringatan & Sorotan Poin: ${subjectName}`.slice(0, 200);
        const message = `${params.summaryTitle} (Tanggal kerja ${params.workDateStr}). Peringatan ini belum memotong poin; silakan tinjau pada tab Peringatan & Sorotan di Pemeriksaan Poin Tim.`;
        for (const recipientUserId of recipientIds) {
          try {
            await txOrPrisma.notification.create({
              data: {
                recipientUserId,
                triggerType: 'POINT_INTEGRITY_ALERT_CREATED',
                channel: NotificationChannel.IN_APP_CENTER,
                title,
                message,
                actionUrl: '/points/reviews?tab=alerts',
                relatedEntityType: 'point_integrity_alerts',
                relatedEntityId: created.id,
                status: NotificationStatus.SENT,
                sentAt: now,
              },
            });
          } catch {
            // Abaikan kegagalan per penerima agar tidak memblokir penyimpanan Evaluasi Sore
          }
        }
      }

      return created;
    } catch (err: any) {
      if (err?.code === 'P2002') return null;
      throw err;
    }
  }

  /**
   * K-03A: Memeriksa apakah rantai tugas Carry-Over pada `chainRootId` yang sama
   * sudah memiliki bobot yang disahkan (oleh atasan maupun sah otomatis AI) di hari sebelumnya.
   * Bila sudah ada, hari lanjutan tidak perlu memanggil AI ulang.
   */
  private async findPriorSettledWeightOnChain(
    userId: string,
    chainRootId: string | null | undefined,
    excludeId: string,
    currentWorkDateStr: string,
    txOrPrisma: any = this.prisma,
  ): Promise<{ weight: WorkWeight; entityId: string } | null> {
    if (!chainRootId) return null;
    const settledStatuses = [PointApprovalStatus.APPROVED, PointApprovalStatus.REVISED];

    if (txOrPrisma?.commitment?.findFirst) {
      const priorC = await txOrPrisma.commitment.findFirst({
        where: {
          chainRootId,
          id: { not: excludeId },
          weightApprovalStatus: { in: settledStatuses },
          dailyRecord: {
            userId,
            workDate: { lt: new Date(currentWorkDateStr) },
          },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, weight: true, approvedWeight: true },
      });
      if (priorC) {
        return {
          weight: (priorC.approvedWeight || priorC.weight || WorkWeight.MEDIUM) as WorkWeight,
          entityId: priorC.id,
        };
      }
    }

    if (txOrPrisma?.additionalWork?.findFirst) {
      const priorAw = await txOrPrisma.additionalWork.findFirst({
        where: {
          chainRootId,
          id: { not: excludeId },
          weightApprovalStatus: { in: settledStatuses },
          dailyRecord: {
            userId,
            workDate: { lt: new Date(currentWorkDateStr) },
          },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, weight: true, approvedWeight: true },
      });
      if (priorAw) {
        return {
          weight: (priorAw.approvedWeight || priorAw.weight || WorkWeight.MEDIUM) as WorkWeight,
          entityId: priorAw.id,
        };
      }
    }

    return null;
  }

  /**
   * Titik masuk utama saat karyawan mengirim Evaluasi Sore (EOD Outcome):
   * 1. Mencatat Bonus Disiplin Harian (+2) bila tepat waktu (termasuk pengecualian lembur/insiden kritis).
   * 2. Deteksi pola anomali bobot (LOW_TASK_SPLITTING, ABNORMAL_HEAVY_RATIO) sebelum keputusan approval.
   * 3. Evaluasi AI (Mode 2 AI atau Mode 1 Shadow AI) secara paralel di luar transaksi DB.
   * 4. Mencatat entri `PENDING_MANAGER_REVIEW` atau sah otomatis `APPROVED` (khusus Mode 2 AI bila 0 pemicu).
   * 5. Menghitung Pengurangan #2 (Carry-Over berulang tanpa Blocker aktif) & peringatan HIDDEN_RISK / pembatalan.
   * 6. Mengirim tepat 1 notifikasi gabungan ke atasan peninjau (K-01) HANYA bila masih ada item pending.
   */
  async processEodSubmissionPoints(dailyRecordId: string) {
    if (!(this.prisma as any).dailyAccountabilityRecord?.findUnique) return null;
    const record: any = await this.prisma.dailyAccountabilityRecord.findUnique({
      where: { id: dailyRecordId },
      include: {
        user: { select: { id: true, fullName: true } },
        commitments: {
          orderBy: { sequenceNo: 'asc' },
          include: {
            blockers: { select: { id: true, status: true, severity: true } },
          },
        },
        additionalWorks: {
          orderBy: { createdAt: 'asc' },
          include: {
            linkedBlocker: { select: { id: true, status: true, severity: true } },
            evidences: { select: { stage: true } },
          },
        },
      },
    });

    if (!record || !record.eodSubmittedAt) return null;

    const workDateStr = toIsoDate(record.workDate);
    const pointCfg = await this.resolvePointPolicy(new Date(workDateStr));
    if (this.isBeforeEffectiveStartDate(workDateStr, pointCfg)) {
      return { skippedBeforeEffectiveDate: true };
    }

    const snap = (record.orgContextSnapshot as any) || {};
    const cmtMeta = snap.commitmentMeta || {};
    const awMeta = snap.additionalWorkMeta || {};
    const commitments: any[] = record.commitments || [];
    const additionalWorks: any[] = record.additionalWorks || [];
    const employeeDivision = (snap.function || CanonicalFunction.Engineering) as CanonicalFunction;
    const employeeRoleTitle: string | null = snap.jobTitle || null;
    const validationMode = pointCfg.validationMode || 'MODE_1_MANUAL';
    const isMode2Ai = validationMode === 'MODE_2_AI';
    const isShadowAi = validationMode === 'MODE_1_SHADOW_AI';
    const shouldRunAi = (isMode2Ai || isShadowAi) && Boolean(this.aiWeightService);
    const now = this.clockService.now();

    // 1. Sumber C — Disiplin Harian (+2) khusus hari kerja biasa dengan minimal 1 tugas aktif (dengan pengecualian lembur / Perbaikan Error Kritis)
    const holidayRow = (this.prisma as any).companyHoliday?.findFirst
      ? await (this.prisma as any).companyHoliday.findFirst({
          where: { holidayDate: new Date(workDateStr) },
          select: { holidayName: true, expectedWorkOverride: true },
        })
      : null;
    const dayCtx = resolveCalendarDayContext({
      dateStr: workDateStr,
      holiday: holidayRow,
    });
    const isRegularWorkday = dayCtx.dayCategory === 'REGULAR_WORKDAY';
    const hasRecordedTaskToday = commitments.length > 0 || additionalWorks.length > 0;

    let disciplineAwarded = false;
    // Disiplin harian (+2) murni untuk check-in pagi tepat waktu + evaluasi sore tepat waktu pada Hari Kerja Normal.
    if (
      isRegularWorkday &&
      hasRecordedTaskToday &&
      record.morningTiming === TimingStatus.ON_TIME &&
      record.eodTiming === TimingStatus.ON_TIME &&
      Number(pointCfg.disciplineOnTimePoints ?? 2) > 0
    ) {
      await this.recordLedgerEntryIdempotent(this.prisma, {
        userId: record.userId,
        workDateStr,
        sourceType: PointSourceType.DISCIPLINE_ONTIME,
        sourceEntityType: 'daily_accountability_records',
        sourceEntityId: record.id,
        idempotencyKey: `discipline-ontime:${record.id}`,
        pointsDelta: Number(pointCfg.disciplineOnTimePoints ?? 2),
        status: PointLedgerStatus.APPROVED,
        reasonCategory: 'DISCIPLINE_ONTIME',
        reasonNote: `Disiplin check-in pagi dan evaluasi sore tepat waktu (${workDateStr}).`,
      });
      disciplineAwarded = true;
    }

    // 1B. Deteksi LOW_TASK_SPLITTING & ABNORMAL_HEAVY_RATIO LEBIH AWAL agar hasilnya dapat menjadi pemicu Mode 2 AI
    const patternAlerts = await this.detectDailyWeightPatternAlerts(
      record,
      commitments,
      additionalWorks,
      workDateStr,
      pointCfg,
    );

    // 1C. Evaluasi AI paralel di luar transaksi DB (Mode 2 AI & Mode 1 Shadow AI) pada taskText final di DB
    const priorSettledWeightByTaskId = new Map<string, { weight: WorkWeight; entityId: string }>();
    const aiEvalByTaskId = new Map<string, EvaluateTaskWeightResult>();

    if (shouldRunAi && this.aiWeightService) {
      const evalJobs: Array<{
        entityType: 'commitments' | 'additional_works';
        entityId: string;
        taskText: string;
        projectCode: string | null;
        employeeWeight: WorkWeight;
        chainRootId: string;
        isCarryOver: boolean;
      }> = [];

      for (const c of commitments) {
        if (
          c.outcome === CommitmentOutcome.COMPLETED ||
          c.outcome === CommitmentOutcome.PARTIALLY_COMPLETED
        ) {
          evalJobs.push({
            entityType: 'commitments',
            entityId: c.id,
            taskText: String(c.taskText || ''),
            projectCode: cmtMeta[String(c.sequenceNo)]?.projectCode || null,
            employeeWeight: (c.approvedWeight || c.weight || WorkWeight.MEDIUM) as WorkWeight,
            chainRootId: c.chainRootId || c.id,
            isCarryOver: Boolean(c.isCarryOver || Number(c.carryOverDaysCount || 0) > 0),
          });
        }
      }

      for (const aw of additionalWorks) {
        if (
          aw.outcome === CommitmentOutcome.COMPLETED ||
          aw.outcome === CommitmentOutcome.PARTIALLY_COMPLETED
        ) {
          evalJobs.push({
            entityType: 'additional_works',
            entityId: aw.id,
            taskText: String(aw.taskText || ''),
            projectCode: awMeta[String(aw.id)]?.projectCode || null,
            employeeWeight: (aw.approvedWeight || aw.weight || WorkWeight.MEDIUM) as WorkWeight,
            chainRootId: aw.chainRootId || aw.id,
            isCarryOver: Boolean(aw.chainRootId && aw.chainRootId !== aw.id),
          });
        }
      }

      // Cek bobot Carry-Over yang sudah disahkan sebelumnya (K-03A) — lewati panggilan AI bila sudah dikunci
      const jobsNeedingAi: typeof evalJobs = [];
      for (const job of evalJobs) {
        if (job.isCarryOver) {
          const settled = await this.findPriorSettledWeightOnChain(
            record.userId,
            job.chainRootId,
            job.entityId,
            workDateStr,
            this.prisma,
          );
          if (settled) {
            priorSettledWeightByTaskId.set(job.entityId, settled);
            continue;
          }
        }
        jobsNeedingAi.push(job);
      }

      if (jobsNeedingAi.length > 0) {
        const results = await Promise.allSettled(
          jobsNeedingAi.map((job) =>
            this.aiWeightService!.evaluateTaskWeight({
              userId: record.userId,
              workDateStr,
              division: employeeDivision,
              jobTitle: employeeRoleTitle,
              taskText: job.taskText,
              projectCode: job.projectCode,
              sourceStage: isShadowAi ? 'EOD_SHADOW_EVALUATION' : 'EOD_FINAL_EVALUATION',
              entityType: job.entityType,
              entityId: job.entityId,
              employeeChosenWeight: job.employeeWeight,
              enforceUserQuota: false,
            }),
          ),
        );
        results.forEach((res, idx) => {
          const job = jobsNeedingAi[idx];
          if (res.status === 'fulfilled' && res.value) {
            aiEvalByTaskId.set(job.entityId, res.value);
          } else {
            aiEvalByTaskId.set(job.entityId, {
              ok: false,
              status: AiEvaluationStatus.FALLBACK_PROVIDER_ERROR,
              message: 'Layanan AI sedang tidak tersedia.',
              fromCache: false,
              latencyMs: 0,
            });
          }
        });
      }
    }

    const evaluateMode2Triggers = (params: {
      taskId: string;
      finalWeight: WorkWeight;
      exceededSelfHighQuota: boolean;
    }): {
      autoApproveWeight: boolean;
      triggers: string[];
      aiResult: EvaluateTaskWeightResult | null;
      priorSettled: { weight: WorkWeight; entityId: string } | null;
    } => {
      const aiResult = aiEvalByTaskId.get(params.taskId) || null;
      const priorSettled = priorSettledWeightByTaskId.get(params.taskId) || null;

      if (!isMode2Ai) {
        return { autoApproveWeight: false, triggers: [], aiResult, priorSettled };
      }

      const triggers: string[] = [];
      if (
        params.finalWeight === WorkWeight.VERY_HIGH &&
        pointCfg.aiRequireReviewOnVeryHigh !== false
      ) {
        triggers.push('VERY_HIGH_REQUIRED');
      }
      if (params.exceededSelfHighQuota) {
        triggers.push('EXCEEDED_SELF_HIGH_QUOTA');
      }
      if (patternAlerts.lowSplittingTaskIds.has(params.taskId)) {
        triggers.push('LOW_TASK_SPLITTING');
      }
      if (
        patternAlerts.heavyRatioTriggered &&
        (params.finalWeight === WorkWeight.HIGH || params.finalWeight === WorkWeight.VERY_HIGH)
      ) {
        triggers.push('ABNORMAL_HEAVY_RATIO');
      }

      if (priorSettled) {
        if (params.finalWeight !== priorSettled.weight) {
          triggers.push('AI_WEIGHT_MISMATCH');
        }
      } else if (!aiResult || !aiResult.ok || !aiResult.recommendedWeight) {
        triggers.push('AI_FALLBACK');
      } else {
        if (aiResult.recommendedWeight !== params.finalWeight) {
          triggers.push('AI_WEIGHT_MISMATCH');
        }
        const threshold = Number(pointCfg.aiConfidenceThreshold ?? 80);
        if (Number(aiResult.confidence ?? 0) < threshold) {
          triggers.push('AI_LOW_CONFIDENCE');
        }
      }

      return {
        autoApproveWeight: triggers.length === 0,
        triggers,
        aiResult,
        priorSettled,
      };
    };

    // 2. Sumber A — Buat entri PENDING_MANAGER_REVIEW atau APPROVED (Mode 2 AI) untuk tugas Selesai/Sebagian
    let pendingTaskCount = 0;
    let pendingTimeClaimCount = 0;
    let autoApprovedTaskCount = 0;
    let carryOverPenaltiesRecorded = 0;
    const hasDisplacingUrgentAwToday = this.hasQualifyingDisplacingAdditionalWork(additionalWorks);

    for (const c of commitments) {
      const { resolvingBlockerId, effectiveHinderedId, projectCode } =
        this.resolveCommitmentBlockerContext(c, cmtMeta);
      const chainRootId = c.chainRootId || c.id;
      const finalWeight: WorkWeight = c.approvedWeight || c.weight || WorkWeight.MEDIUM;

      let hasActiveBlocker = (c.blockers || []).some((b: any) =>
        ACTIVE_BLOCKER_STATUSES.has(String(b.status)),
      );
      if (!hasActiveBlocker && effectiveHinderedId) {
        hasActiveBlocker = await this.isBlockerIdActive(effectiveHinderedId);
      }

      if (
        c.outcome === CommitmentOutcome.COMPLETED ||
        c.outcome === CommitmentOutcome.PARTIALLY_COMPLETED
      ) {
        const [{ priorBasePoints, priorPartialCount }, blockerBase, priorityGraceDays] =
          await Promise.all([
            this.getPriorApprovedChainOutput(record.userId, chainRootId, c.id, this.prisma, true),
            this.getBlockerBasePointsEarnedByUser(record.userId, resolvingBlockerId, this.prisma, {
              excludeEntityId: c.id,
              crossDivBonus: Number(pointCfg.blockerCrossDivisionBonus ?? 5),
            }),
            Number(c.carryOverDaysCount || 0) > 0 && c.priorityLevel === TaskPriorityLevel.HIGH
              ? this.countPriorDisplacedGraceDaysOnChain(
                  record.userId,
                  chainRootId,
                  workDateStr,
                  this.prisma,
                )
              : Promise.resolve(0),
          ]);

        const calc = this.computeTaskOutputPoints({
          outcome: c.outcome,
          finalWeight,
          priorityLevel: c.priorityLevel || TaskPriorityLevel.NORMAL,
          carryOverDaysCount: Number(c.carryOverDaysCount || 0),
          reason: null,
          hasActiveBlockerForPriorityGrace: hasActiveBlocker,
          priorityGraceDays,
          priorApprovedChainBasePoints: priorBasePoints,
          priorPartialCountOnChain: priorPartialCount,
          blockerBaseAlreadyEarned: blockerBase,
          isOvertimeClaim: Boolean(c.isOvertimeClaim),
          isHolidayWorkClaim: Boolean(c.isHolidayWorkClaim),
          pointCfg,
        });

        const cSlotMeta = cmtMeta[String(c.sequenceNo)] || {};
        const mode2Eval = evaluateMode2Triggers({
          taskId: c.id,
          finalWeight,
          exceededSelfHighQuota: Boolean(cSlotMeta.exceededSelfHighQuota),
        });

        if (shouldRunAi && (this.prisma as any).commitment?.update) {
          const okAi = mode2Eval.aiResult?.ok ? mode2Eval.aiResult : null;
          await (this.prisma as any).commitment.update({
            where: { id: c.id },
            data: {
              aiRecommendedWeight:
                okAi?.recommendedWeight ?? mode2Eval.priorSettled?.weight ?? null,
              aiConfidence: okAi?.confidence ?? null,
              aiReason: okAi?.reason ?? null,
              aiReviewTriggers: isMode2Ai ? mode2Eval.triggers : [],
              ...(mode2Eval.autoApproveWeight
                ? {
                    approvedWeight: finalWeight,
                    weightApprovalStatus: PointApprovalStatus.APPROVED,
                    weightAutoApprovedByAi: true,
                    weightReviewedAt: now,
                  }
                : {
                    weightAutoApprovedByAi: false,
                  }),
            },
          });
        }

        const weightLedgerStatus = mode2Eval.autoApproveWeight
          ? PointLedgerStatus.APPROVED
          : PointLedgerStatus.PENDING_MANAGER_REVIEW;

        if (mode2Eval.autoApproveWeight) {
          autoApprovedTaskCount += 1;
        } else {
          pendingTaskCount += 1;
        }

        if (calc.basePointsDelta !== 0) {
          await this.recordLedgerEntryIdempotent(this.prisma, {
            userId: record.userId,
            workDateStr,
            sourceType: calc.baseSourceType,
            sourceEntityType: 'commitments',
            sourceEntityId: c.id,
            chainRootId,
            idempotencyKey: `task-base:commitments:${c.id}`,
            pointsDelta: calc.basePointsDelta,
            status: weightLedgerStatus,
            approvedAt: mode2Eval.autoApproveWeight ? now : null,
            projectCode,
            reasonCategory:
              c.outcome === CommitmentOutcome.COMPLETED ? 'OUTPUT_COMPLETED' : 'OUTPUT_PARTIAL',
            reasonNote: mode2Eval.autoApproveWeight
              ? `Hasil komitmen #${c.sequenceNo} (${getWorkWeightLabel(finalWeight)} — ${c.outcome === CommitmentOutcome.COMPLETED ? 'Selesai' : 'Sebagian'} · Sah Otomatis sesuai acuan AI).`
              : `Hasil komitmen #${c.sequenceNo} (${getWorkWeightLabel(finalWeight)} — ${c.outcome === CommitmentOutcome.COMPLETED ? 'Selesai' : 'Sebagian'}).`,
          });
        }

        if (calc.priorityBonusPoints > 0) {
          await this.recordLedgerEntryIdempotent(this.prisma, {
            userId: record.userId,
            workDateStr,
            sourceType: PointSourceType.PRIORITY_BONUS,
            sourceEntityType: 'commitments',
            sourceEntityId: c.id,
            chainRootId,
            idempotencyKey: `task-priority:commitments:${c.id}`,
            pointsDelta: calc.priorityBonusPoints,
            status: weightLedgerStatus,
            approvedAt: mode2Eval.autoApproveWeight ? now : null,
            projectCode,
            reasonCategory: 'PRIORITY_HIGH_COMPLETED',
            reasonNote: mode2Eval.autoApproveWeight
              ? `Bonus Prioritas Tinggi komitmen #${c.sequenceNo} (${getWorkWeightLabel(finalWeight)} · Sah Otomatis sesuai acuan AI).`
              : `Bonus Prioritas Tinggi komitmen #${c.sequenceNo} (${getWorkWeightLabel(finalWeight)}).`,
          });
        }

        if (calc.overtimeBonusPoints > 0) {
          pendingTimeClaimCount += 1;
          await this.recordLedgerEntryIdempotent(this.prisma, {
            userId: record.userId,
            workDateStr,
            sourceType: PointSourceType.OVERTIME_BONUS,
            sourceEntityType: 'commitments',
            sourceEntityId: c.id,
            chainRootId,
            idempotencyKey: `task-overtime:commitments:${c.id}`,
            pointsDelta: calc.overtimeBonusPoints,
            status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
            projectCode,
            reasonCategory: 'OVERTIME_CLAIM',
            reasonNote: `Klaim Lembur komitmen #${c.sequenceNo}: ${c.overtimeNote || '-'}`,
          });
        } else if (calc.holidayBonusPoints > 0) {
          pendingTimeClaimCount += 1;
          await this.recordLedgerEntryIdempotent(this.prisma, {
            userId: record.userId,
            workDateStr,
            sourceType: PointSourceType.HOLIDAY_WORK_BONUS,
            sourceEntityType: 'commitments',
            sourceEntityId: c.id,
            chainRootId,
            idempotencyKey: `task-holiday:commitments:${c.id}`,
            pointsDelta: calc.holidayBonusPoints,
            status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
            projectCode,
            reasonCategory: 'HOLIDAY_WORK_CLAIM',
            reasonNote: `Klaim Kerja Tanggal Merah komitmen #${c.sequenceNo}: ${c.holidayWorkNote || '-'}`,
          });
        }
      }

      // 3. Pengurangan #2 — Carry-Over Berulang Tanpa Blocker Aktif & Tanpa Pergeseran Tugas Darurat/Atasan (-5 poin / hari)
      const coDays = Number(c.carryOverDaysCount || 0);
      if (
        c.isCarryOver &&
        coDays >= 1 &&
        !hasActiveBlocker &&
        !hasDisplacingUrgentAwToday &&
        (c.outcome === CommitmentOutcome.NOT_COMPLETED ||
          c.outcome === CommitmentOutcome.PARTIALLY_COMPLETED)
      ) {
        const isHeavy =
          finalWeight === WorkWeight.HIGH || finalWeight === WorkWeight.VERY_HIGH;
        const isHighPriority = c.priorityLevel === TaskPriorityLevel.HIGH;

        let shouldPenalizeCarryOver = false;
        if (c.outcome === CommitmentOutcome.NOT_COMPLETED) {
          shouldPenalizeCarryOver = isHighPriority ? coDays >= 1 : coDays >= 2;
        } else if (c.outcome === CommitmentOutcome.PARTIALLY_COMPLETED) {
          shouldPenalizeCarryOver = isHeavy ? coDays >= 3 : coDays >= 2;
        }

        if (shouldPenalizeCarryOver) {
          const penaltyAmt = Math.abs(Number(pointCfg.penaltyCarryOverPerDay ?? 5));
          await this.recordLedgerEntryIdempotent(this.prisma, {
            userId: record.userId,
            workDateStr,
            sourceType: PointSourceType.PENALTY_CARRYOVER,
            sourceEntityType: 'commitments',
            sourceEntityId: c.id,
            chainRootId,
            idempotencyKey: `penalty-carryover:${c.id}`,
            pointsDelta: -penaltyAmt,
            status: PointLedgerStatus.APPROVED,
            projectCode,
            reasonCategory: 'CARRYOVER_WITHOUT_BLOCKER',
            reasonNote: `Tugas berlanjut Hari ke-${coDays} (${c.outcome === CommitmentOutcome.NOT_COMPLETED ? 'Belum Selesai' : 'Sebagian'}) tanpa tiket Blocker aktif.`,
          });
          carryOverPenaltiesRecorded += 1;
        }
      }

      // 4A. Deteksi Otomatis Peringatan HIDDEN_RISK (Hanya peringatan, tidak memotong otomatis)
      await this.detectHiddenRiskAlert(record, c, chainRootId, effectiveHinderedId, workDateStr);

      // 4B. Deteksi Pembatalan Pasca-Sebagian (>= 3x/bulan)
      if (
        c.outcome === CommitmentOutcome.CANCELLED ||
        c.continuation === ContinuationStatus.DO_NOT_CONTINUE
      ) {
        await this.detectCancelledAfterPartialAlert(
          record.userId,
          'commitments',
          c.id,
          chainRootId,
          workDateStr,
        );
      }
    }

    // Pekerjaan Tambahan
    for (const aw of additionalWorks) {
      const { resolvingBlockerId, effectiveHinderedId, projectCode } =
        this.resolveAdditionalWorkBlockerContext(aw, awMeta);
      const chainRootId = aw.chainRootId || aw.id;
      const finalWeight: WorkWeight = aw.approvedWeight || aw.weight || WorkWeight.MEDIUM;
      const hasActiveBlocker = effectiveHinderedId
        ? await this.isBlockerIdActive(effectiveHinderedId)
        : false;

      if (
        aw.outcome === CommitmentOutcome.COMPLETED ||
        aw.outcome === CommitmentOutcome.PARTIALLY_COMPLETED
      ) {
        const [{ priorBasePoints, priorPartialCount }, blockerBase] = await Promise.all([
          this.getPriorApprovedChainOutput(record.userId, chainRootId, aw.id, this.prisma, true),
          this.getBlockerBasePointsEarnedByUser(record.userId, resolvingBlockerId, this.prisma, {
            excludeEntityId: aw.id,
            crossDivBonus: Number(pointCfg.blockerCrossDivisionBonus ?? 5),
          }),
        ]);

        const calc = this.computeTaskOutputPoints({
          outcome: aw.outcome,
          finalWeight,
          priorityLevel: aw.priorityLevel || TaskPriorityLevel.NORMAL,
          carryOverDaysCount: 0,
          reason: aw.reason,
          hasActiveBlockerForPriorityGrace: hasActiveBlocker,
          priorApprovedChainBasePoints: priorBasePoints,
          priorPartialCountOnChain: priorPartialCount,
          blockerBaseAlreadyEarned: blockerBase,
          isOvertimeClaim: Boolean(aw.isOvertimeClaim),
          isHolidayWorkClaim: Boolean(aw.isHolidayWorkClaim),
          pointCfg,
        });

        const awSlotMeta = awMeta[String(aw.id)] || {};
        const mode2Eval = evaluateMode2Triggers({
          taskId: aw.id,
          finalWeight,
          exceededSelfHighQuota: Boolean(awSlotMeta.exceededSelfHighQuota),
        });

        if (shouldRunAi && (this.prisma as any).additionalWork?.update) {
          const okAi = mode2Eval.aiResult?.ok ? mode2Eval.aiResult : null;
          await (this.prisma as any).additionalWork.update({
            where: { id: aw.id },
            data: {
              aiRecommendedWeight:
                okAi?.recommendedWeight ?? mode2Eval.priorSettled?.weight ?? null,
              aiConfidence: okAi?.confidence ?? null,
              aiReason: okAi?.reason ?? null,
              aiReviewTriggers: isMode2Ai ? mode2Eval.triggers : [],
              ...(mode2Eval.autoApproveWeight
                ? {
                    approvedWeight: finalWeight,
                    weightApprovalStatus: PointApprovalStatus.APPROVED,
                    weightAutoApprovedByAi: true,
                    weightReviewedAt: now,
                  }
                : {
                    weightAutoApprovedByAi: false,
                  }),
            },
          });
        }

        const weightLedgerStatus = mode2Eval.autoApproveWeight
          ? PointLedgerStatus.APPROVED
          : PointLedgerStatus.PENDING_MANAGER_REVIEW;

        if (mode2Eval.autoApproveWeight) {
          autoApprovedTaskCount += 1;
        } else {
          pendingTaskCount += 1;
        }

        if (calc.basePointsDelta !== 0) {
          await this.recordLedgerEntryIdempotent(this.prisma, {
            userId: record.userId,
            workDateStr,
            sourceType: calc.baseSourceType,
            sourceEntityType: 'additional_works',
            sourceEntityId: aw.id,
            chainRootId,
            idempotencyKey: `task-base:additional_works:${aw.id}`,
            pointsDelta: calc.basePointsDelta,
            status: weightLedgerStatus,
            approvedAt: mode2Eval.autoApproveWeight ? now : null,
            projectCode,
            reasonCategory:
              aw.outcome === CommitmentOutcome.COMPLETED ? 'OUTPUT_COMPLETED' : 'OUTPUT_PARTIAL',
            reasonNote: mode2Eval.autoApproveWeight
              ? `Hasil pekerjaan tambahan (${getWorkWeightLabel(finalWeight)} — ${aw.outcome === CommitmentOutcome.COMPLETED ? 'Selesai' : 'Sebagian'} · Sah Otomatis sesuai acuan AI).`
              : `Hasil pekerjaan tambahan (${getWorkWeightLabel(finalWeight)} — ${aw.outcome === CommitmentOutcome.COMPLETED ? 'Selesai' : 'Sebagian'}).`,
          });
        }

        if (calc.priorityBonusPoints > 0) {
          await this.recordLedgerEntryIdempotent(this.prisma, {
            userId: record.userId,
            workDateStr,
            sourceType: PointSourceType.PRIORITY_BONUS,
            sourceEntityType: 'additional_works',
            sourceEntityId: aw.id,
            chainRootId,
            idempotencyKey: `task-priority:additional_works:${aw.id}`,
            pointsDelta: calc.priorityBonusPoints,
            status: weightLedgerStatus,
            approvedAt: mode2Eval.autoApproveWeight ? now : null,
            projectCode,
            reasonCategory: 'PRIORITY_HIGH_COMPLETED',
            reasonNote: mode2Eval.autoApproveWeight
              ? `Bonus Prioritas Tinggi pekerjaan tambahan (${getWorkWeightLabel(finalWeight)} · Sah Otomatis sesuai acuan AI).`
              : `Bonus Prioritas Tinggi pekerjaan tambahan (${getWorkWeightLabel(finalWeight)}).`,
          });
        }

        if (calc.overtimeBonusPoints > 0) {
          pendingTimeClaimCount += 1;
          await this.recordLedgerEntryIdempotent(this.prisma, {
            userId: record.userId,
            workDateStr,
            sourceType: PointSourceType.OVERTIME_BONUS,
            sourceEntityType: 'additional_works',
            sourceEntityId: aw.id,
            chainRootId,
            idempotencyKey: `task-overtime:additional_works:${aw.id}`,
            pointsDelta: calc.overtimeBonusPoints,
            status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
            projectCode,
            reasonCategory: 'OVERTIME_CLAIM',
            reasonNote: `Klaim Lembur pekerjaan tambahan: ${aw.overtimeNote || '-'}`,
          });
        } else if (calc.holidayBonusPoints > 0) {
          pendingTimeClaimCount += 1;
          await this.recordLedgerEntryIdempotent(this.prisma, {
            userId: record.userId,
            workDateStr,
            sourceType: PointSourceType.HOLIDAY_WORK_BONUS,
            sourceEntityType: 'additional_works',
            sourceEntityId: aw.id,
            chainRootId,
            idempotencyKey: `task-holiday:additional_works:${aw.id}`,
            pointsDelta: calc.holidayBonusPoints,
            status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
            projectCode,
            reasonCategory: 'HOLIDAY_WORK_CLAIM',
            reasonNote: `Klaim Kerja Tanggal Merah pekerjaan tambahan: ${aw.holidayWorkNote || '-'}`,
          });
        }
      }

      if (
        aw.outcome === CommitmentOutcome.CANCELLED ||
        aw.continuation === ContinuationStatus.DO_NOT_CONTINUE
      ) {
        await this.detectCancelledAfterPartialAlert(
          record.userId,
          'additional_works',
          aw.id,
          chainRootId,
          workDateStr,
        );
      }
    }

    // 5. K-01: Kirim tepat 1 notifikasi gabungan ke atasan peninjau HANYA bila masih ada item menunggu persetujuan
    if (pendingTaskCount > 0 || pendingTimeClaimCount > 0) {
      await this.sendCombinedDailyPointReviewNotification({
        employeeUserId: record.userId,
        employeeName: record.user?.fullName || 'Anggota Tim',
        dailyRecordId: record.id,
        workDateStr,
        pendingTaskCount,
        pendingTimeClaimCount,
      });
    }

    return {
      dailyRecordId: record.id,
      disciplineAwarded,
      pendingTaskCount,
      pendingTimeClaimCount,
      autoApprovedTaskCount,
      carryOverPenaltiesRecorded,
    };
  }

  private async detectHiddenRiskAlert(
    record: any,
    commitment: any,
    chainRootId: string,
    linkedBlockerId: string | null,
    workDateStr: string,
  ) {
    if (Number(commitment.carryOverDaysCount || 0) < 2) return;
    if (
      commitment.outcome !== CommitmentOutcome.NOT_COMPLETED &&
      commitment.outcome !== CommitmentOutcome.CANCELLED
    ) {
      return;
    }

    let hasHighOrCritBlocker = (commitment.blockers || []).some(
      (b: any) =>
        b.severity === BlockerSeverity.HIGH || b.severity === BlockerSeverity.CRITICAL,
    );
    if (!hasHighOrCritBlocker && linkedBlockerId && (this.prisma as any).blockerTicket?.findUnique) {
      const blk = await (this.prisma as any).blockerTicket.findUnique({
        where: { id: linkedBlockerId },
        select: { severity: true },
      });
      if (
        blk &&
        (blk.severity === BlockerSeverity.HIGH || blk.severity === BlockerSeverity.CRITICAL)
      ) {
        hasHighOrCritBlocker = true;
      }
    }

    const abruptRedOrHighBlocker =
      record.finalDailyStatus === DailyRiskStatus.RED ||
      commitment.initialRisk === CommitmentRisk.RED ||
      hasHighOrCritBlocker;

    if (!abruptRedOrHighBlocker) return;
    if (!(this.prisma as any).commitment?.findMany) return;

    const priorChainCommitments = await (this.prisma as any).commitment.findMany({
      where: {
        chainRootId,
        id: { not: commitment.id },
        dailyRecord: {
          userId: record.userId,
          workDate: { lt: new Date(workDateStr) },
        },
      },
      include: {
        dailyRecord: { select: { workDate: true, finalDailyStatus: true, orgContextSnapshot: true } },
        blockers: { select: { id: true } },
      },
      orderBy: [{ dailyRecord: { workDate: 'desc' } }, { createdAt: 'desc' }],
    });

    const sortedPriorCommitments = [...(priorChainCommitments || [])].sort((a, b) => {
      const da = a?.dailyRecord?.workDate ? toIsoDate(new Date(a.dailyRecord.workDate)) : '';
      const db = b?.dailyRecord?.workDate ? toIsoDate(new Date(b.dailyRecord.workDate)) : '';
      return db.localeCompare(da);
    });

    let consecutiveGreenNoBlocker = 0;
    for (const prev of sortedPriorCommitments) {
      const wasGreen =
        prev.initialRisk === CommitmentRisk.GREEN &&
        (!prev.dailyRecord?.finalDailyStatus ||
          prev.dailyRecord.finalDailyStatus === DailyRiskStatus.GREEN);
      const prevMeta = (prev.dailyRecord?.orgContextSnapshot as any)?.commitmentMeta?.[
        String(prev.sequenceNo)
      ] || {};
      const hadBlocker =
        (Array.isArray(prev.blockers) && prev.blockers.length > 0) ||
        Boolean(prevMeta.linkedBlockerId) ||
        Boolean(prevMeta.eodHinderedByBlockerId);
      if (wasGreen && !hadBlocker) {
        consecutiveGreenNoBlocker += 1;
      } else {
        break;
      }
    }

    if (consecutiveGreenNoBlocker >= 2) {
      await this.createIntegrityAlertIdempotent(this.prisma, {
        subjectUserId: record.userId,
        workDateStr,
        alertType: IntegrityAlertType.HIDDEN_RISK,
        relatedEntityType: 'commitments',
        relatedEntityId: commitment.id,
        idempotencyKey: `alert-hidden-risk:${commitment.id}`,
        summaryTitle: `Indikasi Risiko Disembunyikan pada tugas berlanjut Hari ke-${commitment.carryOverDaysCount}`,
        detailPayload: {
          chainRootId,
          commitmentId: commitment.id,
          taskText: commitment.taskText,
          consecutiveGreenDays: consecutiveGreenNoBlocker,
          todayOutcome: commitment.outcome,
          todayFinalStatus: record.finalDailyStatus,
          linkedBlockerId,
        },
      });
    }
  }

  private async detectCancelledAfterPartialAlert(
    userId: string,
    entityType: string,
    entityId: string,
    chainRootId: string,
    workDateStr: string,
  ) {
    const { priorBasePoints } = await this.getPriorApprovedChainOutput(
      userId,
      chainRootId,
      entityId,
    );
    if (priorBasePoints <= 0) return;

    const periodMonth = workDateStr.slice(0, 7);
    if (!(this.prisma as any).pointIntegrityAlert?.count) return;
    const existingCount = await (this.prisma as any).pointIntegrityAlert.count({
      where: {
        subjectUserId: userId,
        periodMonth,
        alertType: IntegrityAlertType.CANCELLED_AFTER_PARTIAL_3X,
      },
    });
    // Catat alert per kejadian pembatalan pasca-cicilan agar atasan & HRGA bisa memantau frekuensi (terutama >=3x/bulan)
    await this.createIntegrityAlertIdempotent(this.prisma, {
      subjectUserId: userId,
      workDateStr,
      alertType: IntegrityAlertType.CANCELLED_AFTER_PARTIAL_3X,
      relatedEntityType: entityType,
      relatedEntityId: entityId,
      idempotencyKey: `alert-cancel-after-partial:${entityId}`,
      summaryTitle:
        existingCount + 1 >= 3
          ? `Pembatalan tugas pasca-cicilan Sebagian ke-${existingCount + 1} bulan ini (perlu cek Head & HRGA)`
          : `Tugas dibatalkan / tidak dilanjutkan setelah menerima cicilan poin Sebagian`,
      detailPayload: {
        chainRootId,
        priorBasePoints,
        monthlyOccurrenceCount: existingCount + 1,
      },
    });
  }

  private async detectDailyWeightPatternAlerts(
    record: any,
    commitments: any[],
    additionalWorks: any[],
    workDateStr: string,
    pointCfg: PointSystemPolicyConfig,
  ): Promise<{
    lowSplittingTriggered: boolean;
    lowSplittingTaskIds: Set<string>;
    dailyHeavyTriggered: boolean;
    weeklyHeavyTriggered: boolean;
    heavyRatioTriggered: boolean;
  }> {
    const snap = (record.orgContextSnapshot as any) || {};
    const cmtMeta = snap.commitmentMeta || {};
    const awMeta = snap.additionalWorkMeta || {};

    const selfLowTasks: Array<{ id: string; projectCode: string | null }> = [];
    let newHighToday = 0;

    for (const c of commitments) {
      if (
        c.outcome !== CommitmentOutcome.COMPLETED &&
        c.outcome !== CommitmentOutcome.PARTIALLY_COMPLETED
      ) {
        continue;
      }
      const w = c.approvedWeight || c.weight || WorkWeight.MEDIUM;
      const pCode = cmtMeta[String(c.sequenceNo)]?.projectCode || null;
      if (w === WorkWeight.LOW) selfLowTasks.push({ id: c.id, projectCode: pCode });
      if (w === WorkWeight.HIGH && !c.isCarryOver) newHighToday += 1;
    }

    for (const aw of additionalWorks) {
      if (
        aw.outcome !== CommitmentOutcome.COMPLETED &&
        aw.outcome !== CommitmentOutcome.PARTIALLY_COMPLETED
      ) {
        continue;
      }
      if (!SELF_CREATED_ADDITIONAL_REASONS.has(String(aw.reason))) continue;
      const w = aw.approvedWeight || aw.weight || WorkWeight.MEDIUM;
      const pCode = awMeta[String(aw.id)]?.projectCode || null;
      if (w === WorkWeight.LOW) selfLowTasks.push({ id: aw.id, projectCode: pCode });
      if (w === WorkWeight.HIGH) newHighToday += 1;
    }

    const maxSelfLow = Number(pointCfg.maxSelfLowTasksBeforeReview ?? 5);
    const sameTopicThreshold = Number(pointCfg.sameTopicLowTasksThreshold ?? 3);
    const topicCountMap = new Map<string, number>();
    for (const t of selfLowTasks) {
      if (t.projectCode) {
        topicCountMap.set(t.projectCode, (topicCountMap.get(t.projectCode) || 0) + 1);
      }
    }
    const maxSameProjectLow = Math.max(0, ...Array.from(topicCountMap.values()));

    const lowSplittingTaskIds = new Set<string>();
    if (selfLowTasks.length > maxSelfLow) {
      for (let i = maxSelfLow; i < selfLowTasks.length; i += 1) {
        lowSplittingTaskIds.add(selfLowTasks[i].id);
      }
    }
    for (const [pCode, cnt] of topicCountMap.entries()) {
      if (cnt >= sameTopicThreshold) {
        for (const t of selfLowTasks) {
          if (t.projectCode === pCode) lowSplittingTaskIds.add(t.id);
        }
      }
    }

    const lowSplittingTriggered =
      selfLowTasks.length > maxSelfLow || maxSameProjectLow >= sameTopicThreshold;

    if (lowSplittingTriggered) {
      await this.createIntegrityAlertIdempotent(this.prisma, {
        subjectUserId: record.userId,
        workDateStr,
        alertType: IntegrityAlertType.LOW_TASK_SPLITTING,
        relatedEntityType: 'daily_accountability_records',
        relatedEntityId: record.id,
        idempotencyKey: `alert-low-split:${record.id}`,
        summaryTitle: `Sorotan banyak tugas Low mandiri (${selfLowTasks.length} tugas hari ini)`,
        detailPayload: {
          selfLowCount: selfLowTasks.length,
          maxSameProjectLow,
        },
      });
    }

    const newHighThreshold = Number(pointCfg.abnormalNewHighPerDayThreshold ?? 2);
    const dailyHeavyTriggered = newHighToday >= newHighThreshold;
    if (dailyHeavyTriggered) {
      await this.createIntegrityAlertIdempotent(this.prisma, {
        subjectUserId: record.userId,
        workDateStr,
        alertType: IntegrityAlertType.ABNORMAL_HEAVY_RATIO,
        relatedEntityType: 'daily_accountability_records',
        relatedEntityId: record.id,
        idempotencyKey: `alert-heavy-ratio:${record.id}`,
        summaryTitle: `Sorotan pola bobot tinggi (${newHighToday} tugas High baru dalam 1 hari)`,
        detailPayload: {
          newHighToday,
          threshold: newHighThreshold,
        },
      });
    }

    let weeklyHeavyTriggered = false;
    // Syarat mingguan ABNORMAL_HEAVY_RATIO: dalam 1 minggu (Senin–Minggu) min. 5 tugas buatan sendiri dengan porsi High+Very High > 60%
    if ((this.prisma as any).dailyAccountabilityRecord?.findMany) {
      const baseDt = new Date(`${workDateStr}T12:00:00Z`);
      const utcDay = baseDt.getUTCDay(); // 0=Minggu, 1=Senin..6=Sabtu
      const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
      const mondayDt = new Date(baseDt);
      mondayDt.setUTCDate(baseDt.getUTCDate() + diffToMonday);
      const sundayDt = new Date(mondayDt);
      sundayDt.setUTCDate(mondayDt.getUTCDate() + 6);
      const weekStartStr = toIsoDate(mondayDt);
      const weekEndStr = toIsoDate(sundayDt);

      const weeklyRecords = await (this.prisma as any).dailyAccountabilityRecord.findMany({
        where: {
          userId: record.userId,
          workDate: { gte: new Date(weekStartStr), lte: new Date(weekEndStr) },
        },
        include: {
          commitments: { select: { outcome: true, weight: true, approvedWeight: true } },
          additionalWorks: {
            select: { reason: true, outcome: true, weight: true, approvedWeight: true },
          },
        },
      });

      let weeklyTotalTasks = 0;
      let weeklyHeavyCount = 0;
      for (const wr of weeklyRecords || []) {
        for (const c of wr.commitments || []) {
          if (
            c.outcome !== CommitmentOutcome.COMPLETED &&
            c.outcome !== CommitmentOutcome.PARTIALLY_COMPLETED
          ) {
            continue;
          }
          weeklyTotalTasks += 1;
          const w = c.approvedWeight || c.weight || WorkWeight.MEDIUM;
          if (w === WorkWeight.HIGH || w === WorkWeight.VERY_HIGH) {
            weeklyHeavyCount += 1;
          }
        }
        for (const aw of wr.additionalWorks || []) {
          if (
            aw.outcome !== CommitmentOutcome.COMPLETED &&
            aw.outcome !== CommitmentOutcome.PARTIALLY_COMPLETED
          ) {
            continue;
          }
          if (!SELF_CREATED_ADDITIONAL_REASONS.has(String(aw.reason))) continue;
          weeklyTotalTasks += 1;
          const w = aw.approvedWeight || aw.weight || WorkWeight.MEDIUM;
          if (w === WorkWeight.HIGH || w === WorkWeight.VERY_HIGH) {
            weeklyHeavyCount += 1;
          }
        }
      }

      const minWeeklyTasks = Number(pointCfg.minWeeklyTasksForHeavyRatio ?? 5);
      const weeklyRatioThreshold = Number(pointCfg.abnormalWeeklyHeavyRatioPercent ?? 60);
      if (
        weeklyTotalTasks >= minWeeklyTasks &&
        weeklyHeavyCount * 100 > weeklyTotalTasks * weeklyRatioThreshold
      ) {
        weeklyHeavyTriggered = true;
        const weeklyHeavyRatioPercent = Math.round((weeklyHeavyCount / weeklyTotalTasks) * 100);
        await this.createIntegrityAlertIdempotent(this.prisma, {
          subjectUserId: record.userId,
          workDateStr,
          alertType: IntegrityAlertType.ABNORMAL_HEAVY_RATIO,
          relatedEntityType: 'daily_accountability_records',
          relatedEntityId: record.id,
          idempotencyKey: `alert-heavy-ratio-weekly:${record.userId}:${weekStartStr}`,
          summaryTitle: `Sorotan porsi bobot tinggi mingguan (${weeklyHeavyCount} dari ${weeklyTotalTasks} tugas = ${weeklyHeavyRatioPercent}%)`,
          detailPayload: {
            scope: 'WEEKLY',
            weekStart: weekStartStr,
            weekEnd: weekEndStr,
            weeklyTotalTasks,
            weeklyHeavyCount,
            weeklyHeavyRatioPercent,
            minWeeklyTasks,
            weeklyRatioThreshold,
          },
        });
      }
    }

    return {
      lowSplittingTriggered,
      lowSplittingTaskIds,
      dailyHeavyTriggered,
      weeklyHeavyTriggered,
      heavyRatioTriggered: dailyHeavyTriggered || weeklyHeavyTriggered,
    };
  }

  private async sendCombinedDailyPointReviewNotification(params: {
    employeeUserId: string;
    employeeName: string;
    dailyRecordId: string;
    workDateStr: string;
    pendingTaskCount: number;
    pendingTimeClaimCount: number;
  }) {
    if (!(this.prisma as any).notification?.create) return;
    const recipients = await this.resolvePointReviewerUserIds(
      params.employeeUserId,
      new Date(params.workDateStr),
    );
    if (recipients.length === 0) return;

    const claimSuffix =
      params.pendingTimeClaimCount > 0
        ? ` dan ${params.pendingTimeClaimCount} klaim Lembur/Tanggal Merah`
        : '';
    const title = `Menunggu Pemeriksaan Poin Harian: ${params.employeeName}`.slice(0, 200);
    const message = `${params.employeeName} mengirimkan Evaluasi Sore (${params.workDateStr}) dengan ${params.pendingTaskCount} tugas${claimSuffix} yang menunggu persetujuan bobot/klaim di halaman Pemeriksaan Poin Tim.`;

    for (const recipientUserId of recipients) {
      try {
        await (this.prisma as any).notification.create({
          data: {
            recipientUserId,
            triggerType: 'POINT_DAILY_REVIEW_PENDING',
            channel: NotificationChannel.IN_APP_CENTER,
            title,
            message,
            actionUrl: '/points/reviews',
            relatedEntityType: 'daily_accountability_records',
            relatedEntityId: params.dailyRecordId,
            status: NotificationStatus.SENT,
            sentAt: this.clockService.now(),
          },
        });
      } catch {
        // Jangan gagalkan pengiriman EOD karena error notifikasi
      }
    }

    this.outboundNotificationService?.dispatchOperationalEventAsync({
      triggerType: 'POINT_REVIEW_REQUIRED',
      recipientUserIds: recipients,
      title,
      message,
      actionUrl: '/points/reviews',
      actionLabel: 'Buka Pemeriksaan Poin Tim',
      relatedEntityType: 'daily_accountability_records',
      relatedEntityId: params.dailyRecordId,
    });
  }

  /**
   * Menyelesaikan keputusan atasan atas Bobot Tugas dan/atau Klaim Lembur/Tanggal Merah secara terpisah (K-02, K-03A, K-07).
   * Dipakai oleh halaman Pemeriksaan Poin Tim (Fase 3.4) maupun penyesuaian Koreksi Material (K-05).
   */
  async settleTaskReviewDecision(params: {
    entityType: 'commitments' | 'additional_works';
    entityId: string;
    reviewerUserId: string;
    weightDecision?: 'APPROVE' | 'REVISE';
    revisedWeight?: WorkWeight;
    weightReviewNote?: string;
    timeBonusDecision?: 'APPROVE' | 'REJECT';
    timeBonusReviewNote?: string;
    priorityDecision?: 'DOWNGRADE_TO_NORMAL';
  }) {
    const isCommitment = params.entityType === 'commitments';
    const task: any = isCommitment
      ? await this.prisma.commitment.findUnique({
          where: { id: params.entityId },
          include: {
            dailyRecord: true,
            blockers: { select: { id: true, status: true } },
          },
        })
      : await this.prisma.additionalWork.findUnique({
          where: { id: params.entityId },
          include: {
            dailyRecord: true,
            linkedBlocker: { select: { id: true, status: true } },
          },
        });

    if (!task || !task.dailyRecord) return null;

    const userId: string = task.dailyRecord.userId;
    const workDateStr = toIsoDate(task.dailyRecord.workDate);
    const pointCfg = await this.resolvePointPolicy(new Date(workDateStr));
    const snap = (task.dailyRecord.orgContextSnapshot as any) || {};
    const blockerCtx = isCommitment
      ? this.resolveCommitmentBlockerContext(task, snap.commitmentMeta || {})
      : this.resolveAdditionalWorkBlockerContext(task, snap.additionalWorkMeta || {});
    const projectCode = blockerCtx.projectCode;
    const resolvingBlockerId = blockerCtx.resolvingBlockerId;
    const effectiveHinderedId = blockerCtx.effectiveHinderedId;
    const chainRootId = task.chainRootId || task.id;
    const now = this.clockService.now();

    return this.prisma.$transaction(async (tx: any) => {
      let finalWeight: WorkWeight = task.approvedWeight || task.weight || WorkWeight.MEDIUM;

      // 0. Penurunan Prioritas Tinggi ke Normal (1 klik atasan untuk item melebihi kuota mandiri)
      if (params.priorityDecision === 'DOWNGRADE_TO_NORMAL') {
        if (isCommitment) {
          await tx.commitment.update({
            where: { id: task.id },
            data: { priorityLevel: TaskPriorityLevel.NORMAL },
          });
        } else {
          await tx.additionalWork.update({
            where: { id: task.id },
            data: { priorityLevel: TaskPriorityLevel.NORMAL },
          });
          if (tx.dailyAccountabilityRecord?.update) {
            const curSnap = (task.dailyRecord.orgContextSnapshot as any) || {};
            const curAwMeta = curSnap.additionalWorkMeta || {};
            const prevAwMeta = curAwMeta[String(task.id)] || {};
            await tx.dailyAccountabilityRecord.update({
              where: { id: task.dailyRecordId },
              data: {
                orgContextSnapshot: {
                  ...curSnap,
                  additionalWorkMeta: {
                    ...curAwMeta,
                    [String(task.id)]: {
                      ...prevAwMeta,
                      exceededSelfHighQuota: false,
                      priorityDowngradedToNormal: true,
                    },
                  },
                },
              },
            });
          }
        }
        task.priorityLevel = TaskPriorityLevel.NORMAL;

        if (!params.weightDecision && tx.pointLedgerEntry?.findUnique) {
          const priorityKey = `task-priority:${params.entityType}:${task.id}`;
          const existingPriority = await tx.pointLedgerEntry.findUnique({
            where: { idempotencyKey: priorityKey },
          });
          if (existingPriority?.status === PointLedgerStatus.PENDING_MANAGER_REVIEW) {
            await tx.pointLedgerEntry.update({
              where: { id: existingPriority.id },
              data: {
                pointsDelta: 0,
                status: PointLedgerStatus.REVERSED,
                reasonNote: 'Tingkat prioritas disesuaikan menjadi Normal oleh atasan pemeriksa (poin dasar tetap utuh).',
                approvedByUserId: params.reviewerUserId,
                approvedAt: now,
              },
            });
          } else if (existingPriority?.status === PointLedgerStatus.APPROVED) {
            await this.settleOrReconcileTaskEntry(tx, {
              userId,
              workDateStr,
              entityType: params.entityType,
              entityId: task.id,
              chainRootId,
              idempotencyKey: priorityKey,
              sourceType: PointSourceType.PRIORITY_BONUS,
              targetDelta: 0,
              projectCode,
              reasonCategory: 'PRIORITY_DOWNGRADED_NORMAL',
              reasonNote: 'Tingkat prioritas disesuaikan menjadi Normal oleh atasan pemeriksa (poin dasar tetap utuh).',
              reviewerUserId: params.reviewerUserId,
              now,
            });
          }
        }
      }

      // 1. Keputusan Bobot (K-02 & K-03A)
      if (params.weightDecision) {
        finalWeight =
          params.weightDecision === 'REVISE' && params.revisedWeight
            ? params.revisedWeight
            : task.weight || WorkWeight.MEDIUM;

        const nextWeightStatus =
          params.weightDecision === 'REVISE' && finalWeight !== task.weight
            ? PointApprovalStatus.REVISED
            : PointApprovalStatus.APPROVED;

        if (isCommitment) {
          await tx.commitment.update({
            where: { id: task.id },
            data: {
              approvedWeight: finalWeight,
              weightApprovalStatus: nextWeightStatus,
              weightAutoApprovedByAi: false,
              weightReviewedById: params.reviewerUserId,
              weightReviewedAt: now,
              weightReviewNote: params.weightReviewNote?.trim() || null,
            },
          });
        } else {
          await tx.additionalWork.update({
            where: { id: task.id },
            data: {
              approvedWeight: finalWeight,
              weightApprovalStatus: nextWeightStatus,
              weightAutoApprovedByAi: false,
              weightReviewedById: params.reviewerUserId,
              weightReviewedAt: now,
              weightReviewNote: params.weightReviewNote?.trim() || null,
            },
          });
        }

        let hasActiveBlocker = isCommitment
          ? (task.blockers || []).some((b: any) => ACTIVE_BLOCKER_STATUSES.has(String(b.status)))
          : false;
        if (!hasActiveBlocker && effectiveHinderedId) {
          hasActiveBlocker = await this.isBlockerIdActive(effectiveHinderedId, tx);
        }

        const [{ priorBasePoints, priorPartialCount }, blockerBase, priorityGraceDays] =
          await Promise.all([
            this.getPriorApprovedChainOutput(userId, chainRootId, task.id, tx, false),
            this.getBlockerBasePointsEarnedByUser(userId, resolvingBlockerId, tx, {
              excludeEntityId: task.id,
              crossDivBonus: Number(pointCfg.blockerCrossDivisionBonus ?? 5),
            }),
            isCommitment &&
            Number(task.carryOverDaysCount || 0) > 0 &&
            task.priorityLevel === TaskPriorityLevel.HIGH
              ? this.countPriorDisplacedGraceDaysOnChain(userId, chainRootId, workDateStr, tx)
              : Promise.resolve(0),
          ]);

        const calc = this.computeTaskOutputPoints({
          outcome: task.outcome,
          finalWeight,
          priorityLevel: task.priorityLevel || TaskPriorityLevel.NORMAL,
          carryOverDaysCount: isCommitment ? Number(task.carryOverDaysCount || 0) : 0,
          reason: isCommitment ? null : task.reason,
          hasActiveBlockerForPriorityGrace: hasActiveBlocker,
          priorityGraceDays,
          priorApprovedChainBasePoints: priorBasePoints,
          priorPartialCountOnChain: priorPartialCount,
          blockerBaseAlreadyEarned: blockerBase,
          isOvertimeClaim: Boolean(task.isOvertimeClaim),
          isHolidayWorkClaim: Boolean(task.isHolidayWorkClaim),
          pointCfg,
        });

        // Settle/reconcile OUTPUT_BASE / OUTPUT_PARTIAL
        await this.settleOrReconcileTaskEntry(tx, {
          userId,
          workDateStr,
          entityType: params.entityType,
          entityId: task.id,
          chainRootId,
          idempotencyKey: `task-base:${params.entityType}:${task.id}`,
          sourceType: calc.baseSourceType,
          targetDelta: calc.basePointsDelta,
          projectCode,
          reasonCategory:
            nextWeightStatus === PointApprovalStatus.REVISED ? 'WEIGHT_REVISED' : 'WEIGHT_APPROVED',
          reasonNote:
            params.weightReviewNote?.trim() ||
            `Bobot tugas ditetapkan ${getWorkWeightLabel(finalWeight)} (${calc.basePointsDelta >= 0 ? '+' : ''}${calc.basePointsDelta} poin).`,
          changeSummaryLabel: `${formatOutcomeLabelId(task.outcome)} · Bobot ${getWorkWeightLabel(finalWeight)}`,
          reviewerUserId: params.reviewerUserId,
          now,
        });

        // Settle/reconcile PRIORITY_BONUS mengikuti bobot final (K-02)
        await this.settleOrReconcileTaskEntry(tx, {
          userId,
          workDateStr,
          entityType: params.entityType,
          entityId: task.id,
          chainRootId,
          idempotencyKey: `task-priority:${params.entityType}:${task.id}`,
          sourceType: PointSourceType.PRIORITY_BONUS,
          targetDelta: calc.priorityBonusPoints,
          projectCode,
          reasonCategory: 'PRIORITY_HIGH_COMPLETED',
          reasonNote: `Bonus Prioritas Tinggi mengikuti bobot final ${getWorkWeightLabel(finalWeight)}.`,
          changeSummaryLabel: `Bonus Prioritas Tinggi · Bobot ${getWorkWeightLabel(finalWeight)}`,
          reviewerUserId: params.reviewerUserId,
          now,
        });
      }

      // 2. Keputusan Klaim Lembur / Tanggal Merah terpisah (K-02)
      if (params.timeBonusDecision && (task.isOvertimeClaim || task.isHolidayWorkClaim)) {
        const isApproved = params.timeBonusDecision === 'APPROVE';
        const nextClaimStatus = isApproved
          ? PointApprovalStatus.APPROVED
          : PointApprovalStatus.REJECTED;

        const updateData: Record<string, any> = {
          timeBonusReviewedById: params.reviewerUserId,
          timeBonusReviewedAt: now,
          timeBonusReviewNote: params.timeBonusReviewNote?.trim() || null,
          ...(task.isOvertimeClaim ? { overtimeApprovalStatus: nextClaimStatus } : {}),
          ...(task.isHolidayWorkClaim ? { holidayApprovalStatus: nextClaimStatus } : {}),
        };

        if (isCommitment) {
          await tx.commitment.update({ where: { id: task.id }, data: updateData });
        } else {
          await tx.additionalWork.update({ where: { id: task.id }, data: updateData });
        }

        const isOt = Boolean(task.isOvertimeClaim);
        const key = isOt
          ? `task-overtime:${params.entityType}:${task.id}`
          : `task-holiday:${params.entityType}:${task.id}`;
        const sourceType = isOt
          ? PointSourceType.OVERTIME_BONUS
          : PointSourceType.HOLIDAY_WORK_BONUS;
        const targetDelta = isApproved
          ? Number(isOt ? pointCfg.overtimeBonusPoints ?? 5 : pointCfg.holidayWorkBonusPoints ?? 5)
          : 0;

        await this.settleOrReconcileTaskEntry(tx, {
          userId,
          workDateStr,
          entityType: params.entityType,
          entityId: task.id,
          chainRootId,
          idempotencyKey: key,
          sourceType,
          targetDelta,
          projectCode,
          reasonCategory: isOt ? 'OVERTIME_CLAIM' : 'HOLIDAY_WORK_CLAIM',
          reasonNote: isApproved
            ? `Klaim ${isOt ? 'Lembur' : 'Kerja Tanggal Merah'} disetujui atasan.`
            : `Klaim ${isOt ? 'Lembur' : 'Kerja Tanggal Merah'} ditolak atasan: ${params.timeBonusReviewNote?.trim() || '-'}`,
          reviewerUserId: params.reviewerUserId,
          now,
          rejectWhenZero: !isApproved,
        });
      }

      return { entityType: params.entityType, entityId: task.id, finalWeight };
    });
  }

  private async settleOrReconcileTaskEntry(
    tx: any,
    params: {
      userId: string;
      workDateStr: string;
      entityType: string;
      entityId: string;
      chainRootId: string;
      idempotencyKey: string;
      sourceType: PointSourceType;
      targetDelta: number;
      projectCode: string | null;
      reasonCategory: string;
      reasonNote: string;
      changeSummaryLabel?: string;
      reviewerUserId: string;
      now: Date;
      rejectWhenZero?: boolean;
    },
  ) {
    if (!tx?.pointLedgerEntry?.findUnique) return;
    const existing = await tx.pointLedgerEntry.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
    });

    if (!existing) {
      if (params.targetDelta === 0 && !params.rejectWhenZero) return;
      const locked = await this.isPeriodMonthLocked(
        params.userId,
        params.workDateStr.slice(0, 7),
        tx,
      );
      const todayStr = this.clockService.todayString('Asia/Jakarta');
      await this.recordLedgerEntryIdempotent(tx, {
        userId: params.userId,
        workDateStr: locked ? todayStr : params.workDateStr,
        ...(locked ? { periodMonthOverride: todayStr.slice(0, 7) } : {}),
        sourceType: locked ? PointSourceType.CORRECTION_REVERSAL : params.sourceType,
        sourceEntityType: params.entityType,
        sourceEntityId: params.entityId,
        chainRootId: params.chainRootId,
        idempotencyKey: params.idempotencyKey,
        pointsDelta: params.targetDelta,
        status: params.rejectWhenZero ? PointLedgerStatus.REJECTED : PointLedgerStatus.APPROVED,
        projectCode: params.projectCode,
        reasonCategory: params.reasonCategory,
        reasonNote: locked
          ? `${params.reasonNote} (Penyesuaian pasca-Tutup Buku untuk tanggal kerja ${params.workDateStr})`
          : params.reasonNote,
        actorUserId: params.reviewerUserId,
        approvedByUserId: params.reviewerUserId,
        approvedAt: params.now,
      });
      return;
    }

    if (existing.status === PointLedgerStatus.PENDING_MANAGER_REVIEW) {
      const isOutputBase =
        params.sourceType === PointSourceType.OUTPUT_BASE ||
        params.sourceType === PointSourceType.OUTPUT_PARTIAL;
      let nextStatus: PointLedgerStatus = PointLedgerStatus.APPROVED;
      let nextNote = params.reasonNote;
      if (params.rejectWhenZero) {
        nextStatus = PointLedgerStatus.REJECTED;
      } else if (params.targetDelta === 0) {
        if (isOutputBase) {
          nextStatus = PointLedgerStatus.APPROVED;
          nextNote = `${params.reasonNote} (0 poin dasar tambahan karena sudah tercakup pada penyelesaian Blocker / cicilan tugas terkait).`;
        } else {
          nextStatus = PointLedgerStatus.REVERSED;
        }
      }
      await tx.pointLedgerEntry.update({
        where: { id: existing.id },
        data: {
          sourceType: params.sourceType,
          pointsDelta: params.targetDelta,
          status: nextStatus,
          reasonCategory: params.reasonCategory,
          reasonNote: nextNote,
          approvedByUserId: params.reviewerUserId,
          approvedAt: params.now,
        },
      });
      return;
    }

    // Jika sebelumnya REJECTED lalu direvisi menjadi disetujui (mis. klaim lembur/tanggal merah direvisi APPROVE via Jenis 1A)
    if (existing.status === PointLedgerStatus.REJECTED && !params.rejectWhenZero && params.targetDelta > 0) {
      const locked = await this.isPeriodMonthLocked(
        params.userId,
        params.workDateStr.slice(0, 7),
        tx,
      );
      if (!locked) {
        await tx.pointLedgerEntry.update({
          where: { id: existing.id },
          data: {
            pointsDelta: params.targetDelta,
            status: PointLedgerStatus.APPROVED,
            reasonCategory: params.reasonCategory,
            reasonNote: params.reasonNote,
            approvedByUserId: params.reviewerUserId,
            approvedAt: params.now,
          },
        });
      } else {
        const todayStr = this.clockService.todayString('Asia/Jakarta');
        await this.recordLedgerEntryIdempotent(tx, {
          userId: params.userId,
          workDateStr: todayStr,
          periodMonthOverride: todayStr.slice(0, 7),
          sourceType: PointSourceType.CORRECTION_REVERSAL,
          sourceEntityType: params.entityType,
          sourceEntityId: params.entityId,
          chainRootId: params.chainRootId,
          idempotencyKey: `reapprove:${existing.id}:${params.targetDelta}:${params.now.getTime()}`,
          pointsDelta: params.targetDelta,
          status: PointLedgerStatus.APPROVED,
          projectCode: params.projectCode,
          reasonCategory: params.reasonCategory,
          reasonNote: `Revisi persetujuan pasca-Tutup Buku untuk tanggal kerja ${params.workDateStr}: +${params.targetDelta} poin. ${params.reasonNote}`,
          actorUserId: params.reviewerUserId,
          approvedByUserId: params.reviewerUserId,
          approvedAt: params.now,
          reversedEntryId: existing.id,
        });
      }
      return;
    }

    // Jika sebelumnya sudah APPROVED lalu direvisi (mis. Koreksi Material K-05 atau revisi susulan):
    if (existing.status === PointLedgerStatus.APPROVED) {
      const priorReversals = tx?.pointLedgerEntry?.findMany
        ? await tx.pointLedgerEntry.findMany({
            where: {
              reversedEntryId: existing.id,
              status: PointLedgerStatus.APPROVED,
            },
            select: { pointsDelta: true },
          })
        : [];
      const currentNetPoints =
        Number(existing.pointsDelta || 0) +
        (priorReversals || []).reduce(
          (acc: number, r: any) => acc + Number(r.pointsDelta || 0),
          0,
        );
      const diff = params.targetDelta - currentNetPoints;
      if (diff === 0) return;

      const prevStr = `${currentNetPoints >= 0 ? '+' : ''}${currentNetPoints}`;
      const nextStr = `${params.targetDelta >= 0 ? '+' : ''}${params.targetDelta}`;
      const diffStr = `${diff >= 0 ? '+' : ''}${diff}`;
      const summaryPart = params.changeSummaryLabel ? ` (${params.changeSummaryLabel})` : '';
      const locked = await this.isPeriodMonthLocked(
        params.userId,
        params.workDateStr.slice(0, 7),
        tx,
      );
      const todayStr = this.clockService.todayString('Asia/Jakarta');

      await this.recordLedgerEntryIdempotent(tx, {
        userId: params.userId,
        workDateStr: locked ? todayStr : params.workDateStr,
        ...(locked ? { periodMonthOverride: todayStr.slice(0, 7) } : {}),
        sourceType: PointSourceType.CORRECTION_REVERSAL,
        sourceEntityType: params.entityType,
        sourceEntityId: params.entityId,
        chainRootId: params.chainRootId,
        idempotencyKey: `adjust:${existing.id}:${params.targetDelta}:${params.now.getTime()}`,
        pointsDelta: diff,
        status: PointLedgerStatus.APPROVED,
        projectCode: params.projectCode,
        reasonCategory: params.reasonCategory,
        reasonNote: locked
          ? `Penyesuaian selisih poin pasca-Tutup Buku (${diffStr}) untuk tanggal kerja ${params.workDateStr}: sebelumnya ${prevStr} poin → baru ${nextStr} poin${summaryPart}. ${params.reasonNote}`
          : `Penyesuaian selisih poin (${diffStr}): sebelumnya ${prevStr} poin → baru ${nextStr} poin${summaryPart}. ${params.reasonNote}`,
        actorUserId: params.reviewerUserId,
        approvedByUserId: params.reviewerUserId,
        approvedAt: params.now,
        reversedEntryId: existing.id,
      });
    }
  }

  /**
   * Butir 2.14 (Jenis 1A): Rekonsiliasi revisi bobot dan/atau klaim waktu (Lembur / Tanggal Merah)
   * pada tugas yang sudah disetujui sebelumnya, otomatis menghitung selisih +/- (menghormati kelonggaran +1 hari
   * Bonus Prioritas Tinggi bagi komitmen tergeser, cicilan Sebagian, anti-poin dobel Blocker, & Tutup Buku).
   */
  async reconcilePostApprovalTaskRevision(params: {
    entityType: 'commitments' | 'additional_works' | 'overtime_reports';
    entityId: string;
    reviewerUserId: string;
    revisedWeight?: WorkWeight;
    timeBonusDecision?: 'APPROVE' | 'REJECT';
    reasonNote: string;
  }): Promise<{ beforeNet: number; afterNet: number; netDelta: number }> {
    const sumTaskAutoPoints = async () => {
      if (!(this.prisma as any).pointLedgerEntry?.findMany) return 0;
      const rows = await (this.prisma as any).pointLedgerEntry.findMany({
        where: {
          sourceEntityType: params.entityType,
          sourceEntityId: params.entityId,
          status: PointLedgerStatus.APPROVED,
          NOT: { reasonCategory: 'TASK_QUALITY_ADJUSTMENT' },
        },
        select: { pointsDelta: true },
      });
      return (rows || []).reduce((acc: number, r: any) => acc + Number(r.pointsDelta || 0), 0);
    };

    const beforeNet = await sumTaskAutoPoints();

    if (params.entityType === 'overtime_reports') {
      await this.settleOvertimeReportDecision({
        overtimeReportId: params.entityId,
        reviewerUserId: params.reviewerUserId,
        ...(params.revisedWeight
          ? {
              weightDecision: 'REVISE',
              revisedWeight: params.revisedWeight,
              weightReviewNote: params.reasonNote,
            }
          : {}),
        ...(params.timeBonusDecision
          ? {
              timeBonusDecision: params.timeBonusDecision,
              timeBonusReviewNote: params.reasonNote,
            }
          : {}),
      });
    } else {
      await this.settleTaskReviewDecision({
        entityType: params.entityType,
        entityId: params.entityId,
        reviewerUserId: params.reviewerUserId,
        ...(params.revisedWeight
          ? {
              weightDecision: 'REVISE',
              revisedWeight: params.revisedWeight,
              weightReviewNote: params.reasonNote,
            }
          : {}),
        ...(params.timeBonusDecision
          ? {
              timeBonusDecision: params.timeBonusDecision,
              timeBonusReviewNote: params.reasonNote,
            }
          : {}),
      });
    }

    const afterNet = await sumTaskAutoPoints();
    return {
      beforeNet,
      afterNet,
      netDelta: afterNet - beforeNet,
    };
  }

  /**
   * K-05: Rekonsiliasi poin saat Koreksi Material disetujui pada Review Koreksi.
   * Koreksi Minor tidak pernah memanggil metode ini (0 perubahan poin).
   */
  async reconcileMaterialCorrectionPoints(params: {
    commitmentId: string;
    reviewerUserId: string;
    revisedWeight?: WorkWeight;
    reviewNote: string;
  }) {
    const commitment: any = await (this.prisma as any).commitment?.findUnique?.({
      where: { id: params.commitmentId },
      include: { dailyRecord: true },
    });
    if (!commitment || !commitment.dailyRecord) return null;

    const workDateStr = toIsoDate(commitment.dailyRecord.workDate);
    const pointCfg = await this.resolvePointPolicy(new Date(workDateStr));
    if (this.isBeforeEffectiveStartDate(workDateStr, pointCfg)) return null;

    const finalWeight: WorkWeight =
      params.revisedWeight || commitment.approvedWeight || commitment.weight || WorkWeight.MEDIUM;

    // Bila komitmen belum selesai/sebagian pasca-koreksi (mis. berubah menjadi NOT_COMPLETED/CANCELLED), batalkan poin output yang pernah ada
    if (
      commitment.outcome !== CommitmentOutcome.COMPLETED &&
      commitment.outcome !== CommitmentOutcome.PARTIALLY_COMPLETED
    ) {
      if ((this.prisma as any).pointLedgerEntry?.findMany) {
        const entries = await (this.prisma as any).pointLedgerEntry.findMany({
          where: {
            sourceEntityType: 'commitments',
            sourceEntityId: commitment.id,
            status: { in: [PointLedgerStatus.APPROVED, PointLedgerStatus.PENDING_MANAGER_REVIEW] },
            sourceType: {
              in: [
                PointSourceType.OUTPUT_BASE,
                PointSourceType.OUTPUT_PARTIAL,
                PointSourceType.PRIORITY_BONUS,
                PointSourceType.OVERTIME_BONUS,
                PointSourceType.HOLIDAY_WORK_BONUS,
              ],
            },
          },
        });
        for (const e of entries || []) {
          if (e.status === PointLedgerStatus.PENDING_MANAGER_REVIEW) {
            await (this.prisma as any).pointLedgerEntry.update({
              where: { id: e.id },
              data: { status: PointLedgerStatus.REJECTED },
            });
          } else {
            await this.reverseLedgerEntrySafely(
              this.prisma,
              e,
              params.reviewerUserId,
              'MATERIAL_CORRECTION_REVERSAL',
              params.reviewNote,
            );
          }
        }
      }
      return { reconciled: true, cancelledPoints: true };
    }

    // Jika hasil adalah COMPLETED atau PARTIALLY_COMPLETED dan sudah pernah disetujui/direvisi atau koreksi menyertakan bobot -> hitung ulang selisih
    const alreadyReviewed =
      commitment.weightApprovalStatus === PointApprovalStatus.APPROVED ||
      commitment.weightApprovalStatus === PointApprovalStatus.REVISED;

    if (alreadyReviewed || params.revisedWeight) {
      return this.settleTaskReviewDecision({
        entityType: 'commitments',
        entityId: commitment.id,
        reviewerUserId: params.reviewerUserId,
        weightDecision: params.revisedWeight ? 'REVISE' : 'APPROVE',
        revisedWeight: finalWeight,
        weightReviewNote: `Koreksi Material disetujui: ${params.reviewNote}`,
      });
    }

    return null;
  }

  /**
   * Sumber B — Poin PIC Blocker (saat Pelapor menutup tiket ATAU otomatis cair setelah 2 hari kerja).
   */
  async awardBlockerPicPoints(
    blockerId: string,
    triggeredBy: 'REPORTER_CLOSE' | 'AUTO_2_WORKDAYS',
    actorUserId?: string | null,
  ) {
    if (!(this.prisma as any).blockerTicket?.findUnique) return null;
    const ticket: any = await (this.prisma as any).blockerTicket.findUnique({
      where: { id: blockerId },
      include: {
        pauseLogs: { select: { pausedAt: true, resumedAt: true } },
        supportContributions: { select: { id: true, reporterDecision: true, actionTaken: true } },
      },
    });
    if (!ticket) return null;

    // Anti-kolusi: pelapor tidak bisa mendapat poin PIC dari tiketnya sendiri
    if (!ticket.assignedOwnerId || ticket.assignedOwnerId === ticket.raisedByUserId) {
      return { skippedSelfTicket: true };
    }

    // Jika tiket ditutup lewat Beri Bantuan rekan (bukan baris siklus hidup sistem), PIC tidak mendapat poin penuntasan ganda
    const closedByPeerSupport = (ticket.supportContributions || []).some(
      (sc: any) =>
        !this.isLifecycleSupportRow(sc.actionTaken) &&
        (sc.reporterDecision === SupportReporterDecision.RESOLVE_AND_CLOSE ||
          String(sc.actionTaken || '').startsWith('[DITERIMA SEBAGAI SOLUSI]') ||
          String(sc.actionTaken || '').startsWith('[SUPPORT_RESOLVED_CLOSED]')),
    );
    if (closedByPeerSupport) {
      return { skippedClosedByPeerSupport: true };
    }

    const effectiveTimestamp = ticket.resolvedAt || ticket.closedAt || this.clockService.now();
    const workDateStr = toIsoDate(effectiveTimestamp);
    const pointCfg = await this.resolvePointPolicy(new Date(workDateStr));
    if (this.isBeforeEffectiveStartDate(workDateStr, pointCfg)) {
      return { skippedBeforeEffectiveDate: true };
    }

    const [slaPolicy, holidays] = await Promise.all([
      this.policyService.getActivePolicy(PolicyCategory.BLOCKER_SLA, new Date(workDateStr)).catch(() => ({
        configurationValues: CANONICAL_POLICY_FALLBACKS[PolicyCategory.BLOCKER_SLA],
      })),
      (this.prisma as any).companyHoliday?.findMany
        ? (this.prisma as any).companyHoliday.findMany({ select: { holidayDate: true } })
        : Promise.resolve([]),
    ]);
    const slaCfg = {
      ...CANONICAL_POLICY_FALLBACKS[PolicyCategory.BLOCKER_SLA],
      ...(slaPolicy?.configurationValues || {}),
    };
    const holidaySet = new Set<string>(
      (holidays || []).map((h: any) => toIsoDate(new Date(h.holidayDate))),
    );

    const mode: SlaClockMode =
      ticket.slaClockMode === SlaClockMode.EMERGENCY_24_7
        ? SlaClockMode.EMERGENCY_24_7
        : SlaClockMode.BUSINESS_HOURS;
    const elapsedSeconds = this.getOperatingCalc().calculateActiveElapsedSeconds(
      new Date(ticket.raisedAt),
      new Date(effectiveTimestamp),
      mode,
      Array.isArray(ticket.pauseLogs) ? ticket.pauseLogs : [],
      holidaySet,
      slaCfg,
    );
    const severityKey = String(ticket.severity) as keyof typeof slaCfg.severityMinutes;
    const targetSeconds = Number(slaCfg.severityMinutes?.[severityKey] ?? 480) * 60;
    const isOnTime = elapsedSeconds <= targetSeconds;
    const isFastResponse = isOnTime && elapsedSeconds <= targetSeconds * 0.5;
    const isAcceptedRisk =
      ticket.status === BlockerStatus.ACCEPTED_RISK ||
      (Boolean(ticket.riskMitigationPlan) && !ticket.resolutionNote);

    const rawBase = Number(
      pointCfg.blockerBasePoints?.[
        String(ticket.severity) as keyof typeof pointCfg.blockerBasePoints
      ] ?? 12,
    );
    const earnedBase = isAcceptedRisk || !isOnTime ? Math.round(rawBase * 0.5) : rawBase;

    // K-07: Anti-poin dasar dobel bila PIC sudah mendapat poin output dari komitmen/pekerjaan tambahan yang menautkan tiket ini
    const taskBaseAlreadyEarned = await this.getTaskBasePointsEarnedForBlocker(
      ticket.assignedOwnerId,
      ticket.id,
    );
    const finalBasePoints = Math.max(0, earnedBase - taskBaseAlreadyEarned);

    if (finalBasePoints > 0) {
      await this.recordLedgerEntryIdempotent(this.prisma, {
        userId: ticket.assignedOwnerId,
        workDateStr,
        sourceType: PointSourceType.BLOCKER_PIC,
        sourceEntityType: 'blocker_tickets',
        sourceEntityId: ticket.id,
        idempotencyKey: `blocker-pic:${ticket.id}`,
        pointsDelta: finalBasePoints,
        status: PointLedgerStatus.APPROVED,
        projectCode: ticket.projectCodeReference || null,
        reasonCategory: isAcceptedRisk
          ? 'BLOCKER_ACCEPTED_RISK'
          : isOnTime
            ? 'BLOCKER_RESOLVED_ONTIME'
            : 'BLOCKER_RESOLVED_LATE',
        reasonNote:
          triggeredBy === 'AUTO_2_WORKDAYS'
            ? `Poin PIC Blocker (${ticket.severity}) otomatis cair setelah 2 hari kerja tanpa pengembalian pelapor.`
            : `Poin PIC Blocker (${ticket.severity}) dikonfirmasi selesai oleh pelapor.`,
        actorUserId: actorUserId || null,
      });
    }

    let fastBonus = 0;
    if (!isAcceptedRisk && isFastResponse) {
      const isHighCrit =
        ticket.severity === BlockerSeverity.HIGH ||
        ticket.severity === BlockerSeverity.CRITICAL;
      fastBonus = Number(
        isHighCrit
          ? pointCfg.blockerFastBonusHighCritical ?? 10
          : pointCfg.blockerFastBonusLowMedium ?? 5,
      );
      if (fastBonus > 0) {
        await this.recordLedgerEntryIdempotent(this.prisma, {
          userId: ticket.assignedOwnerId,
          workDateStr,
          sourceType: PointSourceType.BLOCKER_FAST_BONUS,
          sourceEntityType: 'blocker_tickets',
          sourceEntityId: ticket.id,
          idempotencyKey: `blocker-fast:${ticket.id}`,
          pointsDelta: fastBonus,
          status: PointLedgerStatus.APPROVED,
          projectCode: ticket.projectCodeReference || null,
          reasonCategory: 'BLOCKER_FAST_RESPONSE',
          reasonNote: `Bonus Cepat Tanggap (<= 50% batas waktu aktif) untuk tiket Blocker ${ticket.severity}.`,
          actorUserId: actorUserId || null,
        });
      }
    }

    return {
      blockerId: ticket.id,
      picUserId: ticket.assignedOwnerId,
      basePointsAwarded: finalBasePoints,
      fastBonusAwarded: fastBonus,
      isOnTime,
      isAcceptedRisk,
    };
  }

  /**
   * Sumber B — Poin Beri Bantuan (Rekan Menuntaskan atau Membantu Sebagian) + Anti-Kolusi 4x/bulan.
   */
  async awardBlockerSupportPoints(params: {
    blockerId: string;
    supportId: string;
    supporterUserId: string;
    decision: 'RESOLVE_AND_CLOSE' | 'ACCEPT_AS_SUPPORT';
    actorUserId: string;
  }) {
    if (!(this.prisma as any).blockerTicket?.findUnique) return null;
    const ticket: any = await (this.prisma as any).blockerTicket.findUnique({
      where: { id: params.blockerId },
      include: {
        pauseLogs: { select: { pausedAt: true, resumedAt: true } },
      },
    });
    if (!ticket) return null;

    // Anti-kolusi: pelapor tidak pernah mendapat poin membantu tiketnya sendiri
    if (params.supporterUserId === ticket.raisedByUserId) {
      return { skippedSelfSupport: true };
    }

    const now = this.clockService.now();
    const workDateStr = toIsoDate(now);
    const pointCfg = await this.resolvePointPolicy(new Date(workDateStr));
    if (this.isBeforeEffectiveStartDate(workDateStr, pointCfg)) {
      return { skippedBeforeEffectiveDate: true };
    }

    let awardedPoints = 0;

    if (params.decision === 'ACCEPT_AS_SUPPORT') {
      // Maksimal 2 orang penolong berbeda per tiket untuk Membantu Sebagian (+5)
      if ((this.prisma as any).pointLedgerEntry?.findMany) {
        const priorPartials = await (this.prisma as any).pointLedgerEntry.findMany({
          where: {
            sourceEntityType: 'blocker_tickets',
            sourceEntityId: ticket.id,
            sourceType: PointSourceType.BLOCKER_SUPPORT,
            reasonCategory: 'BLOCKER_PARTIAL_SUPPORT',
            status: PointLedgerStatus.APPROVED,
          },
          select: { userId: true },
        });
        const distinctSupporters = new Set((priorPartials || []).map((p: any) => p.userId));
        if (distinctSupporters.has(params.supporterUserId) || distinctSupporters.size >= 2) {
          return { skippedPartialLimitReached: true };
        }
      }

      awardedPoints = Number(pointCfg.blockerPartialSupportPoints ?? 5);
      await this.recordLedgerEntryIdempotent(this.prisma, {
        userId: params.supporterUserId,
        workDateStr,
        sourceType: PointSourceType.BLOCKER_SUPPORT,
        sourceEntityType: 'blocker_tickets',
        sourceEntityId: ticket.id,
        idempotencyKey: `blocker-support-partial:${ticket.id}:${params.supporterUserId}`,
        pointsDelta: awardedPoints,
        status: PointLedgerStatus.APPROVED,
        projectCode: ticket.projectCodeReference || null,
        reasonCategory: 'BLOCKER_PARTIAL_SUPPORT',
        reasonNote: `Membantu sebagian progres pada tiket Blocker (${ticket.severity}).`,
        actorUserId: params.actorUserId,
      });
    } else {
      // RESOLVE_AND_CLOSE: setara poin dasar PIC (+5 lintas divisi bila tepat waktu), dikurangi 5 bila sudah pernah dapat partial
      const [slaPolicy, holidays, reporterOrg, supporterOrg] = await Promise.all([
        this.policyService.getActivePolicy(PolicyCategory.BLOCKER_SLA, new Date(workDateStr)).catch(() => ({
          configurationValues: CANONICAL_POLICY_FALLBACKS[PolicyCategory.BLOCKER_SLA],
        })),
        (this.prisma as any).companyHoliday?.findMany
          ? (this.prisma as any).companyHoliday.findMany({ select: { holidayDate: true } })
          : Promise.resolve([]),
        (this.prisma as any).organizationalAssignment?.findFirst
          ? (this.prisma as any).organizationalAssignment.findFirst({
              where: { userId: ticket.raisedByUserId },
              orderBy: { effectiveDate: 'desc' },
              select: { function: true },
            })
          : Promise.resolve(null),
        (this.prisma as any).organizationalAssignment?.findFirst
          ? (this.prisma as any).organizationalAssignment.findFirst({
              where: { userId: params.supporterUserId },
              orderBy: { effectiveDate: 'desc' },
              select: { function: true },
            })
          : Promise.resolve(null),
      ]);

      const slaCfg = {
        ...CANONICAL_POLICY_FALLBACKS[PolicyCategory.BLOCKER_SLA],
        ...(slaPolicy?.configurationValues || {}),
      };
      const holidaySet = new Set<string>(
        (holidays || []).map((h: any) => toIsoDate(new Date(h.holidayDate))),
      );
      const mode: SlaClockMode =
        ticket.slaClockMode === SlaClockMode.EMERGENCY_24_7
          ? SlaClockMode.EMERGENCY_24_7
          : SlaClockMode.BUSINESS_HOURS;
      const elapsedSeconds = this.getOperatingCalc().calculateActiveElapsedSeconds(
        new Date(ticket.raisedAt),
        now,
        mode,
        Array.isArray(ticket.pauseLogs) ? ticket.pauseLogs : [],
        holidaySet,
        slaCfg,
      );
      const severityKey = String(ticket.severity) as keyof typeof slaCfg.severityMinutes;
      const targetSeconds = Number(slaCfg.severityMinutes?.[severityKey] ?? 480) * 60;
      const isOnTime = elapsedSeconds <= targetSeconds;

      const rawBase = Number(
        pointCfg.blockerBasePoints?.[
          String(ticket.severity) as keyof typeof pointCfg.blockerBasePoints
        ] ?? 12,
      );
      const isCrossDivision = Boolean(
        reporterOrg?.function &&
          supporterOrg?.function &&
          reporterOrg.function !== supporterOrg.function,
      );
      const crossDivBonus =
        isOnTime && isCrossDivision ? Number(pointCfg.blockerCrossDivisionBonus ?? 5) : 0;
      const earnedBase = isOnTime ? rawBase : Math.round(rawBase * 0.5);
      const taskBaseAlreadyEarned = await this.getTaskBasePointsEarnedForBlocker(
        params.supporterUserId,
        ticket.id,
      );

      // Kurangi poin partial yang sudah pernah diterima penolong yang sama atau poin dasar tugas harian yang mengerjakan tiket ini
      let priorPartial = 0;
      if ((this.prisma as any).pointLedgerEntry?.findUnique) {
        const prevPartialEntry = await (this.prisma as any).pointLedgerEntry.findUnique({
          where: {
            idempotencyKey: `blocker-support-partial:${ticket.id}:${params.supporterUserId}`,
          },
          select: { pointsDelta: true, status: true },
        });
        if (prevPartialEntry && prevPartialEntry.status === PointLedgerStatus.APPROVED) {
          priorPartial = Number(prevPartialEntry.pointsDelta || 0);
        }
      }

      const netBase = Math.max(0, earnedBase - Math.max(priorPartial, taskBaseAlreadyEarned));
      awardedPoints = netBase + crossDivBonus;
      if (awardedPoints > 0) {
        await this.recordLedgerEntryIdempotent(this.prisma, {
          userId: params.supporterUserId,
          workDateStr,
          sourceType: PointSourceType.BLOCKER_SUPPORT,
          sourceEntityType: 'blocker_tickets',
          sourceEntityId: ticket.id,
          idempotencyKey: `blocker-support-resolve:${ticket.id}:${params.supporterUserId}`,
          pointsDelta: awardedPoints,
          status: PointLedgerStatus.APPROVED,
          projectCode: ticket.projectCodeReference || null,
          reasonCategory: isCrossDivision && isOnTime
            ? 'BLOCKER_SUPPORT_RESOLVE_CROSS_DIV'
            : 'BLOCKER_SUPPORT_RESOLVE',
          reasonNote: `Menuntaskan tiket Blocker (${ticket.severity}) melalui Beri Bantuan${isCrossDivision && isOnTime ? ' + Bonus Lintas Divisi' : ''}.`,
          actorUserId: params.actorUserId,
        });
      }
    }

    // Anti-kolusi: pasangan pelapor–penolong sama >= 4x dalam 1 bulan -> sorotan Head/HRGA
    // Mengabaikan seluruh baris siklus hidup sistem ([PIC_TRANSFER...], [HELP_INVITED...], dll.)
    if (
      (this.prisma as any).supportContribution?.findMany ||
      (this.prisma as any).supportContribution?.count
    ) {
      const monthStart = new Date(`${workDateStr.slice(0, 7)}-01T00:00:00.000Z`);
      const basePairWhere = {
        supporterUserId: params.supporterUserId,
        blocker: { raisedByUserId: ticket.raisedByUserId },
        reporterDecision: {
          in: [
            SupportReporterDecision.ACCEPT_AS_SUPPORT,
            SupportReporterDecision.RESOLVE_AND_CLOSE,
          ],
        },
        createdAt: { gte: monthStart },
      };

      let pairCount = 0;
      if ((this.prisma as any).supportContribution?.findMany) {
        const pairRows = await (this.prisma as any).supportContribution.findMany({
          where: basePairWhere,
          select: { id: true, actionTaken: true },
        });
        pairCount = (pairRows || []).filter(
          (row: any) => !this.isLifecycleSupportRow(row?.actionTaken),
        ).length;
      } else {
        pairCount = await (this.prisma as any).supportContribution.count({
          where: basePairWhere,
        });
      }

      if (pairCount >= 4) {
        await this.createIntegrityAlertIdempotent(this.prisma, {
          subjectUserId: params.supporterUserId,
          workDateStr,
          alertType: IntegrityAlertType.SUPPORT_PAIR_4X,
          relatedEntityType: 'blocker_tickets',
          relatedEntityId: ticket.id,
          idempotencyKey: `alert-support-pair:${workDateStr.slice(0, 7)}:${ticket.raisedByUserId}:${params.supporterUserId}`,
          summaryTitle: `Sorotan pasangan Beri Bantuan berulang (${pairCount}x bulan ini)`,
          detailPayload: {
            reporterUserId: ticket.raisedByUserId,
            supporterUserId: params.supporterUserId,
            pairCount,
          },
        });
      }
    }

    return { awardedPoints, decision: params.decision };
  }

  /**
   * Mendeteksi baris penanda siklus hidup sistem pada tabel support_contributions
   * agar tidak pernah dihitung sebagai kontribusi Beri Bantuan rekan kerja.
   */
  public isLifecycleSupportRow(actionTaken?: string | null): boolean {
    const normalized = String(actionTaken || '').trim();
    if (!normalized) return false;
    if (
      normalized === 'Dikembalikan oleh Pelapor (Belum Memadai)' ||
      normalized === 'Solusi Diberikan oleh Penanggung Jawab' ||
      normalized === 'Dikonfirmasi & Ditutup oleh Pelapor'
    ) {
      return true;
    }
    const lifecyclePrefixes = [
      '[PIC_TRANSFERRED]',
      '[PIC_TRANSFER_',
      '[HELP_INVITED',
      '[TICKET_PAUSED]',
      '[TIKET_DIJEDA]',
      '[TICKET_RESUMED]',
      '[TIKET_DILANJUTKAN]',
      '[SLA_MODE_CHANGED]',
      '[PIC_ACCEPTED_RISK]',
      '[SOLUSI PIC]',
      '[RISIKO DITERIMA',
      '[DITUTUP PELAPOR]',
      '[DIBUKA KEMBALI',
    ];
    return lifecyclePrefixes.some((prefix) => normalized.startsWith(prefix));
  }

  /**
   * Pengurangan #3A — Blocker Lewat Batas Waktu (1x per tiket saat batas waktu terlewati).
   */
  async recordBlockerSlaBreachPenalty(
    blocker: {
      id: string;
      assignedOwnerId: string;
      raisedByUserId: string;
      severity: BlockerSeverity;
      projectCodeReference?: string | null;
      isPaused?: boolean;
    },
    breachTime: Date,
  ) {
    if (!blocker.assignedOwnerId || blocker.isPaused) return null;
    const workDateStr = toIsoDate(breachTime);
    const pointCfg = await this.resolvePointPolicy(new Date(workDateStr));
    if (this.isBeforeEffectiveStartDate(workDateStr, pointCfg)) return null;

    // PIC cuti/sakit mendadak atau dispensasi resmi tidak dikenai pengurangan SLA
    const picUnavailable = await this.isUserOnApprovedLeaveOrExemption(
      blocker.assignedOwnerId,
      new Date(workDateStr),
    );
    if (picUnavailable) return null;

    // Jika tiket baru dialihkan ke PIC saat ini dalam kondisi batas waktu sudah terlewati sebelum pengalihan,
    // jangan membebankan penalti keterlambatan ke PIC baru (penalti sudah tercatat pada PIC lama).
    if ((this.prisma as any).auditLog?.findMany) {
      try {
        const transferLogs = await (this.prisma as any).auditLog.findMany({
          where: {
            actionCode: 'BLOCKER_PIC_TRANSFERRED',
            relatedEntityType: 'blocker_tickets',
            relatedEntityId: blocker.id,
          },
          orderBy: { timestamp: 'desc' },
          take: 5,
        });
        const breachedBeforeCurrentPic = (transferLogs || []).some((log: any) => {
          const val = log?.valueAfter as any;
          return (
            val?.slaAlreadyBreachedAtTransfer === true &&
            val?.toUserId === blocker.assignedOwnerId
          );
        });
        if (breachedBeforeCurrentPic) return null;
      } catch {
        // Lewati jika mock test tidak menyediakan query auditLog lengkap
      }
    }

    const penaltyAmt = Math.abs(
      Number(
        pointCfg.penaltyBlockerSlaBreach?.[
          String(blocker.severity) as keyof typeof pointCfg.penaltyBlockerSlaBreach
        ] ?? 10,
      ),
    );
    if (penaltyAmt <= 0) return null;

    return this.recordLedgerEntryIdempotent(this.prisma, {
      userId: blocker.assignedOwnerId,
      workDateStr,
      sourceType: PointSourceType.PENALTY_SLA_BREACH,
      sourceEntityType: 'blocker_tickets',
      sourceEntityId: blocker.id,
      idempotencyKey: `penalty-sla-breach:${blocker.id}`,
      pointsDelta: -penaltyAmt,
      status: PointLedgerStatus.APPROVED,
      projectCode: blocker.projectCodeReference || null,
      reasonCategory: 'BLOCKER_SLA_BREACH',
      reasonNote: `Tiket Blocker (${blocker.severity}) melewati batas waktu penanganan tanpa jeda sah (1x per tiket).`,
    });
  }

  /**
   * Pengurangan #3B — Jeda Kondisi Internal melewati janji > 24 jam kerja tanpa pembaruan (1x per kejadian jeda).
   */
  async recordInternalPauseOverduePenalty(params: {
    pauseLogId: string;
    blockerId: string;
    picUserId: string;
    projectCode?: string | null;
    detectedAt: Date;
  }) {
    const workDateStr = toIsoDate(params.detectedAt);
    const pointCfg = await this.resolvePointPolicy(new Date(workDateStr));
    if (this.isBeforeEffectiveStartDate(workDateStr, pointCfg)) return null;

    const picUnavailable = await this.isUserOnApprovedLeaveOrExemption(
      params.picUserId,
      new Date(workDateStr),
    );
    if (picUnavailable) return null;

    const penaltyAmt = Math.abs(Number(pointCfg.penaltyBlockerInternalPauseOverdue ?? 10));
    if (penaltyAmt <= 0) return null;

    return this.recordLedgerEntryIdempotent(this.prisma, {
      userId: params.picUserId,
      workDateStr,
      sourceType: PointSourceType.PENALTY_PAUSE_OVERDUE,
      sourceEntityType: 'blocker_pause_logs',
      sourceEntityId: params.pauseLogId,
      idempotencyKey: `penalty-pause-overdue:${params.pauseLogId}`,
      pointsDelta: -penaltyAmt,
      status: PointLedgerStatus.APPROVED,
      projectCode: params.projectCode || null,
      reasonCategory: 'BLOCKER_INTERNAL_PAUSE_OVERDUE',
      reasonNote: `Jeda Kondisi Internal pada tiket Blocker melewati janji (> 24 jam kerja tanpa pembaruan).`,
    });
  }

  /**
   * Pengurangan #1 — Tidak Mengisi Laporan Harian (`Tidak Lapor`) atau `0 Komitmen` Ditolak sebagai Pelanggaran.
   * Kejadian ke-1 di bulan tersebut untuk lupa isi biasa = 0 poin (pengingat); kejadian ke-2 dst. atau pelanggaran 0 Komitmen = -5 / -10.
   */
  async recordNoSubmissionPenalty(params: {
    userId: string;
    workDateStr: string;
    dailyRecordId?: string | null;
    scope: 'ONE_SESSION' | 'FULL_DAY';
    isZeroCommitmentViolation?: boolean;
    actorUserId?: string | null;
    note?: string;
  }) {
    const pointCfg = await this.resolvePointPolicy(new Date(params.workDateStr));
    if (this.isBeforeEffectiveStartDate(params.workDateStr, pointCfg)) {
      return { skippedBeforeEffectiveDate: true };
    }

    const workDate = new Date(params.workDateStr);
    // Pastikan bukan hari libur / akhir pekan & bukan sedang cuti/dispensasi
    const dayCtx = resolveCalendarDayContext({
      dateStr: params.workDateStr,
      holiday: (this.prisma as any).companyHoliday?.findFirst
        ? await (this.prisma as any).companyHoliday.findFirst({
            where: { holidayDate: workDate },
            select: { holidayName: true, expectedWorkOverride: true },
          })
        : null,
    });
    if (dayCtx.dayCategory !== 'REGULAR_WORKDAY') {
      return { skippedNonWorkday: true };
    }

    const onLeaveOrExemption = await this.isUserOnApprovedLeaveOrExemption(
      params.userId,
      workDate,
    );
    if (onLeaveOrExemption) {
      return { skippedLeaveOrExemption: true };
    }

    // Kecualikan karyawan tier EXEMPT (Direktur, Admin Sistem)
    if ((this.prisma as any).organizationalAssignment?.findFirst) {
      const activeOrg = await (this.prisma as any).organizationalAssignment.findFirst({
        where: {
          userId: params.userId,
          effectiveDate: { lte: workDate },
          OR: [{ endDate: null }, { endDate: { gte: workDate } }],
        },
        orderBy: { effectiveDate: 'desc' },
        select: { role: true, employmentStatus: true, jobTitle: true },
      });
      const tier = resolveDefaultPointTargetTier(
        activeOrg?.role,
        activeOrg?.employmentStatus,
        activeOrg?.jobTitle,
      );
      if (tier === PointTargetTier.EXEMPT) {
        return { skippedExemptTier: true };
      }
    }

    const idempotencyKey = params.isZeroCommitmentViolation
      ? `penalty-nosub-zero:${params.userId}:${params.workDateStr}`
      : `penalty-nosub:${params.userId}:${params.workDateStr}`;

    if ((this.prisma as any).pointLedgerEntry?.findUnique) {
      const exists = await (this.prisma as any).pointLedgerEntry.findUnique({
        where: { idempotencyKey },
      });
      if (exists) return exists;
    }

    const periodMonth = params.workDateStr.slice(0, 7);
    let priorMonthlyCount = 0;
    if (!params.isZeroCommitmentViolation && (this.prisma as any).pointLedgerEntry?.count) {
      priorMonthlyCount = await (this.prisma as any).pointLedgerEntry.count({
        where: {
          userId: params.userId,
          periodMonth,
          sourceType: PointSourceType.PENALTY_NOSUB,
          status: PointLedgerStatus.APPROVED,
        },
      });
    }

    const isFirstOffenseReminder = !params.isZeroCommitmentViolation && priorMonthlyCount === 0;
    const penaltyValue = isFirstOffenseReminder
      ? 0
      : -Math.abs(
          Number(
            params.scope === 'FULL_DAY'
              ? pointCfg.penaltyNoSubmissionFullDay ?? 10
              : pointCfg.penaltyNoSubmissionOneSession ?? 5,
          ),
        );

    const reasonCategory = params.isZeroCommitmentViolation
      ? 'ZERO_COMMITMENT_REJECTED_VIOLATION'
      : isFirstOffenseReminder
        ? 'NO_SUBMISSION_FIRST_REMINDER'
        : params.scope === 'FULL_DAY'
          ? 'NO_SUBMISSION_FULL_DAY'
          : 'NO_SUBMISSION_ONE_SESSION';

    const reasonNote =
      params.note ||
      (params.isZeroCommitmentViolation
        ? `Pengajuan 0 Komitmen (${params.workDateStr}) ditolak sebagai pelanggaran oleh atasan.`
        : isFirstOffenseReminder
          ? `Pengingat kejadian ke-1 Tidak Lapor bulan ini (${params.workDateStr}) — 0 poin pengurangan.`
          : params.scope === 'FULL_DAY'
            ? `Tidak mengisi Komitmen Pagi maupun Evaluasi Sore seharian (${params.workDateStr}).`
            : `Tidak mengisi 1 sesi laporan harian (${params.workDateStr}).`);

    return this.recordLedgerEntryIdempotent(this.prisma, {
      userId: params.userId,
      workDateStr: params.workDateStr,
      sourceType: PointSourceType.PENALTY_NOSUB,
      sourceEntityType: params.dailyRecordId ? 'daily_accountability_records' : 'users',
      sourceEntityId: params.dailyRecordId || params.userId,
      idempotencyKey,
      pointsDelta: penaltyValue,
      status: PointLedgerStatus.APPROVED,
      reasonCategory,
      reasonNote,
      actorUserId: params.actorUserId || null,
    });
  }

  /**
   * Membatalkan otomatis pengurangan `PENALTY_NOSUB` untuk rentang tanggal Cuti Resmi / Dispensasi Resmi (Bagian 4.1).
   */
  async reverseNoSubmissionForLeaveOrExemption(params: {
    userId: string;
    startDate: Date;
    endDate: Date | null;
    actorUserId: string;
    reasonLabel: string;
  }) {
    if (!(this.prisma as any).pointLedgerEntry?.findMany) return 0;
    const endBound = params.endDate || new Date('2099-12-31');
    const penalties = await (this.prisma as any).pointLedgerEntry.findMany({
      where: {
        userId: params.userId,
        sourceType: PointSourceType.PENALTY_NOSUB,
        status: PointLedgerStatus.APPROVED,
        workDate: {
          gte: params.startDate,
          lte: endBound,
        },
      },
    });
    let reversedCount = 0;
    for (const entry of penalties || []) {
      await this.reverseLedgerEntrySafely(
        this.prisma,
        entry,
        params.actorUserId,
        'LEAVE_OR_EXEMPTION_REVERSAL',
        params.reasonLabel,
      );
      reversedCount += 1;
    }
    return reversedCount;
  }

  /**
   * Helper mendeteksi jeda kondisi internal aktif yang melewati > 24 jam kerja tanpa pembaruan.
   */
  async evaluateOverdueInternalPauses(now: Date) {
    if (!(this.prisma as any).blockerPauseLog?.findMany) return 0;
    const [slaPolicy, holidays] = await Promise.all([
      this.policyService.getActivePolicy(PolicyCategory.BLOCKER_SLA, now).catch(() => ({
        configurationValues: CANONICAL_POLICY_FALLBACKS[PolicyCategory.BLOCKER_SLA],
      })),
      (this.prisma as any).companyHoliday?.findMany
        ? (this.prisma as any).companyHoliday.findMany({ select: { holidayDate: true } })
        : Promise.resolve([]),
    ]);
    const slaCfg = {
      ...CANONICAL_POLICY_FALLBACKS[PolicyCategory.BLOCKER_SLA],
      ...(slaPolicy?.configurationValues || {}),
    };
    const holidaySet = new Set<string>(
      (holidays || []).map((h: any) => toIsoDate(new Date(h.holidayDate))),
    );

    const openInternalPauses = await (this.prisma as any).blockerPauseLog.findMany({
      where: {
        category: BlockerPauseCategory.INTERNAL_JUSTIFIED,
        resumedAt: null,
        expectedResumeAt: { lt: now },
      },
      include: {
        blocker: {
          select: {
            id: true,
            assignedOwnerId: true,
            projectCodeReference: true,
            status: true,
          },
        },
      },
    });

    let penalized = 0;
    for (const log of openInternalPauses || []) {
      if (!log.blocker || !log.blocker.assignedOwnerId || !log.expectedResumeAt) continue;
      if (log.blocker.status === BlockerStatus.CLOSED || log.blocker.status === BlockerStatus.RESOLVED) {
        continue;
      }
      const overdueSec = this.getOperatingCalc().calculateActiveElapsedSeconds(
        new Date(log.expectedResumeAt),
        now,
        SlaClockMode.BUSINESS_HOURS,
        [],
        holidaySet,
        slaCfg,
      );
      if (overdueSec > 24 * 3600) {
        const res = await this.recordInternalPauseOverduePenalty({
          pauseLogId: log.id,
          blockerId: log.blocker.id,
          picUserId: log.blocker.assignedOwnerId,
          projectCode: log.blocker.projectCodeReference || null,
          detectedAt: now,
        });
        if (res) penalized += 1;
      }
    }
    return penalized;
  }

  /**
   * Menghitung entri PENDING_MANAGER_REVIEW ketika karyawan mengirim Laporan Lembur terpisah (/daily/overtime).
   * - Poin dicatat pada bulan sesuai `workDate` (tanggal lembur).
   * - Bila outcome === COMPLETED atau (ADDITIONAL_PROGRESS pada tugas baru / sumber NOT_COMPLETED),
   *   poin dasar/selisih rantai + bonus prioritas dihitung dengan anti-dobel Blocker (K-07).
   * - Poin tambahan lembur (+overtimeBonusPoints) selalu masuk sebagai entri terpisah (K-02).
   */
  async processOvertimeReportSubmitted(overtimeReportId: string) {
    if (!(this.prisma as any).overtimeReport?.findUnique) return null;
    const report: any = await (this.prisma as any).overtimeReport.findUnique({
      where: { id: overtimeReportId },
    });
    if (!report) return null;

    const workDateStr = toIsoDate(new Date(report.workDate));
    const pointCfg = await this.resolvePointPolicy(new Date(workDateStr));
    if (this.isBeforeEffectiveStartDate(workDateStr, pointCfg)) {
      return { skippedBeforeEffectiveDate: true };
    }

    const mappedOutcome =
      report.outcome === OvertimeOutcome.COMPLETED
        ? CommitmentOutcome.COMPLETED
        : report.outcome === OvertimeOutcome.ADDITIONAL_PROGRESS
          ? CommitmentOutcome.PARTIALLY_COMPLETED
          : CommitmentOutcome.NOT_COMPLETED;

    const chainRootId = report.chainRootId || report.id;
    const weight: WorkWeight = report.approvedWeight || report.weight || WorkWeight.MEDIUM;
    const priorityLevel: TaskPriorityLevel = report.priorityLevel || TaskPriorityLevel.NORMAL;

    let basePointsDelta = 0;
    let priorityBonusPoints = 0;

    if (report.weightApprovalStatus === PointApprovalStatus.PENDING) {
      let sourceCarryOverDays = 0;
      let sourceHasActiveBlocker = false;
      if (report.sourceCommitmentId && (this.prisma as any).commitment?.findUnique) {
        const srcCmt = await (this.prisma as any).commitment.findUnique({
          where: { id: report.sourceCommitmentId },
          include: { dailyRecord: true, blockers: { select: { id: true, status: true } } },
        });
        if (srcCmt) {
          sourceCarryOverDays = Number(srcCmt.carryOverDaysCount || 0);
          const srcMeta = (srcCmt.dailyRecord?.orgContextSnapshot as any)?.commitmentMeta || {};
          const { effectiveHinderedId } = this.resolveCommitmentBlockerContext(srcCmt, srcMeta);
          sourceHasActiveBlocker =
            (srcCmt.blockers || []).some((b: any) => ACTIVE_BLOCKER_STATUSES.has(String(b.status))) ||
            (effectiveHinderedId ? await this.isBlockerIdActive(effectiveHinderedId) : false);
        }
      } else if (report.sourceAdditionalWorkId && (this.prisma as any).additionalWork?.findUnique) {
        const srcAw = await (this.prisma as any).additionalWork.findUnique({
          where: { id: report.sourceAdditionalWorkId },
          include: { dailyRecord: true },
        });
        if (srcAw) {
          const srcMeta = (srcAw.dailyRecord?.orgContextSnapshot as any)?.additionalWorkMeta || {};
          const { effectiveHinderedId } = this.resolveAdditionalWorkBlockerContext(srcAw, srcMeta);
          sourceHasActiveBlocker = effectiveHinderedId
            ? await this.isBlockerIdActive(effectiveHinderedId)
            : false;
        }
      }

      const [priorOut, blockerBase, priorityGraceDays] = await Promise.all([
        this.getPriorApprovedChainOutput(report.userId, chainRootId, report.id, this.prisma, true),
        report.linkedBlockerId
          ? this.getBlockerBasePointsEarnedByUser(report.userId, report.linkedBlockerId, this.prisma, {
              excludeEntityId: report.id,
              crossDivBonus: Number(pointCfg.blockerCrossDivisionBonus ?? 5),
            })
          : Promise.resolve(0),
        report.sourceCommitmentId &&
        sourceCarryOverDays > 0 &&
        priorityLevel === TaskPriorityLevel.HIGH
          ? this.countPriorDisplacedGraceDaysOnChain(
              report.userId,
              chainRootId,
              workDateStr,
              this.prisma,
            )
          : Promise.resolve(0),
      ]);
      const calc = this.computeTaskOutputPoints({
        outcome: mappedOutcome,
        finalWeight: weight,
        priorityLevel,
        carryOverDaysCount: sourceCarryOverDays,
        reason: null,
        hasActiveBlockerForPriorityGrace: sourceHasActiveBlocker,
        priorityGraceDays,
        priorApprovedChainBasePoints: priorOut.priorBasePoints,
        priorPartialCountOnChain: priorOut.priorPartialCount,
        blockerBaseAlreadyEarned: blockerBase,
        isOvertimeClaim: true,
        isHolidayWorkClaim: false,
        pointCfg,
      });
      basePointsDelta = calc.basePointsDelta;
      priorityBonusPoints = calc.priorityBonusPoints;

      if (basePointsDelta > 0) {
        const srcType =
          mappedOutcome === CommitmentOutcome.COMPLETED
            ? PointSourceType.OUTPUT_BASE
            : PointSourceType.OUTPUT_PARTIAL;
        await this.recordLedgerEntryIdempotent(this.prisma, {
          userId: report.userId,
          workDateStr,
          sourceType: srcType,
          sourceEntityType: 'overtime_reports',
          sourceEntityId: report.id,
          chainRootId,
          idempotencyKey: `output:overtime_reports:${report.id}:${srcType}`,
          pointsDelta: basePointsDelta,
          status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
          projectCode: report.projectCode || null,
          reasonCategory:
            mappedOutcome === CommitmentOutcome.COMPLETED
              ? 'OVERTIME_TASK_COMPLETED_PENDING'
              : 'OVERTIME_TASK_PARTIAL_PENDING',
          reasonNote: `Hasil Laporan Lembur (${report.startTime}–${report.endTime} WIB): "${String(report.taskText).slice(0, 140)}"`,
        });
      }

      if (priorityBonusPoints > 0) {
        await this.recordLedgerEntryIdempotent(this.prisma, {
          userId: report.userId,
          workDateStr,
          sourceType: PointSourceType.PRIORITY_BONUS,
          sourceEntityType: 'overtime_reports',
          sourceEntityId: report.id,
          chainRootId,
          idempotencyKey: `priority:overtime_reports:${report.id}`,
          pointsDelta: priorityBonusPoints,
          status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
          projectCode: report.projectCode || null,
          reasonCategory: 'PRIORITY_HIGH_BONUS',
          reasonNote: `Bonus Prioritas Tinggi Laporan Lembur: "${String(report.taskText).slice(0, 140)}"`,
        });
      }
    }

    let overtimeBonusPoints = 0;
    const configuredOvertimeBonus = Number(pointCfg.overtimeBonusPoints ?? 5);
    if (
      configuredOvertimeBonus > 0 &&
      report.overtimeApprovalStatus === PointApprovalStatus.PENDING
    ) {
      let existingDailyOvertimeBonus: any = null;
      if ((this.prisma as any).pointLedgerEntry?.findFirst) {
        existingDailyOvertimeBonus = await (this.prisma as any).pointLedgerEntry.findFirst({
          where: {
            userId: report.userId,
            workDate: new Date(workDateStr),
            sourceType: PointSourceType.OVERTIME_BONUS,
            sourceEntityId: { not: report.id },
            status: {
              in: [PointLedgerStatus.PENDING_MANAGER_REVIEW, PointLedgerStatus.APPROVED],
            },
          },
          select: { id: true },
        });
      }
      if (!existingDailyOvertimeBonus) {
        overtimeBonusPoints = configuredOvertimeBonus;
        await this.recordLedgerEntryIdempotent(this.prisma, {
          userId: report.userId,
          workDateStr,
          sourceType: PointSourceType.OVERTIME_BONUS,
          sourceEntityType: 'overtime_reports',
          sourceEntityId: report.id,
          chainRootId,
          idempotencyKey: `overtime:overtime_reports:${report.id}`,
          pointsDelta: overtimeBonusPoints,
          status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
          projectCode: report.projectCode || null,
          reasonCategory: 'OVERTIME_BONUS',
          reasonNote: `Klaim Tambahan Lembur (${report.startTime}–${report.endTime} WIB): "${String(report.overtimeNote || report.taskText).slice(0, 140)}"`,
        });
      }
    }

    return {
      overtimeReportId: report.id,
      basePointsDelta,
      priorityBonusPoints,
      overtimeBonusPoints,
    };
  }

  /**
   * Menyelesaikan keputusan atasan atas Bobot/Hasil dan/atau Tambahan Lembur pada `overtime_reports` secara terpisah (K-02).
   */
  async settleOvertimeReportDecision(params: {
    overtimeReportId: string;
    reviewerUserId: string;
    weightDecision?: 'APPROVE' | 'REVISE';
    revisedWeight?: WorkWeight;
    weightReviewNote?: string;
    timeBonusDecision?: 'APPROVE' | 'REJECT';
    timeBonusReviewNote?: string;
  }) {
    const now = this.clockService.now();

    // Bila ini Laporan Lembur lanjutan dan bobot tugas sumber siang hari masih menunggu persetujuan,
    // selesaikan bobot tugas sumber lebih dulu agar cicilan siang & selisih lembur cair berurutan tanpa salah status.
    if (params.weightDecision && (this.prisma as any).overtimeReport?.findUnique) {
      const preReport: any = await (this.prisma as any).overtimeReport.findUnique({
        where: { id: params.overtimeReportId },
        select: {
          sourceCommitmentId: true,
          sourceAdditionalWorkId: true,
          weightApprovalStatus: true,
        },
      });
      if (preReport && preReport.weightApprovalStatus !== PointApprovalStatus.NOT_REQUIRED) {
        if (preReport.sourceCommitmentId && (this.prisma as any).commitment?.findUnique) {
          const srcCmt = await (this.prisma as any).commitment.findUnique({
            where: { id: preReport.sourceCommitmentId },
            select: { id: true, weightApprovalStatus: true },
          });
          if (srcCmt?.weightApprovalStatus === PointApprovalStatus.PENDING) {
            await this.settleTaskReviewDecision({
              entityType: 'commitments',
              entityId: srcCmt.id,
              reviewerUserId: params.reviewerUserId,
              weightDecision: 'APPROVE',
            });
          }
        } else if (
          preReport.sourceAdditionalWorkId &&
          (this.prisma as any).additionalWork?.findUnique
        ) {
          const srcAw = await (this.prisma as any).additionalWork.findUnique({
            where: { id: preReport.sourceAdditionalWorkId },
            select: { id: true, weightApprovalStatus: true },
          });
          if (srcAw?.weightApprovalStatus === PointApprovalStatus.PENDING) {
            await this.settleTaskReviewDecision({
              entityType: 'additional_works',
              entityId: srcAw.id,
              reviewerUserId: params.reviewerUserId,
              weightDecision: 'APPROVE',
            });
          }
        }
      }
    }

    return this.prisma.$transaction(async (tx: any) => {
      const report: any = await tx.overtimeReport.findUnique({
        where: { id: params.overtimeReportId },
      });
      if (!report) return null;

      const workDateStr = toIsoDate(new Date(report.workDate));
      const pointCfg = await this.resolvePointPolicy(new Date(workDateStr));
      const chainRootId = report.chainRootId || report.id;
      const updates: Record<string, any> = {};

      let finalWeight: WorkWeight = report.approvedWeight || report.weight || WorkWeight.MEDIUM;
      let weightPointsSettled = 0;

      if (params.weightDecision && report.weightApprovalStatus !== PointApprovalStatus.NOT_REQUIRED) {
        if (params.weightDecision === 'REVISE' && params.revisedWeight) {
          finalWeight = params.revisedWeight;
          updates.approvedWeight = params.revisedWeight;
          updates.weightApprovalStatus = PointApprovalStatus.REVISED;
        } else {
          updates.approvedWeight = finalWeight;
          updates.weightApprovalStatus = PointApprovalStatus.APPROVED;
        }
        updates.weightReviewedById = params.reviewerUserId;
        updates.weightReviewedAt = now;
        if (params.weightReviewNote) updates.weightReviewNote = params.weightReviewNote;

        const mappedOutcome =
          report.outcome === OvertimeOutcome.COMPLETED
            ? CommitmentOutcome.COMPLETED
            : report.outcome === OvertimeOutcome.ADDITIONAL_PROGRESS
              ? CommitmentOutcome.PARTIALLY_COMPLETED
              : CommitmentOutcome.NOT_COMPLETED;

        let sourceCarryOverDays = 0;
        let sourceHasActiveBlocker = false;
        if (report.sourceCommitmentId && tx.commitment?.findUnique) {
          const srcCmt = await tx.commitment.findUnique({
            where: { id: report.sourceCommitmentId },
            include: { dailyRecord: true, blockers: { select: { id: true, status: true } } },
          });
          if (srcCmt) {
            sourceCarryOverDays = Number(srcCmt.carryOverDaysCount || 0);
            const srcMeta = (srcCmt.dailyRecord?.orgContextSnapshot as any)?.commitmentMeta || {};
            const { effectiveHinderedId } = this.resolveCommitmentBlockerContext(srcCmt, srcMeta);
            sourceHasActiveBlocker =
              (srcCmt.blockers || []).some((b: any) => ACTIVE_BLOCKER_STATUSES.has(String(b.status))) ||
              (effectiveHinderedId ? await this.isBlockerIdActive(effectiveHinderedId, tx) : false);
          }
        } else if (report.sourceAdditionalWorkId && tx.additionalWork?.findUnique) {
          const srcAw = await tx.additionalWork.findUnique({
            where: { id: report.sourceAdditionalWorkId },
            include: { dailyRecord: true },
          });
          if (srcAw) {
            const srcMeta = (srcAw.dailyRecord?.orgContextSnapshot as any)?.additionalWorkMeta || {};
            const { effectiveHinderedId } = this.resolveAdditionalWorkBlockerContext(srcAw, srcMeta);
            sourceHasActiveBlocker = effectiveHinderedId
              ? await this.isBlockerIdActive(effectiveHinderedId, tx)
              : false;
          }
        }

        const [priorOut, blockerBase, priorityGraceDays] = await Promise.all([
          this.getPriorApprovedChainOutput(report.userId, chainRootId, report.id, tx, false),
          report.linkedBlockerId
            ? this.getBlockerBasePointsEarnedByUser(report.userId, report.linkedBlockerId, tx, {
                excludeEntityId: report.id,
                crossDivBonus: Number(pointCfg.blockerCrossDivisionBonus ?? 5),
              })
            : Promise.resolve(0),
          report.sourceCommitmentId &&
          sourceCarryOverDays > 0 &&
          (report.priorityLevel || TaskPriorityLevel.NORMAL) === TaskPriorityLevel.HIGH
            ? this.countPriorDisplacedGraceDaysOnChain(
                report.userId,
                chainRootId,
                workDateStr,
                tx,
              )
            : Promise.resolve(0),
        ]);

        const calc = this.computeTaskOutputPoints({
          outcome: mappedOutcome,
          finalWeight,
          priorityLevel: report.priorityLevel || TaskPriorityLevel.NORMAL,
          carryOverDaysCount: sourceCarryOverDays,
          reason: null,
          hasActiveBlockerForPriorityGrace: sourceHasActiveBlocker,
          priorityGraceDays,
          priorApprovedChainBasePoints: priorOut.priorBasePoints,
          priorPartialCountOnChain: priorOut.priorPartialCount,
          blockerBaseAlreadyEarned: blockerBase,
          isOvertimeClaim: true,
          isHolidayWorkClaim: false,
          pointCfg,
        });

        const srcType =
          mappedOutcome === CommitmentOutcome.COMPLETED
            ? PointSourceType.OUTPUT_BASE
            : PointSourceType.OUTPUT_PARTIAL;

        await this.settleOrReconcileTaskEntry(tx, {
          userId: report.userId,
          workDateStr,
          entityType: 'overtime_reports',
          entityId: report.id,
          chainRootId,
          idempotencyKey: `output:overtime_reports:${report.id}:${srcType}`,
          sourceType: srcType,
          targetDelta: calc.basePointsDelta,
          reviewerUserId: params.reviewerUserId,
          projectCode: report.projectCode || null,
          reasonCategory:
            params.weightDecision === 'REVISE'
              ? 'OVERTIME_TASK_WEIGHT_REVISED'
              : 'OVERTIME_TASK_OUTPUT_APPROVED',
          reasonNote: `Hasil Laporan Lembur (${report.startTime}–${report.endTime} WIB · Bobot ${getWorkWeightLabel(finalWeight)}): "${String(report.taskText).slice(0, 120)}"${params.weightReviewNote ? ` — ${params.weightReviewNote}` : ''}`,
          now,
        });

        await this.settleOrReconcileTaskEntry(tx, {
          userId: report.userId,
          workDateStr,
          entityType: 'overtime_reports',
          entityId: report.id,
          chainRootId,
          idempotencyKey: `priority:overtime_reports:${report.id}`,
          sourceType: PointSourceType.PRIORITY_BONUS,
          targetDelta: calc.priorityBonusPoints,
          reviewerUserId: params.reviewerUserId,
          projectCode: report.projectCode || null,
          reasonCategory: 'PRIORITY_HIGH_BONUS',
          reasonNote: `Bonus Prioritas Tinggi Laporan Lembur (${getWorkWeightLabel(finalWeight)}): "${String(report.taskText).slice(0, 120)}"`,
          now,
        });

        weightPointsSettled = calc.basePointsDelta + calc.priorityBonusPoints;
      }

      let timeBonusSettled = 0;
      if (params.timeBonusDecision) {
        const overtimeBonusPts = Number(pointCfg.overtimeBonusPoints ?? 5);
        updates.overtimeApprovalStatus =
          params.timeBonusDecision === 'APPROVE'
            ? PointApprovalStatus.APPROVED
            : PointApprovalStatus.REJECTED;
        updates.timeBonusReviewedById = params.reviewerUserId;
        updates.timeBonusReviewedAt = now;
        if (params.timeBonusReviewNote) updates.timeBonusReviewNote = params.timeBonusReviewNote;

        const desiredTimePts = params.timeBonusDecision === 'APPROVE' ? overtimeBonusPts : 0;
        await this.settleOrReconcileTaskEntry(tx, {
          userId: report.userId,
          workDateStr,
          entityType: 'overtime_reports',
          entityId: report.id,
          chainRootId,
          idempotencyKey: `overtime:overtime_reports:${report.id}`,
          sourceType: PointSourceType.OVERTIME_BONUS,
          targetDelta: desiredTimePts,
          rejectWhenZero: params.timeBonusDecision === 'REJECT',
          reviewerUserId: params.reviewerUserId,
          projectCode: report.projectCode || null,
          reasonCategory:
            params.timeBonusDecision === 'APPROVE'
              ? 'OVERTIME_BONUS_APPROVED'
              : 'OVERTIME_BONUS_REJECTED',
          reasonNote:
            params.timeBonusDecision === 'APPROVE'
              ? `Tambahan Lembur disetujui (${report.startTime}–${report.endTime} WIB): "${String(report.overtimeNote || report.taskText).slice(0, 120)}"`
              : `Tambahan Lembur ditolak: ${params.timeBonusReviewNote || 'Tidak memenuhi syarat lembur'}`,
          now,
        });
        timeBonusSettled = desiredTimePts;
      }

      if (Object.keys(updates).length > 0) {
        await tx.overtimeReport.update({
          where: { id: report.id },
          data: updates,
        });
      }

      return {
        entityType: 'overtime_reports',
        entityId: report.id,
        finalWeight,
        weightPointsSettled,
        timeBonusSettled,
      };
    });
  }
}
