import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CanonicalRole, PolicyCategory } from '@prisma/client';
import { DailyReminderSchedulerService } from './daily-reminder-scheduler.service';

describe('DailyReminderSchedulerService (Fase 6 — Siklus 6.4)', () => {
  let mockPrisma: any;
  let mockClock: any;
  let mockPolicy: any;
  let mockOutbound: any;
  let service: DailyReminderSchedulerService;
  let createdKeys: Set<string>;

  beforeEach(() => {
    createdKeys = new Set<string>();
    mockPrisma = {
      companyHoliday: { findFirst: vi.fn(async () => null) },
      user: { findMany: vi.fn(async () => []) },
      notification: {
        findUnique: vi.fn(async ({ where }: any) =>
          createdKeys.has(where.idempotencyKey) ? { id: 'existing' } : null,
        ),
        create: vi.fn(async ({ data }: any) => {
          createdKeys.add(data.idempotencyKey);
          return { id: 'n-1', ...data };
        }),
      },
    };
    mockClock = { now: vi.fn(() => new Date('2026-12-29T01:15:00Z')) }; // Selasa 08:15 WIB
    mockPolicy = {
      getActivePolicy: vi.fn(async (cat: PolicyCategory) => {
        if (cat === PolicyCategory.HOLIDAY_WORK_POLICY) {
          return {
            configurationValues: {
              holidayExpectedMorningOnTimeCutoff: '12:00',
              holidayExpectedMorningLockCutoff: '12:30',
              holidayWorkExpectations: { divisions: ['Operations & Infrastructure'], roles: [], userIds: [] },
            },
          };
        }
        return null;
      }),
    };
    mockOutbound = {
      dispatchOperationalEvent: vi.fn(async () => ({ emailSent: 0, telegramSent: 1 })),
    };

    service = new DailyReminderSchedulerService(
      mockPrisma,
      mockClock,
      mockPolicy,
      mockOutbound,
    );
  });

  it('mengirim pengingat pagi pada REGULAR_WORKDAY hanya ke karyawan wajib lapor yang belum submit, anti-dobel per hari', async () => {
    mockPrisma.user.findMany.mockResolvedValue([
      {
        id: 'emp-belum',
        fullName: 'Aditya',
        orgAssignments: [{ role: CanonicalRole.EMPLOYEE, function: 'Engineering' }],
        leaveRequests: [],
        userExemptions: [],
        dailyRecords: [],
      },
      {
        id: 'emp-sudah',
        fullName: 'Siti',
        orgAssignments: [{ role: CanonicalRole.EMPLOYEE, function: 'Engineering' }],
        leaveRequests: [],
        userExemptions: [],
        dailyRecords: [{ id: 'r-1', morningSubmittedAt: new Date('2026-12-29T01:05:00Z') }],
      },
      {
        id: 'emp-cuti',
        fullName: 'Raka',
        orgAssignments: [{ role: CanonicalRole.EMPLOYEE, function: 'Engineering' }],
        leaveRequests: [{ id: 'lv-1' }],
        userExemptions: [],
        dailyRecords: [],
      },
      {
        id: 'ceo-1',
        fullName: 'Hendra',
        orgAssignments: [{ role: CanonicalRole.CEO_MANAGEMENT, function: 'Management' }],
        leaveRequests: [],
        userExemptions: [],
        dailyRecords: [],
      },
    ]);

    // Selasa 2026-12-29 08:15 WIB (dalam jendela 08:00-09:30)
    const run1 = await service.evaluateAndDispatchReminders(new Date('2026-12-29T01:15:00Z'));
    expect(run1.morningRemindedCount).toBe(1);
    expect(mockOutbound.dispatchOperationalEvent).toHaveBeenCalledTimes(1);
    expect(createdKeys.has('reminder:MORNING_REMINDER:2026-12-29:emp-belum:IN_APP_CENTER')).toBe(
      true,
    );

    // Putaran 5 menit berikutnya (08:20 WIB) tidak mengirim dobel
    const run2 = await service.evaluateAndDispatchReminders(new Date('2026-12-29T01:20:00Z'));
    expect(run2.morningRemindedCount).toBe(0);
    expect(mockOutbound.dispatchOperationalEvent).toHaveBeenCalledTimes(1);
  });

  it('melewati total WEEKEND dan HOLIDAY_OPTIONAL_WORK, serta mengingatkan HOLIDAY_EXPECTED_WORK sesuai jam 12:00 WIB', async () => {
    mockPrisma.user.findMany.mockResolvedValue([
      {
        id: 'emp-biasa',
        fullName: 'Aditya',
        orgAssignments: [{ role: CanonicalRole.EMPLOYEE, function: 'Engineering' }],
        leaveRequests: [],
        userExemptions: [],
        dailyRecords: [],
      },
      {
        id: 'emp-ops',
        fullName: 'Ops Infra',
        orgAssignments: [{ role: CanonicalRole.EMPLOYEE, function: 'Operations & Infrastructure' }],
        leaveRequests: [],
        userExemptions: [],
        dailyRecords: [],
      },
    ]);

    // Sabtu 2026-12-26 08:30 WIB -> 0 pengingat
    const weekend = await service.evaluateAndDispatchReminders(new Date('2026-12-26T01:30:00Z'));
    expect(weekend.morningRemindedCount).toBe(0);

    // Tanggal Merah Selasa 2026-12-29 11:15 WIB (04:15 UTC) -> hanya emp-ops yang diwajarkan masuk (cutoff 12:00 WIB)
    mockPrisma.companyHoliday.findFirst.mockResolvedValue({
      holidayDate: new Date('2026-12-29T00:00:00Z'),
      holidayName: 'Libur Nasional Uji',
    });
    const holiday = await service.evaluateAndDispatchReminders(new Date('2026-12-29T04:15:00Z'));
    expect(holiday.morningRemindedCount).toBe(1);
    expect(createdKeys.has('reminder:MORNING_REMINDER:2026-12-29:emp-ops:IN_APP_CENTER')).toBe(true);
    expect(createdKeys.has('reminder:MORNING_REMINDER:2026-12-29:emp-biasa:IN_APP_CENTER')).toBe(
      false,
    );
  });

  it('tidak mengirim pengingat EOD kepada karyawan dengan 0 Komitmen disetujui tanpa Pekerjaan Tambahan', async () => {
    mockPrisma.user.findMany.mockResolvedValue([
      {
        id: 'emp-zero',
        fullName: 'Zero Approved',
        orgAssignments: [{ role: CanonicalRole.EMPLOYEE, function: 'Engineering' }],
        leaveRequests: [],
        userExemptions: [],
        dailyRecords: [
          {
            id: 'rec-z',
            morningSubmittedAt: new Date('2026-12-29T01:00:00Z'),
            eodSubmittedAt: null,
            zeroCommitmentDeclared: true,
            zeroCommitmentReviewStatus: 'APPROVED',
            additionalWorks: [],
          },
        ],
      },
    ]);

    // Selasa 16:30 WIB (09:30 UTC) -> jendela pengingat EOD (16:00-21:00)
    const eodRun = await service.evaluateAndDispatchReminders(new Date('2026-12-29T09:30:00Z'));
    expect(eodRun.eodRemindedCount).toBe(0);
  });
});
