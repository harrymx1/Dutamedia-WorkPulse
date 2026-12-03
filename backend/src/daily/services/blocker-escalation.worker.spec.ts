import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BlockerSeverity, BlockerStatus, SlaClockMode } from '@prisma/client';
import { BlockerEscalationWorkerService } from './blocker-escalation.worker';
import { OperatingHoursCalculator } from './operating-hours.calculator';

describe('BlockerEscalationWorkerService (Gelombang 3 — Eskalasi Otomatis Adil)', () => {
  let worker: BlockerEscalationWorkerService;
  let mockPrisma: any;
  let mockClock: any;
  let mockBlockerService: any;
  const calculator = new OperatingHoursCalculator();

  beforeEach(() => {
    mockPrisma = {
      blockerTicket: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'aud-1' }),
      },
      notification: {
        create: vi.fn().mockResolvedValue({ id: 'notif-1' }),
      },
    };
    mockClock = {
      // Senin 30 Nov 2026 14:00 WIB (07:00 UTC) - di dalam jam kerja
      now: vi.fn(() => new Date('2026-11-30T07:00:00.000Z')),
    };
    mockBlockerService = {
      getBlockerSlaPolicyConfig: vi.fn().mockResolvedValue({
        ...calculator.normalizePolicy({
          operatingHoursStart: '09:00',
          operatingHoursEnd: '17:00',
          operatingDays: [1, 2, 3, 4, 5],
        }),
        level1Hours: 4,
        level2Hours: 8,
        autoEscalateAfterHours: 4,
        severityMinutes: { CRITICAL: 120, HIGH: 240, MEDIUM: 480, LOW: 1440 },
      }),
      loadHolidaysSet: vi.fn().mockResolvedValue(new Set<string>()),
      resolveNextEscalationAuthority: vi
        .fn()
        .mockResolvedValueOnce('head-eng-1')
        .mockResolvedValueOnce('ceo-1'),
    };

    worker = new BlockerEscalationWorkerService(
      mockPrisma,
      mockClock,
      mockBlockerService,
      calculator,
    );
  });

  it('tidak pernah menaikkan eskalasi tiket BUSINESS_HOURS di luar jam kantor/akhir pekan, tetapi tetap menaikkan EMERGENCY_24_7', async () => {
    // Sabtu 28 Nov 2026 19:00 WIB (12:00 UTC) -> luar jam kantor
    const saturdayNight = new Date('2026-11-28T12:00:00.000Z');
    mockPrisma.blockerTicket.findMany.mockResolvedValue([
      {
        id: 'blk-biz',
        status: BlockerStatus.OPEN,
        severity: BlockerSeverity.HIGH,
        slaClockMode: SlaClockMode.BUSINESS_HOURS,
        raisedAt: new Date('2026-11-26T02:00:00.000Z'), // sudah lama di hari kerja
        assignedOwnerId: 'pic-1',
        autoEscalationLevel: 0,
        description: '[Bug Non-Urgen] Harusnya tidak eskalasi di Sabtu malam',
        pauseLogs: [],
        raisedBy: { id: 'u1', fullName: 'Aditya' },
        assignedOwner: { id: 'pic-1', fullName: 'Bambang' },
      },
      {
        id: 'blk-emg',
        status: BlockerStatus.OPEN,
        severity: BlockerSeverity.CRITICAL,
        slaClockMode: SlaClockMode.EMERGENCY_24_7,
        raisedAt: new Date('2026-11-28T09:30:00.000Z'), // 2.5 jam lalu -> lewat 2 jam SLA Critical
        assignedOwnerId: 'pic-2',
        autoEscalationLevel: 0,
        description: '[Server Produksi Mati] Pelanggan gagal login',
        pauseLogs: [],
        raisedBy: { id: 'u2', fullName: 'Raka' },
        assignedOwner: { id: 'pic-2', fullName: 'Reza' },
      },
    ]);

    const res = await worker.evaluateAndEscalateStalledBlockers(saturdayNight);

    expect(res.skippedOutsideHoursCount).toBe(1);
    expect(res.escalatedCount).toBe(1);
    expect(res.escalatedIds).toEqual(['blk-emg']);
    expect(mockPrisma.blockerTicket.updateMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.blockerTicket.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 'blk-emg' }),
        data: expect.objectContaining({ autoEscalationLevel: 2 }),
      }),
    );
  });

  it('menangani skenario Acknowledge-and-Stall (ACKNOWLEDGED macet melewati level1Hours) di jam kerja dan mencegah eskalasi ganda', async () => {
    // Senin 30 Nov 14:00 WIB (07:00 UTC) -> tiket dibuka pukul 09:00 WIB (02:00 UTC) = tepat 5 jam kerja
    mockPrisma.blockerTicket.findMany.mockResolvedValue([
      {
        id: 'blk-stall',
        status: BlockerStatus.ACKNOWLEDGED,
        severity: BlockerSeverity.MEDIUM,
        slaClockMode: SlaClockMode.BUSINESS_HOURS,
        raisedAt: new Date('2026-11-30T02:00:00.000Z'),
        assignedOwnerId: 'pic-1',
        autoEscalationLevel: 0,
        description: '[Review API Lambat] Sudah di-ack tapi macet 5 jam',
        pauseLogs: [],
        raisedBy: { id: 'u1', fullName: 'Aditya' },
        assignedOwner: { id: 'pic-1', fullName: 'Bambang' },
      },
    ]);

    // Simulasi putaran 1 berhasil claim, putaran 2 concurrent/double-tick mendapat count: 0
    mockPrisma.blockerTicket.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    const run1 = await worker.evaluateAndEscalateStalledBlockers();
    const run2 = await worker.evaluateAndEscalateStalledBlockers();

    expect(run1.escalatedIds).toEqual(['blk-stall']);
    expect(run2.escalatedCount).toBe(0);
    expect(mockPrisma.auditLog.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.notification.create).toHaveBeenCalledTimes(2); // head-eng-1 + pic-1
  });
});
