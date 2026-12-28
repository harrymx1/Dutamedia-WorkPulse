import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  AiEvaluationStatus,
  CanonicalFunction,
  CanonicalRole,
  CommitmentOutcome,
  PointApprovalStatus,
  PointLedgerStatus,
  PointSourceType,
  TaskPriorityLevel,
  TimingStatus,
  WorkWeight,
} from '@prisma/client';
import { PointLedgerEngineService } from './point-ledger-engine.service';
import { PointReviewsService } from './point-reviews.service';
import { TeamPointsRecapService } from './team-points-recap.service';
import { MyPointsService } from './my-points.service';
import { PointDailySchedulerService } from './point-daily-scheduler.service';
import { CANONICAL_POLICY_FALLBACKS } from '../../policy/policy.constants';

const basePointCfg = {
  ...CANONICAL_POLICY_FALLBACKS.POINT_SYSTEM,
  pointsEffectiveStartDate: '2026-12-16',
};

describe('Fase 4 Siklus 4.4 — Integrasi AI pada Sistem Poin', () => {
  const fixedNow = new Date('2026-12-28T09:00:00Z');
  const mockClock = {
    now: vi.fn(() => fixedNow),
    todayString: vi.fn(() => '2026-12-28'),
  } as any;

  describe('PointLedgerEngineService — Mode 2 AI & Shadow Mode', () => {
    let prisma: any;
    let targetCalc: any;
    let aiService: any;
    let engine: PointLedgerEngineService;

    beforeEach(() => {
      prisma = {
        dailyAccountabilityRecord: {
          findUnique: vi.fn(),
          findMany: vi.fn().mockResolvedValue([]),
        },
        companyHoliday: { findFirst: vi.fn().mockResolvedValue(null) },
        commitment: {
          update: vi.fn().mockResolvedValue({}),
          findFirst: vi.fn().mockResolvedValue(null),
          findMany: vi.fn().mockResolvedValue([]),
        },
        additionalWork: {
          update: vi.fn().mockResolvedValue({}),
          findFirst: vi.fn().mockResolvedValue(null),
          findMany: vi.fn().mockResolvedValue([]),
        },
        pointLedgerEntry: {
          findUnique: vi.fn().mockResolvedValue(null),
          findMany: vi.fn().mockResolvedValue([]),
          create: vi.fn().mockImplementation(async ({ data }) => ({ id: `le-${data.idempotencyKey}`, ...data })),
        },
        pointIntegrityAlert: {
          findUnique: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: 'al-1' }),
          count: vi.fn().mockResolvedValue(0),
        },
        organizationalAssignment: {
          findFirst: vi.fn().mockResolvedValue({ directManagerId: 'mgr-1', function: CanonicalFunction.Engineering }),
          findMany: vi.fn().mockResolvedValue([]),
        },
        leaveRequest: { findFirst: vi.fn().mockResolvedValue(null) },
        boundedExemption: { findFirst: vi.fn().mockResolvedValue(null) },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-1' }) },
      };

      targetCalc = {
        resolvePointPolicy: vi.fn().mockResolvedValue({
          ...basePointCfg,
          validationMode: 'MODE_2_AI',
          aiConfidenceThreshold: 80,
          aiRequireReviewOnVeryHigh: true,
        }),
      };

      aiService = {
        evaluateTaskWeight: vi.fn(),
        recordManagerFinalDecision: vi.fn().mockResolvedValue(undefined),
      };

      engine = new PointLedgerEngineService(
        prisma,
        mockClock,
        {} as any,
        targetCalc,
        undefined,
        aiService,
      );
    });

    it('Mode 2 AI: otomatis sah (APPROVED, weightAutoApprovedByAi=true) & tanpa notif atasan bila AI cocok, keyakinan >= 80, dan 0 pemicu', async () => {
      prisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-1',
        userId: 'emp-1',
        workDate: new Date('2026-12-28'),
        morningTiming: TimingStatus.ON_TIME,
        eodTiming: TimingStatus.ON_TIME,
        eodSubmittedAt: fixedNow,
        orgContextSnapshot: { function: CanonicalFunction.Engineering, jobTitle: 'Frontend Developer' },
        user: { id: 'emp-1', fullName: 'Aditya Nugroho' },
        commitments: [
          {
            id: 'cmt-1',
            sequenceNo: 1,
            taskText: 'Membuat halaman filter riwayat transaksi dengan validasi form',
            outcome: CommitmentOutcome.COMPLETED,
            weight: WorkWeight.MEDIUM,
            approvedWeight: null,
            priorityLevel: TaskPriorityLevel.NORMAL,
            isCarryOver: false,
            carryOverDaysCount: 0,
            isOvertimeClaim: false,
            isHolidayWorkClaim: false,
            blockers: [],
          },
        ],
        additionalWorks: [],
      });

      aiService.evaluateTaskWeight.mockResolvedValue({
        ok: true,
        status: AiEvaluationStatus.OK,
        recommendedWeight: WorkWeight.MEDIUM,
        confidence: 91,
        reason: 'Sesuai acuan fitur UI standar divisi Engineering.',
        fromCache: false,
        latencyMs: 320,
        modelName: 'gemini-2.5-flash',
        evaluationId: 'eval-1',
      });

      const res = await engine.processEodSubmissionPoints('rec-1');

      expect(res?.autoApprovedTaskCount).toBe(1);
      expect(res?.pendingTaskCount).toBe(0);
      expect(prisma.commitment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'cmt-1' },
          data: expect.objectContaining({
            weightApprovalStatus: PointApprovalStatus.APPROVED,
            weightAutoApprovedByAi: true,
            aiRecommendedWeight: WorkWeight.MEDIUM,
            aiConfidence: 91,
            aiReviewTriggers: [],
          }),
        }),
      );
      const baseLedgerCall = prisma.pointLedgerEntry.create.mock.calls.find(
        (c: any[]) => c[0].data.idempotencyKey === 'task-base:commitments:cmt-1',
      );
      expect(baseLedgerCall[0].data.status).toBe(PointLedgerStatus.APPROVED);
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('Mode 2 AI: menahan ke atasan saat VERY_HIGH, mismatch AI, keyakinan rendah, atau layanan AI gagal (fallback)', async () => {
      prisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-2',
        userId: 'emp-1',
        workDate: new Date('2026-12-28'),
        morningTiming: TimingStatus.ON_TIME,
        eodTiming: TimingStatus.ON_TIME,
        eodSubmittedAt: fixedNow,
        orgContextSnapshot: { function: CanonicalFunction.Engineering, jobTitle: 'Backend Developer' },
        user: { id: 'emp-1', fullName: 'Budi' },
        commitments: [
          {
            id: 'cmt-vh',
            sequenceNo: 1,
            taskText: 'Migrasi arsitektur database multi-region tanpa downtime',
            outcome: CommitmentOutcome.COMPLETED,
            weight: WorkWeight.VERY_HIGH,
            priorityLevel: TaskPriorityLevel.NORMAL,
            isCarryOver: false,
            carryOverDaysCount: 0,
            blockers: [],
          },
          {
            id: 'cmt-mismatch',
            sequenceNo: 2,
            taskText: 'Merapikan teks label tombol pada modal profil',
            outcome: CommitmentOutcome.COMPLETED,
            weight: WorkWeight.HIGH,
            priorityLevel: TaskPriorityLevel.NORMAL,
            isCarryOver: false,
            carryOverDaysCount: 0,
            blockers: [],
          },
          {
            id: 'cmt-fallback',
            sequenceNo: 3,
            taskText: 'Integrasi webhook notifikasi klien eksternal',
            outcome: CommitmentOutcome.COMPLETED,
            weight: WorkWeight.MEDIUM,
            priorityLevel: TaskPriorityLevel.NORMAL,
            isCarryOver: false,
            carryOverDaysCount: 0,
            blockers: [],
          },
        ],
        additionalWorks: [],
      });

      aiService.evaluateTaskWeight
        .mockResolvedValueOnce({
          ok: true,
          status: AiEvaluationStatus.OK,
          recommendedWeight: WorkWeight.VERY_HIGH,
          confidence: 95,
          reason: 'Migrasi lintas sistem.',
          fromCache: false,
          latencyMs: 250,
          modelName: 'gemini-2.5-flash',
          evaluationId: 'eval-vh',
        })
        .mockResolvedValueOnce({
          ok: true,
          status: AiEvaluationStatus.OK,
          recommendedWeight: WorkWeight.LOW,
          confidence: 65,
          reason: 'Perubahan teks kecil.',
          fromCache: false,
          latencyMs: 210,
          modelName: 'gemini-2.5-flash',
          evaluationId: 'eval-mm',
        })
        .mockResolvedValueOnce({
          ok: false,
          status: AiEvaluationStatus.FALLBACK_TIMEOUT,
          message: 'Timeout',
          fromCache: false,
          latencyMs: 8000,
        });

      const res = await engine.processEodSubmissionPoints('rec-2');
      expect(res?.autoApprovedTaskCount).toBe(0);
      expect(res?.pendingTaskCount).toBe(3);

      const updates = prisma.commitment.update.mock.calls.map((c: any[]) => ({
        id: c[0].where.id,
        triggers: c[0].data.aiReviewTriggers,
        auto: c[0].data.weightAutoApprovedByAi,
      }));
      expect(updates).toEqual([
        { id: 'cmt-vh', triggers: ['VERY_HIGH_REQUIRED'], auto: false },
        { id: 'cmt-mismatch', triggers: ['AI_WEIGHT_MISMATCH', 'AI_LOW_CONFIDENCE'], auto: false },
        { id: 'cmt-fallback', triggers: ['AI_FALLBACK'], auto: false },
      ]);
      expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    });

    it('Mode 2 AI: bobot cocok sah otomatis, tetapi klaim Kerja Tanggal Merah (+5) tetap PENDING untuk atasan', async () => {
      prisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-hol',
        userId: 'emp-1',
        workDate: new Date('2026-12-28'),
        morningTiming: TimingStatus.ON_TIME,
        eodTiming: TimingStatus.ON_TIME,
        eodSubmittedAt: fixedNow,
        orgContextSnapshot: { function: CanonicalFunction.Engineering, jobTitle: 'Dev' },
        user: { id: 'emp-1', fullName: 'Adit' },
        commitments: [
          {
            id: 'cmt-hol',
            sequenceNo: 1,
            taskText: 'Pengecekan pemulihan layanan pada tanggal merah',
            outcome: CommitmentOutcome.COMPLETED,
            weight: WorkWeight.MEDIUM,
            priorityLevel: TaskPriorityLevel.NORMAL,
            isCarryOver: false,
            carryOverDaysCount: 0,
            isHolidayWorkClaim: true,
            holidayWorkNote: 'Diminta siaga libur nasional',
            blockers: [],
          },
        ],
        additionalWorks: [],
      });

      aiService.evaluateTaskWeight.mockResolvedValue({
        ok: true,
        status: AiEvaluationStatus.OK,
        recommendedWeight: WorkWeight.MEDIUM,
        confidence: 88,
        reason: 'Tugas pemulihan standar.',
        fromCache: false,
        latencyMs: 200,
        modelName: 'gemini-2.5-flash',
        evaluationId: 'eval-hol',
      });

      const res = await engine.processEodSubmissionPoints('rec-hol');
      expect(res?.autoApprovedTaskCount).toBe(1);
      expect(res?.pendingTaskCount).toBe(0);
      expect(res?.pendingTimeClaimCount).toBe(1);

      const baseEntry = prisma.pointLedgerEntry.create.mock.calls.find(
        (c: any[]) => c[0].data.idempotencyKey === 'task-base:commitments:cmt-hol',
      );
      const holEntry = prisma.pointLedgerEntry.create.mock.calls.find(
        (c: any[]) => c[0].data.idempotencyKey === 'task-holiday:commitments:cmt-hol',
      );
      expect(baseEntry[0].data.status).toBe(PointLedgerStatus.APPROVED);
      expect(holEntry[0].data.status).toBe(PointLedgerStatus.PENDING_MANAGER_REVIEW);
      expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    });

    it('Mode 2 AI: tugas Carry-Over dengan bobot sudah disahkan sebelumnya (K-03A) tidak memanggil AI ulang', async () => {
      prisma.commitment.findFirst.mockResolvedValue({
        id: 'cmt-prev',
        weight: WorkWeight.HIGH,
        approvedWeight: WorkWeight.HIGH,
      });
      prisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-co',
        userId: 'emp-1',
        workDate: new Date('2026-12-28'),
        morningTiming: TimingStatus.ON_TIME,
        eodTiming: TimingStatus.ON_TIME,
        eodSubmittedAt: fixedNow,
        orgContextSnapshot: { function: CanonicalFunction.Engineering, jobTitle: 'Dev' },
        user: { id: 'emp-1', fullName: 'Adit' },
        commitments: [
          {
            id: 'cmt-co',
            chainRootId: 'chain-1',
            sequenceNo: 1,
            taskText: 'Lanjutan integrasi modul pembayaran',
            outcome: CommitmentOutcome.COMPLETED,
            weight: WorkWeight.HIGH,
            priorityLevel: TaskPriorityLevel.NORMAL,
            isCarryOver: true,
            carryOverDaysCount: 1,
            blockers: [],
          },
        ],
        additionalWorks: [],
      });

      const res = await engine.processEodSubmissionPoints('rec-co');
      expect(aiService.evaluateTaskWeight).not.toHaveBeenCalled();
      expect(res?.autoApprovedTaskCount).toBe(1);
      expect(res?.pendingTaskCount).toBe(0);
    });

    it('Mode 1 Shadow AI: memanggil AI diam-diam tetapi TIDAK pernah meloloskan otomatis (tetap PENDING_MANAGER_REVIEW)', async () => {
      targetCalc.resolvePointPolicy.mockResolvedValue({
        ...basePointCfg,
        validationMode: 'MODE_1_SHADOW_AI',
        aiConfidenceThreshold: 80,
      });
      prisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-sh',
        userId: 'emp-1',
        workDate: new Date('2026-12-28'),
        morningTiming: TimingStatus.ON_TIME,
        eodTiming: TimingStatus.ON_TIME,
        eodSubmittedAt: fixedNow,
        orgContextSnapshot: { function: CanonicalFunction.Engineering, jobTitle: 'Dev' },
        user: { id: 'emp-1', fullName: 'Adit' },
        commitments: [
          {
            id: 'cmt-sh',
            sequenceNo: 1,
            taskText: 'Pembuatan endpoint daftar laporan',
            outcome: CommitmentOutcome.COMPLETED,
            weight: WorkWeight.MEDIUM,
            priorityLevel: TaskPriorityLevel.NORMAL,
            isCarryOver: false,
            carryOverDaysCount: 0,
            blockers: [],
          },
        ],
        additionalWorks: [],
      });
      aiService.evaluateTaskWeight.mockResolvedValue({
        ok: true,
        status: AiEvaluationStatus.OK,
        recommendedWeight: WorkWeight.MEDIUM,
        confidence: 96,
        reason: 'Cocok.',
        fromCache: false,
        latencyMs: 180,
        modelName: 'gemini-2.5-flash',
        evaluationId: 'eval-sh',
      });

      const res = await engine.processEodSubmissionPoints('rec-sh');
      expect(aiService.evaluateTaskWeight).toHaveBeenCalledTimes(1);
      expect(res?.autoApprovedTaskCount).toBe(0);
      expect(res?.pendingTaskCount).toBe(1);
      const baseEntry = prisma.pointLedgerEntry.create.mock.calls.find(
        (c: any[]) => c[0].data.idempotencyKey === 'task-base:commitments:cmt-sh',
      );
      expect(baseEntry[0].data.status).toBe(PointLedgerStatus.PENDING_MANAGER_REVIEW);
    });
  });

  describe('PointReviewsService — Shadow Mode Bias Protection & Feedback Loop', () => {
    it('menyembunyikan seluruh kolom AI pada MODE_1_SHADOW_AI agar atasan menilai tanpa bias (Keputusan #2)', async () => {
      const prisma: any = {
        organizationalAssignment: {
          findFirst: vi.fn().mockResolvedValue({
            role: CanonicalRole.HEAD,
            function: CanonicalFunction.Engineering,
          }),
          findMany: vi.fn().mockResolvedValue([{ userId: 'emp-1' }]),
        },
        temporaryReviewerAssignment: { findMany: vi.fn().mockResolvedValue([]) },
        dailyAccountabilityRecord: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: 'rec-1',
              userId: 'emp-1',
              workDate: new Date('2026-12-28'),
              eodSubmittedAt: fixedNow,
              orgContextSnapshot: { function: CanonicalFunction.Engineering, jobTitle: 'Dev' },
              user: { id: 'emp-1', fullName: 'Adit', email: 'adit@dutamedia.com' },
              commitments: [
                {
                  id: 'cmt-1',
                  sequenceNo: 1,
                  taskText: 'Perbaikan tampilan form',
                  outcome: CommitmentOutcome.COMPLETED,
                  weight: WorkWeight.MEDIUM,
                  weightApprovalStatus: PointApprovalStatus.PENDING,
                  aiRecommendedWeight: WorkWeight.LOW,
                  aiConfidence: 92,
                  aiReason: 'Rahasia di Shadow Mode',
                  aiReviewTriggers: ['AI_WEIGHT_MISMATCH'],
                  evidences: [],
                  blockers: [],
                },
              ],
              additionalWorks: [],
              overtimeReports: [],
            },
          ]),
        },
        pointLedgerEntry: { findMany: vi.fn().mockResolvedValue([]) },
      };
      const engine: any = {
        resolvePointPolicy: vi.fn().mockResolvedValue({
          ...basePointCfg,
          validationMode: 'MODE_1_SHADOW_AI',
        }),
      };
      const aiService: any = {
        getRuntimeStatusSummary: vi.fn().mockResolvedValue({
          configured: true,
          isEnabled: true,
          isCircuitOpen: false,
          circuitOpenUntil: null,
          needsRekey: false,
          lastTestStatus: 'PASSED',
          activeValidationMode: 'MODE_1_SHADOW_AI',
          aiSuggestEnabled: false,
        }),
      };

      const svc = new PointReviewsService(prisma, mockClock, engine, aiService);
      const res = await svc.getPendingDailyReviewCards('head-1');

      expect(res.validationMode).toBe('MODE_1_SHADOW_AI');
      expect(res.cards).toHaveLength(1);
      const item = res.cards[0].items[0];
      expect(item.aiRecommendedWeight).toBeNull();
      expect(item.aiConfidence).toBeNull();
      expect(item.aiReason).toBeNull();
      expect(item.aiReviewTriggers).toEqual([]);
    });

    it('menampilkan saran AI, alasan terjemahan, dan banner aiFallbackActive pada MODE_2_AI saat circuit breaker terbuka', async () => {
      const prisma: any = {
        organizationalAssignment: {
          findFirst: vi.fn().mockResolvedValue({
            role: CanonicalRole.HEAD,
            function: CanonicalFunction.Engineering,
          }),
          findMany: vi.fn().mockResolvedValue([{ userId: 'emp-1' }]),
        },
        temporaryReviewerAssignment: { findMany: vi.fn().mockResolvedValue([]) },
        dailyAccountabilityRecord: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: 'rec-2',
              userId: 'emp-1',
              workDate: new Date('2026-12-28'),
              eodSubmittedAt: fixedNow,
              orgContextSnapshot: { function: CanonicalFunction.Engineering, jobTitle: 'Dev' },
              user: { id: 'emp-1', fullName: 'Adit', email: 'adit@dutamedia.com' },
              commitments: [
                {
                  id: 'cmt-2',
                  sequenceNo: 1,
                  taskText: 'Perbaikan tampilan form',
                  outcome: CommitmentOutcome.COMPLETED,
                  weight: WorkWeight.HIGH,
                  weightApprovalStatus: PointApprovalStatus.PENDING,
                  aiRecommendedWeight: WorkWeight.MEDIUM,
                  aiConfidence: 87,
                  aiReason: 'Sesuai contoh perbaikan UI standar.',
                  aiReviewTriggers: ['AI_WEIGHT_MISMATCH'],
                  evidences: [],
                  blockers: [],
                },
              ],
              additionalWorks: [],
              overtimeReports: [],
            },
          ]),
        },
        pointLedgerEntry: { findMany: vi.fn().mockResolvedValue([]) },
      };
      const engine: any = {
        resolvePointPolicy: vi.fn().mockResolvedValue({
          ...basePointCfg,
          validationMode: 'MODE_2_AI',
        }),
      };
      const aiService: any = {
        getRuntimeStatusSummary: vi.fn().mockResolvedValue({
          configured: true,
          isEnabled: true,
          isCircuitOpen: true,
          circuitOpenUntil: '2026-12-28T09:10:00Z',
          needsRekey: false,
          lastTestStatus: 'PASSED',
          activeValidationMode: 'MODE_2_AI',
          aiSuggestEnabled: false,
        }),
      };

      const svc = new PointReviewsService(prisma, mockClock, engine, aiService);
      const res = await svc.getPendingDailyReviewCards('head-1');

      expect(res.validationMode).toBe('MODE_2_AI');
      expect(res.aiFallbackActive).toBe(true);
      expect(res.cards[0].items[0].aiRecommendedWeight).toBe(WorkWeight.MEDIUM);
      expect(res.cards[0].items[0].reviewReasons).toContain(
        'Bobot pilihan karyawan berbeda dari saran pembanding AI',
      );
    });

    it('menampilkan alasan khusus laporan lembur pada MODE_2_AI tanpa label Mode Manual Atasan', async () => {
      const prisma: any = {
        organizationalAssignment: {
          findFirst: vi.fn().mockResolvedValue({
            role: CanonicalRole.HEAD,
            function: CanonicalFunction.Engineering,
          }),
          findMany: vi.fn().mockResolvedValue([{ userId: 'emp-1' }]),
        },
        temporaryReviewerAssignment: { findMany: vi.fn().mockResolvedValue([]) },
        dailyAccountabilityRecord: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: 'rec-ot-mode2',
              userId: 'emp-1',
              workDate: new Date('2026-12-29'),
              eodSubmittedAt: fixedNow,
              orgContextSnapshot: { function: CanonicalFunction.Engineering, jobTitle: 'Dev' },
              user: { id: 'emp-1', fullName: 'Adit', email: 'adit@dutamedia.com' },
              commitments: [],
              additionalWorks: [],
              overtimeReports: [
                {
                  id: 'ot-1',
                  workDate: new Date('2026-12-29'),
                  reportType: 'NEW_TASK',
                  taskText: 'Perbaikan tombol unduh laporan di layar ponsel',
                  outcome: CommitmentOutcome.COMPLETED,
                  weight: WorkWeight.LOW,
                  weightApprovalStatus: PointApprovalStatus.PENDING,
                  overtimeApprovalStatus: PointApprovalStatus.PENDING,
                  overtimeNote: 'Mendesak',
                  isOvertimeClaim: true,
                  aiRecommendedWeight: WorkWeight.LOW,
                  aiConfidence: 95,
                  aiReason: 'Perbaikan tampilan ringan.',
                  aiReviewTriggers: [],
                  evidences: [],
                  blockers: [],
                  startTime: '18:30',
                  endTime: '19:45',
                  durationMinutes: 75,
                },
              ],
            },
          ]),
        },
        pointLedgerEntry: { findMany: vi.fn().mockResolvedValue([]) },
      };
      const engine: any = {
        resolvePointPolicy: vi.fn().mockResolvedValue({
          ...basePointCfg,
          validationMode: 'MODE_2_AI',
        }),
      };
      const aiService: any = {
        getRuntimeStatusSummary: vi.fn().mockResolvedValue({
          configured: true,
          isEnabled: true,
          isCircuitOpen: false,
          circuitOpenUntil: null,
          needsRekey: false,
          lastTestStatus: 'PASSED',
          activeValidationMode: 'MODE_2_AI',
          aiSuggestEnabled: true,
        }),
      };

      const svc = new PointReviewsService(prisma, mockClock, engine, aiService);
      const res = await svc.getPendingDailyReviewCards('head-1');

      expect(res.cards[0].items[0].reviewReasons).toContain(
        'Kesesuaian bobot laporan lembur (selalu diperiksa atasan)',
      );
      expect(res.cards[0].items[0].reviewReasons.join(' ')).not.toContain('Mode Manual Atasan');
    });
  });

  describe('TeamPointsRecapService — Feedback Loop & Save Example pada Revisi Pasca-Persetujuan', () => {
    it('merekam keputusan final ke statistik AI dan menyimpan ke Daftar Contoh Acuan Divisi saat saveAsDivisionExample=true', async () => {
      const prisma: any = {
        organizationalAssignment: {
          findFirst: vi
            .fn()
            .mockResolvedValueOnce({ role: CanonicalRole.HEAD, function: CanonicalFunction.Engineering })
            .mockResolvedValueOnce({
              role: CanonicalRole.EMPLOYEE,
              function: CanonicalFunction.Engineering,
              jobTitle: 'Frontend Developer',
              user: { id: 'emp-1', fullName: 'Adit' },
            }),
          findMany: vi.fn().mockResolvedValue([{ userId: 'emp-1' }]),
        },
        projectAuthorityMapping: { findMany: vi.fn().mockResolvedValue([]) },
        temporaryReviewerAssignment: { findMany: vi.fn().mockResolvedValue([]) },
        monthlyPointClosing: { count: vi.fn().mockResolvedValue(0) },
        commitment: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'cmt-1',
            taskText: 'Integrasi modul notifikasi real-time',
            dailyRecord: { userId: 'emp-1', workDate: new Date('2026-12-28'), orgContextSnapshot: {} },
          }),
        },
        workWeightExample: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: 'ex-new-1' }),
        },
        auditLog: { create: vi.fn().mockResolvedValue({}) },
        notification: { create: vi.fn().mockResolvedValue({}) },
      };
      const targetCalc: any = {
        resolvePointPolicy: vi.fn().mockResolvedValue(basePointCfg),
      };
      const engine: any = {
        reconcilePostApprovalTaskRevision: vi.fn().mockResolvedValue({
          beforeNet: 20,
          afterNet: 10,
          netDelta: -10,
        }),
      };
      const aiService: any = {
        recordManagerFinalDecision: vi.fn().mockResolvedValue(undefined),
      };

      const svc = new TeamPointsRecapService(
        prisma,
        mockClock,
        targetCalc,
        engine,
        {} as any,
        aiService,
      );

      const res: any = await svc.createManualPointAdjustment('head-1', {
        targetUserId: 'emp-1',
        adjustmentMode: 'TASK_WEIGHT_OR_CLAIM_REVISION',
        sourceEntityType: 'commitments',
        sourceEntityId: 'cmt-1',
        revisedWeight: WorkWeight.MEDIUM,
        saveAsDivisionExample: true,
        reasonNote: 'Hasil pengecekan ulang menunjukkan skala tugas setara Medium.',
      });

      expect(aiService.recordManagerFinalDecision).toHaveBeenCalledWith({
        entityType: 'commitments',
        entityId: 'cmt-1',
        managerFinalWeight: WorkWeight.MEDIUM,
      });
      expect(prisma.workWeightExample.create).toHaveBeenCalledTimes(1);
      expect(res.savedExampleId).toBe('ex-new-1');
    });
  });

  describe('MyPointsService — Transparansi Status AI tanpa N+1', () => {
    it('melampirkan aiStatusLabel dan aiPendingReasons melalui 1 batch lookup ringan', async () => {
      const prisma: any = {
        companyHoliday: { findMany: vi.fn().mockResolvedValue([]) },
        monthlyPointClosing: { findUnique: vi.fn().mockResolvedValue(null) },
        pointDispute: { findMany: vi.fn().mockResolvedValue([]) },
        pointLedgerEntry: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: 'le-1',
              userId: 'emp-1',
              workDate: new Date('2026-12-28'),
              periodMonth: '2026-12',
              sourceType: PointSourceType.OUTPUT_BASE,
              sourceEntityType: 'commitments',
              sourceEntityId: 'cmt-auto',
              pointsDelta: 10,
              status: PointLedgerStatus.APPROVED,
              reasonCategory: 'OUTPUT_COMPLETED',
              reasonNote: 'Sah Otomatis',
              approvedAt: fixedNow,
              createdAt: fixedNow,
            },
            {
              id: 'le-2',
              userId: 'emp-1',
              workDate: new Date('2026-12-28'),
              periodMonth: '2026-12',
              sourceType: PointSourceType.OUTPUT_BASE,
              sourceEntityType: 'commitments',
              sourceEntityId: 'cmt-pending',
              pointsDelta: 30,
              status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
              reasonCategory: 'OUTPUT_COMPLETED',
              reasonNote: 'Menunggu',
              approvedAt: null,
              createdAt: fixedNow,
            },
          ]),
        },
        commitment: {
          findMany: vi.fn().mockResolvedValue([
            { id: 'cmt-auto', weightAutoApprovedByAi: true, aiReviewTriggers: [] },
            { id: 'cmt-pending', weightAutoApprovedByAi: false, aiReviewTriggers: ['VERY_HIGH_REQUIRED'] },
          ]),
        },
        additionalWork: { findMany: vi.fn().mockResolvedValue([]) },
      };
      const targetCalc: any = {
        resolvePointPolicy: vi.fn().mockResolvedValue(basePointCfg),
        calculateMonthlyTarget: vi.fn().mockResolvedValue({
          targetTierSummary: 'Staf (500)',
          totalCalendarWorkdaysInMonth: 22,
          holidayCountInMonth: 1,
          leaveDaysCount: 0,
          exemptionDaysCount: 0,
          activeWorkdays: 21,
          monthlyTargetPoints: 500,
          isExempt: false,
        }),
        countWorkdaysAfter: vi.fn().mockReturnValue(0),
        calculateAchievementPercent: vi.fn().mockReturnValue(2),
        classifyPerformanceCategory: vi.fn().mockReturnValue('Di Bawah Standar'),
        countBlockedImpactForUsersInMonth: vi.fn().mockResolvedValue(new Map()),
      };

      const svc = new MyPointsService(prisma, mockClock, targetCalc, {} as any);
      const report = await svc.getMyPointReport('emp-1', '2026-12');

      expect(prisma.commitment.findMany).toHaveBeenCalledTimes(1);
      expect(report.transactions[0].weightAutoApprovedByAi).toBe(true);
      expect(report.transactions[0].aiStatusLabel).toBe('Sah Otomatis — Sesuai Acuan');
      expect(report.transactions[1].aiStatusLabel).toBe('Menunggu Pemeriksaan Atasan');
      expect(report.transactions[1].aiPendingReasons).toContain(
        'Bobot Very High wajib diperiksa atasan',
      );
    });
  });

  describe('PointDailySchedulerService — Retensi Log Evaluasi AI 90 Hari', () => {
    it('menghapus aiWeightEvaluation lebih lama dari 90 hari pada cron 00:15 WIB', async () => {
      const prisma: any = {
        companyHoliday: { findMany: vi.fn().mockResolvedValue([]) },
        blockerTicket: { findMany: vi.fn().mockResolvedValue([]) },
        user: { findMany: vi.fn().mockResolvedValue([]) },
        dailyAccountabilityRecord: { findMany: vi.fn().mockResolvedValue([]) },
        monthlyPointClosing: { count: vi.fn().mockResolvedValue(0) },
        aiWeightEvaluation: {
          deleteMany: vi.fn().mockResolvedValue({ count: 14 }),
        },
      };
      const targetCalc: any = {
        resolvePointPolicy: vi.fn().mockResolvedValue(basePointCfg),
        getNthWorkdayOfMonth: vi.fn().mockReturnValue('2027-01-05'),
      };
      const engine: any = {
        isBeforeEffectiveStartDate: vi.fn().mockReturnValue(false),
        evaluateOverdueInternalPauses: vi.fn().mockResolvedValue(0),
      };

      const policyService: any = {
        getActivePolicy: vi.fn().mockResolvedValue({
          configurationValues: CANONICAL_POLICY_FALLBACKS.BLOCKER_SLA,
        }),
      };

      const scheduler = new PointDailySchedulerService(
        prisma,
        mockClock,
        policyService,
        targetCalc,
        engine,
      );

      const summary = await scheduler.runDailyMaintenanceJob(fixedNow);
      expect(prisma.aiWeightEvaluation.deleteMany).toHaveBeenCalledTimes(1);
      expect(summary.aiEvaluationsPurged).toBe(14);
    });
  });
});
