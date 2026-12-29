import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DashboardService } from './dashboard.service';
import {
  BlockerSeverity,
  BlockerStatus,
  CommitmentOutcome,
  CommitmentRisk,
} from '@prisma/client';

describe('DashboardService (WP-EP12 / Executive Pulse Dashboard & Project Risk Radar)', () => {
  let service: DashboardService;
  let mockPrisma: any;
  let mockClock: any;

  beforeEach(() => {
    mockPrisma = {
      user: {
        count: vi.fn(),
      },
      dailyAccountabilityRecord: {
        findMany: vi.fn(),
      },
      blockerTicket: {
        findMany: vi.fn(),
      },
      projectAuthorityMapping: {
        findMany: vi.fn(),
      },
    };

    mockClock = {
      now: vi.fn(() => new Date('2026-10-28T00:00:00.000Z')),
      currentDate: vi.fn(() => new Date('2026-10-28T00:00:00.000Z')),
    };

    service = new DashboardService(mockPrisma, mockClock);
  });

  it('aggregates daily pulse metrics including participation rate and outcomes', async () => {
    mockPrisma.user.count.mockResolvedValue(10);
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-1',
        isMorningSubmitted: true,
        isEodSubmitted: true,
        commitments: [
          { initialRisk: CommitmentRisk.GREEN, outcome: CommitmentOutcome.COMPLETED },
          { initialRisk: CommitmentRisk.AMBER, outcome: CommitmentOutcome.PARTIALLY_COMPLETED },
        ],
      },
      {
        id: 'rec-2',
        isMorningSubmitted: true,
        isEodSubmitted: false,
        commitments: [
          { initialRisk: CommitmentRisk.RED, outcome: null },
        ],
      },
    ]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([
      { id: 'b-1', severity: BlockerSeverity.CRITICAL, status: BlockerStatus.OPEN },
    ]);

    const pulse = await service.getPulseMetrics();
    expect(pulse.totalEmployees).toBe(10);
    expect(pulse.checkedInCount).toBe(2);
    expect(pulse.participationRate).toBe(20);
    expect(pulse.commitments.total).toBe(3);
    expect(pulse.commitments.greenCount).toBe(1);
    expect(pulse.commitments.amberCount).toBe(1);
    expect(pulse.commitments.redCount).toBe(1);
    expect(pulse.outcomes.completedCount).toBe(1);
    expect(pulse.outcomes.partialCount).toBe(1);
    expect(pulse.blockers.criticalCount).toBe(1);
  });

  it('maps project risk level based on linked critical and open blockers', async () => {
    mockPrisma.projectAuthorityMapping.findMany.mockResolvedValue([
      { id: '1', projectCode: 'PRJ-PORTAL', projectName: 'Website Customer Portal & Client Billing', involvedFunction: 'Delivery', projectManager: { fullName: 'Dimas Prakoso' } },
      { id: '2', projectCode: 'PRJ-CORE', projectName: 'Enterprise Core Engine & Identity Sync', involvedFunction: 'Engineering', projectManager: { fullName: 'Bambang Pratama' } },
      { id: '3', projectCode: 'PRJ-MOBILE', projectName: 'WorkPulse Mobile Apps — iOS & Android', involvedFunction: 'Delivery', projectManager: { fullName: 'Dimas Prakoso' } },
    ]);
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([
      { projectCodeReference: 'PRJ-PORTAL', severity: BlockerSeverity.CRITICAL, status: BlockerStatus.OPEN },
      { projectCodeReference: 'PRJ-CORE', severity: BlockerSeverity.LOW, status: BlockerStatus.OPEN },
    ]);

    const projectRisks = await service.getProjectRiskOverview();
    expect(projectRisks).toHaveLength(3);

    const portal = projectRisks.find((p) => p.projectCode === 'PRJ-PORTAL');
    expect(portal?.riskLevel).toBe('CRITICAL');

    const core = projectRisks.find((p) => p.projectCode === 'PRJ-CORE');
    expect(core?.riskLevel).toBe('MEDIUM');

    const mobile = projectRisks.find((p) => p.projectCode === 'PRJ-MOBILE');
    expect(mobile?.riskLevel).toBe('LOW');
  });

  it('marks isProjectLead true only for direct projectManagerId and not for escalationReviewerId', async () => {
    mockPrisma.user.count.mockResolvedValue(5);
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([]);
    mockPrisma.projectAuthorityMapping = {
      findMany: vi.fn().mockResolvedValue([
        {
          projectCode: 'WP-CORE',
          projectName: 'WorkPulse Core Engine',
          projectManagerId: 'user-sup-01',
          escalationReviewerId: 'user-head-eng',
          involvedFunction: 'Engineering',
        },
      ]),
    };

    const headPulse = await service.getPulseMetrics({
      userId: 'user-head-eng',
      userRole: 'HEAD',
      userFunction: 'Engineering',
      scope: 'function',
    });
    expect(headPulse.isProjectLead).toBe(false);
    expect(headPulse.ledProjects).toHaveLength(0);

    const leadPulse = await service.getPulseMetrics({
      userId: 'user-sup-01',
      userRole: 'SUPERVISOR',
      userFunction: 'Engineering',
      scope: 'team',
    });
    expect(leadPulse.isProjectLead).toBe(true);
    expect(leadPulse.ledProjects).toHaveLength(1);
    expect(leadPulse.ledProjects[0].projectCode).toBe('WP-CORE');
  });

  it('populates active open blockers into attentionItems and deduplicates with linked commitments (IMP-068)', async () => {
    mockPrisma.user.count.mockResolvedValue(5);
    mockPrisma.organizationalAssignment = {
      findMany: vi.fn().mockResolvedValue([
        {
          userId: 'user-dev-01',
          function: 'Engineering',
          jobTitle: 'Frontend Developer',
          user: { fullName: 'Aditya Nugroho' },
        },
      ]),
    };
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-1',
        userId: 'user-dev-01',
        isMorningSubmitted: true,
        commitments: [
          {
            id: 'comm-1',
            sequenceNo: 1,
            taskText: 'Menyelesaikan UI navigasi',
            initialRisk: CommitmentRisk.GREEN,
          },
          {
            id: 'comm-2',
            sequenceNo: 2,
            taskText: 'Investigasi memory leak',
            initialRisk: CommitmentRisk.AMBER,
            knownBlockerNote: 'OOM pipeline runner',
          },
        ],
      },
    ]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([
      {
        id: 'blocker-1',
        raisedByUserId: 'user-dev-01',
        linkedCommitmentId: 'comm-2',
        projectCodeReference: 'WP-CORE',
        severity: BlockerSeverity.CRITICAL,
        status: BlockerStatus.OPEN,
        description: 'CI runner mengalami OOM saat bundle',
        raisedBy: { id: 'user-dev-01', fullName: 'Aditya Nugroho' },
      },
    ]);

    const pulse = await service.getPulseMetrics();
    expect(pulse.attentionItems).toBeDefined();
    // Harus ada 1 item dari tiket blocker, dan komitmen comm-2 tidak diduplikasi
    expect(pulse.attentionItems).toHaveLength(1);
    expect(pulse.attentionItems[0].id).toBe('blocker-blocker-1');
    expect(pulse.attentionItems[0].userName).toBe('Aditya Nugroho');
    expect(pulse.attentionItems[0].level).toBe('RED');
    expect(pulse.attentionItems[0].badgeLabel).toBe('Blocker Kritis (P0)');
    expect(pulse.attentionItems[0].projectCode).toBe('WP-CORE');
    expect(pulse.attentionItems[0].actionUrl).toBe('/blockers?ticketId=blocker-1');
  });

  it('correctly intersects division and project filters preventing cross-division leakage (IMP-068)', async () => {
    mockPrisma.user.count.mockResolvedValue(10);
    mockPrisma.organizationalAssignment = {
      findMany: vi.fn().mockResolvedValue([
        {
          userId: 'user-eng-1',
          function: 'Engineering',
          jobTitle: 'Frontend Developer',
          user: { fullName: 'Aditya Nugroho' },
        },
        {
          userId: 'user-deliv-1',
          function: 'Delivery',
          jobTitle: 'Project Manager',
          user: { fullName: 'Dimas Prakoso' },
        },
      ]),
    };
    mockPrisma.projectAuthorityMapping = {
      findMany: vi.fn().mockResolvedValue([
        {
          projectCode: 'PRJ-PORTAL',
          projectName: 'Customer Portal',
          involvedFunction: 'Delivery',
          projectManagerId: 'user-deliv-1',
        },
      ]),
    };
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([]);

    // Skenario Harry: Divisi Business Development + Proyek PRJ-PORTAL (yang fungsinya Delivery)
    // Seharusnya totalEmployees = 0 karena tidak ada personil Business Development di PRJ-PORTAL!
    const filteredPulse = await service.getPulseMetrics({
      scope: 'management',
      filterFunction: 'BusinessDevelopment',
      projectCode: 'PRJ-PORTAL',
    });

    expect(filteredPulse.totalEmployees).toBe(0);
    expect(filteredPulse.checkedInCount).toBe(0);
    expect(filteredPulse.noSubmissionCount).toBe(0);
    expect(filteredPulse.participationRate).toBe(0);

    // Skenario Divisi Delivery + Proyek PRJ-PORTAL
    // Seharusnya totalEmployees = 1 (Dimas Prakoso)
    const deliveryPulse = await service.getPulseMetrics({
      scope: 'management',
      filterFunction: 'Delivery',
      projectCode: 'PRJ-PORTAL',
    });

    expect(deliveryPulse.totalEmployees).toBe(1);
  });

  it('returns today genuine peer support contributions in getSupportFeed, excluding system lifecycle entries and stripping internal tags', async () => {
    mockPrisma.organizationalAssignment = {
      findMany: vi.fn().mockResolvedValue([
        { userId: 'user-aditya', function: 'Engineering', role: 'EMPLOYEE' },
        { userId: 'user-bambang', function: 'Engineering', role: 'SUPERVISOR' },
        { userId: 'user-arif', function: 'Engineering', role: 'HEAD' },
        { userId: 'user-sales', function: 'BusinessDevelopment', role: 'EMPLOYEE' },
      ]),
    };
    mockPrisma.projectAuthorityMapping = {
      findMany: vi.fn().mockResolvedValue([
        {
          projectCode: 'WP-CORE',
          projectName: 'WorkPulse Platform Core 2026',
          involvedFunction: 'Engineering',
          projectManagerId: 'user-bambang',
        },
      ]),
    };
    mockPrisma.supportContribution = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'sup-real-1',
          supporterUserId: 'user-arif',
          actionTaken: '[SUPPORT_RESOLVED_CLOSED] Menambahkan composite index pada userId dan workDate',
          resultNote:
            'Uji beban 20 request selesai 45ms\n[CATATAN_PROGRES_PELAPOR]: Sudah terverifikasi lancar',
          createdAt: new Date('2026-11-18T07:58:00.000Z'),
          supporter: { id: 'user-arif', fullName: 'Arif Budiman' },
          blocker: {
            id: 'blk-1',
            description: '[Deadlock Query WP-CORE] Query deadlock saat beban tinggi (Ekspektasi: Index)',
            raisedByUserId: 'user-aditya',
            assignedOwnerId: 'user-bambang',
            projectCodeReference: 'WP-CORE',
          },
        },
        {
          id: 'sup-sys-close',
          supporterUserId: 'user-aditya',
          actionTaken: 'Dikonfirmasi & Ditutup oleh Pelapor',
          resultNote: 'Tiket ditutup permanen.',
          createdAt: new Date('2026-11-18T08:06:00.000Z'),
          supporter: { id: 'user-aditya', fullName: 'Aditya Nugroho' },
          blocker: {
            id: 'blk-1',
            description: '[Deadlock Query WP-CORE] Query deadlock',
            raisedByUserId: 'user-aditya',
            assignedOwnerId: 'user-bambang',
            projectCodeReference: 'WP-CORE',
          },
        },
        {
          id: 'sup-sys-risk',
          supporterUserId: 'user-arif',
          actionTaken: '[PIC_ACCEPTED_RISK] Lanjut dengan workaround sementara',
          resultNote: 'Mitigasi dicatat.',
          createdAt: new Date('2026-11-18T08:00:00.000Z'),
          supporter: { id: 'user-arif', fullName: 'Arif Budiman' },
          blocker: {
            id: 'blk-2',
            description: '[API Vendor Limit] Limit harian penuh',
            raisedByUserId: 'user-aditya',
            assignedOwnerId: 'user-arif',
            projectCodeReference: null,
          },
        },
      ]),
    };

    // 1. Project Lead (Bambang — WP-CORE) melihat kontribusi Arif secara bersih
    const leadFeed = await service.getSupportFeed({
      userId: 'user-bambang',
      userRole: 'SUPERVISOR',
      userFunction: 'Engineering',
      scope: 'team',
    });
    expect(leadFeed).toHaveLength(1);
    expect(leadFeed[0]).toEqual({
      id: 'sup-real-1',
      supporterName: 'Arif Budiman',
      blockerTitle: 'Deadlock Query WP-CORE',
      actionTaken: 'Menambahkan composite index pada userId dan workDate',
      resultNote: 'Uji beban 20 request selesai 45ms',
      createdAt: '2026-11-18T07:58:00.000Z',
    });

    // 2. Head of Engineering (Arif — scope function) melihat kontribusi divisi Engineering
    const headFeed = await service.getSupportFeed({
      userId: 'user-arif',
      userRole: 'HEAD',
      userFunction: 'Engineering',
      scope: 'function',
    });
    expect(headFeed).toHaveLength(1);
    expect(headFeed[0].supporterName).toBe('Arif Budiman');

    // 3. Management filter Divisi BusinessDevelopment -> tidak melihat kontribusi Engineering
    const bdFeed = await service.getSupportFeed({
      userId: 'user-ceo',
      userRole: 'CEO_MANAGEMENT',
      scope: 'management',
      filterFunction: 'BusinessDevelopment',
    });
    expect(bdFeed).toHaveLength(0);
  });

  it('applies yesterday and week period filters to metrics and support feed and deduplicates multi-day submissions', async () => {
    mockClock.todayString = vi.fn(() => '2026-11-22');
    mockClock.currentDate.mockReturnValue(new Date('2026-11-22T00:00:00.000Z'));

    mockPrisma.user.count.mockResolvedValue(4);
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-u1-day1',
        userId: 'u1',
        isMorningSubmitted: true,
        commitments: [{ initialRisk: CommitmentRisk.GREEN }],
      },
      {
        id: 'rec-u1-day2',
        userId: 'u1',
        isMorningSubmitted: true,
        commitments: [{ initialRisk: CommitmentRisk.AMBER }],
      },
    ]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([]);
    mockPrisma.supportContribution = {
      findMany: vi.fn().mockResolvedValue([]),
    };

    const yestMetrics = await service.getPulseMetrics({ period: 'yesterday' });
    expect(mockPrisma.dailyAccountabilityRecord.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { workDate: new Date('2026-11-21T00:00:00.000Z') },
      }),
    );
    expect(yestMetrics.period).toBe('yesterday');
    expect(yestMetrics.dateRange).toEqual({ startDate: '2026-11-21', endDate: '2026-11-21' });

    const weekMetrics = await service.getPulseMetrics({ period: 'week' });
    expect(mockPrisma.dailyAccountabilityRecord.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          workDate: {
            gte: new Date('2026-11-16T00:00:00.000Z'),
            lte: new Date('2026-11-22T00:00:00.000Z'),
          },
        },
      }),
    );
    expect(weekMetrics.period).toBe('week');
    expect(weekMetrics.dateRange).toEqual({ startDate: '2026-11-16', endDate: '2026-11-22' });
    // u1 submitted twice in the week -> counted once in submittedCount
    expect(weekMetrics.submittedCount).toBe(1);
    expect(weekMetrics.totalEmployees).toBe(4);
    expect(weekMetrics.noSubmissionCount).toBe(3);

    await service.getSupportFeed({ period: 'yesterday' });
    expect(mockPrisma.supportContribution.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          createdAt: {
            gte: new Date('2026-11-21T00:00:00+07:00'),
            lte: new Date('2026-11-21T23:59:59.999+07:00'),
          },
        },
      }),
    );
  });

  it('excludes users with approved leave or active bounded exemption from noSubmissionCount and participation denominator (FR-27)', async () => {
    mockClock.todayString = vi.fn(() => '2026-11-22');
    mockClock.currentDate.mockReturnValue(new Date('2026-11-22T00:00:00.000Z'));

    mockPrisma.user.count.mockResolvedValue(5);
    mockPrisma.organizationalAssignment = {
      findMany: vi.fn().mockResolvedValue([
        { userId: 'u1', function: 'Engineering', role: 'EMPLOYEE', user: { fullName: 'U1' } },
        { userId: 'u2', function: 'Engineering', role: 'EMPLOYEE', user: { fullName: 'U2' } },
        { userId: 'u3', function: 'Engineering', role: 'EMPLOYEE', user: { fullName: 'U3' } },
        { userId: 'u4', function: 'Engineering', role: 'EMPLOYEE', user: { fullName: 'U4' } },
        { userId: 'u5', function: 'Engineering', role: 'EMPLOYEE', user: { fullName: 'U5' } },
      ]),
    };
    mockPrisma.leaveRequest = {
      findMany: vi.fn().mockResolvedValue([{ userId: 'u4' }]),
    };
    mockPrisma.boundedExemption = {
      findMany: vi.fn().mockResolvedValue([{ userId: 'u5' }]),
    };
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([
      { id: 'r1', userId: 'u1', isMorningSubmitted: true, commitments: [] },
      { id: 'r2', userId: 'u2', isMorningSubmitted: true, commitments: [] },
      { id: 'r3', userId: 'u3', isMorningSubmitted: true, commitments: [] },
    ]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([]);

    const metrics = await service.getPulseMetrics({
      userId: 'head-eng',
      userRole: 'HEAD',
      userFunction: 'Engineering',
      scope: 'function',
    });

    expect(metrics.exemptedOrLeaveCount).toBe(2);
    expect(metrics.totalEmployees).toBe(3);
    expect(metrics.submittedCount).toBe(3);
    expect(metrics.noSubmissionCount).toBe(0);
    expect(metrics.completionRatePercent).toBe(100);
  });

  it('rejects cross-division getSupportFeed request from HEAD with 403 AUTH_FORBIDDEN_SCOPE', async () => {
    mockPrisma.organizationalAssignment = {
      findMany: vi.fn().mockResolvedValue([
        { userId: 'user-arif', function: 'Engineering', role: 'HEAD' },
      ]),
    };
    mockPrisma.supportContribution = {
      findMany: vi.fn().mockResolvedValue([]),
    };

    await expect(
      service.getSupportFeed({
        userId: 'user-arif',
        userRole: 'HEAD',
        userFunction: 'Engineering',
        scope: 'function',
        filterFunction: 'Finance',
      }),
    ).rejects.toThrow(/tidak memiliki akses/);
  });

  it('allows HEAD with active TemporaryReviewerAssignment to view delegated Delivery metrics while rejecting Finance', async () => {
    mockPrisma.user.count.mockResolvedValue(3);
    mockPrisma.organizationalAssignment = {
      findMany: vi.fn().mockResolvedValue([
        { userId: 'head-adi', function: 'Engineering', role: 'HEAD', user: { fullName: 'Adi Setiawan' } },
        { userId: 'pm-del', function: 'Delivery', role: 'PROJECT_MANAGER', user: { fullName: 'Dio Bayu' } },
        { userId: 'fin-1', function: 'Finance', role: 'EMPLOYEE', user: { fullName: 'Oivi' } },
      ]),
    };
    mockPrisma.temporaryReviewerAssignment = {
      findMany: vi.fn().mockResolvedValue([{ targetFunction: 'Delivery' }]),
    };
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([
      { id: 'rec-del', userId: 'pm-del', isMorningSubmitted: true, commitments: [] },
    ]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([]);

    const delMetrics = await service.getPulseMetrics({
      userId: 'head-adi',
      userRole: 'HEAD',
      userFunction: 'Engineering',
      scope: 'function',
      filterFunction: 'Delivery',
    });
    expect(delMetrics.totalEmployees).toBe(1);
    expect(delMetrics.submittedCount).toBe(1);
    expect(delMetrics.accessibleDivisions?.map((d: any) => d.value)).toEqual([
      'Engineering',
      'Delivery',
    ]);

    await expect(
      service.getPulseMetrics({
        userId: 'head-adi',
        userRole: 'HEAD',
        userFunction: 'Engineering',
        scope: 'function',
        filterFunction: 'Finance',
      }),
    ).rejects.toThrow(/tidak memiliki akses/);
  });

  it('uses WIB workDate, includes active projects with future endDate, formats topBlockerTitle severity in Indonesian, and enforces 403 for non-lead employee', async () => {
    // 2026-11-21T18:00:00.000Z === 2026-11-22 01:00 WIB (calendar date 2026-11-22)
    mockClock.now.mockReturnValue(new Date('2026-11-21T18:00:00.000Z'));
    mockPrisma.projectAuthorityMapping.findMany.mockResolvedValue([
      {
        id: 'prj-future',
        projectCode: 'PRJ-Q4',
        projectName: 'Proyek Akhir Tahun',
        projectManagerId: 'emp-lead-1',
        involvedFunction: 'Delivery',
        projectManager: { fullName: 'Dimas Prakoso' },
      },
    ]);
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([
      {
        projectCodeReference: 'PRJ-Q4',
        severity: BlockerSeverity.CRITICAL,
        status: BlockerStatus.OPEN,
        description: 'Database staging gagal terhubung',
      },
    ]);

    // Non-lead EMPLOYEE must receive 403 AUTH_FORBIDDEN_SCOPE
    await expect(
      service.getProjectRiskOverview({ userId: 'emp-regular', userRole: 'EMPLOYEE' }),
    ).rejects.toThrow(/tidak memiliki kewenangan/);

    // Active projectManagerId (even if role is EMPLOYEE) succeeds
    const result = await service.getProjectRiskOverview({
      userId: 'emp-lead-1',
      userRole: 'EMPLOYEE',
    });

    const expectedWibToday = new Date('2026-11-22T00:00:00.000Z');
    expect(mockPrisma.projectAuthorityMapping.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          effectiveDate: { lte: expectedWibToday },
          OR: [{ endDate: null }, { endDate: { gt: expectedWibToday } }],
        },
      }),
    );
    expect(mockPrisma.dailyAccountabilityRecord.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { workDate: expectedWibToday },
      }),
    );
    expect(result).toHaveLength(1);
    expect(result[0].topBlockerTitle).toContain('[Kritis]');
    expect(result[0].topBlockerTitle).not.toContain('[CRITICAL]');
  });

  it('supports month (30-day) period and computes outputSummary completion ratio, notSubmittedList excluding leave/CEO, and teamOutputs (Gelombang 2A)', async () => {
    mockClock.todayString = vi.fn(() => '2026-12-03');
    mockPrisma.user.count.mockResolvedValue(4);
    mockPrisma.organizationalAssignment = {
      findMany: vi.fn().mockResolvedValue([
        {
          userId: 'u-aditya',
          role: 'EMPLOYEE',
          function: 'Engineering',
          jobTitle: 'Frontend Developer',
          employmentStatus: 'PERMANENT',
          user: { id: 'u-aditya', fullName: 'Aditya Nugroho' },
        },
        {
          userId: 'u-siti',
          role: 'EMPLOYEE',
          function: 'Engineering',
          jobTitle: 'Backend Developer',
          employmentStatus: 'PERMANENT',
          user: { id: 'u-siti', fullName: 'Siti Rahayu' },
        },
        {
          userId: 'u-cuti',
          role: 'EMPLOYEE',
          function: 'Engineering',
          jobTitle: 'QA Engineer',
          employmentStatus: 'CONTRACT',
          user: { id: 'u-cuti', fullName: 'Raka Pratama' },
        },
        {
          userId: 'u-ceo',
          role: 'CEO_MANAGEMENT',
          function: 'Management',
          jobTitle: 'Direktur',
          employmentStatus: 'PERMANENT',
          user: { id: 'u-ceo', fullName: 'Hendra Wijaya' },
        },
      ]),
    };
    mockPrisma.leaveRequest = {
      findMany: vi.fn().mockResolvedValue([
        { userId: 'u-cuti', startDate: new Date('2026-12-01'), endDate: new Date('2026-12-05') },
      ]),
    };
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-aditya',
        userId: 'u-aditya',
        workDate: new Date('2026-12-03T00:00:00.000Z'),
        morningSubmittedAt: new Date('2026-12-03T01:30:00.000Z'),
        eodSubmittedAt: new Date('2026-12-03T09:45:00.000Z'),
        initialDailyStatus: 'GREEN',
        finalDailyStatus: 'GREEN',
        user: { id: 'u-aditya', fullName: 'Aditya Nugroho' },
        commitments: [
          {
            id: 'c-1',
            sequenceNo: 1,
            taskText: 'Rilis halaman checkout',
            initialRisk: CommitmentRisk.GREEN,
            outcome: CommitmentOutcome.COMPLETED,
            isCarryOver: false,
            carryOverDaysCount: 0,
            evidences: [
              {
                id: 'ev-1',
                stage: 'AFTER',
                evidenceType: 'LINK',
                externalUrl: 'https://github.com/dutamedia/pr/10',
                caption: 'PR merged',
                createdAt: new Date('2026-12-03T09:40:00.000Z'),
              },
            ],
          },
          {
            id: 'c-2',
            sequenceNo: 2,
            taskText: 'Tugas dibatalkan atasan',
            initialRisk: CommitmentRisk.GREEN,
            outcome: CommitmentOutcome.CANCELLED,
            isCarryOver: false,
            carryOverDaysCount: 0,
            evidences: [],
          },
        ],
        additionalWorks: [
          {
            id: 'aw-1',
            taskText: 'Perbaiki typo invoice',
            reason: 'URGENT_BUG_FIX',
            outcome: 'COMPLETED',
            evidences: [],
          },
        ],
      },
    ]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([]);

    const pulse = await service.getPulseMetrics({
      userId: 'u-head',
      userRole: 'HEAD',
      userFunction: 'Engineering',
      scope: 'function',
      period: 'month',
    });

    expect(pulse.period).toBe('month');
    expect(pulse.dateRange).toEqual({ startDate: '2026-11-04', endDate: '2026-12-03' });
    expect(pulse.outputSummary.totalCommitments).toBe(2);
    expect(pulse.outputSummary.evaluableCount).toBe(1);
    expect(pulse.outputSummary.outputCompletionRatioPct).toBe(100);
    expect(pulse.outputSummary.additionalWorksCount).toBe(1);
    expect(pulse.outputSummary.additionalCompletedCount).toBe(1);

    // Hanya Siti yang belum submit; Raka (cuti) & Hendra (CEO) dikecualikan
    expect(pulse.notSubmittedList.map((n) => n.fullName)).toEqual(['Siti Rahayu']);
    expect(pulse.notSubmittedList[0].missingStatus).toBe('BOTH');

    // teamOutputs berisi anggota Engineering dengan Before-After evidences
    const adityaOut = pulse.teamOutputs.find((m) => m.userId === 'u-aditya');
    expect(adityaOut).toBeDefined();
    expect(adityaOut!.completionRatioPct).toBe(100);
    expect(adityaOut!.items).toHaveLength(3);
    expect(adityaOut!.items[0].afterEvidences).toHaveLength(1);
  });

  it('deduplicates carry-over chains, sorts highest days first, and flags HIDDEN_RISK_SUSPECTED + RECURRING_CARRY_OVER_NO_BLOCKER (Gelombang 2A)', async () => {
    mockClock.todayString = vi.fn(() => '2026-12-03');
    mockPrisma.user.count.mockResolvedValue(2);
    mockPrisma.organizationalAssignment = {
      findMany: vi.fn().mockResolvedValue([
        {
          userId: 'u-dev',
          role: 'EMPLOYEE',
          function: 'Engineering',
          jobTitle: 'Backend Developer',
          employmentStatus: 'PERMANENT',
          user: { id: 'u-dev', fullName: 'Budi Santoso' },
        },
      ]),
    };
    mockPrisma.commitment = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'c-origin-1',
          originCommitmentId: null,
          initialRisk: CommitmentRisk.GREEN,
          outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
          carryOverDaysCount: 1,
          knownBlockerNote: null,
        },
      ]),
    };
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-today',
        userId: 'u-dev',
        workDate: new Date('2026-12-03T00:00:00.000Z'),
        morningSubmittedAt: new Date('2026-12-03T01:30:00.000Z'),
        eodSubmittedAt: new Date('2026-12-03T10:00:00.000Z'),
        initialDailyStatus: 'GREEN',
        finalDailyStatus: 'RED',
        user: { id: 'u-dev', fullName: 'Budi Santoso' },
        commitments: [
          {
            id: 'c-day3',
            originCommitmentId: 'c-origin-1',
            sequenceNo: 1,
            taskText: 'Migrasi API Gateway Klien',
            initialRisk: CommitmentRisk.GREEN,
            outcome: CommitmentOutcome.NOT_COMPLETED,
            isCarryOver: true,
            carryOverDaysCount: 3,
            continuationReason: 'Masih error saat final deploy',
            evidences: [],
          },
          {
            id: 'c-day1',
            originCommitmentId: null,
            sequenceNo: 2,
            taskText: 'Update dokumentasi endpoint',
            initialRisk: CommitmentRisk.GREEN,
            outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
            isCarryOver: true,
            carryOverDaysCount: 1,
            evidences: [],
          },
        ],
        additionalWorks: [],
      },
      {
        id: 'rec-yesterday',
        userId: 'u-dev',
        workDate: new Date('2026-12-02T00:00:00.000Z'),
        morningSubmittedAt: new Date('2026-12-02T01:30:00.000Z'),
        eodSubmittedAt: new Date('2026-12-02T10:00:00.000Z'),
        initialDailyStatus: 'GREEN',
        finalDailyStatus: 'GREEN',
        user: { id: 'u-dev', fullName: 'Budi Santoso' },
        commitments: [
          {
            id: 'c-day2',
            originCommitmentId: 'c-origin-1',
            sequenceNo: 1,
            taskText: 'Migrasi API Gateway Klien',
            initialRisk: CommitmentRisk.GREEN,
            outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
            isCarryOver: true,
            carryOverDaysCount: 2,
            evidences: [],
          },
        ],
        additionalWorks: [],
      },
    ]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([]);

    const pulse = await service.getPulseMetrics({
      userId: 'u-head',
      userRole: 'HEAD',
      userFunction: 'Engineering',
      scope: 'function',
      period: 'week',
    });

    // Carry-over berantai terdeduplikasi (c-day3 hari ke-3 mengalahkan c-day2 hari ke-2)
    expect(pulse.carryOverList).toHaveLength(2);
    expect(pulse.carryOverList[0].carryOverDaysCount).toBe(3);
    expect(pulse.carryOverList[0].isRecurring).toBe(true);
    expect(pulse.carryOverList[0].hasActiveBlocker).toBe(false);
    expect(pulse.carryOverList[1].carryOverDaysCount).toBe(1);
    expect(pulse.carryOverList[1].isRecurring).toBe(false);

    // Warning memuat HIDDEN_RISK_SUSPECTED & RECURRING_CARRY_OVER_NO_BLOCKER
    const hiddenWarn = pulse.warnings.find((w) => w.type === 'HIDDEN_RISK_SUSPECTED');
    expect(hiddenWarn).toBeDefined();
    expect(hiddenWarn!.severity).toBe('CRITICAL');
    expect(hiddenWarn!.title).toContain('Indikasi Risiko Disembunyikan');

    const recurringWarn = pulse.warnings.find((w) => w.type === 'RECURRING_CARRY_OVER_NO_BLOCKER');
    expect(recurringWarn).toBeDefined();
    expect(recurringWarn!.severity).toBe('WARNING');
  });

  it('does NOT trigger RECURRING_CARRY_OVER_NO_BLOCKER warning when a recurring carry-over was COMPLETED today', async () => {
    mockClock.todayString = vi.fn(() => '2026-12-07');
    mockPrisma.user.count.mockResolvedValue(1);
    mockPrisma.organizationalAssignment = {
      findMany: vi.fn().mockResolvedValue([
        {
          userId: 'u-aditya',
          role: 'EMPLOYEE',
          function: 'Engineering',
          jobTitle: 'Frontend Developer',
          employmentStatus: 'PERMANENT',
          user: { id: 'u-aditya', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
        },
      ]),
    };
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-aditya-today',
        userId: 'u-aditya',
        workDate: new Date('2026-12-07T00:00:00.000Z'),
        morningSubmittedAt: new Date('2026-12-07T01:40:00.000Z'),
        eodSubmittedAt: new Date('2026-12-07T09:50:00.000Z'),
        initialDailyStatus: 'AMBER',
        finalDailyStatus: 'GREEN',
        user: { id: 'u-aditya', fullName: 'Aditya Nugroho' },
        commitments: [
          {
            id: 'c-aditya-day3',
            originCommitmentId: 'c-origin-csv',
            sequenceNo: 1,
            taskText: 'Integrasi filter ekspor laporan CSV klien PRJ-PORTAL',
            initialRisk: CommitmentRisk.AMBER,
            outcome: CommitmentOutcome.COMPLETED,
            isCarryOver: true,
            carryOverDaysCount: 3,
            evidences: [],
          },
        ],
        additionalWorks: [],
      },
    ]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([]);

    const pulse = await service.getPulseMetrics({
      userId: 'u-head',
      userRole: 'HEAD',
      userFunction: 'Engineering',
      scope: 'function',
      period: 'today',
    });

    // Tetap tercatat di carryOverList sebagai riwayat dengan outcome COMPLETED
    expect(pulse.carryOverList).toHaveLength(1);
    expect(pulse.carryOverList[0].outcome).toBe(CommitmentOutcome.COMPLETED);

    // TIDAK boleh memicu warning palsu RECURRING_CARRY_OVER_NO_BLOCKER
    const falseRecurringWarn = pulse.warnings.find(
      (w) => w.type === 'RECURRING_CARRY_OVER_NO_BLOCKER',
    );
    expect(falseRecurringWarn).toBeUndefined();
  });

  it('returns zeroCommitmentReviews queue and exempts APPROVED 0-commitment without additional work from missing EOD (Fase 1.4 / K-04)', async () => {
    mockClock.todayString = vi.fn(() => '2026-12-14');
    mockClock.now = vi.fn(() => new Date('2026-12-14T03:00:00.000Z')); // 10:00 WIB
    mockPrisma.user.count.mockResolvedValue(3);
    mockPrisma.organizationalAssignment = {
      findMany: vi.fn().mockResolvedValue([
        {
          userId: 'u-pending',
          role: 'EMPLOYEE',
          function: 'Engineering',
          jobTitle: 'Backend Developer',
          employmentStatus: 'PERMANENT',
          user: { id: 'u-pending', fullName: 'Budi Pending' },
        },
        {
          userId: 'u-approved-clean',
          role: 'EMPLOYEE',
          function: 'Engineering',
          jobTitle: 'Frontend Developer',
          employmentStatus: 'PERMANENT',
          user: { id: 'u-approved-clean', fullName: 'Siti Disetujui' },
        },
        {
          userId: 'u-approved-addwork',
          role: 'EMPLOYEE',
          function: 'Engineering',
          jobTitle: 'QA Engineer',
          employmentStatus: 'PERMANENT',
          user: { id: 'u-approved-addwork', fullName: 'Raka Tambahan' },
        },
      ]),
    };
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([
      {
        id: 'rec-pending',
        userId: 'u-pending',
        workDate: new Date('2026-12-14T00:00:00.000Z'),
        morningSubmittedAt: new Date('2026-12-14T01:30:00.000Z'),
        eodSubmittedAt: null,
        initialDailyStatus: 'NOT_APPLICABLE_NO_COMMITMENT',
        zeroCommitmentReason: 'Pelatihan internal seharian',
        zeroCommitmentReviewStatus: 'PENDING',
        policySnapshot: { eodLockCutoff: '21:00' },
        user: { id: 'u-pending', fullName: 'Budi Pending' },
        commitments: [],
        additionalWorks: [],
      },
      {
        id: 'rec-approved-clean',
        userId: 'u-approved-clean',
        workDate: new Date('2026-12-14T00:00:00.000Z'),
        morningSubmittedAt: new Date('2026-12-14T01:25:00.000Z'),
        eodSubmittedAt: null,
        initialDailyStatus: 'NOT_APPLICABLE_NO_COMMITMENT',
        zeroCommitmentReason: 'Workshop arsitektur klien seharian',
        zeroCommitmentReviewStatus: 'APPROVED',
        zeroCommitmentReviewedBy: { id: 'u-head', fullName: 'Arif Budiman' },
        policySnapshot: { eodLockCutoff: '21:00' },
        user: { id: 'u-approved-clean', fullName: 'Siti Disetujui' },
        commitments: [],
        additionalWorks: [],
      },
      {
        id: 'rec-approved-addwork',
        userId: 'u-approved-addwork',
        workDate: new Date('2026-12-14T00:00:00.000Z'),
        morningSubmittedAt: new Date('2026-12-14T01:20:00.000Z'),
        eodSubmittedAt: null,
        initialDailyStatus: 'NOT_APPLICABLE_NO_COMMITMENT',
        zeroCommitmentReason: 'Awalnya pelatihan pagi, siang ada tugas dadakan',
        zeroCommitmentReviewStatus: 'APPROVED',
        policySnapshot: { eodLockCutoff: '21:00' },
        user: { id: 'u-approved-addwork', fullName: 'Raka Tambahan' },
        commitments: [],
        additionalWorks: [
          {
            id: 'aw-1',
            taskText: 'Bantu verifikasi bug produksi',
            reason: 'OPERATIONAL_INCIDENT',
            evidences: [],
          },
        ],
      },
    ]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([]);

    const pulse = await service.getPulseMetrics({
      userId: 'u-head',
      userRole: 'HEAD',
      userFunction: 'Engineering',
      scope: 'function',
      period: 'today',
    });

    // 1. zeroCommitmentReviews menampilkan ketiganya dengan PENDING di urutan pertama
    expect(pulse.zeroCommitmentReviews).toHaveLength(3);
    expect(pulse.zeroCommitmentReviews[0]).toMatchObject({
      recordId: 'rec-pending',
      reviewStatus: 'PENDING',
      canReopenToday: true,
      canReview: true,
    });

    // 2. Siti (APPROVED tanpa tugas tambahan) TIDAK masuk notSubmittedList; Raka (APPROVED + tugas tambahan) MASUK sebagai EOD_ONLY
    const missingUserIds = pulse.notSubmittedList.map((m) => m.userId);
    expect(missingUserIds).not.toContain('u-approved-clean');
    expect(missingUserIds).toContain('u-approved-addwork');
  });

  it('never adds unsubmitted employees to notSubmittedList or noSubmissionCount on weekends or CompanyHoliday (Fase 1.5 / R-04)', async () => {
    // 2026-12-25 = Jumat (Tanggal Merah Hari Raya Natal)
    mockClock.todayString = vi.fn(() => '2026-12-25');
    mockClock.now = vi.fn(() => new Date('2026-12-25T04:00:00.000Z'));
    mockClock.currentDate.mockReturnValue(new Date('2026-12-25T00:00:00.000Z'));
    mockPrisma.user.count.mockResolvedValue(2);
    mockPrisma.organizationalAssignment = {
      findMany: vi.fn().mockResolvedValue([
        {
          userId: 'u-1',
          role: 'EMPLOYEE',
          function: 'Engineering',
          jobTitle: 'Developer',
          employmentStatus: 'PERMANENT',
          user: { id: 'u-1', fullName: 'Budi' },
        },
        {
          userId: 'u-2',
          role: 'EMPLOYEE',
          function: 'OperationsInfrastructure',
          jobTitle: 'Infra',
          employmentStatus: 'PERMANENT',
          user: { id: 'u-2', fullName: 'Reza' },
        },
      ]),
    };
    mockPrisma.companyHoliday = {
      findFirst: vi.fn().mockResolvedValue({ holidayName: 'Hari Raya Natal' }),
    };
    mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([]);
    mockPrisma.blockerTicket.findMany.mockResolvedValue([]);

    const pulse = await service.getPulseMetrics({
      userId: 'u-ceo',
      userRole: 'CEO_MANAGEMENT',
      scope: 'management',
      period: 'today',
    });

    expect(pulse.dayContext).toEqual({
      dayCategory: 'HOLIDAY',
      holidayName: 'Hari Raya Natal',
      isOptionalWorkday: true,
    });
    expect(pulse.noSubmissionCount).toBe(0);
    expect(pulse.notSubmittedList).toEqual([]);
  });
});
