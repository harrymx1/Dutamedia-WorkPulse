import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  CanonicalFunction,
  CanonicalRole,
  EmploymentStatus,
  PointLedgerStatus,
  PointTargetTier,
  PolicyCategory,
  WorkWeight,
} from '@prisma/client';
import { TeamPointsRecapService } from './team-points-recap.service';
import { PointTargetCalculatorService } from './point-target-calculator.service';
import { CANONICAL_POLICY_FALLBACKS } from '../../policy/policy.constants';

describe('TeamPointsRecapService (Fase 3.6 — Rekap Poin Tim, Penyesuaian Manual, Tutup Buku, & Ekspor CSV)', () => {
  let prismaMock: any;
  let clockMock: any;
  let policyServiceMock: any;
  let targetCalc: PointTargetCalculatorService;
  let engineMock: any;
  let schedulerMock: any;
  let service: TeamPointsRecapService;

  beforeEach(() => {
    const notifications: any[] = [];
    const auditLogs: any[] = [];

    prismaMock = {
      _notifications: notifications,
      _auditLogs: auditLogs,
      companyHoliday: { findMany: vi.fn().mockResolvedValue([]) },
      leaveRequest: { findMany: vi.fn().mockResolvedValue([]) },
      boundedExemption: { findMany: vi.fn().mockResolvedValue([]) },
      projectAuthorityMapping: { findMany: vi.fn().mockResolvedValue([]) },
      monthlyPointClosing: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      },
      organizationalAssignment: {
        findFirst: vi.fn().mockResolvedValue({
          role: CanonicalRole.HEAD,
          function: CanonicalFunction.Engineering,
        }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      pointLedgerEntry: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(0),
      },
      dailyAccountabilityRecord: { findMany: vi.fn().mockResolvedValue([]) },
      temporaryReviewerAssignment: { findMany: vi.fn().mockResolvedValue([]) },
      blockerTicket: { findMany: vi.fn().mockResolvedValue([]) },
      commitment: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn().mockResolvedValue(null) },
      additionalWork: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn().mockResolvedValue(null) },
      overtimeReport: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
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
      now: vi.fn().mockReturnValue(new Date('2026-12-18T02:00:00.000Z')),
      todayString: vi.fn().mockReturnValue('2026-12-18'),
    };

    policyServiceMock = {
      getActivePolicy: vi.fn().mockResolvedValue({
        configurationValues: CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM],
      }),
    };

    targetCalc = new PointTargetCalculatorService(prismaMock, policyServiceMock);

    engineMock = {
      recordLedgerEntryIdempotent: vi.fn().mockResolvedValue({ id: 'le-adj-1' }),
      reconcilePostApprovalTaskRevision: vi.fn().mockResolvedValue({
        beforeNet: 10,
        afterNet: 20,
        netDelta: 10,
      }),
      reverseLedgerEntrySafely: vi.fn().mockResolvedValue({ id: 'le-rev-1' }),
    };

    schedulerMock = {
      lockMonthlyPointPeriod: vi.fn().mockResolvedValue({
        periodMonth: '2026-12',
        usersLocked: 12,
      }),
    };

    service = new TeamPointsRecapService(
      prismaMock,
      clockMock,
      targetCalc,
      engineMock,
      schedulerMock,
    );
  });

  it('mengurutkan rekap alfabetis Divisi -> Nama (bukan peringkat skor) dan menghitung komposisi bobot tugas serta ekspor CSV', async () => {
    prismaMock.organizationalAssignment.findFirst.mockResolvedValue({
      role: CanonicalRole.HRGA,
      function: CanonicalFunction.HRGA,
    });

    // Dua karyawan: Zara (skor lebih tinggi 600) vs Adi (skor lebih rendah 400) -> Adi HARUS tetap tampil di atas Zara (alfabetis!)
    prismaMock.organizationalAssignment.findMany.mockImplementation(async ({ where }: any) => {
      if (where?.directManagerId) return [];
      if (where?.userId === 'emp-zara') {
        return [
          {
            role: CanonicalRole.EMPLOYEE,
            employmentStatus: EmploymentStatus.PERMANENT,
            pointTargetTier: PointTargetTier.STAFF_SENIOR,
            effectiveDate: new Date('2026-01-01'),
            endDate: null,
          },
        ];
      }
      if (where?.userId === 'emp-adi') {
        return [
          {
            role: CanonicalRole.EMPLOYEE,
            employmentStatus: EmploymentStatus.PERMANENT,
            pointTargetTier: PointTargetTier.STAFF_SENIOR,
            effectiveDate: new Date('2026-01-01'),
            endDate: null,
          },
        ];
      }
      return [
        {
          userId: 'emp-zara',
          jobTitle: 'Senior Developer',
          function: CanonicalFunction.Engineering,
          role: CanonicalRole.EMPLOYEE,
          employmentStatus: EmploymentStatus.PERMANENT,
          pointTargetTier: PointTargetTier.STAFF_SENIOR,
          effectiveDate: new Date('2026-01-01'),
          endDate: null,
          user: { id: 'emp-zara', fullName: 'Zara Putri', email: 'zara@dutamedia.com', status: 'ACTIVE' },
        },
        {
          userId: 'emp-adi',
          jobTitle: 'Backend Developer',
          function: CanonicalFunction.Engineering,
          role: CanonicalRole.EMPLOYEE,
          employmentStatus: EmploymentStatus.PERMANENT,
          pointTargetTier: PointTargetTier.STAFF_SENIOR,
          effectiveDate: new Date('2026-01-01'),
          endDate: null,
          user: { id: 'emp-adi', fullName: 'Adi Pratama', email: 'adi@dutamedia.com', status: 'ACTIVE' },
        },
      ];
    });

    prismaMock.pointLedgerEntry.findMany.mockResolvedValue([
      { userId: 'emp-zara', pointsDelta: 600, status: PointLedgerStatus.APPROVED },
      { userId: 'emp-adi', pointsDelta: 400, status: PointLedgerStatus.APPROVED },
    ]);
    prismaMock.commitment.findMany.mockResolvedValue([
      { weight: WorkWeight.HIGH, approvedWeight: WorkWeight.HIGH, dailyRecord: { userId: 'emp-adi' } },
      { weight: WorkWeight.MEDIUM, approvedWeight: null, dailyRecord: { userId: 'emp-adi' } },
      { weight: WorkWeight.VERY_HIGH, approvedWeight: WorkWeight.VERY_HIGH, dailyRecord: { userId: 'emp-zara' } },
    ]);
    prismaMock.overtimeReport.findMany.mockResolvedValue([
      { userId: 'emp-adi', weight: WorkWeight.MEDIUM, approvedWeight: WorkWeight.MEDIUM },
    ]);

    const recap = await service.getTeamPointsRecap('hrga-1', { periodMonth: '2026-12' });
    expect(recap.isTrialPeriod).toBe(true);
    expect(recap.rows.map((r: any) => r.fullName)).toEqual(['Adi Pratama', 'Zara Putri']);
    expect(recap.rows[0].weightDistribution).toEqual({ LOW: 0, MEDIUM: 2, HIGH: 1, VERY_HIGH: 0 });
    expect(recap.summary.totalWeightDistribution).toEqual({ LOW: 0, MEDIUM: 2, HIGH: 1, VERY_HIGH: 1 });

    // Filter kategori/pencarian yang menghasilkan 0 baris tetap mempertahankan adjustableEmployees bagi Head
    prismaMock.organizationalAssignment.findFirst.mockResolvedValueOnce({
      role: CanonicalRole.HEAD,
      function: CanonicalFunction.Engineering,
    });
    const filteredEmpty = await service.getTeamPointsRecap('head-eng', {
      periodMonth: '2026-12',
      search: 'tidak-cocok-siapapun',
    });
    expect(filteredEmpty.rows).toHaveLength(0);
    expect(filteredEmpty.adjustableEmployees.map((e: any) => e.fullName)).toEqual([
      'Adi Pratama',
      'Zara Putri',
    ]);

    // Ekspor CSV tidak memiliki kolom Peringkat/#1
    const csvRes = await service.exportTeamPointsCsv('hrga-1', { periodMonth: '2026-12' });
    expect(csvRes.filename).toBe('rekap-poin-tim-2026-12.csv');
    expect(csvRes.csvContent).toContain('Nama Karyawan,Jabatan,Divisi');
    expect(csvRes.csvContent).not.toContain('Peringkat');
    expect(csvRes.csvContent).toContain('Adi Pratama');
  });

  it('menegakkan batas wewenang Penyesuaian Poin Manual: Head (±30), PM Proyek (±20), Direktur (>±30), serta menolak HRGA & diri sendiri', async () => {
    // 1. Anti-self-adjustment -> 403
    await expect(
      service.createManualPointAdjustment('head-eng', {
        targetUserId: 'head-eng',
        workDate: '2026-12-18',
        adjustmentType: 'MANUAL_ADJUSTMENT',
        pointsDelta: 10,
        reasonCategory: 'SPECIAL_CONTRIBUTION',
        reasonNote: 'Mencoba memberi poin untuk diri sendiri secara tidak sah.',
      }),
    ).rejects.toMatchObject({ status: 403 });

    // 2. Head melebihi batas ±30 -> 400
    prismaMock.organizationalAssignment.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.userId === 'head-eng') {
        return { role: CanonicalRole.HEAD, function: CanonicalFunction.Engineering };
      }
      return {
        role: CanonicalRole.EMPLOYEE,
        function: CanonicalFunction.Engineering,
        user: { id: 'emp-1', fullName: 'Budi Santoso' },
      };
    });

    await expect(
      service.createManualPointAdjustment('head-eng', {
        targetUserId: 'emp-1',
        workDate: '2026-12-18',
        adjustmentType: 'MANUAL_ADJUSTMENT',
        pointsDelta: 40,
        reasonCategory: 'SPECIAL_CONTRIBUTION',
        reasonNote: 'Kontribusi luar biasa menyelamatkan rilis sistem utama.',
      }),
    ).rejects.toMatchObject({ status: 400 });

    // 3. Head dalam batas ±30 -> berhasil + notifikasi ke /points/me
    const headOk = await service.createManualPointAdjustment('head-eng', {
      targetUserId: 'emp-1',
      workDate: '2026-12-18',
      adjustmentType: 'MANUAL_ADJUSTMENT',
      pointsDelta: 25,
      reasonCategory: 'SPECIAL_CONTRIBUTION',
      reasonNote: 'Membantu migrasi database kritikal di luar lingkup rutin.',
    });
    expect(headOk.entry?.id).toBe('le-adj-1');
    expect(prismaMock._notifications[0].actionUrl).toBe('/points/me');

    // 4. PM memberi penyesuaian kontribusi proyek ±20 -> berhasil, >20 ditolak 400
    prismaMock.organizationalAssignment.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.userId === 'pm-1') {
        return { role: CanonicalRole.PROJECT_MANAGER, function: CanonicalFunction.Delivery };
      }
      return {
        role: CanonicalRole.EMPLOYEE,
        function: CanonicalFunction.Engineering,
        user: { id: 'emp-1', fullName: 'Budi Santoso' },
      };
    });
    prismaMock.projectAuthorityMapping.findMany.mockResolvedValue([
      { projectCode: 'PRJ-01', projectName: 'Portal Klien', involvedFunctions: [CanonicalFunction.Engineering] },
    ]);
    // emp-1 memiliki tugas tercatat pada proyek PRJ-01 bulan 2026-12; emp-no-proj tidak memiliki tugas di PRJ-01
    prismaMock.dailyAccountabilityRecord.findMany.mockImplementation(async ({ where }: any) => {
      if (where?.userId === 'emp-no-proj') return [];
      return [
        {
          id: 'rec-prj-1',
          userId: 'emp-1',
          workDate: new Date('2026-12-15'),
          orgContextSnapshot: { commitmentMeta: { 1: { projectCode: 'PRJ-01' } } },
          commitments: [{ id: 'c-prj-1', sequenceNo: 1, outcome: 'COMPLETED', weight: WorkWeight.MEDIUM, approvedWeight: WorkWeight.MEDIUM, blockers: [] }],
          additionalWorks: [],
          overtimeReports: [],
        },
      ];
    });

    // PM ditolak 403 bila karyawan target tidak memiliki tugas tercatat di proyek PRJ-01 bulan tersebut
    await expect(
      service.createManualPointAdjustment('pm-1', {
        targetUserId: 'emp-no-proj',
        workDate: '2026-12-18',
        adjustmentType: 'PROJECT_CONTRIBUTION',
        pointsDelta: 10,
        projectCode: 'PRJ-01',
        reasonCategory: 'PROJECT_DELIVERY_BONUS',
        reasonNote: 'Mencoba memberi apresiasi proyek pada karyawan tanpa tugas di proyek ini.',
      }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      service.createManualPointAdjustment('pm-1', {
        targetUserId: 'emp-1',
        workDate: '2026-12-18',
        adjustmentType: 'PROJECT_CONTRIBUTION',
        pointsDelta: 25,
        projectCode: 'PRJ-01',
        reasonCategory: 'PROJECT_DELIVERY_BONUS',
        reasonNote: 'Melebihi batas maksimal 20 poin milik Project Manager.',
      }),
    ).rejects.toMatchObject({ status: 400 });

    const pmOk = await service.createManualPointAdjustment('pm-1', {
      targetUserId: 'emp-1',
      workDate: '2026-12-18',
      adjustmentType: 'PROJECT_CONTRIBUTION',
      pointsDelta: 20,
      projectCode: 'PRJ-01',
      reasonCategory: 'PROJECT_DELIVERY_BONUS',
      reasonNote: 'Menyelesaikan integrasi modul pembayaran proyek lebih cepat.',
    });
    expect(pmOk.entry?.id).toBe('le-adj-1');

    // 5. HRGA ditolak memberi penyesuaian teknis (403)
    prismaMock.organizationalAssignment.findFirst.mockResolvedValueOnce({
      role: CanonicalRole.HRGA,
      function: CanonicalFunction.HRGA,
    });
    await expect(
      service.createManualPointAdjustment('hrga-1', {
        targetUserId: 'emp-1',
        workDate: '2026-12-18',
        adjustmentType: 'MANUAL_ADJUSTMENT',
        pointsDelta: 10,
        reasonCategory: 'SPECIAL_CONTRIBUTION',
        reasonNote: 'HRGA tidak boleh mengubah poin teknis pekerjaan langsung.',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('menolak Tutup Buku untuk bulan berjalan (400), menahan bulan lalu (409) bila masih ada item pending (K-06), dan mengunci permanen bila 0 pending setelah tanggal kunci', async () => {
    prismaMock.organizationalAssignment.findFirst.mockResolvedValue({
      role: CanonicalRole.HRGA,
      function: CanonicalFunction.HRGA,
    });

    // Bulan berjalan (2026-12) belum berakhir -> ditolak 400
    await expect(
      service.closeMonthlyPeriod('hrga-1', { periodMonth: '2026-12' }),
    ).rejects.toMatchObject({ status: 400 });

    // Bulan lalu (2026-11) sudah melewati Hari Kerja ke-3 (2026-12-03), tapi masih ada 2 item pending -> ditolak 409
    prismaMock.pointLedgerEntry.count.mockResolvedValueOnce(2);
    await expect(
      service.closeMonthlyPeriod('hrga-1', { periodMonth: '2026-11' }),
    ).rejects.toMatchObject({ status: 409 });

    // Bulan lalu 0 item pending -> berhasil dikunci
    prismaMock.pointLedgerEntry.count.mockResolvedValueOnce(0);
    const closed = await service.closeMonthlyPeriod('hrga-1', { periodMonth: '2026-11' });
    expect(closed.usersLocked).toBe(12);
    expect(schedulerMock.lockMonthlyPointPeriod).toHaveBeenCalledWith('2026-11', 'hrga-1');
  });

  it('Butir 2.14: getAdjustmentContext memetakan allowedModes per peran & memuat objek nyata (tugas disetujui, blocker penghambat, catatan bisa dibatalkan)', async () => {
    prismaMock.organizationalAssignment.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.userId === 'head-eng') {
        return { role: CanonicalRole.HEAD, function: CanonicalFunction.Engineering };
      }
      return {
        role: CanonicalRole.EMPLOYEE,
        function: CanonicalFunction.Engineering,
        jobTitle: 'Backend Developer',
        user: { id: 'emp-1', fullName: 'Budi Santoso', email: 'budi@dutamedia.com' },
      };
    });
    prismaMock.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-1',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        orgContextSnapshot: {
          commitmentMeta: { '1': { eodHinderedByBlockerId: 'blk-1' } },
          additionalWorkMeta: {},
        },
        commitments: [
          {
            id: 'c-1',
            sequenceNo: 1,
            taskText: 'Integrasi modul pembayaran',
            outcome: 'COMPLETED',
            weight: WorkWeight.MEDIUM,
            approvedWeight: WorkWeight.MEDIUM,
            weightApprovalStatus: 'APPROVED',
            priorityLevel: 'NORMAL',
            isHolidayWorkClaim: false,
            isOvertimeClaim: false,
            evidences: [{ id: 'ev-1' }],
            blockers: [],
          },
        ],
        additionalWorks: [],
        overtimeReports: [],
      },
    ]);
    prismaMock.blockerTicket.findMany.mockResolvedValue([
      { id: 'blk-1', description: '[Server Staging Mati] Tidak bisa deploy', severity: 'HIGH', status: 'OPEN' },
    ]);
    prismaMock.pointLedgerEntry.findMany.mockImplementation(async ({ where }: any) => {
      if (where?.reasonCategory === 'BLOCKER_IMPACT_COMPENSATION') return [];
      if (where?.actorUserId) return [{ sourceType: 'MANUAL_ADJUSTMENT', reasonCategory: 'PERFORMANCE_SCALE_BONUS', pointsDelta: 15 }];
      return [
        {
          id: 'le-task-1',
          workDate: new Date('2026-12-17'),
          sourceType: 'OUTPUT_BASE',
          sourceEntityType: 'commitments',
          sourceEntityId: 'c-1',
          pointsDelta: 10,
          status: PointLedgerStatus.APPROVED,
          reasonCategory: 'OUTPUT_COMPLETED',
          reasonNote: 'Selesai',
        },
        {
          id: 'le-nosub-1',
          workDate: new Date('2026-12-16'),
          sourceType: 'PENALTY_NOSUB',
          sourceEntityType: 'users',
          sourceEntityId: 'emp-1',
          pointsDelta: -10,
          status: PointLedgerStatus.APPROVED,
          reasonCategory: 'NO_SUBMISSION_FULL_DAY',
          reasonNote: 'Tidak mengisi laporan',
        },
      ];
    });

    const ctx = await service.getAdjustmentContext('head-eng', 'emp-1', '2026-12');
    expect(ctx.allowedModes).toEqual([
      'TASK_WEIGHT_OR_CLAIM_REVISION',
      'TASK_QUALITY_ADJUSTMENT',
      'PERFORMANCE_SCALE_BONUS',
      'BLOCKER_IMPACT_COMPENSATION',
      'REVERSAL_WRONG_ENTRY',
    ]);
    expect(ctx.approvedTasks).toHaveLength(1);
    expect(ctx.approvedTasks[0].totalEarnedPointsForTask).toBe(10);
    expect(ctx.hinderingBlockers).toHaveLength(1);
    expect(ctx.hinderingBlockers[0].blockerCode).toBe('#BLK-BLK-1');
    expect(ctx.reversibleEntries).toHaveLength(2);
    expect(ctx.monthlyBonusBudget).toEqual({ usedThisMonth: 15, cap: 50, remaining: 35 });

    // HRGA hanya mendapat REVERSAL_WRONG_ENTRY dan daftar reversibleEntries khusus PENALTY_NOSUB
    prismaMock.organizationalAssignment.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.userId === 'hrga-1') {
        return { role: CanonicalRole.HRGA, function: CanonicalFunction.HRGA };
      }
      return {
        role: CanonicalRole.EMPLOYEE,
        function: CanonicalFunction.Engineering,
        jobTitle: 'Backend Developer',
        user: { id: 'emp-1', fullName: 'Budi Santoso', email: 'budi@dutamedia.com' },
      };
    });
    const hrgaCtx = await service.getAdjustmentContext('hrga-1', 'emp-1', '2026-12');
    expect(hrgaCtx.allowedModes).toEqual(['REVERSAL_WRONG_ENTRY']);
    expect(hrgaCtx.reversibleEntries.map((e: any) => e.sourceType)).toEqual(['PENALTY_NOSUB']);
  });

  it('Butir 2.14: menegakkan 6 mode penyesuaian (1A revisi tugas, 1B kualitas kelipatan 5, 2A/2B terkunci positif & kuota bulanan, 3 kompensasi Blocker anti-dobel, 4 pembatalan 1:1 & batasan HRGA)', async () => {
    prismaMock.organizationalAssignment.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.userId === 'head-eng') {
        return { role: CanonicalRole.HEAD, function: CanonicalFunction.Engineering };
      }
      if (where?.userId === 'hrga-1') {
        return { role: CanonicalRole.HRGA, function: CanonicalFunction.HRGA };
      }
      return {
        role: CanonicalRole.EMPLOYEE,
        function: CanonicalFunction.Engineering,
        user: { id: 'emp-1', fullName: 'Budi Santoso' },
      };
    });

    // Tanggal masa depan ditolak 400
    await expect(
      service.createManualPointAdjustment('head-eng', {
        targetUserId: 'emp-1',
        workDate: '2026-12-25',
        adjustmentMode: 'PERFORMANCE_SCALE_BONUS',
        pointsDelta: 10,
        reasonNote: 'Mencoba memasukkan tanggal di masa depan.',
      }),
    ).rejects.toMatchObject({ status: 400 });

    // 1A: TASK_WEIGHT_OR_CLAIM_REVISION memanggil reconcilePostApprovalTaskRevision
    prismaMock.commitment.findUnique.mockResolvedValue({
      id: 'c-1',
      sequenceNo: 1,
      taskText: 'Integrasi modul pembayaran',
      dailyRecord: { userId: 'emp-1', workDate: new Date('2026-12-17'), orgContextSnapshot: {} },
    });
    const rev1A = await service.createManualPointAdjustment('head-eng', {
      targetUserId: 'emp-1',
      workDate: '2026-12-17',
      adjustmentMode: 'TASK_WEIGHT_OR_CLAIM_REVISION',
      sourceEntityType: 'commitments',
      sourceEntityId: 'c-1',
      revisedWeight: WorkWeight.HIGH,
      reasonNote: 'Setelah diperiksa ulang, cakupan integrasi jauh lebih kompleks dari perkiraan awal.',
    });
    expect(engineMock.reconcilePostApprovalTaskRevision).toHaveBeenCalledWith(
      expect.objectContaining({ entityType: 'commitments', entityId: 'c-1', revisedWeight: WorkWeight.HIGH }),
    );
    expect(rev1A.reconciliation?.netDelta).toBe(10);

    // 1B: TASK_QUALITY_ADJUSTMENT tolak bukan kelipatan 5, tolak > +15, tolak potongan > poin diterima tugas
    await expect(
      service.createManualPointAdjustment('head-eng', {
        targetUserId: 'emp-1',
        workDate: '2026-12-17',
        adjustmentMode: 'TASK_QUALITY_ADJUSTMENT',
        sourceEntityType: 'commitments',
        sourceEntityId: 'c-1',
        pointsDelta: 7,
        reasonNote: 'Nilai 7 bukan kelipatan lima.',
      }),
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      service.createManualPointAdjustment('head-eng', {
        targetUserId: 'emp-1',
        workDate: '2026-12-17',
        adjustmentMode: 'TASK_QUALITY_ADJUSTMENT',
        sourceEntityType: 'commitments',
        sourceEntityId: 'c-1',
        pointsDelta: 20,
        reasonNote: 'Melebihi batas penambahan kualitas +15.',
      }),
    ).rejects.toMatchObject({ status: 400 });

    prismaMock.pointLedgerEntry.findMany.mockResolvedValueOnce([{ pointsDelta: 10 }]);
    await expect(
      service.createManualPointAdjustment('head-eng', {
        targetUserId: 'emp-1',
        workDate: '2026-12-17',
        adjustmentMode: 'TASK_QUALITY_ADJUSTMENT',
        sourceEntityType: 'commitments',
        sourceEntityId: 'c-1',
        pointsDelta: -15,
        reasonNote: 'Potongan melebihi total poin tugas 10 poin.',
      }),
    ).rejects.toMatchObject({ status: 400 });

    prismaMock.pointLedgerEntry.findMany.mockResolvedValueOnce([{ pointsDelta: 10 }]);
    const q1B = await service.createManualPointAdjustment('head-eng', {
      targetUserId: 'emp-1',
      workDate: '2026-12-17',
      adjustmentMode: 'TASK_QUALITY_ADJUSTMENT',
      sourceEntityType: 'commitments',
      sourceEntityId: 'c-1',
      pointsDelta: -5,
      reasonNote: 'Ditemukan bug validasi minor yang harus diperbaiki ulang di staging.',
    });
    expect(q1B.entry?.id).toBe('le-adj-1');

    // 2A: PERFORMANCE_SCALE_BONUS terkunci positif (+) & menolak melebihi kuota bulanan Head (50)
    await expect(
      service.createManualPointAdjustment('head-eng', {
        targetUserId: 'emp-1',
        workDate: '2026-12-18',
        adjustmentMode: 'PERFORMANCE_SCALE_BONUS',
        pointsDelta: -10,
        reasonNote: 'Mencoba memberi angka negatif pada skala performa.',
      }),
    ).rejects.toMatchObject({ status: 400 });

    prismaMock.pointLedgerEntry.findMany.mockResolvedValueOnce([
      { sourceType: 'MANUAL_ADJUSTMENT', reasonCategory: 'PERFORMANCE_SCALE_BONUS', pointsDelta: 45 },
    ]);
    await expect(
      service.createManualPointAdjustment('head-eng', {
        targetUserId: 'emp-1',
        workDate: '2026-12-18',
        adjustmentMode: 'PERFORMANCE_SCALE_BONUS',
        pointsDelta: 10,
        reasonNote: 'Akumulasi bulanan akan menjadi 55 melebihi kuota Head 50.',
      }),
    ).rejects.toMatchObject({ status: 400 });

    // 3: BLOCKER_IMPACT_COMPENSATION anti-dobel (409) & valid
    prismaMock.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-1',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        orgContextSnapshot: { commitmentMeta: { '1': { eodHinderedByBlockerId: 'blk-1' } } },
        commitments: [{ id: 'c-1', sequenceNo: 1, blockers: [] }],
        additionalWorks: [],
      },
    ]);
    prismaMock.blockerTicket.findMany.mockResolvedValue([
      { id: 'blk-1', description: '[Server Mati] Produksi terhambat', severity: 'CRITICAL', status: 'OPEN' },
    ]);
    prismaMock.pointLedgerEntry.findMany.mockImplementation(async ({ where }: any) => {
      if (where?.reasonCategory === 'BLOCKER_IMPACT_COMPENSATION') {
        return [{ sourceEntityId: 'blk-1' }];
      }
      return [];
    });
    await expect(
      service.createManualPointAdjustment('head-eng', {
        targetUserId: 'emp-1',
        workDate: '2026-12-18',
        adjustmentMode: 'BLOCKER_IMPACT_COMPENSATION',
        blockerId: 'blk-1',
        pointsDelta: 10,
        reasonNote: 'Mencoba memberi kompensasi kedua kali pada tiket blocker yang sama.',
      }),
    ).rejects.toMatchObject({ status: 409 });

    prismaMock.pointLedgerEntry.findMany.mockResolvedValue([]);
    const blkOk = await service.createManualPointAdjustment('head-eng', {
      targetUserId: 'emp-1',
      workDate: '2026-12-18',
      adjustmentMode: 'BLOCKER_IMPACT_COMPENSATION',
      blockerId: 'blk-1',
      pointsDelta: 15,
      reasonNote: 'Karyawan tertahan 3 hari akibat server staging mati di luar kendali.',
    });
    expect(blkOk.entry?.id).toBe('le-adj-1');

    // 4: REVERSAL_WRONG_ENTRY — HRGA ditolak pada OUTPUT_BASE (403), diizinkan pada PENALTY_NOSUB
    prismaMock.pointLedgerEntry.findUnique.mockResolvedValueOnce({
      id: 'le-out-1',
      userId: 'emp-1',
      workDate: new Date('2026-12-17'),
      sourceType: 'OUTPUT_BASE',
      pointsDelta: 20,
      status: PointLedgerStatus.APPROVED,
      reasonNote: 'Tugas selesai',
    });
    await expect(
      service.createManualPointAdjustment('hrga-1', {
        targetUserId: 'emp-1',
        workDate: '2026-12-18',
        adjustmentMode: 'REVERSAL_WRONG_ENTRY',
        targetLedgerEntryId: 'le-out-1',
        reasonNote: 'HRGA tidak boleh membatalkan poin teknis pekerjaan.',
      }),
    ).rejects.toMatchObject({ status: 403 });

    prismaMock.pointLedgerEntry.findUnique.mockResolvedValueOnce({
      id: 'le-nosub-1',
      userId: 'emp-1',
      workDate: new Date('2026-12-16'),
      sourceType: 'PENALTY_NOSUB',
      pointsDelta: -10,
      status: PointLedgerStatus.APPROVED,
      reasonNote: 'Tidak mengisi laporan harian',
    });
    const hrgaRevOk = await service.createManualPointAdjustment('hrga-1', {
      targetUserId: 'emp-1',
      workDate: '2026-12-18',
      adjustmentMode: 'REVERSAL_WRONG_ENTRY',
      targetLedgerEntryId: 'le-nosub-1',
      reasonNote: 'Surat sakit resmi telah diverifikasi HRGA secara administratif.',
    });
    expect(hrgaRevOk.reversalDelta).toBe(10);
    expect(engineMock.reverseLedgerEntrySafely).toHaveBeenCalledTimes(1);
  });

  it('menyaring hitungan pengajuan tertunda (pendingClosingBlocker) sesuai cakupan divisi Head dan menyertakan penanda isDirector & canReviewDaily', async () => {
    prismaMock.organizationalAssignment.findFirst.mockResolvedValue({
      role: CanonicalRole.HEAD,
      function: CanonicalFunction.Engineering,
    });
    prismaMock.organizationalAssignment.findMany.mockImplementation(async ({ where }: any) => {
      if (where?.directManagerId) return [];
      const allRows = [
        {
          userId: 'head-eng',
          role: CanonicalRole.HEAD,
          function: CanonicalFunction.Engineering,
          jobTitle: 'Head of Engineering',
          effectiveDate: new Date('2026-01-01'),
          endDate: null,
          user: { id: 'head-eng', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com', isActive: true },
        },
        {
          userId: 'emp-eng-1',
          role: CanonicalRole.EMPLOYEE,
          function: CanonicalFunction.Engineering,
          jobTitle: 'Frontend Developer',
          effectiveDate: new Date('2026-01-01'),
          endDate: null,
          user: { id: 'emp-eng-1', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com', isActive: true },
        },
        {
          userId: 'emp-sales-1',
          role: CanonicalRole.EMPLOYEE,
          function: CanonicalFunction.Sales,
          jobTitle: 'Sales Executive',
          effectiveDate: new Date('2026-01-01'),
          endDate: null,
          user: { id: 'emp-sales-1', fullName: 'Bayu Santoso', email: 'sales@dutamedia.com', isActive: true },
        },
      ];
      const allowedFns = where?.AND?.[0]?.OR?.[0]?.function?.in;
      if (Array.isArray(allowedFns)) {
        return allRows.filter((r) => allowedFns.includes(r.function));
      }
      return allRows;
    });

    const countCalls: any[] = [];
    prismaMock.pointLedgerEntry.count.mockImplementation(async (args: any) => {
      countCalls.push(args);
      if (args?.where?.status === PointLedgerStatus.PENDING_DIRECTOR_APPROVAL) return 1;
      return 0;
    });

    const recap = await service.getTeamPointsRecap('head-eng', { periodMonth: '2026-12' });
    expect(recap.capabilities.isDirector).toBe(false);
    expect(recap.capabilities.canReviewDaily).toBe(true);
    expect(recap.pendingClosingBlocker).toEqual({
      pendingManagerCount: 0,
      pendingDirectorCount: 1,
      totalPending: 1,
    });

    // Pastikan query count untuk Head memfilter userId khusus tim Engineering selain dirinya sendiri (tanpa Sales)
    expect(countCalls.length).toBe(2);
    for (const c of countCalls) {
      expect(c.where.userId).toEqual({ in: ['emp-eng-1'] });
    }
  });

  it('membatasi Rekap Poin Tim, konteks penyesuaian, dan ekspor CSV milik PM khusus ke karyawan & poin tugas pada proyek yang dipimpinnya', async () => {
    // Bambang (PM WP-CORE & PRJ-CORE, bukan Head dan tanpa bawahan struktural)
    prismaMock.organizationalAssignment.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.userId === 'pm-bambang') {
        return { role: CanonicalRole.SUPERVISOR, function: CanonicalFunction.Engineering };
      }
      if (where?.userId === 'emp-aditya') {
        return {
          role: CanonicalRole.EMPLOYEE,
          function: CanonicalFunction.Engineering,
          jobTitle: 'Frontend Developer',
          user: { id: 'emp-aditya', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
        };
      }
      return {
        role: CanonicalRole.EMPLOYEE,
        function: CanonicalFunction.Engineering,
        jobTitle: 'Backend Developer',
        user: { id: 'emp-siti', fullName: 'Siti Rahma', email: 'dev.backend@dutamedia.com' },
      };
    });

    prismaMock.projectAuthorityMapping.findMany.mockResolvedValue([
      { projectCode: 'WP-CORE', projectName: 'WorkPulse Core', involvedFunctions: [CanonicalFunction.Engineering] },
      { projectCode: 'PRJ-CORE', projectName: 'Core Banking', involvedFunctions: [CanonicalFunction.Engineering] },
    ]);

    // Hanya Aditya yang punya tugas di WP-CORE; Siti hanya mengerjakan PRJ-MOBILE (bukan proyek Bambang)
    prismaMock.dailyAccountabilityRecord.findMany.mockImplementation(async ({ where }: any) => {
      const all = [
        {
          id: 'rec-adit-1',
          userId: 'emp-aditya',
          workDate: new Date('2026-12-24'),
          orgContextSnapshot: {
            commitmentMeta: {
              1: { projectCode: 'WP-CORE', eodHindranceUpdated: true, eodHinderedByBlockerId: 'blk-wifi' },
              2: { projectCode: 'PRJ-MOBILE' },
            },
            additionalWorkMeta: {
              'aw-wp-1': { projectCode: 'WP-CORE' },
            },
          },
          commitments: [
            { id: 'c-wp-1', sequenceNo: 1, outcome: 'COMPLETED', weight: WorkWeight.HIGH, approvedWeight: WorkWeight.HIGH, blockers: [] },
            { id: 'c-mob-2', sequenceNo: 2, outcome: 'COMPLETED', weight: WorkWeight.LOW, approvedWeight: WorkWeight.LOW, blockers: [] },
          ],
          additionalWorks: [
            { id: 'aw-wp-1', outcome: 'COMPLETED', weight: WorkWeight.MEDIUM, approvedWeight: WorkWeight.MEDIUM },
          ],
          overtimeReports: [
            { id: 'ot-wp-1', projectCode: 'WP-CORE', reportType: 'NEW_OVERTIME_TASK', outcome: 'COMPLETED', weight: WorkWeight.HIGH, approvedWeight: WorkWeight.HIGH },
          ],
        },
        {
          id: 'rec-siti-1',
          userId: 'emp-siti',
          workDate: new Date('2026-12-24'),
          orgContextSnapshot: { commitmentMeta: { 1: { projectCode: 'PRJ-MOBILE' } } },
          commitments: [
            { id: 'c-siti-mob', sequenceNo: 1, outcome: 'COMPLETED', weight: WorkWeight.HIGH, approvedWeight: WorkWeight.HIGH, blockers: [] },
          ],
          additionalWorks: [],
          overtimeReports: [],
        },
      ];
      if (where?.userId) return all.filter((r) => r.userId === where.userId);
      return all;
    });

    prismaMock.organizationalAssignment.findMany.mockImplementation(async ({ where }: any) => {
      if (where?.directManagerId) return [];
      const rows = [
        {
          userId: 'emp-aditya',
          role: CanonicalRole.EMPLOYEE,
          function: CanonicalFunction.Engineering,
          jobTitle: 'Frontend Developer',
          effectiveDate: new Date('2026-01-01'),
          endDate: null,
          user: { id: 'emp-aditya', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com', status: 'ACTIVE' },
        },
        {
          userId: 'emp-siti',
          role: CanonicalRole.EMPLOYEE,
          function: CanonicalFunction.Engineering,
          jobTitle: 'Backend Developer',
          effectiveDate: new Date('2026-01-01'),
          endDate: null,
          user: { id: 'emp-siti', fullName: 'Siti Rahma', email: 'dev.backend@dutamedia.com', status: 'ACTIVE' },
        },
      ];
      const allowedIds = where?.AND?.[0]?.OR?.[0]?.userId?.in;
      if (Array.isArray(allowedIds)) {
        return rows.filter((r) => allowedIds.includes(r.userId));
      }
      return rows;
    });

    // Campuran poin Aditya: tugas WP-CORE (+20, +10, +5 lembur, +15 bonus PM Bambang) vs poin luar proyek (+5 tugas PRJ-MOBILE, +2 disiplin, +20 blocker, -5 penalti, +10 bonus Head)
    prismaMock.pointLedgerEntry.findMany.mockResolvedValue([
      { userId: 'emp-aditya', sourceType: 'OUTPUT_BASE', sourceEntityId: 'c-wp-1', pointsDelta: 20, status: PointLedgerStatus.APPROVED },
      { userId: 'emp-aditya', sourceType: 'OUTPUT_BASE', sourceEntityId: 'aw-wp-1', pointsDelta: 10, status: PointLedgerStatus.APPROVED },
      { userId: 'emp-aditya', sourceType: 'OVERTIME_BONUS', sourceEntityId: 'ot-wp-1', pointsDelta: 5, status: PointLedgerStatus.APPROVED },
      { userId: 'emp-aditya', sourceType: 'PROJECT_CONTRIBUTION', projectCode: 'WP-CORE', actorUserId: 'pm-bambang', pointsDelta: 15, status: PointLedgerStatus.APPROVED },
      { userId: 'emp-aditya', sourceType: 'OUTPUT_BASE', sourceEntityId: 'c-mob-2', pointsDelta: 5, status: PointLedgerStatus.APPROVED },
      { userId: 'emp-aditya', sourceType: 'DISCIPLINE_ONTIME', sourceEntityId: 'rec-adit-1', pointsDelta: 2, status: PointLedgerStatus.APPROVED },
      { userId: 'emp-aditya', sourceType: 'BLOCKER_PIC', sourceEntityId: 'blk-1', pointsDelta: 20, status: PointLedgerStatus.APPROVED },
      { userId: 'emp-aditya', sourceType: 'PENALTY_CARRYOVER', sourceEntityId: 'c-wp-1', pointsDelta: -5, status: PointLedgerStatus.APPROVED },
      { userId: 'emp-aditya', sourceType: 'MANUAL_ADJUSTMENT', sourceEntityId: 'emp-aditya', pointsDelta: 10, status: PointLedgerStatus.APPROVED },
    ]);

    const recap = await service.getTeamPointsRecap('pm-bambang', { periodMonth: '2026-12' });
    // Siti tidak muncul karena tidak punya tugas di WP-CORE / PRJ-CORE
    expect(recap.rows).toHaveLength(1);
    const aditRow = recap.rows[0];
    expect(aditRow.userId).toBe('emp-aditya');
    expect(aditRow.isProjectScopedOnly).toBe(true);
    expect(aditRow.scopedProjectCodes).toEqual(['WP-CORE']);
    expect(aditRow.projectTasksCount).toBe(3); // c-wp-1 + aw-wp-1 + ot-wp-1
    // Poin hanya dari WP-CORE: 20 + 10 + 5 + 15 = 50 (tidak termasuk +5 PRJ-MOBILE, +2 disiplin, +20 blocker, -5 penalti, +10 manual Head!)
    expect(aditRow.grossPositivePoints).toBe(50);
    expect(aditRow.totalPenaltyPoints).toBe(0);
    expect(aditRow.netPoints).toBe(50);
    expect(aditRow.achievementPercent).toBeNull();
    expect(aditRow.weightDistribution).toEqual({ LOW: 0, MEDIUM: 1, HIGH: 2, VERY_HIGH: 0 });
    expect(aditRow.blockedTasksCount).toBe(1);
    expect(aditRow.blockedWorkdaysCount).toBe(1);
    // Tidak membocorkan banner pending/penalti karyawan non-struktural
    expect(recap.pendingClosingBlocker.totalPending).toBe(0);

    // Konteks Sesuaikan Poin untuk PM hanya membuka mode PROJECT_CONTRIBUTION dan hanya proyek WP-CORE (bukan PRJ-CORE)
    const ctx = await service.getAdjustmentContext('pm-bambang', 'emp-aditya', '2026-12');
    expect(ctx.allowedModes).toEqual(['PROJECT_CONTRIBUTION']);
    expect(ctx.ledProjects.map((p: any) => p.projectCode)).toEqual(['WP-CORE']);

    // Konteks Sesuaikan Poin ditolak 403 untuk Siti yang tidak punya tugas di proyek Bambang
    await expect(
      service.getAdjustmentContext('pm-bambang', 'emp-siti', '2026-12'),
    ).rejects.toMatchObject({ status: 403 });

    // Ekspor CSV khusus PM proyek memakai kolom bersih tanpa kolom kosong target/persen/penalti
    const csv = await service.exportTeamPointsCsv('pm-bambang', { periodMonth: '2026-12' });
    expect(csv.filename).toBe('rekap-poin-proyek-2026-12.csv');
    expect(csv.csvContent).toContain('Nama Karyawan,Jabatan,Divisi,Proyek,Jumlah Tugas Proyek,Poin Proyek (+)');
    expect(csv.csvContent).toContain('WP-CORE,3,50');
    expect(csv.csvContent).not.toContain('Target Bulanan');
    expect(csv.csvContent).not.toContain('Siti Rahma');
  });
});
