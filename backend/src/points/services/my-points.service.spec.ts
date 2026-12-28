import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  CanonicalRole,
  EmploymentStatus,
  PointDisputeStatus,
  PointLedgerStatus,
  PointSourceType,
  PointTargetTier,
  PolicyCategory,
} from '@prisma/client';
import { MyPointsService } from './my-points.service';
import { PointTargetCalculatorService } from './point-target-calculator.service';
import { CANONICAL_POLICY_FALLBACKS } from '../../policy/policy.constants';

describe('MyPointsService (Fase 3.5 — Rapor Poin Saya & Klarifikasi/Banding 2 Hari Kerja)', () => {
  let prismaMock: any;
  let clockMock: any;
  let policyServiceMock: any;
  let targetCalc: PointTargetCalculatorService;
  let engineMock: any;
  let service: MyPointsService;

  beforeEach(() => {
    const disputes: any[] = [];
    const notifications: any[] = [];
    const auditLogs: any[] = [];

    prismaMock = {
      _disputes: disputes,
      _notifications: notifications,
      _auditLogs: auditLogs,
      companyHoliday: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      leaveRequest: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      boundedExemption: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      organizationalAssignment: {
        findFirst: vi.fn().mockResolvedValue({ directManagerId: 'head-eng' }),
        findMany: vi.fn().mockResolvedValue([
          {
            role: CanonicalRole.EMPLOYEE,
            employmentStatus: EmploymentStatus.PERMANENT,
            pointTargetTier: PointTargetTier.STAFF_SENIOR,
            effectiveDate: new Date('2026-01-01'),
            endDate: null,
          },
        ]),
      },
      monthlyPointClosing: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      pointLedgerEntry: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
      },
      pointDispute: {
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          const row = { id: `disp-${disputes.length + 1}`, ...data };
          disputes.push(row);
          return row;
        }),
        update: vi.fn().mockImplementation(async ({ where, data }: any) => ({ id: where.id, ...data })),
      },
      auditLog: {
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          auditLogs.push(data);
          return { id: `aud-${auditLogs.length}`, ...data };
        }),
      },
      notification: {
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          notifications.push(data);
          return { id: `ntf-${notifications.length}`, ...data };
        }),
      },
    };

    clockMock = {
      now: vi.fn().mockReturnValue(new Date('2026-12-17T10:00:00.000Z')),
      todayString: vi.fn().mockReturnValue('2026-12-17'),
    };

    policyServiceMock = {
      getActivePolicy: vi.fn().mockResolvedValue({
        configurationValues: CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM],
      }),
    };

    targetCalc = new PointTargetCalculatorService(prismaMock, policyServiceMock);

    engineMock = {
      resolvePointReviewerUserIds: vi.fn().mockResolvedValue(['mgr-1']),
    };

    service = new MyPointsService(prismaMock, clockMock, targetCalc, engineMock);
  });

  it('menghitung 3 angka rapor bulanan, kotak Menunggu Persetujuan Atasan, serta hak klarifikasi 2 hari kerja', async () => {
    prismaMock.pointLedgerEntry.findMany.mockResolvedValue([
      {
        id: 'le-1',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        periodMonth: '2026-12',
        sourceType: PointSourceType.OUTPUT_BASE,
        sourceEntityType: 'commitments',
        sourceEntityId: 'c-1',
        pointsDelta: 20,
        status: PointLedgerStatus.APPROVED,
        reasonCategory: 'OUTPUT_COMPLETED',
        reasonNote: 'Integrasi API selesai',
        approvedAt: new Date('2026-12-17T09:00:00.000Z'),
        createdAt: new Date('2026-12-17T08:00:00.000Z'),
      },
      {
        id: 'le-2',
        userId: 'emp-1',
        workDate: new Date('2026-12-16'),
        periodMonth: '2026-12',
        sourceType: PointSourceType.PENALTY_CARRYOVER,
        sourceEntityType: 'commitments',
        sourceEntityId: 'c-2',
        pointsDelta: -5,
        status: PointLedgerStatus.APPROVED,
        reasonCategory: 'CARRYOVER_WITHOUT_BLOCKER',
        reasonNote: 'Tugas berlanjut tanpa blocker aktif',
        approvedAt: new Date('2026-12-16T10:00:00.000Z'),
        createdAt: new Date('2026-12-16T10:00:00.000Z'),
      },
      {
        id: 'le-old',
        userId: 'emp-1',
        workDate: new Date('2026-12-10'), // > 2 hari kerja dari 17 Des -> canDispute = false
        periodMonth: '2026-12',
        sourceType: PointSourceType.PENALTY_NOSUB,
        sourceEntityType: 'users',
        sourceEntityId: 'emp-1',
        pointsDelta: -10,
        status: PointLedgerStatus.APPROVED,
        reasonCategory: 'NO_SUBMISSION_FULL_DAY',
        reasonNote: 'Tidak mengisi laporan seharian',
        approvedAt: new Date('2026-12-11T00:15:00+07:00'),
        createdAt: new Date('2026-12-11T00:15:00+07:00'),
      },
      {
        id: 'le-pending',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        periodMonth: '2026-12',
        sourceType: PointSourceType.OVERTIME_BONUS,
        sourceEntityType: 'additional_works',
        sourceEntityId: 'aw-1',
        pointsDelta: 5,
        status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
        reasonCategory: 'OVERTIME_CLAIM',
        reasonNote: 'Klaim lembur perbaikan server',
        createdAt: new Date('2026-12-17T11:00:00.000Z'),
      },
    ]);

    const res = await service.getMyPointReport('emp-1', '2026-12');
    expect(res.isTrialPeriod).toBe(true);
    expect(res.summary.grossPositivePoints).toBe(20);
    expect(res.summary.totalPenaltyPoints).toBe(15);
    expect(res.summary.netPoints).toBe(5);
    expect(res.pendingApproval.pendingManagerCount).toBe(1);
    expect(res.pendingApproval.pendingManagerPotentialPoints).toBe(5);

    const txRecentPenalty = res.transactions.find((t: any) => t.id === 'le-2');
    const txOldPenalty = res.transactions.find((t: any) => t.id === 'le-old');
    expect(txRecentPenalty?.canDispute).toBe(true);
    expect(txOldPenalty?.canDispute).toBe(false);
  });

  it('mengirim klarifikasi dalam batas 2 hari kerja ke atasan peninjau dan menolak pengajuan yang lewat batas 2 hari kerja (422)', async () => {
    prismaMock.pointLedgerEntry.findUnique.mockResolvedValue({
      id: 'le-2',
      userId: 'emp-1',
      workDate: new Date('2026-12-16'),
      periodMonth: '2026-12',
      sourceEntityType: 'commitments',
      sourceEntityId: 'c-2',
      pointsDelta: -5,
      status: PointLedgerStatus.APPROVED,
      approvedAt: new Date('2026-12-16T10:00:00.000Z'),
      user: { id: 'emp-1', fullName: 'Budi Santoso' },
    });

    const created = await service.createPointDispute('emp-1', {
      ledgerEntryId: 'le-2',
      disputeReason: 'Saya sudah melaporkan blocker secara lisan lalu membuat tiket pada sore yang sama.',
      evidenceUrl: 'https://docs.dutamedia.com/bukti-1',
    });

    expect(created.dispute.status).toBe(PointDisputeStatus.OPEN);
    expect(created.dispute.assignedReviewerId).toBe('mgr-1');
    expect(prismaMock._notifications).toHaveLength(1);
    expect(prismaMock._notifications[0].recipientUserId).toBe('mgr-1');
    expect(prismaMock._notifications[0].actionUrl).toBe('/points/reviews?tab=disputes');

    // Catatan poin terlalu lama (> 2 hari kerja) -> ditolak 422
    prismaMock.pointLedgerEntry.findUnique.mockResolvedValueOnce({
      id: 'le-old',
      userId: 'emp-1',
      workDate: new Date('2026-12-10'),
      periodMonth: '2026-12',
      sourceEntityType: 'users',
      sourceEntityId: 'emp-1',
      pointsDelta: -10,
      status: PointLedgerStatus.APPROVED,
      approvedAt: new Date('2026-12-11T01:00:00.000Z'),
    });

    await expect(
      service.createPointDispute('emp-1', {
        ledgerEntryId: 'le-old',
        disputeReason: 'Baru sempat klarifikasi setelah seminggu lewat batas waktu.',
      }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('meneruskan banding lanjutan dari klarifikasi yang ditolak (RESOLVED_REJECTED) ke atasan N+2 dan HRGA', async () => {
    prismaMock.pointDispute.findUnique.mockResolvedValue({
      id: 'disp-1',
      requesterUserId: 'emp-1',
      assignedReviewerId: 'mgr-1',
      status: PointDisputeStatus.RESOLVED_REJECTED,
      workDate: new Date('2026-12-16'),
      reviewedAt: new Date('2026-12-17T04:00:00.000Z'),
      requester: { id: 'emp-1', fullName: 'Budi Santoso' },
    });
    prismaMock.organizationalAssignment.findMany.mockResolvedValue([{ userId: 'hrga-1' }]);

    const res = await service.escalatePointDispute('emp-1', 'disp-1', {
      escalationReason: 'Saya melampirkan bukti surat tugas lapangan yang belum sempat diperiksa.',
    });

    expect(res.dispute.status).toBe(PointDisputeStatus.ESCALATED);
    expect(res.dispute.escalatedToUserId).toBe('head-eng');
    const recipients = prismaMock._notifications.map((n: any) => n.recipientUserId);
    expect(recipients).toContain('head-eng');
    expect(recipients).toContain('hrga-1');
  });

  it('Butir 2.14: PROJECT_CONTRIBUTION dan CORRECTION_REVERSAL dapat diklarifikasi 2 hari kerja serta menyertakan objectContextLabel', async () => {
    prismaMock.pointLedgerEntry.findMany.mockResolvedValue([
      {
        id: 'le-proj-1',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        periodMonth: '2026-12',
        sourceType: PointSourceType.PROJECT_CONTRIBUTION,
        sourceEntityType: 'projects',
        sourceEntityId: 'emp-1',
        projectCode: 'PRJ-01',
        pointsDelta: 15,
        status: PointLedgerStatus.APPROVED,
        reasonCategory: 'PROJECT_CONTRIBUTION',
        reasonNote: 'Apresiasi percepatan integrasi pembayaran.',
        approvedAt: new Date('2026-12-17T08:00:00.000Z'),
        createdAt: new Date('2026-12-17T08:00:00.000Z'),
      },
      {
        id: 'le-rev-1',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        periodMonth: '2026-12',
        sourceType: PointSourceType.CORRECTION_REVERSAL,
        sourceEntityType: 'point_ledger_entries',
        sourceEntityId: 'le-old',
        pointsDelta: 10,
        status: PointLedgerStatus.APPROVED,
        reasonCategory: 'REVERSAL_WRONG_ENTRY',
        reasonNote: 'Pembatalan pengurangan No Submission yang keliru.',
        approvedAt: new Date('2026-12-17T09:00:00.000Z'),
        createdAt: new Date('2026-12-17T09:00:00.000Z'),
      },
    ]);

    const res = await service.getMyPointReport('emp-1', '2026-12');
    const txProj = res.transactions.find((t: any) => t.id === 'le-proj-1');
    const txRev = res.transactions.find((t: any) => t.id === 'le-rev-1');
    expect(txProj?.canDispute).toBe(true);
    expect(txProj?.objectContextLabel).toBe('Proyek PRJ-01');
    expect(txRev?.canDispute).toBe(true);
    expect(txRev?.objectContextLabel).toBe('Koreksi / Pembatalan Catatan Poin');
  });

  it('menyembunyikan usulan pengurangan berat yang masih menunggu atau ditolak Direktur dari Rapor Poin Saya milik karyawan', async () => {
    prismaMock.pointLedgerEntry.findMany.mockResolvedValue([
      {
        id: 'le-dir-pending',
        userId: 'emp-1',
        workDate: new Date('2026-12-16'),
        periodMonth: '2026-12',
        sourceType: PointSourceType.PENALTY_INTEGRITY,
        sourceEntityType: 'point_integrity_alerts',
        sourceEntityId: 'alert-50',
        pointsDelta: -50,
        status: PointLedgerStatus.PENDING_DIRECTOR_APPROVAL,
        reasonCategory: 'HIDDEN_RISK_SEVERE',
        reasonNote: 'Usulan pengurangan berat -50 menunggu Direktur',
        createdAt: new Date('2026-12-16T10:00:00.000Z'),
      },
      {
        id: 'le-dir-rejected',
        userId: 'emp-1',
        workDate: new Date('2026-12-15'),
        periodMonth: '2026-12',
        sourceType: PointSourceType.PENALTY_INTEGRITY,
        sourceEntityType: 'point_integrity_alerts',
        sourceEntityId: 'alert-51',
        pointsDelta: -50,
        status: PointLedgerStatus.REJECTED,
        reasonCategory: 'HIDDEN_RISK_SEVERE',
        reasonNote: 'Usulan pengurangan berat ditolak Direktur',
        createdAt: new Date('2026-12-15T10:00:00.000Z'),
      },
      {
        id: 'le-ot-rejected',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        periodMonth: '2026-12',
        sourceType: PointSourceType.OVERTIME_BONUS,
        sourceEntityType: 'overtime_reports',
        sourceEntityId: 'ot-1',
        pointsDelta: 5,
        status: PointLedgerStatus.REJECTED,
        reasonCategory: 'OVERTIME_REJECTED',
        reasonNote: 'Klaim lembur ditolak atasan',
        createdAt: new Date('2026-12-17T09:00:00.000Z'),
      },
    ]);

    const res = await service.getMyPointReport('emp-1', '2026-12');
    expect(res.pendingApproval.pendingDirectorCount).toBe(0);
    expect(res.pendingApproval.pendingManagerCount).toBe(0);
    expect(res.transactions.map((t: any) => t.id)).toEqual(['le-ot-rejected']);
  });
});
