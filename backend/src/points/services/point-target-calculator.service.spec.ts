import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  CanonicalRole,
  EmploymentStatus,
  PointTargetTier,
  PolicyCategory,
} from '@prisma/client';
import { PointTargetCalculatorService } from './point-target-calculator.service';
import { CANONICAL_POLICY_FALLBACKS } from '../../policy/policy.constants';

describe('PointTargetCalculatorService (Fase 3.3)', () => {
  let prismaMock: any;
  let policyServiceMock: any;
  let service: PointTargetCalculatorService;

  beforeEach(() => {
    prismaMock = {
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
        findMany: vi.fn().mockResolvedValue([]),
      },
    };
    policyServiceMock = {
      getActivePolicy: vi.fn().mockResolvedValue({
        configurationValues: CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM],
      }),
    };
    service = new PointTargetCalculatorService(prismaMock, policyServiceMock);
  });

  it('menghitung target standar 500 poin untuk staf aktif 20 hari kerja tanpa libur/cuti (mis. Nov 2026: 21 hari kerja - 1 libur = 20 hari -> 500)', async () => {
    // November 2026 memiliki 21 hari Senin–Jumat; dengan 1 hari libur -> 20 hari aktif -> 20 × (500/20) = 500
    prismaMock.companyHoliday.findMany.mockResolvedValue([
      { holidayDate: new Date('2026-11-10') },
    ]);
    prismaMock.organizationalAssignment.findMany.mockResolvedValue([
      {
        role: CanonicalRole.EMPLOYEE,
        employmentStatus: EmploymentStatus.PERMANENT,
        pointTargetTier: PointTargetTier.STAFF_SENIOR,
        effectiveDate: new Date('2026-01-01'),
        endDate: null,
      },
    ]);

    const res = await service.calculateMonthlyTarget('user-1', '2026-11');
    expect(res.totalCalendarWorkdaysInMonth).toBe(21);
    expect(res.holidayCountInMonth).toBe(1);
    expect(res.activeWorkdays).toBe(20);
    expect(res.monthlyTargetPoints).toBe(500);
    expect(res.isExempt).toBe(false);
    expect(res.targetTierSummary).toContain('Staf / Senior / Spesialis');
  });

  it('menurunkan target bulanan secara adil untuk 2 hari libur nasional, cuti resmi 4 hari, dan dispensasi 1 hari', async () => {
    // Desember 2026 punya 23 hari Senin–Jumat: 2 libur nasional + 4 cuti + 1 dispensasi = 16 hari aktif -> 16 × 25 = 400
    prismaMock.companyHoliday.findMany.mockResolvedValue([
      { holidayDate: new Date('2026-12-25') },
      { holidayDate: new Date('2026-12-24') },
    ]);
    prismaMock.leaveRequest.findMany.mockResolvedValue([
      { startDate: new Date('2026-12-07'), endDate: new Date('2026-12-10') }, // Sen–Kam (4 hari)
    ]);
    prismaMock.boundedExemption.findMany.mockResolvedValue([
      { startDate: new Date('2026-12-14'), endDate: new Date('2026-12-14') }, // Sen (1 hari)
    ]);
    prismaMock.organizationalAssignment.findMany.mockResolvedValue([
      {
        role: CanonicalRole.EMPLOYEE,
        employmentStatus: EmploymentStatus.PERMANENT,
        pointTargetTier: PointTargetTier.STAFF_SENIOR,
        effectiveDate: new Date('2026-01-01'),
        endDate: null,
      },
    ]);

    const res = await service.calculateMonthlyTarget('user-1', '2026-12');
    expect(res.totalCalendarWorkdaysInMonth).toBe(23);
    expect(res.holidayCountInMonth).toBe(2);
    expect(res.leaveDaysCount).toBe(4);
    expect(res.exemptionDaysCount).toBe(1);
    expect(res.activeWorkdays).toBe(16);
    expect(res.monthlyTargetPoints).toBe(400);
  });

  it('menghitung perpindahan kelompok target di tengah bulan (8 hari Magang 350 + 12 hari Staf 500 = 440 poin)', async () => {
    // Februari 2026 punya tepat 20 hari kerja (Sen–Jum: 2..6, 9..13, 16..20, 23..27)
    // Hari kerja ke-1 s.d. ke-8: 2026-02-02 s.d. 2026-02-11 (8 hari kerja -> 8 × 17.5 = 140)
    // Hari kerja ke-9 s.d. ke-20: 2026-02-12 s.d. 2026-02-27 (12 hari kerja -> 12 × 25 = 300)
    // Total = 440 poin
    prismaMock.organizationalAssignment.findMany.mockResolvedValue([
      {
        role: CanonicalRole.EMPLOYEE,
        employmentStatus: EmploymentStatus.INTERN,
        pointTargetTier: PointTargetTier.JUNIOR_INTERN,
        effectiveDate: new Date('2026-01-01'),
        endDate: new Date('2026-02-11'),
      },
      {
        role: CanonicalRole.EMPLOYEE,
        employmentStatus: EmploymentStatus.PERMANENT,
        pointTargetTier: PointTargetTier.STAFF_SENIOR,
        effectiveDate: new Date('2026-02-12'),
        endDate: null,
      },
    ]);

    const res = await service.calculateMonthlyTarget('user-promo', '2026-02');
    expect(res.activeWorkdays).toBe(20);
    expect(res.tierDayBreakdown[PointTargetTier.JUNIOR_INTERN]).toBe(8);
    expect(res.tierDayBreakdown[PointTargetTier.STAFF_SENIOR]).toBe(12);
    expect(res.monthlyTargetPoints).toBe(440);
    expect(res.targetTierSummary).toContain('8 hari');
    expect(res.targetTierSummary).toContain('12 hari');
    expect(res.targetTierSummary).not.toContain('350 poin');
    expect(res.targetTierSummary).not.toContain('500 poin');
  });

  it('menghitung otomatis Junior Developer (meski kolom lama STAFF_SENIOR) sebagai target Magang / Junior', async () => {
    prismaMock.organizationalAssignment.findMany.mockResolvedValue([
      {
        role: CanonicalRole.EMPLOYEE,
        employmentStatus: EmploymentStatus.PERMANENT,
        jobTitle: 'Junior Developer',
        pointTargetTier: PointTargetTier.STAFF_SENIOR,
        effectiveDate: new Date('2026-02-01'),
        endDate: null,
      },
    ]);

    const res = await service.calculateMonthlyTarget('user-jr-auto', '2026-02');
    expect(res.activeWorkdays).toBe(20);
    expect(res.tierDayBreakdown[PointTargetTier.JUNIOR_INTERN]).toBe(20);
    expect(res.monthlyTargetPoints).toBe(350);
    expect(res.targetTierSummary).toBe('Magang / Junior');
  });

  it('menghitung karyawan baru masuk tengah bulan (10 hari kerja aktif -> 250 poin)', async () => {
    // Februari 2026: masuk tanggal 16 Feb (16..20 + 23..27 = 10 hari kerja) -> 10 × 25 = 250
    prismaMock.organizationalAssignment.findMany.mockResolvedValue([
      {
        role: CanonicalRole.EMPLOYEE,
        employmentStatus: EmploymentStatus.CONTRACT,
        pointTargetTier: PointTargetTier.STAFF_SENIOR,
        effectiveDate: new Date('2026-02-16'),
        endDate: null,
      },
    ]);

    const res = await service.calculateMonthlyTarget('user-new', '2026-02');
    expect(res.activeWorkdays).toBe(10);
    expect(res.monthlyTargetPoints).toBe(250);
  });

  it('menghasilkan status Dikecualikan (isExempt=true) jika tier EXEMPT (Direktur/Admin) atau 0 hari kerja aktif', async () => {
    prismaMock.organizationalAssignment.findMany.mockResolvedValue([
      {
        role: CanonicalRole.CEO_MANAGEMENT,
        employmentStatus: EmploymentStatus.PERMANENT,
        pointTargetTier: PointTargetTier.EXEMPT,
        effectiveDate: new Date('2026-01-01'),
        endDate: null,
      },
    ]);

    const res = await service.calculateMonthlyTarget('ceo-1', '2026-02');
    expect(res.isExempt).toBe(true);
    expect(res.activeWorkdays).toBe(0);
    expect(res.monthlyTargetPoints).toBe(0);
    expect(res.targetTierSummary).toBe('Dikecualikan');
    expect(service.classifyPerformanceCategory(0, true)).toBe('Dikecualikan');
  });

  it('meng-clamp persentase capaian minimal 0% saat skor bersih negatif dan mengklasifikasikan 4 kategori rapor', () => {
    expect(service.calculateAchievementPercent(-40, 500, false)).toBe(0);
    expect(service.calculateAchievementPercent(566, 500, false)).toBe(113.2);
    expect(service.classifyPerformanceCategory(113.2, false)).toBe('Sangat Baik');
    expect(service.classifyPerformanceCategory(100, false)).toBe('Baik');
    expect(service.classifyPerformanceCategory(84, false)).toBe('Perlu Pembinaan');
    expect(service.classifyPerformanceCategory(60, false)).toBe('Di Bawah Standar');
  });

  it('menghitung hari kerja ke-3 Tutup Buku serta selisih hari kerja melewati akhir pekan dan hari libur', () => {
    const holidays = new Set<string>(['2027-01-01']); // Jumat 1 Jan libur
    // Jan 2027: 1=Jum(libur), 2=Sab, 3=Min, 4=Sen(HK1), 5=Sel(HK2), 6=Rab(HK3)
    expect(service.getNthWorkdayOfMonth('2027-01', 3, holidays)).toBe('2027-01-06');
    // Dari Kamis 2026-12-31 ke Selasa 2027-01-05 (1 Jan libur, 2-3 akhir pekan): 4 Jan (1), 5 Jan (2) -> 2 hari kerja
    expect(service.countWorkdaysAfter('2026-12-31', '2027-01-05', holidays)).toBe(2);
  });

  it('countBlockedImpactForUsersInMonth: hanya menghitung tugas tertahan (bukan selesai & bukan resolving), dedup chainRootId, dan hitung hari kerja terdampak', async () => {
    prismaMock.dailyAccountabilityRecord = {
      findMany: vi.fn().mockResolvedValue([
        {
          userId: 'u-1',
          workDate: new Date('2026-12-01'),
          orgContextSnapshot: {
            commitmentMeta: {
              1: { linkedBlockerId: 'blk-h1', resolvingBlockerId: null },
              2: { linkedBlockerId: null, resolvingBlockerId: 'blk-res-1' }, // mengerjakan blocker -> tidak dihitung
              3: { linkedBlockerId: 'blk-h2', resolvingBlockerId: null }, // COMPLETED -> tidak dihitung
            },
            additionalWorkMeta: {
              'aw-res': {}, // AW hanya mengerjakan blocker -> tidak dihitung
              'aw-hinder': { eodHinderedByBlockerId: 'blk-h3' }, // terhambat saat EOD -> dihitung
            },
          },
          commitments: [
            { id: 'c1', sequenceNo: 1, chainRootId: 'root-1', outcome: 'PARTIALLY_COMPLETED', blockers: [] },
            { id: 'c2', sequenceNo: 2, chainRootId: 'root-2', outcome: 'PARTIALLY_COMPLETED', blockers: [] },
            { id: 'c3', sequenceNo: 3, chainRootId: 'root-3', outcome: 'COMPLETED', blockers: [] },
          ],
          additionalWorks: [
            { id: 'aw-res', chainRootId: 'aw-res', outcome: 'PARTIALLY_COMPLETED' },
            { id: 'aw-hinder', chainRootId: 'aw-hinder', outcome: 'NOT_COMPLETED' },
          ],
        },
        {
          userId: 'u-1',
          workDate: new Date('2026-12-02'),
          orgContextSnapshot: {
            commitmentMeta: {
              1: { linkedBlockerId: 'blk-h1', resolvingBlockerId: null },
            },
            additionalWorkMeta: {},
          },
          commitments: [
            { id: 'c1-d2', sequenceNo: 1, chainRootId: 'root-1', outcome: 'NOT_COMPLETED', blockers: [] }, // chainRootId sama
          ],
          additionalWorks: [],
        },
      ]),
    };

    const impactMap = await service.countBlockedImpactForUsersInMonth(['u-1'], '2026-12');
    expect(impactMap.get('u-1')).toEqual({
      blockedTasksCount: 2, // root-1 (dedup 2 hari) + aw-hinder
      blockedWorkdaysCount: 2, // 2026-12-01 & 2026-12-02
    });
  });
});
