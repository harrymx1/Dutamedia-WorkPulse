import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  BlockerSeverity,
  BlockerStatus,
  CanonicalFunction,
  CanonicalRole,
  CommitmentOutcome,
  EmploymentStatus,
  PointLedgerStatus,
  PointTargetTier,
  PolicyCategory,
  SlaClockMode,
  WorkWeight,
} from '@prisma/client';
import { PointDailySchedulerService } from './point-daily-scheduler.service';
import { PointTargetCalculatorService } from './point-target-calculator.service';
import { CANONICAL_POLICY_FALLBACKS } from '../../policy/policy.constants';
import { OperatingHoursCalculator } from '../../daily/services/operating-hours.calculator';

describe('PointDailySchedulerService (Fase 3.3 — Penjadwal 00:15 WIB)', () => {
  let prismaMock: any;
  let clockMock: any;
  let policyServiceMock: any;
  let targetCalc: PointTargetCalculatorService;
  let engineMock: any;
  let scheduler: PointDailySchedulerService;

  beforeEach(() => {
    const notifications: any[] = [];
    const closings: any[] = [];

    prismaMock = {
      _notifications: notifications,
      _closings: closings,
      companyHoliday: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      leaveRequest: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      boundedExemption: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      blockerTicket: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      user: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      dailyAccountabilityRecord: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      pointLedgerEntry: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      },
      organizationalAssignment: {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
      },
      monthlyPointClosing: {
        count: vi.fn().mockResolvedValue(0),
        upsert: vi.fn().mockImplementation(async ({ create }: any) => {
          closings.push(create);
          return create;
        }),
      },
      commitment: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      additionalWork: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      notification: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          notifications.push(data);
          return { id: `notif-${notifications.length}`, ...data };
        }),
      },
    };

    clockMock = {
      now: vi.fn().mockReturnValue(new Date('2027-01-06T00:15:00+07:00')),
      todayString: vi.fn().mockReturnValue('2027-01-06'),
    };

    policyServiceMock = {
      getActivePolicy: vi.fn().mockImplementation(async (cat: PolicyCategory) => ({
        configurationValues: CANONICAL_POLICY_FALLBACKS[cat],
      })),
    };

    targetCalc = new PointTargetCalculatorService(prismaMock, policyServiceMock);

    engineMock = {
      isBeforeEffectiveStartDate: vi.fn().mockImplementation((dateStr: string, cfg: any) => {
        return dateStr < (cfg.pointsEffectiveStartDate || '2026-12-16');
      }),
      awardBlockerPicPoints: vi.fn().mockResolvedValue({ blockerId: 'blk-1', finalBasePoints: 12 }),
      recordNoSubmissionPenalty: vi.fn().mockResolvedValue({ id: 'le-nosub', pointsDelta: -5 }),
      recordBlockerSlaBreachPenalty: vi.fn().mockResolvedValue({ id: 'le-sla', pointsDelta: -5 }),
      evaluateOverdueInternalPauses: vi.fn().mockResolvedValue(1),
      resolvePointReviewerUserIds: vi.fn().mockResolvedValue(['mgr-1']),
    };

    scheduler = new PointDailySchedulerService(
      prismaMock,
      clockMock,
      policyServiceMock,
      targetCalc,
      engineMock,
      new OperatingHoursCalculator(),
    );
  });

  it('mencairkan poin PIC Blocker otomatis setelah melewati >= 2 hari kerja (mengabaikan akhir pekan & libur) untuk status RESOLVED & ACCEPTED_RISK', async () => {
    const holidays = new Set<string>(['2027-01-01']); // Jumat libur
    // Hari ini: Selasa 2027-01-05 (HK2 setelah 31 Des 2026)
    prismaMock.blockerTicket.findMany.mockResolvedValue([
      { id: 'blk-mature', resolvedAt: new Date('2026-12-31T10:00:00+07:00') }, // 2 HK (4 Jan, 5 Jan) -> cair!
      { id: 'blk-fresh', resolvedAt: new Date('2027-01-04T15:00:00+07:00') }, // baru 1 HK (5 Jan) -> belum cair
    ]);

    const released = await scheduler.releaseMatureBlockerPicPoints(
      '2027-01-05',
      holidays,
      CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM],
    );

    expect(released).toBe(1);
    expect(engineMock.awardBlockerPicPoints).toHaveBeenCalledTimes(1);
    expect(engineMock.awardBlockerPicPoints).toHaveBeenCalledWith(
      'blk-mature',
      'AUTO_2_WORKDAYS',
      null,
    );
  });

  it('mendeteksi Tidak Lapor kemarin (FULL_DAY, ONE_SESSION lupa sore, ONE_SESSION lupa pagi/Decision #7) sambil mengecualikan EXEMPT dan 0 Komitmen disetujui', async () => {
    // Hari ini: Kamis 2026-12-17 -> evaluasi Rabu 2026-12-16
    prismaMock.user.findMany.mockResolvedValue([
      {
        id: 'u-full-miss',
        orgAssignments: [{ role: CanonicalRole.EMPLOYEE, employmentStatus: EmploymentStatus.PERMANENT, pointTargetTier: PointTargetTier.STAFF_SENIOR }],
      },
      {
        id: 'u-eod-miss',
        orgAssignments: [{ role: CanonicalRole.EMPLOYEE, employmentStatus: EmploymentStatus.PERMANENT, pointTargetTier: PointTargetTier.STAFF_SENIOR }],
      },
      {
        id: 'u-morning-miss',
        orgAssignments: [{ role: CanonicalRole.EMPLOYEE, employmentStatus: EmploymentStatus.PERMANENT, pointTargetTier: PointTargetTier.STAFF_SENIOR }],
      },
      {
        id: 'u-zero-approved',
        orgAssignments: [{ role: CanonicalRole.EMPLOYEE, employmentStatus: EmploymentStatus.PERMANENT, pointTargetTier: PointTargetTier.STAFF_SENIOR }],
      },
      {
        id: 'u-ceo-exempt',
        orgAssignments: [{ role: CanonicalRole.CEO_MANAGEMENT, employmentStatus: EmploymentStatus.PERMANENT, pointTargetTier: PointTargetTier.EXEMPT }],
      },
    ]);

    prismaMock.dailyAccountabilityRecord.findMany.mockResolvedValue([
      { id: 'r-2', userId: 'u-eod-miss', morningSubmittedAt: new Date(), eodSubmittedAt: null, zeroCommitmentReviewStatus: null, additionalWorks: [] },
      { id: 'r-3', userId: 'u-morning-miss', morningSubmittedAt: null, eodSubmittedAt: new Date(), zeroCommitmentReviewStatus: null, additionalWorks: [{ id: 'aw-1' }] },
      { id: 'r-4', userId: 'u-zero-approved', morningSubmittedAt: new Date(), eodSubmittedAt: null, zeroCommitmentReviewStatus: 'APPROVED', additionalWorks: [] },
    ]);

    const count = await scheduler.detectYesterdayNoSubmissions(
      '2026-12-17',
      new Set<string>(),
      CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM],
    );

    expect(count).toBe(3);
    expect(engineMock.recordNoSubmissionPenalty).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u-full-miss', workDateStr: '2026-12-16', scope: 'FULL_DAY' }),
    );
    expect(engineMock.recordNoSubmissionPenalty).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u-eod-miss', workDateStr: '2026-12-16', scope: 'ONE_SESSION' }),
    );
    expect(engineMock.recordNoSubmissionPenalty).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u-morning-miss', workDateStr: '2026-12-16', scope: 'ONE_SESSION' }),
    );
  });

  it('memindai Blocker aktif termasuk tiket LOW 24 jam yang sudah lewat batas waktu serta Jeda Internal', async () => {
    const now = new Date('2026-12-22T15:00:00+07:00');
    prismaMock.blockerTicket.findMany.mockResolvedValue([
      {
        id: 'blk-low-late',
        assignedOwnerId: 'pic-1',
        severity: BlockerSeverity.LOW, // 24 jam kerja (3 hari kerja)
        status: BlockerStatus.IN_PROGRESS,
        slaClockMode: SlaClockMode.BUSINESS_HOURS,
        raisedAt: new Date('2026-12-15T09:00:00+07:00'), // sudah > 5 hari kerja = > 40 jam kerja!
        pauseLogs: [],
      },
    ]);

    const res = await scheduler.evaluateBlockerSlaAndPausePenalties(now, new Set<string>());
    expect(res.blockerSlaPenalized).toBe(1);
    expect(res.internalPausePenalized).toBe(1);
    expect(engineMock.recordBlockerSlaBreachPenalty).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'blk-low-late' }),
      now,
    );
  });

  it('mengirim pengingat Hari Kerja ke-2 ke atasan peninjau & eskalasi Hari Kerja ke-4 ke Head + HRGA (K-06)', async () => {
    const now = new Date('2026-12-22T00:15:00+07:00'); // Selasa 22 Des
    prismaMock.pointLedgerEntry.findMany.mockResolvedValue([
      // Kamis 17 Des -> 18 (1), 21 (2), 22 (3) = 3 hari kerja -> Pengingat D2 ke mgr-1
      {
        id: 'le-d2',
        userId: 'emp-1',
        workDate: new Date('2026-12-17'),
        status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
        user: { id: 'emp-1', fullName: 'Budi' },
      },
      // Rabu 16 Des -> 17 (1), 18 (2), 21 (3), 22 (4) = 4 hari kerja -> Eskalasi D4 ke Head + HRGA
      {
        id: 'le-d4',
        userId: 'emp-2',
        workDate: new Date('2026-12-16'),
        status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
        user: { id: 'emp-2', fullName: 'Siti' },
      },
    ]);

    prismaMock.organizationalAssignment.findFirst.mockResolvedValue({
      function: CanonicalFunction.Engineering,
    });
    prismaMock.organizationalAssignment.findMany.mockImplementation(async ({ where }: any) => {
      if (where?.role === CanonicalRole.HRGA) return [{ userId: 'hrga-1' }];
      if (where?.role === CanonicalRole.HEAD) return [{ userId: 'head-eng' }];
      return [];
    });

    const res = await scheduler.sendPendingReviewRemindersAndEscalations(
      now,
      '2026-12-22',
      new Set<string>(),
    );

    expect(res.reviewRemindersD2Sent).toBe(1);
    expect(res.reviewEscalationsD4Sent).toBe(2); // head-eng & hrga-1
    expect(
      prismaMock._notifications.some(
        (n: any) => n.triggerType === 'POINT_REVIEW_REMINDER_D2' && n.recipientUserId === 'mgr-1',
      ),
    ).toBe(true);
    expect(
      prismaMock._notifications.some(
        (n: any) => n.triggerType === 'POINT_REVIEW_ESCALATED_D4' && n.recipientUserId === 'head-eng',
      ),
    ).toBe(true);
  });

  it('MENAHAN Tutup Buku pada Hari Kerja ke-3 bila masih ada item PENDING_MANAGER_REVIEW (K-06)', async () => {
    const holidays = new Set<string>(['2027-01-01']); // Hari Kerja ke-3 Jan 2027 = 2027-01-06
    const now = new Date('2027-01-06T00:15:00+07:00');
    prismaMock.pointLedgerEntry.count.mockResolvedValue(3); // masih ada 3 item tertunda di 2026-12
    prismaMock.organizationalAssignment.findMany.mockResolvedValue([{ userId: 'ceo-1' }]);

    const res = await scheduler.evaluateAndLockPreviousMonthClosing(
      now,
      '2027-01-06',
      holidays,
      CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM],
    );

    expect(res.action).toBe('HELD_PENDING_ITEMS');
    expect(res.periodMonth).toBe('2026-12');
    expect(prismaMock._closings).toHaveLength(0);
    expect(
      prismaMock._notifications.some((n: any) => n.triggerType === 'POINT_MONTHLY_CLOSING_HELD'),
    ).toBe(true);
  });

  it('MENGUNCI Tutup Buku permanen ke monthly_point_closings pada Hari Kerja ke-3 saat 0 item tertunda', async () => {
    const holidays = new Set<string>(['2027-01-01']);
    const now = new Date('2027-01-06T00:15:00+07:00');
    prismaMock.pointLedgerEntry.count.mockResolvedValue(0);
    prismaMock.organizationalAssignment.findMany.mockResolvedValue([
      {
        userId: 'emp-1',
        role: CanonicalRole.EMPLOYEE,
        employmentStatus: EmploymentStatus.PERMANENT,
        pointTargetTier: PointTargetTier.STAFF_SENIOR,
        effectiveDate: new Date('2026-01-01'),
        endDate: null,
      },
    ]);
    prismaMock.pointLedgerEntry.findMany.mockResolvedValue([
      { pointsDelta: 520 },
      { pointsDelta: -10 },
    ]);
    prismaMock.commitment.findMany.mockResolvedValue([
      { weight: WorkWeight.HIGH, approvedWeight: WorkWeight.HIGH },
      { weight: WorkWeight.MEDIUM, approvedWeight: null },
    ]);

    const res = await scheduler.evaluateAndLockPreviousMonthClosing(
      now,
      '2027-01-06',
      holidays,
      CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM],
    );

    expect(res.action).toBe('LOCKED');
    expect(res.periodMonth).toBe('2026-12');
    expect(res.usersLocked).toBe(1);
    expect(prismaMock._closings).toHaveLength(1);
    expect(prismaMock._closings[0].grossPositivePoints).toBe(520);
    expect(prismaMock._closings[0].totalPenaltyPoints).toBe(10);
    expect(prismaMock._closings[0].netPoints).toBe(510);
    expect(prismaMock._closings[0].weightDistribution).toEqual({
      LOW: 0,
      MEDIUM: 1,
      HIGH: 1,
      VERY_HIGH: 0,
    });
  });

  it('Fase 5: membersihkan berkas draf yatim >24 jam beserta objek fisiknya di storage', async () => {
    prismaMock.workEvidence = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'orphan-1',
          storageProvider: 'LOCAL_DISK',
          storageKey: 'evidences/2026/12/u1/old-draft.png',
        },
      ]),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    };
    const storageMock: any = {
      deleteWorkEvidence: vi.fn().mockResolvedValue(undefined),
    };
    const schedulerWithStorage = new PointDailySchedulerService(
      prismaMock,
      clockMock,
      policyServiceMock,
      targetCalc,
      engineMock,
      new OperatingHoursCalculator(),
      storageMock,
    );

    const summary = await schedulerWithStorage.runDailyMaintenanceJob(
      new Date('2026-12-29T00:15:00+07:00'),
    );

    expect(summary.orphanEvidencesPurged).toBe(1);
    expect(storageMock.deleteWorkEvidence).toHaveBeenCalledWith({
      provider: 'LOCAL_DISK',
      key: 'evidences/2026/12/u1/old-draft.png',
    });
    expect(prismaMock.workEvidence.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['orphan-1'] } },
    });
  });

  it('Fase 5: startup catch-up melewati sebelum 00:15 WIB, berjalan 1x bila terlewat, dan melewati bila sudah sukses hari ini', async () => {
    let lastRunDate: string | null = null;
    const jobLockMock: any = {
      hasSucceededOnDate: vi.fn().mockImplementation(async (_job: string, d: string) => lastRunDate === d),
      withJobLease: vi.fn().mockImplementation(async (_job: string, _sec: number, fn: () => Promise<any>) => ({
        acquired: true,
        result: await fn(),
      })),
      recordDailySuccess: vi.fn().mockImplementation(async (_job: string, d: string) => {
        lastRunDate = d;
      }),
    };
    const svc = new PointDailySchedulerService(
      prismaMock,
      clockMock,
      policyServiceMock,
      targetCalc,
      engineMock,
      new OperatingHoursCalculator(),
      undefined,
      jobLockMock,
    );

    // 1. Pukul 00:10 WIB -> belum waktunya
    const before = await svc.runStartupCatchUpIfMissed(new Date('2026-12-29T00:10:00+07:00'));
    expect(before.executed).toBe(false);
    expect(before.reason).toBe('BEFORE_0015_WIB');

    // 2. Pukul 01:30 WIB (server baru bangun setelah mati lampu) -> catch-up berjalan 1x
    const caughtUp = await svc.runStartupCatchUpIfMissed(new Date('2026-12-29T01:30:00+07:00'));
    expect(caughtUp.executed).toBe(true);
    expect(caughtUp.reason).toBe('CATCH_UP_COMPLETED');
    expect(jobLockMock.recordDailySuccess).toHaveBeenCalledWith(
      'point_daily_maintenance',
      '2026-12-29',
      expect.any(Object),
    );

    // 3. Pukul 02:00 WIB (restart lagi) -> sudah sukses hari ini, dilewati
    const second = await svc.runStartupCatchUpIfMissed(new Date('2026-12-29T02:00:00+07:00'));
    expect(second.executed).toBe(false);
    expect(second.reason).toBe('ALREADY_SUCCEEDED_TODAY');
  });
});
