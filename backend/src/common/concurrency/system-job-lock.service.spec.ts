import { describe, expect, it, vi } from 'vitest';
import { SystemJobLockService } from './system-job-lock.service';

describe('SystemJobLockService (Fase 5 — Pengunci Atomik PgBouncer-Safe)', () => {
  it('berhasil mengambil lease, menjalankan tugas, lalu selalu melepas lease meski tugas melempar error', async () => {
    const prisma: any = {
      $queryRaw: vi.fn().mockResolvedValue([{ job_name: 'point_daily_maintenance' }]),
      $executeRaw: vi.fn().mockResolvedValue(1),
    };
    const svc = new SystemJobLockService(prisma);

    const okRes = await svc.withJobLease('point_daily_maintenance', 300, async () => 'done');
    expect(okRes).toEqual({ acquired: true, result: 'done' });
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);

    await expect(
      svc.withJobLease('point_daily_maintenance', 300, async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(2);
  });

  it('melewati eksekusi bila lease sedang dipegang oleh proses lain', async () => {
    const prisma: any = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      $executeRaw: vi.fn(),
    };
    const svc = new SystemJobLockService(prisma);
    const task = vi.fn();

    const res = await svc.withJobLease('blocker_escalation_5m', 240, task);
    expect(res).toEqual({ acquired: false });
    expect(task).not.toHaveBeenCalled();
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
  });

  it('mencatat dan memeriksa lastSuccessRunDate untuk pemulihan startup catch-up', async () => {
    const prisma: any = {
      systemJobLock: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ lastSuccessRunDate: '2026-12-29' }),
        upsert: vi.fn().mockResolvedValue({}),
      },
    };
    const svc = new SystemJobLockService(prisma);

    expect(await svc.hasSucceededOnDate('point_daily_maintenance', '2026-12-29')).toBe(false);
    await svc.recordDailySuccess('point_daily_maintenance', '2026-12-29', { blockersAutoReleased: 1 });
    expect(prisma.systemJobLock.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { jobName: 'point_daily_maintenance' },
        update: expect.objectContaining({ lastSuccessRunDate: '2026-12-29' }),
      }),
    );
    expect(await svc.hasSucceededOnDate('point_daily_maintenance', '2026-12-29')).toBe(true);
  });
});
