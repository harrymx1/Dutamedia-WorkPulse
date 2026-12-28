import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  CanonicalFunction,
  CanonicalRole,
  CommitmentOutcome,
  IntegrityAlertStatus,
  IntegrityAlertType,
  PointApprovalStatus,
  PointDisputeStatus,
  PointLedgerStatus,
  PointSourceType,
  PolicyCategory,
  TaskPriorityLevel,
  WorkWeight,
} from '@prisma/client';
import { PointReviewsService } from './point-reviews.service';
import { CANONICAL_POLICY_FALLBACKS } from '../../policy/policy.constants';

describe('PointReviewsService (Fase 3.4 — Pemeriksaan Poin Tim)', () => {
  let prismaMock: any;
  let clockMock: any;
  let engineMock: any;
  let service: PointReviewsService;

  beforeEach(() => {
    const notifications: any[] = [];
    const auditLogs: any[] = [];
    const createdExamples: any[] = [];

    prismaMock = {
      _notifications: notifications,
      _auditLogs: auditLogs,
      _createdExamples: createdExamples,
      organizationalAssignment: {
        findFirst: vi.fn().mockResolvedValue({
          role: CanonicalRole.HEAD,
          function: CanonicalFunction.Engineering,
        }),
        findMany: vi.fn().mockResolvedValue([{ userId: 'emp-1' }]),
      },
      temporaryReviewerAssignment: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      dailyAccountabilityRecord: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
      },
      commitment: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
      },
      additionalWork: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
      },
      pointLedgerEntry: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockImplementation(async ({ where, data }: any) => ({ id: where.id, ...data })),
      },
      workWeightExample: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          const row = { id: `ex-${createdExamples.length + 1}`, ...data };
          createdExamples.push(row);
          return row;
        }),
      },
      pointIntegrityAlert: {
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
        update: vi.fn().mockImplementation(async ({ where, data }: any) => ({ id: where.id, ...data })),
      },
      pointDispute: {
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
        update: vi.fn().mockImplementation(async ({ where, data }: any) => ({ id: where.id, ...data })),
      },
      auditLog: {
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          auditLogs.push(data);
          return { id: `audit-${auditLogs.length}`, ...data };
        }),
      },
      notification: {
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          notifications.push(data);
          return { id: `notif-${notifications.length}`, ...data };
        }),
      },
    };

    clockMock = {
      now: vi.fn().mockReturnValue(new Date('2026-12-17T11:00:00.000Z')),
      todayString: vi.fn().mockReturnValue('2026-12-17'),
    };

    engineMock = {
      resolvePointPolicy: vi.fn().mockResolvedValue(CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM]),
      settleTaskReviewDecision: vi.fn().mockResolvedValue({
        entityType: 'commitments',
        entityId: 'c-1',
        finalWeight: WorkWeight.MEDIUM,
      }),
      recordLedgerEntryIdempotent: vi.fn().mockResolvedValue({ id: 'le-new' }),
      reverseLedgerEntrySafely: vi.fn().mockResolvedValue({ id: 'le-rev' }),
    };

    service = new PointReviewsService(prismaMock, clockMock, engineMock);
  });

  it('mengelompokkan 1 kartu per karyawan (K-01), menampilkan peringatan Lembur Berulang Carry-Over (K-03C) dan penanda K-07', async () => {
    prismaMock.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-1',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        eodSubmittedAt: new Date('2026-12-17T10:30:00.000Z'),
        orgContextSnapshot: {
          jobTitle: 'Backend Developer',
          function: CanonicalFunction.Engineering,
          commitmentMeta: {
            1: { resolvingBlockerId: 'blk-1' },
          },
        },
        user: { id: 'emp-1', fullName: 'Budi Santoso', email: 'budi@dutamedia.com' },
        commitments: [
          {
            id: 'c-day2',
            sequenceNo: 1,
            taskText: 'Perbaiki antrean pembayaran',
            outcome: CommitmentOutcome.COMPLETED,
            isCarryOver: true,
            carryOverDaysCount: 1,
            chainRootId: 'c-root-1',
            weight: WorkWeight.HIGH,
            approvedWeight: null,
            weightApprovalStatus: PointApprovalStatus.PENDING,
            priorityLevel: TaskPriorityLevel.HIGH,
            isOvertimeClaim: true,
            overtimeNote: 'Lanjut deploy malam',
            overtimeApprovalStatus: PointApprovalStatus.PENDING,
            isHolidayWorkClaim: false,
            holidayApprovalStatus: null,
            evidences: [],
            blockers: [{ id: 'blk-1', status: 'CLOSED', severity: 'HIGH', description: 'API macet' }],
          },
        ],
        additionalWorks: [],
      },
    ]);

    // Ada klaim lembur hari sebelumnya pada chainRootId yang sama -> memicu K-03C
    prismaMock.commitment.findMany.mockResolvedValue([
      {
        id: 'c-day1',
        chainRootId: 'c-root-1',
        dailyRecord: { workDate: new Date('2026-12-16') },
      },
    ]);

    prismaMock.pointLedgerEntry.findMany.mockResolvedValue([
      { sourceEntityId: 'c-day2', sourceType: PointSourceType.OUTPUT_BASE, pointsDelta: 20, status: PointLedgerStatus.PENDING_MANAGER_REVIEW },
      { sourceEntityId: 'c-day2', sourceType: PointSourceType.PRIORITY_BONUS, pointsDelta: 10, status: PointLedgerStatus.PENDING_MANAGER_REVIEW },
      { sourceEntityId: 'c-day2', sourceType: PointSourceType.OVERTIME_BONUS, pointsDelta: 5, status: PointLedgerStatus.PENDING_MANAGER_REVIEW },
    ]);

    const res = await service.getPendingDailyReviewCards('head-eng');
    expect(res.totalCards).toBe(1);
    expect(res.cards[0].hasAnyRecurringOvertimeWarning).toBe(true);
    expect(res.cards[0].items[0].hasRecurringOvertimeWarning).toBe(true);
    expect(res.cards[0].items[0].hasLinkedBlocker).toBe(true);
    expect(res.cards[0].items[0].estimatedPoints).toEqual({
      base: 20,
      priority: 10,
      timeBonus: 5,
    });

    // Pastikan komitmen yang hanya terhambat Blocker (tanpa resolvingBlockerId) tidak menampilkan banner K-07
    prismaMock.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-hinder-only',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        eodSubmittedAt: new Date('2026-12-17T10:30:00.000Z'),
        orgContextSnapshot: {
          jobTitle: 'Backend Developer',
          function: CanonicalFunction.Engineering,
          commitmentMeta: {
            1: { linkedBlockerId: 'blk-1', resolvingBlockerId: null },
          },
        },
        user: { id: 'emp-1', fullName: 'Budi Santoso', email: 'budi@dutamedia.com' },
        commitments: [
          {
            id: 'c-hinder-only',
            sequenceNo: 1,
            taskText: 'Tugas terhambat API',
            outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
            isCarryOver: false,
            carryOverDaysCount: 0,
            chainRootId: 'c-hinder-only',
            weight: WorkWeight.MEDIUM,
            approvedWeight: null,
            weightApprovalStatus: PointApprovalStatus.PENDING,
            priorityLevel: TaskPriorityLevel.NORMAL,
            isOvertimeClaim: false,
            isHolidayWorkClaim: false,
            evidences: [],
            blockers: [{ id: 'blk-1', status: 'OPEN', severity: 'HIGH', description: 'API macet' }],
          },
        ],
        additionalWorks: [],
      },
    ]);
    prismaMock.commitment.findMany.mockResolvedValue([]);
    prismaMock.pointLedgerEntry.findMany.mockResolvedValue([]);
    const hinderRes = await service.getPendingDailyReviewCards('head-eng');
    expect(hinderRes.cards[0].items[0].hasLinkedBlocker).toBe(false);
  });

  it('menolak upaya atasan menyetujui pengajuan poin miliknya sendiri (anti-self-review 403)', async () => {
    prismaMock.commitment.findUnique.mockResolvedValue({
      id: 'c-self',
      taskText: 'Tugas pribadi Head',
      dailyRecord: {
        id: 'rec-self',
        userId: 'head-eng',
        orgContextSnapshot: { function: CanonicalFunction.Engineering },
      },
    });

    await expect(
      service.submitTaskDecision('head-eng', 'commitments', 'c-self', {
        weightDecision: 'APPROVE',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('menyimpan revisi bobot, menambahkan contoh ke daftar divisi jika dicentang, dan menolak klaim lembur secara terpisah (K-02)', async () => {
    prismaMock.commitment.findUnique.mockResolvedValue({
      id: 'c-1',
      taskText: 'Perbarui validasi formulir login',
      weight: WorkWeight.HIGH,
      weightApprovalStatus: PointApprovalStatus.PENDING,
      overtimeApprovalStatus: PointApprovalStatus.PENDING,
      holidayApprovalStatus: null,
      dailyRecord: {
        id: 'rec-1',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        orgContextSnapshot: {
          jobTitle: 'Backend Developer',
          function: CanonicalFunction.Engineering,
        },
        user: { id: 'emp-1', fullName: 'Budi Santoso' },
      },
    });

    const res = await service.submitTaskDecision('head-eng', 'commitments', 'c-1', {
      weightDecision: 'REVISE',
      revisedWeight: WorkWeight.MEDIUM,
      weightReviewNote: 'Cakupan perubahan hanya 1 form sehingga setara Medium',
      saveAsDivisionExample: true,
      timeBonusDecision: 'REJECT',
      timeBonusReviewNote: 'Dikerjakan di dalam jam kantor reguler',
    });

    expect(engineMock.settleTaskReviewDecision).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'commitments',
        entityId: 'c-1',
        weightDecision: 'REVISE',
        revisedWeight: WorkWeight.MEDIUM,
        timeBonusDecision: 'REJECT',
      }),
    );
    expect(res.savedExampleId).toBe('ex-1');
    expect(prismaMock._createdExamples).toHaveLength(1);
    expect(prismaMock._createdExamples[0].weight).toBe(WorkWeight.MEDIUM);
    expect(prismaMock._notifications).toHaveLength(1);
    expect(prismaMock._notifications[0].recipientUserId).toBe('emp-1');
  });

  it('mendukung tombol Setujui Sekaligus Pengajuan Hari Ini untuk 1 kartu harian', async () => {
    prismaMock.dailyAccountabilityRecord.findUnique.mockResolvedValue({
      id: 'rec-1',
      userId: 'emp-1',
      workDate: new Date('2026-12-17'),
      user: { id: 'emp-1', fullName: 'Budi Santoso' },
      commitments: [
        {
          id: 'c-1',
          weightApprovalStatus: PointApprovalStatus.PENDING,
          overtimeApprovalStatus: PointApprovalStatus.PENDING,
          holidayApprovalStatus: null,
        },
      ],
      additionalWorks: [
        {
          id: 'aw-1',
          weightApprovalStatus: PointApprovalStatus.PENDING,
          overtimeApprovalStatus: null,
          holidayApprovalStatus: null,
        },
      ],
    });

    const res = await service.approveAllForDailyRecord('head-eng', 'rec-1');
    expect(res.approvedWeightCount).toBe(2);
    expect(res.approvedTimeClaimCount).toBe(1);
    expect(engineMock.settleTaskReviewDecision).toHaveBeenCalledTimes(2);
  });

  it('memproses alur Sorotan Integritas: Head mengusulkan -50 (PENDING_DIRECTOR_50) dan Direktur menyetujui final -50', async () => {
    prismaMock.pointIntegrityAlert.findUnique.mockResolvedValue({
      id: 'al-1',
      subjectUserId: 'emp-1',
      alertType: IntegrityAlertType.HIDDEN_RISK,
      status: IntegrityAlertStatus.OPEN,
      workDate: new Date('2026-12-17'),
      summaryTitle: 'Indikasi Risiko Disembunyikan pada tugas integrasi',
      relatedEntityType: 'commitments',
      relatedEntityId: 'c-1',
      subjectUser: {
        id: 'emp-1',
        fullName: 'Budi Santoso',
        orgAssignments: [{ function: CanonicalFunction.Engineering }],
      },
    });

    // Mock daftar Direktur aktif untuk notifikasi
    prismaMock.organizationalAssignment.findMany.mockImplementation(async ({ where }: any) => {
      if (where?.role === CanonicalRole.CEO_MANAGEMENT) return [{ userId: 'ceo-1' }];
      return [{ userId: 'emp-1' }];
    });

    // 1. Head mengajukan -50 ke Direktur
    const proposeRes = await service.resolveIntegrityAlert('head-eng', 'al-1', {
      action: 'PROPOSE_HIDDEN_RISK_50',
      reviewNote: 'Kendala disembunyikan 3 hari hingga tenggat rilis klien terlewat.',
    });
    expect(proposeRes.alert.status).toBe(IntegrityAlertStatus.PENDING_DIRECTOR_50);
    expect(engineMock.recordLedgerEntryIdempotent).toHaveBeenCalledWith(
      prismaMock,
      expect.objectContaining({
        pointsDelta: -50,
        status: PointLedgerStatus.PENDING_DIRECTOR_APPROVAL,
      }),
    );
    expect(
      prismaMock._notifications.some(
        (n: any) => n.recipientUserId === 'ceo-1' && n.triggerType === 'POINT_DIRECTOR_PENALTY_PROPOSED',
      ),
    ).toBe(true);

    // 2. Non-Direktur (Head) ditolak mengakses antrean keputusan Direktur
    await expect(service.getDirectorApprovalQueue('head-eng')).rejects.toMatchObject({
      status: 403,
    });

    // 3. Direktur menyetujui final -50
    prismaMock.organizationalAssignment.findFirst.mockResolvedValue({
      role: CanonicalRole.CEO_MANAGEMENT,
      function: CanonicalFunction.Management,
    });
    prismaMock.pointIntegrityAlert.findUnique.mockResolvedValue({
      id: 'al-1',
      subjectUserId: 'emp-1',
      reviewedByUserId: 'head-eng',
      status: IntegrityAlertStatus.PENDING_DIRECTOR_50,
      workDate: new Date('2026-12-17'),
      summaryTitle: 'Indikasi Risiko Disembunyikan pada tugas integrasi',
      subjectUser: { id: 'emp-1', fullName: 'Budi Santoso' },
    });
    prismaMock.pointLedgerEntry.findUnique.mockResolvedValue({
      id: 'le-50-pending',
      pointsDelta: -50,
      status: PointLedgerStatus.PENDING_DIRECTOR_APPROVAL,
    });

    const dirRes = await service.submitDirectorAlertDecision('ceo-1', 'al-1', {
      decision: 'APPROVE_50',
      directorNote: 'Terkonfirmasi merugikan jadwal klien, usulan -50 disetujui.',
    });
    expect(dirRes.alert.status).toBe(IntegrityAlertStatus.PENALIZED_50);
    expect(dirRes.finalPenalty).toBe(-50);
    expect(prismaMock.pointLedgerEntry.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'le-50-pending' },
        data: expect.objectContaining({ status: PointLedgerStatus.APPROVED, pointsDelta: -50 }),
      }),
    );
  });

  it('menerima Klarifikasi Poin karyawan dan otomatis membalikkan entri pengurangan terkait', async () => {
    prismaMock.pointDispute.findUnique.mockResolvedValue({
      id: 'disp-1',
      requesterUserId: 'emp-1',
      assignedReviewerId: 'head-eng',
      status: PointDisputeStatus.OPEN,
      workDate: new Date('2026-12-16'),
      ledgerEntryId: 'le-pen-1',
      disputeReason: 'Saya sedang dinas lapangan di lokasi klien, terlampir surat tugas.',
      requester: { id: 'emp-1', fullName: 'Budi Santoso' },
    });
    prismaMock.pointLedgerEntry.findUnique.mockResolvedValue({
      id: 'le-pen-1',
      userId: 'emp-1',
      periodMonth: '2026-12',
      pointsDelta: -10,
      status: PointLedgerStatus.APPROVED,
    });

    const res = await service.resolveDispute('head-eng', 'disp-1', {
      decision: 'ACCEPT',
      reviewerNote: 'Surat tugas lapangan telah diverifikasi sah, penalti dibatalkan.',
    });

    expect(res.dispute.status).toBe(PointDisputeStatus.RESOLVED_ACCEPTED);
    expect(res.pointsAdjustmentDelta).toBe(10);
    expect(engineMock.reverseLedgerEntrySafely).toHaveBeenCalledTimes(1);
  });

  it('menurunkan Prioritas Tinggi ke Normal (DOWNGRADE_TO_NORMAL) lewat submitTaskDecision (#3)', async () => {
    prismaMock.additionalWork.findUnique.mockResolvedValue({
      id: 'aw-q3',
      dailyRecordId: 'rec-q3',
      taskText: 'Penyesuaian tampilan cepat',
      priorityLevel: TaskPriorityLevel.HIGH,
      dailyRecord: {
        userId: 'emp-1',
        workDate: new Date('2026-12-22'),
        orgContextSnapshot: {
          function: CanonicalFunction.Engineering,
          additionalWorkMeta: {
            'aw-q3': { exceededSelfHighQuota: true, highPriorityReason: 'Butuh cepat' },
          },
        },
        user: { id: 'emp-1', fullName: 'Budi Santoso' },
      },
    });

    const res = await service.submitTaskDecision('head-eng', 'additional_works', 'aw-q3', {
      priorityDecision: 'DOWNGRADE_TO_NORMAL',
    });

    expect(res.message).toBeDefined();
    expect(engineMock.settleTaskReviewDecision).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'additional_works',
        entityId: 'aw-q3',
        priorityDecision: 'DOWNGRADE_TO_NORMAL',
      }),
    );
    expect(prismaMock._auditLogs.length).toBeGreaterThan(0);
    expect(prismaMock._notifications.length).toBeGreaterThan(0);
  });

  it('menampilkan penanda displaced commitment (#2), exceededSelfHighQuota (#3), dan assignedByName pada overtime_reports (#7)', async () => {
    prismaMock.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-mix',
        userId: 'emp-1',
        workDate: new Date('2026-12-22'),
        eodSubmittedAt: new Date('2026-12-22T10:30:00.000Z'),
        orgContextSnapshot: {
          function: CanonicalFunction.Engineering,
          jobTitle: 'Backend Developer',
          additionalWorkMeta: {
            'aw-over': {
              exceededSelfHighQuota: true,
              highPriorityReason: 'Demo klien dipercepat sore ini',
            },
          },
          overtimeReportMeta: {
            'ot-mgr': {
              isManagerAssigned: true,
              assignedByUserId: 'head-eng',
              assignedByName: 'Arif Budiman',
            },
          },
        },
        user: { id: 'emp-1', fullName: 'Budi Santoso', email: 'budi@dutamedia.com' },
        commitments: [
          {
            id: 'c-disp',
            sequenceNo: 1,
            taskText: 'Integrasi modul laporan',
            outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
            weight: WorkWeight.MEDIUM,
            weightApprovalStatus: PointApprovalStatus.NOT_REQUIRED,
            priorityLevel: TaskPriorityLevel.HIGH,
            evidences: [],
          },
        ],
        additionalWorks: [
          {
            id: 'aw-over',
            taskText: 'Perbaikan bug kritis dari atasan',
            reason: 'NEWLY_ASSIGNED',
            assignedByUserId: 'head-eng',
            assignedByUser: { id: 'head-eng', fullName: 'Arif Budiman' },
            outcome: CommitmentOutcome.COMPLETED,
            weight: WorkWeight.MEDIUM,
            weightApprovalStatus: PointApprovalStatus.PENDING,
            priorityLevel: TaskPriorityLevel.HIGH,
            evidences: [{ stage: 'AFTER', evidenceType: 'LINK', externalUrl: 'https://pr/1' }],
          },
        ],
        overtimeReports: [
          {
            id: 'ot-mgr',
            reportType: 'NEW_OVERTIME_TASK',
            taskText: 'Rilis patch keamanan malam',
            workDate: new Date('2026-12-22'),
            startTime: '18:00',
            endTime: '20:00',
            durationMinutes: 120,
            outcome: 'COMPLETED',
            isOperationalIncident: false,
            weight: WorkWeight.HIGH,
            weightApprovalStatus: PointApprovalStatus.PENDING,
            overtimeApprovalStatus: PointApprovalStatus.PENDING,
            priorityLevel: TaskPriorityLevel.HIGH,
            overtimeNote: 'Menjalankan rilis patch sesuai arahan atasan.',
            evidences: [],
          },
        ],
      },
    ]);

    const res = await service.getPendingDailyReviewCards('head-eng');
    expect(res.cards).toHaveLength(1);
    const card = res.cards[0];
    expect(card.hasDisplacedCommitmentNotice).toBe(true);

    const awItem = card.items.find((i: any) => i.entityId === 'aw-over');
    expect(awItem.exceededSelfHighQuota).toBe(true);
    expect(awItem.highPriorityReason).toBe('Demo klien dipercepat sore ini');

    const otItem = card.items.find((i: any) => i.entityId === 'ot-mgr');
    expect(otItem.reason).toBe('NEWLY_ASSIGNED');
    expect(otItem.isManagerAssigned).toBe(true);
    expect(otItem.assignedByName).toBe('Arif Budiman');
    expect(res.validationMode).toBe('MODE_1_MANUAL');
    expect(awItem.reviewReasons).toContain(
      'Melebihi batas harian Prioritas Tinggi pilihan sendiri',
    );
    expect(otItem.reviewReasons).toContain('Klaim Lembur (+5 poin)');
  });

  it('Butir 2.11: mengembalikan linkedBlockerCode, blockerPointsAlreadyEarned, dan reviewReasons untuk tugas VERY_HIGH', async () => {
    prismaMock.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-211',
        userId: 'emp-1',
        workDate: new Date('2026-12-23'),
        eodSubmittedAt: new Date('2026-12-23T10:30:00Z'),
        orgContextSnapshot: {
          function: CanonicalFunction.Engineering,
          jobTitle: 'Backend Developer',
          commitmentMeta: {
            '1': { resolvingBlockerId: 'blk123456' },
          },
        },
        user: { id: 'emp-1', fullName: 'Budi Santoso', email: 'budi@dutamedia.com' },
        commitments: [
          {
            id: 'c-vh-1',
            sequenceNo: 1,
            taskText: 'Perbaiki arsitektur antrean pembayaran produksi',
            outcome: 'COMPLETED',
            weight: WorkWeight.VERY_HIGH,
            weightApprovalStatus: PointApprovalStatus.PENDING,
            priorityLevel: TaskPriorityLevel.NORMAL,
            evidences: [],
          },
        ],
        additionalWorks: [],
        overtimeReports: [],
      },
    ]);
    prismaMock.pointLedgerEntry.findMany.mockImplementation(async ({ where }: any) => {
      if (where?.sourceEntityType === 'blocker_tickets') {
        return [{ userId: 'emp-1', sourceEntityId: 'blk123456', pointsDelta: 20 }];
      }
      return [];
    });

    const res = await service.getPendingDailyReviewCards('head-eng');
    const item = res.cards[0].items[0];
    expect(item.linkedBlockerCode).toBe('#BLK-BLK123');
    expect(item.blockerPointsAlreadyEarned).toBe(20);
    expect(item.reviewReasons).toContain('Bobot Very High wajib diperiksa atasan');
  });

  it('Butir 2.14: getReviewedDailyCards mengembalikan daftar tugas bulan terpilih yang sudah diperiksa beserta totalEarnedPointsForTask', async () => {
    prismaMock.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-rev-1',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        orgContextSnapshot: {
          function: CanonicalFunction.Engineering,
          jobTitle: 'Backend Developer',
          commitmentMeta: {},
          additionalWorkMeta: {},
          overtimeReportMeta: {},
        },
        user: { id: 'emp-1', fullName: 'Budi Santoso', email: 'budi@dutamedia.com' },
        commitments: [
          {
            id: 'c-done-1',
            sequenceNo: 1,
            taskText: 'Selesaikan modul laporan pajak',
            outcome: CommitmentOutcome.COMPLETED,
            weight: WorkWeight.MEDIUM,
            approvedWeight: WorkWeight.HIGH,
            weightApprovalStatus: PointApprovalStatus.REVISED,
            priorityLevel: TaskPriorityLevel.NORMAL,
            evidences: [],
          },
        ],
        additionalWorks: [],
        overtimeReports: [],
      },
    ]);
    prismaMock.pointLedgerEntry.findMany.mockResolvedValue([
      { sourceEntityId: 'c-done-1', pointsDelta: 20 },
    ]);

    const res = await service.getReviewedDailyCards('head-eng', { periodMonth: '2026-12' });
    expect(res.totalCards).toBe(1);
    expect(res.totalReviewedItems).toBe(1);
    expect(res.cards[0].items[0].currentWeight).toBe(WorkWeight.HIGH);
    expect(res.cards[0].items[0].totalEarnedPointsForTask).toBe(20);
  });

  it('menyertakan konteks pengambilan keputusan lengkap: dailyOverview, hinderedByBlocker, sameDayHighPriorityTasks, priorOvertimeClaimDates, overlappingOvertimePeers, dan sourceTaskContext lembur lanjutan', async () => {
    prismaMock.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-ctx-1',
        userId: 'emp-1',
        workDate: new Date('2026-12-24'),
        morningSubmittedAt: new Date('2026-12-24T01:45:00.000Z'),
        morningTiming: 'ON_TIME',
        eodSubmittedAt: new Date('2026-12-24T10:15:00.000Z'),
        eodTiming: 'ON_TIME',
        initialDailyStatus: 'GREEN',
        finalDailyStatus: 'AMBER',
        overrideReason: 'Sebagian komitmen terhambat gangguan jaringan ruang kerja',
        orgContextSnapshot: {
          function: CanonicalFunction.Engineering,
          jobTitle: 'Frontend Developer',
          commitmentMeta: {
            1: { eodHindranceUpdated: true, eodHinderedByBlockerId: 'blk-wifi-99' },
          },
          additionalWorkMeta: {
            'aw-quota-3': {
              exceededSelfHighQuota: true,
              highPriorityReason: 'Diminta siap sebelum demo klien besok pagi',
            },
          },
          overtimeReportMeta: {},
        },
        user: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'aditya@dutamedia.com' },
        commitments: [
          {
            id: 'c-src-1',
            sequenceNo: 1,
            taskText: 'Integrasi halaman dashboard notifikasi',
            outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
            outcomeReason: 'UI utama selesai, pengujian realtime belum tuntas',
            continuation: 'CONTINUE',
            continuationReason: 'Menunggu jaringan stabil',
            knownBlockerNote: 'VPN pagi sempat lambat',
            supportNeeded: 'Butuh cek akses staging',
            weight: WorkWeight.HIGH,
            approvedWeight: null,
            weightApprovalStatus: PointApprovalStatus.PENDING,
            priorityLevel: TaskPriorityLevel.HIGH,
            evidences: [
              {
                id: 'ev-sore-1',
                stage: 'AFTER',
                evidenceType: 'LINK',
                externalUrl: 'https://github.com/dutamedia/workpulse/pull/201',
                fileName: null,
                mimeType: null,
                fileSize: null,
                caption: 'PR Sore',
              },
            ],
            blockers: [
              { id: 'blk-wifi-99', status: 'IN_PROGRESS', severity: 'HIGH', description: 'WiFi Lantai 2 putus' },
            ],
          },
        ],
        additionalWorks: [
          {
            id: 'aw-quota-3',
            taskText: 'Perbaiki tampilan tabel rekap ekspor',
            reason: 'PRIORITY_CHANGE',
            outcome: CommitmentOutcome.COMPLETED,
            weight: WorkWeight.MEDIUM,
            approvedWeight: null,
            weightApprovalStatus: PointApprovalStatus.PENDING,
            priorityLevel: TaskPriorityLevel.HIGH,
            evidences: [],
          },
        ],
        overtimeReports: [
          {
            id: 'ot-cont-1',
            workDate: new Date('2026-12-24'),
            reportType: 'CONTINUE_COMMITMENT',
            sourceCommitmentId: 'c-src-1',
            chainRootId: 'c-src-1',
            taskText: 'Integrasi halaman dashboard notifikasi',
            startTime: '18:30',
            endTime: '20:00',
            durationMinutes: 90,
            outcome: 'COMPLETED',
            overtimeNote: 'Menyelesaikan pengujian realtime malam hari',
            weight: WorkWeight.HIGH,
            approvedWeight: null,
            weightApprovalStatus: PointApprovalStatus.PENDING,
            overtimeApprovalStatus: PointApprovalStatus.PENDING,
            priorityLevel: TaskPriorityLevel.HIGH,
            evidences: [],
          },
          {
            id: 'ot-new-2',
            workDate: new Date('2026-12-24'),
            reportType: 'NEW_OVERTIME_TASK',
            taskText: 'Rilis cepat perbaikan notifikasi klien',
            startTime: '19:30',
            endTime: '19:45',
            durationMinutes: 15,
            outcome: 'COMPLETED',
            overtimeNote: 'Rilis paralel',
            weight: WorkWeight.MEDIUM,
            approvedWeight: null,
            weightApprovalStatus: PointApprovalStatus.PENDING,
            overtimeApprovalStatus: PointApprovalStatus.NOT_REQUIRED,
            priorityLevel: TaskPriorityLevel.NORMAL,
            evidences: [],
          },
        ],
      },
    ]);
    prismaMock.overtimeReport = {
      findMany: vi.fn().mockResolvedValue([
        { id: 'ot-prev', chainRootId: 'c-src-1', workDate: new Date('2026-12-23') },
      ]),
    };

    const res = await service.getPendingDailyReviewCards('head-eng');
    const card = res.cards[0];

    expect(card.dailyOverview).toBeDefined();
    expect(card.dailyOverview.finalDailyStatus).toBe('AMBER');
    expect(card.dailyOverview.commitments).toHaveLength(1);
    expect(card.dailyOverview.overtimeReports).toHaveLength(2);

    const commitItem = card.items.find((i: any) => i.entityId === 'c-src-1');
    expect(commitItem.hinderedByBlockerId).toBe('blk-wifi-99');
    expect(commitItem.hinderedByBlockerCode).toBe('#BLK-BLK-WI');
    expect(commitItem.continuationReason).toBe('Menunggu jaringan stabil');
    expect(commitItem.knownBlockerNote).toBe('VPN pagi sempat lambat');

    const quotaAw = card.items.find((i: any) => i.entityId === 'aw-quota-3');
    expect(quotaAw.reviewReasons).toContain('Melebihi batas harian Prioritas Tinggi pilihan sendiri');
    expect(quotaAw.sameDayHighPriorityTasks).toHaveLength(1);
    expect(quotaAw.sameDayHighPriorityTasks[0].label).toBe('Komitmen Pagi #1');

    const otCont = card.items.find((i: any) => i.entityId === 'ot-cont-1');
    expect(otCont.priorOvertimeClaimDates).toEqual(['2026-12-23']);
    expect(otCont.overlappingOvertimePeers).toHaveLength(1);
    expect(otCont.overlappingOvertimePeers[0].entityId).toBe('ot-new-2');
    expect(otCont.sourceTaskContext).toBeDefined();
    expect(otCont.sourceTaskContext.label).toBe('Komitmen Pagi #1');
    expect(otCont.sourceTaskContext.afterEvidences).toHaveLength(1);
  });

  it('memperkaya daftar Peringatan & Sorotan Integritas dengan laporan harian tanggal kerja terkait (dailyOverview) dan rincian Blocker', async () => {
    prismaMock.pointIntegrityAlert.findMany.mockResolvedValue([
      {
        id: 'al-bagas-1',
        alertType: IntegrityAlertType.HIDDEN_RISK,
        status: IntegrityAlertStatus.OPEN,
        subjectUserId: 'emp-1',
        workDate: new Date('2026-12-24'),
        periodMonth: '2026-12',
        relatedEntityType: 'commitments',
        relatedEntityId: 'c-bagas-1',
        summaryTitle: 'Indikasi Risiko Disembunyikan pada spesifikasi penagihan PRJ-PORTAL',
        detailPayload: {
          note: 'Tugas berlanjut berulang dalam kondisi Aman lalu mendadak terkendala tanpa Blocker sejak awal.',
          consecutiveGreenDays: 2,
          linkedBlockerId: 'blk-123456',
        },
        reviewNote: null,
        reviewedAt: null,
        reviewedBy: null,
        directorDecisionNote: null,
        directorDecidedAt: null,
        directorDecidedBy: null,
        createdAt: new Date('2026-12-24T11:00:00.000Z'),
        subjectUser: {
          id: 'emp-1',
          fullName: 'Bagas Saputra',
          email: 'product@dutamedia.com',
          orgAssignments: [{ jobTitle: 'Product Manager', function: CanonicalFunction.Delivery }],
        },
      },
    ]);
    prismaMock.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-bagas-24',
        userId: 'emp-1',
        workDate: new Date('2026-12-24'),
        morningSubmittedAt: new Date('2026-12-24T01:30:00.000Z'),
        morningTiming: 'ON_TIME',
        eodSubmittedAt: new Date('2026-12-24T10:00:00.000Z'),
        eodTiming: 'ON_TIME',
        initialDailyStatus: 'AMBER',
        finalDailyStatus: 'AMBER',
        orgContextSnapshot: {},
        commitments: [
          {
            id: 'c-bagas-1',
            sequenceNo: 1,
            taskText: 'Finalisasi spesifikasi penagihan PRJ-PORTAL',
            outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
            continuationReason: 'Menunggu tabel tarif pajak final dari Finance',
            weight: WorkWeight.MEDIUM,
            priorityLevel: TaskPriorityLevel.NORMAL,
          },
        ],
        additionalWorks: [],
        overtimeReports: [],
      },
    ]);
    prismaMock.blockerTicket = {
      findMany: vi.fn().mockResolvedValue([
        { id: 'blk-123456', description: 'Menunggu konfirmasi skema pajak Finance' },
      ]),
    };

    const res = await service.getIntegrityAlerts('head-eng', 'OPEN');
    expect(res.alerts).toHaveLength(1);
    const alert = res.alerts[0];
    expect(alert.dailyOverview).toBeDefined();
    expect(alert.dailyOverview.finalDailyStatus).toBe('AMBER');
    expect(alert.dailyOverview.commitments).toHaveLength(1);
    expect(alert.resolvedBlocker).toEqual({
      id: 'blk-123456',
      code: '#BLK-BLK-12',
      title: 'Menunggu konfirmasi skema pajak Finance',
    });
  });
});
