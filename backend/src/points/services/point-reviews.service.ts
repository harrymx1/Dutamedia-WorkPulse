import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import {
  CanonicalFunction,
  CanonicalRole,
  IntegrityAlertStatus,
  NotificationChannel,
  NotificationStatus,
  PointApprovalStatus,
  PointDisputeStatus,
  PointLedgerStatus,
  PointSourceType,
  TaskPriorityLevel,
  UserStatus,
  WorkWeight,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  WORK_EVIDENCE_METADATA_SELECT,
  enrichWorkItemWithEvidences,
} from '../../daily/services/work-evidence.service';
import { formatCanonicalDivisionLabel } from '../../policy/policy.constants';
import { PointLedgerEngineService } from './point-ledger-engine.service';
import { AiWeightRecommendationService } from '../../ai/services/ai-weight-recommendation.service';
import {
  DirectorAlertDecisionDto,
  ResolveIntegrityAlertDto,
  ResolvePointDisputeDto,
  TaskPointDecisionDto,
} from '../dto/point-reviews.dto';

function toIsoDate(d: Date | string): string {
  return (d instanceof Date ? d : new Date(d)).toISOString().split('T')[0];
}

function getWorkWeightLabel(w?: WorkWeight | string | null): string {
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

function translateAiTriggerToLabel(trigger: string): string {
  switch (trigger) {
    case 'VERY_HIGH_REQUIRED':
      return 'Bobot Very High wajib diperiksa atasan';
    case 'EXCEEDED_SELF_HIGH_QUOTA':
      return 'Melebihi batas harian Prioritas Tinggi pilihan sendiri';
    case 'LOW_TASK_SPLITTING':
      return 'Indikasi pemecahan tugas Low mandiri pada hari yang sama';
    case 'ABNORMAL_HEAVY_RATIO':
      return 'Pola pengajuan bobot tinggi melebihi batas wajar';
    case 'AI_FALLBACK':
      return 'Layanan AI sedang tidak tersedia — dialihkan ke pemeriksaan atasan';
    case 'AI_WEIGHT_MISMATCH':
      return 'Bobot pilihan karyawan berbeda dari saran pembanding AI';
    case 'AI_LOW_CONFIDENCE':
      return 'Keyakinan saran AI di bawah ambang batas otomatis';
    default:
      return 'Perlu pemeriksaan bobot atasan';
  }
}

export interface ReviewerScopeContext {
  actorUserId: string;
  role: CanonicalRole | null;
  functionName: CanonicalFunction | null;
  directSubordinateIds: Set<string>;
  delegatedFunctions: Set<CanonicalFunction>;
  isDirector: boolean;
  isHrga: boolean;
  isSystemAdmin: boolean;
  isHead: boolean;
  canViewAllDaily: boolean;
  canViewAlerts: boolean;
  canActionAlerts: boolean;
  canDecideDirectorQueue: boolean;
  canReviewDisputes: boolean;
}

@Injectable()
export class PointReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly pointLedgerEngine: PointLedgerEngineService,
    @Optional() private readonly aiWeightService?: AiWeightRecommendationService,
  ) {}

  /**
   * Menyelesaikan cakupan kewenangan peninjau Pemeriksaan Poin Tim (Keputusan #3 & #8):
   * - Pemeriksa kartu harian: Atasan Langsung (`directManagerId`), Reviewer Sementara aktif divisi (`DEC-014`), Head Divisi, atau Direktur (`CEO_MANAGEMENT`).
   * - Sorotan Integritas: Head (divisinya), Direktur (lintas divisi), HRGA (lihat lintas divisi).
   * - Tab Keputusan Direktur (`-50`): khusus `CEO_MANAGEMENT`.
   * - Tab Klarifikasi & Banding Poin: peninjau yang ditunjuk, Head, HRGA, atau Direktur.
   */
  async resolveReviewerContext(actorUserId: string): Promise<ReviewerScopeContext> {
    const today = new Date(this.clockService.todayString('Asia/Jakarta'));

    const [activeOrg, subordinates, delegations] = await Promise.all([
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
    ]);

    const role: CanonicalRole | null = activeOrg?.role || null;
    const functionName: CanonicalFunction | null = activeOrg?.function || null;
    const directSubordinateIds = new Set<string>(
      (subordinates || [])
        .map((s: any) => s?.userId)
        .filter((id: any): id is string => Boolean(id) && id !== actorUserId),
    );
    const delegatedFunctions = new Set<CanonicalFunction>(
      (delegations || [])
        .map((d: any) => d?.targetFunction)
        .filter(Boolean),
    );

    const isDirector = role === CanonicalRole.CEO_MANAGEMENT;
    const isHrga = role === CanonicalRole.HRGA;
    const isSystemAdmin = role === CanonicalRole.SYSTEM_ADMIN;
    const isHead = role === CanonicalRole.HEAD;

    return {
      actorUserId,
      role,
      functionName,
      directSubordinateIds,
      delegatedFunctions,
      isDirector,
      isHrga,
      isSystemAdmin,
      isHead,
      canViewAllDaily: isDirector,
      canViewAlerts: isDirector || isHead || isHrga || isSystemAdmin,
      canActionAlerts: isDirector || isHead,
      canDecideDirectorQueue: isDirector,
      canReviewDisputes:
        isDirector ||
        isHrga ||
        isHead ||
        directSubordinateIds.size > 0 ||
        delegatedFunctions.size > 0,
    };
  }

  /**
   * Mengembalikan daftar userId karyawan yang berada di bawah wewenang pemeriksaan harian peninjau.
   */
  private async resolveEligibleDailySubjectUserIds(
    ctx: ReviewerScopeContext,
  ): Promise<{ allowAllExceptSelf: boolean; userIds: string[] }> {
    if (ctx.canViewAllDaily) {
      return { allowAllExceptSelf: true, userIds: [] };
    }

    const eligible = new Set<string>(ctx.directSubordinateIds);
    const targetFunctions = new Set<CanonicalFunction>(ctx.delegatedFunctions);
    if (ctx.isHead && ctx.functionName) {
      targetFunctions.add(ctx.functionName);
    }

    if (targetFunctions.size > 0 && (this.prisma as any).organizationalAssignment?.findMany) {
      const today = new Date(this.clockService.todayString('Asia/Jakarta'));
      const divRows = await (this.prisma as any).organizationalAssignment.findMany({
        where: {
          function: { in: Array.from(targetFunctions) },
          effectiveDate: { lte: today },
          OR: [{ endDate: null }, { endDate: { gte: today } }],
        },
        select: { userId: true, role: true, directManagerId: true },
      });

      const candidateManagerIds = Array.from(
        new Set(
          (divRows || [])
            .map((r: any) => r?.directManagerId)
            .filter((mid: any): mid is string => Boolean(mid) && mid !== ctx.actorUserId),
        ),
      );
      const ceoManagerIds = new Set<string>();
      if (candidateManagerIds.length > 0) {
        const ceoRows =
          (await (this.prisma as any).organizationalAssignment.findMany({
            where: {
              userId: { in: candidateManagerIds },
              role: CanonicalRole.CEO_MANAGEMENT,
              effectiveDate: { lte: today },
              OR: [{ endDate: null }, { endDate: { gte: today } }],
            },
            select: { userId: true },
          })) || [];
        for (const cr of ceoRows) {
          if (cr?.userId) ceoManagerIds.add(cr.userId);
        }
      }

      for (const r of divRows || []) {
        if (!r?.userId || r.userId === ctx.actorUserId) continue;
        // HEAD / Reviewer Sementara tidak boleh menilai rekan setingkat HEAD/CEO atau
        // personel di divisi sama yang melapor langsung ke Direktur (sejajar HEAD).
        if (
          r.role === CanonicalRole.HEAD ||
          r.role === CanonicalRole.CEO_MANAGEMENT ||
          r.role === CanonicalRole.SYSTEM_ADMIN
        ) {
          continue;
        }
        if (r.directManagerId && ceoManagerIds.has(r.directManagerId)) {
          continue;
        }
        eligible.add(r.userId);
      }
    }

    return { allowAllExceptSelf: false, userIds: Array.from(eligible) };
  }

  private async assertCanReviewDailyEmployee(
    ctx: ReviewerScopeContext,
    employeeUserId: string,
  ): Promise<void> {
    if (employeeUserId === ctx.actorUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Anda tidak diperbolehkan memeriksa atau menyetujui pengajuan poin milik sendiri.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }
    const scope = await this.resolveEligibleDailySubjectUserIds(ctx);
    if (scope.allowAllExceptSelf) return;
    if (!scope.userIds.includes(employeeUserId)) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Karyawan ini tidak berada dalam cakupan wewenang pemeriksaan poin Anda.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }
  }

  /**
   * Ringkasan badge antrean untuk kotak pengingat di Pulse Dashboard dan header Tab /points/reviews.
   */
  async getReviewSummary(actorUserId: string) {
    const ctx = await this.resolveReviewerContext(actorUserId);
    const dailyScope = await this.resolveEligibleDailySubjectUserIds(ctx);

    const canReviewDaily =
      dailyScope.allowAllExceptSelf || dailyScope.userIds.length > 0;

    let pendingCardsCount = 0;
    let pendingTasksCount = 0;
    if (canReviewDaily && (this.prisma as any).dailyAccountabilityRecord?.findMany) {
      const pendingRecords = await this.findPendingDailyRecordsRaw(ctx, dailyScope);
      pendingCardsCount = pendingRecords.length;
      for (const r of pendingRecords) {
        pendingTasksCount +=
          r.pendingCommitmentsCount +
          r.pendingAdditionalWorksCount +
          (r.pendingOvertimeReportsCount || 0);
      }
    }

    let openAlertsCount = 0;
    if (ctx.canViewAlerts && (this.prisma as any).pointIntegrityAlert?.count) {
      const alertWhere = await this.buildAlertScopeWhere(ctx, IntegrityAlertStatus.OPEN);
      if (alertWhere) {
        openAlertsCount = await (this.prisma as any).pointIntegrityAlert.count({
          where: alertWhere,
        });
      }
    }

    let directorPendingCount = 0;
    if (ctx.canDecideDirectorQueue && (this.prisma as any).pointIntegrityAlert?.count) {
      directorPendingCount = await (this.prisma as any).pointIntegrityAlert.count({
        where: {
          status: IntegrityAlertStatus.PENDING_DIRECTOR_50,
          subjectUserId: { not: actorUserId },
        },
      });
    }

    let openDisputesCount = 0;
    if (ctx.canReviewDisputes && (this.prisma as any).pointDispute?.count) {
      const disputeWhere = await this.buildDisputeScopeWhere(ctx, 'ACTIVE');
      if (disputeWhere) {
        openDisputesCount = await (this.prisma as any).pointDispute.count({
          where: disputeWhere,
        });
      }
    }

    const totalActionableCount =
      pendingCardsCount +
      (ctx.canActionAlerts ? openAlertsCount : 0) +
      directorPendingCount +
      openDisputesCount;

    return {
      pendingCardsCount,
      pendingTasksCount,
      openAlertsCount,
      directorPendingCount,
      openDisputesCount,
      totalActionableCount,
      capabilities: {
        canReviewDaily,
        canViewAlerts: ctx.canViewAlerts,
        canActionAlerts: ctx.canActionAlerts,
        canDecideDirectorQueue: ctx.canDecideDirectorQueue,
        canReviewDisputes: ctx.canReviewDisputes,
      },
    };
  }

  private async findPendingDailyRecordsRaw(
    ctx: ReviewerScopeContext,
    scope: { allowAllExceptSelf: boolean; userIds: string[] },
  ) {
    if (!scope.allowAllExceptSelf && scope.userIds.length === 0) return [];

    const userFilter = scope.allowAllExceptSelf
      ? { userId: { not: ctx.actorUserId } }
      : { userId: { in: scope.userIds } };

    const records = await (this.prisma as any).dailyAccountabilityRecord.findMany({
      where: {
        ...userFilter,
        eodSubmittedAt: { not: null },
        OR: [
          {
            commitments: {
              some: {
                OR: [
                  { weightApprovalStatus: PointApprovalStatus.PENDING },
                  { overtimeApprovalStatus: PointApprovalStatus.PENDING },
                  { holidayApprovalStatus: PointApprovalStatus.PENDING },
                ],
              },
            },
          },
          {
            additionalWorks: {
              some: {
                OR: [
                  { weightApprovalStatus: PointApprovalStatus.PENDING },
                  { overtimeApprovalStatus: PointApprovalStatus.PENDING },
                  { holidayApprovalStatus: PointApprovalStatus.PENDING },
                ],
              },
            },
          },
          {
            overtimeReports: {
              some: {
                OR: [
                  { weightApprovalStatus: PointApprovalStatus.PENDING },
                  { overtimeApprovalStatus: PointApprovalStatus.PENDING },
                ],
              },
            },
          },
        ],
      },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        commitments: {
          orderBy: { sequenceNo: 'asc' },
          include: {
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
            blockers: {
              select: { id: true, status: true, severity: true, description: true },
            },
          },
        },
        additionalWorks: {
          orderBy: { createdAt: 'asc' },
          include: {
            assignedByUser: { select: { id: true, fullName: true } },
            linkedBlocker: {
              select: { id: true, status: true, severity: true, description: true },
            },
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
        overtimeReports: {
          orderBy: { createdAt: 'asc' },
          include: {
            linkedBlocker: {
              select: { id: true, status: true, severity: true, description: true },
            },
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
      orderBy: [{ workDate: 'asc' }, { eodSubmittedAt: 'asc' }],
    });

    return (records || []).map((r: any) => {
      const pendingCommitments = (r.commitments || []).filter((c: any) =>
        this.isTaskItemPending(c),
      );
      const pendingAdditionalWorks = (r.additionalWorks || []).filter((aw: any) =>
        this.isTaskItemPending(aw),
      );
      const pendingOvertimeReports = (r.overtimeReports || []).filter((ot: any) =>
        this.isTaskItemPending(ot),
      );
      return {
        record: r,
        pendingCommitments,
        pendingAdditionalWorks,
        pendingOvertimeReports,
        pendingCommitmentsCount: pendingCommitments.length,
        pendingAdditionalWorksCount: pendingAdditionalWorks.length,
        pendingOvertimeReportsCount: pendingOvertimeReports.length,
      };
    });
  }

  private isTaskItemPending(item: any): boolean {
    return (
      item?.weightApprovalStatus === PointApprovalStatus.PENDING ||
      item?.overtimeApprovalStatus === PointApprovalStatus.PENDING ||
      item?.holidayApprovalStatus === PointApprovalStatus.PENDING
    );
  }

  /**
   * Tab 1: Mengambil daftar kartu pemeriksaan harian (1 kartu per karyawan per tanggal kerja — K-01),
   * lengkap dengan bukti Before–After, status terpisah Bobot vs Klaim Lembur/Tanggal Merah (K-02),
   * peringatan Lembur Berulang Carry-Over (K-03C), dan penanda anti-poin dobel Blocker (K-07).
   */
  async getPendingDailyReviewCards(
    actorUserId: string,
    filters?: { division?: string; search?: string },
  ) {
    const ctx = await this.resolveReviewerContext(actorUserId);
    const scope = await this.resolveEligibleDailySubjectUserIds(ctx);
    const rawList = await this.findPendingDailyRecordsRaw(ctx, scope);
    const activePointCfg = await this.pointLedgerEngine.resolvePointPolicy(this.clockService.now());
    const validationMode: 'MODE_1_MANUAL' | 'MODE_1_SHADOW_AI' | 'MODE_2_AI' =
      activePointCfg?.validationMode === 'MODE_2_AI'
        ? 'MODE_2_AI'
        : activePointCfg?.validationMode === 'MODE_1_SHADOW_AI'
          ? 'MODE_1_SHADOW_AI'
          : 'MODE_1_MANUAL';
    const isShadowMode = validationMode === 'MODE_1_SHADOW_AI';
    const aiRuntime = this.aiWeightService
      ? await this.aiWeightService.getRuntimeStatusSummary().catch(() => null)
      : null;
    const aiFallbackActive =
      validationMode === 'MODE_2_AI' &&
      Boolean(
        aiRuntime &&
          (!aiRuntime.configured ||
            !aiRuntime.isEnabled ||
            aiRuntime.isCircuitOpen ||
            aiRuntime.needsRekey),
      );
    const policyTimeBonus = {
      overtimeBonusPoints: Number(activePointCfg?.overtimeBonusPoints ?? 5),
      holidayWorkBonusPoints: Number(activePointCfg?.holidayWorkBonusPoints ?? 5),
    };
    const policyPointScale = {
      basePoints: {
        LOW: Number(activePointCfg?.basePoints?.LOW ?? 5),
        MEDIUM: Number(activePointCfg?.basePoints?.MEDIUM ?? 10),
        HIGH: Number(activePointCfg?.basePoints?.HIGH ?? 20),
        VERY_HIGH: Number(activePointCfg?.basePoints?.VERY_HIGH ?? 30),
      },
      priorityBonusLowMedium: Number(activePointCfg?.priorityBonusLowMedium ?? 5),
      priorityBonusHighVeryHigh: Number(activePointCfg?.priorityBonusHighVeryHigh ?? 10),
    };

    if (rawList.length === 0) {
      return {
        validationMode,
        aiFallbackActive,
        aiRuntime,
        cards: [],
        totalCards: 0,
        totalPendingItems: 0,
        policyTimeBonus,
        policyPointScale,
      };
    }

    // Ambil entri ledger terkait semua task pending sekaligus untuk menampilkan estimasi poin
    const allEntityIds: string[] = [];
    const chainRootsToCheckOvertime = new Set<string>();
    const blockerIdsToCheck = new Set<string>();
    const allBlockerIdsForTitles = new Set<string>();
    const blockerTitleMap = new Map<string, string>();
    const subjectUserIdsForBlockers = new Set<string>();
    for (const row of rawList) {
      const snapRow = (row.record?.orgContextSnapshot as any) || {};
      const cmtMetaRow = snapRow.commitmentMeta || {};
      const awMetaRow = snapRow.additionalWorkMeta || {};
      if (row.record?.userId) subjectUserIdsForBlockers.add(row.record.userId);
      for (const c of row.pendingCommitments) {
        allEntityIds.push(c.id);
        if ((c.isOvertimeClaim || c.isHolidayWorkClaim) && c.chainRootId) {
          chainRootsToCheckOvertime.add(c.chainRootId);
        }
        const cMeta = cmtMetaRow[String(c.sequenceNo)] || {};
        const cBlkId = cMeta.resolvingBlockerId;
        if (cBlkId) {
          blockerIdsToCheck.add(cBlkId);
          allBlockerIdsForTitles.add(cBlkId);
        }
        const cHinderedId = cMeta.eodHindranceUpdated
          ? cMeta.eodHinderedByBlockerId || null
          : cMeta.linkedBlockerId || c.blockers?.[0]?.id || null;
        if (cHinderedId) allBlockerIdsForTitles.add(cHinderedId);
        for (const b of c.blockers || []) {
          if (b?.id && b?.description) blockerTitleMap.set(b.id, String(b.description));
        }
      }
      for (const aw of row.pendingAdditionalWorks) {
        allEntityIds.push(aw.id);
        if ((aw.isOvertimeClaim || aw.isHolidayWorkClaim) && aw.chainRootId) {
          chainRootsToCheckOvertime.add(aw.chainRootId);
        }
        const awBlkId = aw.linkedBlockerId || aw.linkedBlocker?.id;
        if (awBlkId) {
          blockerIdsToCheck.add(awBlkId);
          allBlockerIdsForTitles.add(awBlkId);
        }
        if (aw.linkedBlocker?.id && aw.linkedBlocker?.description) {
          blockerTitleMap.set(aw.linkedBlocker.id, String(aw.linkedBlocker.description));
        }
        const awHinderedId = awMetaRow[String(aw.id)]?.eodHinderedByBlockerId || null;
        if (awHinderedId) allBlockerIdsForTitles.add(awHinderedId);
      }
      for (const ot of row.pendingOvertimeReports || []) {
        allEntityIds.push(ot.id);
        if (ot.chainRootId) {
          chainRootsToCheckOvertime.add(ot.chainRootId);
        }
        const otBlkId = ot.linkedBlockerId || ot.linkedBlocker?.id;
        if (otBlkId) {
          blockerIdsToCheck.add(otBlkId);
          allBlockerIdsForTitles.add(otBlkId);
        }
        if (ot.linkedBlocker?.id && ot.linkedBlocker?.description) {
          blockerTitleMap.set(ot.linkedBlocker.id, String(ot.linkedBlocker.description));
        }
      }
    }

    const missingBlockerTitleIds = Array.from(allBlockerIdsForTitles).filter(
      (id) => !blockerTitleMap.has(id),
    );
    if (
      missingBlockerTitleIds.length > 0 &&
      (this.prisma as any).blockerTicket?.findMany
    ) {
      try {
        const blkRows = await (this.prisma as any).blockerTicket.findMany({
          where: { id: { in: missingBlockerTitleIds } },
          select: { id: true, description: true },
        });
        for (const br of blkRows || []) {
          if (br?.id && br?.description) {
            blockerTitleMap.set(br.id, String(br.description));
          }
        }
      } catch {
        // Abaikan jika mock uji tidak menyediakan query blockerTicket
      }
    }

    const blockerPointsByUserAndTicket = new Map<string, number>();
    if (
      blockerIdsToCheck.size > 0 &&
      subjectUserIdsForBlockers.size > 0 &&
      (this.prisma as any).pointLedgerEntry?.findMany
    ) {
      try {
        const blkEntries = await (this.prisma as any).pointLedgerEntry.findMany({
          where: {
            userId: { in: Array.from(subjectUserIdsForBlockers) },
            sourceEntityType: 'blocker_tickets',
            sourceEntityId: { in: Array.from(blockerIdsToCheck) },
            sourceType: {
              in: [PointSourceType.BLOCKER_PIC, PointSourceType.BLOCKER_SUPPORT],
            },
            status: PointLedgerStatus.APPROVED,
          },
          select: {
            userId: true,
            sourceEntityId: true,
            pointsDelta: true,
          },
        });
        for (const be of blkEntries || []) {
          if (!be?.userId || !be?.sourceEntityId) continue;
          const key = `${be.userId}:${be.sourceEntityId}`;
          blockerPointsByUserAndTicket.set(
            key,
            (blockerPointsByUserAndTicket.get(key) || 0) + Math.max(0, Number(be.pointsDelta || 0)),
          );
        }
      } catch {
        // Abaikan jika mock uji tidak mendukung query sekunder
      }
    }

    const ledgerEntries =
      allEntityIds.length > 0 && (this.prisma as any).pointLedgerEntry?.findMany
        ? await (this.prisma as any).pointLedgerEntry.findMany({
            where: {
              sourceEntityId: { in: allEntityIds },
              status: {
                in: [
                  PointLedgerStatus.PENDING_MANAGER_REVIEW,
                  PointLedgerStatus.APPROVED,
                ],
              },
            },
            select: {
              sourceEntityId: true,
              sourceType: true,
              pointsDelta: true,
              status: true,
            },
          })
        : [];

    const ledgerByEntityId = new Map<string, any[]>();
    for (const le of ledgerEntries || []) {
      const list = ledgerByEntityId.get(le.sourceEntityId) || [];
      list.push(le);
      ledgerByEntityId.set(le.sourceEntityId, list);
    }

    // K-03C: Hitung klaim lembur/tanggal merah sebelumnya pada rantai chainRootId yang sama
    const priorChainClaimsMap = new Map<string, Array<{ id: string; workDate: string }>>();
    if (chainRootsToCheckOvertime.size > 0) {
      const chainRootsArr = Array.from(chainRootsToCheckOvertime);
      const [priorCommits, priorAws, priorOts] = await Promise.all([
        (this.prisma as any).commitment?.findMany
          ? (this.prisma as any).commitment.findMany({
              where: {
                chainRootId: { in: chainRootsArr },
                OR: [{ isOvertimeClaim: true }, { isHolidayWorkClaim: true }],
              },
              select: {
                id: true,
                chainRootId: true,
                dailyRecord: { select: { workDate: true } },
              },
            })
          : Promise.resolve([]),
        (this.prisma as any).additionalWork?.findMany
          ? (this.prisma as any).additionalWork.findMany({
              where: {
                chainRootId: { in: chainRootsArr },
                OR: [{ isOvertimeClaim: true }, { isHolidayWorkClaim: true }],
              },
              select: {
                id: true,
                chainRootId: true,
                dailyRecord: { select: { workDate: true } },
              },
            })
          : Promise.resolve([]),
        (this.prisma as any).overtimeReport?.findMany
          ? (this.prisma as any).overtimeReport.findMany({
              where: {
                chainRootId: { in: chainRootsArr },
              },
              select: {
                id: true,
                chainRootId: true,
                workDate: true,
              },
            })
          : Promise.resolve([]),
      ]);

      for (const row of [...(priorCommits || []), ...(priorAws || []), ...(priorOts || [])]) {
        if (!row?.chainRootId) continue;
        const list = priorChainClaimsMap.get(row.chainRootId) || [];
        const rawDate = row.dailyRecord?.workDate ?? row.workDate;
        list.push({
          id: row.id,
          workDate: rawDate ? toIsoDate(new Date(rawDate)) : '',
        });
        priorChainClaimsMap.set(row.chainRootId, list);
      }
    }

    const searchNorm = (filters?.search || '').trim().toLowerCase();
    const divFilter = (filters?.division || '').trim();

    const cards: any[] = [];
    for (const row of rawList) {
      const rec = row.record;
      const snap = (rec.orgContextSnapshot as any) || {};
      const cmtMeta = snap.commitmentMeta || {};
      const awMeta = snap.additionalWorkMeta || {};
      const otMeta = snap.overtimeReportMeta || {};
      const employeeDivision = snap.function || 'Engineering';
      const employeeDivisionLabel = formatCanonicalDivisionLabel(employeeDivision);
      const employeeName = rec.user?.fullName || 'Anggota Tim';
      const workDateStr = toIsoDate(rec.workDate);

      if (divFilter && divFilter !== 'ALL' && employeeDivision !== divFilter) {
        continue;
      }
      if (
        searchNorm &&
        !employeeName.toLowerCase().includes(searchNorm) &&
        !(snap.jobTitle || '').toLowerCase().includes(searchNorm) &&
        !employeeDivisionLabel.toLowerCase().includes(searchNorm)
      ) {
        continue;
      }

      const buildItemPayload = (
        item: any,
        entityType: 'commitments' | 'additional_works' | 'overtime_reports',
      ) => {
        const meta =
          entityType === 'additional_works'
            ? awMeta[String(item.id)] || {}
            : entityType === 'commitments'
              ? cmtMeta[String(item.sequenceNo)] || {}
              : otMeta[String(item.id)] || {};
        const legacyRef =
          entityType === 'commitments'
            ? item.referenceLink
            : entityType === 'additional_works'
              ? meta.referenceLink || null
              : null;
        const enriched = enrichWorkItemWithEvidences(item, legacyRef);
        const itemEntries = ledgerByEntityId.get(item.id) || [];

        const baseEntry = itemEntries.find(
          (e) =>
            e.sourceType === PointSourceType.OUTPUT_BASE ||
            e.sourceType === PointSourceType.OUTPUT_PARTIAL,
        );
        const priorityEntry = itemEntries.find(
          (e) => e.sourceType === PointSourceType.PRIORITY_BONUS,
        );
        const timeEntry = itemEntries.find(
          (e) =>
            e.sourceType === PointSourceType.OVERTIME_BONUS ||
            e.sourceType === PointSourceType.HOLIDAY_WORK_BONUS,
        );

        const chainRoot = item.chainRootId || item.id;
        const priorClaimsOnChain = (priorChainClaimsMap.get(chainRoot) || []).filter(
          (p) => p.id !== item.id && p.workDate < workDateStr,
        );
        const priorOvertimeClaimDates = Array.from(
          new Set(priorClaimsOnChain.map((p) => p.workDate).filter(Boolean)),
        ).sort();
        const isOvertimeReport = entityType === 'overtime_reports';
        const hasTimeClaim = isOvertimeReport
          ? true
          : Boolean(item.isOvertimeClaim || item.isHolidayWorkClaim);
        const hasRecurringOvertimeWarning = hasTimeClaim && priorClaimsOnChain.length > 0;

        const linkedBlocker =
          entityType === 'additional_works' || entityType === 'overtime_reports'
            ? item.linkedBlocker || null
            : null;
        const resolvingBlockerId =
          entityType === 'commitments'
            ? meta.resolvingBlockerId || null
            : item.linkedBlockerId || linkedBlocker?.id || null;
        const linkedBlockerCode = resolvingBlockerId
          ? `#BLK-${String(resolvingBlockerId).slice(0, 6).toUpperCase()}`
          : null;
        const linkedBlockerTitle = resolvingBlockerId
          ? blockerTitleMap.get(resolvingBlockerId) || null
          : null;
        const blockerPointsAlreadyEarned = resolvingBlockerId
          ? blockerPointsByUserAndTicket.get(`${rec.userId}:${resolvingBlockerId}`) || 0
          : 0;

        const rawHinderedBlockerId =
          entityType === 'commitments'
            ? meta.eodHindranceUpdated
              ? meta.eodHinderedByBlockerId || null
              : meta.linkedBlockerId || item.blockers?.[0]?.id || null
            : entityType === 'additional_works'
              ? meta.eodHinderedByBlockerId || null
              : null;
        const hinderedByBlockerId =
          rawHinderedBlockerId && rawHinderedBlockerId !== resolvingBlockerId
            ? rawHinderedBlockerId
            : null;
        const hinderedByBlockerCode = hinderedByBlockerId
          ? `#BLK-${String(hinderedByBlockerId).slice(0, 6).toUpperCase()}`
          : null;
        const hinderedByBlockerTitle = hinderedByBlockerId
          ? blockerTitleMap.get(hinderedByBlockerId) || null
          : null;

        const exceededSelfHighQuota = Boolean(
          entityType === 'additional_works' &&
            item.priorityLevel === TaskPriorityLevel.HIGH &&
            meta.exceededSelfHighQuota,
        );

        const sameDayHighPriorityTasks = exceededSelfHighQuota
          ? [
              ...(rec.commitments || [])
                .filter(
                  (c: any) =>
                    c.id !== item.id &&
                    (c.priorityLevel || TaskPriorityLevel.NORMAL) === TaskPriorityLevel.HIGH,
                )
                .map((c: any) => ({
                  entityType: 'commitments' as const,
                  entityId: c.id,
                  label: `Komitmen Pagi #${c.sequenceNo || 1}`,
                  taskText: c.taskText,
                  outcome: c.outcome || null,
                  isManagerOrIncident: false,
                  assignedByName: null as string | null,
                })),
              ...(rec.additionalWorks || [])
                .filter(
                  (aw: any) =>
                    aw.id !== item.id &&
                    (aw.priorityLevel || TaskPriorityLevel.NORMAL) === TaskPriorityLevel.HIGH,
                )
                .map((aw: any) => {
                  const peerMeta = awMeta[String(aw.id)] || {};
                  const peerAssignedBy =
                    aw.assignedByUser?.fullName || peerMeta.assignedByName || null;
                  const isManagerOrIncident =
                    aw.reason === 'OPERATIONAL_INCIDENT' ||
                    (aw.reason === 'NEWLY_ASSIGNED' && Boolean(aw.assignedByUserId || peerAssignedBy));
                  return {
                    entityType: 'additional_works' as const,
                    entityId: aw.id,
                    label: 'Pekerjaan Tambahan',
                    taskText: aw.taskText,
                    outcome: aw.outcome || null,
                    isManagerOrIncident,
                    assignedByName: peerAssignedBy,
                  };
                }),
            ]
          : [];

        const rawAiTriggers: string[] = Array.isArray(item.aiReviewTriggers)
          ? item.aiReviewTriggers.map((t: any) => String(t))
          : [];
        // Keputusan #2: Di Mode 1 Shadow AI, seluruh data AI disembunyikan dari atasan agar evaluasi 100% objektif.
        const visibleAiTriggers = isShadowMode ? [] : rawAiTriggers;
        const visibleAiRecommendedWeight = isShadowMode ? null : item.aiRecommendedWeight || null;
        const visibleAiConfidence =
          isShadowMode || item.aiConfidence === undefined ? null : item.aiConfidence;
        const visibleAiReason = isShadowMode ? null : item.aiReason || null;
        const visibleWeightAutoApprovedByAi = isShadowMode
          ? false
          : Boolean(item.weightAutoApprovedByAi);

        const reviewReasons: string[] = [];
        const addReasonUnique = (reason: string) => {
          if (reason && !reviewReasons.includes(reason)) reviewReasons.push(reason);
        };
        const effectiveWeight = item.approvedWeight || item.weight || WorkWeight.MEDIUM;
        if (item.weightApprovalStatus === PointApprovalStatus.PENDING) {
          if (validationMode === 'MODE_2_AI' && visibleAiTriggers.length > 0) {
            for (const trig of visibleAiTriggers) {
              addReasonUnique(translateAiTriggerToLabel(trig));
            }
          } else {
            let hasSpecialWeightReason = false;
            if (effectiveWeight === WorkWeight.VERY_HIGH) {
              addReasonUnique('Bobot Very High wajib diperiksa atasan');
              hasSpecialWeightReason = true;
            }
            if (exceededSelfHighQuota) {
              addReasonUnique('Melebihi batas harian Prioritas Tinggi pilihan sendiri');
              hasSpecialWeightReason = true;
            }
            if (!hasSpecialWeightReason) {
              if (validationMode === 'MODE_2_AI' && entityType === 'overtime_reports') {
                addReasonUnique('Kesesuaian bobot laporan lembur (selalu diperiksa atasan)');
              } else if (validationMode === 'MODE_2_AI') {
                addReasonUnique('Kesesuaian bobot harian');
              } else {
                addReasonUnique('Kesesuaian bobot harian (Mode Manual Atasan)');
              }
            }
          }
        }
        if (item.overtimeApprovalStatus === PointApprovalStatus.PENDING) {
          addReasonUnique(`Klaim Lembur (+${policyTimeBonus.overtimeBonusPoints} poin)`);
        }
        if (item.holidayApprovalStatus === PointApprovalStatus.PENDING) {
          addReasonUnique(
            `Klaim Kerja Tanggal Merah (+${policyTimeBonus.holidayWorkBonusPoints} poin)`,
          );
        }
        if (hasRecurringOvertimeWarning) {
          addReasonUnique('Klaim lembur/tanggal merah berulang pada tugas berlanjut');
        }
        if (reviewReasons.length === 0) {
          addReasonUnique('Pemeriksaan pengajuan harian');
        }

        return {
          entityType,
          entityId: item.id,
          sequenceNo: item.sequenceNo || null,
          taskText: item.taskText,
          reason: item.reason || null,
          assignedByName: item.assignedByUser?.fullName || meta.assignedByName || null,
          outcome: item.outcome,
          outcomeReason: item.outcomeReason || null,
          continuation: item.continuation || null,
          continuationReason: item.continuationReason || null,
          knownBlockerNote: entityType === 'commitments' ? item.knownBlockerNote || null : null,
          supportNeeded: entityType === 'commitments' ? item.supportNeeded || null : null,
          isCarryOver: Boolean(item.isCarryOver),
          carryOverDaysCount: Number(item.carryOverDaysCount || 0),
          weight: item.weight || WorkWeight.MEDIUM,
          approvedWeight: item.approvedWeight || null,
          weightApprovalStatus: item.weightApprovalStatus,
          weightAutoApprovedByAi: visibleWeightAutoApprovedByAi,
          aiRecommendedWeight: visibleAiRecommendedWeight,
          aiConfidence: visibleAiConfidence,
          aiReason: visibleAiReason,
          aiReviewTriggers: visibleAiTriggers,
          weightReviewNote: item.weightReviewNote || null,
          priorityLevel: item.priorityLevel || TaskPriorityLevel.NORMAL,
          isOvertimeClaim: Boolean(item.isOvertimeClaim),
          overtimeNote: item.overtimeNote || null,
          overtimeWorkDate: item.overtimeWorkDate ? toIsoDate(item.overtimeWorkDate) : null,
          overtimeApprovalStatus: item.overtimeApprovalStatus || null,
          isHolidayWorkClaim: Boolean(item.isHolidayWorkClaim),
          holidayWorkNote: item.holidayWorkNote || null,
          holidayApprovalStatus: item.holidayApprovalStatus || null,
          timeBonusReviewNote: item.timeBonusReviewNote || null,
          hasRecurringOvertimeWarning,
          recurringOvertimeCount: priorClaimsOnChain.length,
          priorOvertimeClaimDates,
          recurringOvertimeWarningText: hasRecurringOvertimeWarning
            ? `Perhatian: Tugas berlanjut ini sudah mengajukan klaim lembur/tanggal merah ${priorClaimsOnChain.length}x pada hari sebelumnya.`
            : null,
          linkedBlockerId: resolvingBlockerId,
          linkedBlockerCode,
          linkedBlockerTitle,
          blockerPointsAlreadyEarned,
          hasLinkedBlocker: Boolean(resolvingBlockerId),
          hinderedByBlockerId,
          hinderedByBlockerCode,
          hinderedByBlockerTitle,
          reviewReasons,
          exceededSelfHighQuota,
          highPriorityReason: meta.highPriorityReason || null,
          priorityDowngradedToNormal: Boolean(meta.priorityDowngradedToNormal),
          sameDayHighPriorityTasks,
          projectCode: meta.projectCode || item.projectCode || null,
          estimatedPoints: {
            base: Number(baseEntry?.pointsDelta || 0),
            priority: Number(priorityEntry?.pointsDelta || 0),
            timeBonus: Number(timeEntry?.pointsDelta || 0),
          },
          noBeforeEvidenceDeclared: Boolean(item.noBeforeEvidenceDeclared),
          beforeEvidences: enriched.beforeEvidences || [],
          afterEvidences: enriched.afterEvidences || [],
        };
      };

      const allDayOvertimeReports: any[] = Array.isArray(rec.overtimeReports)
        ? rec.overtimeReports
        : row.pendingOvertimeReports || [];

      const parseOvertimeRangeMinutes = (
        startTime?: string | null,
        endTime?: string | null,
      ): { start: number; end: number } | null => {
        if (
          !startTime ||
          !endTime ||
          !/^\d{2}:\d{2}$/.test(startTime) ||
          !/^\d{2}:\d{2}$/.test(endTime)
        ) {
          return null;
        }
        const [sh, sm] = startTime.split(':').map(Number);
        const [eh, em] = endTime.split(':').map(Number);
        const start = sh * 60 + sm;
        let end = eh * 60 + em;
        if (end <= start) end += 1440;
        return { start, end };
      };

      const items = [
        ...row.pendingCommitments.map((c: any) => buildItemPayload(c, 'commitments')),
        ...row.pendingAdditionalWorks.map((aw: any) => buildItemPayload(aw, 'additional_works')),
        ...(row.pendingOvertimeReports || []).map((ot: any) => {
          const curRange = parseOvertimeRangeMinutes(ot.startTime, ot.endTime);
          const overlappingOvertimePeers = curRange
            ? allDayOvertimeReports
                .filter((other: any) => {
                  if (!other || other.id === ot.id) return false;
                  const otherRange = parseOvertimeRangeMinutes(other.startTime, other.endTime);
                  if (!otherRange) return false;
                  return curRange.start < otherRange.end && otherRange.start < curRange.end;
                })
                .map((other: any) => ({
                  entityId: other.id,
                  taskText: other.taskText,
                  startTime: other.startTime,
                  endTime: other.endTime,
                  durationMinutes: Number(other.durationMinutes || 0),
                  reportType: other.reportType,
                }))
            : [];
          const hasOverlappingOvertimeHours = overlappingOvertimePeers.length > 0;
          const overtimeBonusCoveredByOtherReport =
            ot.overtimeApprovalStatus === PointApprovalStatus.NOT_REQUIRED;

          let sourceTaskContext: any = null;
          if (ot.reportType === 'CONTINUE_COMMITMENT' && ot.sourceCommitmentId) {
            const srcC = (rec.commitments || []).find((c: any) => c.id === ot.sourceCommitmentId);
            if (srcC) {
              const srcEnriched = enrichWorkItemWithEvidences(srcC, srcC.referenceLink);
              sourceTaskContext = {
                entityType: 'commitments',
                label: `Komitmen Pagi #${srcC.sequenceNo || 1}`,
                taskText: srcC.taskText,
                outcome: srcC.outcome || null,
                outcomeReason: srcC.outcomeReason || null,
                continuationReason: srcC.continuationReason || null,
                weight: srcC.approvedWeight || srcC.weight || WorkWeight.MEDIUM,
                priorityLevel: srcC.priorityLevel || TaskPriorityLevel.NORMAL,
                noBeforeEvidenceDeclared: Boolean(srcC.noBeforeEvidenceDeclared),
                beforeEvidences: srcEnriched.beforeEvidences || [],
                afterEvidences: srcEnriched.afterEvidences || [],
              };
            }
          } else if (ot.reportType === 'CONTINUE_ADDITIONAL_WORK' && ot.sourceAdditionalWorkId) {
            const srcAw = (rec.additionalWorks || []).find(
              (aw: any) => aw.id === ot.sourceAdditionalWorkId,
            );
            if (srcAw) {
              const srcMeta = awMeta[String(srcAw.id)] || {};
              const srcEnriched = enrichWorkItemWithEvidences(
                srcAw,
                srcMeta.referenceLink || null,
              );
              sourceTaskContext = {
                entityType: 'additional_works',
                label: 'Pekerjaan Tambahan',
                taskText: srcAw.taskText,
                outcome: srcAw.outcome || null,
                outcomeReason: srcAw.outcomeReason || null,
                continuationReason: srcAw.continuationReason || null,
                weight: srcAw.approvedWeight || srcAw.weight || WorkWeight.MEDIUM,
                priorityLevel: srcAw.priorityLevel || TaskPriorityLevel.NORMAL,
                noBeforeEvidenceDeclared: Boolean(srcAw.noBeforeEvidenceDeclared),
                beforeEvidences: srcEnriched.beforeEvidences || [],
                afterEvidences: srcEnriched.afterEvidences || [],
              };
            }
          }

          return {
            ...buildItemPayload(ot, 'overtime_reports'),
            reportType: ot.reportType,
            startTime: ot.startTime,
            endTime: ot.endTime,
            durationMinutes: ot.durationMinutes,
            isOvertimeClaim: !overtimeBonusCoveredByOtherReport,
            overtimeBonusCoveredByOtherReport,
            hasOverlappingOvertimeHours,
            overlappingOvertimePeers,
            overlappingOvertimeNote: hasOverlappingOvertimeHours
              ? `Jam lembur (${ot.startTime}–${ot.endTime} WIB) beririsan dengan laporan lembur lain di tanggal yang sama (dikerjakan paralel/bergantian).`
              : null,
            sourceTaskContext,
            overtimeNote: ot.overtimeNote,
            overtimeWorkDate: toIsoDate(new Date(ot.workDate)),
            isHolidayWorkClaim: false,
            projectCode: ot.projectCode || null,
            reason: ot.isOperationalIncident
              ? 'OPERATIONAL_INCIDENT'
              : otMeta[String(ot.id)]?.isManagerAssigned
                ? 'NEWLY_ASSIGNED'
                : null,
            isManagerAssigned: Boolean(otMeta[String(ot.id)]?.isManagerAssigned),
          };
        }),
      ];

      const pendingWeightCount = items.filter(
        (i) => i.weightApprovalStatus === PointApprovalStatus.PENDING,
      ).length;
      const pendingTimeClaimCount = items.filter(
        (i) =>
          i.overtimeApprovalStatus === PointApprovalStatus.PENDING ||
          i.holidayApprovalStatus === PointApprovalStatus.PENDING,
      ).length;

      const hasQualifyingUrgentAw = (rec.additionalWorks || []).some((aw: any) => {
        const validReason =
          (aw?.reason === 'NEWLY_ASSIGNED' && Boolean(aw?.assignedByUserId || aw?.assignedByUser?.id)) ||
          aw?.reason === 'OPERATIONAL_INCIDENT';
        const validOutcome =
          aw?.outcome === 'COMPLETED' || aw?.outcome === 'PARTIALLY_COMPLETED';
        const hasAfterEvidence =
          Array.isArray(aw?.evidences) &&
          aw.evidences.some((ev: any) => String(ev?.stage || '') === 'AFTER');
        return validReason && validOutcome && hasAfterEvidence;
      });
      const hasIncompleteCommitment = (rec.commitments || []).some(
        (c: any) => c?.outcome === 'PARTIALLY_COMPLETED' || c?.outcome === 'NOT_COMPLETED',
      );
      const hasDisplacedCommitmentNotice = hasQualifyingUrgentAw && hasIncompleteCommitment;

      const dailyOverview = {
        morningSubmittedAt: rec.morningSubmittedAt || null,
        morningTiming: rec.morningTiming || null,
        eodSubmittedAt: rec.eodSubmittedAt || null,
        eodTiming: rec.eodTiming || null,
        initialDailyStatus: rec.initialDailyStatus || null,
        finalDailyStatus: rec.finalDailyStatus || null,
        overrideReason: rec.overrideReason || null,
        zeroCommitmentReason: rec.zeroCommitmentReason || null,
        commitments: (rec.commitments || []).map((c: any) => ({
          id: c.id,
          sequenceNo: c.sequenceNo,
          taskText: c.taskText,
          outcome: c.outcome || null,
          outcomeReason: c.outcomeReason || null,
          continuation: c.continuation || null,
          continuationReason: c.continuationReason || null,
          weight: c.approvedWeight || c.weight || WorkWeight.MEDIUM,
          priorityLevel: c.priorityLevel || TaskPriorityLevel.NORMAL,
          weightApprovalStatus: c.weightApprovalStatus || null,
          isCarryOver: Boolean(c.isCarryOver),
          carryOverDaysCount: Number(c.carryOverDaysCount || 0),
        })),
        additionalWorks: (rec.additionalWorks || []).map((aw: any) => ({
          id: aw.id,
          taskText: aw.taskText,
          reason: aw.reason || null,
          assignedByName: aw.assignedByUser?.fullName || awMeta[String(aw.id)]?.assignedByName || null,
          outcome: aw.outcome || null,
          outcomeReason: aw.outcomeReason || null,
          continuation: aw.continuation || null,
          continuationReason: aw.continuationReason || null,
          weight: aw.approvedWeight || aw.weight || WorkWeight.MEDIUM,
          priorityLevel: aw.priorityLevel || TaskPriorityLevel.NORMAL,
          weightApprovalStatus: aw.weightApprovalStatus || null,
        })),
        overtimeReports: allDayOvertimeReports.map((ot: any) => ({
          id: ot.id,
          reportType: ot.reportType,
          taskText: ot.taskText,
          startTime: ot.startTime || null,
          endTime: ot.endTime || null,
          durationMinutes: Number(ot.durationMinutes || 0),
          outcome: ot.outcome || null,
          weight: ot.approvedWeight || ot.weight || WorkWeight.MEDIUM,
          priorityLevel: ot.priorityLevel || TaskPriorityLevel.NORMAL,
          overtimeApprovalStatus: ot.overtimeApprovalStatus || null,
          overtimeNote: ot.overtimeNote || null,
        })),
      };

      cards.push({
        dailyRecordId: rec.id,
        workDate: workDateStr,
        eodSubmittedAt: rec.eodSubmittedAt,
        employee: {
          userId: rec.userId,
          fullName: employeeName,
          email: rec.user?.email || '',
          jobTitle: snap.jobTitle || 'Karyawan',
          division: employeeDivision,
          divisionLabel: employeeDivisionLabel,
        },
        pendingWeightCount,
        pendingTimeClaimCount,
        totalPendingItems: items.length,
        hasAnyRecurringOvertimeWarning: items.some((i) => i.hasRecurringOvertimeWarning),
        hasDisplacedCommitmentNotice,
        displacedCommitmentNoticeText: hasDisplacedCommitmentNotice
          ? 'Konteks harian: Terdapat komitmen pagi yang belum selesai penuh bersamaan dengan pengerjaan tugas darurat / penugasan atasan berbukti hari ini (bebas potongan keterlambatan -5 hari ini & kelonggaran +1 hari Bonus Prioritas).'
          : null,
        dailyOverview,
        items,
      });
    }

    return {
      validationMode,
      aiFallbackActive,
      aiRuntime,
      cards,
      totalCards: cards.length,
      totalPendingItems: cards.reduce((acc, c) => acc + c.totalPendingItems, 0),
      policyTimeBonus,
      policyPointScale,
    };
  }

  /**
   * Butir 2.14: Mengambil daftar tugas harian yang SUDAH DIPERIKSA pada bulan terpilih
   * agar atasan dapat melakukan Revisi Bobot/Klaim (Jenis 1A) atau Penyesuaian Kualitas Hasil Tugas (Jenis 1B)
   * langsung sambil melihat bukti Before–After tugas tersebut.
   */
  async getReviewedDailyCards(
    actorUserId: string,
    filters?: { periodMonth?: string; division?: string; search?: string },
  ) {
    const ctx = await this.resolveReviewerContext(actorUserId);
    const scope = await this.resolveEligibleDailySubjectUserIds(ctx);
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const periodMonth = (filters?.periodMonth || todayStr.slice(0, 7)).trim();
    const activePointCfg = await this.pointLedgerEngine.resolvePointPolicy(this.clockService.now());
    const isShadowModeReviewed = activePointCfg?.validationMode === 'MODE_1_SHADOW_AI';
    const policyTimeBonus = {
      overtimeBonusPoints: Number(activePointCfg?.overtimeBonusPoints ?? 5),
      holidayWorkBonusPoints: Number(activePointCfg?.holidayWorkBonusPoints ?? 5),
    };
    const policyPointScale = {
      basePoints: {
        LOW: Number(activePointCfg?.basePoints?.LOW ?? 5),
        MEDIUM: Number(activePointCfg?.basePoints?.MEDIUM ?? 10),
        HIGH: Number(activePointCfg?.basePoints?.HIGH ?? 20),
        VERY_HIGH: Number(activePointCfg?.basePoints?.VERY_HIGH ?? 30),
      },
      priorityBonusLowMedium: Number(activePointCfg?.priorityBonusLowMedium ?? 5),
      priorityBonusHighVeryHigh: Number(activePointCfg?.priorityBonusHighVeryHigh ?? 10),
    };

    if (!/^\d{4}-\d{2}$/.test(periodMonth)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Format bulan periode harus YYYY-MM.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (!scope.allowAllExceptSelf && scope.userIds.length === 0) {
      return {
        periodMonth,
        cards: [],
        totalCards: 0,
        totalReviewedItems: 0,
        policyTimeBonus,
        policyPointScale,
      };
    }

    const [yStr, mStr] = periodMonth.split('-');
    const lastDay = new Date(Date.UTC(Number(yStr), Number(mStr), 0)).getUTCDate();
    const firstDate = new Date(`${periodMonth}-01`);
    const lastDate = new Date(`${periodMonth}-${String(lastDay).padStart(2, '0')}`);

    const records: any[] = (this.prisma as any).dailyAccountabilityRecord?.findMany
      ? await (this.prisma as any).dailyAccountabilityRecord.findMany({
          where: {
            workDate: { gte: firstDate, lte: lastDate },
            userId: scope.allowAllExceptSelf
              ? { not: actorUserId }
              : { in: scope.userIds },
          },
          include: {
            user: { select: { id: true, fullName: true, email: true } },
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
          orderBy: [{ workDate: 'desc' }],
        })
      : [];

    const isSettled = (s?: string | null) =>
      s === PointApprovalStatus.APPROVED ||
      s === PointApprovalStatus.REVISED ||
      s === PointApprovalStatus.REJECTED;

    const allReviewedIds: string[] = [];
    for (const rec of records || []) {
      for (const c of rec.commitments || []) {
        if (isSettled(c.weightApprovalStatus) || isSettled(c.holidayApprovalStatus)) {
          allReviewedIds.push(c.id);
        }
      }
      for (const aw of rec.additionalWorks || []) {
        if (isSettled(aw.weightApprovalStatus) || isSettled(aw.holidayApprovalStatus)) {
          allReviewedIds.push(aw.id);
        }
      }
      for (const ot of rec.overtimeReports || []) {
        if (isSettled(ot.weightApprovalStatus) || isSettled(ot.overtimeApprovalStatus)) {
          allReviewedIds.push(ot.id);
        }
      }
    }

    const earnedMap = new Map<string, number>();
    if (allReviewedIds.length > 0 && (this.prisma as any).pointLedgerEntry?.findMany) {
      const entries = await (this.prisma as any).pointLedgerEntry.findMany({
        where: {
          sourceEntityId: { in: allReviewedIds },
          status: PointLedgerStatus.APPROVED,
        },
        select: { sourceEntityId: true, pointsDelta: true },
      });
      for (const le of entries || []) {
        earnedMap.set(
          le.sourceEntityId,
          (earnedMap.get(le.sourceEntityId) || 0) + Number(le.pointsDelta || 0),
        );
      }
    }

    const searchNorm = (filters?.search || '').trim().toLowerCase();
    const divFilter = (filters?.division || '').trim();
    const cards: any[] = [];

    for (const rec of records || []) {
      const snap = (rec.orgContextSnapshot as any) || {};
      const cmtMeta = snap.commitmentMeta || {};
      const awMeta = snap.additionalWorkMeta || {};
      const otMeta = snap.overtimeReportMeta || {};
      const employeeDivision = snap.function || 'Engineering';
      const employeeDivisionLabel = formatCanonicalDivisionLabel(employeeDivision);
      const employeeName = rec.user?.fullName || 'Anggota Tim';
      const workDateStr = toIsoDate(rec.workDate);

      if (divFilter && divFilter !== 'ALL' && employeeDivision !== divFilter) continue;
      if (
        searchNorm &&
        !employeeName.toLowerCase().includes(searchNorm) &&
        !(snap.jobTitle || '').toLowerCase().includes(searchNorm) &&
        !employeeDivisionLabel.toLowerCase().includes(searchNorm)
      ) {
        continue;
      }

      const items: any[] = [];
      const mapItem = (
        item: any,
        entityType: 'commitments' | 'additional_works' | 'overtime_reports',
      ) => {
        const meta =
          entityType === 'additional_works'
            ? awMeta[String(item.id)] || {}
            : entityType === 'commitments'
              ? cmtMeta[String(item.sequenceNo)] || {}
              : otMeta[String(item.id)] || {};
        const enriched = enrichWorkItemWithEvidences(item, item.referenceLink || meta.referenceLink || null);
        const totalEarnedPointsForTask = Math.max(0, earnedMap.get(item.id) || 0);
        const isOvertime = entityType === 'overtime_reports';
        const hasTimeBonusClaim = isOvertime
          ? item.overtimeApprovalStatus !== PointApprovalStatus.NOT_REQUIRED
          : Boolean(item.isHolidayWorkClaim || item.isOvertimeClaim);
        items.push({
          entityType,
          entityId: item.id,
          workDate: workDateStr,
          sequenceNo: item.sequenceNo || null,
          reportType: item.reportType || null,
          startTime: item.startTime || null,
          endTime: item.endTime || null,
          durationMinutes: item.durationMinutes || null,
          taskText: item.taskText,
          reason: item.reason || null,
          assignedByName: item.assignedByUser?.fullName || meta.assignedByName || null,
          outcome: item.outcome || null,
          outcomeReason: item.outcomeReason || null,
          currentWeight: (item.approvedWeight || item.weight || WorkWeight.MEDIUM) as WorkWeight,
          weight: item.weight || WorkWeight.MEDIUM,
          approvedWeight: item.approvedWeight || null,
          weightApprovalStatus: item.weightApprovalStatus,
          weightAutoApprovedByAi: isShadowModeReviewed
            ? false
            : Boolean(item.weightAutoApprovedByAi),
          aiRecommendedWeight: isShadowModeReviewed ? null : item.aiRecommendedWeight || null,
          aiConfidence:
            isShadowModeReviewed || item.aiConfidence === undefined ? null : item.aiConfidence,
          aiReason: isShadowModeReviewed ? null : item.aiReason || null,
          weightReviewNote: item.weightReviewNote || null,
          priorityLevel: item.priorityLevel || TaskPriorityLevel.NORMAL,
          hasTimeBonusClaim,
          isOvertimeClaim: isOvertime
            ? item.overtimeApprovalStatus !== PointApprovalStatus.NOT_REQUIRED
            : Boolean(item.isOvertimeClaim),
          isHolidayWorkClaim: Boolean(item.isHolidayWorkClaim),
          overtimeApprovalStatus: item.overtimeApprovalStatus || null,
          holidayApprovalStatus: item.holidayApprovalStatus || null,
          totalEarnedPointsForTask,
          projectCode: meta.projectCode || item.projectCode || null,
          noBeforeEvidenceDeclared: Boolean(item.noBeforeEvidenceDeclared),
          beforeEvidences: enriched.beforeEvidences || [],
          afterEvidences: enriched.afterEvidences || [],
        });
      };

      for (const c of rec.commitments || []) {
        if (isSettled(c.weightApprovalStatus) || isSettled(c.holidayApprovalStatus)) {
          mapItem(c, 'commitments');
        }
      }
      for (const aw of rec.additionalWorks || []) {
        if (isSettled(aw.weightApprovalStatus) || isSettled(aw.holidayApprovalStatus)) {
          mapItem(aw, 'additional_works');
        }
      }
      for (const ot of rec.overtimeReports || []) {
        if (isSettled(ot.weightApprovalStatus) || isSettled(ot.overtimeApprovalStatus)) {
          mapItem(ot, 'overtime_reports');
        }
      }

      if (items.length > 0) {
        cards.push({
          dailyRecordId: rec.id,
          workDate: workDateStr,
          employee: {
            userId: rec.userId,
            fullName: employeeName,
            email: rec.user?.email || '',
            jobTitle: snap.jobTitle || 'Karyawan',
            division: employeeDivision,
            divisionLabel: employeeDivisionLabel,
          },
          totalReviewedItems: items.length,
          items,
        });
      }
    }

    return {
      periodMonth,
      cards,
      totalCards: cards.length,
      totalReviewedItems: cards.reduce((acc, c) => acc + c.totalReviewedItems, 0),
      policyTimeBonus,
      policyPointScale,
    };
  }

  /**
   * Keputusan atasan per item tugas: mendukung persetujuan/revisi Bobot dan persetujuan/penolakan Klaim Lembur/Tanggal Merah secara independen (K-02).
   * Bila `saveAsDivisionExample = true` saat revisi bobot, tugas langsung ditambahkan ke tabel Contoh Bobot Pekerjaan Divisi.
   */
  async submitTaskDecision(
    actorUserId: string,
    entityType: 'commitments' | 'additional_works' | 'overtime_reports',
    entityId: string,
    dto: TaskPointDecisionDto,
    auditMeta?: { ipAddress?: string; userAgent?: string },
  ) {
    if (
      entityType !== 'commitments' &&
      entityType !== 'additional_works' &&
      entityType !== 'overtime_reports'
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Jenis tugas tidak valid (harus commitments, additional_works, atau overtime_reports).',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (!dto.weightDecision && !dto.timeBonusDecision && !dto.priorityDecision) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Pilih minimal satu keputusan: persetujuan/revisi bobot, penyesuaian prioritas, atau persetujuan/penolakan klaim waktu.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (dto.weightDecision === 'REVISE') {
      if (!dto.revisedWeight) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Bobot pengganti wajib dipilih saat merevisi bobot tugas.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (!dto.weightReviewNote || dto.weightReviewNote.trim().length < 5) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Catatan alasan revisi bobot wajib diisi minimal 5 karakter.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    if (dto.timeBonusDecision === 'REJECT') {
      if (!dto.timeBonusReviewNote || dto.timeBonusReviewNote.trim().length < 5) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Catatan alasan penolakan klaim Lembur/Tanggal Merah wajib diisi minimal 5 karakter.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const task: any =
      entityType === 'commitments'
        ? await this.prisma.commitment.findUnique({
            where: { id: entityId },
            include: {
              dailyRecord: {
                include: { user: { select: { id: true, fullName: true } } },
              },
            },
          })
        : entityType === 'additional_works'
          ? await this.prisma.additionalWork.findUnique({
              where: { id: entityId },
              include: {
                dailyRecord: {
                  include: { user: { select: { id: true, fullName: true } } },
                },
              },
            })
          : await (this.prisma as any).overtimeReport.findUnique({
              where: { id: entityId },
              include: {
                dailyRecord: {
                  include: { user: { select: { id: true, fullName: true } } },
                },
              },
            });

    if (!task || !task.dailyRecord) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Item tugas tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const ctx = await this.resolveReviewerContext(actorUserId);
    await this.assertCanReviewDailyEmployee(ctx, task.dailyRecord.userId);

    const settled =
      entityType === 'overtime_reports'
        ? await this.pointLedgerEngine.settleOvertimeReportDecision({
            overtimeReportId: entityId,
            reviewerUserId: actorUserId,
            weightDecision: dto.weightDecision,
            revisedWeight: dto.revisedWeight,
            weightReviewNote: dto.weightReviewNote?.trim(),
            timeBonusDecision: dto.timeBonusDecision,
            timeBonusReviewNote: dto.timeBonusReviewNote?.trim(),
          })
        : await this.pointLedgerEngine.settleTaskReviewDecision({
            entityType,
            entityId,
            reviewerUserId: actorUserId,
            weightDecision: dto.weightDecision,
            revisedWeight: dto.revisedWeight,
            weightReviewNote: dto.weightReviewNote?.trim(),
            timeBonusDecision: dto.timeBonusDecision,
            timeBonusReviewNote: dto.timeBonusReviewNote?.trim(),
            priorityDecision: dto.priorityDecision,
          });

    const snap = (task.dailyRecord.orgContextSnapshot as any) || {};
    const employeeDivision = (snap.function || CanonicalFunction.Engineering) as CanonicalFunction;
    let savedExampleId: string | null = null;

    // Fase 4: Rekam keputusan final bobot oleh atasan untuk statistik akurasi AI (Mode 2 & Shadow Mode)
    if (dto.weightDecision && this.aiWeightService) {
      const finalWeightForAi = (settled?.finalWeight ||
        dto.revisedWeight ||
        task.weight ||
        WorkWeight.MEDIUM) as WorkWeight;
      await this.aiWeightService
        .recordManagerFinalDecision({
          entityType,
          entityId,
          managerFinalWeight: finalWeightForAi,
        })
        .catch(() => undefined);
    }

    // Opsional: Simpan hasil revisi bobot ke daftar Contoh Bobot Pekerjaan Divisi (R-08 / Fase 3.4)
    if (
      dto.weightDecision === 'REVISE' &&
      dto.saveAsDivisionExample === true &&
      dto.revisedWeight &&
      (this.prisma as any).workWeightExample?.create
    ) {
      try {
        const existingEx = (this.prisma as any).workWeightExample.findFirst
          ? await (this.prisma as any).workWeightExample.findFirst({
              where: { sourceTaskId: entityId },
              select: { id: true },
            })
          : null;
        if (!existingEx) {
          const createdEx = await (this.prisma as any).workWeightExample.create({
            data: {
              function: employeeDivision,
              roleTitleScope: snap.jobTitle || null,
              weight: dto.revisedWeight,
              exampleText: String(task.taskText || '').trim().slice(0, 500),
              hintNote: `Disimpan dari revisi atasan: ${dto.weightReviewNote?.trim() || ''}`,
              sortOrder: 50,
              isActive: true,
              isSystemDefault: false,
              sourceTaskId: entityId,
              createdByUserId: actorUserId,
              updatedByUserId: actorUserId,
            },
            select: { id: true },
          });
          savedExampleId = createdEx?.id || null;
        }
      } catch {
        // Jangan gagalkan penyimpanan keputusan poin jika penyimpanan contoh duplikat
      }
    }

    const now = this.clockService.now();
    if ((this.prisma as any).auditLog?.create) {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId,
          actionCode: 'POINT_TASK_REVIEWED',
          relatedEntityType: entityType,
          relatedEntityId: entityId,
          valueBefore: {
            weight: task.weight,
            weightApprovalStatus: task.weightApprovalStatus,
            overtimeApprovalStatus: task.overtimeApprovalStatus,
            holidayApprovalStatus: task.holidayApprovalStatus,
          },
          valueAfter: {
            weightDecision: dto.weightDecision || null,
            finalWeight: settled?.finalWeight || task.weight,
            timeBonusDecision: dto.timeBonusDecision || null,
            priorityDecision: dto.priorityDecision || null,
            savedExampleId,
          },
          ipAddress: auditMeta?.ipAddress || null,
          userAgent: auditMeta?.userAgent || null,
        },
      });
    }

    // Kirim notifikasi ke karyawan bila ada revisi bobot, penurunan prioritas, atau penolakan klaim waktu
    if (
      (dto.weightDecision === 'REVISE' ||
        dto.timeBonusDecision === 'REJECT' ||
        dto.priorityDecision === 'DOWNGRADE_TO_NORMAL') &&
      (this.prisma as any).notification?.create
    ) {
      const parts: string[] = [];
      if (dto.weightDecision === 'REVISE' && dto.revisedWeight) {
        parts.push(
          `Bobot tugas "${String(task.taskText).slice(0, 80)}" direvisi dari ${getWorkWeightLabel(task.weight)} menjadi ${getWorkWeightLabel(dto.revisedWeight)} (Catatan: ${dto.weightReviewNote?.trim()}).`,
        );
      }
      if (dto.priorityDecision === 'DOWNGRADE_TO_NORMAL') {
        parts.push(
          `Tingkat prioritas pada tugas "${String(task.taskText).slice(0, 80)}" disesuaikan menjadi Normal oleh atasan pemeriksa (poin dasar hasil kerja tetap utuh).`,
        );
      }
      if (dto.timeBonusDecision === 'REJECT') {
        parts.push(
          `Klaim tambahan waktu pada tugas "${String(task.taskText).slice(0, 80)}" ditolak (Catatan: ${dto.timeBonusReviewNote?.trim()}).`,
        );
      }
      try {
        await (this.prisma as any).notification.create({
          data: {
            recipientUserId: task.dailyRecord.userId,
            triggerType: 'POINT_TASK_REVIEW_UPDATED',
            channel: NotificationChannel.IN_APP_CENTER,
            title: 'Hasil Pemeriksaan Poin Tugas Harian',
            message: `${parts.join(' ')} Anda memiliki hak klarifikasi dalam 2 hari kerja bila ingin menyampaikan bukti tambahan.`,
            actionUrl: '/points/me',
            relatedEntityType: entityType,
            relatedEntityId: entityId,
            status: NotificationStatus.SENT,
            sentAt: now,
          },
        });
      } catch {
        // Jangan gagalkan respons utama
      }
    }

    return {
      ...settled,
      savedExampleId,
      message: 'Keputusan pemeriksaan poin berhasil disimpan.',
    };
  }

  /**
   * Tombol "Setujui Sekaligus Pengajuan Hari Ini":
   * Menyetujui seluruh bobot dan klaim Lembur/Tanggal Merah yang masih PENDING pada 1 kartu karyawan.
   */
  async approveAllForDailyRecord(
    actorUserId: string,
    dailyRecordId: string,
    auditMeta?: { ipAddress?: string; userAgent?: string },
  ) {
    const record: any = await (this.prisma as any).dailyAccountabilityRecord.findUnique({
      where: { id: dailyRecordId },
      include: {
        user: { select: { id: true, fullName: true } },
        commitments: true,
        additionalWorks: true,
        overtimeReports: true,
      },
    });

    if (!record) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Catatan harian tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const ctx = await this.resolveReviewerContext(actorUserId);
    await this.assertCanReviewDailyEmployee(ctx, record.userId);

    let approvedWeightCount = 0;
    let approvedTimeClaimCount = 0;

    for (const c of record.commitments || []) {
      const needWeight = c.weightApprovalStatus === PointApprovalStatus.PENDING;
      const needTime =
        c.overtimeApprovalStatus === PointApprovalStatus.PENDING ||
        c.holidayApprovalStatus === PointApprovalStatus.PENDING;
      if (!needWeight && !needTime) continue;

      await this.pointLedgerEngine.settleTaskReviewDecision({
        entityType: 'commitments',
        entityId: c.id,
        reviewerUserId: actorUserId,
        ...(needWeight ? { weightDecision: 'APPROVE' as const } : {}),
        ...(needTime ? { timeBonusDecision: 'APPROVE' as const } : {}),
      });
      if (needWeight) {
        approvedWeightCount += 1;
        await this.aiWeightService
          ?.recordManagerFinalDecision({
            entityType: 'commitments',
            entityId: c.id,
            managerFinalWeight: (c.approvedWeight || c.weight || WorkWeight.MEDIUM) as WorkWeight,
          })
          .catch(() => undefined);
      }
      if (needTime) approvedTimeClaimCount += 1;
    }

    for (const aw of record.additionalWorks || []) {
      const needWeight = aw.weightApprovalStatus === PointApprovalStatus.PENDING;
      const needTime =
        aw.overtimeApprovalStatus === PointApprovalStatus.PENDING ||
        aw.holidayApprovalStatus === PointApprovalStatus.PENDING;
      if (!needWeight && !needTime) continue;

      await this.pointLedgerEngine.settleTaskReviewDecision({
        entityType: 'additional_works',
        entityId: aw.id,
        reviewerUserId: actorUserId,
        ...(needWeight ? { weightDecision: 'APPROVE' as const } : {}),
        ...(needTime ? { timeBonusDecision: 'APPROVE' as const } : {}),
      });
      if (needWeight) {
        approvedWeightCount += 1;
        await this.aiWeightService
          ?.recordManagerFinalDecision({
            entityType: 'additional_works',
            entityId: aw.id,
            managerFinalWeight: (aw.approvedWeight || aw.weight || WorkWeight.MEDIUM) as WorkWeight,
          })
          .catch(() => undefined);
      }
      if (needTime) approvedTimeClaimCount += 1;
    }

    for (const ot of record.overtimeReports || []) {
      const needWeight = ot.weightApprovalStatus === PointApprovalStatus.PENDING;
      const needTime = ot.overtimeApprovalStatus === PointApprovalStatus.PENDING;
      if (!needWeight && !needTime) continue;

      await this.pointLedgerEngine.settleOvertimeReportDecision({
        overtimeReportId: ot.id,
        reviewerUserId: actorUserId,
        ...(needWeight ? { weightDecision: 'APPROVE' as const } : {}),
        ...(needTime ? { timeBonusDecision: 'APPROVE' as const } : {}),
      });
      if (needWeight) {
        approvedWeightCount += 1;
        await this.aiWeightService
          ?.recordManagerFinalDecision({
            entityType: 'overtime_reports',
            entityId: ot.id,
            managerFinalWeight: (ot.approvedWeight || ot.weight || WorkWeight.MEDIUM) as WorkWeight,
          })
          .catch(() => undefined);
      }
      if (needTime) approvedTimeClaimCount += 1;
    }

    if ((this.prisma as any).auditLog?.create) {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId,
          actionCode: 'POINT_DAILY_CARD_APPROVED_ALL',
          relatedEntityType: 'daily_accountability_records',
          relatedEntityId: dailyRecordId,
          valueAfter: {
            employeeUserId: record.userId,
            workDate: toIsoDate(record.workDate),
            approvedWeightCount,
            approvedTimeClaimCount,
          },
          ipAddress: auditMeta?.ipAddress || null,
          userAgent: auditMeta?.userAgent || null,
        },
      });
    }

    return {
      dailyRecordId,
      approvedWeightCount,
      approvedTimeClaimCount,
      message: `Seluruh pengajuan poin milik ${record.user?.fullName || 'karyawan'} (${approvedWeightCount} bobot, ${approvedTimeClaimCount} klaim waktu) telah disetujui.`,
    };
  }

  private async buildAlertScopeWhere(
    ctx: ReviewerScopeContext,
    statusFilter?: IntegrityAlertStatus | 'ALL',
  ): Promise<any | null> {
    if (!ctx.canViewAlerts) return null;

    const where: any = {
      subjectUserId: { not: ctx.actorUserId },
    };
    if (statusFilter && statusFilter !== 'ALL') {
      where.status = statusFilter;
    }

    if (ctx.isDirector || ctx.isHrga || ctx.isSystemAdmin) {
      return where;
    }

    // HEAD: hanya karyawan pada divisinya
    if (ctx.isHead && ctx.functionName && (this.prisma as any).organizationalAssignment?.findMany) {
      const today = new Date(this.clockService.todayString('Asia/Jakarta'));
      const divMembers = await (this.prisma as any).organizationalAssignment.findMany({
        where: {
          function: ctx.functionName,
          effectiveDate: { lte: today },
          OR: [{ endDate: null }, { endDate: { gte: today } }],
        },
        select: { userId: true },
      });
      const ids = (divMembers || [])
        .map((m: any) => m.userId)
        .filter((id: string) => id && id !== ctx.actorUserId);
      where.subjectUserId = { in: ids };
      return where;
    }

    return null;
  }

  /**
   * Tab 2: Daftar Peringatan & Sorotan Integritas (HIDDEN_RISK, CANCELLED_AFTER_PARTIAL_3X, LOW_TASK_SPLITTING, ABNORMAL_HEAVY_RATIO, SUPPORT_PAIR_4X).
   */
  async getIntegrityAlerts(actorUserId: string, statusParam?: string) {
    const ctx = await this.resolveReviewerContext(actorUserId);
    if (!ctx.canViewAlerts) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Hanya Head Divisi, HRGA, atau Direktur yang dapat melihat Peringatan & Sorotan Integritas.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const statusFilter =
      statusParam === 'ALL'
        ? 'ALL'
        : ((statusParam as IntegrityAlertStatus) || IntegrityAlertStatus.OPEN);
    const where = await this.buildAlertScopeWhere(ctx, statusFilter);
    if (!where) return { alerts: [], canActionAlerts: ctx.canActionAlerts };

    const rows = await (this.prisma as any).pointIntegrityAlert.findMany({
      where,
      include: {
        subjectUser: {
          select: {
            id: true,
            fullName: true,
            email: true,
            orgAssignments: {
              orderBy: { effectiveDate: 'desc' },
              take: 1,
              select: { jobTitle: true, function: true },
            },
          },
        },
        reviewedBy: { select: { id: true, fullName: true } },
        directorDecidedBy: { select: { id: true, fullName: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 100,
    });

    const contextByAlertId = await this.buildAlertContextMap(rows || []);

    return {
      canActionAlerts: ctx.canActionAlerts,
      isDirector: ctx.isDirector,
      alerts: (rows || []).map((a: any) => {
        const org = a.subjectUser?.orgAssignments?.[0];
        const ctxData = contextByAlertId.get(a.id) || {
          dailyOverview: null,
          resolvedBlocker: null,
          resolvedPairUsers: null,
        };
        return {
          id: a.id,
          alertType: a.alertType,
          status: a.status,
          workDate: toIsoDate(a.workDate),
          periodMonth: a.periodMonth,
          relatedEntityType: a.relatedEntityType,
          relatedEntityId: a.relatedEntityId,
          summaryTitle: a.summaryTitle,
          detailPayload: a.detailPayload || {},
          dailyOverview: ctxData.dailyOverview,
          resolvedBlocker: ctxData.resolvedBlocker,
          resolvedPairUsers: ctxData.resolvedPairUsers,
          reviewNote: a.reviewNote || null,
          reviewedAt: a.reviewedAt || null,
          reviewedByName: a.reviewedBy?.fullName || null,
          directorDecisionNote: a.directorDecisionNote || null,
          directorDecidedAt: a.directorDecidedAt || null,
          directorDecidedByName: a.directorDecidedBy?.fullName || null,
          createdAt: a.createdAt,
          subject: {
            userId: a.subjectUserId,
            fullName: a.subjectUser?.fullName || 'Karyawan',
            jobTitle: org?.jobTitle || 'Karyawan',
            division: org?.function || null,
            divisionLabel: org?.function ? formatCanonicalDivisionLabel(org.function) : '-',
          },
        };
      }),
    };
  }

  /**
   * Memperkaya daftar peringatan integritas / antrean Direktur dengan laporan harian tanggal kerja terkait,
   * judul Blocker (bila tertaut di detailPayload), dan nama pasangan rekan (khusus SUPPORT_PAIR_4X).
   */
  private async buildAlertContextMap(rows: any[]): Promise<
    Map<
      string,
      {
        dailyOverview: any | null;
        resolvedBlocker: { id: string; code: string; title: string } | null;
        resolvedPairUsers: { reporterName: string | null; supporterName: string | null } | null;
      }
    >
  > {
    const map = new Map<
      string,
      {
        dailyOverview: any | null;
        resolvedBlocker: { id: string; code: string; title: string } | null;
        resolvedPairUsers: { reporterName: string | null; supporterName: string | null } | null;
      }
    >();
    if (!Array.isArray(rows) || rows.length === 0) return map;

    const subjectIds = Array.from(new Set(rows.map((a) => a?.subjectUserId).filter(Boolean)));
    const workDateObjs = Array.from(
      new Set(rows.map((a) => (a?.workDate ? toIsoDate(a.workDate) : '')).filter(Boolean)),
    ).map((ds) => new Date(ds));

    const blockerIds = new Set<string>();
    const pairUserIds = new Set<string>();
    for (const a of rows) {
      const p = (a?.detailPayload as any) || {};
      if (p.linkedBlockerId) blockerIds.add(String(p.linkedBlockerId));
      if (p.reporterUserId) pairUserIds.add(String(p.reporterUserId));
      if (p.supporterUserId) pairUserIds.add(String(p.supporterUserId));
    }

    const [dailyRecords, blockerRows, pairUserRows] = await Promise.all([
      subjectIds.length > 0 &&
      workDateObjs.length > 0 &&
      (this.prisma as any).dailyAccountabilityRecord?.findMany
        ? (this.prisma as any).dailyAccountabilityRecord
            .findMany({
              where: {
                userId: { in: subjectIds },
                workDate: { in: workDateObjs },
              },
              include: {
                commitments: { orderBy: { sequenceNo: 'asc' } },
                additionalWorks: {
                  orderBy: { createdAt: 'asc' },
                  include: { assignedByUser: { select: { id: true, fullName: true } } },
                },
                overtimeReports: { orderBy: { createdAt: 'asc' } },
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      blockerIds.size > 0 && (this.prisma as any).blockerTicket?.findMany
        ? (this.prisma as any).blockerTicket
            .findMany({
              where: { id: { in: Array.from(blockerIds) } },
              select: { id: true, description: true },
            })
            .catch(() => [])
        : Promise.resolve([]),
      pairUserIds.size > 0 && (this.prisma as any).user?.findMany
        ? (this.prisma as any).user
            .findMany({
              where: { id: { in: Array.from(pairUserIds) } },
              select: { id: true, fullName: true },
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const recordByUserDate = new Map<string, any>();
    for (const rec of dailyRecords || []) {
      if (!rec?.userId || !rec?.workDate) continue;
      recordByUserDate.set(`${rec.userId}:${toIsoDate(rec.workDate)}`, rec);
    }

    const blockerById = new Map<string, { id: string; code: string; title: string }>();
    for (const b of blockerRows || []) {
      if (!b?.id) continue;
      blockerById.set(b.id, {
        id: b.id,
        code: `#BLK-${String(b.id).slice(0, 6).toUpperCase()}`,
        title: String(b.description || '').trim() || 'Tiket Blocker',
      });
    }

    const userNameById = new Map<string, string>();
    for (const u of pairUserRows || []) {
      if (u?.id && u?.fullName) userNameById.set(u.id, u.fullName);
    }

    for (const a of rows) {
      const workDateStr = a?.workDate ? toIsoDate(a.workDate) : '';
      const rec = recordByUserDate.get(`${a.subjectUserId}:${workDateStr}`) || null;
      const snap = (rec?.orgContextSnapshot as any) || {};
      const awMeta = snap.additionalWorkMeta || {};

      const dailyOverview = rec
        ? {
            morningSubmittedAt: rec.morningSubmittedAt || null,
            morningTiming: rec.morningTiming || null,
            eodSubmittedAt: rec.eodSubmittedAt || null,
            eodTiming: rec.eodTiming || null,
            initialDailyStatus: rec.initialDailyStatus || null,
            finalDailyStatus: rec.finalDailyStatus || null,
            overrideReason: rec.overrideReason || null,
            zeroCommitmentReason: rec.zeroCommitmentReason || null,
            commitments: (rec.commitments || []).map((c: any) => ({
              id: c.id,
              sequenceNo: c.sequenceNo,
              taskText: c.taskText,
              outcome: c.outcome || null,
              outcomeReason: c.outcomeReason || null,
              continuation: c.continuation || null,
              continuationReason: c.continuationReason || null,
              weight: c.approvedWeight || c.weight || WorkWeight.MEDIUM,
              priorityLevel: c.priorityLevel || TaskPriorityLevel.NORMAL,
              weightApprovalStatus: c.weightApprovalStatus || null,
              isCarryOver: Boolean(c.isCarryOver),
              carryOverDaysCount: Number(c.carryOverDaysCount || 0),
            })),
            additionalWorks: (rec.additionalWorks || []).map((aw: any) => ({
              id: aw.id,
              taskText: aw.taskText,
              reason: aw.reason || null,
              assignedByName:
                aw.assignedByUser?.fullName || awMeta[String(aw.id)]?.assignedByName || null,
              outcome: aw.outcome || null,
              outcomeReason: aw.outcomeReason || null,
              continuation: aw.continuation || null,
              continuationReason: aw.continuationReason || null,
              weight: aw.approvedWeight || aw.weight || WorkWeight.MEDIUM,
              priorityLevel: aw.priorityLevel || TaskPriorityLevel.NORMAL,
              weightApprovalStatus: aw.weightApprovalStatus || null,
            })),
            overtimeReports: (rec.overtimeReports || []).map((ot: any) => ({
              id: ot.id,
              reportType: ot.reportType,
              taskText: ot.taskText,
              startTime: ot.startTime || null,
              endTime: ot.endTime || null,
              durationMinutes: Number(ot.durationMinutes || 0),
              outcome: ot.outcome || null,
              weight: ot.approvedWeight || ot.weight || WorkWeight.MEDIUM,
              priorityLevel: ot.priorityLevel || TaskPriorityLevel.NORMAL,
              overtimeApprovalStatus: ot.overtimeApprovalStatus || null,
              overtimeNote: ot.overtimeNote || null,
            })),
          }
        : null;

      const p = (a?.detailPayload as any) || {};
      const resolvedBlocker = p.linkedBlockerId
        ? blockerById.get(String(p.linkedBlockerId)) || {
            id: String(p.linkedBlockerId),
            code: `#BLK-${String(p.linkedBlockerId).slice(0, 6).toUpperCase()}`,
            title: 'Tiket Blocker',
          }
        : null;

      const resolvedPairUsers =
        p.reporterUserId || p.supporterUserId
          ? {
              reporterName: p.reporterUserId ? userNameById.get(String(p.reporterUserId)) || null : null,
              supporterName: p.supporterUserId
                ? userNameById.get(String(p.supporterUserId)) || null
                : null,
            }
          : null;

      map.set(a.id, { dailyOverview, resolvedBlocker, resolvedPairUsers });
    }

    return map;
  }

  /**
   * Penanganan Sorotan Integritas oleh Head Divisi atau Direktur:
   * - DISMISS_REASONABLE -> Tutup Peringatan (Wajar) = 0 poin
   * - PENALTY_HIDDEN_RISK_25 -> Tetapkan -25 poin langsung
   * - PROPOSE_HIDDEN_RISK_50 -> Ajukan -50 poin ke Direktur (PENDING_DIRECTOR_50) atau langsung sahkan bila Direktur sendiri
   * - PENALTY_INTEGRITY_20 -> Batalkan poin tugas terkait + potong -20 poin.
   */
  async resolveIntegrityAlert(
    actorUserId: string,
    alertId: string,
    dto: ResolveIntegrityAlertDto,
    auditMeta?: { ipAddress?: string; userAgent?: string },
  ) {
    const ctx = await this.resolveReviewerContext(actorUserId);
    if (!ctx.canActionAlerts) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Hanya Head Divisi atau Direktur yang berwenang menetapkan tindakan atas Sorotan Integritas.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const alert: any = await (this.prisma as any).pointIntegrityAlert.findUnique({
      where: { id: alertId },
      include: {
        subjectUser: {
          select: {
            id: true,
            fullName: true,
            orgAssignments: {
              orderBy: { effectiveDate: 'desc' },
              take: 1,
              select: { function: true },
            },
          },
        },
      },
    });

    if (!alert) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Peringatan sorotan integritas tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (alert.subjectUserId === actorUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Anda tidak diperbolehkan memproses peringatan integritas milik diri sendiri.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (ctx.isHead && !ctx.isDirector) {
      const subjectDiv = alert.subjectUser?.orgAssignments?.[0]?.function;
      if (subjectDiv && ctx.functionName && subjectDiv !== ctx.functionName) {
        throw new AppException({
          code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
          message: 'Head Divisi hanya dapat menindak peringatan integritas anggota divisinya sendiri.',
          statusCode: HttpStatus.FORBIDDEN,
        });
      }
    }

    if (alert.status !== IntegrityAlertStatus.OPEN) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Peringatan ini sudah diproses sebelumnya.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const trimmedNote = dto.reviewNote.trim();
    const now = this.clockService.now();
    const workDateStr = toIsoDate(alert.workDate);
    const pointCfg = await this.pointLedgerEngine.resolvePointPolicy(new Date(workDateStr));

    let nextStatus: IntegrityAlertStatus = IntegrityAlertStatus.DISMISSED_VALID;
    let penaltyApplied = 0;

    if (dto.action === 'DISMISS_REASONABLE') {
      nextStatus = IntegrityAlertStatus.DISMISSED_VALID;
    } else if (dto.action === 'PENALTY_HIDDEN_RISK_25') {
      nextStatus = IntegrityAlertStatus.PENALIZED_25;
      penaltyApplied = -Math.abs(Number(pointCfg.penaltyHiddenRiskTeam ?? 25));
      await this.pointLedgerEngine.recordLedgerEntryIdempotent(this.prisma, {
        userId: alert.subjectUserId,
        workDateStr,
        sourceType: PointSourceType.PENALTY_INTEGRITY,
        sourceEntityType: 'point_integrity_alerts',
        sourceEntityId: alert.id,
        idempotencyKey: `penalty-alert-25:${alert.id}`,
        pointsDelta: penaltyApplied,
        status: PointLedgerStatus.APPROVED,
        reasonCategory: 'HIDDEN_RISK_PENALTY_25',
        reasonNote: `Pengurangan Menyembunyikan Risiko (-25): ${trimmedNote}`,
        actorUserId,
        approvedByUserId: actorUserId,
        approvedAt: now,
      });
    } else if (dto.action === 'PROPOSE_HIDDEN_RISK_50') {
      const amt50 = -Math.abs(Number(pointCfg.penaltyHiddenRiskCritical ?? 50));
      if (ctx.isDirector) {
        nextStatus = IntegrityAlertStatus.PENALIZED_50;
        penaltyApplied = amt50;
        await this.pointLedgerEngine.recordLedgerEntryIdempotent(this.prisma, {
          userId: alert.subjectUserId,
          workDateStr,
          sourceType: PointSourceType.PENALTY_INTEGRITY,
          sourceEntityType: 'point_integrity_alerts',
          sourceEntityId: alert.id,
          idempotencyKey: `penalty-alert-50:${alert.id}`,
          pointsDelta: amt50,
          status: PointLedgerStatus.APPROVED,
          reasonCategory: 'HIDDEN_RISK_PENALTY_50',
          reasonNote: `Pengurangan Berat Menyembunyikan Risiko (-50, ditetapkan Direktur): ${trimmedNote}`,
          actorUserId,
          approvedByUserId: actorUserId,
          approvedAt: now,
        });
      } else {
        nextStatus = IntegrityAlertStatus.PENDING_DIRECTOR_50;
        await this.pointLedgerEngine.recordLedgerEntryIdempotent(this.prisma, {
          userId: alert.subjectUserId,
          workDateStr,
          sourceType: PointSourceType.PENALTY_INTEGRITY,
          sourceEntityType: 'point_integrity_alerts',
          sourceEntityId: alert.id,
          idempotencyKey: `penalty-alert-50:${alert.id}`,
          pointsDelta: amt50,
          status: PointLedgerStatus.PENDING_DIRECTOR_APPROVAL,
          reasonCategory: 'HIDDEN_RISK_PENALTY_50_PROPOSED',
          reasonNote: `Usulan Head Divisi pengurangan berat (-50), menunggu persetujuan Direktur: ${trimmedNote}`,
          actorUserId,
        });

        // Notifikasi ke seluruh Direktur aktif
        await this.notifyDirectorsForPenalty50(
          alert,
          trimmedNote,
          now,
        );
      }
    } else if (dto.action === 'PENALTY_INTEGRITY_20') {
      nextStatus = IntegrityAlertStatus.PENALIZED_20;
      penaltyApplied = -Math.abs(Number(pointCfg.penaltyFakeOrSplitManipulation ?? 20));

      // Batalkan poin tugas terkait bila ada (Bukti palsu / pecah bobot berulang / blocker mengada-ada)
      if (
        (alert.relatedEntityType === 'commitments' ||
          alert.relatedEntityType === 'additional_works') &&
        (this.prisma as any).pointLedgerEntry?.findMany
      ) {
        const taskEntries = await (this.prisma as any).pointLedgerEntry.findMany({
          where: {
            userId: alert.subjectUserId,
            sourceEntityType: alert.relatedEntityType,
            sourceEntityId: alert.relatedEntityId,
            status: {
              in: [PointLedgerStatus.APPROVED, PointLedgerStatus.PENDING_MANAGER_REVIEW],
            },
            pointsDelta: { gt: 0 },
          },
        });
        for (const te of taskEntries || []) {
          await this.pointLedgerEngine.reverseLedgerEntrySafely(
            this.prisma,
            te,
            actorUserId,
            'INTEGRITY_VIOLATION_TASK_REVERSAL',
            `Pembatalan poin tugas terkait pelanggaran integritas: ${trimmedNote}`,
          );
        }
      }

      await this.pointLedgerEngine.recordLedgerEntryIdempotent(this.prisma, {
        userId: alert.subjectUserId,
        workDateStr,
        sourceType: PointSourceType.PENALTY_INTEGRITY,
        sourceEntityType: 'point_integrity_alerts',
        sourceEntityId: alert.id,
        idempotencyKey: `penalty-alert-20:${alert.id}`,
        pointsDelta: penaltyApplied,
        status: PointLedgerStatus.APPROVED,
        reasonCategory: 'INTEGRITY_VIOLATION_20',
        reasonNote: `Pengurangan Pelanggaran Integritas (-20): ${trimmedNote}`,
        actorUserId,
        approvedByUserId: actorUserId,
        approvedAt: now,
      });
    }

    const updated = await (this.prisma as any).pointIntegrityAlert.update({
      where: { id: alert.id },
      data: {
        status: nextStatus,
        reviewedByUserId: actorUserId,
        reviewNote: trimmedNote,
        reviewedAt: now,
        ...(ctx.isDirector && dto.action === 'PROPOSE_HIDDEN_RISK_50'
          ? {
              directorDecidedById: actorUserId,
              directorDecisionNote: trimmedNote,
              directorDecidedAt: now,
            }
          : {}),
      },
    });

    if ((this.prisma as any).auditLog?.create) {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId,
          actionCode: `POINT_INTEGRITY_ALERT_${dto.action}`,
          relatedEntityType: 'point_integrity_alerts',
          relatedEntityId: alert.id,
          valueBefore: { status: alert.status },
          valueAfter: { status: nextStatus, penaltyApplied, reviewNote: trimmedNote },
          ipAddress: auditMeta?.ipAddress || null,
          userAgent: auditMeta?.userAgent || null,
        },
      });
    }

    if (penaltyApplied < 0 && (this.prisma as any).notification?.create) {
      try {
        await (this.prisma as any).notification.create({
          data: {
            recipientUserId: alert.subjectUserId,
            triggerType: 'POINT_INTEGRITY_PENALTY_APPLIED',
            channel: NotificationChannel.IN_APP_CENTER,
            title: `Catatan Pengurangan Poin (${penaltyApplied} Poin)`,
            message: `Pimpinan menetapkan pengurangan ${penaltyApplied} poin terkait "${alert.summaryTitle}". Alasan: "${trimmedNote}". Anda dapat mengajukan klarifikasi dalam 2 hari kerja.`,
            actionUrl: '/points/me',
            relatedEntityType: 'point_integrity_alerts',
            relatedEntityId: alert.id,
            status: NotificationStatus.SENT,
            sentAt: now,
          },
        });
      } catch {
        // Jangan gagalkan respons utama
      }
    }

    return {
      alert: updated,
      penaltyApplied,
      message:
        nextStatus === IntegrityAlertStatus.PENDING_DIRECTOR_50
          ? 'Usulan pengurangan berat (-50 poin) berhasil dikirim ke Direktur untuk persetujuan.'
          : nextStatus === IntegrityAlertStatus.DISMISSED_VALID
            ? 'Peringatan ditutup sebagai kondisi wajar (0 poin pengurangan).'
            : `Keputusan pengurangan (${penaltyApplied} poin) berhasil dicatat permanen.`,
    };
  }

  private async notifyDirectorsForPenalty50(
    alert: any,
    reviewNote: string,
    now: Date,
  ): Promise<void> {
    if (
      !(this.prisma as any).organizationalAssignment?.findMany ||
      !(this.prisma as any).notification?.create
    ) {
      return;
    }
    const directors = await (this.prisma as any).organizationalAssignment.findMany({
      where: {
        role: CanonicalRole.CEO_MANAGEMENT,
        effectiveDate: { lte: now },
        OR: [{ endDate: null }, { endDate: { gte: now } }],
        user: { status: UserStatus.ACTIVE },
      },
      select: { userId: true },
    });
    for (const d of directors || []) {
      if (!d?.userId || d.userId === alert.subjectUserId) continue;
      try {
        await (this.prisma as any).notification.create({
          data: {
            recipientUserId: d.userId,
            triggerType: 'POINT_DIRECTOR_PENALTY_PROPOSED',
            channel: NotificationChannel.IN_APP_CENTER,
            title: `Usulan Pengurangan Berat (-50 Poin): ${alert.subjectUser?.fullName || 'Karyawan'}`,
            message: `Head Divisi mengusulkan pengurangan berat -50 poin untuk ${alert.subjectUser?.fullName || 'Karyawan'} terkait "${alert.summaryTitle}". Catatan Head: "${reviewNote}". Mohon tinjau di tab Menunggu Keputusan Direktur.`,
            actionUrl: '/points/reviews?tab=director',
            relatedEntityType: 'point_integrity_alerts',
            relatedEntityId: alert.id,
            status: NotificationStatus.SENT,
            sentAt: now,
          },
        });
      } catch {
        // Abaikan error per penerima
      }
    }
  }

  /**
   * Tab 3: Daftar usulan pengurangan berat (-50 poin) khusus Direktur (`CEO_MANAGEMENT`).
   */
  async getDirectorApprovalQueue(actorUserId: string) {
    const ctx = await this.resolveReviewerContext(actorUserId);
    if (!ctx.canDecideDirectorQueue) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Tab Menunggu Keputusan Direktur hanya dapat diakses oleh Direktur.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const rows = await (this.prisma as any).pointIntegrityAlert.findMany({
      where: {
        status: IntegrityAlertStatus.PENDING_DIRECTOR_50,
        subjectUserId: { not: actorUserId },
      },
      include: {
        subjectUser: {
          select: {
            id: true,
            fullName: true,
            orgAssignments: {
              orderBy: { effectiveDate: 'desc' },
              take: 1,
              select: { jobTitle: true, function: true },
            },
          },
        },
        reviewedBy: { select: { id: true, fullName: true } },
      },
      orderBy: { reviewedAt: 'asc' },
    });

    const contextByAlertId = await this.buildAlertContextMap(rows || []);

    return {
      items: (rows || []).map((a: any) => {
        const org = a.subjectUser?.orgAssignments?.[0];
        const ctxData = contextByAlertId.get(a.id) || {
          dailyOverview: null,
          resolvedBlocker: null,
          resolvedPairUsers: null,
        };
        return {
          id: a.id,
          alertType: a.alertType,
          status: a.status,
          workDate: toIsoDate(a.workDate),
          summaryTitle: a.summaryTitle,
          detailPayload: a.detailPayload || {},
          dailyOverview: ctxData.dailyOverview,
          resolvedBlocker: ctxData.resolvedBlocker,
          resolvedPairUsers: ctxData.resolvedPairUsers,
          proposedByName: a.reviewedBy?.fullName || 'Head Divisi',
          proposedAt: a.reviewedAt,
          headReviewNote: a.reviewNote || '',
          subject: {
            userId: a.subjectUserId,
            fullName: a.subjectUser?.fullName || 'Karyawan',
            jobTitle: org?.jobTitle || 'Karyawan',
            divisionLabel: org?.function ? formatCanonicalDivisionLabel(org.function) : '-',
          },
        };
      }),
    };
  }

  /**
   * Keputusan final Direktur atas usulan pengurangan berat (-50 poin):
   * APPROVE_50 | DOWNGRADE_TO_25 | REJECT_DISMISS.
   */
  async submitDirectorAlertDecision(
    actorUserId: string,
    alertId: string,
    dto: DirectorAlertDecisionDto,
    auditMeta?: { ipAddress?: string; userAgent?: string },
  ) {
    const ctx = await this.resolveReviewerContext(actorUserId);
    if (!ctx.canDecideDirectorQueue) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Hanya Direktur yang dapat mengambil keputusan atas usulan pengurangan -50 poin.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const alert: any = await (this.prisma as any).pointIntegrityAlert.findUnique({
      where: { id: alertId },
      include: {
        subjectUser: { select: { id: true, fullName: true } },
      },
    });
    if (!alert) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Usulan pengurangan berat tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }
    if (alert.status !== IntegrityAlertStatus.PENDING_DIRECTOR_50) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Usulan ini sudah diputuskan sebelumnya.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const now = this.clockService.now();
    const trimmedNote = dto.directorNote.trim();
    const workDateStr = toIsoDate(alert.workDate);
    const pointCfg = await this.pointLedgerEngine.resolvePointPolicy(new Date(workDateStr));

    const existingPendingEntry = (this.prisma as any).pointLedgerEntry?.findUnique
      ? await (this.prisma as any).pointLedgerEntry.findUnique({
          where: { idempotencyKey: `penalty-alert-50:${alert.id}` },
        })
      : null;

    let nextAlertStatus: IntegrityAlertStatus;
    let finalPenalty = 0;

    if (dto.decision === 'APPROVE_50') {
      nextAlertStatus = IntegrityAlertStatus.PENALIZED_50;
      finalPenalty = -Math.abs(Number(pointCfg.penaltyHiddenRiskCritical ?? 50));
      if (existingPendingEntry) {
        await (this.prisma as any).pointLedgerEntry.update({
          where: { id: existingPendingEntry.id },
          data: {
            pointsDelta: finalPenalty,
            status: PointLedgerStatus.APPROVED,
            reasonCategory: 'HIDDEN_RISK_PENALTY_50',
            reasonNote: `Pengurangan Berat (-50) disetujui Direktur: ${trimmedNote}`,
            approvedByUserId: actorUserId,
            approvedAt: now,
          },
        });
      } else {
        await this.pointLedgerEngine.recordLedgerEntryIdempotent(this.prisma, {
          userId: alert.subjectUserId,
          workDateStr,
          sourceType: PointSourceType.PENALTY_INTEGRITY,
          sourceEntityType: 'point_integrity_alerts',
          sourceEntityId: alert.id,
          idempotencyKey: `penalty-alert-50:${alert.id}`,
          pointsDelta: finalPenalty,
          status: PointLedgerStatus.APPROVED,
          reasonCategory: 'HIDDEN_RISK_PENALTY_50',
          reasonNote: `Pengurangan Berat (-50) disetujui Direktur: ${trimmedNote}`,
          actorUserId,
          approvedByUserId: actorUserId,
          approvedAt: now,
        });
      }
    } else if (dto.decision === 'DOWNGRADE_TO_25') {
      nextAlertStatus = IntegrityAlertStatus.PENALIZED_25;
      finalPenalty = -Math.abs(Number(pointCfg.penaltyHiddenRiskTeam ?? 25));
      if (existingPendingEntry) {
        await (this.prisma as any).pointLedgerEntry.update({
          where: { id: existingPendingEntry.id },
          data: {
            pointsDelta: finalPenalty,
            status: PointLedgerStatus.APPROVED,
            reasonCategory: 'HIDDEN_RISK_PENALTY_25_DIRECTOR_DOWNGRADE',
            reasonNote: `Direktur menurunkan pengurangan dari -50 menjadi -25: ${trimmedNote}`,
            approvedByUserId: actorUserId,
            approvedAt: now,
          },
        });
      }
    } else {
      nextAlertStatus = IntegrityAlertStatus.DIRECTOR_REJECTED;
      finalPenalty = 0;
      if (existingPendingEntry) {
        await (this.prisma as any).pointLedgerEntry.update({
          where: { id: existingPendingEntry.id },
          data: {
            pointsDelta: 0,
            status: PointLedgerStatus.REJECTED,
            reasonCategory: 'HIDDEN_RISK_PENALTY_50_REJECTED',
            reasonNote: `Usulan pengurangan -50 ditolak Direktur: ${trimmedNote}`,
            approvedByUserId: actorUserId,
            approvedAt: now,
          },
        });
      }
    }

    const updated = await (this.prisma as any).pointIntegrityAlert.update({
      where: { id: alert.id },
      data: {
        status: nextAlertStatus,
        directorDecidedById: actorUserId,
        directorDecisionNote: trimmedNote,
        directorDecidedAt: now,
      },
    });

    if ((this.prisma as any).auditLog?.create) {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId,
          actionCode: `POINT_DIRECTOR_ALERT_${dto.decision}`,
          relatedEntityType: 'point_integrity_alerts',
          relatedEntityId: alert.id,
          valueBefore: { status: alert.status },
          valueAfter: { status: nextAlertStatus, finalPenalty, directorNote: trimmedNote },
          ipAddress: auditMeta?.ipAddress || null,
          userAgent: auditMeta?.userAgent || null,
        },
      });
    }

    if ((this.prisma as any).notification?.create) {
      const notifRecipients = new Set<string>([alert.subjectUserId]);
      if (alert.reviewedByUserId) notifRecipients.add(alert.reviewedByUserId);
      const summaryMsg =
        dto.decision === 'APPROVE_50'
          ? `Direktur menyetujui pengurangan ${finalPenalty} poin terkait "${alert.summaryTitle}". Catatan: "${trimmedNote}".`
          : dto.decision === 'DOWNGRADE_TO_25'
            ? `Direktur menurunkan pengurangan menjadi ${finalPenalty} poin terkait "${alert.summaryTitle}". Catatan: "${trimmedNote}".`
            : `Direktur menolak usulan pengurangan -50 poin terkait "${alert.summaryTitle}" (0 poin pengurangan). Catatan: "${trimmedNote}".`;

      for (const recipientUserId of notifRecipients) {
        if (recipientUserId === actorUserId) continue;
        try {
          await (this.prisma as any).notification.create({
            data: {
              recipientUserId,
              triggerType: 'POINT_DIRECTOR_DECISION_FINALIZED',
              channel: NotificationChannel.IN_APP_CENTER,
              title: 'Keputusan Direktur atas Usulan Pengurangan Poin',
              message: summaryMsg,
              actionUrl: '/points/me',
              relatedEntityType: 'point_integrity_alerts',
              relatedEntityId: alert.id,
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
      alert: updated,
      finalPenalty,
      message: 'Keputusan Direktur berhasil disimpan secara permanen.',
    };
  }

  private async buildDisputeScopeWhere(
    ctx: ReviewerScopeContext,
    statusMode: 'ACTIVE' | 'ALL',
  ): Promise<any | null> {
    if (!ctx.canReviewDisputes) return null;

    const statusCondition =
      statusMode === 'ACTIVE'
        ? { in: [PointDisputeStatus.OPEN, PointDisputeStatus.ESCALATED] }
        : undefined;

    if (ctx.isDirector || ctx.isHrga) {
      return {
        requesterUserId: { not: ctx.actorUserId },
        ...(statusCondition ? { status: statusCondition } : {}),
      };
    }

    const dailyScope = await this.resolveEligibleDailySubjectUserIds(ctx);
    return {
      requesterUserId: { not: ctx.actorUserId },
      ...(statusCondition ? { status: statusCondition } : {}),
      OR: [
        { assignedReviewerId: ctx.actorUserId },
        { escalatedToUserId: ctx.actorUserId },
        ...(dailyScope.userIds.length > 0
          ? [{ requesterUserId: { in: dailyScope.userIds } }]
          : []),
      ],
    };
  }

  /**
   * Tab 4: Daftar Klarifikasi & Banding Poin (2 Hari Kerja) untuk atasan peninjau, Head, HRGA, & Direktur.
   */
  async getDisputesQueue(actorUserId: string, statusMode: 'ACTIVE' | 'ALL' = 'ACTIVE') {
    const ctx = await this.resolveReviewerContext(actorUserId);
    if (!ctx.canReviewDisputes) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Anda tidak memiliki akses ke antrean Klarifikasi & Banding Poin.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const where = await this.buildDisputeScopeWhere(ctx, statusMode);
    if (!where) return { disputes: [] };

    const rows = await (this.prisma as any).pointDispute.findMany({
      where,
      include: {
        requester: {
          select: {
            id: true,
            fullName: true,
            email: true,
            orgAssignments: {
              orderBy: { effectiveDate: 'desc' },
              take: 1,
              select: { jobTitle: true, function: true },
            },
          },
        },
        assignedReviewer: { select: { id: true, fullName: true } },
        escalatedTo: { select: { id: true, fullName: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 100,
    });

    // Tarik ringkasan entri ledger yang diklarifikasi jika ada
    const ledgerIds = Array.from(
      new Set((rows || []).map((r: any) => r.ledgerEntryId).filter(Boolean)),
    ) as string[];
    const ledgerRows =
      ledgerIds.length > 0 && (this.prisma as any).pointLedgerEntry?.findMany
        ? await (this.prisma as any).pointLedgerEntry.findMany({
            where: { id: { in: ledgerIds } },
            select: {
              id: true,
              sourceType: true,
              pointsDelta: true,
              reasonCategory: true,
              reasonNote: true,
              status: true,
            },
          })
        : [];
    const ledgerMap = new Map<string, any>();
    for (const le of ledgerRows || []) ledgerMap.set(le.id, le);

    return {
      disputes: (rows || []).map((d: any) => {
        const org = d.requester?.orgAssignments?.[0];
        return {
          id: d.id,
          status: d.status,
          workDate: toIsoDate(d.workDate),
          periodMonth: d.periodMonth,
          relatedEntityType: d.relatedEntityType,
          relatedEntityId: d.relatedEntityId,
          ledgerEntryId: d.ledgerEntryId || null,
          ledgerEntry: d.ledgerEntryId ? ledgerMap.get(d.ledgerEntryId) || null : null,
          disputeReason: d.disputeReason,
          evidenceUrl: d.evidenceUrl || null,
          assignedReviewerName: d.assignedReviewer?.fullName || null,
          reviewerNote: d.reviewerNote || null,
          reviewedAt: d.reviewedAt || null,
          escalatedToName: d.escalatedTo?.fullName || null,
          escalationReason: d.escalationReason || null,
          pointsAdjustmentDelta: Number(d.pointsAdjustmentDelta || 0),
          createdAt: d.createdAt,
          requester: {
            userId: d.requesterUserId,
            fullName: d.requester?.fullName || 'Karyawan',
            jobTitle: org?.jobTitle || 'Karyawan',
            divisionLabel: org?.function ? formatCanonicalDivisionLabel(org.function) : '-',
          },
        };
      }),
    };
  }

  /**
   * Menyelesaikan pengajuan Klarifikasi / Banding Poin:
   * - ACCEPT: membatalkan entri pengurangan terkait (aman untuk bulan terbuka & terkunci) atau mencatat penyesuaian balik.
   * - REJECT: menolak dengan catatan alasan wajib min. 10 karakter.
   */
  async resolveDispute(
    actorUserId: string,
    disputeId: string,
    dto: ResolvePointDisputeDto,
    auditMeta?: { ipAddress?: string; userAgent?: string },
  ) {
    const ctx = await this.resolveReviewerContext(actorUserId);
    if (!ctx.canReviewDisputes) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Anda tidak berwenang memproses Klarifikasi & Banding Poin.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const dispute: any = await (this.prisma as any).pointDispute.findUnique({
      where: { id: disputeId },
      include: {
        requester: { select: { id: true, fullName: true } },
      },
    });

    if (!dispute) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pengajuan klarifikasi poin tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (dispute.requesterUserId === actorUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Anda tidak diperbolehkan memutus pengajuan klarifikasi milik diri sendiri.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (
      dispute.status !== PointDisputeStatus.OPEN &&
      dispute.status !== PointDisputeStatus.ESCALATED
    ) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Pengajuan klarifikasi ini sudah diselesaikan sebelumnya.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    if (!ctx.isDirector && !ctx.isHrga && dispute.assignedReviewerId !== actorUserId && dispute.escalatedToUserId !== actorUserId) {
      await this.assertCanReviewDailyEmployee(ctx, dispute.requesterUserId);
    }

    const now = this.clockService.now();
    const trimmedNote = dto.reviewerNote.trim();
    const isEscalated = dispute.status === PointDisputeStatus.ESCALATED;
    let pointsAdjustmentDelta = 0;

    if (dto.decision === 'ACCEPT') {
      if (dispute.ledgerEntryId && (this.prisma as any).pointLedgerEntry?.findUnique) {
        const targetEntry = await (this.prisma as any).pointLedgerEntry.findUnique({
          where: { id: dispute.ledgerEntryId },
        });
        if (targetEntry && targetEntry.status === PointLedgerStatus.APPROVED) {
          await this.pointLedgerEngine.reverseLedgerEntrySafely(
            this.prisma,
            targetEntry,
            actorUserId,
            'DISPUTE_ACCEPTED_REVERSAL',
            `Klarifikasi diterima: ${trimmedNote}`,
          );
          pointsAdjustmentDelta = -Number(targetEntry.pointsDelta || 0);
        }
      } else if (dto.adjustmentPoints && dto.adjustmentPoints !== 0) {
        pointsAdjustmentDelta = dto.adjustmentPoints;
        await this.pointLedgerEngine.recordLedgerEntryIdempotent(this.prisma, {
          userId: dispute.requesterUserId,
          workDateStr: toIsoDate(dispute.workDate),
          sourceType: PointSourceType.CORRECTION_REVERSAL,
          sourceEntityType: 'point_disputes',
          sourceEntityId: dispute.id,
          idempotencyKey: `dispute-adjust:${dispute.id}`,
          pointsDelta: dto.adjustmentPoints,
          status: PointLedgerStatus.APPROVED,
          reasonCategory: 'DISPUTE_ACCEPTED_ADJUSTMENT',
          reasonNote: `Penyesuaian hasil klarifikasi diterima: ${trimmedNote}`,
          actorUserId,
          approvedByUserId: actorUserId,
          approvedAt: now,
        });
      }
    }

    const nextStatus =
      dto.decision === 'ACCEPT'
        ? isEscalated
          ? PointDisputeStatus.ESCALATION_ACCEPTED
          : PointDisputeStatus.RESOLVED_ACCEPTED
        : isEscalated
          ? PointDisputeStatus.ESCALATION_REJECTED
          : PointDisputeStatus.RESOLVED_REJECTED;

    const updated = await (this.prisma as any).pointDispute.update({
      where: { id: dispute.id },
      data: isEscalated
        ? {
            status: nextStatus,
            escalationResolutionNote: trimmedNote,
            escalationResolvedById: actorUserId,
            escalationResolvedAt: now,
            pointsAdjustmentDelta,
          }
        : {
            status: nextStatus,
            reviewerNote: trimmedNote,
            reviewedAt: now,
            pointsAdjustmentDelta,
          },
    });

    if ((this.prisma as any).auditLog?.create) {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId,
          actionCode: `POINT_DISPUTE_${dto.decision}`,
          relatedEntityType: 'point_disputes',
          relatedEntityId: dispute.id,
          valueBefore: { status: dispute.status },
          valueAfter: { status: nextStatus, pointsAdjustmentDelta, note: trimmedNote },
          ipAddress: auditMeta?.ipAddress || null,
          userAgent: auditMeta?.userAgent || null,
        },
      });
    }

    if ((this.prisma as any).notification?.create) {
      try {
        await (this.prisma as any).notification.create({
          data: {
            recipientUserId: dispute.requesterUserId,
            triggerType:
              dto.decision === 'ACCEPT' ? 'POINT_DISPUTE_ACCEPTED' : 'POINT_DISPUTE_REJECTED',
            channel: NotificationChannel.IN_APP_CENTER,
            title:
              dto.decision === 'ACCEPT'
                ? 'Klarifikasi Poin Anda Diterima'
                : 'Klarifikasi Poin Anda Ditolak',
            message:
              dto.decision === 'ACCEPT'
                ? `Klarifikasi poin tanggal ${toIsoDate(dispute.workDate)} telah diterima${pointsAdjustmentDelta !== 0 ? ` (penyesuaian ${pointsAdjustmentDelta > 0 ? '+' : ''}${pointsAdjustmentDelta} poin)` : ''}. Catatan peninjau: "${trimmedNote}".`
                : `Klarifikasi poin tanggal ${toIsoDate(dispute.workDate)} ditolak. Catatan peninjau: "${trimmedNote}".`,
            actionUrl: '/points/me',
            relatedEntityType: 'point_disputes',
            relatedEntityId: dispute.id,
            status: NotificationStatus.SENT,
            sentAt: now,
          },
        });
      } catch {
        // Jangan gagalkan respons utama
      }
    }

    return {
      dispute: updated,
      pointsAdjustmentDelta,
      message:
        dto.decision === 'ACCEPT'
          ? 'Klarifikasi poin diterima dan penyesuaian telah dicatat.'
          : 'Klarifikasi poin ditolak dengan catatan resmi.',
    };
  }
}
