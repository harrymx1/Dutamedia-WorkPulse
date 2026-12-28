import { Injectable, Logger, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as os from 'os';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SystemJobLockService {
  private readonly logger = new Logger(SystemJobLockService.name);
  private readonly instancePrefix = `${os.hostname()}-${process.pid}`;

  constructor(@Optional() private readonly prisma?: PrismaService) {}

  /**
   * Mengambil kunci atomik berbasis lease waktu di tabel system_job_locks.
   * Aman di Supabase Transaction Pooler (PgBouncer port 6543) maupun PostgreSQL langsung.
   */
  async tryAcquireLease(jobName: string, leaseSeconds: number): Promise<string | null> {
    const ownerToken = `${this.instancePrefix}-${randomUUID().slice(0, 8)}`;
    const safeLeaseSec = Math.max(30, Math.min(3600, Math.floor(leaseSeconds)));

    if (!(this.prisma as any)?.$queryRaw) {
      return ownerToken;
    }

    try {
      const now = new Date();
      const lockedUntil = new Date(now.getTime() + safeLeaseSec * 1000);
      const rows = (await (this.prisma as any).$queryRaw`
        INSERT INTO "system_job_locks" ("job_name", "locked_by", "locked_until", "updated_at")
        VALUES (${jobName}, ${ownerToken}, ${lockedUntil}, ${now})
        ON CONFLICT ("job_name") DO UPDATE
          SET "locked_by" = EXCLUDED."locked_by",
              "locked_until" = EXCLUDED."locked_until",
              "updated_at" = EXCLUDED."updated_at"
          WHERE "system_job_locks"."locked_until" IS NULL
             OR "system_job_locks"."locked_until" < ${now}
        RETURNING "job_name"
      `) as Array<{ job_name: string }>;

      return Array.isArray(rows) && rows.length > 0 ? ownerToken : null;
    } catch (err: any) {
      this.logger.warn(
        `Pengunci job "${jobName}" gagal dibaca (dilewati agar aman): ${err?.message || err}`,
      );
      return null;
    }
  }

  async releaseLease(jobName: string, ownerToken: string): Promise<void> {
    if (!(this.prisma as any)?.$executeRaw) {
      return;
    }
    try {
      const now = new Date();
      await (this.prisma as any).$executeRaw`
        UPDATE "system_job_locks"
        SET "locked_by" = NULL,
            "locked_until" = NULL,
            "updated_at" = ${now}
        WHERE "job_name" = ${jobName}
          AND "locked_by" = ${ownerToken}
      `;
    } catch (err: any) {
      this.logger.warn(
        `Gagal melepas kunci job "${jobName}": ${err?.message || err}`,
      );
    }
  }

  async withJobLease<T>(
    jobName: string,
    leaseSeconds: number,
    task: () => Promise<T>,
  ): Promise<{ acquired: boolean; result?: T }> {
    const token = await this.tryAcquireLease(jobName, leaseSeconds);
    if (!token) {
      return { acquired: false };
    }
    try {
      const result = await task();
      return { acquired: true, result };
    } finally {
      await this.releaseLease(jobName, token);
    }
  }

  async hasSucceededOnDate(jobName: string, runDateStr: string): Promise<boolean> {
    if (!(this.prisma as any)?.systemJobLock?.findUnique) {
      return false;
    }
    try {
      const row = await (this.prisma as any).systemJobLock.findUnique({
        where: { jobName },
        select: { lastSuccessRunDate: true },
      });
      return row?.lastSuccessRunDate === runDateStr;
    } catch {
      return false;
    }
  }

  async recordDailySuccess(
    jobName: string,
    runDateStr: string,
    summary?: unknown,
  ): Promise<void> {
    if (!(this.prisma as any)?.systemJobLock?.upsert) {
      return;
    }
    try {
      const now = new Date();
      await (this.prisma as any).systemJobLock.upsert({
        where: { jobName },
        create: {
          jobName,
          lastSuccessRunDate: runDateStr,
          lastSuccessAt: now,
          lastRunSummary: (summary ?? null) as any,
        },
        update: {
          lastSuccessRunDate: runDateStr,
          lastSuccessAt: now,
          lastRunSummary: (summary ?? null) as any,
        },
      });
    } catch (err: any) {
      this.logger.warn(
        `Gagal mencatat riwayat sukses job "${jobName}": ${err?.message || err}`,
      );
    }
  }
}
