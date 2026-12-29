import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CanonicalRole } from '@prisma/client';
import { ReportsService } from './reports.service';
import { ErrorCode } from '../../common/constants/error-codes';

describe('ReportsService (WP-EP13 - Laporan Eksekutif & Analitik Organisasi)', () => {
  let service: ReportsService;
  let prismaMock: any;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-23T03:00:00.000Z')); // Senin 10:00 WIB

    prismaMock = {
      user: {
        count: vi.fn().mockResolvedValue(32),
      },
      dailyAccountabilityRecord: {
        findFirst: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(30),
      },
      blockerTicket: {
        count: vi.fn().mockResolvedValue(2),
      },
    };

    service = new ReportsService(prismaMock);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('aggregates executive summary metrics and departmental breakdown', async () => {
    const report = await service.getExecutiveReport('today');

    expect(report.period).toBe('today');
    expect(report.summary.totalEmployees).toBe(32);
    expect(report.summary.participationRate).toBeGreaterThan(90);
    expect(report.departmentBreakdown.length).toBe(4);
    expect(report.departmentBreakdown[0].department).toBe('Engineering & Tech');
  });

  it('generates CSV export data with UTF-8 BOM, headers including Status Karyawan, and rows', async () => {
    const exportResult = await service.exportAuditData('month', 'INTERN');

    expect(exportResult.filename).toContain('workpulse-report-month-intern-2026-11-23');
    expect(exportResult.contentType).toBe('text/csv; charset=utf-8');
    expect(exportResult.data.startsWith('\uFEFF')).toBe(true);
    expect(exportResult.data).toContain('Departemen,Status Karyawan,Jumlah Personil');
    expect(exportResult.data).toContain('"Engineering & Tech","Intern"');
  });

  it('locks HEAD to their own division and rejects cross-division queries with 403 AUTH_FORBIDDEN_SCOPE', async () => {
    const orgPrisma: any = {
      policy: {
        findFirst: vi.fn().mockResolvedValue({
          configurationValues: {
            morningOnTimeCutoff: '08:45',
            morningLockCutoff: '09:15',
            eodOnTimeCutoff: '17:00',
            eodLockCutoff: '21:00',
          },
        }),
      },
      organizationalAssignment: {
        findMany: vi.fn().mockResolvedValue([
          { userId: 'u-head', function: 'Engineering', employmentStatus: 'PERMANENT', role: CanonicalRole.HEAD },
          { userId: 'u-dev', function: 'Engineering', employmentStatus: 'PERMANENT', role: CanonicalRole.EMPLOYEE },
          { userId: 'u-del', function: 'Delivery', employmentStatus: 'PERMANENT', role: CanonicalRole.PROJECT_MANAGER },
        ]),
      },
      companyHoliday: { findMany: vi.fn().mockResolvedValue([]) },
      dailyAccountabilityRecord: { findMany: vi.fn().mockResolvedValue([]) },
      leaveRequest: { findMany: vi.fn().mockResolvedValue([]) },
      boundedExemption: { findMany: vi.fn().mockResolvedValue([]) },
      blockerTicket: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const scopedService = new ReportsService(orgPrisma);

    const headReport = await scopedService.getExecutiveReport('today', 'ALL', {
      userId: 'u-head',
      userRole: CanonicalRole.HEAD,
    });
    expect(headReport.scope).toBe('DIVISION');
    expect(headReport.lockedFunction).toBe('Engineering');
    expect(headReport.departmentBreakdown).toHaveLength(1);
    expect(headReport.departmentBreakdown[0].department).toBe('Engineering');
    expect(headReport.policyTiming.morningOnTimeCutoff).toBe('08:45');
    expect(headReport.policyTiming.morningLockCutoff).toBe('09:15');

    await expect(
      scopedService.getExecutiveReport('today', 'ALL', {
        userId: 'u-head',
        userRole: CanonicalRole.HEAD,
        filterFunction: 'Delivery',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.AUTH_FORBIDDEN_SCOPE });

    await expect(
      scopedService.exportAuditData('today', 'ALL', {
        userId: 'u-head',
        userRole: CanonicalRole.HEAD,
        filterFunction: 'Delivery',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.AUTH_FORBIDDEN_SCOPE });
  });

  it('computes real multi-day compliance, excludes holidays/leave/exemptions (FR-27), computes real MTTR, and neutralizes CSV formula injection', async () => {
    const orgPrisma: any = {
      policy: { findFirst: vi.fn().mockResolvedValue(null) },
      organizationalAssignment: {
        findMany: vi.fn().mockResolvedValue([
          { userId: 'u-1', function: '=Engineering', employmentStatus: 'PERMANENT', role: CanonicalRole.EMPLOYEE },
          { userId: 'u-2', function: '=Engineering', employmentStatus: 'INTERN', role: CanonicalRole.EMPLOYEE },
        ]),
      },
      // Senin 23 Nov + pekan lalu 17-20 Nov (19 Nov hari libur) -> 4 hari kerja di pekan ini (17, 18, 20, 23 Nov)
      companyHoliday: {
        findMany: vi.fn().mockResolvedValue([{ holidayDate: new Date('2026-11-19T00:00:00.000Z') }]),
      },
      dailyAccountabilityRecord: {
        findMany: vi.fn().mockResolvedValue([
          { userId: 'u-1', workDate: new Date('2026-11-17T00:00:00.000Z'), morningSubmittedAt: new Date(), morningTiming: 'ON_TIME' },
          { userId: 'u-1', workDate: new Date('2026-11-18T00:00:00.000Z'), morningSubmittedAt: new Date(), morningTiming: 'LATE' },
          { userId: 'u-2', workDate: new Date('2026-11-17T00:00:00.000Z'), morningSubmittedAt: new Date(), morningTiming: 'ON_TIME' },
        ]),
      },
      leaveRequest: {
        // u-1 cuti sah pada 20 Nov & 23 Nov -> 2 slot dikecualikan
        findMany: vi.fn().mockResolvedValue([
          { userId: 'u-1', startDate: new Date('2026-11-20T00:00:00.000Z'), endDate: new Date('2026-11-23T00:00:00.000Z') },
        ]),
      },
      boundedExemption: {
        // u-2 dispensasi sah pada 20 Nov -> 1 slot dikecualikan; tersisa 18 & 23 Nov sebagai No Submission untuk u-2
        findMany: vi.fn().mockResolvedValue([
          { userId: 'u-2', startDate: new Date('2026-11-20T00:00:00.000Z'), endDate: new Date('2026-11-20T00:00:00.000Z') },
        ]),
      },
      blockerTicket: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([{ raisedByUserId: 'u-1' }]) // 1 open blocker
          .mockResolvedValueOnce([
            {
              raisedByUserId: 'u-1',
              raisedAt: new Date('2026-11-23T01:00:00.000Z'),
              resolvedAt: new Date('2026-11-23T03:30:00.000Z'), // 2.5 jam
            },
            {
              raisedByUserId: 'u-2',
              raisedAt: new Date('2026-11-20T02:00:00.000Z'),
              resolvedAt: new Date('2026-11-20T07:30:00.000Z'), // 5.5 jam -> avg = 4.0 jam
            },
          ]),
      },
    };

    const realService = new ReportsService(orgPrisma);
    const weekReport = await realService.getExecutiveReport('week', 'ALL', {
      userId: 'ceo-1',
      userRole: CanonicalRole.CEO_MANAGEMENT,
    });

    // 4 hari kerja * 2 orang = 8 slot; 3 dikecualikan (FR-27) => 5 slot wajib: 2 ON_TIME, 1 LATE, 2 NO_SUB
    expect(weekReport.periodRange.workingDaysCount).toBe(4);
    expect(weekReport.summary.excludedSlotsCount).toBe(3);
    expect(weekReport.summary.participationRate).toBe(60); // 3/5
    expect(weekReport.summary.onTimePercent).toBe(40); // 2/5
    expect(weekReport.summary.latePercent).toBe(20); // 1/5
    expect(weekReport.summary.noSubmissionPercent).toBe(40); // 2/5
    expect(weekReport.summary.openBlockersCount).toBe(1);
    expect(weekReport.summary.resolvedBlockersCount).toBe(2);
    expect(weekReport.summary.avgBlockerMttrHours).toBe(4);

    const csv = await realService.exportAuditData('week', 'ALL', {
      userId: 'ceo-1',
      userRole: CanonicalRole.CEO_MANAGEMENT,
    });
    expect(csv.data).toContain(`"'=Engineering"`);
    expect(csv.data).toContain(`"2026-11-17 s.d. 2026-11-23"`);
  });

  it('returns 0 MTTR (no fake 3.5 or 3.8) when blockers are open but zero are resolved', async () => {
    const orgPrisma: any = {
      policy: { findFirst: vi.fn().mockResolvedValue(null) },
      organizationalAssignment: {
        findMany: vi.fn().mockResolvedValue([
          { userId: 'u-1', function: 'Engineering', employmentStatus: 'PERMANENT', role: CanonicalRole.EMPLOYEE },
        ]),
      },
      companyHoliday: { findMany: vi.fn().mockResolvedValue([]) },
      dailyAccountabilityRecord: { findMany: vi.fn().mockResolvedValue([]) },
      leaveRequest: { findMany: vi.fn().mockResolvedValue([]) },
      boundedExemption: { findMany: vi.fn().mockResolvedValue([]) },
      blockerTicket: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([{ raisedByUserId: 'u-1' }, { raisedByUserId: 'u-1' }]) // 2 open
          .mockResolvedValueOnce([]), // 0 resolved
      },
    };

    const s = new ReportsService(orgPrisma);
    const res = await s.getExecutiveReport('today', 'ALL', { userRole: CanonicalRole.CEO_MANAGEMENT });
    expect(res.summary.openBlockersCount).toBe(2);
    expect(res.summary.resolvedBlockersCount).toBe(0);
    expect(res.summary.avgBlockerMttrHours).toBe(0);
    expect(res.departmentBreakdown[0].mttrHours).toBe(0);
  });

  it('aggregates cross-team support report, filters out system lifecycle logs, enforces HEAD scope, and exports safe CSV', async () => {
    const orgPrisma: any = {
      organizationalAssignment: {
        findMany: vi.fn().mockResolvedValue([
          {
            userId: 'u-head-eng',
            jobTitle: 'Head of Engineering',
            function: 'Engineering',
            employmentStatus: 'PERMANENT',
            role: CanonicalRole.HEAD,
            user: { fullName: 'Hendra Wijaya' },
          },
          {
            userId: 'u-dev',
            jobTitle: 'Frontend Engineer',
            function: 'Engineering',
            employmentStatus: 'PERMANENT',
            role: CanonicalRole.EMPLOYEE,
            user: { fullName: 'Aditya Nugroho' },
          },
          {
            userId: 'u-net',
            jobTitle: 'Network Engineer',
            function: 'OperationsInfrastructure',
            employmentStatus: 'PERMANENT',
            role: CanonicalRole.EMPLOYEE,
            user: { fullName: '=Reza Mahendra' },
          },
          {
            userId: 'u-fin',
            jobTitle: 'Finance Officer',
            function: 'Finance',
            employmentStatus: 'PERMANENT',
            role: CanonicalRole.EMPLOYEE,
            user: { fullName: 'Siti Rahma' },
          },
        ]),
      },
      companyHoliday: { findMany: vi.fn().mockResolvedValue([]) },
      supportContribution: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'sc-1',
            blockerId: 'b-1',
            supporterUserId: 'u-net',
            actionTaken: 'Reset VPN gateway & whitelist IP staging',
            resultNote: 'Koneksi tim developer kembali normal',
            createdAt: new Date('2026-11-23T02:00:00.000Z'),
            supporter: { id: 'u-net', fullName: '=Reza Mahendra' },
            blocker: {
              id: 'b-1',
              type: 'NETWORK',
              severity: 'HIGH',
              status: 'RESOLVED',
              description: 'VPN staging tidak dapat diakses dari kantor',
              raisedByUserId: 'u-dev',
              assignedOwnerId: 'u-net',
              raisedBy: { id: 'u-dev', fullName: 'Aditya Nugroho' },
            },
          },
          {
            id: 'sc-system',
            blockerId: 'b-1',
            supporterUserId: 'u-net',
            actionTaken: 'Solusi Diberikan oleh Penanggung Jawab',
            resultNote: 'System lifecycle note',
            createdAt: new Date('2026-11-23T02:10:00.000Z'),
            supporter: { id: 'u-net', fullName: '=Reza Mahendra' },
            blocker: {
              id: 'b-1',
              type: 'NETWORK',
              severity: 'HIGH',
              status: 'RESOLVED',
              description: 'VPN staging tidak dapat diakses dari kantor',
              raisedByUserId: 'u-dev',
              assignedOwnerId: 'u-net',
              raisedBy: { id: 'u-dev', fullName: 'Aditya Nugroho' },
            },
          },
          {
            id: 'sc-2',
            blockerId: 'b-2',
            supporterUserId: 'u-dev',
            actionTaken: 'Bantu cek log integrasi faktur Finance',
            resultNote: 'Menunggu approval vendor pajak',
            createdAt: new Date('2026-11-22T04:00:00.000Z'),
            supporter: { id: 'u-dev', fullName: 'Aditya Nugroho' },
            blocker: {
              id: 'b-2',
              type: 'FINANCE',
              severity: 'MEDIUM',
              status: 'IN_PROGRESS',
              description: 'Sync data invoice gagal timeout',
              raisedByUserId: 'u-fin',
              assignedOwnerId: 'u-fin',
              raisedBy: { id: 'u-fin', fullName: 'Siti Rahma' },
            },
          },
          {
            id: 'sc-3',
            blockerId: 'b-3',
            supporterUserId: 'u-net',
            actionTaken: '[TICKET_PAUSED] Menunggu ISP',
            resultNote: 'Paused',
            createdAt: new Date('2026-11-21T03:00:00.000Z'),
            supporter: { id: 'u-net', fullName: '=Reza Mahendra' },
            blocker: {
              id: 'b-3',
              type: 'NETWORK',
              severity: 'LOW',
              status: 'PAUSED',
              description: 'Router cadangan lambat',
              raisedByUserId: 'u-fin',
              assignedOwnerId: 'u-net',
              raisedBy: { id: 'u-fin', fullName: 'Siti Rahma' },
            },
          },
        ]),
      },
    };

    const s = new ReportsService(orgPrisma);
    const report = await s.getCrossTeamSupportReport('month', {
      userId: 'u-ceo',
      userRole: CanonicalRole.CEO_MANAGEMENT,
    });

    // Regression guard: jobTitle wajib diambil dari OrganizationalAssignment, bukan dari User
    const orgQueryArg = orgPrisma.organizationalAssignment.findMany.mock.calls[0][0];
    expect(orgQueryArg.select.jobTitle).toBe(true);
    expect(orgQueryArg.select.user.select.jobTitle).toBeUndefined();
    const supportQueryArg = orgPrisma.supportContribution.findMany.mock.calls[0][0];
    expect(supportQueryArg.include.supporter.select.jobTitle).toBeUndefined();

    // Sistem log sc-system & [TICKET_PAUSED] sc-3 wajib tersaring
    expect(report.summary.totalSupportActions).toBe(2);
    expect(report.summary.crossDivisionActions).toBe(2);
    expect(report.summary.resolvedTicketsAssisted).toBe(1);
    expect(report.summary.activeHelpersCount).toBe(2);
    expect(report.divisionMatrix).toHaveLength(2);
    expect(report.contributorSummary[0].totalHelps).toBe(1);
    expect(report.contributorSummary.find((c) => c.userId === 'u-net')?.jobTitle).toBe('Network Engineer');

    // HEAD Finance hanya melihat support yg melibatkan divisi Finance (sc-2) dan ditolak bila filter ke divisi lain
    const headFinReport = await s.getCrossTeamSupportReport('month', {
      userId: 'u-fin',
      userRole: CanonicalRole.HEAD,
      userFunction: 'Finance',
    });
    expect(headFinReport.scope).toBe('DIVISION');
    expect(headFinReport.summary.totalSupportActions).toBe(1);
    expect(headFinReport.logs[0].blockerId).toBe('b-2');

    await expect(
      s.getCrossTeamSupportReport('month', {
        userId: 'u-head-eng',
        userRole: CanonicalRole.HEAD,
        filterFunction: 'Finance',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.AUTH_FORBIDDEN_SCOPE });

    const csv = await s.exportCrossTeamSupportCsv('month', {
      userRole: CanonicalRole.CEO_MANAGEMENT,
    });
    expect(csv.data.startsWith('\uFEFF')).toBe(true);
    expect(csv.filename).toContain('workpulse-bantuan-lintas-tim-month-2026-11-23');
    expect(csv.data).toContain(`"'=Reza Mahendra"`);
  });

  it('computes category analysis, detects recurring & breached escalation cases, and filters by categoryCode', async () => {
    const orgPrisma: any = {
      organizationalAssignment: {
        findMany: vi.fn().mockResolvedValue([
          {
            userId: 'u-dev',
            jobTitle: 'Frontend Engineer',
            function: 'Engineering',
            employmentStatus: 'PERMANENT',
            role: CanonicalRole.EMPLOYEE,
            user: { fullName: 'Aditya Nugroho' },
          },
          {
            userId: 'u-net',
            jobTitle: 'Network Engineer',
            function: 'OperationsInfrastructure',
            employmentStatus: 'PERMANENT',
            role: CanonicalRole.EMPLOYEE,
            user: { fullName: 'Reza Mahendra' },
          },
        ]),
      },
      companyHoliday: { findMany: vi.fn().mockResolvedValue([]) },
      blockerCategory: {
        findMany: vi.fn().mockResolvedValue([
          { code: 'NETWORK', name: 'Jaringan & Koneksi', groupName: '2. Kantor & Perangkat' },
          { code: 'TECHNICAL', name: 'Teknis & Kode Program', groupName: '1. Teknis & Sistem' },
        ]),
      },
      blockerTicket: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 't-1',
            type: 'NETWORK',
            severity: 'CRITICAL',
            status: 'IN_PROGRESS',
            description: 'Internet utama down di lantai 2',
            raisedAt: new Date('2026-11-21T01:00:00.000Z'), // > 48 jam lalu
            createdAt: new Date('2026-11-21T01:00:00.000Z'),
            resolvedAt: null,
            targetResolutionAt: new Date('2026-11-22T01:00:00.000Z'), // SLA breached!
            isPaused: false,
            autoEscalationLevel: 1,
            raisedByUserId: 'u-dev',
            assignedOwnerId: 'u-net',
            raisedBy: { id: 'u-dev', fullName: 'Aditya Nugroho' },
            assignedOwner: { id: 'u-net', fullName: 'Reza Mahendra' },
          },
          {
            id: 't-2',
            type: 'NETWORK',
            severity: 'HIGH',
            status: 'RESOLVED',
            description: 'WiFi ruang rapat lambat',
            raisedAt: new Date('2026-11-20T01:00:00.000Z'),
            createdAt: new Date('2026-11-20T01:00:00.000Z'),
            resolvedAt: new Date('2026-11-20T05:00:00.000Z'), // 4 jam
            targetResolutionAt: new Date('2026-11-20T09:00:00.000Z'),
            isPaused: false,
            autoEscalationLevel: 0,
            raisedByUserId: 'u-dev',
            assignedOwnerId: 'u-net',
            raisedBy: { id: 'u-dev', fullName: 'Aditya Nugroho' },
            assignedOwner: { id: 'u-net', fullName: 'Reza Mahendra' },
          },
        ]),
      },
    };

    const s = new ReportsService(orgPrisma);
    const report = await s.getCategoryAnalysisReport('month', 'NETWORK', {
      userRole: CanonicalRole.CEO_MANAGEMENT,
    });

    expect(report.categoryFilter).toBe('NETWORK');
    expect(report.summary.totalTickets).toBe(2);
    expect(report.summary.openTickets).toBe(1);
    expect(report.summary.resolvedTickets).toBe(1);
    expect(report.summary.slaBreachedTickets).toBe(1);
    expect(report.summary.recurringCategoriesCount).toBe(1);
    expect(report.summary.avgMttrHours).toBe(4);
    expect(report.categoryBreakdown[0].categoryName).toBe('Jaringan & Koneksi');
    expect(report.categoryBreakdown[0].isRecurring).toBe(true);
    expect(report.escalationCases).toHaveLength(2);
    expect(report.escalationCases[0].ticketId).toBe('t-1');
    expect(report.escalationCases[0].isSlaBreached).toBe(true);
    expect(report.escalationCases[0].escalationReasons).toEqual(
      expect.arrayContaining([
        'Melewati batas waktu SLA',
        'Eskalasi otomatis Level 1',
        expect.stringContaining('Berulang 2x di Engineering'),
      ]),
    );

    const csv = await s.exportCategoryAnalysisCsv('month', 'NETWORK', {
      userRole: CanonicalRole.CEO_MANAGEMENT,
    });
    expect(csv.data.startsWith('\uFEFF')).toBe(true);
    expect(csv.data).toContain('"Jaringan & Koneksi"');
  });

  it('maps team workload transparently, excludes CEO/Admin & leave days, handles zero commitments safely, and locks HEAD division', async () => {
    const orgPrisma: any = {
      organizationalAssignment: {
        findMany: vi.fn().mockResolvedValue([
          {
            userId: 'u-ceo',
            jobTitle: 'CEO',
            function: 'Management',
            employmentStatus: 'PERMANENT',
            role: CanonicalRole.CEO_MANAGEMENT,
            user: { fullName: 'Direktur Utama' },
          },
          {
            userId: 'u-dev1',
            jobTitle: 'Frontend Engineer',
            function: 'Engineering',
            employmentStatus: 'PERMANENT',
            role: CanonicalRole.EMPLOYEE,
            user: { fullName: 'Aditya Nugroho' },
          },
          {
            userId: 'u-dev2',
            jobTitle: 'Backend Engineer',
            function: 'Engineering',
            employmentStatus: 'PERMANENT',
            role: CanonicalRole.EMPLOYEE,
            user: { fullName: 'Dewi Lestari' },
          },
          {
            userId: 'u-sales',
            jobTitle: 'Account Executive',
            function: 'Sales',
            employmentStatus: 'PERMANENT',
            role: CanonicalRole.EMPLOYEE,
            user: { fullName: 'Nadia Putri' },
          },
        ]),
      },
      companyHoliday: { findMany: vi.fn().mockResolvedValue([]) },
      // Today only -> 1 workday (2026-11-23)
      dailyAccountabilityRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            userId: 'u-dev1',
            workDate: new Date('2026-11-23T00:00:00.000Z'),
            commitments: [
              { id: 'c1', isCarryOver: true, carryOverDaysCount: 3 },
              { id: 'c2', isCarryOver: true, carryOverDaysCount: 2 },
              { id: 'c3', isCarryOver: false, carryOverDaysCount: 0 },
              { id: 'c4', isCarryOver: false, carryOverDaysCount: 0 },
            ],
            additionalWorks: [{ id: 'a1' }],
          },
          {
            userId: 'u-sales',
            workDate: new Date('2026-11-23T00:00:00.000Z'),
            commitments: [],
            additionalWorks: [],
          },
        ]),
      },
      leaveRequest: {
        findMany: vi.fn().mockResolvedValue([
          // Dewi Lestari cuti resmi hari ini -> harus ditandai EXEMPT
          {
            userId: 'u-dev2',
            startDate: new Date('2026-11-23T00:00:00.000Z'),
            endDate: new Date('2026-11-23T00:00:00.000Z'),
          },
        ]),
      },
      boundedExemption: { findMany: vi.fn().mockResolvedValue([]) },
      blockerTicket: {
        findMany: vi.fn().mockResolvedValue([
          { assignedOwnerId: 'u-dev1' },
          { assignedOwnerId: 'u-dev1' },
        ]),
      },
    };

    const s = new ReportsService(orgPrisma);
    const report = await s.getWorkloadReport('today', 'ALL', {
      userRole: CanonicalRole.CEO_MANAGEMENT,
    });

    // CEO excluded -> hanya 3 personil operasional (u-dev1, u-dev2, u-sales)
    expect(report.summary.totalOperationalMembers).toBe(3);
    expect(report.summary.activeMembers).toBe(2);
    expect(report.summary.exemptMembers).toBe(1);

    const engDiv = report.divisionWorkloads.find((d) => d.functionCode === 'Engineering');
    const salesDiv = report.divisionWorkloads.find((d) => d.functionCode === 'Sales');
    expect(engDiv).toBeDefined();
    expect(engDiv!.workloadLevel).toBe('HIGH');
    expect(engDiv!.exemptMembers).toBe(1);
    expect(engDiv!.members.find((m) => m.userId === 'u-dev2')?.workloadLevel).toBe('EXEMPT');
    expect(salesDiv).toBeDefined();
    expect(salesDiv!.workloadLevel).toBe('LOW');
    expect(salesDiv!.avgCommitmentsPerMemberPerDay).toBe(0);

    // HEAD Engineering ditolak jika meminta Sales
    await expect(
      s.getWorkloadReport('today', 'ALL', {
        userId: 'u-head',
        userRole: CanonicalRole.HEAD,
        userFunction: 'Engineering',
        filterFunction: 'Sales',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.AUTH_FORBIDDEN_SCOPE });

    const csv = await s.exportWorkloadCsv('today', 'ALL', {
      userRole: CanonicalRole.CEO_MANAGEMENT,
    });
    expect(csv.data.startsWith('\uFEFF')).toBe(true);
    expect(csv.data).toContain('"Tinggi / Padat"');
    expect(csv.data).toContain('"Rendah / Longgar"');
  });

  it('allows HEAD with active TemporaryReviewerAssignment to view delegated Delivery report while rejecting Sales', async () => {
    const orgPrisma: any = {
      organizationalAssignment: {
        findMany: vi.fn().mockResolvedValue([
          {
            userId: 'u-head-adi',
            jobTitle: 'Technical Lead',
            function: 'Engineering',
            employmentStatus: 'PERMANENT',
            role: CanonicalRole.HEAD,
            directManagerId: null,
            user: { fullName: 'Adi Setiawan' },
          },
          {
            userId: 'u-del-1',
            jobTitle: 'Project Manager',
            function: 'Delivery',
            employmentStatus: 'PERMANENT',
            role: CanonicalRole.PROJECT_MANAGER,
            directManagerId: 'u-head-adi',
            user: { fullName: 'Staf Delivery' },
          },
          {
            userId: 'u-sales-1',
            jobTitle: 'Sales',
            function: 'Sales',
            employmentStatus: 'PERMANENT',
            role: CanonicalRole.EMPLOYEE,
            directManagerId: null,
            user: { fullName: 'Staf Sales' },
          },
        ]),
      },
      temporaryReviewerAssignment: {
        findMany: vi.fn().mockResolvedValue([{ targetFunction: 'Delivery' }]),
      },
      companyHoliday: { findMany: vi.fn().mockResolvedValue([]) },
      dailyAccountabilityRecord: { findMany: vi.fn().mockResolvedValue([]) },
      leaveRequest: { findMany: vi.fn().mockResolvedValue([]) },
      boundedExemption: { findMany: vi.fn().mockResolvedValue([]) },
      blockerTicket: { findMany: vi.fn().mockResolvedValue([]) },
    };

    const s = new ReportsService(orgPrisma);
    const delReport = await s.getExecutiveReport('today', 'ALL', {
      userId: 'u-head-adi',
      userRole: CanonicalRole.HEAD,
      userFunction: 'Engineering',
      filterFunction: 'Delivery',
    });
    expect(delReport.lockedFunction).toBeNull();
    expect(delReport.availableFunctions.map((f) => f.value)).toEqual(['Delivery', 'Engineering']);
    expect(delReport.summary.totalEmployees).toBe(1);

    await expect(
      s.getExecutiveReport('today', 'ALL', {
        userId: 'u-head-adi',
        userRole: CanonicalRole.HEAD,
        userFunction: 'Engineering',
        filterFunction: 'Sales',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.AUTH_FORBIDDEN_SCOPE });
  });
});

