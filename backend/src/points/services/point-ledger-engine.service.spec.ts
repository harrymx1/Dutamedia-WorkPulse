import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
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
  IntegrityAlertType,
  PointApprovalStatus,
  PointLedgerStatus,
  PointSourceType,
  PointTargetTier,
  PolicyCategory,
  SlaClockMode,
  SupportReporterDecision,
  TaskPriorityLevel,
  TimingStatus,
  WorkWeight,
} from '@prisma/client';
import { PointLedgerEngineService } from './point-ledger-engine.service';
import { PointTargetCalculatorService } from './point-target-calculator.service';
import { CANONICAL_POLICY_FALLBACKS } from '../../policy/policy.constants';
import { OperatingHoursCalculator } from '../../daily/services/operating-hours.calculator';

describe('PointLedgerEngineService (Fase 3.3)', () => {
  let prismaMock: any;
  let clockMock: any;
  let policyServiceMock: any;
  let targetCalc: PointTargetCalculatorService;
  let service: PointLedgerEngineService;
  const pointCfg = CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM];

  beforeEach(() => {
    const ledgerStore: any[] = [];
    const alertStore: any[] = [];
    const notifStore: any[] = [];

    prismaMock = {
      _ledgerStore: ledgerStore,
      _alertStore: alertStore,
      _notifStore: notifStore,
      $transaction: vi.fn().mockImplementation(async (fn: any) => fn(prismaMock)),
      pointLedgerEntry: {
        findUnique: vi.fn().mockImplementation(async ({ where }: any) => {
          return ledgerStore.find((e) => e.idempotencyKey === where?.idempotencyKey) || null;
        }),
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          const entry = { id: `le-${ledgerStore.length + 1}`, ...data };
          ledgerStore.push(entry);
          return entry;
        }),
        update: vi.fn().mockImplementation(async ({ where, data }: any) => {
          const found = ledgerStore.find((e) => e.id === where.id);
          if (found) Object.assign(found, data);
          return found || { id: where.id, ...data };
        }),
      },
      pointIntegrityAlert: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          const row = { id: `alert-${alertStore.length + 1}`, ...data };
          alertStore.push(row);
          return row;
        }),
      },
      notification: {
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          const row = { id: `notif-${notifStore.length + 1}`, ...data };
          notifStore.push(row);
          return row;
        }),
      },
      monthlyPointClosing: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      companyHoliday: {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
      },
      leaveRequest: {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
      },
      boundedExemption: {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
      },
      organizationalAssignment: {
        findFirst: vi.fn().mockResolvedValue({
          directManagerId: 'mgr-1',
          function: CanonicalFunction.Engineering,
          role: CanonicalRole.EMPLOYEE,
          pointTargetTier: PointTargetTier.STAFF_SENIOR,
        }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      temporaryReviewerAssignment: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      dailyAccountabilityRecord: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      commitment: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockImplementation(async ({ where, data }: any) => ({ id: where.id, ...data })),
      },
      additionalWork: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockImplementation(async ({ where, data }: any) => ({ id: where.id, ...data })),
      },
      blockerTicket: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      blockerPauseLog: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      supportContribution: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      },
    };

    clockMock = {
      now: vi.fn().mockReturnValue(new Date('2026-12-17T10:30:00.000Z')),
      todayString: vi.fn().mockReturnValue('2026-12-17'),
      currentTimeString: vi.fn().mockReturnValue('17:30'),
    };

    policyServiceMock = {
      getActivePolicy: vi.fn().mockImplementation(async (cat: PolicyCategory) => ({
        configurationValues: CANONICAL_POLICY_FALLBACKS[cat],
      })),
    };

    targetCalc = new PointTargetCalculatorService(prismaMock, policyServiceMock);
    service = new PointLedgerEngineService(
      prismaMock,
      clockMock,
      policyServiceMock,
      targetCalc,
      new OperatingHoursCalculator(),
    );
  });

  describe('computeTaskOutputPoints (Sumber A, K-02, K-03A, K-07)', () => {
    it('menghitung cicilan Sebagian dan rekonsiliasi revisi bobot Carry-Over (K-03A: Hari 1 High +6 -> Hari 2 direvisi Medium tuntas = +4 agar total 10)', () => {
      const day1 = service.computeTaskOutputPoints({
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        finalWeight: WorkWeight.HIGH,
        priorityLevel: TaskPriorityLevel.NORMAL,
        carryOverDaysCount: 0,
        hasActiveBlockerForPriorityGrace: false,
        priorApprovedChainBasePoints: 0,
        priorPartialCountOnChain: 0,
        blockerBaseAlreadyEarned: 0,
        isOvertimeClaim: false,
        isHolidayWorkClaim: false,
        pointCfg,
      });
      expect(day1.baseSourceType).toBe(PointSourceType.OUTPUT_PARTIAL);
      expect(day1.basePointsDelta).toBe(6);

      // Hari 2 tuntas namun atasan merevisi bobot dari HIGH (20) ke MEDIUM (10): sisa = 10 - 6 = +4
      const day2Revised = service.computeTaskOutputPoints({
        outcome: CommitmentOutcome.COMPLETED,
        finalWeight: WorkWeight.MEDIUM,
        priorityLevel: TaskPriorityLevel.NORMAL,
        carryOverDaysCount: 1,
        hasActiveBlockerForPriorityGrace: false,
        priorApprovedChainBasePoints: 6,
        priorPartialCountOnChain: 1,
        blockerBaseAlreadyEarned: 0,
        isOvertimeClaim: false,
        isHolidayWorkClaim: false,
        pointCfg,
      });
      expect(day2Revised.baseSourceType).toBe(PointSourceType.OUTPUT_BASE);
      expect(day2Revised.basePointsDelta).toBe(4);
    });

    it('menghitung Bonus Prioritas Tinggi mengikuti bobot final (K-02) dan mematikan bonus untuk tugas lupa catat pagi', () => {
      // HIGH (20) Prioritas Tinggi selesai Carry-Over Hari ke-1 -> Bonus +10
      const highUrgent = service.computeTaskOutputPoints({
        outcome: CommitmentOutcome.COMPLETED,
        finalWeight: WorkWeight.HIGH,
        priorityLevel: TaskPriorityLevel.HIGH,
        carryOverDaysCount: 1,
        hasActiveBlockerForPriorityGrace: false,
        priorApprovedChainBasePoints: 0,
        priorPartialCountOnChain: 0,
        blockerBaseAlreadyEarned: 0,
        isOvertimeClaim: true,
        isHolidayWorkClaim: false,
        pointCfg,
      });
      expect(highUrgent.basePointsDelta).toBe(20);
      expect(highUrgent.priorityBonusPoints).toBe(10);
      expect(highUrgent.overtimeBonusPoints).toBe(5);

      // Lupa catat pagi (MISSED_IN_PLANNING): hanya poin dasar, tanpa bonus prioritas & tanpa lembur/tanggal merah
      const missedMorning = service.computeTaskOutputPoints({
        outcome: CommitmentOutcome.COMPLETED,
        finalWeight: WorkWeight.MEDIUM,
        priorityLevel: TaskPriorityLevel.HIGH,
        carryOverDaysCount: 0,
        reason: AdditionalWorkReason.MISSED_IN_PLANNING,
        hasActiveBlockerForPriorityGrace: false,
        priorApprovedChainBasePoints: 0,
        priorPartialCountOnChain: 0,
        blockerBaseAlreadyEarned: 0,
        isOvertimeClaim: true,
        isHolidayWorkClaim: true,
        pointCfg,
      });
      expect(missedMorning.basePointsDelta).toBe(10);
      expect(missedMorning.priorityBonusPoints).toBe(0);
      expect(missedMorning.overtimeBonusPoints).toBe(0);
      expect(missedMorning.holidayBonusPoints).toBe(0);
    });

    it('menghindari poin dasar ganda saat Blocker tertaut sudah menghasilkan poin lebih tinggi namun tetap menjaga +5 Lembur/Tanggal Merah (K-07)', () => {
      const res = service.computeTaskOutputPoints({
        outcome: CommitmentOutcome.COMPLETED,
        finalWeight: WorkWeight.MEDIUM, // dasar 10
        priorityLevel: TaskPriorityLevel.NORMAL,
        carryOverDaysCount: 0,
        hasActiveBlockerForPriorityGrace: false,
        priorApprovedChainBasePoints: 0,
        priorPartialCountOnChain: 0,
        blockerBaseAlreadyEarned: 20, // sudah dapat +20 dari Blocker High
        isOvertimeClaim: true,
        isHolidayWorkClaim: false,
        pointCfg,
      });
      expect(res.basePointsDelta).toBe(0);
      expect(res.overtimeBonusPoints).toBe(5);
    });
  });

  describe('processEodSubmissionPoints (Disiplin +2, Carry-Over -5, Sorotan, & K-01 Notifikasi Gabungan)', () => {
    it('mencatat Disiplin +2 murni (tanpa pengecualian lembur di EOD), poin sementara PENDING_MANAGER_REVIEW, penalti Carry-Over -5 tanpa Blocker aktif, dan tepat 1 notifikasi gabungan ke atasan (K-01)', async () => {
      prismaMock.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-1',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        morningTiming: TimingStatus.ON_TIME,
        eodTiming: TimingStatus.ON_TIME,
        eodSubmittedAt: new Date('2026-12-17T10:30:00.000Z'), // 17:30 WIB (tepat waktu sebelum 18:00)
        finalDailyStatus: DailyRiskStatus.RED,
        orgContextSnapshot: {},
        user: { id: 'emp-1', fullName: 'Budi Santoso' },
        commitments: [
          {
            id: 'c-1',
            sequenceNo: 1,
            taskText: 'Perbaiki integrasi API',
            weight: WorkWeight.HIGH,
            approvedWeight: null,
            priorityLevel: TaskPriorityLevel.NORMAL,
            carryOverDaysCount: 0,
            chainRootId: 'c-1',
            outcome: CommitmentOutcome.COMPLETED,
            continuation: null,
            isOvertimeClaim: false,
            isHolidayWorkClaim: false,
            blockers: [],
          },
          {
            id: 'c-2',
            sequenceNo: 2,
            taskText: 'Tugas tertunda berulang tanpa blocker',
            weight: WorkWeight.MEDIUM,
            approvedWeight: null,
            priorityLevel: TaskPriorityLevel.NORMAL,
            isCarryOver: true,
            carryOverDaysCount: 2, // Carry-Over Hari ke-2 (hari kerja ke-3) tanpa Blocker -> kena -5!
            chainRootId: 'c-root-2',
            outcome: CommitmentOutcome.NOT_COMPLETED,
            continuation: ContinuationStatus.CONTINUE,
            isOvertimeClaim: false,
            isHolidayWorkClaim: false,
            blockers: [],
          },
        ],
        additionalWorks: [
          {
            id: 'aw-1',
            taskText: 'Perbaikan bug produksi malam hari',
            reason: AdditionalWorkReason.OPERATIONAL_INCIDENT,
            weight: WorkWeight.HIGH,
            approvedWeight: null,
            priorityLevel: TaskPriorityLevel.HIGH,
            chainRootId: 'aw-1',
            outcome: CommitmentOutcome.COMPLETED,
            continuation: null,
            isOvertimeClaim: true,
            isHolidayWorkClaim: false,
            linkedBlockerId: null,
            linkedBlocker: null,
          },
        ],
      });

      const res = await service.processEodSubmissionPoints('rec-1');
      expect(res?.disciplineAwarded).toBe(true);
      expect(res?.pendingTaskCount).toBe(2); // c-1 & aw-1
      expect(res?.pendingTimeClaimCount).toBe(1); // aw-1 lembur
      expect(res?.carryOverPenaltiesRecorded).toBe(1); // c-2 -5

      const disciplineEntry = prismaMock._ledgerStore.find(
        (e: any) => e.sourceType === PointSourceType.DISCIPLINE_ONTIME,
      );
      expect(disciplineEntry?.pointsDelta).toBe(2);
      expect(disciplineEntry?.status).toBe(PointLedgerStatus.APPROVED);

      const carryPenalty = prismaMock._ledgerStore.find(
        (e: any) => e.sourceType === PointSourceType.PENALTY_CARRYOVER,
      );
      expect(carryPenalty?.pointsDelta).toBe(-5);

      const pendingOutputs = prismaMock._ledgerStore.filter(
        (e: any) => e.status === PointLedgerStatus.PENDING_MANAGER_REVIEW,
      );
      expect(pendingOutputs.length).toBeGreaterThanOrEqual(3); // c-1 base, aw-1 base, aw-1 priority, aw-1 overtime

      // K-01: Tepat 1 notifikasi gabungan ke atasan mgr-1
      expect(prismaMock._notifStore).toHaveLength(1);
      expect(prismaMock._notifStore[0].recipientUserId).toBe('mgr-1');
      expect(prismaMock._notifStore[0].triggerType).toBe('POINT_DAILY_REVIEW_PENDING');
      expect(prismaMock._notifStore[0].actionUrl).toBe('/points/reviews');
    });

    it('membebaskan tugas Carry-Over dari pengurangan -5 ketika tertahan Blocker aktif', async () => {
      prismaMock.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-2',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        morningTiming: TimingStatus.ON_TIME,
        eodSubmittedAt: new Date('2026-12-17T10:00:00.000Z'), // 17:00 WIB
        finalDailyStatus: DailyRiskStatus.AMBER,
        orgContextSnapshot: {},
        user: { id: 'emp-1', fullName: 'Budi Santoso' },
        commitments: [
          {
            id: 'c-blocked',
            sequenceNo: 1,
            taskText: 'Menunggu akses server',
            weight: WorkWeight.MEDIUM,
            priorityLevel: TaskPriorityLevel.HIGH,
            carryOverDaysCount: 3,
            chainRootId: 'c-blocked-root',
            outcome: CommitmentOutcome.NOT_COMPLETED,
            continuation: ContinuationStatus.CONTINUE,
            isOvertimeClaim: false,
            isHolidayWorkClaim: false,
            blockers: [{ id: 'blk-1', status: BlockerStatus.IN_PROGRESS, severity: BlockerSeverity.HIGH }],
          },
        ],
        additionalWorks: [],
      });

      const res = await service.processEodSubmissionPoints('rec-2');
      expect(res?.carryOverPenaltiesRecorded).toBe(0);
      expect(
        prismaMock._ledgerStore.some((e: any) => e.sourceType === PointSourceType.PENALTY_CARRYOVER),
      ).toBe(false);
    });

    it('mengalihkan notifikasi pemeriksaan poin ke Reviewer Sementara saat atasan langsung cuti resmi (DEC-014)', async () => {
      // mgr-1 sedang cuti resmi
      prismaMock.leaveRequest.findFirst.mockImplementation(async ({ where }: any) => {
        if (where?.userId === 'mgr-1') return { id: 'lv-mgr-1' };
        return null;
      });
      prismaMock.temporaryReviewerAssignment.findMany.mockResolvedValue([
        { delegateUserId: 'temp-rev-1' },
      ]);

      const recipients = await service.resolvePointReviewerUserIds('emp-1', new Date('2026-12-17'));
      expect(recipients).toEqual(['temp-rev-1']);
    });

    it('memicu peringatan HIDDEN_RISK (tanpa potong poin otomatis) ketika rantai tugas GREEN 2+ hari tiba-tiba RED Tidak Selesai', async () => {
      prismaMock.commitment.findMany.mockResolvedValue([
        { initialRisk: CommitmentRisk.GREEN, blockers: [] },
        { initialRisk: CommitmentRisk.GREEN, blockers: [] },
      ]);
      prismaMock.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-hidden',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        morningTiming: TimingStatus.ON_TIME,
        eodSubmittedAt: new Date('2026-12-17T10:00:00.000Z'),
        finalDailyStatus: DailyRiskStatus.RED,
        orgContextSnapshot: {},
        user: { id: 'emp-1', fullName: 'Budi Santoso' },
        commitments: [
          {
            id: 'c-hidden',
            sequenceNo: 1,
            taskText: 'Integrasi pembayaran',
            weight: WorkWeight.HIGH,
            priorityLevel: TaskPriorityLevel.NORMAL,
            carryOverDaysCount: 2,
            chainRootId: 'c-hidden-root',
            outcome: CommitmentOutcome.NOT_COMPLETED,
            continuation: ContinuationStatus.CONTINUE,
            isOvertimeClaim: false,
            isHolidayWorkClaim: false,
            blockers: [],
          },
        ],
        additionalWorks: [],
      });

      await service.processEodSubmissionPoints('rec-hidden');
      expect(
        prismaMock._alertStore.some((a: any) => a.alertType === IntegrityAlertType.HIDDEN_RISK),
      ).toBe(true);
      expect(
        prismaMock._ledgerStore.some((e: any) => e.sourceType === PointSourceType.PENALTY_INTEGRITY),
      ).toBe(false);
    });
  });

  describe('settleTaskReviewDecision (K-02 Pemisahan Bobot vs Klaim Lembur/Tanggal Merah)', () => {
    it('mengizinkan bobot disetujui/direvisi sementara klaim Lembur ditolak secara terpisah', async () => {
      prismaMock.additionalWork.findUnique.mockResolvedValue({
        id: 'aw-10',
        taskText: 'Perbaikan laporan',
        reason: AdditionalWorkReason.PRIORITY_CHANGE,
        weight: WorkWeight.HIGH,
        approvedWeight: null,
        priorityLevel: TaskPriorityLevel.HIGH,
        chainRootId: 'aw-10',
        outcome: CommitmentOutcome.COMPLETED,
        isOvertimeClaim: true,
        isHolidayWorkClaim: false,
        overtimeApprovalStatus: PointApprovalStatus.PENDING,
        holidayApprovalStatus: null,
        linkedBlockerId: null,
        linkedBlocker: null,
        dailyRecord: {
          id: 'rec-10',
          userId: 'emp-1',
          workDate: new Date('2026-12-17'),
          orgContextSnapshot: {},
        },
      });

      // Ada entri pending sebelumnya sesuai idempotencyKey resmi
      const pendingBase = {
        id: 'le-old-base',
        idempotencyKey: 'task-base:additional_works:aw-10',
        userId: 'emp-1',
        periodMonth: '2026-12',
        sourceType: PointSourceType.OUTPUT_BASE,
        sourceEntityId: 'aw-10',
        pointsDelta: 20,
        status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
        reasonNote: 'pending',
      };
      const pendingPriority = {
        id: 'le-old-prio',
        idempotencyKey: 'task-priority:additional_works:aw-10',
        userId: 'emp-1',
        periodMonth: '2026-12',
        sourceType: PointSourceType.PRIORITY_BONUS,
        sourceEntityId: 'aw-10',
        pointsDelta: 10,
        status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
        reasonNote: 'pending prio',
      };
      const pendingOt = {
        id: 'le-old-ot',
        idempotencyKey: 'task-overtime:additional_works:aw-10',
        userId: 'emp-1',
        periodMonth: '2026-12',
        sourceType: PointSourceType.OVERTIME_BONUS,
        sourceEntityId: 'aw-10',
        pointsDelta: 5,
        status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
        reasonNote: 'pending ot',
      };
      prismaMock._ledgerStore.push(pendingBase, pendingPriority, pendingOt);

      const res = await service.settleTaskReviewDecision({
        entityType: 'additional_works',
        entityId: 'aw-10',
        reviewerUserId: 'mgr-1',
        weightDecision: 'REVISE',
        revisedWeight: WorkWeight.MEDIUM, // turun dari HIGH (20+10) ke MEDIUM (10+5)
        weightReviewNote: 'Cakupan pekerjaan setara Medium',
        timeBonusDecision: 'REJECT',
        timeBonusReviewNote: 'Dikerjakan di jam kerja reguler',
      });

      expect(res?.finalWeight).toBe(WorkWeight.MEDIUM);
      // Poin dasar direvisi ke MEDIUM (+10) & disetujui
      expect(pendingBase.pointsDelta).toBe(10);
      expect(pendingBase.status).toBe(PointLedgerStatus.APPROVED);
      // K-02: Bonus Prioritas Tinggi ikut bobot final MEDIUM (+5)
      expect(pendingPriority.pointsDelta).toBe(5);
      expect(pendingPriority.status).toBe(PointLedgerStatus.APPROVED);
      // K-02: Klaim lembur ditolak secara independen (0 poin, REJECTED)
      expect(pendingOt.pointsDelta).toBe(0);
      expect(pendingOt.status).toBe(PointLedgerStatus.REJECTED);
    });
  });

  describe('Sumber B — Blocker PIC, Beri Bantuan, & Pengurangan #3 SLA / Jeda Internal', () => {
    it('mencairkan poin penuh PIC Blocker + Bonus Cepat Tanggap (<= 50% SLA) dan mencegah poin ganda saat tiket milik sendiri', async () => {
      // Tiket HIGH (SLA 240 menit = 4 jam), selesai dalam 1 jam kerja (<= 50%)
      prismaMock.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-fast',
        raisedByUserId: 'emp-reporter',
        assignedOwnerId: 'pic-1',
        severity: BlockerSeverity.HIGH,
        status: BlockerStatus.RESOLVED,
        slaClockMode: SlaClockMode.BUSINESS_HOURS,
        raisedAt: new Date('2026-12-17T02:00:00.000Z'), // 09:00 WIB
        resolvedAt: new Date('2026-12-17T03:00:00.000Z'), // 10:00 WIB (1 jam aktif)
        resolutionNote: 'Server sudah dipulihkan',
        riskMitigationPlan: null,
        projectCodeReference: 'PRJ-01',
        pauseLogs: [],
        supportContributions: [],
      });

      const res: any = await service.awardBlockerPicPoints('blk-fast', 'REPORTER_CLOSE', 'emp-reporter');
      expect(res.basePointsAwarded).toBe(20);
      expect(res.fastBonusAwarded).toBe(10);
      expect(res.isOnTime).toBe(true);

      // Tiket milik sendiri (raisedBy == assignedOwner) -> diabaikan (anti-kolusi)
      prismaMock.blockerTicket.findUnique.mockResolvedValueOnce({
        id: 'blk-self',
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'emp-1',
        severity: BlockerSeverity.HIGH,
        status: BlockerStatus.RESOLVED,
        pauseLogs: [],
        supportContributions: [],
      });
      const selfRes: any = await service.awardBlockerPicPoints('blk-self', 'REPORTER_CLOSE');
      expect(selfRes.skippedSelfTicket).toBe(true);
    });

    it('memberikan 50% poin dasar untuk Lanjut dengan Mitigasi (ACCEPTED_RISK) tanpa Bonus Cepat Tanggap', async () => {
      prismaMock.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-risk',
        raisedByUserId: 'emp-reporter',
        assignedOwnerId: 'pic-1',
        severity: BlockerSeverity.HIGH, // dasar 20 -> 50% = 10
        status: BlockerStatus.ACCEPTED_RISK,
        slaClockMode: SlaClockMode.BUSINESS_HOURS,
        raisedAt: new Date('2026-12-17T02:00:00.000Z'),
        resolvedAt: new Date('2026-12-17T02:30:00.000Z'),
        resolutionNote: null,
        riskMitigationPlan: 'Gunakan jalur cadangan sementara',
        pauseLogs: [],
        supportContributions: [],
      });

      const res: any = await service.awardBlockerPicPoints('blk-risk', 'AUTO_2_WORKDAYS');
      expect(res.isAcceptedRisk).toBe(true);
      expect(res.basePointsAwarded).toBe(10);
      expect(res.fastBonusAwarded).toBe(0);
    });

    it('menghitung Beri Bantuan Sebagian (+5, maks 2 penolong) & Penuntasan Lintas Divisi (+poin dasar +5 lintas divisi - 5 sebagian sebelumnya)', async () => {
      prismaMock.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-sup',
        raisedByUserId: 'emp-reporter',
        assignedOwnerId: 'pic-1',
        severity: BlockerSeverity.MEDIUM, // dasar 12
        status: BlockerStatus.IN_PROGRESS,
        slaClockMode: SlaClockMode.BUSINESS_HOURS,
        raisedAt: new Date('2026-12-17T02:00:00.000Z'),
        resolvedAt: new Date('2026-12-17T04:00:00.000Z'), // 2 jam aktif (on-time)
        pauseLogs: [],
      });

      // Beda divisi: reporter Engineering, supporter OperationsInfrastructure
      prismaMock.organizationalAssignment.findFirst.mockImplementation(async ({ where }: any) => {
        if (where?.userId === 'sup-1') return { function: CanonicalFunction.OperationsInfrastructure };
        return { function: CanonicalFunction.Engineering };
      });

      // Tahap 1: Membantu Sebagian -> +5
      const partialRes: any = await service.awardBlockerSupportPoints({
        blockerId: 'blk-sup',
        supportId: 'sc-1',
        supporterUserId: 'sup-1',
        decision: 'ACCEPT_AS_SUPPORT',
        actorUserId: 'emp-reporter',
      });
      expect(partialRes.awardedPoints).toBe(5);

      // Tahap 2: sup-1 menuntaskan tiket lintas divisi tepat waktu -> (dasar 12 + lintas divisi 5) - 5 (sudah diterima partial) = +12
      const resolveRes: any = await service.awardBlockerSupportPoints({
        blockerId: 'blk-sup',
        supportId: 'sc-2',
        supporterUserId: 'sup-1',
        decision: 'RESOLVE_AND_CLOSE',
        actorUserId: 'emp-reporter',
      });
      expect(resolveRes.awardedPoints).toBe(12);
    });

    it('mencatat Pengurangan #3 Blocker Lewat Batas Waktu (1x idempoten) dan Jeda Internal > 24 jam kerja (-10)', async () => {
      const ticket = {
        id: 'blk-late',
        assignedOwnerId: 'pic-1',
        raisedByUserId: 'emp-reporter',
        severity: BlockerSeverity.CRITICAL, // -25
        isPaused: false,
        projectCodeReference: 'PRJ-01',
      };
      const first: any = await service.recordBlockerSlaBreachPenalty(
        ticket,
        new Date('2026-12-17T10:00:00.000Z'),
      );
      expect(first.pointsDelta).toBe(-25);

      // Pemanggilan kedua pada tiket sama tidak membuat entri baru (idempoten)
      const second: any = await service.recordBlockerSlaBreachPenalty(
        ticket,
        new Date('2026-12-17T11:00:00.000Z'),
      );
      expect(second.id).toBe(first.id);
      expect(
        prismaMock._ledgerStore.filter((e: any) => e.sourceType === PointSourceType.PENALTY_SLA_BREACH),
      ).toHaveLength(1);

      // Jeda internal > 24 jam kerja -> -10 (1x per pauseLogId)
      prismaMock.blockerPauseLog.findMany.mockResolvedValue([
        {
          id: 'pl-overdue-1',
          category: BlockerPauseCategory.INTERNAL_JUSTIFIED,
          expectedResumeAt: new Date('2026-12-11T02:00:00.000Z'), // 4 hari kerja lalu (> 24 jam kerja)
          blocker: {
            id: 'blk-pause',
            assignedOwnerId: 'pic-2',
            projectCodeReference: null,
            status: BlockerStatus.PAUSED,
          },
        },
      ]);
      const pausePenalties = await service.evaluateOverdueInternalPauses(
        new Date('2026-12-17T10:00:00.000Z'),
      );
      expect(pausePenalties).toBe(1);
      const pauseEntry = prismaMock._ledgerStore.find(
        (e: any) => e.sourceType === PointSourceType.PENALTY_PAUSE_OVERDUE,
      );
      expect(pauseEntry?.pointsDelta).toBe(-10);
    });
  });

  describe('Pengurangan #1 Tidak Lapor, Reversal Cuti/Dispensasi, & Reversal Bulan Terkunci', () => {
    it('mencatat kejadian ke-1 sebagai 0 poin (pengingat), kejadian ke-2 sebagai -5/-10, dan 0 Komitmen pelanggaran langsung -5', async () => {
      // Kejadian ke-1 bulan ini (count = 0) -> 0 poin
      prismaMock.pointLedgerEntry.count.mockResolvedValueOnce(0);
      const first: any = await service.recordNoSubmissionPenalty({
        userId: 'emp-1',
        workDateStr: '2026-12-17',
        scope: 'FULL_DAY',
      });
      expect(first.pointsDelta).toBe(0);
      expect(first.reasonCategory).toBe('NO_SUBMISSION_FIRST_REMINDER');

      // Kejadian ke-2 bulan ini (count = 1) -> -10 seharian
      prismaMock.pointLedgerEntry.count.mockResolvedValueOnce(1);
      const second: any = await service.recordNoSubmissionPenalty({
        userId: 'emp-1',
        workDateStr: '2026-12-18',
        scope: 'FULL_DAY',
      });
      expect(second.pointsDelta).toBe(-10);

      // 0 Komitmen ditolak sebagai pelanggaran -> langsung -5 tanpa bebas ke-1
      const zeroViol: any = await service.recordNoSubmissionPenalty({
        userId: 'emp-2',
        workDateStr: '2026-12-17',
        dailyRecordId: 'rec-z1',
        scope: 'ONE_SESSION',
        isZeroCommitmentViolation: true,
      });
      expect(zeroViol.pointsDelta).toBe(-5);
      expect(zeroViol.reasonCategory).toBe('ZERO_COMMITMENT_REJECTED_VIOLATION');
    });

    it('membalikkan pengurangan Tidak Lapor ke bulan berjalan (CORRECTION_REVERSAL) apabila bulan aslinya sudah dikunci Tutup Buku', async () => {
      const lockedEntry = {
        id: 'le-nov-nosub',
        userId: 'emp-1',
        periodMonth: '2026-11',
        sourceType: PointSourceType.PENALTY_NOSUB,
        sourceEntityType: 'users',
        sourceEntityId: 'emp-1',
        pointsDelta: -10,
        status: PointLedgerStatus.APPROVED,
        reasonNote: 'Tidak mengisi seharian',
      };
      prismaMock.pointLedgerEntry.findMany.mockResolvedValue([lockedEntry]);
      // Bulan 2026-11 sudah dikunci
      prismaMock.monthlyPointClosing.findUnique.mockResolvedValue({ id: 'close-nov' });

      const reversedCount = await service.reverseNoSubmissionForLeaveOrExemption({
        userId: 'emp-1',
        startDate: new Date('2026-11-20'),
        endDate: new Date('2026-11-21'),
        actorUserId: 'hrga-1',
        reasonLabel: 'Cuti Sakit Resmi didaftarkan',
      });

      expect(reversedCount).toBe(1);
      // Entri bulan terkunci tidak diubah, melainkan dibuat entri balik +10 di bulan berjalan (2026-12)
      expect(lockedEntry.status).toBe(PointLedgerStatus.APPROVED);
      const reversalEntry = prismaMock._ledgerStore.find(
        (e: any) => e.sourceType === PointSourceType.CORRECTION_REVERSAL,
      );
      expect(reversalEntry?.pointsDelta).toBe(10);
      expect(reversalEntry?.periodMonth).toBe('2026-12');
    });
  });

  describe('Pembatasan Poin Disiplin Harian (+2) pada Akhir Pekan, Tanggal Merah, & 0 Komitmen', () => {
    it('tidak memberikan Disiplin +2 pada hari Sabtu/Minggu (WEEKEND) meski tepat waktu', async () => {
      prismaMock.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-weekend',
        userId: 'emp-1',
        workDate: new Date('2026-12-19'), // Sabtu
        morningTiming: TimingStatus.ON_TIME,
        eodTiming: TimingStatus.ON_TIME,
        eodSubmittedAt: new Date('2026-12-19T10:00:00.000Z'),
        finalDailyStatus: DailyRiskStatus.GREEN,
        orgContextSnapshot: {},
        user: { id: 'emp-1', fullName: 'Budi Santoso' },
        commitments: [
          {
            id: 'c-wk',
            sequenceNo: 1,
            taskText: 'Rilis perbaikan minor Sabtu',
            weight: WorkWeight.LOW,
            priorityLevel: TaskPriorityLevel.NORMAL,
            carryOverDaysCount: 0,
            chainRootId: 'c-wk',
            outcome: CommitmentOutcome.COMPLETED,
            continuation: null,
            isOvertimeClaim: false,
            isHolidayWorkClaim: false,
            blockers: [],
          },
        ],
        additionalWorks: [],
      });

      const res = await service.processEodSubmissionPoints('rec-weekend');
      expect(res?.disciplineAwarded).toBe(false);
      expect(
        prismaMock._ledgerStore.some((e: any) => e.sourceType === PointSourceType.DISCIPLINE_ONTIME),
      ).toBe(false);
    });

    it('tidak memberikan Disiplin +2 pada hari Libur Kantor / Tanggal Merah', async () => {
      prismaMock.companyHoliday.findFirst.mockResolvedValueOnce({
        holidayName: 'Hari Raya Natal',
        expectedWorkOverride: null,
      });
      prismaMock.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-holiday',
        userId: 'emp-1',
        workDate: new Date('2026-12-25'), // Jumat, Tanggal Merah
        morningTiming: TimingStatus.ON_TIME,
        eodTiming: TimingStatus.ON_TIME,
        eodSubmittedAt: new Date('2026-12-25T10:00:00.000Z'),
        finalDailyStatus: DailyRiskStatus.GREEN,
        orgContextSnapshot: {},
        user: { id: 'emp-1', fullName: 'Budi Santoso' },
        commitments: [
          {
            id: 'c-hol',
            sequenceNo: 1,
            taskText: 'Pemantauan server tanggal merah',
            weight: WorkWeight.MEDIUM,
            priorityLevel: TaskPriorityLevel.NORMAL,
            carryOverDaysCount: 0,
            chainRootId: 'c-hol',
            outcome: CommitmentOutcome.COMPLETED,
            continuation: null,
            isOvertimeClaim: false,
            isHolidayWorkClaim: true,
            blockers: [],
          },
        ],
        additionalWorks: [],
      });

      const res = await service.processEodSubmissionPoints('rec-holiday');
      expect(res?.disciplineAwarded).toBe(false);
      expect(
        prismaMock._ledgerStore.some((e: any) => e.sourceType === PointSourceType.DISCIPLINE_ONTIME),
      ).toBe(false);
    });

    it('tidak memberikan Disiplin +2 pada hari kerja biasa dengan 0 komitmen & 0 pekerjaan tambahan', async () => {
      prismaMock.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-zero',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'), // Kamis kerja biasa
        morningTiming: TimingStatus.ON_TIME,
        eodTiming: TimingStatus.ON_TIME,
        eodSubmittedAt: new Date('2026-12-17T10:00:00.000Z'),
        finalDailyStatus: DailyRiskStatus.GREEN,
        orgContextSnapshot: {},
        user: { id: 'emp-1', fullName: 'Budi Santoso' },
        commitments: [],
        additionalWorks: [],
      });

      const res = await service.processEodSubmissionPoints('rec-zero');
      expect(res?.disciplineAwarded).toBe(false);
      expect(
        prismaMock._ledgerStore.some((e: any) => e.sourceType === PointSourceType.DISCIPLINE_ONTIME),
      ).toBe(false);
    });
  });

  describe('Rincian Selisih Poin Koreksi Material & Koreksi Berulang (K-05)', () => {
    it('mencantumkan rincian sebelumnya -> baru pada catatan selisih (-4 saat Medium Selesai menjadi High Sebagian) dan menghitung akurat pada koreksi ke-2 (+14 saat kembali High Selesai)', async () => {
      // Seed entri awal sudah APPROVED (+10: Medium Selesai)
      const originalEntry = {
        id: 'le-orig-1',
        userId: 'emp-1',
        workDate: new Date('2026-12-18'),
        periodMonth: '2026-12',
        sourceType: PointSourceType.OUTPUT_BASE,
        sourceEntityType: 'commitments',
        sourceEntityId: 'c-mat-1',
        chainRootId: 'c-mat-1',
        idempotencyKey: 'task-base:commitments:c-mat-1',
        pointsDelta: 10,
        status: PointLedgerStatus.APPROVED,
      };
      prismaMock._ledgerStore.push(originalEntry);

      prismaMock.pointLedgerEntry.findMany.mockImplementation(async ({ where }: any) => {
        if (where?.reversedEntryId) {
          return prismaMock._ledgerStore.filter(
            (e: any) =>
              e.reversedEntryId === where.reversedEntryId &&
              e.status === PointLedgerStatus.APPROVED,
          );
        }
        return [];
      });

      // Koreksi 1: berubah jadi PARTIALLY_COMPLETED (Sebagian) + revisi bobot HIGH (+6) -> selisih -4
      prismaMock.commitment.findUnique.mockResolvedValue({
        id: 'c-mat-1',
        sequenceNo: 1,
        taskText: 'Validasi endpoint laporan',
        weight: WorkWeight.MEDIUM,
        approvedWeight: WorkWeight.MEDIUM,
        weightApprovalStatus: PointApprovalStatus.APPROVED,
        priorityLevel: TaskPriorityLevel.NORMAL,
        carryOverDaysCount: 0,
        chainRootId: 'c-mat-1',
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        isOvertimeClaim: false,
        isHolidayWorkClaim: false,
        blockers: [],
        dailyRecord: {
          id: 'rec-mat-1',
          userId: 'emp-1',
          workDate: new Date('2026-12-18'),
          orgContextSnapshot: { commitmentMeta: { 1: { projectCode: 'WP-CORE' } } },
        },
      });

      await service.reconcileMaterialCorrectionPoints({
        commitmentId: 'c-mat-1',
        reviewerUserId: 'mgr-1',
        revisedWeight: WorkWeight.HIGH,
        reviewNote: 'Disetujui naik ke High sesuai lingkup baru',
      });

      const firstAdj = prismaMock._ledgerStore.find(
        (e: any) => e.sourceType === PointSourceType.CORRECTION_REVERSAL,
      );
      expect(firstAdj?.pointsDelta).toBe(-4);
      expect(firstAdj?.reasonNote).toContain('sebelumnya +10 poin → baru +6 poin (Sebagian · Bobot High)');

      // Koreksi 2: status dikembalikan ke COMPLETED (Selesai) dengan bobot HIGH (+20) -> selisih dari +6 ke +20 = +14
      clockMock.now.mockReturnValue(new Date('2026-12-18T11:00:00.000Z'));
      prismaMock.commitment.findUnique.mockResolvedValue({
        id: 'c-mat-1',
        sequenceNo: 1,
        taskText: 'Validasi endpoint laporan',
        weight: WorkWeight.MEDIUM,
        approvedWeight: WorkWeight.HIGH,
        weightApprovalStatus: PointApprovalStatus.REVISED,
        priorityLevel: TaskPriorityLevel.NORMAL,
        carryOverDaysCount: 0,
        chainRootId: 'c-mat-1',
        outcome: CommitmentOutcome.COMPLETED,
        isOvertimeClaim: false,
        isHolidayWorkClaim: false,
        blockers: [],
        dailyRecord: {
          id: 'rec-mat-1',
          userId: 'emp-1',
          workDate: new Date('2026-12-18'),
          orgContextSnapshot: { commitmentMeta: { 1: { projectCode: 'WP-CORE' } } },
        },
      });

      await service.reconcileMaterialCorrectionPoints({
        commitmentId: 'c-mat-1',
        reviewerUserId: 'mgr-1',
        revisedWeight: WorkWeight.HIGH,
        reviewNote: 'Sudah tuntas penuh setelah verifikasi akhir',
      });

      const reversals = prismaMock._ledgerStore.filter(
        (e: any) => e.sourceType === PointSourceType.CORRECTION_REVERSAL,
      );
      expect(reversals).toHaveLength(2);
      expect(reversals[1].pointsDelta).toBe(14);
      expect(reversals[1].reasonNote).toContain('sebelumnya +6 poin → baru +20 poin (Selesai · Bobot High)');
    });

    it('menegakkan K-07 anti-dobel dua arah sambil mempertahankan bonus lintas divisi +5 dan mencatat APPROVED 0 (bukan REJECTED)', async () => {
      clockMock.now.mockReturnValue(new Date('2026-12-18T03:00:00.000Z'));
      prismaMock.blockerTicket = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'blk-k07-cross',
          severity: BlockerSeverity.MEDIUM, // rawBase = 12
          status: BlockerStatus.IN_PROGRESS,
          raisedByUserId: 'emp-ops',
          assignedOwnerId: 'pic-1',
          raisedAt: new Date('2026-12-18T02:00:00.000Z'), // 1 jam -> tepat waktu
          slaClockMode: SlaClockMode.BUSINESS_HOURS,
          pauseLogs: [],
          projectCodeReference: 'WP-CORE',
        }),
      };
      prismaMock.organizationalAssignment.findFirst
        .mockResolvedValueOnce({ function: CanonicalFunction.OperationsInfrastructure }) // reporter
        .mockResolvedValueOnce({ function: CanonicalFunction.Engineering }); // supporter (beda divisi)
      prismaMock.commitment = {
        findMany: vi.fn().mockResolvedValue([]),
      };
      prismaMock.additionalWork = {
        findMany: vi.fn().mockResolvedValue([
          { id: 'aw-k07-1', linkedBlockerId: 'blk-k07-cross', dailyRecord: { userId: 'supporter-1' } },
        ]),
      };
      prismaMock.overtimeReport = {
        findMany: vi.fn().mockResolvedValue([]),
      };
      // Sudah pernah mendapat +10 poin dasar dari AW yang mengerjakan tiket blk-k07-cross
      prismaMock.pointLedgerEntry.findMany.mockImplementation(async ({ where }: any) => {
        if (where?.sourceType === PointSourceType.CORRECTION_REVERSAL) return [];
        if (where?.sourceEntityType === 'blocker_tickets') return [];
        return [
          {
            id: 'le-aw-base',
            userId: 'supporter-1',
            sourceType: PointSourceType.OUTPUT_BASE,
            sourceEntityType: 'additional_works',
            sourceEntityId: 'aw-k07-1',
            pointsDelta: 10,
            status: PointLedgerStatus.APPROVED,
          },
        ];
      });

      const supportRes = await service.awardBlockerSupportPoints({
        blockerId: 'blk-k07-cross',
        supportId: 'sup-1',
        supporterUserId: 'supporter-1',
        decision: 'RESOLVE_AND_CLOSE',
        actorUserId: 'emp-ops',
      });
      // earnedBase 12 - taskBaseAlreadyEarned 10 = netBase 2, + crossDivBonus 5 = 7
      expect(supportRes?.awardedPoints).toBe(7);

      // Uji settleOrReconcileTaskEntry: ada entri PENDING_MANAGER_REVIEW dari EOD, lalu saat atasan menyetujui
      // targetDelta menjadi 0 karena Blocker Resolve sudah mencairkan 12 poin -> status APPROVED (0 poin), bukan REJECTED
      prismaMock._ledgerStore.length = 0;
      prismaMock._ledgerStore.push({
        id: 'le-pending-k07',
        idempotencyKey: 'task-base:commitments:c-zero-k07',
        userId: 'supporter-1',
        sourceType: PointSourceType.OUTPUT_BASE,
        sourceEntityType: 'commitments',
        sourceEntityId: 'c-zero-k07',
        pointsDelta: 10,
        status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
        reasonNote: 'Hasil komitmen EOD menunggu pemeriksaan',
      });
      prismaMock.pointLedgerEntry.findUnique.mockImplementation(async ({ where }: any) => {
        return prismaMock._ledgerStore.find((e: any) => e.idempotencyKey === where?.idempotencyKey) || null;
      });
      prismaMock.dailyAccountabilityRecord = {
        findMany: vi.fn().mockResolvedValue([]),
      };
      prismaMock.commitment = {
        ...prismaMock.commitment,
        findUnique: vi.fn().mockResolvedValue({
          id: 'c-zero-k07',
          sequenceNo: 1,
          taskText: 'Selesaikan Blocker yang poin dasarnya sudah diterima penuh',
          weight: WorkWeight.MEDIUM,
          approvedWeight: WorkWeight.MEDIUM,
          weightApprovalStatus: PointApprovalStatus.PENDING,
          priorityLevel: TaskPriorityLevel.NORMAL,
          carryOverDaysCount: 0,
          chainRootId: 'c-zero-k07',
          outcome: CommitmentOutcome.COMPLETED,
          isOvertimeClaim: false,
          isHolidayWorkClaim: false,
          blockers: [],
          dailyRecord: {
            id: 'rec-zero-k07',
            userId: 'supporter-1',
            workDate: new Date('2026-12-18'),
            orgContextSnapshot: { commitmentMeta: { 1: { resolvingBlockerId: 'blk-k07-cross' } } },
          },
        }),
        update: vi.fn().mockResolvedValue({}),
      };
      // Sudah mendapat 12 poin dari Blocker Resolve
      prismaMock.pointLedgerEntry.findMany.mockImplementation(async ({ where }: any) => {
        if (where?.sourceType === PointSourceType.CORRECTION_REVERSAL) return [];
        if (where?.sourceEntityType === 'blocker_tickets') {
          return [
            {
              id: 'le-blk-12',
              userId: 'supporter-1',
              sourceType: PointSourceType.BLOCKER_SUPPORT,
              sourceEntityType: 'blocker_tickets',
              sourceEntityId: 'blk-k07-cross',
              pointsDelta: 12,
              reasonCategory: 'BLOCKER_SUPPORT_RESOLVE',
              status: PointLedgerStatus.APPROVED,
            },
          ];
        }
        return [];
      });

      await service.settleTaskReviewDecision({
        entityType: 'commitments',
        entityId: 'c-zero-k07',
        reviewerUserId: 'mgr-1',
        weightDecision: 'APPROVE',
      });

      const zeroBaseEntry = prismaMock._ledgerStore.find(
        (e: any) => e.idempotencyKey === 'task-base:commitments:c-zero-k07',
      );
      expect(zeroBaseEntry?.status).toBe(PointLedgerStatus.APPROVED);
      expect(zeroBaseEntry?.pointsDelta).toBe(0);
      expect(zeroBaseEntry?.reasonNote).toContain('0 poin dasar tambahan');
    });

    it('menghitung rantai EOD Sebagian (+3 pending) dilanjutkan Laporan Lembur Tuntas (+7) secara akurat', async () => {
      prismaMock.overtimeReport = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'ot-chain-1',
          userId: 'emp-1',
          workDate: new Date('2026-12-18'),
          reportType: 'CONTINUE_COMMITMENT',
          sourceCommitmentId: 'c-chain-eod',
          sourceAdditionalWorkId: null,
          chainRootId: 'c-chain-eod',
          weight: WorkWeight.MEDIUM, // 10 poin penuh; Sebagian H1 = +3, Tuntas lembur = +7
          approvedWeight: null,
          weightApprovalStatus: PointApprovalStatus.PENDING,
          overtimeApprovalStatus: PointApprovalStatus.PENDING,
          priorityLevel: TaskPriorityLevel.NORMAL,
          outcome: 'COMPLETED',
          linkedBlockerId: null,
        }),
      };
      prismaMock.commitment = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'c-chain-eod',
          sequenceNo: 1,
          carryOverDaysCount: 0,
          dailyRecord: { orgContextSnapshot: { commitmentMeta: {} } },
          blockers: [],
        }),
      };
      // Entri EOD Sebagian (+3) masih berstatus PENDING_MANAGER_REVIEW
      prismaMock.pointLedgerEntry.findMany.mockResolvedValue([
        {
          sourceEntityId: 'c-chain-eod',
          sourceType: PointSourceType.OUTPUT_PARTIAL,
          pointsDelta: 3,
          status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
        },
      ]);

      const otRes = await service.processOvertimeReportSubmitted('ot-chain-1');
      expect(otRes?.basePointsDelta).toBe(7); // 10 - 3 pending = +7
      const otBase = prismaMock._ledgerStore.find(
        (e: any) => e.idempotencyKey === 'output:overtime_reports:ot-chain-1:OUTPUT_BASE',
      );
      expect(otBase?.pointsDelta).toBe(7);
      const otBonus = prismaMock._ledgerStore.find(
        (e: any) => e.idempotencyKey === 'overtime:overtime_reports:ot-chain-1',
      );
      expect(otBonus?.pointsDelta).toBe(5);
    });
  });

  describe('Perbaikan #2 — Perlindungan Komitmen Pagi yang Tergeser Tugas Darurat / Penugasan Atasan Berbukti', () => {
    it('membebaskan Carry-Over -5 saat ada Penugasan Baru dari Atasan / Perbaikan Error Kritis berbukti AFTER, tetapi tetap memotong jika tidak berbukti atau alasan mandiri', async () => {
      const baseRecord = {
        id: 'rec-disp-1',
        userId: 'emp-1',
        workDate: new Date('2026-12-22'),
        morningSubmittedAt: new Date('2026-12-22T01:30:00.000Z'),
        eodSubmittedAt: new Date('2026-12-22T10:00:00.000Z'),
        morningTiming: TimingStatus.ON_TIME,
        eodTiming: TimingStatus.ON_TIME,
        orgContextSnapshot: { commitmentMeta: {}, additionalWorkMeta: {} },
        commitments: [
          {
            id: 'c-disp-1',
            sequenceNo: 1,
            taskText: 'Selesaikan integrasi ekspor PDF',
            weight: WorkWeight.MEDIUM,
            approvedWeight: null,
            priorityLevel: TaskPriorityLevel.HIGH,
            isCarryOver: true,
            carryOverDaysCount: 1,
            chainRootId: 'c-disp-root',
            outcome: CommitmentOutcome.NOT_COMPLETED,
            continuation: ContinuationStatus.CONTINUE,
            blockers: [],
          },
        ],
      };

      // Kasus A: Ada OPERATIONAL_INCIDENT selesai berbukti AFTER -> bebas penalti -5
      prismaMock.dailyAccountabilityRecord = {
        findUnique: vi.fn().mockResolvedValue({
          ...baseRecord,
          additionalWorks: [
            {
              id: 'aw-crit-1',
              taskText: 'Hotfix error pembayaran produksi',
              reason: AdditionalWorkReason.OPERATIONAL_INCIDENT,
              assignedByUserId: null,
              weight: WorkWeight.HIGH,
              approvedWeight: null,
              priorityLevel: TaskPriorityLevel.HIGH,
              outcome: CommitmentOutcome.COMPLETED,
              evidences: [{ stage: 'AFTER' }],
            },
          ],
        }),
      };
      prismaMock.commitment = { findMany: vi.fn().mockResolvedValue([]) };
      await service.processEodSubmissionPoints('rec-disp-1');
      expect(
        prismaMock._ledgerStore.filter((e: any) => e.sourceType === PointSourceType.PENALTY_CARRYOVER),
      ).toHaveLength(0);

      // Kasus B: Ada OPERATIONAL_INCIDENT tetapi TANPA bukti AFTER -> tetap kena penalti -5
      prismaMock._ledgerStore.length = 0;
      prismaMock.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        ...baseRecord,
        additionalWorks: [
          {
            id: 'aw-crit-no-ev',
            taskText: 'Hotfix tanpa bukti',
            reason: AdditionalWorkReason.OPERATIONAL_INCIDENT,
            assignedByUserId: null,
            weight: WorkWeight.HIGH,
            approvedWeight: null,
            priorityLevel: TaskPriorityLevel.HIGH,
            outcome: CommitmentOutcome.COMPLETED,
            evidences: [],
          },
        ],
      });
      await service.processEodSubmissionPoints('rec-disp-1');
      expect(
        prismaMock._ledgerStore.filter((e: any) => e.sourceType === PointSourceType.PENALTY_CARRYOVER),
      ).toHaveLength(1);

      // Kasus C: Alasan mandiri OTHER berbukti AFTER -> tetap kena penalti -5
      prismaMock._ledgerStore.length = 0;
      prismaMock.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        ...baseRecord,
        additionalWorks: [
          {
            id: 'aw-other',
            taskText: 'Kerjaan mandiri lain',
            reason: AdditionalWorkReason.OTHER,
            assignedByUserId: null,
            weight: WorkWeight.MEDIUM,
            approvedWeight: null,
            priorityLevel: TaskPriorityLevel.NORMAL,
            outcome: CommitmentOutcome.COMPLETED,
            evidences: [{ stage: 'AFTER' }],
          },
        ],
      });
      await service.processEodSubmissionPoints('rec-disp-1');
      expect(
        prismaMock._ledgerStore.filter((e: any) => e.sourceType === PointSourceType.PENALTY_CARRYOVER),
      ).toHaveLength(1);
    });

    it('memberikan kelonggaran +1 hari Bonus Prioritas Tinggi (Medium) jika hari sebelumnya tergeser Penugasan Baru dari Atasan berbukti', async () => {
      const calc = service.computeTaskOutputPoints({
        outcome: CommitmentOutcome.COMPLETED,
        finalWeight: WorkWeight.MEDIUM,
        priorityLevel: TaskPriorityLevel.HIGH,
        carryOverDaysCount: 1,
        hasActiveBlockerForPriorityGrace: false,
        priorityGraceDays: 1,
        priorApprovedChainBasePoints: 0,
        priorPartialCountOnChain: 0,
        blockerBaseAlreadyEarned: 0,
        isOvertimeClaim: false,
        isHolidayWorkClaim: false,
        pointCfg,
      });
      expect(calc.priorityBonusPoints).toBe(5);
    });
  });

  describe('Butir 2.4 — Pengaman Baris Siklus Hidup SupportContribution terhadap Poin PIC & Pasangan Bantuan', () => {
    it('tetap mencairkan poin BLOCKER_PIC bagi PIC baru meskipun ada baris [PIC_TRANSFER_ACCEPTED] atau [HELP_INVITED]', async () => {
      prismaMock.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-after-xfer',
        raisedByUserId: 'emp-reporter',
        assignedOwnerId: 'pic-new',
        severity: BlockerSeverity.HIGH,
        status: BlockerStatus.CLOSED,
        slaClockMode: SlaClockMode.BUSINESS_HOURS,
        raisedAt: new Date('2026-12-17T02:00:00.000Z'),
        resolvedAt: new Date('2026-12-17T03:00:00.000Z'),
        closedAt: new Date('2026-12-17T03:15:00.000Z'),
        resolutionNote: 'Konfigurasi firewall diperbaiki oleh PIC baru.',
        riskMitigationPlan: null,
        projectCodeReference: 'PRJ-01',
        pauseLogs: [],
        supportContributions: [
          {
            id: 'sc-xfer-legacy',
            actionTaken: '[PIC_TRANSFER_ACCEPTED:pic-new] Pengalihan PIC Disetujui (Reza)',
            reporterDecision: 'RESOLVE_AND_CLOSE',
          },
          {
            id: 'sc-help-inv',
            actionTaken: '[HELP_INVITED:sup-1:Aditya] Diundang membantu oleh Siti',
            reporterDecision: 'PENDING',
          },
        ],
      });

      const res: any = await service.awardBlockerPicPoints(
        'blk-after-xfer',
        'REPORTER_CLOSE',
        'emp-reporter',
      );
      expect(res.skippedClosedByPeerSupport).toBeUndefined();
      expect(res.basePointsAwarded).toBe(20);
      expect(res.fastBonusAwarded).toBe(10);
    });

    it('mengabaikan baris siklus hidup [PIC_TRANSFER...] dan [HELP_INVITED...] saat menghitung ambang SUPPORT_PAIR_4X', async () => {
      prismaMock.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-pair-check',
        raisedByUserId: 'emp-reporter',
        assignedOwnerId: 'pic-1',
        severity: BlockerSeverity.MEDIUM,
        status: BlockerStatus.IN_PROGRESS,
        slaClockMode: SlaClockMode.BUSINESS_HOURS,
        raisedAt: new Date('2026-12-17T02:00:00.000Z'),
        pauseLogs: [],
      });
      // 3 bantuan asli + 2 baris siklus hidup sistem -> total bantuan asli = 3 (< 4), tidak boleh memicu alert SUPPORT_PAIR_4X
      prismaMock.supportContribution.findMany.mockResolvedValueOnce([
        { id: 's1', actionTaken: '[SUPPORT_ACCEPTED_PROGRESS] Bantu cek query 1' },
        { id: 's2', actionTaken: '[SUPPORT_ACCEPTED_PROGRESS] Bantu cek query 2' },
        { id: 's3', actionTaken: '[SUPPORT_RESOLVED_CLOSED] Bantu bereskan query 3' },
        { id: 's4', actionTaken: '[PIC_TRANSFER_ACCEPTED:sup-1] Pengalihan PIC Disetujui' },
        { id: 's5', actionTaken: '[HELP_INVITED:sup-1:Aditya] Diundang membantu' },
      ]);

      await service.awardBlockerSupportPoints({
        blockerId: 'blk-pair-check',
        supportId: 's3',
        supporterUserId: 'sup-1',
        decision: 'ACCEPT_AS_SUPPORT',
        actorUserId: 'emp-reporter',
      });
      expect(prismaMock.pointIntegrityAlert.create).not.toHaveBeenCalled();

      // Saat benar-benar 4 bantuan asli -> memicu alert SUPPORT_PAIR_4X
      prismaMock.supportContribution.findMany.mockResolvedValueOnce([
        { id: 's1', actionTaken: '[SUPPORT_ACCEPTED_PROGRESS] Bantu 1' },
        { id: 's2', actionTaken: '[SUPPORT_ACCEPTED_PROGRESS] Bantu 2' },
        { id: 's3', actionTaken: '[SUPPORT_ACCEPTED_PROGRESS] Bantu 3' },
        { id: 's4', actionTaken: '[SUPPORT_RESOLVED_CLOSED] Bantu 4' },
      ]);
      await service.awardBlockerSupportPoints({
        blockerId: 'blk-pair-check',
        supportId: 's4',
        supporterUserId: 'sup-2',
        decision: 'ACCEPT_AS_SUPPORT',
        actorUserId: 'emp-reporter',
      });
      expect(prismaMock.pointIntegrityAlert.create).toHaveBeenCalled();
    });

    it('mengirim notifikasi lonceng otomatis ke Head Divisi (dan HRGA pada pola berulang), mengurutkan kronologi HIDDEN_RISK berdasarkan workDate, serta mendeteksi ABNORMAL_HEAVY_RATIO mingguan (>60%, min. 5 tugas)', async () => {
      prismaMock.organizationalAssignment.findFirst.mockResolvedValue({
        function: CanonicalFunction.Engineering,
        role: CanonicalRole.EMPLOYEE,
        directManagerId: 'head-eng-1',
        user: { fullName: 'Budi Santoso' },
      });
      prismaMock.organizationalAssignment.findMany.mockImplementation(async ({ where }: any) => {
        if (where?.role === CanonicalRole.HEAD) return [{ userId: 'head-eng-1' }];
        if (where?.role === CanonicalRole.HRGA) return [{ userId: 'hrga-1' }];
        return [];
      });

      // 1. HIDDEN_RISK: hari terbaru sebelum 17 Des (16 Des) berstatus AMBER, sedangkan 14 & 15 Des GREEN ->
      // walaupun 16 Des diletakkan di akhir array (seolah createdAt berbeda), urutan workDate desc HARUS menghentikan hitungan (0 hari GREEN berturut-turut) -> TIDAK boleh memicu HIDDEN_RISK!
      prismaMock.commitment.findMany.mockResolvedValueOnce([
        { initialRisk: CommitmentRisk.GREEN, blockers: [], dailyRecord: { workDate: new Date('2026-12-15'), finalDailyStatus: DailyRiskStatus.GREEN, orgContextSnapshot: {} } },
        { initialRisk: CommitmentRisk.GREEN, blockers: [], dailyRecord: { workDate: new Date('2026-12-14'), finalDailyStatus: DailyRiskStatus.GREEN, orgContextSnapshot: {} } },
        { initialRisk: CommitmentRisk.AMBER, blockers: [], dailyRecord: { workDate: new Date('2026-12-16'), finalDailyStatus: DailyRiskStatus.AMBER, orgContextSnapshot: {} } },
      ]);
      prismaMock.dailyAccountabilityRecord.findUnique.mockResolvedValueOnce({
        id: 'rec-chrono-check',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        morningTiming: TimingStatus.ON_TIME,
        eodSubmittedAt: new Date('2026-12-17T10:00:00.000Z'),
        finalDailyStatus: DailyRiskStatus.RED,
        orgContextSnapshot: {},
        user: { id: 'emp-1', fullName: 'Budi Santoso' },
        commitments: [
          {
            id: 'c-chrono-1',
            sequenceNo: 1,
            taskText: 'Integrasi modul pembayaran',
            weight: WorkWeight.MEDIUM,
            priorityLevel: TaskPriorityLevel.NORMAL,
            carryOverDaysCount: 3,
            chainRootId: 'c-chrono-root',
            outcome: CommitmentOutcome.NOT_COMPLETED,
            continuation: ContinuationStatus.CONTINUE,
            isOvertimeClaim: false,
            isHolidayWorkClaim: false,
            blockers: [],
          },
        ],
        additionalWorks: [],
      });
      prismaMock.dailyAccountabilityRecord.findMany = vi.fn().mockResolvedValueOnce([]);

      await service.processEodSubmissionPoints('rec-chrono-check');
      expect(
        prismaMock._alertStore.some((a: any) => a.alertType === IntegrityAlertType.HIDDEN_RISK),
      ).toBe(false);

      // 2. ABNORMAL_HEAVY_RATIO mingguan: 4 dari 5 tugas buatan sendiri dalam 1 minggu adalah High/Very High (80% > 60%) -> memicu alert mingguan + mengirim notifikasi ke Head Divisi
      prismaMock.dailyAccountabilityRecord.findUnique.mockResolvedValueOnce({
        id: 'rec-weekly-heavy',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        morningTiming: TimingStatus.ON_TIME,
        eodSubmittedAt: new Date('2026-12-17T10:00:00.000Z'),
        finalDailyStatus: DailyRiskStatus.GREEN,
        orgContextSnapshot: {},
        user: { id: 'emp-1', fullName: 'Budi Santoso' },
        commitments: [
          {
            id: 'c-w-5',
            sequenceNo: 1,
            taskText: 'Refactor layanan laporan',
            weight: WorkWeight.HIGH,
            priorityLevel: TaskPriorityLevel.NORMAL,
            carryOverDaysCount: 0,
            chainRootId: 'c-w-5',
            outcome: CommitmentOutcome.COMPLETED,
            continuation: ContinuationStatus.DO_NOT_CONTINUE,
            isOvertimeClaim: false,
            isHolidayWorkClaim: false,
            blockers: [],
          },
        ],
        additionalWorks: [],
      });
      prismaMock.dailyAccountabilityRecord.findMany.mockResolvedValueOnce([
        {
          commitments: [
            { outcome: CommitmentOutcome.COMPLETED, weight: WorkWeight.HIGH, approvedWeight: null },
            { outcome: CommitmentOutcome.COMPLETED, weight: WorkWeight.VERY_HIGH, approvedWeight: null },
            { outcome: CommitmentOutcome.COMPLETED, weight: WorkWeight.MEDIUM, approvedWeight: null },
          ],
          additionalWorks: [
            { reason: AdditionalWorkReason.PRIORITY_CHANGE, outcome: CommitmentOutcome.COMPLETED, weight: WorkWeight.HIGH, approvedWeight: null },
            { reason: AdditionalWorkReason.MISSED_IN_PLANNING, outcome: CommitmentOutcome.COMPLETED, weight: WorkWeight.HIGH, approvedWeight: null },
          ],
        },
      ]);

      await service.processEodSubmissionPoints('rec-weekly-heavy');
      const weeklyAlert = prismaMock._alertStore.find(
        (a: any) =>
          a.alertType === IntegrityAlertType.ABNORMAL_HEAVY_RATIO &&
          a.detailPayload?.scope === 'WEEKLY',
      );
      expect(weeklyAlert).toBeDefined();
      expect(weeklyAlert.detailPayload.weeklyHeavyCount).toBe(4);
      expect(weeklyAlert.detailPayload.weeklyTotalTasks).toBe(5);
      expect(weeklyAlert.detailPayload.weeklyHeavyRatioPercent).toBe(80);

      // Pastikan notifikasi lonceng terkirim ke Head Divisi dengan tautan langsung ke tab alerts
      const alertNotif = prismaMock._notifStore.find(
        (n: any) => n.triggerType === 'POINT_INTEGRITY_ALERT_CREATED',
      );
      expect(alertNotif).toBeDefined();
      expect(alertNotif.recipientUserId).toBe('head-eng-1');
      expect(alertNotif.actionUrl).toBe('/points/reviews?tab=alerts');
    });
  });
});
