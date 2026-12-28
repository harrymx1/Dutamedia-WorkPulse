import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  BlockerStatus,
  OvertimeOutcome,
  OvertimeReportType,
  PointApprovalStatus,
  PointLedgerStatus,
  PolicyCategory,
  TaskPriorityLevel,
  WorkWeight,
  ZeroCommitmentReviewStatus,
} from '@prisma/client';
import { OvertimeReportService } from './overtime-report.service';

describe('OvertimeReportService (Pemisahan Laporan Lembur — DEC-020)', () => {
  let service: OvertimeReportService;
  let mockPrisma: any;
  let mockClock: any;
  let mockPolicy: any;
  let mockEvidence: any;
  let mockLedgerEngine: any;

  beforeEach(() => {
    mockClock = {
      todayString: vi.fn(() => '2026-12-21'), // Senin
      now: vi.fn(() => new Date('2026-12-21T14:30:00.000Z')), // 21:30 WIB
    };
    mockPolicy = {
      getActivePolicy: vi.fn().mockImplementation(async (cat: PolicyCategory) => {
        if (cat === PolicyCategory.POINT_SYSTEM) {
          return { configurationValues: { overtimeReportWindowWorkdays: 1, overtimeBonusPoints: 5 } };
        }
        return { configurationValues: {} };
      }),
    };
    mockEvidence = {
      attachEvidencesInTx: vi.fn().mockResolvedValue(undefined),
    };
    mockLedgerEngine = {
      processOvertimeReportSubmitted: vi.fn().mockResolvedValue(undefined),
    };
    mockPrisma = {
      companyHoliday: { findMany: vi.fn().mockResolvedValue([]) },
      leaveRequest: { findFirst: vi.fn().mockResolvedValue(null) },
      boundedExemption: { findFirst: vi.fn().mockResolvedValue(null) },
      organizationalAssignment: {
        findFirst: vi.fn().mockResolvedValue({
          function: 'Engineering',
          directManagerId: 'mgr-1',
        }),
      },
      temporaryReviewerAssignment: { findMany: vi.fn().mockResolvedValue([]) },
      user: { findUnique: vi.fn().mockResolvedValue({ fullName: 'Budi Santoso' }) },
      notification: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
      dailyAccountabilityRecord: { findUnique: vi.fn() },
      overtimeReport: {
        findUnique: vi.fn(),
        create: vi.fn().mockImplementation(async ({ data }: any) => ({ id: 'ot-1', ...data })),
        update: vi.fn().mockResolvedValue({}),
        delete: vi.fn().mockResolvedValue({}),
      },
      pointLedgerEntry: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
      $transaction: vi.fn(async (cb: any) => cb(mockPrisma)),
    };

    service = new OvertimeReportService(
      mockPrisma,
      mockClock,
      mockPolicy,
      mockEvidence,
      mockLedgerEngine,
    );
  });

  it('getContext: hanya memakai nilai enum BlockerStatus yang sah (tanpa ESCALATED)', async () => {
    mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
      id: 'rec-1',
      eodSubmittedAt: new Date('2026-12-21T10:30:00.000Z'),
      zeroCommitmentReviewStatus: null,
      orgContextSnapshot: {},
      commitments: [],
      additionalWorks: [],
      overtimeReports: [],
    });
    mockPrisma.overtimeReport.count = vi.fn().mockResolvedValue(0);
    mockPrisma.overtimeReport.findMany = vi.fn().mockResolvedValue([]);
    mockPrisma.projectAuthorityMapping = { findMany: vi.fn().mockResolvedValue([]) };
    mockPrisma.blockerTicket = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'blk-1',
          severity: 'HIGH',
          status: BlockerStatus.IN_PROGRESS,
          description: 'Server lambat',
          projectCodeReference: 'PRJ-01',
        },
      ]),
    };

    const res = await service.getContext('usr-1');
    expect(res.activeBlockers).toHaveLength(1);
    expect(mockPrisma.blockerTicket.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: {
            in: [
              BlockerStatus.OPEN,
              BlockerStatus.ACKNOWLEDGED,
              BlockerStatus.IN_PROGRESS,
              BlockerStatus.PAUSED,
            ],
          },
        },
      }),
    );
    const passedStatuses = mockPrisma.blockerTicket.findMany.mock.calls[0][0].where.status.in;
    expect(passedStatuses).not.toContain('ESCALATED');
  });

  it('Keputusan 1A: menolak tanggal yang melewati batas overtimeReportWindowWorkdays (default 1 hari kerja)', async () => {
    mockClock.todayString.mockReturnValue('2026-12-23'); // Rabu (lewat 2 hari kerja dari Senin 21)
    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-21',
        reportType: OvertimeReportType.NEW_OVERTIME_TASK,
        taskText: 'Perbaikan query lambat malam hari',
        startTime: '18:00',
        endTime: '20:00',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Menyelesaikan optimasi query produksi.',
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/1'],
        noBeforeEvidenceDeclared: true,
      } as any),
    ).rejects.toThrow('Batas pengiriman Laporan Lembur');
  });

  it('Keputusan 2A: menolak jika Evaluasi Sore belum dikirim dan 0 Komitmen belum disetujui', async () => {
    mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
      id: 'rec-1',
      eodSubmittedAt: null,
      zeroCommitmentReviewStatus: ZeroCommitmentReviewStatus.PENDING,
      commitments: [],
      additionalWorks: [],
      overtimeReports: [],
    });

    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-21',
        reportType: OvertimeReportType.NEW_OVERTIME_TASK,
        taskText: 'Perbaikan layanan malam hari',
        startTime: '18:00',
        endTime: '20:00',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Mengerjakan perbaikan sistem setelah jam kerja.',
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/2'],
        noBeforeEvidenceDeclared: true,
      } as any),
    ).rejects.toThrow('Kirim Evaluasi Sore');
  });

  it('Keputusan 3A: menolak Sabtu/Minggu, Tanggal Merah, serta Cuti/Dispensasi resmi', async () => {
    // Minggu 2026-12-20
    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-20',
        reportType: OvertimeReportType.NEW_OVERTIME_TASK,
        taskText: 'Kerja hari Minggu',
        startTime: '10:00',
        endTime: '12:00',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Pengujian malam di akhir pekan.',
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/3'],
        noBeforeEvidenceDeclared: true,
      } as any),
    ).rejects.toThrow('Sabtu dan Minggu');

    // Tanggal Merah resmi pada Senin 2026-12-21
    mockPrisma.companyHoliday.findMany.mockResolvedValue([
      { holidayDate: new Date('2026-12-21'), holidayName: 'Libur Nasional Uji' },
    ]);
    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-21',
        reportType: OvertimeReportType.NEW_OVERTIME_TASK,
        taskText: 'Kerja di tanggal merah',
        startTime: '18:00',
        endTime: '20:00',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Menangani layanan saat libur resmi.',
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/4'],
        noBeforeEvidenceDeclared: true,
      } as any),
    ).rejects.toThrow('Tanggal Merah');

    // Hari Kerja Normal tetapi Cuti Resmi
    mockPrisma.companyHoliday.findMany.mockResolvedValue([]);
    mockPrisma.leaveRequest.findFirst.mockResolvedValue({ id: 'lv-1', leaveType: 'ANNUAL' });
    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-21',
        reportType: OvertimeReportType.NEW_OVERTIME_TASK,
        taskText: 'Kerja saat sedang cuti',
        startTime: '18:00',
        endTime: '20:00',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Mencoba isi lembur di hari cuti.',
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/5'],
        noBeforeEvidenceDeclared: true,
      } as any),
    ).rejects.toThrow('Cuti');
  });

  it('Jenis A (CONTINUE_COMMITMENT): mendukung COMPLETED, ADDITIONAL_PROGRESS, UNRESOLVED_ATTEMPT dan menolak duplikat 409', async () => {
    const baseRecord = {
      id: 'rec-1',
      eodSubmittedAt: new Date('2026-12-21T10:30:00.000Z'),
      orgContextSnapshot: {},
      commitments: [
        {
          id: 'cmt-1',
          sequenceNo: 1,
          taskText: 'Integrasi webhook pembayaran',
          outcome: 'PARTIALLY_COMPLETED',
          weight: WorkWeight.HIGH,
          approvedWeight: null,
          priorityLevel: TaskPriorityLevel.NORMAL,
          chainRootId: 'cmt-1',
        },
        {
          id: 'cmt-2',
          sequenceNo: 2,
          taskText: 'Migrasi indeks laporan',
          outcome: 'NOT_COMPLETED',
          weight: WorkWeight.MEDIUM,
          approvedWeight: null,
          priorityLevel: TaskPriorityLevel.NORMAL,
          chainRootId: 'cmt-2',
        },
      ],
      additionalWorks: [],
      overtimeReports: [],
    };
    mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(baseRecord);

    // 1) COMPLETED pada PARTIALLY_COMPLETED -> weightApprovalStatus PENDING
    const res1 = await service.createOvertimeReport('usr-1', {
      workDate: '2026-12-21',
      reportType: OvertimeReportType.CONTINUE_COMMITMENT,
      sourceCommitmentId: 'cmt-1',
      startTime: '17:30',
      endTime: '20:00',
      outcome: OvertimeOutcome.COMPLETED,
      overtimeNote: 'Menyelesaikan seluruh pengujian integrasi webhook.',
      afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/10'],
    } as any);
    expect(res1.weightApprovalStatus).toBe(PointApprovalStatus.PENDING);
    expect(res1.durationMinutes).toBe(150);

    // 2) ADDITIONAL_PROGRESS pada NOT_COMPLETED -> weightApprovalStatus PENDING
    const res2 = await service.createOvertimeReport('usr-1', {
      workDate: '2026-12-21',
      reportType: OvertimeReportType.CONTINUE_COMMITMENT,
      sourceCommitmentId: 'cmt-2',
      startTime: '20:00',
      endTime: '21:30',
      outcome: OvertimeOutcome.ADDITIONAL_PROGRESS,
      overtimeNote: 'Mencapai progres 60 persen pada skrip indeks laporan.',
      afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/11'],
    } as any);
    expect(res2.weightApprovalStatus).toBe(PointApprovalStatus.PENDING);

    // 3) UNRESOLVED_ATTEMPT pada PARTIALLY_COMPLETED -> NOT_REQUIRED
    const res3 = await service.createOvertimeReport('usr-1', {
      workDate: '2026-12-21',
      reportType: OvertimeReportType.CONTINUE_COMMITMENT,
      sourceCommitmentId: 'cmt-1',
      startTime: '21:30',
      endTime: '22:00',
      outcome: OvertimeOutcome.UNRESOLVED_ATTEMPT,
      overtimeNote: 'Sudah dicoba ulang namun masih menunggu pihak payment gateway.',
      afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/issues/12'],
    } as any);
    expect(res3.weightApprovalStatus).toBe(PointApprovalStatus.NOT_REQUIRED);

    // 4) Duplikat pada sourceCommitmentId yang sama -> 409 CONFLICT
    mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
      ...baseRecord,
      overtimeReports: [{ id: 'ot-dup', sourceCommitmentId: 'cmt-1' }],
    });
    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-21',
        reportType: OvertimeReportType.CONTINUE_COMMITMENT,
        sourceCommitmentId: 'cmt-1',
        startTime: '22:00',
        endTime: '23:00',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Mencoba mengirim ulang laporan lembur tugas yang sama.',
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/13'],
      } as any),
    ).rejects.toThrow('sudah memiliki Laporan Lembur');
  });

  it('Jenis B (NEW_OVERTIME_TASK): mendukung lintas tengah malam (22:00–01:00) dan otomatis Prioritas Tinggi untuk Insiden Operasional', async () => {
    mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
      id: 'rec-1',
      eodSubmittedAt: new Date('2026-12-21T10:30:00.000Z'),
      commitments: [],
      additionalWorks: [],
      overtimeReports: [],
    });

    const created = await service.createOvertimeReport('usr-1', {
      workDate: '2026-12-21',
      reportType: OvertimeReportType.NEW_OVERTIME_TASK,
      taskText: 'Perbaikan server down tengah malam',
      isOperationalIncident: true,
      priorityLevel: TaskPriorityLevel.NORMAL, // harus otomatis jadi HIGH
      weight: WorkWeight.HIGH,
      startTime: '22:00',
      endTime: '01:00',
      outcome: OvertimeOutcome.COMPLETED,
      overtimeNote: 'Memulihkan database dan layanan aplikasi hingga stabil.',
      noBeforeEvidenceDeclared: true,
      afterEvidenceLinks: ['https://status.dutamedia.internal/incident-99'],
    } as any);

    expect(created.priorityLevel).toBe(TaskPriorityLevel.HIGH);
    expect(created.durationMinutes).toBe(180);
    expect(created.weightApprovalStatus).toBe(PointApprovalStatus.PENDING);
    expect(mockLedgerEngine.processOvertimeReportSubmitted).toHaveBeenCalledWith('ot-1');
  });

  it('deleteOvertimeReport: hanya mengizinkan hapus saat masih PENDING dan menolak jika sudah diperiksa atasan', async () => {
    mockPrisma.overtimeReport.findUnique.mockResolvedValue({
      id: 'ot-pending',
      userId: 'usr-1',
      overtimeApprovalStatus: PointApprovalStatus.PENDING,
      weightApprovalStatus: PointApprovalStatus.PENDING,
    });
    const okRes = await service.deleteOvertimeReport('usr-1', 'ot-pending');
    expect(okRes.deleted).toBe(true);
    expect(mockPrisma.pointLedgerEntry.deleteMany).toHaveBeenCalled();

    mockPrisma.overtimeReport.findUnique.mockResolvedValue({
      id: 'ot-done',
      userId: 'usr-1',
      overtimeApprovalStatus: PointApprovalStatus.APPROVED,
      weightApprovalStatus: PointApprovalStatus.APPROVED,
    });
    await expect(service.deleteOvertimeReport('usr-1', 'ot-done')).rejects.toThrow(
      'tidak dapat dihapus',
    );
  });

  it('menolak CONTINUE_ADDITIONAL_WORK untuk alasan lupa catat pagi (MISSED_IN_PLANNING)', async () => {
    mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
      id: 'rec-1',
      eodSubmittedAt: new Date('2026-12-21T10:30:00.000Z'),
      orgContextSnapshot: {},
      commitments: [],
      additionalWorks: [
        {
          id: 'aw-missed',
          taskText: 'Tugas lupa dicatat pagi',
          outcome: 'PARTIALLY_COMPLETED',
          reason: 'MISSED_IN_PLANNING',
          weight: WorkWeight.MEDIUM,
          approvedWeight: null,
          priorityLevel: TaskPriorityLevel.NORMAL,
          chainRootId: 'aw-missed',
        },
      ],
      overtimeReports: [],
    });

    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-21',
        reportType: OvertimeReportType.CONTINUE_ADDITIONAL_WORK,
        sourceAdditionalWorkId: 'aw-missed',
        startTime: '17:30',
        endTime: '19:00',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Mencoba klaim lembur untuk tugas lupa catat pagi.',
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/88'],
      } as any),
    ).rejects.toThrow(/Terlewat Catat Pagi/);
  });

  it('CONTINUE_COMMITMENT menyalin resolvingBlockerId (bukan hindering linkedBlockerId)', async () => {
    mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
      id: 'rec-1',
      eodSubmittedAt: new Date('2026-12-21T10:30:00.000Z'),
      orgContextSnapshot: {
        commitmentMeta: {
          1: {
            linkedBlockerId: 'blk-hindering-only',
            resolvingBlockerId: 'blk-resolving-1',
          },
        },
      },
      commitments: [
        {
          id: 'cmt-res-1',
          sequenceNo: 1,
          taskText: 'Selesaikan perbaikan Blocker malam',
          outcome: 'PARTIALLY_COMPLETED',
          weight: WorkWeight.HIGH,
          approvedWeight: null,
          priorityLevel: TaskPriorityLevel.NORMAL,
          chainRootId: 'cmt-res-1',
        },
      ],
      additionalWorks: [],
      overtimeReports: [],
    });

    const created = await service.createOvertimeReport('usr-1', {
      workDate: '2026-12-21',
      reportType: OvertimeReportType.CONTINUE_COMMITMENT,
      sourceCommitmentId: 'cmt-res-1',
      startTime: '18:00',
      endTime: '20:00',
      outcome: OvertimeOutcome.COMPLETED,
      overtimeNote: 'Menyelesaikan perbaikan Blocker pada sesi lembur.',
      afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/89'],
    } as any);

    expect(created.linkedBlockerId).toBe('blk-resolving-1');
  });

  it('NEW_OVERTIME_TASK menegakkan kuota maxSelfHighPriorityPerDay lintas Komitmen, AW, dan Lembur Baru', async () => {
    mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
      id: 'rec-1',
      eodSubmittedAt: new Date('2026-12-21T10:30:00.000Z'),
      orgContextSnapshot: { commitmentMeta: {} },
      commitments: [
        { id: 'c-h1', sequenceNo: 1, priorityLevel: TaskPriorityLevel.HIGH },
      ],
      additionalWorks: [
        { id: 'aw-h1', priorityLevel: TaskPriorityLevel.HIGH, reason: 'URGENT_REQUEST', linkedBlockerId: null },
      ],
      overtimeReports: [],
    });

    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-21',
        reportType: OvertimeReportType.NEW_OVERTIME_TASK,
        taskText: 'Tugas lembur baru prioritas tinggi ke-3',
        isOperationalIncident: false,
        priorityLevel: TaskPriorityLevel.HIGH,
        weight: WorkWeight.HIGH,
        startTime: '18:00',
        endTime: '20:00',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Mencoba memilih Prioritas Tinggi melebihi kuota harian.',
        noBeforeEvidenceDeclared: true,
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/90'],
      } as any),
    ).rejects.toThrow(/Maksimal 2 tugas Prioritas Tinggi pilihan sendiri/);
  });

  it('NEW_OVERTIME_TASK dengan isManagerAssigned valid melewati kuota Prioritas Tinggi dan menyimpan overtimeReportMeta (#7)', async () => {
    mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
      id: 'rec-1',
      eodSubmittedAt: new Date('2026-12-21T10:30:00.000Z'),
      orgContextSnapshot: { commitmentMeta: {} },
      commitments: [
        { id: 'c-h1', sequenceNo: 1, priorityLevel: TaskPriorityLevel.HIGH },
      ],
      additionalWorks: [
        { id: 'aw-h1', priorityLevel: TaskPriorityLevel.HIGH, reason: 'URGENT_REQUEST', linkedBlockerId: null },
      ],
      overtimeReports: [],
    });
    mockPrisma.dailyAccountabilityRecord.update = vi.fn().mockResolvedValue({});
    mockPrisma.user.findUnique.mockImplementation(async ({ where }: any) => {
      if (where?.id === 'mgr-2') {
        return { id: 'mgr-2', fullName: 'Dimas Lead', status: 'ACTIVE' };
      }
      return { id: 'usr-1', fullName: 'Budi Santoso', status: 'ACTIVE' };
    });
    mockPrisma.organizationalAssignment.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.userId === 'mgr-2') {
        return { employmentStatus: 'PERMANENT', role: 'HEAD' };
      }
      return { function: 'Engineering', directManagerId: 'mgr-1' };
    });

    // Tanpa assignedByUserId -> ditolak
    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-21',
        reportType: OvertimeReportType.NEW_OVERTIME_TASK,
        taskText: 'Rilis patch keamanan malam atas arahan atasan',
        isManagerAssigned: true,
        priorityLevel: TaskPriorityLevel.HIGH,
        weight: WorkWeight.HIGH,
        startTime: '18:00',
        endTime: '20:00',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Menjalankan rilis patch keamanan malam sesuai arahan.',
        noBeforeEvidenceDeclared: true,
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/91'],
      } as any),
    ).rejects.toThrow(/Pilih nama atasan/i);

    // Memilih diri sendiri -> ditolak
    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-21',
        reportType: OvertimeReportType.NEW_OVERTIME_TASK,
        taskText: 'Rilis patch keamanan malam atas arahan atasan',
        isManagerAssigned: true,
        assignedByUserId: 'usr-1',
        priorityLevel: TaskPriorityLevel.HIGH,
        weight: WorkWeight.HIGH,
        startTime: '18:00',
        endTime: '20:00',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Menjalankan rilis patch keamanan malam sesuai arahan.',
        noBeforeEvidenceDeclared: true,
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/91'],
      } as any),
    ).rejects.toThrow(/diri sendiri/i);

    // Dengan atasan valid -> lolos kuota 2/2, simpan metadata, & kirim notifikasi
    const created = await service.createOvertimeReport('usr-1', {
      workDate: '2026-12-21',
      reportType: OvertimeReportType.NEW_OVERTIME_TASK,
      taskText: 'Rilis patch keamanan malam atas arahan atasan',
      isManagerAssigned: true,
      assignedByUserId: 'mgr-2',
      priorityLevel: TaskPriorityLevel.HIGH,
      weight: WorkWeight.HIGH,
      startTime: '18:00',
      endTime: '20:00',
      outcome: OvertimeOutcome.COMPLETED,
      overtimeNote: 'Menjalankan rilis patch keamanan malam sesuai arahan.',
      noBeforeEvidenceDeclared: true,
      afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/91'],
    } as any);

    expect(created.isManagerAssigned).toBe(true);
    expect(created.assignedByUserId).toBe('mgr-2');
    expect(created.assignedByName).toBe('Dimas Lead');
    expect(mockPrisma.dailyAccountabilityRecord.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rec-1' },
        data: expect.objectContaining({
          orgContextSnapshot: expect.objectContaining({
            overtimeReportMeta: {
              'ot-1': {
                isManagerAssigned: true,
                assignedByUserId: 'mgr-2',
                assignedByName: 'Dimas Lead',
              },
            },
          }),
        }),
      }),
    );
  });

  it('Butir 2.1: menyaring tiket Blocker Sensitif dari getContext dan menolak penautannya pada createOvertimeReport bagi pengguna luar cakupan', async () => {
    mockClock.todayString.mockReturnValue('2026-12-21');
    mockPrisma.organizationalAssignment.findMany = vi.fn().mockResolvedValue([
      { userId: 'usr-1', role: 'EMPLOYEE', function: 'Engineering', directManagerId: 'mgr-eng' },
      { userId: 'head-hr', role: 'HEAD', function: 'HRGA', directManagerId: 'ceo-1' },
    ]);
    mockPrisma.blockerTicket = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'blk-tech-open',
          type: 'TECHNICAL',
          severity: 'HIGH',
          status: 'OPEN',
          description: '[Bug API] Error validasi payload',
          projectCodeReference: null,
          raisedByUserId: 'mgr-eng',
          assignedOwnerId: 'mgr-eng',
        },
        {
          id: 'blk-legal-sens',
          type: 'LEGAL',
          severity: 'HIGH',
          status: 'OPEN',
          description: '[NDA Rahasia] Review klausul kontrak',
          projectCodeReference: null,
          raisedByUserId: 'head-hr',
          assignedOwnerId: 'head-hr',
        },
      ]),
    };

    const ctx = await service.getContext('usr-1', '2026-12-21');
    expect(ctx.activeBlockers.map((b: any) => b.id)).toEqual(['blk-tech-open']);
  });

  it('Butir 2.5: mengecualikan tugas DO_NOT_CONTINUE dari continuableTasks dan menolaknya pada createOvertimeReport', async () => {
    mockClock.todayString.mockReturnValue('2026-12-21');
    mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
      id: 'rec-1',
      userId: 'usr-1',
      workDate: new Date('2026-12-21T00:00:00.000Z'),
      eodSubmittedAt: new Date('2026-12-21T10:30:00.000Z'),
      orgContextSnapshot: {},
      commitments: [
        {
          id: 'cmt-cont',
          sequenceNo: 1,
          taskText: 'Lanjutkan integrasi API',
          outcome: 'PARTIALLY_COMPLETED',
          continuation: 'CONTINUE',
          weight: WorkWeight.MEDIUM,
          priorityLevel: TaskPriorityLevel.NORMAL,
        },
        {
          id: 'cmt-stop',
          sequenceNo: 2,
          taskText: 'Tugas tidak dilanjutkan',
          outcome: 'NOT_COMPLETED',
          continuation: 'DO_NOT_CONTINUE',
          weight: WorkWeight.MEDIUM,
          priorityLevel: TaskPriorityLevel.NORMAL,
        },
      ],
      additionalWorks: [
        {
          id: 'aw-stop',
          taskText: 'Tambahan tidak dilanjutkan',
          reason: 'MANAGER_ASSIGNMENT',
          outcome: 'PARTIALLY_COMPLETED',
          continuation: 'DO_NOT_CONTINUE',
          weight: WorkWeight.LOW,
          priorityLevel: TaskPriorityLevel.NORMAL,
        },
      ],
      overtimeReports: [],
    });

    const ctx = await service.getContext('usr-1', '2026-12-21');
    expect(ctx.continuableTasks.map((t: any) => t.sourceId)).toEqual(['cmt-cont']);

    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-21',
        reportType: OvertimeReportType.CONTINUE_COMMITMENT,
        sourceCommitmentId: 'cmt-stop',
        startTime: '18:00',
        endTime: '20:00',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Mencoba melapor lembur tugas yang sudah dihentikan.',
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/100'],
      } as any),
    ).rejects.toThrow(/Tidak Dilanjutkan/i);

    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-21',
        reportType: OvertimeReportType.CONTINUE_ADDITIONAL_WORK,
        sourceAdditionalWorkId: 'aw-stop',
        startTime: '18:00',
        endTime: '20:00',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Mencoba melapor lembur tambahan yang sudah dihentikan.',
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/101'],
      } as any),
    ).rejects.toThrow(/Tidak Dilanjutkan/i);
  });

  it('Butir 2.6: mengizinkan susulan kemarin <= 09:30 WIB, menolak > 09:30 WIB, menyembunyikan tanggal kemarin tidak layak, dan mencegah anti-dobel lintas hari', async () => {
    // Hari ini Selasa 22 Des 2026, jam 09:15 WIB (02:15 UTC)
    mockClock.todayString.mockReturnValue('2026-12-22');
    mockClock.now.mockReturnValue(new Date('2026-12-22T02:15:00.000Z'));
    mockPrisma.dailyAccountabilityRecord.findUnique.mockImplementation(async ({ where }: any) => {
      const ds = where?.userId_workDate?.workDate?.toISOString().split('T')[0];
      if (ds === '2026-12-21') {
        return {
          id: 'rec-21',
          userId: 'usr-1',
          workDate: new Date('2026-12-21T00:00:00.000Z'),
          eodSubmittedAt: new Date('2026-12-21T10:30:00.000Z'),
          orgContextSnapshot: {},
          commitments: [
            {
              id: 'cmt-copied',
              sequenceNo: 1,
              taskText: 'Sudah disalin ke hari ini',
              outcome: 'PARTIALLY_COMPLETED',
              continuation: 'CONTINUE',
              weight: WorkWeight.MEDIUM,
              priorityLevel: TaskPriorityLevel.NORMAL,
            },
            {
              id: 'cmt-open',
              sequenceNo: 2,
              taskText: 'Belum disalin',
              outcome: 'PARTIALLY_COMPLETED',
              continuation: 'CONTINUE',
              weight: WorkWeight.MEDIUM,
              priorityLevel: TaskPriorityLevel.NORMAL,
            },
          ],
          additionalWorks: [],
          overtimeReports: [],
        };
      }
      return null;
    });
    mockPrisma.commitment = {
      findMany: vi.fn().mockResolvedValue([
        { originCommitmentId: 'cmt-copied', originAdditionalWorkId: null },
      ]),
    };

    // 1. Pukul 09:15 WIB -> tanggal 21 Des masih muncul di availableDates dan cmt-copied dikeluarkan dari continuableTasks
    const ctxMorning = await service.getContext('usr-1', '2026-12-21');
    expect(ctxMorning.availableDates.map((d: any) => d.workDate)).toEqual([
      '2026-12-22',
      '2026-12-21',
    ]);
    expect(ctxMorning.pointSystem.overtimeNextWorkdayCutoff).toBe('09:30');
    expect(ctxMorning.continuableTasks.map((t: any) => t.sourceId)).toEqual(['cmt-open']);

    // 2. Mencoba lapor lembur tugas yang sudah disalin ke komitmen hari ini -> ditolak 409
    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-21',
        reportType: OvertimeReportType.CONTINUE_COMMITMENT,
        sourceCommitmentId: 'cmt-copied',
        startTime: '21:00',
        endTime: '23:00',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Menyelesaikan tugas yang sudah disalin ke komitmen besok.',
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/102'],
      } as any),
    ).rejects.toThrow(/sudah disalin ke Morning Commitment hari berikutnya/i);

    // 3. Pukul 09:15 WIB -> tugas NEW_OVERTIME_TASK kemarin masih diizinkan
    const okNew = await service.createOvertimeReport('usr-1', {
      workDate: '2026-12-21',
      reportType: OvertimeReportType.NEW_OVERTIME_TASK,
      taskText: 'Hotfix malam kemarin lewat tengah malam',
      weight: WorkWeight.MEDIUM,
      priorityLevel: TaskPriorityLevel.NORMAL,
      startTime: '23:00',
      endTime: '00:30',
      outcome: OvertimeOutcome.COMPLETED,
      overtimeNote: 'Hotfix layanan darurat lewat tengah malam.',
      noBeforeEvidenceDeclared: true,
      afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/103'],
    } as any);
    expect(okNew).toBeTruthy();

    // 4. Pukul 09:31 WIB (02:31 UTC) -> tanggal 21 Des disembunyikan dari availableDates & pengiriman ditolak
    mockClock.now.mockReturnValue(new Date('2026-12-22T02:31:00.000Z'));
    const ctxAfterCutoff = await service.getContext('usr-1');
    expect(ctxAfterCutoff.availableDates.map((d: any) => d.workDate)).toEqual(['2026-12-22']);

    await expect(
      service.createOvertimeReport('usr-1', {
        workDate: '2026-12-21',
        reportType: OvertimeReportType.NEW_OVERTIME_TASK,
        taskText: 'Susulan lewat 09:30 WIB',
        weight: WorkWeight.MEDIUM,
        priorityLevel: TaskPriorityLevel.NORMAL,
        startTime: '21:00',
        endTime: '22:30',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Mencoba mengirim susulan lembur setelah 09:30 WIB.',
        noBeforeEvidenceDeclared: true,
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/104'],
      } as any),
    ).rejects.toThrow(/09:30 WIB/i);
  });

  it('Butir 2.7: laporan lembur ke-2 di tanggal sama mendapat overtimeApprovalStatus NOT_REQUIRED (+5 maks 1x/hari), dan penghapusan laporan ke-1 mempromosikan laporan ke-2', async () => {
    mockClock.todayString.mockReturnValue('2026-12-21');
    mockClock.now.mockReturnValue(new Date('2026-12-21T14:30:00.000Z'));

    // Sudah ada laporan lembur #1 (PENDING) pada tanggal sama
    mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
      id: 'rec-21',
      userId: 'usr-1',
      workDate: new Date('2026-12-21T00:00:00.000Z'),
      eodSubmittedAt: new Date('2026-12-21T10:30:00.000Z'),
      orgContextSnapshot: {},
      commitments: [],
      additionalWorks: [],
      overtimeReports: [
        {
          id: 'ot-first',
          reportType: OvertimeReportType.NEW_OVERTIME_TASK,
          overtimeApprovalStatus: PointApprovalStatus.PENDING,
          weightApprovalStatus: PointApprovalStatus.PENDING,
          startTime: '18:00',
          endTime: '20:00',
        },
      ],
    });

    const createdSecond = await service.createOvertimeReport('usr-1', {
      workDate: '2026-12-21',
      reportType: OvertimeReportType.NEW_OVERTIME_TASK,
      taskText: 'Tugas lembur paralel kedua di malam sama',
      weight: WorkWeight.MEDIUM,
      priorityLevel: TaskPriorityLevel.NORMAL,
      startTime: '18:30',
      endTime: '20:30',
      outcome: OvertimeOutcome.COMPLETED,
      overtimeNote: 'Dikerjakan paralel saat menunggu build tugas pertama.',
      noBeforeEvidenceDeclared: true,
      afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/105'],
    } as any);

    expect(createdSecond.overtimeApprovalStatus).toBe(PointApprovalStatus.NOT_REQUIRED);

    // Hapus laporan ke-1 (PENDING) -> laporan ke-2 (NOT_REQUIRED) dipromosikan ke PENDING & ledger diproses ulang
    mockPrisma.overtimeReport.findUnique.mockResolvedValue({
      id: 'ot-first',
      userId: 'usr-1',
      dailyRecordId: 'rec-21',
      overtimeApprovalStatus: PointApprovalStatus.PENDING,
      weightApprovalStatus: PointApprovalStatus.PENDING,
    });
    mockPrisma.overtimeReport.findFirst = vi.fn().mockResolvedValue({ id: 'ot-second' });

    const delRes = await service.deleteOvertimeReport('usr-1', 'ot-first');
    expect(delRes.promotedOvertimeBonusReportId).toBe('ot-second');
    expect(mockPrisma.overtimeReport.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ot-second' },
        data: { overtimeApprovalStatus: PointApprovalStatus.PENDING },
      }),
    );
    expect(mockLedgerEngine.processOvertimeReportSubmitted).toHaveBeenCalledWith('ot-second');
  });

  it('memperbarui Laporan Lembur yang belum diperiksa atasan dan memproses ulang catatan poin pending', async () => {
    mockClock.todayString.mockReturnValue('2026-12-22');
    mockClock.now.mockReturnValue(new Date('2026-12-22T01:45:00.000Z')); // 08:45 WIB (sebelum 09:30 WIB)

    mockPrisma.overtimeReport.findUnique.mockResolvedValue({
      id: 'ot-edit-1',
      userId: 'usr-1',
      dailyRecordId: 'rec-21',
      workDate: new Date('2026-12-21T00:00:00.000Z'),
      reportType: OvertimeReportType.NEW_OVERTIME_TASK,
      taskText: 'Rilis perbaikan cepat antrean notifikasi',
      projectCode: 'WP-CORE',
      linkedBlockerId: null,
      isOperationalIncident: false,
      startTime: '18:00',
      endTime: '19:30',
      outcome: OvertimeOutcome.COMPLETED,
      continuation: 'DO_NOT_CONTINUE',
      overtimeNote: 'Catatan lama sebelum diedit.',
      weight: WorkWeight.HIGH,
      priorityLevel: TaskPriorityLevel.HIGH,
      noBeforeEvidenceDeclared: true,
      overtimeApprovalStatus: PointApprovalStatus.PENDING,
      weightApprovalStatus: PointApprovalStatus.PENDING,
    });
    mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
      id: 'rec-21',
      userId: 'usr-1',
      workDate: new Date('2026-12-21T00:00:00.000Z'),
      eodSubmittedAt: new Date('2026-12-21T10:30:00.000Z'),
      orgContextSnapshot: { overtimeReportMeta: {} },
      commitments: [],
      additionalWorks: [],
      overtimeReports: [{ id: 'ot-edit-1', reportType: OvertimeReportType.NEW_OVERTIME_TASK, priorityLevel: TaskPriorityLevel.HIGH }],
    });
    mockPrisma.overtimeReport.update.mockResolvedValue({
      id: 'ot-edit-1',
      workDate: new Date('2026-12-21T00:00:00.000Z'),
      taskText: 'Rilis perbaikan cepat antrean notifikasi v2',
      startTime: '18:00',
      endTime: '19:45',
      durationMinutes: 105,
      outcome: OvertimeOutcome.COMPLETED,
      overtimeNote: 'Diperbarui dengan tambahan verifikasi log produksi.',
      weight: WorkWeight.HIGH,
      priorityLevel: TaskPriorityLevel.HIGH,
    });

    const res = await service.updateOvertimeReport('usr-1', 'ot-edit-1', {
      taskText: 'Rilis perbaikan cepat antrean notifikasi v2',
      projectCode: 'WP-CORE',
      weight: WorkWeight.HIGH,
      priorityLevel: TaskPriorityLevel.HIGH,
      isOperationalIncident: false,
      isManagerAssigned: false,
      startTime: '18:00',
      endTime: '19:45',
      outcome: OvertimeOutcome.COMPLETED,
      overtimeNote: 'Diperbarui dengan tambahan verifikasi log produksi.',
      noBeforeEvidenceDeclared: true,
      afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/105'],
    } as any);

    expect(res.taskText).toBe('Rilis perbaikan cepat antrean notifikasi v2');
    expect(mockPrisma.pointLedgerEntry.deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          sourceEntityType: 'overtime_reports',
          sourceEntityId: 'ot-edit-1',
          status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
        }),
      }),
    );
    expect(mockLedgerEngine.processOvertimeReportSubmitted).toHaveBeenCalledWith('ot-edit-1');
  });

  it('menolak edit Laporan Lembur yang sudah diperiksa atasan atau melewati batas 09:30 WIB', async () => {
    mockPrisma.overtimeReport.findUnique.mockResolvedValue({
      id: 'ot-approved',
      userId: 'usr-1',
      dailyRecordId: 'rec-21',
      workDate: new Date('2026-12-21T00:00:00.000Z'),
      reportType: OvertimeReportType.NEW_OVERTIME_TASK,
      overtimeApprovalStatus: PointApprovalStatus.APPROVED,
      weightApprovalStatus: PointApprovalStatus.APPROVED,
    });

    await expect(
      service.updateOvertimeReport('usr-1', 'ot-approved', {
        taskText: 'Coba ubah laporan sudah disetujui',
        startTime: '18:00',
        endTime: '19:30',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Mencoba ubah catatan setelah disetujui.',
        noBeforeEvidenceDeclared: true,
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/105'],
      } as any),
    ).rejects.toThrow(/sudah diperiksa atasan/i);

    mockClock.todayString.mockReturnValue('2026-12-22');
    mockClock.now.mockReturnValue(new Date('2026-12-22T02:35:00.000Z')); // 09:35 WIB (lewat 09:30 WIB)
    mockPrisma.overtimeReport.findUnique.mockResolvedValue({
      id: 'ot-late',
      userId: 'usr-1',
      dailyRecordId: 'rec-21',
      workDate: new Date('2026-12-21T00:00:00.000Z'),
      reportType: OvertimeReportType.NEW_OVERTIME_TASK,
      overtimeApprovalStatus: PointApprovalStatus.PENDING,
      weightApprovalStatus: PointApprovalStatus.PENDING,
    });

    await expect(
      service.updateOvertimeReport('usr-1', 'ot-late', {
        taskText: 'Coba ubah laporan lewat 09:30',
        startTime: '18:00',
        endTime: '19:30',
        outcome: OvertimeOutcome.COMPLETED,
        overtimeNote: 'Mencoba ubah catatan lewat pukul 09:30 WIB.',
        noBeforeEvidenceDeclared: true,
        afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/105'],
      } as any),
    ).rejects.toThrow(/09:30 WIB/i);
  });

  it('memakai batas morningLockCutoff HARI INI (bukan kebijakan lama tanggal lembur) saat mengirim atau mengedit laporan susulan kemarin', async () => {
    mockClock.todayString.mockReturnValue('2026-12-22');
    mockClock.now.mockReturnValue(new Date('2026-12-22T06:50:00.000Z')); // 13:50 WIB

    mockPolicy.getActivePolicy.mockImplementation(async (cat: PolicyCategory, targetDate?: Date) => {
      if (cat === PolicyCategory.POINT_SYSTEM) {
        return { configurationValues: { overtimeReportWindowWorkdays: 1 } };
      }
      if (cat === PolicyCategory.CHECKIN_TIMING) {
        const ymd = targetDate ? targetDate.toISOString().slice(0, 10) : '2026-12-22';
        return {
          configurationValues: {
            morningOnTimeCutoff: ymd === '2026-12-22' ? '19:30' : '09:00',
            morningLockCutoff: ymd === '2026-12-22' ? '20:00' : '09:30',
            eodOnTimeCutoff: '20:30',
            eodLockCutoff: '21:00',
          },
        };
      }
      return { configurationValues: {} };
    });

    mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
      id: 'rec-21',
      userId: 'usr-1',
      workDate: new Date('2026-12-21T00:00:00.000Z'),
      eodSubmittedAt: new Date('2026-12-21T10:30:00.000Z'),
      orgContextSnapshot: {},
      commitments: [],
      additionalWorks: [],
      overtimeReports: [],
    });

    const created = await service.createOvertimeReport('usr-1', {
      workDate: '2026-12-21',
      reportType: OvertimeReportType.NEW_OVERTIME_TASK,
      taskText: 'Susulan lembur saat jam pagi hari ini dilonggarkan HRGA',
      weight: WorkWeight.LOW,
      priorityLevel: TaskPriorityLevel.NORMAL,
      startTime: '18:00',
      endTime: '19:00',
      outcome: OvertimeOutcome.COMPLETED,
      overtimeNote: 'Menyelesaikan pengujian modul pada malam sebelumnya.',
      noBeforeEvidenceDeclared: true,
      afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/410'],
    } as any);

    expect(created.id).toBe('ot-1');
  });
});
