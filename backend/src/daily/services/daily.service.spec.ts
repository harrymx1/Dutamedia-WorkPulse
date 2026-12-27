import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DailyService } from './daily.service';
import {
  CommitmentOutcome,
  CommitmentRisk,
  ContinuationStatus,
  DailyRiskStatus,
} from '@prisma/client';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';

describe('DailyService (WP-EP05 / Daily Accountability Core Logic)', () => {
  let service: DailyService;
  let mockPrisma: any;
  let mockClock: any;
  let mockPolicy: any;
  let mockWorkday: any;

  beforeEach(() => {
    mockPrisma = {
      dailyAccountabilityRecord: {
        findUnique: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        upsert: vi.fn(),
      },
      commitment: {
        findUnique: vi.fn(),
        deleteMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      additionalWork: {
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn(),
        update: vi.fn(),
      },
      organizationalAssignment: {
        findFirst: vi.fn().mockResolvedValue({
          role: 'EMPLOYEE',
          function: 'ENGINEERING',
          jobTitle: 'Frontend Engineer',
        }),
      },
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
    };

    mockClock = {
      // 01:30 UTC = 08:30 WIB (Asia/Jakarta)
      now: vi.fn(() => new Date('2026-10-28T01:30:00.000Z')),
      todayString: vi.fn(() => '2026-10-28'),
    };

    mockPolicy = {
      getActivePolicy: vi.fn().mockResolvedValue({
        configurationValues: {
          morningOnTimeCutoff: '09:00',
          morningLockCutoff: '09:30',
          eodOnTimeCutoff: '17:00',
          eodLockCutoff: '21:00',
          timezone: 'Asia/Jakarta',
        },
      }),
    };

    mockWorkday = {
      getPreviousWorkday: vi.fn().mockResolvedValue('2026-10-27'),
      isWorkday: vi.fn().mockResolvedValue(true),
    };

    service = new DailyService(mockPrisma, mockClock, mockPolicy, mockWorkday);
  });

  describe('submitMorningCheckin', () => {
    it('throws BUSINESS_RULE_BACKDATING_FORBIDDEN when workDate is past (DEC-008)', async () => {
      const dto = {
        workDate: '2026-10-20', // past date
        commitments: [
          { taskText: 'Selesaikan tugas auth', initialRisk: CommitmentRisk.GREEN },
        ],
      };

      await expect(service.submitMorningCheckin('usr-1', dto)).rejects.toThrowError(AppException);
      try {
        await service.submitMorningCheckin('usr-1', dto);
      } catch (err: any) {
        expect(err.code).toBe(ErrorCode.BUSINESS_RULE_BACKDATING_FORBIDDEN);
        expect(err.getStatus()).toBe(422);
      }
    });

    it('requires justification when 0 commitments is submitted (DEC-004)', async () => {
      const dto = {
        workDate: '2026-10-28',
        commitments: [],
        zeroCommitmentReason: 'Singkat', // Kurang dari 10 karakter
      };

      await expect(service.submitMorningCheckin('usr-1', dto)).rejects.toThrowError(AppException);
    });

    it('successfully processes 0 commitments with valid reason (DEC-004)', async () => {
      const dto = {
        workDate: '2026-10-28',
        commitments: [],
        zeroCommitmentReason: 'Pelatihan internal perusahaan sepanjang hari',
      };

      mockPrisma.dailyAccountabilityRecord.create.mockResolvedValue({
        id: 'rec-1',
        initialDailyStatus: DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT,
        morningSubmittedAt: new Date('2026-10-28T01:30:00.000Z'),
      });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-1',
        initialDailyStatus: DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT,
        morningSubmittedAt: new Date('2026-10-28T01:30:00.000Z'),
        commitments: [],
        additionalWorks: [],
      });

      const result = await service.submitMorningCheckin('usr-1', dto);
      expect(result?.initialDailyStatus).toBe(DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT);
      expect(mockPrisma.dailyAccountabilityRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            initialDailyStatus: DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT,
            zeroCommitmentReason: 'Pelatihan internal perusahaan sepanjang hari',
          }),
        }),
      );
    });

    it('mengirim notifikasi ke atasan langsung saat karyawan melaporkan 0 Komitmen', async () => {
      mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
        role: 'EMPLOYEE',
        function: 'ENGINEERING',
        jobTitle: 'Backend Developer',
        directManagerId: 'mgr-head-eng',
      });
      mockPrisma.user = {
        findUnique: vi.fn().mockResolvedValue({ fullName: 'Siti Rahma' }),
      };
      mockPrisma.notification = {
        create: vi.fn().mockResolvedValue({ id: 'notif-zero-1' }),
      };
      mockPrisma.dailyAccountabilityRecord.create.mockResolvedValue({
        id: 'rec-zero-notif',
        initialDailyStatus: DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT,
        morningSubmittedAt: new Date('2026-10-28T01:30:00.000Z'),
      });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-zero-notif',
        initialDailyStatus: DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT,
        morningSubmittedAt: new Date('2026-10-28T01:30:00.000Z'),
        commitments: [],
        additionalWorks: [],
      });

      await service.submitMorningCheckin('usr-siti', {
        workDate: '2026-10-28',
        commitments: [],
        zeroCommitmentReason: 'Ikut pelatihan keamanan aplikasi dan audit mutu bareng HRGA seharian penuh',
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledTimes(1);
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'mgr-head-eng',
            triggerType: 'ZERO_COMMITMENT_SUBMITTED',
            actionUrl: '/dashboard',
            relatedEntityType: 'daily_accountability_records',
            relatedEntityId: 'rec-zero-notif',
            title: expect.stringContaining('Siti Rahma'),
            message: expect.stringContaining('Ikut pelatihan keamanan aplikasi'),
          }),
        }),
      );
    });

    it('tidak mengirim notifikasi 0 Komitmen saat karyawan mengirim komitmen normal', async () => {
      mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
        role: 'EMPLOYEE',
        function: 'ENGINEERING',
        jobTitle: 'Backend Developer',
        directManagerId: 'mgr-head-eng',
      });
      mockPrisma.notification = {
        create: vi.fn(),
      };
      mockPrisma.dailyAccountabilityRecord.create.mockResolvedValue({
        id: 'rec-normal-1',
        initialDailyStatus: DailyRiskStatus.GREEN,
        morningSubmittedAt: new Date('2026-10-28T01:30:00.000Z'),
      });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-normal-1',
        initialDailyStatus: DailyRiskStatus.GREEN,
        morningSubmittedAt: new Date('2026-10-28T01:30:00.000Z'),
        commitments: [{ id: 'c-1', sequenceNo: 1 }],
        additionalWorks: [],
      });

      await service.submitMorningCheckin('usr-siti', {
        workDate: '2026-10-28',
        commitments: [
          {
            taskText: 'Menyelesaikan endpoint laporan harian',
            initialRisk: CommitmentRisk.GREEN,
            noBeforeEvidenceDeclared: true,
          },
        ],
      });

      expect(mockPrisma.notification.create).not.toHaveBeenCalled();
    });

    it('evaluates carry-over chain and increments carryOverDaysCount (DEC-013)', async () => {
      const dto = {
        workDate: '2026-10-28',
        commitments: [
          {
            taskText: 'Refactor scope resolver',
            initialRisk: CommitmentRisk.GREEN,
            originCommitmentId: 'parent-123',
            referenceLink: 'https://github.com/dutamedia/workpulse/issues/123',
          },
        ],
      };

      // Mock parent commitment
      mockPrisma.commitment.findUnique.mockResolvedValue({
        id: 'parent-123',
        carryOverDaysCount: 2,
        dailyRecord: {
          userId: 'usr-1',
          workDate: new Date('2026-10-27T00:00:00.000Z'),
        },
      });

      mockPrisma.dailyAccountabilityRecord.create.mockResolvedValue({
        id: 'rec-today',
        morningSubmittedAt: new Date('2026-10-28T01:30:00.000Z'),
      });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-today',
        commitments: [{ id: 'new-c1', carryOverDaysCount: 3 }],
        additionalWorks: [],
      });

      await service.submitMorningCheckin('usr-1', dto);

      expect(mockPrisma.commitment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            isCarryOver: true,
            carryOverDaysCount: 3, // parent (2) + 1
            originCommitmentId: 'parent-123',
          }),
        }),
      );
    });

    it('throws BUSINESS_RULE_ALREADY_SUBMITTED when morning commitment is already submitted (DEF-001)', async () => {
      const p2002Error: any = new Error('Unique constraint failed');
      p2002Error.code = 'P2002';
      mockPrisma.dailyAccountabilityRecord.create.mockRejectedValue(p2002Error);
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-1',
        morningSubmittedAt: new Date('2026-10-28T08:00:00.000Z'),
      });

      const dto = {
        workDate: '2026-10-28',
        commitments: [
          { taskText: 'Task 1', initialRisk: CommitmentRisk.GREEN, noBeforeEvidenceDeclared: true },
        ],
      };

      await expect(service.submitMorningCheckin('usr-1', dto)).rejects.toThrowError(AppException);
      try {
        await service.submitMorningCheckin('usr-1', dto);
      } catch (err: any) {
        expect(err.code).toBe(ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED);
        expect(err.getStatus()).toBe(422);
      }
    });

    it('succeeds when pre-existing record has null morningSubmittedAt (Two-Path conflict resolution)', async () => {
      const p2002Error: any = new Error('Unique constraint failed');
      p2002Error.code = 'P2002';
      mockPrisma.dailyAccountabilityRecord.create.mockRejectedValue(p2002Error);
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-pre-existing',
        morningSubmittedAt: null,
      });
      mockPrisma.dailyAccountabilityRecord.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-pre-existing',
        morningSubmittedAt: new Date('2026-10-28T08:30:00.000Z'),
        commitments: [{ id: 'c-1', taskText: 'Task 1' }],
        additionalWorks: [],
      });

      const dto = {
        workDate: '2026-10-28',
        commitments: [
          { taskText: 'Task 1', initialRisk: CommitmentRisk.GREEN, noBeforeEvidenceDeclared: true },
        ],
      };

      const result = await service.submitMorningCheckin('usr-1', dto);
      expect(result.id).toBe('rec-pre-existing');
      expect(mockPrisma.dailyAccountabilityRecord.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'rec-pre-existing',
            morningSubmittedAt: null,
          },
        }),
      );
    });
  });

  describe('submitEodOutcome (DEC-003 & DEF-002)', () => {
    it('permits employee to confirm GREEN status even with carry-overs (DEC-003 No Green Lock)', async () => {
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-today',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        eodSubmittedAt: null,
      });

      mockPrisma.dailyAccountabilityRecord.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-today',
        finalDailyStatus: DailyRiskStatus.GREEN,
        eodSubmittedAt: new Date('2026-10-28T10:00:00.000Z'),
        commitments: [],
        additionalWorks: [],
      });

      const dto = {
        workDate: '2026-10-28',
        commitmentOutcomes: [
          {
            commitmentId: 'c-1',
            outcome: CommitmentOutcome.COMPLETED,
            afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/101'],
          },
          {
            commitmentId: 'c-2',
            outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
            continuation: ContinuationStatus.CONTINUE,
            continuationReason: 'Perlu verifikasi pengujian tambahan besok',
            afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/102'],
          },
        ],
        finalDailyStatus: DailyRiskStatus.GREEN, // Karyawan tetap berhak memilih GREEN (DEC-003)
      };

      const result = await service.submitEodOutcome('usr-1', dto);
      expect(result.finalDailyStatus).toBe(DailyRiskStatus.GREEN);
      expect(mockPrisma.dailyAccountabilityRecord.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'rec-today',
            eodSubmittedAt: null,
          },
          data: expect.objectContaining({
            finalDailyStatus: DailyRiskStatus.GREEN,
          }),
        }),
      );
    });

    it('throws BUSINESS_RULE_ALREADY_SUBMITTED when EOD outcome is already submitted (DEF-002)', async () => {
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-today',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        eodSubmittedAt: new Date('2026-10-28T17:30:00.000Z'),
      });

      const dto = {
        workDate: '2026-10-28',
        commitmentOutcomes: [],
        finalDailyStatus: DailyRiskStatus.GREEN,
      };

      await expect(service.submitEodOutcome('usr-1', dto)).rejects.toThrowError(AppException);
      try {
        await service.submitEodOutcome('usr-1', dto);
      } catch (err: any) {
        expect(err.code).toBe(ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED);
        expect(err.getStatus()).toBe(422);
      }
    });

    it('throws BUSINESS_RULE_ALREADY_SUBMITTED when conditional atomic update fails due to concurrency race', async () => {
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-today',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        eodSubmittedAt: null,
      });
      // Simulate concurrent update where another request already updated eodSubmittedAt
      mockPrisma.dailyAccountabilityRecord.updateMany.mockResolvedValue({ count: 0 });

      const dto = {
        workDate: '2026-10-28',
        commitmentOutcomes: [],
        finalDailyStatus: DailyRiskStatus.GREEN,
      };

      await expect(service.submitEodOutcome('usr-1', dto)).rejects.toThrowError(AppException);
      try {
        await service.submitEodOutcome('usr-1', dto);
      } catch (err: any) {
        expect(err.code).toBe(ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED);
        expect(err.getStatus()).toBe(422);
      }
    });
  });

  describe('submitAdditionalWork (Paket #2 — Kunci Pasca-EOD & Skenario Lembur)', () => {
    it('throws 422 BUSINESS_RULE_ALREADY_SUBMITTED when EOD has already been submitted', async () => {
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-today',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        eodSubmittedAt: new Date('2026-10-28T10:05:00.000Z'),
        eodCutoffLockedAt: null,
      });

      const dto: any = {
        taskText: 'Perbaikan mendadak setelah EOD',
        reason: 'OPERATIONAL_INCIDENT',
      };

      await expect(service.submitAdditionalWork('usr-1', 'rec-today', dto)).rejects.toThrowError(AppException);
      try {
        await service.submitAdditionalWork('usr-1', 'rec-today', dto);
      } catch (err: any) {
        expect(err.code).toBe(ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED);
        expect(err.getStatus()).toBe(422);
        expect(err.message).toContain('Evaluasi Sore (EOD) hari ini sudah dikirim dan ditutup');
      }
    });

    it('throws 422 BUSINESS_RULE_CUTOFF_LOCKED when current WIB time passes eodLockCutoff (21:00)', async () => {
      // 14:15 UTC = 21:15 WIB (melewati batas kunci 21:00 WIB)
      mockClock.now.mockReturnValue(new Date('2026-10-28T14:15:00.000Z'));
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-today',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        eodSubmittedAt: null,
        eodCutoffLockedAt: null,
      });

      const dto: any = {
        taskText: 'Tugas lembur lewat jam 21:00 WIB',
        reason: 'OPERATIONAL_INCIDENT',
      };

      await expect(service.submitAdditionalWork('usr-1', 'rec-today', dto)).rejects.toThrowError(AppException);
      try {
        await service.submitAdditionalWork('usr-1', 'rec-today', dto);
      } catch (err: any) {
        expect(err.code).toBe(ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED);
        expect(err.getStatus()).toBe(422);
        expect(err.message).toContain('21:00 WIB');
      }
    });

    it('throws 422 BUSINESS_RULE_CUTOFF_LOCKED when eodCutoffLockedAt is set', async () => {
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-today',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        eodSubmittedAt: null,
        eodCutoffLockedAt: new Date('2026-10-28T14:00:00.000Z'),
      });

      const dto: any = {
        taskText: 'Tugas saat eodCutoffLockedAt aktif',
        reason: 'OPERATIONAL_INCIDENT',
      };

      try {
        await service.submitAdditionalWork('usr-1', 'rec-today', dto);
        expect.unreachable('Should have thrown AppException');
      } catch (err: any) {
        expect(err.code).toBe(ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED);
        expect(err.getStatus()).toBe(422);
      }
    });

    it('allows submitting additional work during flexible overtime window (19:30 WIB) before EOD is submitted', async () => {
      // 12:30 UTC = 19:30 WIB (lembur fleksibel sebelum 21:00 WIB dan belum kirim EOD)
      mockClock.now.mockReturnValue(new Date('2026-10-28T12:30:00.000Z'));
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-today',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        eodSubmittedAt: null,
        eodCutoffLockedAt: null,
        orgContextSnapshot: {},
      });
      mockPrisma.additionalWork.create.mockResolvedValue({
        id: 'aw-overtime-1',
        dailyRecordId: 'rec-today',
        taskText: 'Menangani hotfix modul invoice lembur',
        reason: 'OPERATIONAL_INCIDENT',
        assignedByUser: null,
      });

      const result = await service.submitAdditionalWork('usr-1', 'rec-today', {
        taskText: 'Menangani hotfix modul invoice lembur',
        reason: 'OPERATIONAL_INCIDENT' as any,
        noBeforeEvidenceDeclared: true,
      });

      expect(result?.id).toBe('aw-overtime-1');
      expect(mockPrisma.additionalWork.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('getTodayState (Tomorrow Priority & Carry-Over H-1 -> H)', () => {
    it('returns tomorrowPriority and availableCarryOvers from previousWorkday when today record is null', async () => {
      mockPrisma.leaveRequest = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.projectAuthorityMapping = { findMany: vi.fn().mockResolvedValue([]) };
      mockPrisma.blockerTicket = { findMany: vi.fn().mockResolvedValue([]) };

      mockPrisma.dailyAccountabilityRecord.findUnique
        .mockResolvedValueOnce(null) // today record
        .mockResolvedValueOnce({
          id: 'rec-prev',
          orgContextSnapshot: {
            tomorrowPriority: 'Validasi spesifikasi modul billing bersama QA',
            commitmentMeta: {
              1: { projectCode: 'PRJ-PORTAL', linkedBlockerId: null },
            },
          },
          commitments: [
            {
              id: 'c-prev-1',
              sequenceNo: 1,
              taskText: 'Finalisasi alur invoice otomatis',
              referenceLink: 'https://github.com/dutamedia/workpulse/issues/214',
              initialRisk: CommitmentRisk.GREEN,
              carryOverDaysCount: 1,
              continuation: ContinuationStatus.CONTINUE,
              continuationReason: 'Menunggu konfirmasi tabel pajak',
            },
          ],
        });

      const result = await service.getTodayState('usr-1');

      expect(result.tomorrowPriority).toBe('Validasi spesifikasi modul billing bersama QA');
      expect(result.availableCarryOvers).toHaveLength(1);
      expect(result.availableCarryOvers[0]).toMatchObject({
        originCommitmentId: 'c-prev-1',
        carryOverDaysCount: 2,
        suggestedRisk: CommitmentRisk.AMBER,
        isAmberWarningAdvised: true,
        projectCode: 'PRJ-PORTAL',
        continuationReason: 'Menunggu konfirmasi tabel pajak',
      });
    });

    it('keeps returning tomorrowPriority from previousWorkday even after today morning commitments are submitted', async () => {
      mockPrisma.leaveRequest = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.projectAuthorityMapping = { findMany: vi.fn().mockResolvedValue([]) };
      mockPrisma.blockerTicket = { findMany: vi.fn().mockResolvedValue([]) };

      mockPrisma.dailyAccountabilityRecord.findUnique
        .mockResolvedValueOnce({
          id: 'rec-today-submitted',
          morningSubmittedAt: new Date('2026-10-28T01:45:00.000Z'),
          orgContextSnapshot: { commitmentMeta: {} },
          commitments: [
            {
              id: 'c-today-1',
              sequenceNo: 1,
              taskText: 'Melanjutkan review desain API',
              initialRisk: CommitmentRisk.GREEN,
              blockers: [],
            },
          ],
          additionalWorks: [],
        })
        .mockResolvedValueOnce({
          id: 'rec-prev',
          orgContextSnapshot: {
            tomorrowPriority: 'Tetap selesaikan prioritas kemarin pagi ini',
          },
          commitments: [
            {
              id: 'c-prev-1',
              sequenceNo: 1,
              continuation: ContinuationStatus.CONTINUE,
            },
          ],
        });

      const result = await service.getTodayState('usr-1');

      expect(result.tomorrowPriority).toBe('Tetap selesaikan prioritas kemarin pagi ini');
      expect(result.availableCarryOvers).toEqual([]);
    });
  });

  describe('Temuan 2 & 3 — Additional Work Pasca Cut-Off Pagi (Opsi A), Edit & Hapus Terkontrol', () => {
    beforeEach(() => {
      mockPrisma.leaveRequest = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.auditLog = { create: vi.fn().mockResolvedValue({ id: 'aud-1' }) };
      mockPrisma.notification = { create: vi.fn().mockResolvedValue({ id: 'notif-1' }) };
      mockPrisma.additionalWork.findUnique = vi.fn();
      mockPrisma.additionalWork.delete = vi.fn();
    });

    it('menolak submitTodayAdditionalWork sebelum batas Cut-Off pagi (<= 09:30 WIB) bila Morning Commitment belum diisi', async () => {
      // 01:45 UTC = 08:45 WIB (sebelum 09:30 WIB)
      mockClock.now.mockReturnValue(new Date('2026-10-28T01:45:00.000Z'));
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(null);

      await expect(
        service.submitTodayAdditionalWork('usr-1', {
          taskText: 'Mengerjakan tugas tambahan sebelum cutoff pagi',
          reason: 'OPERATIONAL_INCIDENT' as any,
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
      });
    });

    it('mengizinkan submitTodayAdditionalWork pasca Cut-Off pagi (> 09:30 WIB) dengan status pagi jujur NO_SUBMISSION dan alasan MORNING_CUTOFF_MISSED', async () => {
      // 03:30 UTC = 10:30 WIB (melewati 09:30 WIB, sebelum 21:00 WIB)
      mockClock.now.mockReturnValue(new Date('2026-10-28T03:30:00.000Z'));
      mockPrisma.dailyAccountabilityRecord.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 'rec-auto-nosub',
          userId: 'usr-1',
          workDate: new Date('2026-10-28'),
          morningSubmittedAt: null,
          eodSubmittedAt: null,
          eodCutoffLockedAt: null,
          orgContextSnapshot: {},
        });
      mockPrisma.dailyAccountabilityRecord.create.mockResolvedValue({
        id: 'rec-auto-nosub',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        morningSubmittedAt: null,
        morningTiming: 'NO_SUBMISSION',
        initialDailyStatus: DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT,
        orgContextSnapshot: {},
      });
      mockPrisma.additionalWork.create.mockResolvedValue({
        id: 'aw-late-1',
        dailyRecordId: 'rec-auto-nosub',
        taskText: 'Menangani revisi laporan karena pagi rapat mendadak',
        reason: 'MORNING_CUTOFF_MISSED',
        assignedByUserId: null,
        assignedByUser: null,
      });

      const res = await service.submitTodayAdditionalWork('usr-1', {
        taskText: 'Menangani revisi laporan karena pagi rapat mendadak',
        reason: 'MORNING_CUTOFF_MISSED' as any,
        noBeforeEvidenceDeclared: true,
      });

      expect(res?.id).toBe('aw-late-1');
      expect(mockPrisma.dailyAccountabilityRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            morningSubmittedAt: null,
            morningTiming: 'NO_SUBMISSION',
            initialDailyStatus: DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT,
            zeroCommitmentReason: expect.any(String),
          }),
        }),
      );
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actionCode: 'ADDITIONAL_WORK_CREATED',
            relatedEntityId: 'aw-late-1',
          }),
        }),
      );
    });

    it('menolak alasan MORNING_CUTOFF_MISSED bila Morning Commitment hari ini sudah diisi', async () => {
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-has-morning',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        morningSubmittedAt: new Date('2026-10-28T01:20:00.000Z'),
        eodSubmittedAt: null,
        eodCutoffLockedAt: null,
        orgContextSnapshot: {},
      });

      await expect(
        service.submitAdditionalWork('usr-1', 'rec-has-morning', {
          taskText: 'Tugas yang salah pilih alasan pagi terlewat',
          reason: 'MORNING_CUTOFF_MISSED' as any,
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
      });
    });

    it('mengizinkan submitEodOutcome pasca Cut-Off pagi (> 09:30 WIB) saat record harian belum dibuat agar konsisten dengan Opsi A', async () => {
      mockClock.now.mockReturnValue(new Date('2026-10-28T09:30:00.000Z')); // 16:30 WIB
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(null);
      mockPrisma.dailyAccountabilityRecord.create.mockResolvedValue({
        id: 'rec-eod-nosub',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        morningSubmittedAt: null,
        eodSubmittedAt: null,
        orgContextSnapshot: {},
        commitments: [],
        additionalWorks: [],
      });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-eod-nosub',
        morningTiming: 'NO_SUBMISSION',
        finalDailyStatus: DailyRiskStatus.GREEN,
        commitments: [],
        additionalWorks: [],
      });

      const res = await service.submitEodOutcome('usr-1', {
        workDate: '2026-10-28',
        commitmentOutcomes: [],
        finalDailyStatus: DailyRiskStatus.GREEN,
      });

      expect(res.finalDailyStatus).toBe(DailyRiskStatus.GREEN);
      expect(mockPrisma.dailyAccountabilityRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            morningTiming: 'NO_SUBMISSION',
          }),
        }),
      );
    });

    it('memperbarui pekerjaan tambahan sebelum EOD ditutup, mencatat audit before/after, dan mengirim notifikasi ke atasan penugas (NEWLY_ASSIGNED)', async () => {
      mockClock.now.mockReturnValue(new Date('2026-10-28T06:00:00.000Z')); // 13:00 WIB
      mockPrisma.user = {
        findUnique: vi.fn().mockResolvedValue({ id: 'mgr-1', status: 'ACTIVE' }),
      };
      mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
        employmentStatus: 'PERMANENT',
        endDate: null,
      });
      mockPrisma.additionalWork.findUnique.mockResolvedValue({
        id: 'aw-1',
        dailyRecordId: 'rec-today',
        taskText: 'Tugas awal dari atasan',
        reason: 'NEWLY_ASSIGNED',
        assignedByUserId: 'mgr-1',
        dailyRecord: {
          id: 'rec-today',
          userId: 'usr-1',
          workDate: new Date('2026-10-28'),
          morningSubmittedAt: new Date('2026-10-28T01:30:00.000Z'),
          eodSubmittedAt: null,
          eodCutoffLockedAt: null,
          orgContextSnapshot: { additionalWorkMeta: { 'aw-1': { projectCode: 'WP-CORE' } } },
          user: { id: 'usr-1', fullName: 'Aditya Nugroho' },
        },
        assignedByUser: { id: 'mgr-1', fullName: 'Bambang Pratama' },
      });
      mockPrisma.additionalWork.update.mockResolvedValue({
        id: 'aw-1',
        dailyRecordId: 'rec-today',
        taskText: 'Tugas diperbarui dari atasan (modul login)',
        reason: 'NEWLY_ASSIGNED',
        assignedByUserId: 'mgr-1',
        assignedByUser: { id: 'mgr-1', fullName: 'Bambang Pratama', email: 'lead.tech@dutamedia.com' },
      });

      const updated = await service.updateAdditionalWork('usr-1', 'aw-1', {
        taskText: 'Tugas diperbarui dari atasan (modul login)',
        reason: 'NEWLY_ASSIGNED' as any,
        assignedByUserId: 'mgr-1',
        projectCode: 'PRJ-CORE',
        noBeforeEvidenceDeclared: true,
      });

      expect(updated.taskText).toBe('Tugas diperbarui dari atasan (modul login)');
      expect(updated.projectCode).toBe('PRJ-CORE');
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actionCode: 'ADDITIONAL_WORK_UPDATED',
            relatedEntityId: 'aw-1',
            valueBefore: expect.objectContaining({ taskText: 'Tugas awal dari atasan', projectCode: 'WP-CORE' }),
            valueAfter: expect.objectContaining({ taskText: 'Tugas diperbarui dari atasan (modul login)', projectCode: 'PRJ-CORE' }),
          }),
        }),
      );
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'mgr-1',
            triggerType: 'ADDITIONAL_WORK_UPDATED',
          }),
        }),
      );
    });

    it('menolak penghapusan jika alasan < 5 karakter dan menolak update/hapus setelah EOD dikirim', async () => {
      await expect(service.deleteAdditionalWork('usr-1', 'aw-1', 'ok')).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
      });

      mockPrisma.additionalWork.findUnique.mockResolvedValue({
        id: 'aw-1',
        dailyRecordId: 'rec-today',
        taskText: 'Tugas terkunci',
        reason: 'OPERATIONAL_INCIDENT',
        assignedByUserId: null,
        dailyRecord: {
          id: 'rec-today',
          userId: 'usr-1',
          workDate: new Date('2026-10-28'),
          eodSubmittedAt: new Date('2026-10-28T10:15:00.000Z'),
        },
      });

      await expect(
        service.deleteAdditionalWork('usr-1', 'aw-1', 'Salah ketik ganda'),
      ).rejects.toMatchObject({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
      });
    });

    it('menghapus pekerjaan tambahan sebelum EOD dengan alasan wajib, mencatat audit, dan mengirim notifikasi ke atasan penugas', async () => {
      mockClock.now.mockReturnValue(new Date('2026-10-28T06:00:00.000Z')); // 13:00 WIB
      mockPrisma.additionalWork.findUnique.mockResolvedValue({
        id: 'aw-del-1',
        dailyRecordId: 'rec-today',
        taskText: 'Penugasan rapat mendadak klien X',
        reason: 'NEWLY_ASSIGNED',
        assignedByUserId: 'mgr-1',
        dailyRecord: {
          id: 'rec-today',
          userId: 'usr-1',
          workDate: new Date('2026-10-28'),
          eodSubmittedAt: null,
          eodCutoffLockedAt: null,
          orgContextSnapshot: { additionalWorkMeta: { 'aw-del-1': { projectCode: 'PRJ-PORTAL' } } },
          user: { id: 'usr-1', fullName: 'Aditya Nugroho' },
        },
        assignedByUser: { id: 'mgr-1', fullName: 'Bambang Pratama' },
      });
      mockPrisma.additionalWork.delete.mockResolvedValue({ id: 'aw-del-1' });

      const res = await service.deleteAdditionalWork('usr-1', 'aw-del-1', 'Jadwal rapat ditunda atasan ke pekan depan');

      expect(res).toEqual({ deleted: true, id: 'aw-del-1' });
      expect(mockPrisma.additionalWork.delete).toHaveBeenCalledWith({ where: { id: 'aw-del-1' } });
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actionCode: 'ADDITIONAL_WORK_DELETED',
            relatedEntityId: 'aw-del-1',
            valueAfter: expect.objectContaining({
              deleted: true,
              deleteReason: 'Jadwal rapat ditunda atasan ke pekan depan',
            }),
          }),
        }),
      );
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'mgr-1',
            triggerType: 'ADDITIONAL_WORK_DELETED',
          }),
        }),
      );
    });
  });

  describe('Audit #4 — EOD Outcome (Risiko AMBER/RED, Pekerjaan Tambahan, & Blocker Aktif)', () => {
    it('menolak submitEodOutcome dengan status AMBER atau RED tanpa dailyRiskExplanation min. 10 karakter', async () => {
      mockClock.now.mockReturnValue(new Date('2026-10-28T10:00:00.000Z')); // 17:00 WIB
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-today',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        eodSubmittedAt: null,
        orgContextSnapshot: {},
      });

      await expect(
        service.submitEodOutcome('usr-1', {
          workDate: '2026-10-28',
          commitmentOutcomes: [],
          finalDailyStatus: DailyRiskStatus.AMBER,
          dailyRiskExplanation: 'Pendek',
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
      });
    });

    it('menyimpan dailyRiskExplanation ke orgContextSnapshot saat status AMBER/RED valid & membersihkannya saat GREEN', async () => {
      mockClock.now.mockReturnValue(new Date('2026-10-28T10:00:00.000Z')); // 17:00 WIB
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-today',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        eodSubmittedAt: null,
        orgContextSnapshot: { role: 'EMPLOYEE' },
      });
      mockPrisma.dailyAccountabilityRecord.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-today',
        finalDailyStatus: DailyRiskStatus.RED,
        commitments: [],
        additionalWorks: [],
      });

      await service.submitEodOutcome('usr-1', {
        workDate: '2026-10-28',
        commitmentOutcomes: [],
        finalDailyStatus: DailyRiskStatus.RED,
        dailyRiskExplanation: 'Gateway pembayaran klien masih gangguan hingga jam 17:00 WIB',
      });

      expect(mockPrisma.dailyAccountabilityRecord.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            finalDailyStatus: DailyRiskStatus.RED,
            orgContextSnapshot: expect.objectContaining({
              role: 'EMPLOYEE',
              dailyRiskExplanation:
                'Gateway pembayaran klien masih gangguan hingga jam 17:00 WIB',
            }),
          }),
        }),
      );
    });

    it('memvalidasi CANCELLED/CONTINUE pada additionalWorkOutcomes dan membersihkan continuation usang saat COMPLETED', async () => {
      mockClock.now.mockReturnValue(new Date('2026-10-28T10:00:00.000Z')); // 17:00 WIB
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-today',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        eodSubmittedAt: null,
        orgContextSnapshot: {},
      });
      mockPrisma.additionalWork.update.mockResolvedValue({});
      mockPrisma.commitment.update.mockResolvedValue({});
      mockPrisma.dailyAccountabilityRecord.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-today',
        finalDailyStatus: DailyRiskStatus.GREEN,
        commitments: [],
        additionalWorks: [],
      });

      // Menolak additionalWork CANCELLED tanpa outcomeReason
      await expect(
        service.submitEodOutcome('usr-1', {
          workDate: '2026-10-28',
          commitmentOutcomes: [],
          additionalWorkOutcomes: [
            {
              additionalWorkId: 'aw-1',
              outcome: CommitmentOutcome.CANCELLED,
            },
          ],
          finalDailyStatus: DailyRiskStatus.GREEN,
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
      });

      // Normalisasi continuation & continuationReason menjadi null saat outcome COMPLETED
      await service.submitEodOutcome('usr-1', {
        workDate: '2026-10-28',
        commitmentOutcomes: [
          {
            commitmentId: 'c-1',
            outcome: CommitmentOutcome.COMPLETED,
            continuation: ContinuationStatus.CONTINUE,
            continuationReason: '',
            afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/201'],
          },
        ],
        additionalWorkOutcomes: [
          {
            additionalWorkId: 'aw-1',
            outcome: CommitmentOutcome.COMPLETED,
            continuation: ContinuationStatus.CONTINUE,
            continuationReason: '',
            afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/202'],
          },
        ],
        finalDailyStatus: DailyRiskStatus.GREEN,
      });

      expect(mockPrisma.commitment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'c-1' },
          data: expect.objectContaining({
            outcome: CommitmentOutcome.COMPLETED,
            continuation: null,
            continuationReason: null,
            isEodLocked: true,
          }),
        }),
      );
      expect(mockPrisma.additionalWork.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'aw-1' },
          data: expect.objectContaining({
            outcome: CommitmentOutcome.COMPLETED,
            continuation: null,
            continuationReason: null,
            isEodLocked: true,
          }),
        }),
      );
    });

    it('getTodayState mengembalikan myActiveBlockers khusus pelapor yang aktif untuk Status Suggestion', async () => {
      mockPrisma.blockerTicket = {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([
            {
              id: 'blk-other',
              description: 'Blocker orang lain',
              severity: 'CRITICAL',
              projectCodeReference: 'PRJ-CORE',
              status: 'OPEN',
            },
          ])
          .mockResolvedValueOnce([
            {
              id: 'blk-mine',
              description: 'Server API down',
              severity: 'HIGH',
              type: 'INFRA',
              status: 'IN_PROGRESS',
            },
          ]),
      };

      const res = await service.getTodayState('usr-1');

      expect(res.myActiveBlockers).toHaveLength(1);
      expect(res.myActiveBlockers[0]).toMatchObject({
        id: 'blk-mine',
        severity: 'HIGH',
        type: 'INFRA',
        status: 'IN_PROGRESS',
      });
    });
  });

  describe('getWeeklyHistory', () => {
    it('uses Asia/Jakarta todayString for default 7-day range during early-morning WIB (00:00-06:59 WIB)', async () => {
      // 18:30 UTC on 2026-11-21 equals 01:30 WIB on 2026-11-22
      mockClock.now.mockReturnValue(new Date('2026-11-21T18:30:00.000Z'));
      mockClock.todayString.mockReturnValue('2026-11-22');

      mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([
        {
          id: 'rec-wib-1',
          workDate: new Date('2026-11-22T00:00:00.000Z'),
          morningTiming: 'ON_TIME',
          eodTiming: 'ON_TIME',
          initialDailyStatus: 'GREEN',
          finalDailyStatus: 'AMBER',
          commitments: [],
          additionalWorks: [],
        },
      ]);

      const res = await service.getWeeklyHistory('usr-1');

      expect(mockClock.todayString).toHaveBeenCalledWith('Asia/Jakarta');
      expect(mockPrisma.dailyAccountabilityRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: 'usr-1',
            workDate: {
              gte: new Date('2026-11-16T00:00:00.000Z'),
              lte: new Date('2026-11-22T00:00:00.000Z'),
            },
          },
        }),
      );
      expect(res.dateRange).toEqual({
        startDate: '2026-11-16',
        endDate: '2026-11-22',
      });
      expect(res.kpi).toEqual({
        totalDays: 1,
        onTimeSubmissions: 1,
        onTimeRate: 100,
        greenDays: 0,
        amberDays: 1,
        redDays: 0,
      });
    });

    it('uses explicit startDate and endDate when provided', async () => {
      mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([]);

      const res = await service.getWeeklyHistory('usr-1', '2026-11-01', '2026-11-10');

      expect(mockPrisma.dailyAccountabilityRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: 'usr-1',
            workDate: {
              gte: new Date('2026-11-01'),
              lte: new Date('2026-11-10'),
            },
          },
        }),
      );
      expect(res.dateRange).toEqual({
        startDate: '2026-11-01',
        endDate: '2026-11-10',
      });
    });

    it('returns recordedLeaves and recordedExemptions for read-only employee history (DEC-018)', async () => {
      mockPrisma.dailyAccountabilityRecord.findMany.mockResolvedValue([]);
      mockPrisma.leaveRequest = {
        findMany: vi.fn().mockResolvedValue([
          { id: 'lv-1', leaveType: 'ANNUAL', status: 'APPROVED', reason: 'Cuti keluarga' },
        ]),
      };
      mockPrisma.boundedExemption = {
        findMany: vi.fn().mockResolvedValue([
          { id: 'ex-1', exemptionCategory: 'Dinas Luar', reason: 'Kunjungan klien' },
        ]),
      };

      const res = await service.getWeeklyHistory('usr-1', '2026-11-01', '2026-11-10');
      expect((res as any).recordedLeaves).toHaveLength(1);
      expect((res as any).recordedExemptions).toHaveLength(1);
    });
  });

  describe('DEC-018 BoundedExemption Auto-Exemption & DEC-020/021 RED/AMBER Blocker Rules', () => {
    it('returns activeExemption on getTodayState when bounded exemption is active today', async () => {
      mockPrisma.boundedExemption = {
        findFirst: vi.fn().mockResolvedValue({
          id: 'ex-today',
          exemptionCategory: 'Dinas Luar',
          officialReferenceNumber: 'ST/HRGA/2026/XI/104',
          startDate: new Date('2026-10-28T00:00:00.000Z'),
          endDate: new Date('2026-10-29T00:00:00.000Z'),
          reason: 'Kunjungan implementasi klien luar kota',
        }),
      };
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(null);

      const res = await service.getTodayState('usr-1');
      expect((res as any).activeExemption).toEqual({
        id: 'ex-today',
        exemptionCategory: 'Dinas Luar',
        officialReferenceNumber: 'ST/HRGA/2026/XI/104',
        startDate: '2026-10-28',
        endDate: '2026-10-29',
        isPermanent: false,
        reason: 'Kunjungan implementasi klien luar kota',
      });
    });

    it('blocks submitMorningCheckin automatically when user has an active boundedExemption', async () => {
      mockPrisma.boundedExemption = {
        findFirst: vi.fn().mockResolvedValue({
          id: 'ex-today',
          exemptionCategory: 'Dinas Luar',
          endDate: new Date('2026-10-29T00:00:00.000Z'),
        }),
      };

      await expect(
        service.submitMorningCheckin('usr-1', {
          workDate: '2026-10-28',
          commitments: [{ taskText: 'Coba kirim komitmen', initialRisk: CommitmentRisk.GREEN }],
        }),
      ).rejects.toThrowError(/dispensasi resmi/);
    });

    it('blocks submitMorningCheckin automatically when user has permanent exemption with null endDate (DEC-022)', async () => {
      mockPrisma.boundedExemption = {
        findFirst: vi.fn().mockResolvedValue({
          id: 'ex-perm',
          exemptionCategory: 'Pengecualian Permanen',
          endDate: null,
        }),
      };

      await expect(
        service.submitMorningCheckin('usr-1', {
          workDate: '2026-10-28',
          commitments: [{ taskText: 'Coba kirim komitmen', initialRisk: CommitmentRisk.GREEN }],
        }),
      ).rejects.toThrowError(/pengecualian permanen/);
    });

    it('rejects RED commitment without linkedBlockerId (DEC-020)', async () => {
      await expect(
        service.submitMorningCheckin('usr-1', {
          workDate: '2026-10-28',
          commitments: [
            {
              taskText: 'Rilis modul pembayaran ke staging',
              initialRisk: CommitmentRisk.RED,
              knownBlockerNote: 'Server staging error tanpa tiket blocker',
            },
          ],
        }),
      ).rejects.toThrowError(/RED wajib mengaitkan tiket Blocker penyebab hambatan/);
    });

    it('rejects RED commitment when linked blocker is already RESOLVED/inactive (DEC-020)', async () => {
      mockPrisma.blockerTicket = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'blk-closed',
          description: 'Sudah selesai',
          status: 'RESOLVED',
        }),
      };

      await expect(
        service.submitMorningCheckin('usr-1', {
          workDate: '2026-10-28',
          commitments: [
            {
              taskText: 'Rilis modul pembayaran ke staging',
              initialRisk: CommitmentRisk.RED,
              linkedBlockerId: 'blk-closed',
              knownBlockerNote: 'Blocker lama',
            },
          ],
        }),
      ).rejects.toThrowError(/tidak ditemukan atau sudah tidak aktif/);
    });

    it('accepts RED commitment when linked to an active blocker ticket (DEC-020)', async () => {
      mockPrisma.blockerTicket = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'blk-open-1',
          description: 'Database staging connection timeout',
          status: 'OPEN',
        }),
      };
      mockPrisma.dailyAccountabilityRecord.create.mockResolvedValue({
        id: 'rec-red-1',
        initialDailyStatus: DailyRiskStatus.RED,
        morningSubmittedAt: new Date('2026-10-28T01:30:00.000Z'),
      });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-red-1',
        initialDailyStatus: DailyRiskStatus.RED,
        commitments: [],
        additionalWorks: [],
      });

      const res = await service.submitMorningCheckin('usr-1', {
        workDate: '2026-10-28',
        commitments: [
          {
            taskText: 'Selesaikan integrasi database staging',
            initialRisk: CommitmentRisk.RED,
            linkedBlockerId: 'blk-open-1',
            noBeforeEvidenceDeclared: true,
          },
        ],
      });

      expect(res.initialDailyStatus).toBe(DailyRiskStatus.RED);
      expect(mockPrisma.commitment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            initialRisk: CommitmentRisk.RED,
            knownBlockerNote: expect.stringContaining('Database staging connection timeout'),
          }),
        }),
      );
    });

    it('permits AMBER commitment without linkedBlockerId when knownBlockerNote is provided (DEC-021)', async () => {
      mockPrisma.dailyAccountabilityRecord.create.mockResolvedValue({
        id: 'rec-amber-1',
        initialDailyStatus: DailyRiskStatus.AMBER,
        morningSubmittedAt: new Date('2026-10-28T01:30:00.000Z'),
      });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-amber-1',
        initialDailyStatus: DailyRiskStatus.AMBER,
        commitments: [],
        additionalWorks: [],
      });

      const res = await service.submitMorningCheckin('usr-1', {
        workDate: '2026-10-28',
        commitments: [
          {
            taskText: 'Lanjutkan refactoring modul analitik hari ke-2',
            initialRisk: CommitmentRisk.AMBER,
            knownBlockerNote: 'Ruang lingkup kompleks dan ada rapat sinkronisasi siang nanti',
            noBeforeEvidenceDeclared: true,
          },
        ],
      });

      expect(res.initialDailyStatus).toBe(DailyRiskStatus.AMBER);
    });

    it('menegakkan Wajib Cerdas Bukti Sebelum & Sesudah (Gelombang 2A)', async () => {
      await expect(
        service.submitMorningCheckin('usr-1', {
          workDate: '2026-10-28',
          commitments: [
            {
              taskText: 'Komitmen tanpa bukti awal dan tanpa deklarasi',
              initialRisk: CommitmentRisk.GREEN,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
      });

      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-today',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        eodSubmittedAt: null,
        commitments: [{ id: 'c-1', evidences: [] }],
        additionalWorks: [],
      });

      await expect(
        service.submitEodOutcome('usr-1', {
          workDate: '2026-10-28',
          commitmentOutcomes: [
            {
              commitmentId: 'c-1',
              outcome: CommitmentOutcome.COMPLETED,
            },
          ],
          finalDailyStatus: DailyRiskStatus.GREEN,
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
      });
    });

    it('mengembalikan availableProjects kosong saat tidak ada proyek aktif di database (Fase 1.1)', async () => {
      mockPrisma.projectAuthorityMapping = {
        findMany: vi.fn().mockResolvedValue([]),
      };
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(null);

      const state = await service.getTodayState('usr-1');
      expect(state.availableProjects).toEqual([]);
    });

    it('menegakkan batas minimal & maksimal komitmen per divisi serta menyimpan policySnapshot (Fase 1.3 / R-01 & K-10)', async () => {
      mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
        role: 'EMPLOYEE',
        function: 'Engineering',
        jobTitle: 'Backend Developer',
        directManagerId: 'mgr-1',
      });

      mockPolicy.getActivePolicy.mockImplementation(async (cat: string) => {
        if (cat === 'COMPLIANCE_THRESHOLD') {
          return {
            configurationValues: {
              carryOverAmberDays: 3,
              allowGreenWithCarryOver: true,
              divisionCommitmentLimits: {
                Engineering: { minCommitmentsPerDay: 2, maxCommitmentsPerDay: 5 },
              },
            },
          };
        }
        return {
          configurationValues: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            eodOnTimeCutoff: '17:00',
            eodLockCutoff: '21:00',
            timezone: 'Asia/Jakarta',
          },
        };
      });

      // 1. getTodayState mengembalikan batas aktif divisi Engineering (2-5)
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(null);
      const todayState = await service.getTodayState('usr-1');
      expect(todayState.commitmentLimits).toEqual({
        min: 2,
        max: 5,
        division: 'Engineering',
        divisionLabel: 'Engineering',
      });

      // 2. Tolak jika jumlah komitmen < minimal divisi (1 < 2)
      await expect(
        service.submitMorningCheckin('usr-1', {
          workDate: '2026-10-28',
          commitments: [
            {
              taskText: 'Hanya satu tugas saja',
              initialRisk: CommitmentRisk.GREEN,
              noBeforeEvidenceDeclared: true,
            },
          ],
        }),
      ).rejects.toThrow('antara 2 hingga 5 tugas');

      // 3. Tolak jika jumlah komitmen > maksimal divisi (6 > 5)
      await expect(
        service.submitMorningCheckin('usr-1', {
          workDate: '2026-10-28',
          commitments: Array.from({ length: 6 }, (_, i) => ({
            taskText: `Tugas ke-${i + 1}`,
            initialRisk: CommitmentRisk.GREEN,
            noBeforeEvidenceDeclared: true,
          })),
        }),
      ).rejects.toThrow('antara 2 hingga 5 tugas');

      // 4. Terima 4 komitmen (melampaui batas lama 3) & simpan commitmentLimits ke policySnapshot
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(null);
      mockPrisma.dailyAccountabilityRecord.create.mockResolvedValue({ id: 'rec-4items' });
      mockPrisma.commitment.create.mockImplementation(async ({ data }: any) => ({
        id: `c-${data.sequenceNo}`,
        ...data,
      }));
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-4items',
        commitments: [],
        additionalWorks: [],
      });

      await service.submitMorningCheckin('usr-1', {
        workDate: '2026-10-28',
        commitments: Array.from({ length: 4 }, (_, i) => ({
          taskText: `Tugas Engineering #${i + 1}`,
          initialRisk: CommitmentRisk.GREEN,
          noBeforeEvidenceDeclared: true,
        })),
      });

      expect(mockPrisma.dailyAccountabilityRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            policySnapshot: expect.objectContaining({
              commitmentLimits: {
                min: 2,
                max: 5,
                division: 'Engineering',
                divisionLabel: 'Engineering',
              },
            }),
          }),
        }),
      );

      // 5. K-10: Jika laporan pagi sudah terkirim dengan snapshot 1-3, getTodayState mempertahankan snapshot walau kebijakan diubah ke 2-5
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValueOnce({
        id: 'rec-locked',
        morningSubmittedAt: new Date('2026-10-28T01:20:00.000Z'),
        policySnapshot: {
          morningOnTimeCutoff: '09:00',
          commitmentLimits: {
            min: 1,
            max: 3,
            division: 'Engineering',
            divisionLabel: 'Engineering',
          },
        },
        commitments: [],
        additionalWorks: [],
      });
      const lockedState = await service.getTodayState('usr-1');
      expect(lockedState.commitmentLimits).toEqual({
        min: 1,
        max: 3,
        division: 'Engineering',
        divisionLabel: 'Engineering',
      });
    });

    it('menetapkan status PENDING saat 0 Komitmen dikirim & mengalihkan notifikasi ke Reviewer Sementara + Atasan N+1 bila atasan cuti (Fase 1.4 / DEC-014, K-06)', async () => {
      mockPrisma.organizationalAssignment.findFirst
        .mockResolvedValueOnce({
          role: 'EMPLOYEE',
          function: 'Engineering',
          jobTitle: 'Backend Developer',
          directManagerId: 'mgr-cuti',
        })
        .mockResolvedValueOnce({
          directManagerId: 'head-eng',
        });

      mockPrisma.leaveRequest = {
        findFirst: vi.fn().mockImplementation(async ({ where }: any) => {
          if (where?.userId === 'mgr-cuti') return { id: 'lv-mgr' };
          return null;
        }),
      };
      mockPrisma.temporaryReviewerAssignment = {
        findMany: vi.fn().mockResolvedValue([{ delegateUserId: 'temp-rev-1' }]),
      };
      mockPrisma.user = {
        findUnique: vi.fn().mockResolvedValue({ fullName: 'Budi Santoso' }),
      };
      mockPrisma.notification = {
        create: vi.fn().mockResolvedValue({ id: 'notif-1' }),
      };
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(null);
      mockPrisma.dailyAccountabilityRecord.create.mockResolvedValue({ id: 'rec-zero-1' });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-zero-1',
        initialDailyStatus: DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT,
        zeroCommitmentReviewStatus: 'PENDING',
        commitments: [],
        additionalWorks: [],
      });

      await service.submitMorningCheckin('usr-1', {
        workDate: '2026-10-28',
        commitments: [],
        zeroCommitmentReason: 'Mengikuti pelatihan keamanan jaringan eksternal seharian penuh',
      });

      expect(mockPrisma.dailyAccountabilityRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            zeroCommitmentReviewStatus: 'PENDING',
          }),
        }),
      );

      const notifiedRecipients = mockPrisma.notification.create.mock.calls.map(
        (c: any) => c[0]?.data?.recipientUserId,
      );
      expect(notifiedRecipients).toContain('temp-rev-1');
      expect(notifiedRecipients).toContain('head-eng');
      expect(notifiedRecipients).not.toContain('mgr-cuti');
    });

    it('menangani 3 keputusan pemeriksaan 0 Komitmen (APPROVE, REJECT_AND_REOPEN + isi ulang LATE, REJECT_AS_VIOLATION) serta izin Additional Work (Fase 1.4 / K-04)', async () => {
      mockPrisma.user = {
        findUnique: vi.fn().mockResolvedValue({ fullName: 'Arif Budiman' }),
      };
      mockPrisma.notification = {
        create: vi.fn().mockResolvedValue({ id: 'n-1' }),
      };
      mockPrisma.auditLog = {
        create: vi.fn().mockResolvedValue({ id: 'aud-1' }),
      };
      mockPrisma.complianceEvent = {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'ce-1' }),
      };
      mockPrisma.organizationalAssignment.findMany = vi
        .fn()
        .mockResolvedValue([{ userId: 'hrga-1' }]);

      const baseZeroRecord = {
        id: 'rec-zero-review',
        userId: 'usr-emp',
        workDate: new Date('2026-10-28T00:00:00.000Z'),
        morningSubmittedAt: new Date('2026-10-28T01:20:00.000Z'),
        eodSubmittedAt: null,
        initialDailyStatus: DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT,
        zeroCommitmentReason: 'Alasan tidak menetapkan komitmen',
        zeroCommitmentReviewStatus: 'PENDING',
        morningReopenedUntil: null,
        user: { id: 'usr-emp', fullName: 'Siti Rahayu' },
        commitments: [],
        additionalWorks: [],
      };

      // 0. Tolak self-approval
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValueOnce(baseZeroRecord);
      await expect(
        service.reviewZeroCommitment('usr-emp', 'rec-zero-review', { decision: 'APPROVE' }),
      ).rejects.toThrow('milik Anda sendiri');

      // 1. APPROVE
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValueOnce(baseZeroRecord);
      mockPrisma.dailyAccountabilityRecord.update.mockResolvedValueOnce({
        ...baseZeroRecord,
        zeroCommitmentReviewStatus: 'APPROVED',
      });
      const approvedRes = await service.reviewZeroCommitment('mgr-1', 'rec-zero-review', {
        decision: 'APPROVE',
        note: 'Silakan ikuti pelatihan sampai selesai',
      });
      expect(approvedRes.reviewStatus).toBe('APPROVED');

      // 1B. Additional Work tetap diizinkan walau pagi 0 Komitmen (K-04)
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        ...baseZeroRecord,
        zeroCommitmentReviewStatus: 'APPROVED',
      });
      mockPrisma.additionalWork.create.mockResolvedValue({
        id: 'aw-1',
        taskText: 'Bantu perbaikan bug mendadak dari klien',
        reason: 'OPERATIONAL_INCIDENT',
      });
      const addWorkRes = await service.submitTodayAdditionalWork('usr-emp', {
        taskText: 'Bantu perbaikan bug mendadak dari klien',
        reason: 'OPERATIONAL_INCIDENT' as any,
        noBeforeEvidenceDeclared: true,
      });
      expect(addWorkRes.id).toBe('aw-1');

      // 2. REJECT_AND_REOPEN -> membuka ulang 60 menit -> isi ulang komitmen pasca cut-off tercatat LATE
      mockClock.now = vi.fn(() => new Date('2026-10-28T03:00:00.000Z')); // 10:00 WIB (lewat cut-off 09:30)
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValueOnce(baseZeroRecord);
      mockPrisma.dailyAccountabilityRecord.update.mockResolvedValueOnce({
        ...baseZeroRecord,
        zeroCommitmentReviewStatus: 'REJECTED_REOPENED',
      });
      const reopenRes = await service.reviewZeroCommitment('mgr-1', 'rec-zero-review', {
        decision: 'REJECT_AND_REOPEN',
        note: 'Pelatihan baru mulai jam 13.00, silakan isi komitmen pagi dulu',
      });
      expect(reopenRes.reviewStatus).toBe('REJECTED_REOPENED');
      expect(reopenRes.morningReopenedUntil).toBe('2026-10-28T04:00:00.000Z'); // +60 menit

      // Karyawan mengirim komitmen ulang pada 10:15 WIB (dalam jendela 60 menit)
      mockClock.now = vi.fn(() => new Date('2026-10-28T03:15:00.000Z'));
      const reopenedRecord = {
        ...baseZeroRecord,
        zeroCommitmentReviewStatus: 'REJECTED_REOPENED',
        zeroCommitmentReviewedById: 'mgr-1',
        morningReopenedUntil: new Date('2026-10-28T04:00:00.000Z'),
      };
      // Tolak bila karyawan coba kirim 0 Komitmen lagi saat jendela isi ulang
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValueOnce(reopenedRecord);
      await expect(
        service.submitMorningCheckin('usr-emp', {
          workDate: '2026-10-28',
          commitments: [],
          zeroCommitmentReason: 'Tetap coba kirim nol komitmen lagi',
        }),
      ).rejects.toThrow('wajib mengisi komitmen kerja harian');

      // Terima komitmen nyata & catat LATE
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValueOnce(reopenedRecord);
      mockPrisma.commitment.create.mockResolvedValue({ id: 'c-reopen-1' });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-zero-review',
        morningTiming: 'LATE',
        initialDailyStatus: DailyRiskStatus.GREEN,
        commitments: [{ id: 'c-reopen-1', taskText: 'Selesaikan PR modul autentikasi' }],
        additionalWorks: [],
      });

      const resubmitted = await service.submitMorningCheckin('usr-emp', {
        workDate: '2026-10-28',
        commitments: [
          {
            taskText: 'Selesaikan PR modul autentikasi',
            initialRisk: CommitmentRisk.GREEN,
            noBeforeEvidenceDeclared: true,
          },
        ],
      });
      expect(resubmitted.morningTiming).toBe('LATE');
      expect(mockPrisma.dailyAccountabilityRecord.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            morningTiming: 'LATE',
            morningReopenedUntil: null,
          }),
        }),
      );

      // 3. REJECT_AS_VIOLATION -> mencatat ComplianceEvent NO_SUBMISSION & kirim notif ke karyawan + HRGA
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValueOnce(baseZeroRecord);
      mockPrisma.dailyAccountabilityRecord.update.mockResolvedValueOnce({
        ...baseZeroRecord,
        zeroCommitmentReviewStatus: 'REJECTED_VIOLATION',
      });
      mockPrisma.notification.create.mockClear();

      const violationRes = await service.reviewZeroCommitment('mgr-1', 'rec-zero-review', {
        decision: 'REJECT_AS_VIOLATION',
        note: 'Tidak ada jadwal pelatihan maupun penugasan yang disetujui hari ini',
      });
      expect(violationRes.reviewStatus).toBe('REJECTED_VIOLATION');
      expect(mockPrisma.complianceEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'usr-emp',
            stage: 'NO_SUBMISSION',
            relatedDailyRecordId: 'rec-zero-review',
          }),
        }),
      );
      const violationNotifTargets = mockPrisma.notification.create.mock.calls.map(
        (c: any) => c[0]?.data?.recipientUserId,
      );
      expect(violationNotifTargets).toContain('usr-emp');
      expect(violationNotifTargets).toContain('hrga-1');
      const hrgaNotifCall = mockPrisma.notification.create.mock.calls.find(
        (c: any) => c[0]?.data?.recipientUserId === 'hrga-1',
      );
      expect(hrgaNotifCall?.[0]?.data?.actionUrl).toBe('/compliance');
    });

    it('mengembalikan dayContext dan jam batas pagi dinamis untuk WEEKEND, HOLIDAY_OPTIONAL_WORK, dan HOLIDAY_EXPECTED_WORK (Fase 1.5 / R-04)', async () => {
      mockPolicy.getActivePolicy.mockImplementation(async (cat: string) => {
        if (cat === 'CHECKIN_TIMING') {
          return {
            configurationValues: {
              morningOnTimeCutoff: '09:00',
              morningLockCutoff: '09:30',
              eodOnTimeCutoff: '17:00',
              eodLockCutoff: '21:00',
              timezone: 'Asia/Jakarta',
              holidayExpectedMorningOnTimeCutoff: '12:00',
              holidayExpectedMorningLockCutoff: '12:30',
              optionalWorkdayMorningLockCutoff: '21:00',
              holidayWorkExpectations: {
                divisions: ['OperationsInfrastructure'],
                roles: [],
                userIds: [],
              },
            },
          };
        }
        return { configurationValues: {} };
      });
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(null);

      // 1. Sabtu (2026-12-12) pukul 14:00 WIB -> WEEKEND, terbuka sampai 21:00 WIB
      mockClock.todayString = vi.fn(() => '2026-12-12');
      mockClock.now = vi.fn(() => new Date('2026-12-12T07:00:00.000Z')); // 14:00 WIB
      mockPrisma.companyHoliday = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
        role: 'EMPLOYEE',
        function: 'Engineering',
      });

      const weekendState = await service.getTodayState('usr-eng');
      expect(weekendState.dayContext).toMatchObject({
        dayCategory: 'WEEKEND',
        isOptionalWorkday: true,
        effectiveMorningLockCutoff: '21:00',
      });
      expect(weekendState.cutoffTimings.isMorningLocked).toBe(false);

      // 2. Tanggal Merah (Jumat 2026-12-25) pukul 11:00 WIB:
      //    - Karyawan Engineering (biasa) -> HOLIDAY_OPTIONAL_WORK (longgar s.d. 21:00 WIB)
      mockClock.todayString = vi.fn(() => '2026-12-25');
      mockClock.now = vi.fn(() => new Date('2026-12-25T04:00:00.000Z')); // 11:00 WIB
      mockPrisma.companyHoliday.findFirst.mockResolvedValue({
        holidayName: 'Hari Raya Natal',
        expectedWorkOverride: null,
      });
      const optHolidayState = await service.getTodayState('usr-eng');
      expect(optHolidayState.dayContext).toMatchObject({
        dayCategory: 'HOLIDAY_OPTIONAL_WORK',
        holidayName: 'Hari Raya Natal',
        effectiveMorningLockCutoff: '21:00',
        effectiveEodOnTimeCutoff: '21:00',
        effectiveEodLockCutoff: '21:00',
      });
      expect(optHolidayState.cutoffTimings.eodOnTimeCutoff).toBe('21:00');

      //    - Karyawan OperationsInfrastructure (diwajarkan masuk) -> HOLIDAY_EXPECTED_WORK (12:00 / 12:30 WIB, EOD 17:00)
      mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
        role: 'EMPLOYEE',
        function: 'OperationsInfrastructure',
      });
      const expHolidayState = await service.getTodayState('usr-ops');
      expect(expHolidayState.dayContext).toMatchObject({
        dayCategory: 'HOLIDAY_EXPECTED_WORK',
        holidayName: 'Hari Raya Natal',
        effectiveMorningOnTimeCutoff: '12:00',
        effectiveMorningLockCutoff: '12:30',
        effectiveEodOnTimeCutoff: '17:00',
      });
      expect(expHolidayState.cutoffTimings.isMorningLocked).toBe(false);
      expect(expHolidayState.cutoffTimings.eodOnTimeCutoff).toBe('17:00');
    });
  });

  describe('Fase 3.2 — Bobot Pekerjaan, Prioritas Tinggi, Carry-Over Additional Work, & Klaim Lembur / Tanggal Merah', () => {
    it('returns pointSystem config, divisionExamples grouped by weight, and AdditionalWork carry-over in getTodayState', async () => {
      mockPrisma.workWeightExample = {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'ex-low',
            function: 'Engineering',
            roleTitleScope: null,
            weight: 'LOW',
            exampleText: 'Perbaiki label tombol di halaman login',
            hintNote: 'Kurang dari 1 jam',
            sortOrder: 10,
          },
          {
            id: 'ex-high',
            function: 'Engineering',
            roleTitleScope: 'Backend',
            weight: 'HIGH',
            exampleText: 'Integrasi gateway pembayaran + uji penuh',
            hintNote: null,
            sortOrder: 20,
          },
        ]),
      };
      mockPrisma.dailyAccountabilityRecord.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          workDate: new Date('2026-10-27'),
          commitments: [],
          additionalWorks: [
            {
              id: 'aw-prev-1',
              taskText: 'Selesaikan patch migrasi query dashboard',
              continuation: ContinuationStatus.CONTINUE,
              continuationReason: 'Menunggu indeks selesai dibuat',
              linkedBlockerId: 'blk-prev-1',
              chainRootId: 'root-aw-1',
              weight: 'HIGH',
              approvedWeight: null,
              priorityLevel: 'HIGH',
            },
          ],
          orgContextSnapshot: {
            additionalWorkMeta: {
              'aw-prev-1': { projectCode: 'PRJ-01', referenceLink: 'https://repo/pr/55' },
            },
          },
        });

      const state = await service.getTodayState('usr-eng');
      expect(state.pointSystem.basePoints).toEqual({ LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 });
      expect(state.divisionExamples.divisionLabel).toBe('Engineering');
      expect(state.divisionExamples.grouped.LOW).toHaveLength(1);
      expect(state.divisionExamples.grouped.HIGH).toHaveLength(1);
      expect(state.availableCarryOvers).toHaveLength(1);
      expect(state.availableCarryOvers[0]).toMatchObject({
        draftKey: 'aw:aw-prev-1',
        originType: 'ADDITIONAL_WORK',
        originAdditionalWorkId: 'aw-prev-1',
        chainRootId: 'root-aw-1',
        weight: 'HIGH',
        priorityLevel: 'HIGH',
        projectCode: 'PRJ-01',
        linkedBlockerId: null,
        resolvingBlockerId: 'blk-prev-1',
        suggestedRisk: CommitmentRisk.GREEN,
      });
    });

    it('enforces max 2 self-selected High Priority per day in submitMorningCheckin while exempting CRITICAL blockers, and links originAdditionalWorkId carry-over', async () => {
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(null);
      mockPrisma.blockerTicket = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'blk-crit-1',
          description: 'Database down',
          status: 'OPEN',
          severity: 'CRITICAL',
        }),
      };

      // Tolak 3 komitmen Prioritas Tinggi tanpa Blocker Critical
      await expect(
        service.submitMorningCheckin('usr-1', {
          workDate: '2026-10-28',
          commitments: [
            { taskText: 'Tugas 1 penting', initialRisk: CommitmentRisk.GREEN, weight: 'MEDIUM' as any, priorityLevel: 'HIGH' as any, noBeforeEvidenceDeclared: true },
            { taskText: 'Tugas 2 penting', initialRisk: CommitmentRisk.GREEN, weight: 'HIGH' as any, priorityLevel: 'HIGH' as any, noBeforeEvidenceDeclared: true },
            { taskText: 'Tugas 3 penting', initialRisk: CommitmentRisk.GREEN, weight: 'LOW' as any, priorityLevel: 'HIGH' as any, noBeforeEvidenceDeclared: true },
          ],
        }),
      ).rejects.toThrow('Maksimal 2 tugas Prioritas Tinggi pilihan sendiri per hari');

      // Izinkan jika item ke-3 tertaut Blocker CRITICAL + item ke-1 merupakan carry-over dari AdditionalWork kemarin
      mockPrisma.additionalWork.findUnique = vi.fn().mockResolvedValue({
        id: 'aw-prev-99',
        weight: 'HIGH',
        priorityLevel: 'HIGH',
        chainRootId: 'root-aw-99',
        dailyRecord: { userId: 'usr-1', workDate: new Date('2026-10-27') },
      });
      mockPrisma.dailyAccountabilityRecord.create.mockResolvedValue({ id: 'rec-new-3' });
      mockPrisma.commitment.create.mockImplementation(async ({ data }: any) => ({
        id: `c-${data.sequenceNo}`,
        ...data,
      }));
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-new-3',
        commitments: [],
        additionalWorks: [],
      });

      await service.submitMorningCheckin('usr-1', {
        workDate: '2026-10-28',
        commitments: [
          {
            taskText: 'Lanjutkan tugas tambahan kemarin',
            initialRisk: CommitmentRisk.GREEN,
            originAdditionalWorkId: 'aw-prev-99',
            priorityLevel: 'HIGH' as any,
            noBeforeEvidenceDeclared: true,
          },
          {
            taskText: 'Tugas penting kedua',
            initialRisk: CommitmentRisk.GREEN,
            weight: 'MEDIUM' as any,
            priorityLevel: 'HIGH' as any,
            noBeforeEvidenceDeclared: true,
          },
          {
            taskText: 'Atasi gangguan produksi kritis',
            initialRisk: CommitmentRisk.RED,
            linkedBlockerId: 'blk-crit-1',
            knownBlockerNote: 'Terkait DB kritis',
            weight: 'VERY_HIGH' as any,
            priorityLevel: 'HIGH' as any,
            noBeforeEvidenceDeclared: true,
          },
        ],
      });

      expect(mockPrisma.commitment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            originAdditionalWorkId: 'aw-prev-99',
            chainRootId: 'root-aw-99',
            isCarryOver: true,
            weight: 'HIGH',
            priorityLevel: 'HIGH',
          }),
        }),
      );
      expect(mockPrisma.commitment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            weight: 'VERY_HIGH',
            priorityLevel: 'HIGH',
          }),
        }),
      );
    });

    it('handles AdditionalWork quotas (5 self vs 10 total), auto-HIGH OPERATIONAL_INCIDENT, linkedBlockerId DB column, and retroactive holiday/overtime claims (K-02, K-09)', async () => {
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-aw',
        userId: 'usr-1',
        workDate: new Date('2026-12-26'), // Sabtu setelah Natal 2026-12-25
        morningSubmittedAt: new Date('2026-12-26T01:00:00.000Z'),
        eodSubmittedAt: null,
        eodCutoffLockedAt: null,
      });
      mockClock.todayString = vi.fn(() => '2026-12-26');
      mockClock.now = vi.fn(() => new Date('2026-12-26T08:00:00.000Z')); // 15:00 WIB

      // 5 tugas buatan sendiri sudah ada -> tolak PRIORITY_CHANGE ke-6, tapi IZINKAN NEWLY_ASSIGNED / OPERATIONAL_INCIDENT hingga total 10
      mockPrisma.additionalWork.count.mockResolvedValue(5);
      mockPrisma.additionalWork.findMany = vi.fn().mockResolvedValue([
        { id: '1', reason: 'OTHER' },
        { id: '2', reason: 'PRIORITY_CHANGE' },
        { id: '3', reason: 'OTHER' },
        { id: '4', reason: 'MISSED_IN_PLANNING' },
        { id: '5', reason: 'PRIORITY_CHANGE' },
      ]);

      await expect(
        service.submitAdditionalWork('usr-1', 'rec-aw', {
          taskText: 'Tugas tambahan buatan sendiri ke-6',
          reason: 'OTHER' as any,
          noBeforeEvidenceDeclared: true,
        }),
      ).rejects.toThrow('Maksimum 5 tugas tambahan buatan sendiri');

      // MISSED_IN_PLANNING tidak boleh Prioritas Tinggi
      mockPrisma.additionalWork.count.mockResolvedValue(1);
      mockPrisma.additionalWork.findMany.mockResolvedValue([]);
      await expect(
        service.submitAdditionalWork('usr-1', 'rec-aw', {
          taskText: 'Lupa catat pagi ingin prioritas tinggi',
          reason: 'MISSED_IN_PLANNING' as any,
          priorityLevel: 'HIGH' as any,
          noBeforeEvidenceDeclared: true,
        }),
      ).rejects.toThrow('tidak berhak memilih Prioritas Tinggi');

      // Tolak Klaim Lembur di AdditionalWork (kini dipindah ke tab Laporan Lembur terpisah)
      mockPrisma.companyHoliday = { findFirst: vi.fn().mockResolvedValue(null) };
      await expect(
        service.submitAdditionalWork('usr-1', 'rec-aw', {
          taskText: 'Kerja hari Sabtu ajukan klaim lembur',
          reason: 'OPERATIONAL_INCIDENT' as any,
          isOvertimeClaim: true,
          overtimeNote: 'Kerja hari Sabtu jam 10-14',
          noBeforeEvidenceDeclared: true,
        }),
      ).rejects.toThrow('Laporan Lembur');

      // Izinkan OPERATIONAL_INCIDENT dengan Tanggal Aktual Pengerjaan kemarin (2026-12-25 = HOLIDAY_OPTIONAL_WORK) + Klaim Kerja Tanggal Merah & tautan Blocker!
      mockPrisma.companyHoliday.findFirst.mockImplementation(async ({ where }: any) => {
        const dStr = where?.holidayDate?.toISOString().split('T')[0];
        if (dStr === '2026-12-25') {
          return { holidayName: 'Hari Raya Natal', expectedWorkOverride: null };
        }
        return null;
      });
      mockPrisma.blockerTicket = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'blk-101',
          description: 'API timeout',
          status: 'IN_PROGRESS',
          severity: 'HIGH',
        }),
      };
      mockPrisma.additionalWork.count.mockResolvedValue(5); // 5 buatan sendiri sudah ada, tetap boleh OPERATIONAL_INCIDENT (#6 total)!
      mockPrisma.additionalWork.create.mockResolvedValue({
        id: 'aw-hol-1',
        dailyRecordId: 'rec-aw',
        taskText: 'Hotfix insiden saat libur Natal malam',
        reason: 'OPERATIONAL_INCIDENT',
        linkedBlockerId: 'blk-101',
        weight: 'HIGH',
        priorityLevel: 'HIGH',
        isHolidayWorkClaim: true,
        holidayWorkNote: 'Tangani error produksi malam Natal pukul 21:30–23:00 WIB',
        assignedByUser: null,
        evidences: [],
      });

      const saved = await service.submitAdditionalWork('usr-1', 'rec-aw', {
        taskText: 'Hotfix insiden saat libur Natal malam',
        reason: 'OPERATIONAL_INCIDENT' as any,
        weight: 'HIGH' as any,
        priorityLevel: 'NORMAL' as any, // harus dipaksa HIGH oleh OPERATIONAL_INCIDENT
        linkedBlockerId: 'blk-101',
        isHolidayWorkClaim: true,
        holidayWorkNote: 'Tangani error produksi malam Natal pukul 21:30–23:00 WIB',
        overtimeWorkDate: '2026-12-25',
        noBeforeEvidenceDeclared: true,
      });

      expect(saved.id).toBe('aw-hol-1');
      expect(mockPrisma.additionalWork.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            linkedBlockerId: 'blk-101',
            weight: 'HIGH',
            priorityLevel: 'HIGH',
            isHolidayWorkClaim: true,
            isOvertimeClaim: false,
          }),
        }),
      );
    });

    it('sets weightApprovalStatus PENDING on COMPLETED/PARTIALLY_COMPLETED and NOT_REQUIRED on NOT_COMPLETED/CANCELLED, while rejecting EOD overtime claim', async () => {
      mockClock.todayString = vi.fn(() => '2026-10-28'); // Rabu hari kerja reguler
      mockClock.now = vi.fn(() => new Date('2026-10-28T11:30:00.000Z')); // 18:30 WIB
      mockPrisma.companyHoliday = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.leaveRequest = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.boundedExemption = { findFirst: vi.fn().mockResolvedValue(null) };

      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-eod-32',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        morningSubmittedAt: new Date('2026-10-28T01:20:00.000Z'),
        eodSubmittedAt: null,
        orgContextSnapshot: {},
        commitments: [
          {
            id: 'c-done',
            weight: 'HIGH',
            weightApprovalStatus: 'NOT_REQUIRED',
            evidences: [],
          },
          {
            id: 'c-zero',
            weight: 'MEDIUM',
            weightApprovalStatus: 'NOT_REQUIRED',
            evidences: [],
          },
        ],
        additionalWorks: [],
      });
      mockPrisma.commitment.update.mockResolvedValue({});
      mockPrisma.dailyAccountabilityRecord.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-eod-32',
        commitments: [],
        additionalWorks: [],
      });

      // EOD wajib menolak isOvertimeClaim: true (dipindah ke Laporan Lembur)
      await expect(
        service.submitEodOutcome('usr-1', {
          workDate: '2026-10-28',
          finalDailyStatus: DailyRiskStatus.AMBER,
          dailyRiskExplanation: 'Tugas kedua tertahan karena menunggu data klien',
          commitmentOutcomes: [
            {
              commitmentId: 'c-done',
              outcome: CommitmentOutcome.COMPLETED,
              afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/101'],
              isOvertimeClaim: true,
              overtimeNote: 'Menuntaskan pengujian integrasi pukul 17:15-18:30 WIB',
            },
          ],
        }),
      ).rejects.toThrow('Laporan Lembur');

      await service.submitEodOutcome('usr-1', {
        workDate: '2026-10-28',
        finalDailyStatus: DailyRiskStatus.AMBER,
        dailyRiskExplanation: 'Tugas kedua tertahan karena menunggu data klien',
        commitmentOutcomes: [
          {
            commitmentId: 'c-done',
            outcome: CommitmentOutcome.COMPLETED,
            afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/101'],
          },
          {
            commitmentId: 'c-zero',
            outcome: CommitmentOutcome.NOT_COMPLETED,
            continuation: ContinuationStatus.CONTINUE,
          },
        ],
      });

      expect(mockPrisma.commitment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'c-done' },
          data: expect.objectContaining({
            outcome: CommitmentOutcome.COMPLETED,
            weightApprovalStatus: 'PENDING',
            isOvertimeClaim: false,
            overtimeApprovalStatus: null,
          }),
        }),
      );
      expect(mockPrisma.commitment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'c-zero' },
          data: expect.objectContaining({
            outcome: CommitmentOutcome.NOT_COMPLETED,
            weightApprovalStatus: 'NOT_REQUIRED',
            isOvertimeClaim: false,
            overtimeApprovalStatus: null,
          }),
        }),
      );
    });
  });

  describe('Pemisahan Blocker Dikerjakan vs Penyebab Hambatan & 5 Batas Interaksi', () => {
    it('keeps initialDailyStatus GREEN when only resolvingBlockerId is selected, and saves resolvingBlockerId separately in commitmentMeta', async () => {
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(null);
      mockPrisma.blockerTicket = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'blk-work-1',
          description: 'Bug cache Redis di staging',
          status: 'IN_PROGRESS',
          severity: 'HIGH',
          raisedByUserId: 'usr-other',
          assignedOwnerId: 'usr-1',
        }),
      };
      mockPrisma.dailyAccountabilityRecord.create.mockResolvedValue({ id: 'rec-new-1' });
      mockPrisma.commitment.create.mockResolvedValue({ id: 'cmt-new-1' });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-new-1',
        initialDailyStatus: DailyRiskStatus.GREEN,
        orgContextSnapshot: {},
        commitments: [],
      });

      await service.submitMorningCheckin('usr-1', {
        workDate: '2026-10-28',
        commitments: [
          {
            taskText: 'Perbaiki bug cache Redis pada tiket Blocker',
            initialRisk: CommitmentRisk.GREEN,
            resolvingBlockerId: 'blk-work-1',
            noBeforeEvidenceDeclared: true,
          },
        ],
      });

      expect(mockPrisma.dailyAccountabilityRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            initialDailyStatus: DailyRiskStatus.GREEN,
            orgContextSnapshot: expect.objectContaining({
              commitmentMeta: {
                1: expect.objectContaining({
                  resolvingBlockerId: 'blk-work-1',
                  linkedBlockerId: null,
                }),
              },
            }),
          }),
        }),
      );
    });

    it('accepts PAUSED blocker as hindering blocker for RED commitment', async () => {
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(null);
      mockPrisma.blockerTicket = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'blk-paused-1',
          description: 'Menunggu jadwal maintenance vendor',
          status: 'PAUSED',
          severity: 'HIGH',
          raisedByUserId: 'usr-1',
          assignedOwnerId: 'usr-pic',
        }),
      };
      mockPrisma.dailyAccountabilityRecord.create.mockResolvedValue({ id: 'rec-paused' });
      mockPrisma.commitment.create.mockResolvedValue({ id: 'cmt-paused-1' });
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-paused',
        initialDailyStatus: DailyRiskStatus.RED,
        orgContextSnapshot: {},
        commitments: [],
      });

      await expect(
        service.submitMorningCheckin('usr-1', {
          workDate: '2026-10-28',
          commitments: [
            {
              taskText: 'Deploy patch pembayaran',
              initialRisk: CommitmentRisk.RED,
              linkedBlockerId: 'blk-paused-1',
              knownBlockerNote: 'Vendor sedang jeda terjadwal',
              noBeforeEvidenceDeclared: true,
            },
          ],
        }),
      ).resolves.toBeDefined();
    });

    it('rejects self-reported ticket in resolvingBlockerId when user is not assigned PIC', async () => {
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(null);
      mockPrisma.blockerTicket = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'blk-self-1',
          description: 'Tiket laporan sendiri',
          status: 'OPEN',
          severity: 'MEDIUM',
          raisedByUserId: 'usr-1',
          assignedOwnerId: 'usr-other',
        }),
      };

      await expect(
        service.submitMorningCheckin('usr-1', {
          workDate: '2026-10-28',
          commitments: [
            {
              taskText: 'Mencoba kerjakan tiket laporan sendiri',
              initialRisk: CommitmentRisk.GREEN,
              resolvingBlockerId: 'blk-self-1',
            },
          ],
        }),
      ).rejects.toThrowError(/Anda laporkan sendiri/);
    });

    it('rejects duplicate resolvingBlockerId across morning commitment slots', async () => {
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue(null);
      mockPrisma.blockerTicket = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'blk-dup-1',
          description: 'Tiket sama',
          status: 'IN_PROGRESS',
          severity: 'HIGH',
          raisedByUserId: 'usr-other',
          assignedOwnerId: 'usr-1',
        }),
      };

      await expect(
        service.submitMorningCheckin('usr-1', {
          workDate: '2026-10-28',
          commitments: [
            {
              taskText: 'Slot 1 kerjakan tiket',
              initialRisk: CommitmentRisk.GREEN,
              resolvingBlockerId: 'blk-dup-1',
              noBeforeEvidenceDeclared: true,
            },
            {
              taskText: 'Slot 2 kerjakan tiket yang sama',
              initialRisk: CommitmentRisk.GREEN,
              resolvingBlockerId: 'blk-dup-1',
              noBeforeEvidenceDeclared: true,
            },
          ],
        }),
      ).rejects.toThrowError(/tidak boleh dipilih sebagai Blocker yang Dikerjakan pada lebih dari 1 komitmen/);
    });

    it('saves eodHinderedByBlockerId separately without mutating morning linkedBlockerId or resolvingBlockerId', async () => {
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-eod-meta',
        userId: 'usr-1',
        workDate: new Date('2026-10-28'),
        morningSubmittedAt: new Date('2026-10-28T01:30:00.000Z'),
        eodSubmittedAt: null,
        orgContextSnapshot: {
          commitmentMeta: {
            1: {
              projectCode: 'PRJ-01',
              linkedBlockerId: null,
              resolvingBlockerId: 'blk-work-1',
            },
          },
          additionalWorkMeta: {},
        },
        commitments: [
          {
            id: 'c-meta-1',
            sequenceNo: 1,
            taskText: 'Tuntaskan migrasi auth',
            initialRisk: CommitmentRisk.GREEN,
            weight: 'MEDIUM',
            noBeforeEvidenceDeclared: true,
            evidences: [],
          },
        ],
        additionalWorks: [],
      });
      mockPrisma.blockerTicket = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'blk-hinder-eod',
          description: 'API pihak ketiga gangguan sore',
          status: 'PAUSED',
          severity: 'HIGH',
        }),
      };
      mockPrisma.dailyAccountabilityRecord.findUniqueOrThrow.mockResolvedValue({
        id: 'rec-eod-meta',
        commitments: [],
        additionalWorks: [],
      });

      await service.submitEodOutcome('usr-1', {
        workDate: '2026-10-28',
        finalDailyStatus: DailyRiskStatus.AMBER,
        dailyRiskExplanation: 'Tertahan gangguan API sore hari',
        commitmentOutcomes: [
          {
            commitmentId: 'c-meta-1',
            outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
            continuation: ContinuationStatus.CONTINUE,
            hinderedByBlockerId: 'blk-hinder-eod',
            afterEvidenceLinks: ['https://github.com/dutamedia/workpulse/pull/202'],
          },
        ],
      });

      expect(mockPrisma.dailyAccountabilityRecord.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'rec-eod-meta', eodSubmittedAt: null },
          data: expect.objectContaining({
            orgContextSnapshot: expect.objectContaining({
              commitmentMeta: {
                1: expect.objectContaining({
                  projectCode: 'PRJ-01',
                  linkedBlockerId: null,
                  resolvingBlockerId: 'blk-work-1',
                  eodHinderedByBlockerId: 'blk-hinder-eod',
                  eodHindranceUpdated: true,
                }),
              },
            }),
          }),
        }),
      );
    });
  });

  describe('Perbaikan #3 & #7 — Kuota Prioritas Tinggi Fleksibel AW & Lembur Penugasan Atasan', () => {
    it('mengizinkan Prioritas Tinggi ke-3+ pada Additional Work (PRIORITY_CHANGE) bila alasan >= 5 karakter dan menolak bila kurang dari 5 karakter', async () => {
      mockClock.todayString = vi.fn(() => '2026-12-22');
      mockClock.now = vi.fn(() => new Date('2026-12-22T06:00:00.000Z'));
      mockPrisma.companyHoliday = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.dailyAccountabilityRecord.findUnique.mockResolvedValue({
        id: 'rec-aw-q',
        userId: 'usr-1',
        workDate: new Date('2026-12-22'),
        morningSubmittedAt: new Date('2026-12-22T01:00:00.000Z'),
        eodSubmittedAt: null,
        eodCutoffLockedAt: null,
        orgContextSnapshot: { commitmentMeta: {}, additionalWorkMeta: {} },
      });
      mockPrisma.additionalWork.count.mockResolvedValue(1);
      mockPrisma.additionalWork.findMany = vi.fn().mockResolvedValue([
        { id: 'aw-self-1', reason: 'PRIORITY_CHANGE', priorityLevel: 'HIGH', linkedBlockerId: null },
      ]);
      mockPrisma.commitment.findMany = vi.fn().mockResolvedValue([
        { id: 'c-self-1', sequenceNo: 1, priorityLevel: 'HIGH', blockers: [] },
      ]);
      mockPrisma.dailyAccountabilityRecord.update = vi.fn().mockResolvedValue({});

      // Tanpa alasan mendesak -> ditolak
      await expect(
        service.submitAdditionalWork('usr-1', 'rec-aw-q', {
          taskText: 'Perubahan prioritas mendadak dari klien',
          reason: 'PRIORITY_CHANGE' as any,
          priorityLevel: 'HIGH' as any,
          highPriorityReason: 'abc',
          noBeforeEvidenceDeclared: true,
        }),
      ).rejects.toThrow(/minimal 5 karakter/i);

      // Dengan alasan mendesak >= 5 karakter -> diterima & dicatat exceededSelfHighQuota: true
      mockPrisma.additionalWork.create.mockResolvedValue({
        id: 'aw-q-3',
        dailyRecordId: 'rec-aw-q',
        taskText: 'Perubahan prioritas mendadak dari klien',
        reason: 'PRIORITY_CHANGE',
        weight: 'MEDIUM',
        priorityLevel: 'HIGH',
        assignedByUser: null,
        evidences: [],
      });

      const created = await service.submitAdditionalWork('usr-1', 'rec-aw-q', {
        taskText: 'Perubahan prioritas mendadak dari klien',
        reason: 'PRIORITY_CHANGE' as any,
        priorityLevel: 'HIGH' as any,
        highPriorityReason: 'Permintaan demo klien dipercepat ke sore ini',
        noBeforeEvidenceDeclared: true,
      });

      expect(created.id).toBe('aw-q-3');
      expect(mockPrisma.dailyAccountabilityRecord.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'rec-aw-q' },
          data: expect.objectContaining({
            orgContextSnapshot: expect.objectContaining({
              additionalWorkMeta: expect.objectContaining({
                'aw-q-3': expect.objectContaining({
                  exceededSelfHighQuota: true,
                  highPriorityReason: 'Permintaan demo klien dipercepat ke sore ini',
                }),
              }),
            }),
          }),
        }),
      );
    });

    it('countSelfHighNewOvertimeTasks mengecualikan tugas lembur baru dengan penanda isManagerAssigned', async () => {
      mockPrisma.overtimeReport = {
        findMany: vi.fn().mockResolvedValue([
          { id: 'ot-mgr', isOperationalIncident: false, linkedBlocker: null },
          { id: 'ot-self', isOperationalIncident: false, linkedBlocker: null },
          { id: 'ot-inc', isOperationalIncident: true, linkedBlocker: null },
        ]),
      };

      const count = await (service as any).countSelfHighNewOvertimeTasks('rec-1', {
        overtimeReportMeta: {
          'ot-mgr': { isManagerAssigned: true, assignedByUserId: 'mgr-1', assignedByName: 'Arif' },
        },
      });
      expect(count).toBe(1);
    });

    it('Butir 2.1: menolak penautan tiket Blocker kategori Sensitif (FINANCE/LEGAL/RESOURCE/APPROVAL) oleh karyawan di luar cakupan wewenang', async () => {
      mockPrisma.organizationalAssignment.findMany = vi.fn().mockResolvedValue([
        { userId: 'usr-1', role: 'EMPLOYEE', function: 'Engineering', directManagerId: 'mgr-eng' },
        { userId: 'head-fin', role: 'HEAD', function: 'Finance', directManagerId: 'ceo-1' },
      ]);
      mockPrisma.blockerTicket = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'blk-sens-1',
          type: 'FINANCE',
          description: '[Invoice Rahasia] Kontrak pembayaran vendor',
          status: 'OPEN',
          severity: 'HIGH',
          raisedByUserId: 'head-fin',
          assignedOwnerId: 'head-fin',
        }),
      };

      await expect(
        (service as any).validateResolvingBlocker({
          userId: 'usr-1',
          blockerId: 'blk-sens-1',
          itemLabel: 'Komitmen #1',
        }),
      ).rejects.toThrow(/kategori sensitif/i);

      await expect(
        (service as any).validateHinderingBlocker('blk-sens-1', 'Komitmen #1', 'usr-1'),
      ).rejects.toThrow(/kategori sensitif/i);
    });
  });
});
