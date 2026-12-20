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
        count: vi.fn().mockResolvedValue(0),
      },
      commitment: { findMany: vi.fn().mockResolvedValue([]) },
      additionalWork: { findMany: vi.fn().mockResolvedValue([]) },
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

    const recap = await service.getTeamPointsRecap('hrga-1', { periodMonth: '2026-12' });
    expect(recap.isTrialPeriod).toBe(true);
    expect(recap.rows.map((r: any) => r.fullName)).toEqual(['Adi Pratama', 'Zara Putri']);
    expect(recap.rows[0].weightDistribution).toEqual({ LOW: 0, MEDIUM: 1, HIGH: 1, VERY_HIGH: 0 });
    expect(recap.summary.totalWeightDistribution).toEqual({ LOW: 0, MEDIUM: 1, HIGH: 1, VERY_HIGH: 1 });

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
});
