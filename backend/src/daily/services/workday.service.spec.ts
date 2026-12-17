import { describe, it, expect, beforeEach, vi } from 'vitest';
import { WorkdayService } from './workday.service';

describe('WorkdayService (FR-11 & DEC-013 / Previous Workday Calculation)', () => {
  let service: WorkdayService;
  let mockPrisma: any;
  let mockClock: any;

  beforeEach(() => {
    mockPrisma = {
      companyHoliday: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn(),
      },
      leaveRequest: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn(),
      },
    };

    mockClock = {
      now: vi.fn(() => new Date('2026-10-28T09:00:00.000Z')), // Rabu
    };

    service = new WorkdayService(mockPrisma, mockClock);
  });

  it('returns previous day for Tuesday -> Monday', async () => {
    const tuesday = new Date('2026-10-27T08:00:00.000Z');
    const result = await service.getPreviousWorkday('usr-1', tuesday);
    expect(result).toBe('2026-10-26'); // Senin
  });

  it('skips weekend when target is Monday -> returns Friday', async () => {
    const monday = new Date('2026-10-26T08:00:00.000Z');
    const result = await service.getPreviousWorkday('usr-1', monday);
    expect(result).toBe('2026-10-23'); // Jumat (24 Sabtu, 25 Minggu dilewati)
  });

  it('skips company holiday on Friday -> returns Thursday', async () => {
    const monday = new Date('2026-10-26T08:00:00.000Z');
    mockPrisma.companyHoliday.findMany.mockResolvedValue([
      { holidayDate: new Date('2026-10-23T00:00:00.000Z'), holidayName: 'Libur Nasional' },
    ]);

    const result = await service.getPreviousWorkday('usr-1', monday);
    expect(result).toBe('2026-10-22'); // Kamis
  });

  it('skips approved leave dates for the specific user', async () => {
    const wednesday = new Date('2026-10-28T08:00:00.000Z');
    // User cuti hari Selasa 2026-10-27
    mockPrisma.leaveRequest.findMany.mockResolvedValue([
      {
        userId: 'usr-1',
        startDate: new Date('2026-10-27T00:00:00.000Z'),
        endDate: new Date('2026-10-27T00:00:00.000Z'),
        status: 'APPROVED',
      },
    ]);

    const result = await service.getPreviousWorkday('usr-1', wednesday);
    expect(result).toBe('2026-10-26'); // Senin (Selasa dilewati karena cuti)
  });

  it('skips bounded exemption dates (Dinas Luar / Pelatihan) for the specific user (DEC-018)', async () => {
    const wednesday = new Date('2026-10-28T08:00:00.000Z');
    mockPrisma.boundedExemption = {
      findMany: vi.fn().mockResolvedValue([
        {
          userId: 'usr-1',
          startDate: new Date('2026-10-27T00:00:00.000Z'),
          endDate: new Date('2026-10-27T00:00:00.000Z'),
          exemptionCategory: 'Dinas Luar',
        },
      ]),
    };

    const result = await service.getPreviousWorkday('usr-1', wednesday);
    expect(result).toBe('2026-10-26'); // Senin (Selasa dilewati karena dispensasi resmi)
  });

  it('isWorkday returns false when user has an active bounded exemption', async () => {
    mockPrisma.companyHoliday.findFirst.mockResolvedValue(null);
    mockPrisma.leaveRequest.findFirst.mockResolvedValue(null);
    mockPrisma.boundedExemption = {
      findFirst: vi.fn().mockResolvedValue({
        id: 'ex-1',
        exemptionCategory: 'Dinas Luar',
      }),
    };

    const result = await service.isWorkday(new Date('2026-10-28T00:00:00.000Z'), 'usr-1');
    expect(result).toBe(false);
  });

  it('skips permanent exemption dates when endDate is null (DEC-022)', async () => {
    const wednesday = new Date('2026-10-28T08:00:00.000Z');
    mockPrisma.boundedExemption = {
      findMany: vi.fn().mockResolvedValue([
        {
          userId: 'usr-1',
          startDate: new Date('2026-10-27T00:00:00.000Z'),
          endDate: null,
          exemptionCategory: 'Pengecualian Permanen',
        },
      ]),
    };

    const result = await service.getPreviousWorkday('usr-1', wednesday);
    expect(result).toBe('2026-10-26');
  });

  it('pulls Saturday/holiday record containing CONTINUE task on Monday while skipping empty weekend (Fase 1.5 / K-03B)', async () => {
    const monday = new Date('2026-10-26T08:00:00.000Z'); // Senin; Jumat = 2026-10-23, Sabtu = 2026-10-24
    mockPrisma.dailyAccountabilityRecord = {
      findFirst: vi.fn().mockResolvedValueOnce({
        workDate: new Date('2026-10-24T00:00:00.000Z'), // Sabtu bekerja & ada CONTINUE
      }),
      findMany: vi.fn().mockResolvedValueOnce([
        { workDate: new Date('2026-10-24T00:00:00.000Z') },
      ]),
    };

    const prevWithSatWork = await service.getPreviousWorkday('usr-1', monday);
    expect(prevWithSatWork).toBe('2026-10-24');

    const sourceDates = await service.getCarryOverSourceDates('usr-1', monday);
    expect(sourceDates).toEqual(['2026-10-24', '2026-10-23']);

    // Akhir pekan kosong -> tetap lompat ke Jumat 2026-10-23
    mockPrisma.dailyAccountabilityRecord.findFirst.mockResolvedValueOnce(null);
    const prevEmptyWeekend = await service.getPreviousWorkday('usr-1', monday);
    expect(prevEmptyWeekend).toBe('2026-10-23');
  });

  it('includes additionalWorks CONTINUE filter when checking intermediate weekend/holiday records (Fase 3.2 / K-03B)', async () => {
    const monday = new Date('2026-10-26T08:00:00.000Z');
    mockPrisma.dailyAccountabilityRecord = {
      findFirst: vi.fn().mockResolvedValueOnce({
        workDate: new Date('2026-10-25T00:00:00.000Z'), // Minggu AdditionalWork CONTINUE
      }),
      findMany: vi.fn().mockResolvedValueOnce([
        { workDate: new Date('2026-10-25T00:00:00.000Z') },
      ]),
    };

    const prev = await service.getPreviousWorkday('usr-1', monday);
    expect(prev).toBe('2026-10-25');
    expect(mockPrisma.dailyAccountabilityRecord.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([
            { commitments: { some: { continuation: 'CONTINUE' } } },
            { additionalWorks: { some: { continuation: 'CONTINUE' } } },
          ]),
        }),
      }),
    );

    const sources = await service.getCarryOverSourceDates('usr-1', monday);
    expect(sources).toEqual(['2026-10-25', '2026-10-23']);
  });
});

