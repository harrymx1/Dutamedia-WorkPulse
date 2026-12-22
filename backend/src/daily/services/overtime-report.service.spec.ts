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
});
