import { HttpStatus, Injectable } from '@nestjs/common';
import {
  CanonicalRole,
  NotificationChannel,
  NotificationStatus,
  PointDisputeStatus,
  PointLedgerStatus,
  PointSourceType,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { PointTargetCalculatorService } from './point-target-calculator.service';
import { PointLedgerEngineService } from './point-ledger-engine.service';
import {
  CreatePointDisputeDto,
  EscalatePointDisputeDto,
} from '../dto/my-points.dto';

function toIsoDate(d: Date | string): string {
  return (d instanceof Date ? d : new Date(d)).toISOString().split('T')[0];
}

function toIsoDateInJakarta(d: Date | string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d instanceof Date ? d : new Date(d));
}

function validateEvidenceUrlOptional(raw?: string | null): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (!/^https?:\/\/\S+$/i.test(trimmed)) {
    throw new AppException({
      code: ErrorCode.VALIDATION_FAILED,
      message: 'Tautan bukti pendukung harus diawali dengan http:// atau https://.',
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }
  return trimmed;
}

function translateAiTriggerForEmployee(trigger: string): string {
  switch (trigger) {
    case 'VERY_HIGH_REQUIRED':
      return 'Bobot Very High wajib diperiksa atasan';
    case 'EXCEEDED_SELF_HIGH_QUOTA':
      return 'Melebihi batas harian Prioritas Tinggi pilihan sendiri';
    case 'LOW_TASK_SPLITTING':
      return 'Banyak tugas Low mandiri pada hari yang sama perlu dicek atasan';
    case 'ABNORMAL_HEAVY_RATIO':
      return 'Pola bobot tinggi perlu diverifikasi atasan';
    case 'AI_FALLBACK':
      return 'Layanan AI sedang tidak tersedia — dialihkan ke pemeriksaan atasan';
    case 'AI_WEIGHT_MISMATCH':
      return 'Bobot pilihan berbeda dari saran acuan AI';
    case 'AI_LOW_CONFIDENCE':
      return 'Saran AI belum cukup yakin sehingga perlu diperiksa atasan';
    default:
      return 'Menunggu pemeriksaan atasan';
  }
}

@Injectable()
export class MyPointsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly targetCalculator: PointTargetCalculatorService,
    private readonly pointLedgerEngine: PointLedgerEngineService,
  ) {}

  private async loadHolidaySet(): Promise<Set<string>> {
    if (!(this.prisma as any).companyHoliday?.findMany) return new Set<string>();
    const rows = await (this.prisma as any).companyHoliday.findMany({
      select: { holidayDate: true },
    });
    return new Set<string>((rows || []).map((r: any) => toIsoDate(new Date(r.holidayDate))));
  }

  /**
   * Mengambil Rapor Poin Bulanan milik karyawan yang sedang login (`/points/me`):
   * - 3 angka utama (`Poin Kinerja (+)`, `Pengurangan (-)`, `Skor Bersih & % Target`)
   * - Rincian target dinamis (Hari Kerja Kalender, Libur Kantor, Cuti, Dispensasi, Hari Kerja Aktif)
   * - Kotak `Menunggu Persetujuan Atasan` (Keputusan #6)
   * - Riwayat catatan poin lengkap dengan status tombol `Ajukan Klarifikasi (2 Hari Kerja)` & `Ajukan Banding`
   * - Daftar Klarifikasi & Banding milik karyawan pada bulan tersebut.
   */
  async getMyPointReport(userId: string, periodMonthParam?: string) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const periodMonth = (periodMonthParam || todayStr.slice(0, 7)).trim();
    if (!/^\d{4}-\d{2}$/.test(periodMonth)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Format bulan periode harus YYYY-MM (contoh: 2026-12).',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const pointCfg = await this.targetCalculator.resolvePointPolicy(new Date(`${periodMonth}-01`));
    const disputeWindowWorkdays = Math.max(1, Number(pointCfg.disputeWindowWorkdays ?? 2));

    const [targetCalc, closedSnapshot, entries, disputes, holidaySet] = await Promise.all([
      this.targetCalculator.calculateMonthlyTarget(userId, periodMonth, pointCfg),
      (this.prisma as any).monthlyPointClosing?.findUnique
        ? (this.prisma as any).monthlyPointClosing.findUnique({
            where: { periodMonth_userId: { periodMonth, userId } },
          })
        : Promise.resolve(null),
      (this.prisma as any).pointLedgerEntry?.findMany
        ? (this.prisma as any).pointLedgerEntry.findMany({
            where: { userId, periodMonth },
            include: {
              actor: { select: { id: true, fullName: true } },
              approvedBy: { select: { id: true, fullName: true } },
            },
            orderBy: [{ workDate: 'desc' }, { createdAt: 'desc' }],
          })
        : Promise.resolve([]),
      (this.prisma as any).pointDispute?.findMany
        ? (this.prisma as any).pointDispute.findMany({
            where: { requesterUserId: userId, periodMonth },
            include: {
              assignedReviewer: { select: { id: true, fullName: true } },
              escalatedTo: { select: { id: true, fullName: true } },
              escalationResolvedBy: { select: { id: true, fullName: true } },
            },
            orderBy: [{ createdAt: 'desc' }],
          })
        : Promise.resolve([]),
      this.loadHolidaySet(),
    ]);

    const disputeByLedgerId = new Map<string, any>();
    for (const d of disputes || []) {
      if (d?.ledgerEntryId) {
        disputeByLedgerId.set(d.ledgerEntryId, d);
      }
    }

    let grossPositivePoints = 0;
    let totalPenaltyPoints = 0;
    let penaltyCount = 0;
    let pendingManagerCount = 0;
    let pendingManagerPotentialPoints = 0;
    let pendingDirectorCount = 0;

    const breakdown = {
      dailyOutput: 0,
      overtimeAndHoliday: 0,
      blockerAndSupport: 0,
      discipline: 0,
      manualAndReversal: 0,
      penalties: 0,
    };

    // Usulan pengurangan berat yang belum disetujui Direktur (atau ditolak Direktur) bersifat internal pimpinan
    // dan tidak ditampilkan di Rapor Poin Saya milik karyawan sampai resmi disahkan Direktur.
    const visibleEntries = (entries || []).filter((e: any) => {
      if (e.status === PointLedgerStatus.PENDING_DIRECTOR_APPROVAL) return false;
      if (e.status === PointLedgerStatus.REJECTED && Number(e.pointsDelta || 0) < 0) {
        return false;
      }
      return true;
    });

    // Fase 4: 1 batch lookup ringan (tanpa N+1) untuk menampilkan transparansi status AI di Rapor Poin Saya
    const commitmentIds = Array.from(
      new Set(
        visibleEntries
          .filter((e: any) => e.sourceEntityType === 'commitments' && e.sourceEntityId)
          .map((e: any) => String(e.sourceEntityId)),
      ),
    );
    const additionalWorkIds = Array.from(
      new Set(
        visibleEntries
          .filter((e: any) => e.sourceEntityType === 'additional_works' && e.sourceEntityId)
          .map((e: any) => String(e.sourceEntityId)),
      ),
    );

    const [commitmentAiRows, additionalWorkAiRows] = await Promise.all([
      commitmentIds.length > 0 && (this.prisma as any).commitment?.findMany
        ? (this.prisma as any).commitment
            .findMany({
              where: { id: { in: commitmentIds } },
              select: {
                id: true,
                weightAutoApprovedByAi: true,
                aiReviewTriggers: true,
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      additionalWorkIds.length > 0 && (this.prisma as any).additionalWork?.findMany
        ? (this.prisma as any).additionalWork
            .findMany({
              where: { id: { in: additionalWorkIds } },
              select: {
                id: true,
                weightAutoApprovedByAi: true,
                aiReviewTriggers: true,
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const taskAiMetaByKey = new Map<
      string,
      { weightAutoApprovedByAi: boolean; aiReviewTriggers: string[] }
    >();
    for (const r of commitmentAiRows || []) {
      taskAiMetaByKey.set(`commitments:${r.id}`, {
        weightAutoApprovedByAi: Boolean(r.weightAutoApprovedByAi),
        aiReviewTriggers: Array.isArray(r.aiReviewTriggers)
          ? r.aiReviewTriggers.map((t: any) => String(t))
          : [],
      });
    }
    for (const r of additionalWorkAiRows || []) {
      taskAiMetaByKey.set(`additional_works:${r.id}`, {
        weightAutoApprovedByAi: Boolean(r.weightAutoApprovedByAi),
        aiReviewTriggers: Array.isArray(r.aiReviewTriggers)
          ? r.aiReviewTriggers.map((t: any) => String(t))
          : [],
      });
    }

    const transactions = visibleEntries.map((e: any) => {
      const delta = Number(e.pointsDelta || 0);
      const workDateStr = toIsoDate(e.workDate);

      if (e.status === PointLedgerStatus.APPROVED) {
        if (delta > 0) {
          grossPositivePoints += delta;
        } else if (delta < 0) {
          totalPenaltyPoints += Math.abs(delta);
          penaltyCount += 1;
        }

        switch (e.sourceType) {
          case PointSourceType.OUTPUT_BASE:
          case PointSourceType.OUTPUT_PARTIAL:
          case PointSourceType.PRIORITY_BONUS:
            breakdown.dailyOutput += delta;
            break;
          case PointSourceType.OVERTIME_BONUS:
          case PointSourceType.HOLIDAY_WORK_BONUS:
            breakdown.overtimeAndHoliday += delta;
            break;
          case PointSourceType.BLOCKER_PIC:
          case PointSourceType.BLOCKER_FAST_BONUS:
          case PointSourceType.BLOCKER_SUPPORT:
            breakdown.blockerAndSupport += delta;
            break;
          case PointSourceType.DISCIPLINE_ONTIME:
            breakdown.discipline += delta;
            break;
          case PointSourceType.MANUAL_ADJUSTMENT:
          case PointSourceType.PROJECT_CONTRIBUTION:
          case PointSourceType.CORRECTION_REVERSAL:
            breakdown.manualAndReversal += delta;
            break;
          default:
            if (delta < 0) breakdown.penalties += delta;
            break;
        }
      } else if (e.status === PointLedgerStatus.PENDING_MANAGER_REVIEW) {
        pendingManagerCount += 1;
        if (delta > 0) pendingManagerPotentialPoints += delta;
      }

      const existingDispute = disputeByLedgerId.get(e.id) || null;
      const entryRefDateStr = e.approvedAt
        ? toIsoDateInJakarta(e.approvedAt)
        : e.createdAt
          ? toIsoDateInJakarta(e.createdAt)
          : workDateStr;
      const workdaysSinceEntry = this.targetCalculator.countWorkdaysAfter(
        entryRefDateStr,
        todayStr,
        holidaySet,
      );

      const isDisputableStatus =
        e.status === PointLedgerStatus.APPROVED || e.status === PointLedgerStatus.REJECTED;
      const isDisputableEntry =
        delta < 0 ||
        e.status === PointLedgerStatus.REJECTED ||
        e.sourceType === PointSourceType.MANUAL_ADJUSTMENT ||
        e.sourceType === PointSourceType.PROJECT_CONTRIBUTION ||
        e.sourceType === PointSourceType.CORRECTION_REVERSAL ||
        e.sourceType === PointSourceType.OUTPUT_BASE ||
        e.sourceType === PointSourceType.OUTPUT_PARTIAL ||
        e.sourceType === PointSourceType.OVERTIME_BONUS ||
        e.sourceType === PointSourceType.HOLIDAY_WORK_BONUS;

      let objectContextLabel: string | null = null;
      if (e.sourceEntityType === 'commitments') {
        objectContextLabel = 'Komitmen Pagi';
      } else if (e.sourceEntityType === 'additional_works') {
        objectContextLabel = 'Pekerjaan Tambahan';
      } else if (e.sourceEntityType === 'overtime_reports') {
        objectContextLabel = 'Laporan Lembur';
      } else if (e.sourceEntityType === 'blocker_tickets' && e.sourceEntityId) {
        objectContextLabel = `Tiket Blocker #BLK-${String(e.sourceEntityId).slice(0, 6).toUpperCase()}`;
      } else if (e.sourceEntityType === 'projects' && e.projectCode) {
        objectContextLabel = `Proyek ${e.projectCode}`;
      } else if (e.sourceEntityType === 'performance_reviews') {
        objectContextLabel = `Evaluasi Performa (${e.periodMonth})`;
      } else if (e.sourceType === PointSourceType.CORRECTION_REVERSAL) {
        objectContextLabel = 'Koreksi / Pembatalan Catatan Poin';
      }

      const canDispute =
        !existingDispute &&
        isDisputableStatus &&
        isDisputableEntry &&
        workdaysSinceEntry <= disputeWindowWorkdays;

      let canEscalate = false;
      if (existingDispute && existingDispute.status === PointDisputeStatus.RESOLVED_REJECTED) {
        const revDateStr = existingDispute.reviewedAt
          ? toIsoDateInJakarta(existingDispute.reviewedAt)
          : todayStr;
        const daysSinceReview = this.targetCalculator.countWorkdaysAfter(
          revDateStr,
          todayStr,
          holidaySet,
        );
        canEscalate = daysSinceReview <= disputeWindowWorkdays;
      }

      const taskAiMeta =
        e.sourceEntityType && e.sourceEntityId
          ? taskAiMetaByKey.get(`${e.sourceEntityType}:${e.sourceEntityId}`) || null
          : null;
      const isWeightRelatedSource =
        e.sourceType === PointSourceType.OUTPUT_BASE ||
        e.sourceType === PointSourceType.OUTPUT_PARTIAL ||
        e.sourceType === PointSourceType.PRIORITY_BONUS;
      const isTimeClaimSource =
        e.sourceType === PointSourceType.OVERTIME_BONUS ||
        e.sourceType === PointSourceType.HOLIDAY_WORK_BONUS;
      const weightAutoApprovedByAi = Boolean(
        isWeightRelatedSource &&
          e.status === PointLedgerStatus.APPROVED &&
          taskAiMeta?.weightAutoApprovedByAi,
      );
      const aiReviewTriggers =
        isWeightRelatedSource && e.status === PointLedgerStatus.PENDING_MANAGER_REVIEW
          ? taskAiMeta?.aiReviewTriggers || []
          : [];
      const aiPendingReasons =
        e.status === PointLedgerStatus.PENDING_MANAGER_REVIEW
          ? isTimeClaimSource
            ? ['Klaim lembur / kerja tanggal merah selalu memerlukan persetujuan atasan']
            : aiReviewTriggers.map((t) => translateAiTriggerForEmployee(t))
          : [];
      const aiStatusLabel = weightAutoApprovedByAi
        ? 'Sah Otomatis — Sesuai Acuan'
        : e.status === PointLedgerStatus.PENDING_MANAGER_REVIEW
          ? 'Menunggu Pemeriksaan Atasan'
          : null;

      return {
        id: e.id,
        workDate: workDateStr,
        periodMonth: e.periodMonth,
        sourceType: e.sourceType,
        sourceEntityType: e.sourceEntityType,
        sourceEntityId: e.sourceEntityId,
        objectContextLabel,
        pointsDelta: delta,
        status: e.status,
        weightAutoApprovedByAi,
        aiReviewTriggers,
        aiStatusLabel,
        aiPendingReasons,
        projectCode: e.projectCode || null,
        reasonCategory: e.reasonCategory,
        reasonNote: e.reasonNote,
        actorName: e.actor?.fullName || null,
        approvedByName: e.approvedBy?.fullName || null,
        approvedAt: e.approvedAt || null,
        createdAt: e.createdAt,
        canDispute,
        canEscalate,
        disputeWindowWorkdays,
        existingDispute: existingDispute
          ? {
              id: existingDispute.id,
              status: existingDispute.status,
              disputeReason: existingDispute.disputeReason,
              reviewerNote: existingDispute.reviewerNote || null,
              escalationReason: existingDispute.escalationReason || null,
              escalationResolutionNote: existingDispute.escalationResolutionNote || null,
              pointsAdjustmentDelta: Number(existingDispute.pointsAdjustmentDelta || 0),
            }
          : null,
      };
    });

    const isClosed = Boolean(closedSnapshot);
    const effectiveGross = isClosed
      ? Number(closedSnapshot.grossPositivePoints)
      : grossPositivePoints;
    const effectivePenalty = isClosed
      ? Number(closedSnapshot.totalPenaltyPoints)
      : totalPenaltyPoints;
    const netPoints = isClosed
      ? Number(closedSnapshot.netPoints)
      : effectiveGross - effectivePenalty;
    const monthlyTargetPoints = isClosed
      ? Number(closedSnapshot.monthlyTargetPoints)
      : targetCalc.monthlyTargetPoints;
    const isExempt = isClosed ? Boolean(closedSnapshot.isExempt) : targetCalc.isExempt;

    const achievementPercent = isClosed
      ? Number(closedSnapshot.achievementPercent)
      : this.targetCalculator.calculateAchievementPercent(
          netPoints,
          monthlyTargetPoints,
          isExempt,
        );
    const performanceCategory = isClosed
      ? String(closedSnapshot.performanceCategory)
      : this.targetCalculator.classifyPerformanceCategory(achievementPercent, isExempt);

    const myDisputes = (disputes || []).map((d: any) => {
      let canEscalate = false;
      if (d.status === PointDisputeStatus.RESOLVED_REJECTED) {
        const revDateStr = d.reviewedAt ? toIsoDateInJakarta(d.reviewedAt) : todayStr;
        const daysSinceReview = this.targetCalculator.countWorkdaysAfter(
          revDateStr,
          todayStr,
          holidaySet,
        );
        canEscalate = daysSinceReview <= disputeWindowWorkdays;
      }
      return {
        id: d.id,
        ledgerEntryId: d.ledgerEntryId || null,
        workDate: toIsoDate(d.workDate),
        periodMonth: d.periodMonth,
        status: d.status,
        disputeReason: d.disputeReason,
        evidenceUrl: d.evidenceUrl || null,
        assignedReviewerName: d.assignedReviewer?.fullName || null,
        reviewerNote: d.reviewerNote || null,
        reviewedAt: d.reviewedAt || null,
        escalatedToName: d.escalatedTo?.fullName || null,
        escalationReason: d.escalationReason || null,
        escalatedAt: d.escalatedAt || null,
        escalationResolutionNote: d.escalationResolutionNote || null,
        escalationResolvedByName: d.escalationResolvedBy?.fullName || null,
        pointsAdjustmentDelta: Number(d.pointsAdjustmentDelta || 0),
        createdAt: d.createdAt,
        canEscalate,
      };
    });

    let blockedTasksCount = 0;
    let blockedWorkdaysCount = 0;
    if (typeof (this.targetCalculator as any).countBlockedImpactForUsersInMonth === 'function') {
      const impactMap = await (this.targetCalculator as any).countBlockedImpactForUsersInMonth(
        [userId],
        periodMonth,
      );
      const val = impactMap.get(userId);
      blockedTasksCount = val?.blockedTasksCount || 0;
      blockedWorkdaysCount = val?.blockedWorkdaysCount || 0;
    } else if (typeof this.targetCalculator.countBlockedTasksForUsersInMonth === 'function') {
      const blockedMap = await this.targetCalculator.countBlockedTasksForUsersInMonth(
        [userId],
        periodMonth,
      );
      blockedTasksCount = blockedMap.get(userId) || 0;
      blockedWorkdaysCount = blockedTasksCount > 0 ? blockedTasksCount : 0;
    }

    return {
      periodMonth,
      isClosed,
      lockedAt: closedSnapshot?.lockedAt || null,
      isTrialPeriod: Boolean(pointCfg.isTrialPeriod),
      disputeWindowWorkdays,
      summary: {
        grossPositivePoints: effectiveGross,
        totalPenaltyPoints: effectivePenalty,
        penaltyCount,
        netPoints,
        monthlyTargetPoints,
        isExempt,
        achievementPercent,
        performanceCategory,
      },
      targetDetails: {
        targetTierSummary: isClosed
          ? closedSnapshot.targetTierSummary
          : targetCalc.targetTierSummary,
        totalCalendarWorkdaysInMonth: targetCalc.totalCalendarWorkdaysInMonth,
        holidayCountInMonth: targetCalc.holidayCountInMonth,
        leaveDaysCount: targetCalc.leaveDaysCount,
        exemptionDaysCount: targetCalc.exemptionDaysCount,
        activeWorkdays: isClosed
          ? Number(closedSnapshot.activeWorkdays)
          : targetCalc.activeWorkdays,
        blockedTasksCount,
        blockedWorkdaysCount,
      },
      pendingApproval: {
        pendingManagerCount,
        pendingManagerPotentialPoints,
        pendingDirectorCount,
      },
      breakdown,
      transactions,
      myDisputes,
    };
  }

  /**
   * Karyawan mengajukan Klarifikasi atas 1 baris catatan poin dalam batas 2 hari kerja.
   */
  async createPointDispute(
    userId: string,
    dto: CreatePointDisputeDto,
    auditMeta?: { ipAddress?: string; userAgent?: string },
  ) {
    const entry: any = await (this.prisma as any).pointLedgerEntry.findUnique({
      where: { id: dto.ledgerEntryId },
      include: {
        user: { select: { id: true, fullName: true } },
      },
    });

    if (!entry) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Catatan poin yang ingin diklarifikasi tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (entry.userId !== userId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Anda hanya dapat mengajukan klarifikasi untuk catatan poin milik sendiri.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (
      entry.status !== PointLedgerStatus.APPROVED &&
      entry.status !== PointLedgerStatus.REJECTED
    ) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Klarifikasi hanya dapat diajukan untuk catatan poin yang sudah diputuskan.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    if ((this.prisma as any).pointDispute?.findFirst) {
      const existing = await (this.prisma as any).pointDispute.findFirst({
        where: { ledgerEntryId: entry.id, requesterUserId: userId },
        select: { id: true },
      });
      if (existing) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: 'Catatan poin ini sudah pernah diajukan klarifikasinya.',
          statusCode: HttpStatus.CONFLICT,
        });
      }
    }

    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const workDateStr = toIsoDate(entry.workDate);
    const entryRefDateStr = entry.approvedAt
      ? toIsoDateInJakarta(entry.approvedAt)
      : entry.createdAt
        ? toIsoDateInJakarta(entry.createdAt)
        : workDateStr;

    const [pointCfg, holidaySet] = await Promise.all([
      this.targetCalculator.resolvePointPolicy(new Date(workDateStr)),
      this.loadHolidaySet(),
    ]);
    const disputeWindowWorkdays = Math.max(1, Number(pointCfg.disputeWindowWorkdays ?? 2));
    const workdaysElapsed = this.targetCalculator.countWorkdaysAfter(
      entryRefDateStr,
      todayStr,
      holidaySet,
    );

    if (workdaysElapsed > disputeWindowWorkdays) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
        message: `Batas waktu pengajuan klarifikasi (${disputeWindowWorkdays} hari kerja sejak catatan poin dibuat) telah berakhir.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const evidenceUrl = validateEvidenceUrlOptional(dto.evidenceUrl);
    const trimmedReason = dto.disputeReason.trim();
    const now = this.clockService.now();

    const reviewerIds = await this.pointLedgerEngine.resolvePointReviewerUserIds(
      userId,
      new Date(todayStr),
    );
    const assignedReviewerId = reviewerIds[0] || null;

    const created = await (this.prisma as any).pointDispute.create({
      data: {
        ledgerEntryId: entry.id,
        relatedEntityType: entry.sourceEntityType,
        relatedEntityId: entry.sourceEntityId,
        requesterUserId: userId,
        workDate: new Date(workDateStr),
        periodMonth: entry.periodMonth,
        disputeReason: trimmedReason,
        evidenceUrl,
        status: PointDisputeStatus.OPEN,
        assignedReviewerId,
      },
    });

    if ((this.prisma as any).auditLog?.create) {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId: userId,
          actionCode: 'POINT_DISPUTE_CREATED',
          relatedEntityType: 'point_disputes',
          relatedEntityId: created.id,
          valueAfter: {
            ledgerEntryId: entry.id,
            workDate: workDateStr,
            assignedReviewerId,
            disputeReason: trimmedReason,
          },
          ipAddress: auditMeta?.ipAddress || null,
          userAgent: auditMeta?.userAgent || null,
        },
      });
    }

    if ((this.prisma as any).notification?.create && reviewerIds.length > 0) {
      const empName = entry.user?.fullName || 'Anggota Tim';
      for (const recipientUserId of reviewerIds) {
        try {
          await (this.prisma as any).notification.create({
            data: {
              recipientUserId,
              triggerType: 'POINT_DISPUTE_SUBMITTED',
              channel: NotificationChannel.IN_APP_CENTER,
              title: `Pengajuan Klarifikasi Poin: ${empName}`,
              message: `${empName} mengajukan klarifikasi atas catatan poin tanggal ${workDateStr} (${entry.pointsDelta > 0 ? '+' : ''}${entry.pointsDelta} poin). Alasan: "${trimmedReason}". Mohon tinjau di tab Klarifikasi & Banding Poin.`,
              actionUrl: '/points/reviews?tab=disputes',
              relatedEntityType: 'point_disputes',
              relatedEntityId: created.id,
              status: NotificationStatus.SENT,
              sentAt: now,
            },
          });
        } catch {
          // Jangan gagalkan pengajuan klarifikasi
        }
      }
    }

    return {
      dispute: created,
      message: 'Pengajuan klarifikasi poin berhasil dikirim ke atasan peninjau.',
    };
  }

  /**
   * Karyawan mengajukan Banding Lanjutan ke atasan tingkat lebih tinggi (N+2 / Head) atau HRGA
   * apabila klarifikasi awal ditolak (`RESOLVED_REJECTED`), dalam batas 2 hari kerja sejak keputusan awal.
   */
  async escalatePointDispute(
    userId: string,
    disputeId: string,
    dto: EscalatePointDisputeDto,
    auditMeta?: { ipAddress?: string; userAgent?: string },
  ) {
    const dispute: any = await (this.prisma as any).pointDispute.findUnique({
      where: { id: disputeId },
      include: {
        requester: { select: { id: true, fullName: true } },
      },
    });

    if (!dispute) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Data klarifikasi poin tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (dispute.requesterUserId !== userId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Anda hanya dapat mengajukan banding untuk klarifikasi milik sendiri.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (dispute.status !== PointDisputeStatus.RESOLVED_REJECTED) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Banding lanjutan hanya dapat diajukan atas klarifikasi yang ditolak pada pemeriksaan tahap pertama.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const reviewedDateStr = dispute.reviewedAt
      ? toIsoDateInJakarta(dispute.reviewedAt)
      : todayStr;
    const [pointCfg, holidaySet] = await Promise.all([
      this.targetCalculator.resolvePointPolicy(new Date(todayStr)),
      this.loadHolidaySet(),
    ]);
    const disputeWindowWorkdays = Math.max(1, Number(pointCfg.disputeWindowWorkdays ?? 2));
    const daysSinceReview = this.targetCalculator.countWorkdaysAfter(
      reviewedDateStr,
      todayStr,
      holidaySet,
    );

    if (daysSinceReview > disputeWindowWorkdays) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
        message: `Batas waktu pengajuan banding lanjutan (${disputeWindowWorkdays} hari kerja sejak hasil klarifikasi awal) telah berakhir.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const now = this.clockService.now();
    const todayDate = new Date(todayStr);

    // Cari penerima banding: N+2 (atasan dari peninjau awal) -> HRGA -> Direktur
    let escalatedToUserId: string | null = null;
    if (
      dispute.assignedReviewerId &&
      (this.prisma as any).organizationalAssignment?.findFirst
    ) {
      const reviewerOrg = await (this.prisma as any).organizationalAssignment.findFirst({
        where: {
          userId: dispute.assignedReviewerId,
          effectiveDate: { lte: todayDate },
          OR: [{ endDate: null }, { endDate: { gte: todayDate } }],
        },
        orderBy: { effectiveDate: 'desc' },
        select: { directManagerId: true },
      });
      if (
        reviewerOrg?.directManagerId &&
        reviewerOrg.directManagerId !== userId &&
        reviewerOrg.directManagerId !== dispute.assignedReviewerId
      ) {
        escalatedToUserId = reviewerOrg.directManagerId;
      }
    }

    const hrgaIds: string[] = [];
    if ((this.prisma as any).organizationalAssignment?.findMany) {
      const hrRows = await (this.prisma as any).organizationalAssignment.findMany({
        where: {
          role: CanonicalRole.HRGA,
          effectiveDate: { lte: todayDate },
          OR: [{ endDate: null }, { endDate: { gte: todayDate } }],
          user: { status: UserStatus.ACTIVE },
        },
        select: { userId: true },
      });
      for (const h of hrRows || []) {
        if (h?.userId && h.userId !== userId) hrgaIds.push(h.userId);
      }
    }

    if (!escalatedToUserId && hrgaIds.length > 0) {
      escalatedToUserId = hrgaIds[0];
    }

    const trimmedReason = dto.escalationReason.trim();
    const updated = await (this.prisma as any).pointDispute.update({
      where: { id: dispute.id },
      data: {
        status: PointDisputeStatus.ESCALATED,
        escalatedToUserId,
        escalationReason: trimmedReason,
        escalatedAt: now,
      },
    });

    if ((this.prisma as any).auditLog?.create) {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId: userId,
          actionCode: 'POINT_DISPUTE_ESCALATED',
          relatedEntityType: 'point_disputes',
          relatedEntityId: dispute.id,
          valueBefore: { status: dispute.status },
          valueAfter: {
            status: PointDisputeStatus.ESCALATED,
            escalatedToUserId,
            escalationReason: trimmedReason,
          },
          ipAddress: auditMeta?.ipAddress || null,
          userAgent: auditMeta?.userAgent || null,
        },
      });
    }

    // Kirim notifikasi ke penerima banding (N+2) & seluruh HRGA sebagai penengah
    const notifyTargets = new Set<string>(hrgaIds);
    if (escalatedToUserId) notifyTargets.add(escalatedToUserId);
    if ((this.prisma as any).notification?.create && notifyTargets.size > 0) {
      const empName = dispute.requester?.fullName || 'Anggota Tim';
      for (const recipientUserId of notifyTargets) {
        if (recipientUserId === userId) continue;
        try {
          await (this.prisma as any).notification.create({
            data: {
              recipientUserId,
              triggerType: 'POINT_DISPUTE_ESCALATED',
              channel: NotificationChannel.IN_APP_CENTER,
              title: `Banding Lanjutan Poin: ${empName}`,
              message: `${empName} mengajukan banding lanjutan atas klarifikasi poin tanggal ${toIsoDate(dispute.workDate)}. Alasan banding: "${trimmedReason}". Mohon tinjau di tab Klarifikasi & Banding Poin.`,
              actionUrl: '/points/reviews?tab=disputes',
              relatedEntityType: 'point_disputes',
              relatedEntityId: dispute.id,
              status: NotificationStatus.SENT,
              sentAt: now,
            },
          });
        } catch {
          // Abaikan error per penerima
        }
      }
    }

    return {
      dispute: updated,
      message: 'Banding lanjutan berhasil diteruskan ke atasan tingkat lebih tinggi / HRGA.',
    };
  }
}
