import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  CanonicalRole,
  LeaveStatus,
  NotificationChannel,
  NotificationStatus,
  PolicyCategory,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { PolicyService } from '../../policy/services/policy.service';
import {
  CANONICAL_POLICY_FALLBACKS,
  resolveCalendarDayContext,
} from '../../policy/policy.constants';
import { SystemJobLockService } from '../../common/concurrency/system-job-lock.service';
import { OutboundNotificationService } from './outbound-notification.service';

function toJakartaDateStr(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function getJakartaMinutesOfDay(d: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === 'hour')?.value || 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return (h === 24 ? 0 : h) * 60 + m;
}

function parseHHmmToMinutes(hhmm?: string | null, fallbackMinutes = 540): number {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallbackMinutes;
  return Number(m[1]) * 60 + Number(m[2]);
}

export interface DailyReminderRunSummary {
  workDate: string;
  morningRemindedCount: number;
  eodRemindedCount: number;
  skippedCount: number;
}

@Injectable()
export class DailyReminderSchedulerService {
  private readonly logger = new Logger(DailyReminderSchedulerService.name);
  private isRunning = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly policyService: PolicyService,
    private readonly outboundNotificationService: OutboundNotificationService,
    @Optional() private readonly jobLockService?: SystemJobLockService,
  ) {}

  @Cron('*/5 6-21 * * *', { timeZone: 'Asia/Jakarta' })
  async handleScheduledReminders(): Promise<void> {
    if (process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST)) {
      return;
    }
    if (this.isRunning) return;
    this.isRunning = true;
    try {
      const execute = async () => {
        const summary = await this.evaluateAndDispatchReminders();
        if (summary.morningRemindedCount > 0 || summary.eodRemindedCount > 0) {
          this.logger.log(
            `Pengingat harian (${summary.workDate}): pagi=${summary.morningRemindedCount}, sore=${summary.eodRemindedCount}.`,
          );
        }
      };

      if (this.jobLockService) {
        await this.jobLockService.withJobLease('daily_reminder_5m', 240, execute);
      } else {
        await execute();
      }
    } catch (err: any) {
      this.logger.error(`Penjadwal pengingat harian gagal: ${err?.message || err}`);
    } finally {
      this.isRunning = false;
    }
  }

  private async resolvePolicyConfig<T>(category: PolicyCategory, now: Date): Promise<T> {
    try {
      const pol: any = await this.policyService.getActivePolicy(category, now);
      const rawCfg = pol?.configurationValues ?? pol?.configJson;
      if (rawCfg && typeof rawCfg === 'object') {
        return {
          ...(CANONICAL_POLICY_FALLBACKS[category] as any),
          ...rawCfg,
        } as T;
      }
    } catch {
      // Gunakan nilai bawaan jika kebijakan belum tersedia
    }
    return CANONICAL_POLICY_FALLBACKS[category] as unknown as T;
  }

  async evaluateAndDispatchReminders(nowOverride?: Date): Promise<DailyReminderRunSummary> {
    const now = nowOverride || this.clockService.now();
    const todayStr = toJakartaDateStr(now);
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);
    const nowMinutes = getJakartaMinutesOfDay(now);

    const [timingCfg, holidayCfg, reminderCfg, holidayRow] = await Promise.all([
      this.resolvePolicyConfig<Record<string, any>>(PolicyCategory.CHECKIN_TIMING, now),
      this.resolvePolicyConfig<Record<string, any>>(PolicyCategory.HOLIDAY_WORK_POLICY, now),
      this.resolvePolicyConfig<Record<string, any>>(
        PolicyCategory.NOTIFICATION_REMINDER_THRESHOLD,
        now,
      ),
      (this.prisma as any).companyHoliday?.findFirst
        ? (this.prisma as any).companyHoliday.findFirst({
            where: { holidayDate: todayDate },
          })
        : null,
    ]);

    const morningBeforeMin = Math.max(
      5,
      Number(reminderCfg?.morningReminderMinutesBefore ?? 60),
    );
    const eodBeforeMin = Math.max(5, Number(reminderCfg?.eodReminderMinutesBefore ?? 60));

    // Ambil pengguna ACTIVE beserta penugasan aktif, cuti hari ini, dispensasi hari ini, dan rekaman hari ini
    const activeUsers = await (this.prisma as any).user.findMany({
      where: { status: UserStatus.ACTIVE },
      select: {
        id: true,
        fullName: true,
        orgAssignments: {
          where: {
            effectiveDate: { lte: now },
            OR: [{ endDate: null }, { endDate: { gte: now } }],
          },
          orderBy: { effectiveDate: 'desc' },
          take: 1,
          select: { role: true, function: true },
        },
        leaveRequests: {
          where: {
            status: LeaveStatus.APPROVED,
            startDate: { lte: todayDate },
            endDate: { gte: todayDate },
          },
          take: 1,
          select: { id: true },
        },
        userExemptions: {
          where: {
            startDate: { lte: todayDate },
            OR: [{ endDate: null }, { endDate: { gte: todayDate } }],
          },
          take: 1,
          select: { id: true },
        },
        dailyRecords: {
          where: { workDate: todayDate },
          take: 1,
          select: {
            id: true,
            morningSubmittedAt: true,
            eodSubmittedAt: true,
            zeroCommitmentDeclared: true,
            zeroCommitmentReviewStatus: true,
            additionalWorks: { select: { id: true } },
          },
        },
      },
    });

    const morningTargetUsers: Array<{ id: string; cutoff: string }> = [];
    const eodTargetUsers: Array<{ id: string; cutoff: string }> = [];
    let skippedCount = 0;

    for (const user of activeUsers || []) {
      const org = user.orgAssignments?.[0];
      if (!org) {
        skippedCount += 1;
        continue;
      }

      if (
        org.role === CanonicalRole.CEO_MANAGEMENT ||
        org.role === CanonicalRole.SYSTEM_ADMIN
      ) {
        skippedCount += 1;
        continue;
      }

      if ((user.leaveRequests?.length || 0) > 0 || (user.userExemptions?.length || 0) > 0) {
        skippedCount += 1;
        continue;
      }

      const dayCtx = resolveCalendarDayContext({
        dateStr: todayStr,
        holiday: holidayRow,
        timingConfig: timingCfg,
        holidayConfig: holidayCfg,
        user: { id: user.id, role: org.role, function: org.function },
      });

      // WEEKEND & HOLIDAY_OPTIONAL_WORK dilewati total (0 pengingat)
      if (
        dayCtx.dayCategory === 'WEEKEND' ||
        dayCtx.dayCategory === 'HOLIDAY_OPTIONAL_WORK'
      ) {
        skippedCount += 1;
        continue;
      }

      const record = user.dailyRecords?.[0] || null;
      const morningOnTimeMin = parseHHmmToMinutes(dayCtx.effectiveMorningOnTimeCutoff, 540);
      const morningLockMin = parseHHmmToMinutes(dayCtx.effectiveMorningLockCutoff, 570);
      const eodOnTimeMin = parseHHmmToMinutes(dayCtx.effectiveEodOnTimeCutoff, 1020);
      const eodLockMin = parseHHmmToMinutes(dayCtx.effectiveEodLockCutoff, 1260);

      // Pengingat Pagi: now >= (morningOnTime - morningBeforeMin) dan < morningLock, belum submit pagi
      if (
        !record?.morningSubmittedAt &&
        nowMinutes >= morningOnTimeMin - morningBeforeMin &&
        nowMinutes < morningLockMin
      ) {
        morningTargetUsers.push({
          id: user.id,
          cutoff: dayCtx.effectiveMorningOnTimeCutoff,
        });
      }

      // Pengingat Sore: now >= (eodOnTime - eodBeforeMin) dan < eodLock, belum submit EOD,
      // serta BUKAN 0 Komitmen disetujui tanpa Pekerjaan Tambahan
      const approvedZeroWithoutAddWork =
        Boolean(record?.zeroCommitmentDeclared) &&
        record?.zeroCommitmentReviewStatus === 'APPROVED' &&
        (record?.additionalWorks?.length || 0) === 0;

      if (
        !record?.eodSubmittedAt &&
        !approvedZeroWithoutAddWork &&
        nowMinutes >= eodOnTimeMin - eodBeforeMin &&
        nowMinutes < eodLockMin
      ) {
        eodTargetUsers.push({
          id: user.id,
          cutoff: dayCtx.effectiveEodOnTimeCutoff,
        });
      }
    }

    let morningRemindedCount = 0;
    for (const target of morningTargetUsers) {
      const created = await this.createInAppReminderOnce({
        userId: target.id,
        workDate: todayStr,
        triggerType: 'MORNING_REMINDER',
        title: 'Pengingat Komitmen Pagi',
        message: `Jangan lupa mengisi Komitmen Pagi hari ini sebelum batas tepat waktu pukul ${target.cutoff} WIB.`,
        actionUrl: '/daily/morning',
        now,
      });
      if (created) {
        morningRemindedCount += 1;
        await this.outboundNotificationService.dispatchOperationalEvent({
          triggerType: 'MORNING_REMINDER',
          recipientUserIds: [target.id],
          title: 'Pengingat Komitmen Pagi',
          message: `Jangan lupa mengisi Komitmen Pagi hari ini sebelum batas tepat waktu pukul ${target.cutoff} WIB.`,
          actionUrl: '/daily/morning',
          actionLabel: 'Isi Komitmen Pagi',
          idempotencyBaseKey: `reminder:MORNING_REMINDER:${todayStr}`,
        });
      }
    }

    let eodRemindedCount = 0;
    for (const target of eodTargetUsers) {
      const created = await this.createInAppReminderOnce({
        userId: target.id,
        workDate: todayStr,
        triggerType: 'EOD_REMINDER',
        title: 'Pengingat Evaluasi Sore (EOD)',
        message: `Jangan lupa mengirim Evaluasi Sore beserta bukti penyelesaian hari ini sebelum batas tepat waktu pukul ${target.cutoff} WIB.`,
        actionUrl: '/daily/eod',
        now,
      });
      if (created) {
        eodRemindedCount += 1;
        await this.outboundNotificationService.dispatchOperationalEvent({
          triggerType: 'EOD_REMINDER',
          recipientUserIds: [target.id],
          title: 'Pengingat Evaluasi Sore (EOD)',
          message: `Jangan lupa mengirim Evaluasi Sore beserta bukti penyelesaian hari ini sebelum batas tepat waktu pukul ${target.cutoff} WIB.`,
          actionUrl: '/daily/eod',
          actionLabel: 'Isi Evaluasi Sore',
          idempotencyBaseKey: `reminder:EOD_REMINDER:${todayStr}`,
        });
      }
    }

    return {
      workDate: todayStr,
      morningRemindedCount,
      eodRemindedCount,
      skippedCount,
    };
  }

  private async createInAppReminderOnce(params: {
    userId: string;
    workDate: string;
    triggerType: 'MORNING_REMINDER' | 'EOD_REMINDER';
    title: string;
    message: string;
    actionUrl: string;
    now: Date;
  }): Promise<boolean> {
    const idempotencyKey = `reminder:${params.triggerType}:${params.workDate}:${params.userId}:IN_APP_CENTER`;
    if ((this.prisma as any).notification?.findUnique) {
      const existing = await (this.prisma as any).notification.findUnique({
        where: { idempotencyKey },
        select: { id: true },
      });
      if (existing) return false;
    }

    try {
      await (this.prisma as any).notification.create({
        data: {
          recipientUserId: params.userId,
          triggerType: params.triggerType,
          channel: NotificationChannel.IN_APP_CENTER,
          title: params.title,
          message: params.message,
          actionUrl: params.actionUrl,
          idempotencyKey,
          status: NotificationStatus.SENT,
          sentAt: params.now,
        },
      });
      return true;
    } catch (err: any) {
      if (err?.code === 'P2002') return false;
      throw err;
    }
  }
}
