import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  BlockerStatus,
  CanonicalRole,
  CommitmentOutcome,
  NotificationChannel,
  NotificationStatus,
  PointLedgerStatus,
  PointSourceType,
  PointTargetTier,
  PolicyCategory,
  SlaClockMode,
  UserStatus,
  WorkWeight,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { PolicyService } from '../../policy/services/policy.service';
import {
  CANONICAL_POLICY_FALLBACKS,
  PointSystemPolicyConfig,
} from '../../policy/policy.constants';
import { OperatingHoursCalculator } from '../../daily/services/operating-hours.calculator';
import { StorageService } from '../../common/storage/storage.service';
import { SystemJobLockService } from '../../common/concurrency/system-job-lock.service';
import { resolveDefaultPointTargetTier } from '../../organization/utils/point-target-tier.util';
import { PointTargetCalculatorService } from './point-target-calculator.service';
import { PointLedgerEngineService } from './point-ledger-engine.service';

function toIsoDateInJakarta(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function toIsoDate(d: Date | string): string {
  return (d instanceof Date ? d : new Date(d)).toISOString().split('T')[0];
}

function isWeekendDateStr(dateStr: string): boolean {
  const mid = new Date(`${dateStr}T12:00:00+07:00`);
  const day = mid.getUTCDay();
  return day === 0 || day === 6;
}

function shiftCalendarDateStr(dateStr: string, deltaDays: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().split('T')[0];
}

function getPreviousPeriodMonth(currentMonth: string): string {
  const [yStr, mStr] = currentMonth.split('-');
  let year = Number(yStr);
  let month = Number(mStr) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

function getLastDateOfMonthStr(periodMonth: string): string {
  const [yStr, mStr] = periodMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

function getJakartaTimeHHmm(d: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const h = parts.find((p) => p.type === 'hour')?.value || '00';
  const m = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${h === '24' ? '00' : h}:${m}`;
}

export interface DailyPointSchedulerSummary {
  runDate: string;
  blockersAutoReleased: number;
  noSubmissionEvaluated: number;
  blockerSlaPenalized: number;
  internalPausePenalized: number;
  reviewRemindersD2Sent: number;
  reviewEscalationsD4Sent: number;
  monthlyClosingAction: 'NOT_DUE' | 'ALREADY_LOCKED' | 'HELD_PENDING_ITEMS' | 'LOCKED' | 'BEFORE_EFFECTIVE_DATE';
  monthlyClosingPeriod: string;
  monthlyClosingUsersLocked: number;
  aiEvaluationsPurged: number;
  orphanEvidencesPurged: number;
}

const POINT_DAILY_JOB_NAME = 'point_daily_maintenance';

@Injectable()
export class PointDailySchedulerService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PointDailySchedulerService.name);
  private isRunning = false;
  private startupCatchUpTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly policyService: PolicyService,
    private readonly targetCalculator: PointTargetCalculatorService,
    private readonly pointLedgerEngine: PointLedgerEngineService,
    @Optional() private readonly operatingHoursCalculator?: OperatingHoursCalculator,
    @Optional() private readonly storageService?: StorageService,
    @Optional() private readonly jobLockService?: SystemJobLockService,
  ) {}

  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST)) {
      return;
    }
    this.startupCatchUpTimer = setTimeout(() => {
      this.runStartupCatchUpIfMissed().catch((err: any) => {
        this.logger.warn(
          `Pengecekan pemulihan jadwal harian (startup catch-up) gagal: ${err?.message || err}`,
        );
      });
    }, 10_000);
    this.startupCatchUpTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.startupCatchUpTimer) {
      clearTimeout(this.startupCatchUpTimer);
      this.startupCatchUpTimer = null;
    }
  }

  /**
   * Pemulihan otomatis saat server menyala (startup catch-up):
   * Jika server sempat mati/tidur melewati 00:15 WIB dan jadwal hari ini belum pernah sukses berjalan,
   * jalankan 1 kali secara idempoten melalui pengunci atomik.
   */
  async runStartupCatchUpIfMissed(nowOverride?: Date): Promise<{
    executed: boolean;
    reason: string;
    summary?: DailyPointSchedulerSummary;
  }> {
    const now = nowOverride || this.clockService.now();
    const hhmm = getJakartaTimeHHmm(now);
    if (hhmm < '00:15') {
      return { executed: false, reason: 'BEFORE_0015_WIB' };
    }

    const todayStr = toIsoDateInJakarta(now);
    if (this.jobLockService) {
      const alreadyRan = await this.jobLockService.hasSucceededOnDate(
        POINT_DAILY_JOB_NAME,
        todayStr,
      );
      if (alreadyRan) {
        return { executed: false, reason: 'ALREADY_SUCCEEDED_TODAY' };
      }
    }

    const summary = await this.executeLockedMaintenance(nowOverride);
    if (!summary) {
      return { executed: false, reason: 'LOCK_HELD_BY_ANOTHER_INSTANCE' };
    }
    this.logger.log(
      `Pemulihan jadwal harian (startup catch-up ${summary.runDate}) selesai otomatis.`,
    );
    return { executed: true, reason: 'CATCH_UP_COMPLETED', summary };
  }

  private async executeLockedMaintenance(
    nowOverride?: Date,
  ): Promise<DailyPointSchedulerSummary | null> {
    if (this.isRunning) {
      return null;
    }
    this.isRunning = true;
    try {
      const runCore = async () => {
        const summary = await this.runDailyMaintenanceJob(nowOverride);
        if (this.jobLockService) {
          await this.jobLockService.recordDailySuccess(
            POINT_DAILY_JOB_NAME,
            summary.runDate,
            summary,
          );
        }
        return summary;
      };

      if (this.jobLockService) {
        const leased = await this.jobLockService.withJobLease(
          POINT_DAILY_JOB_NAME,
          900,
          runCore,
        );
        return leased.acquired ? leased.result || null : null;
      }
      return await runCore();
    } finally {
      this.isRunning = false;
    }
  }

  private getOperatingCalc(): OperatingHoursCalculator {
    return this.operatingHoursCalculator || new OperatingHoursCalculator();
  }

  /**
   * Penjadwal harian otomatis pukul 00:15 WIB setiap hari.
   * Menonaktifkan eksekusi otomatis saat berjalan di environment unit test.
   */
  @Cron('15 0 * * *', { timeZone: 'Asia/Jakarta' })
  async handleMidnightMaintenanceCron(): Promise<void> {
    if (process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST)) {
      return;
    }
    try {
      const summary = await this.executeLockedMaintenance();
      if (!summary) return;
      this.logger.log(
        `Pemeliharaan harian Sistem Poin (${summary.runDate}) selesai: ` +
          `blockerAuto=${summary.blockersAutoReleased}, noSub=${summary.noSubmissionEvaluated}, ` +
          `slaBreach=${summary.blockerSlaPenalized}, pauseOverdue=${summary.internalPausePenalized}, ` +
          `remD2=${summary.reviewRemindersD2Sent}, escD4=${summary.reviewEscalationsD4Sent}, ` +
          `closing=${summary.monthlyClosingAction}(${summary.monthlyClosingPeriod}:${summary.monthlyClosingUsersLocked}), ` +
          `aiPurged=${summary.aiEvaluationsPurged}, orphanFilesPurged=${summary.orphanEvidencesPurged}.`,
      );
    } catch (error: any) {
      this.logger.error(
        `Pemeliharaan harian Sistem Poin gagal: ${error?.message || String(error)}`,
        error?.stack,
      );
    }
  }

  /**
   * Titik eksekusi utama penjadwal harian 00:15 WIB (deterministik & idempoten).
   */
  async runDailyMaintenanceJob(nowOverride?: Date): Promise<DailyPointSchedulerSummary> {
    const now = nowOverride || this.clockService.now();
    const todayStr = toIsoDateInJakarta(now);
    const pointCfg = await this.targetCalculator.resolvePointPolicy(now);

    const holidays = (this.prisma as any).companyHoliday?.findMany
      ? await (this.prisma as any).companyHoliday.findMany({
          select: { holidayDate: true },
        })
      : [];
    const holidaySet = new Set<string>(
      (holidays || []).map((h: any) => toIsoDate(new Date(h.holidayDate))),
    );

    const blockersAutoReleased = await this.releaseMatureBlockerPicPoints(
      todayStr,
      holidaySet,
      pointCfg,
    );

    const noSubmissionEvaluated = await this.detectYesterdayNoSubmissions(
      todayStr,
      holidaySet,
      pointCfg,
    );

    const { blockerSlaPenalized, internalPausePenalized } =
      await this.evaluateBlockerSlaAndPausePenalties(now, holidaySet);

    const { reviewRemindersD2Sent, reviewEscalationsD4Sent } =
      await this.sendPendingReviewRemindersAndEscalations(now, todayStr, holidaySet);

    const closingRes = await this.evaluateAndLockPreviousMonthClosing(
      now,
      todayStr,
      holidaySet,
      pointCfg,
    );

    // Fase 4: Retensi log evaluasi AI maksimal 90 hari (pembersihan otomatis di cron 00:15 WIB)
    let aiEvaluationsPurged = 0;
    if ((this.prisma as any).aiWeightEvaluation?.deleteMany) {
      try {
        const cutoff90Days = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        const delRes = await (this.prisma as any).aiWeightEvaluation.deleteMany({
          where: { createdAt: { lt: cutoff90Days } },
        });
        aiEvaluationsPurged = Number(delRes?.count || 0);
      } catch (err: any) {
        this.logger.warn(
          `Pembersihan log evaluasi AI >90 hari dilewati: ${err?.message || String(err)}`,
        );
      }
    }

    // Fase 5 (L-03): Pembersihan berkas bukti draf yatim (>24 jam tidak tertaut ke komitmen/tugas tambahan/lembur)
    let orphanEvidencesPurged = 0;
    if ((this.prisma as any).workEvidence?.findMany && (this.prisma as any).workEvidence?.deleteMany) {
      try {
        const cutoff24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const orphanRows = await (this.prisma as any).workEvidence.findMany({
          where: {
            commitmentId: null,
            additionalWorkId: null,
            overtimeReportId: null,
            createdAt: { lt: cutoff24Hours },
          },
          select: {
            id: true,
            storageProvider: true,
            storageKey: true,
          },
          take: 200,
        });
        if (Array.isArray(orphanRows) && orphanRows.length > 0) {
          for (const row of orphanRows) {
            if (row.storageKey && row.storageProvider && this.storageService) {
              await this.storageService.deleteWorkEvidence({
                provider: row.storageProvider,
                key: row.storageKey,
              });
            }
          }
          const delOrphans = await (this.prisma as any).workEvidence.deleteMany({
            where: { id: { in: orphanRows.map((r: any) => r.id) } },
          });
          orphanEvidencesPurged = Number(delOrphans?.count || orphanRows.length);
        }
      } catch (err: any) {
        this.logger.warn(
          `Pembersihan berkas draf yatim >24 jam dilewati: ${err?.message || String(err)}`,
        );
      }
    }

    // Fase 6: Retensi log pengiriman saluran luar (EMAIL/TELEGRAM) maksimal 90 hari & token tautan Telegram >7 hari
    if ((this.prisma as any).notification?.deleteMany) {
      try {
        const cutoff90Days = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        await (this.prisma as any).notification.deleteMany({
          where: {
            channel: { in: [NotificationChannel.EMAIL, NotificationChannel.TELEGRAM] },
            createdAt: { lt: cutoff90Days },
          },
        });
      } catch (err: any) {
        this.logger.warn(
          `Pembersihan log notifikasi luar >90 hari dilewati: ${err?.message || String(err)}`,
        );
      }
    }
    if ((this.prisma as any).telegramLinkToken?.deleteMany) {
      try {
        const cutoff7Days = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        await (this.prisma as any).telegramLinkToken.deleteMany({
          where: { expiresAt: { lt: cutoff7Days } },
        });
      } catch (err: any) {
        this.logger.warn(
          `Pembersihan token tautan Telegram kedaluwarsa dilewati: ${err?.message || String(err)}`,
        );
      }
    }

    return {
      runDate: todayStr,
      blockersAutoReleased,
      noSubmissionEvaluated,
      blockerSlaPenalized,
      internalPausePenalized,
      reviewRemindersD2Sent,
      reviewEscalationsD4Sent,
      monthlyClosingAction: closingRes.action,
      monthlyClosingPeriod: closingRes.periodMonth,
      monthlyClosingUsersLocked: closingRes.usersLocked,
      aiEvaluationsPurged,
      orphanEvidencesPurged,
    };
  }

  /**
   * 1. Cairkan poin PIC Blocker otomatis setelah melewati batas hari kerja (bawaan: 2 hari kerja)
   * untuk tiket berstatus RESOLVED atau ACCEPTED_RISK bila Pelapor tidak klik Kembalikan Tiket.
   */
  async releaseMatureBlockerPicPoints(
    todayStr: string,
    holidaySet: Set<string>,
    pointCfg: PointSystemPolicyConfig,
  ): Promise<number> {
    if (!(this.prisma as any).blockerTicket?.findMany) return 0;

    const autoApproveWorkdays = Math.max(
      1,
      Number(pointCfg.blockerAutoApproveWorkdays ?? 2),
    );

    const candidates = await (this.prisma as any).blockerTicket.findMany({
      where: {
        status: { in: [BlockerStatus.RESOLVED, BlockerStatus.ACCEPTED_RISK] },
        resolvedAt: { not: null },
      },
      select: {
        id: true,
        resolvedAt: true,
      },
    });

    let released = 0;
    for (const ticket of candidates || []) {
      if (!ticket.resolvedAt) continue;
      const resolvedDateStr = toIsoDateInJakarta(new Date(ticket.resolvedAt));
      const workdaysElapsed = this.targetCalculator.countWorkdaysAfter(
        resolvedDateStr,
        todayStr,
        holidaySet,
      );
      if (workdaysElapsed < autoApproveWorkdays) continue;

      const res: any = await this.pointLedgerEngine.awardBlockerPicPoints(
        ticket.id,
        'AUTO_2_WORKDAYS',
        null,
      );
      if (
        res &&
        !res.skippedSelfTicket &&
        !res.skippedClosedByPeerSupport &&
        !res.skippedBeforeEffectiveDate
      ) {
        released += 1;
      }
    }

    return released;
  }

  /**
   * 2. Deteksi Tidak Lapor (No Submission) untuk hari kemarin (hari kerja normal non-libur).
   * - Seharian tidak mengisi pagi maupun sore = FULL_DAY (-10 mulai kejadian ke-2)
   * - Mengisi pagi/additional tanpa sore, atau lupa pagi tapi mengisi sore (Decision #7) = ONE_SESSION (-5 mulai kejadian ke-2)
   * - Kejadian ke-1 bulan tersebut = 0 poin (pengingat)
   * - 0 Komitmen disetujui = 0; 0 Komitmen ditolak pelanggaran = sudah diproses saat review atasan.
   */
  async detectYesterdayNoSubmissions(
    todayStr: string,
    holidaySet: Set<string>,
    pointCfg: PointSystemPolicyConfig,
  ): Promise<number> {
    const yesterdayStr = shiftCalendarDateStr(todayStr, -1);
    if (this.pointLedgerEngine.isBeforeEffectiveStartDate(yesterdayStr, pointCfg)) {
      return 0;
    }
    if (isWeekendDateStr(yesterdayStr) || holidaySet.has(yesterdayStr)) {
      return 0;
    }

    if (!(this.prisma as any).user?.findMany) return 0;
    const yesterdayDate = new Date(yesterdayStr);

    const activeUsers = await (this.prisma as any).user.findMany({
      where: { status: UserStatus.ACTIVE },
      select: {
        id: true,
        orgAssignments: {
          where: {
            effectiveDate: { lte: yesterdayDate },
            OR: [{ endDate: null }, { endDate: { gte: yesterdayDate } }],
          },
          orderBy: { effectiveDate: 'desc' },
          take: 1,
          select: {
            role: true,
            employmentStatus: true,
            jobTitle: true,
          },
        },
      },
    });

    if (!activeUsers || activeUsers.length === 0) return 0;

    const existingRecords = (this.prisma as any).dailyAccountabilityRecord?.findMany
      ? await (this.prisma as any).dailyAccountabilityRecord.findMany({
          where: { workDate: yesterdayDate },
          select: {
            id: true,
            userId: true,
            morningSubmittedAt: true,
            eodSubmittedAt: true,
            zeroCommitmentReviewStatus: true,
            additionalWorks: { select: { id: true } },
          },
        })
      : [];
    const recordByUserId = new Map<string, any>();
    for (const r of existingRecords || []) {
      recordByUserId.set(r.userId, r);
    }

    const existingNoSubEntries = (this.prisma as any).pointLedgerEntry?.findMany
      ? await (this.prisma as any).pointLedgerEntry.findMany({
          where: {
            workDate: yesterdayDate,
            sourceType: PointSourceType.PENALTY_NOSUB,
            status: PointLedgerStatus.APPROVED,
          },
          select: { userId: true },
        })
      : [];
    const alreadyPenalizedUsers = new Set<string>(
      (existingNoSubEntries || []).map((e: any) => e.userId),
    );

    let evaluated = 0;
    for (const u of activeUsers) {
      const activeOrg = u.orgAssignments?.[0];
      if (!activeOrg) continue; // belum aktif bergabung pada tanggal tersebut
      const tier = resolveDefaultPointTargetTier(
        activeOrg.role,
        activeOrg.employmentStatus,
        activeOrg.jobTitle,
      );
      if (tier === PointTargetTier.EXEMPT) continue;
      if (alreadyPenalizedUsers.has(u.id)) continue;

      const rec = recordByUserId.get(u.id);
      if (!rec) {
        const res: any = await this.pointLedgerEngine.recordNoSubmissionPenalty({
          userId: u.id,
          workDateStr: yesterdayStr,
          dailyRecordId: null,
          scope: 'FULL_DAY',
        });
        if (res && !res.skippedBeforeEffectiveDate && !res.skippedNonWorkday && !res.skippedLeaveOrExemption && !res.skippedExemptTier) {
          evaluated += 1;
        }
        continue;
      }

      const additionalCount = Array.isArray(rec.additionalWorks)
        ? rec.additionalWorks.length
        : 0;

      // 0 Komitmen disetujui atasan tanpa tugas tambahan = sah, tidak kena penalti
      if (rec.zeroCommitmentReviewStatus === 'APPROVED' && additionalCount === 0) {
        continue;
      }

      // 0 Komitmen ditolak sebagai pelanggaran sudah diproses saat keputusan atasan
      if (rec.zeroCommitmentReviewStatus === 'REJECTED_VIOLATION') {
        continue;
      }

      const hasMorning = Boolean(rec.morningSubmittedAt);
      const hasEod = Boolean(rec.eodSubmittedAt);

      if (!hasMorning && additionalCount === 0 && !hasEod) {
        const res: any = await this.pointLedgerEngine.recordNoSubmissionPenalty({
          userId: u.id,
          workDateStr: yesterdayStr,
          dailyRecordId: rec.id,
          scope: 'FULL_DAY',
        });
        if (res && !res.skippedBeforeEffectiveDate && !res.skippedNonWorkday && !res.skippedLeaveOrExemption && !res.skippedExemptTier) {
          evaluated += 1;
        }
      } else if ((hasMorning || additionalCount > 0) && !hasEod) {
        const res: any = await this.pointLedgerEngine.recordNoSubmissionPenalty({
          userId: u.id,
          workDateStr: yesterdayStr,
          dailyRecordId: rec.id,
          scope: 'ONE_SESSION',
          note: `Tidak mengisi Evaluasi Sore pada hari kerja ${yesterdayStr}.`,
        });
        if (res && !res.skippedBeforeEffectiveDate && !res.skippedNonWorkday && !res.skippedLeaveOrExemption && !res.skippedExemptTier) {
          evaluated += 1;
        }
      } else if (!hasMorning && hasEod) {
        // Decision #7: tidak mengisi Komitmen Pagi tapi mengisi Evaluasi Sore -> 1 sesi Tidak Lapor
        const res: any = await this.pointLedgerEngine.recordNoSubmissionPenalty({
          userId: u.id,
          workDateStr: yesterdayStr,
          dailyRecordId: rec.id,
          scope: 'ONE_SESSION',
          note: `Tidak mengisi Komitmen Pagi pada hari kerja ${yesterdayStr} (Decision #7).`,
        });
        if (res && !res.skippedBeforeEffectiveDate && !res.skippedNonWorkday && !res.skippedLeaveOrExemption && !res.skippedExemptTier) {
          evaluated += 1;
        }
      }
    }

    return evaluated;
  }

  /**
   * 3. Pindai seluruh Blocker aktif (termasuk yang sudah mencapai autoEscalationLevel = 2)
   * untuk memastikan pengurangan keterlambatan SLA (1x/tiket) & Jeda Internal > 24 jam kerja tidak terlewat.
   */
  async evaluateBlockerSlaAndPausePenalties(
    now: Date,
    holidaySet: Set<string>,
  ): Promise<{ blockerSlaPenalized: number; internalPausePenalized: number }> {
    let blockerSlaPenalized = 0;

    if ((this.prisma as any).blockerTicket?.findMany) {
      const slaPolicy = await this.policyService
        .getActivePolicy(PolicyCategory.BLOCKER_SLA, now)
        .catch(() => ({
          configurationValues: CANONICAL_POLICY_FALLBACKS[PolicyCategory.BLOCKER_SLA],
        }));
      const slaCfg = {
        ...CANONICAL_POLICY_FALLBACKS[PolicyCategory.BLOCKER_SLA],
        ...(slaPolicy?.configurationValues || {}),
      };

      const activeBlockers = await (this.prisma as any).blockerTicket.findMany({
        where: {
          status: {
            in: [
              BlockerStatus.OPEN,
              BlockerStatus.ACKNOWLEDGED,
              BlockerStatus.IN_PROGRESS,
            ],
          },
          isPaused: false,
        },
        include: {
          pauseLogs: true,
        },
      });

      for (const ticket of activeBlockers || []) {
        if (!ticket.assignedOwnerId) continue;
        const targetMinutes = Number(
          (slaCfg.severityMinutes as any)?.[ticket.severity] ?? 240,
        );
        const targetSec = targetMinutes * 60;
        const clockMode = ticket.slaClockMode || SlaClockMode.BUSINESS_HOURS;
        const elapsedSec = this.getOperatingCalc().calculateActiveElapsedSeconds(
          new Date(ticket.raisedAt || ticket.createdAt),
          now,
          clockMode,
          ticket.pauseLogs || [],
          holidaySet,
          slaCfg,
        );
        if (elapsedSec > targetSec) {
          const res: any = await this.pointLedgerEngine.recordBlockerSlaBreachPenalty(
            ticket,
            now,
          );
          if (res && res.id) {
            blockerSlaPenalized += 1;
          }
        }
      }
    }

    const internalPausePenalized =
      await this.pointLedgerEngine.evaluateOverdueInternalPauses(now);

    return { blockerSlaPenalized, internalPausePenalized };
  }

  /**
   * 4. Pengingat & Eskalasi Antrean Pemeriksaan Poin Tertunda (K-06):
   * - Hari Kerja ke-2 belum diperiksa -> pengingat ke atasan peninjau (hormati DEC-014 cuti -> Reviewer Sementara)
   * - Hari Kerja ke-4 belum diperiksa -> eskalasi ke Head Divisi & HRGA.
   */
  async sendPendingReviewRemindersAndEscalations(
    now: Date,
    todayStr: string,
    holidaySet: Set<string>,
  ): Promise<{ reviewRemindersD2Sent: number; reviewEscalationsD4Sent: number }> {
    if (!(this.prisma as any).pointLedgerEntry?.findMany) {
      return { reviewRemindersD2Sent: 0, reviewEscalationsD4Sent: 0 };
    }

    const pendingEntries = await (this.prisma as any).pointLedgerEntry.findMany({
      where: {
        status: PointLedgerStatus.PENDING_MANAGER_REVIEW,
      },
      include: {
        user: { select: { id: true, fullName: true } },
      },
      orderBy: { workDate: 'asc' },
    });

    if (!pendingEntries || pendingEntries.length === 0) {
      return { reviewRemindersD2Sent: 0, reviewEscalationsD4Sent: 0 };
    }

    // Kelompokkan per (employeeUserId, workDateStr) agar notifikasi tetap ringkas (K-01)
    const grouped = new Map<
      string,
      {
        userId: string;
        employeeName: string;
        workDateStr: string;
        workDate: Date;
        count: number;
        sampleEntryId: string;
      }
    >();

    for (const entry of pendingEntries) {
      const workDateStr = toIsoDate(entry.workDate);
      const key = `${entry.userId}|${workDateStr}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        grouped.set(key, {
          userId: entry.userId,
          employeeName: entry.user?.fullName || 'Anggota Tim',
          workDateStr,
          workDate: new Date(workDateStr),
          count: 1,
          sampleEntryId: entry.id,
        });
      }
    }

    let reviewRemindersD2Sent = 0;
    let reviewEscalationsD4Sent = 0;

    // Cache daftar user HRGA aktif bila terjadi eskalasi Hari Kerja ke-4
    let hrgaUserIds: string[] | null = null;
    const getHrgaUserIds = async (): Promise<string[]> => {
      if (hrgaUserIds !== null) return hrgaUserIds;
      if (!(this.prisma as any).organizationalAssignment?.findMany) {
        hrgaUserIds = [];
        return hrgaUserIds;
      }
      const rows = await (this.prisma as any).organizationalAssignment.findMany({
        where: {
          role: CanonicalRole.HRGA,
          effectiveDate: { lte: now },
          OR: [{ endDate: null }, { endDate: { gte: now } }],
          user: { status: UserStatus.ACTIVE },
        },
        select: { userId: true },
      });
      hrgaUserIds = Array.from(new Set((rows || []).map((r: any) => r.userId)));
      return hrgaUserIds;
    };

    for (const group of grouped.values()) {
      const workdaysElapsed = this.targetCalculator.countWorkdaysAfter(
        group.workDateStr,
        todayStr,
        holidaySet,
      );
      if (workdaysElapsed < 2) continue;

      if (workdaysElapsed >= 4) {
        const recipients = new Set<string>(await getHrgaUserIds());
        // Tambahkan Head Divisi karyawan
        if ((this.prisma as any).organizationalAssignment?.findFirst) {
          const empOrg = await (this.prisma as any).organizationalAssignment.findFirst({
            where: {
              userId: group.userId,
              effectiveDate: { lte: group.workDate },
              OR: [{ endDate: null }, { endDate: { gte: group.workDate } }],
            },
            orderBy: { effectiveDate: 'desc' },
            select: { function: true },
          });
          if (empOrg?.function && (this.prisma as any).organizationalAssignment?.findMany) {
            const heads = await (this.prisma as any).organizationalAssignment.findMany({
              where: {
                function: empOrg.function,
                role: CanonicalRole.HEAD,
                effectiveDate: { lte: now },
                OR: [{ endDate: null }, { endDate: { gte: now } }],
                user: { status: UserStatus.ACTIVE },
              },
              select: { userId: true },
            });
            for (const h of heads || []) {
              if (h.userId && h.userId !== group.userId) recipients.add(h.userId);
            }
          }
        }

        for (const recipientUserId of recipients) {
          const sent = await this.createNotificationOnce({
            recipientUserId,
            triggerType: 'POINT_REVIEW_ESCALATED_D4',
            relatedEntityType: 'point_ledger_entries',
            relatedEntityId: group.sampleEntryId,
            title: `Eskalasi Pemeriksaan Poin Tertunda (${workdaysElapsed} Hari Kerja): ${group.employeeName}`,
            message: `${group.count} item poin milik ${group.employeeName} (tanggal kerja ${group.workDateStr}) belum diperiksa selama ${workdaysElapsed} hari kerja. Mohon ditindaklanjuti sebelum Tutup Buku akhir bulan.`,
            actionUrl: '/points/reviews',
            now,
          });
          if (sent) reviewEscalationsD4Sent += 1;
        }
      } else {
        const recipients = await this.pointLedgerEngine.resolvePointReviewerUserIds(
          group.userId,
          now,
        );
        for (const recipientUserId of recipients) {
          const sent = await this.createNotificationOnce({
            recipientUserId,
            triggerType: 'POINT_REVIEW_REMINDER_D2',
            relatedEntityType: 'point_ledger_entries',
            relatedEntityId: group.sampleEntryId,
            title: `Pengingat Pemeriksaan Poin (${workdaysElapsed} Hari Kerja): ${group.employeeName}`,
            message: `Terdapat ${group.count} item poin milik ${group.employeeName} (tanggal kerja ${group.workDateStr}) yang masih menunggu persetujuan di halaman Pemeriksaan Poin Tim.`,
            actionUrl: '/points/reviews',
            now,
          });
          if (sent) reviewRemindersD2Sent += 1;
        }
      }
    }

    return { reviewRemindersD2Sent, reviewEscalationsD4Sent };
  }

  /**
   * 5. Evaluasi & Kunci Tutup Buku Bulan Sebelumnya pada Hari Kerja ke-3 bulan berjalan (K-06 & Bagian 2.C).
   * - Jika masih ada item PENDING_MANAGER_REVIEW atau PENDING_DIRECTOR_APPROVAL di bulan tersebut:
   *   TAHAN penguncian dan kirim notifikasi peringatan ke Head Divisi & Direktur.
   * - Jika seluruh item sudah selesai (0 tertunda): kunci permanen ke tabel `monthly_point_closings`.
   */
  async evaluateAndLockPreviousMonthClosing(
    now: Date,
    todayStr: string,
    holidaySet: Set<string>,
    pointCfg: PointSystemPolicyConfig,
  ): Promise<{
    action: DailyPointSchedulerSummary['monthlyClosingAction'];
    periodMonth: string;
    usersLocked: number;
  }> {
    const currentMonth = todayStr.slice(0, 7);
    const prevMonth = getPreviousPeriodMonth(currentMonth);

    // Jangan menutup bulan yang seluruh tanggalnya berada sebelum pointsEffectiveStartDate
    const prevMonthLastDate = getLastDateOfMonthStr(prevMonth);
    if (this.pointLedgerEngine.isBeforeEffectiveStartDate(prevMonthLastDate, pointCfg)) {
      return { action: 'BEFORE_EFFECTIVE_DATE', periodMonth: prevMonth, usersLocked: 0 };
    }

    const closingWorkdayN = Math.max(1, Number(pointCfg.monthlyClosingWorkday ?? 3));
    const closingDateStr = this.targetCalculator.getNthWorkdayOfMonth(
      currentMonth,
      closingWorkdayN,
      holidaySet,
    );
    if (todayStr < closingDateStr) {
      return { action: 'NOT_DUE', periodMonth: prevMonth, usersLocked: 0 };
    }

    if ((this.prisma as any).monthlyPointClosing?.count) {
      const alreadyCount = await (this.prisma as any).monthlyPointClosing.count({
        where: { periodMonth: prevMonth },
      });
      if (alreadyCount > 0) {
        return { action: 'ALREADY_LOCKED', periodMonth: prevMonth, usersLocked: 0 };
      }
    }

    // K-06: Cek apakah masih ada item tertunda di prevMonth
    const pendingCount = (this.prisma as any).pointLedgerEntry?.count
      ? await (this.prisma as any).pointLedgerEntry.count({
          where: {
            periodMonth: prevMonth,
            status: {
              in: [
                PointLedgerStatus.PENDING_MANAGER_REVIEW,
                PointLedgerStatus.PENDING_DIRECTOR_APPROVAL,
              ],
            },
          },
        })
      : 0;

    if (pendingCount > 0) {
      await this.notifyMonthlyClosingHeld(prevMonth, pendingCount, todayStr, now);
      return { action: 'HELD_PENDING_ITEMS', periodMonth: prevMonth, usersLocked: 0 };
    }

    const lockedResult = await this.lockMonthlyPointPeriod(prevMonth, null, pointCfg, now);
    return {
      action: 'LOCKED',
      periodMonth: prevMonth,
      usersLocked: lockedResult.usersLocked,
    };
  }

  /**
   * Mengunci permanen ringkasan poin bulanan seluruh karyawan aktif ke `monthly_point_closings`.
   * Dapat dipanggil otomatis oleh penjadwal 00:15 WIB maupun manual oleh HRGA/Direktur pada Fase 3.6.
   */
  async lockMonthlyPointPeriod(
    periodMonth: string,
    actorUserId: string | null,
    pointCfgOverride?: PointSystemPolicyConfig,
    nowOverride?: Date,
  ): Promise<{ periodMonth: string; usersLocked: number }> {
    const now = nowOverride || this.clockService.now();
    const pointCfg =
      pointCfgOverride || (await this.targetCalculator.resolvePointPolicy(now));

    const firstDate = new Date(`${periodMonth}-01`);
    const lastDate = new Date(getLastDateOfMonthStr(periodMonth));

    // Kumpulkan seluruh user yang aktif pada periode bulan tersebut
    const userIds = new Set<string>();
    if ((this.prisma as any).organizationalAssignment?.findMany) {
      const assignments = await (this.prisma as any).organizationalAssignment.findMany({
        where: {
          effectiveDate: { lte: lastDate },
          OR: [{ endDate: null }, { endDate: { gte: firstDate } }],
        },
        select: { userId: true },
      });
      for (const a of assignments || []) {
        if (a?.userId) userIds.add(a.userId);
      }
    }

    if (userIds.size === 0 || !(this.prisma as any).monthlyPointClosing?.upsert) {
      return { periodMonth, usersLocked: 0 };
    }

    let usersLocked = 0;

    for (const userId of userIds) {
      const target = await this.targetCalculator.calculateMonthlyTarget(
        userId,
        periodMonth,
        pointCfg,
      );

      const entries = (this.prisma as any).pointLedgerEntry?.findMany
        ? await (this.prisma as any).pointLedgerEntry.findMany({
            where: {
              userId,
              periodMonth,
              status: PointLedgerStatus.APPROVED,
            },
            select: { pointsDelta: true },
          })
        : [];

      let grossPositivePoints = 0;
      let totalPenaltyPoints = 0;
      for (const e of entries || []) {
        const d = Number(e.pointsDelta || 0);
        if (d > 0) grossPositivePoints += d;
        else if (d < 0) totalPenaltyPoints += Math.abs(d);
      }
      const netPoints = grossPositivePoints - totalPenaltyPoints;
      const achievementPercent = this.targetCalculator.calculateAchievementPercent(
        netPoints,
        target.monthlyTargetPoints,
        target.isExempt,
      );
      const performanceCategory = this.targetCalculator.classifyPerformanceCategory(
        achievementPercent,
        target.isExempt,
      );

      const weightDistribution = await this.computeMonthlyWeightDistribution(
        userId,
        firstDate,
        lastDate,
      );

      await (this.prisma as any).monthlyPointClosing.upsert({
        where: {
          periodMonth_userId: { periodMonth, userId },
        },
        update: {
          targetTierSummary: target.targetTierSummary,
          activeWorkdays: target.activeWorkdays,
          monthlyTargetPoints: target.monthlyTargetPoints,
          isExempt: target.isExempt,
          grossPositivePoints,
          totalPenaltyPoints,
          netPoints,
          achievementPercent,
          performanceCategory,
          weightDistribution,
          lockedAt: now,
          lockedByUserId: actorUserId,
        },
        create: {
          periodMonth,
          userId,
          targetTierSummary: target.targetTierSummary,
          activeWorkdays: target.activeWorkdays,
          monthlyTargetPoints: target.monthlyTargetPoints,
          isExempt: target.isExempt,
          grossPositivePoints,
          totalPenaltyPoints,
          netPoints,
          achievementPercent,
          performanceCategory,
          weightDistribution,
          lockedAt: now,
          lockedByUserId: actorUserId,
        },
      });
      usersLocked += 1;
    }

    return { periodMonth, usersLocked };
  }

  private async computeMonthlyWeightDistribution(
    userId: string,
    firstDate: Date,
    lastDate: Date,
  ): Promise<Record<WorkWeight, number>> {
    const dist: Record<WorkWeight, number> = {
      [WorkWeight.LOW]: 0,
      [WorkWeight.MEDIUM]: 0,
      [WorkWeight.HIGH]: 0,
      [WorkWeight.VERY_HIGH]: 0,
    };

    const validOutcomes = [
      CommitmentOutcome.COMPLETED,
      CommitmentOutcome.PARTIALLY_COMPLETED,
    ];

    if ((this.prisma as any).commitment?.findMany) {
      const commitments = await (this.prisma as any).commitment.findMany({
        where: {
          outcome: { in: validOutcomes },
          dailyRecord: {
            userId,
            workDate: { gte: firstDate, lte: lastDate },
          },
        },
        select: { weight: true, approvedWeight: true },
      });
      for (const c of commitments || []) {
        const w = (c.approvedWeight || c.weight || WorkWeight.MEDIUM) as WorkWeight;
        if (dist[w] !== undefined) dist[w] += 1;
      }
    }

    if ((this.prisma as any).additionalWork?.findMany) {
      const aws = await (this.prisma as any).additionalWork.findMany({
        where: {
          outcome: { in: validOutcomes },
          dailyRecord: {
            userId,
            workDate: { gte: firstDate, lte: lastDate },
          },
        },
        select: { weight: true, approvedWeight: true },
      });
      for (const aw of aws || []) {
        const w = (aw.approvedWeight || aw.weight || WorkWeight.MEDIUM) as WorkWeight;
        if (dist[w] !== undefined) dist[w] += 1;
      }
    }

    return dist;
  }

  private async notifyMonthlyClosingHeld(
    periodMonth: string,
    pendingCount: number,
    todayStr: string,
    now: Date,
  ): Promise<void> {
    if (
      !(this.prisma as any).organizationalAssignment?.findMany ||
      !(this.prisma as any).notification?.create
    ) {
      return;
    }
    const leaders = await (this.prisma as any).organizationalAssignment.findMany({
      where: {
        role: { in: [CanonicalRole.HEAD, CanonicalRole.CEO_MANAGEMENT] },
        effectiveDate: { lte: now },
        OR: [{ endDate: null }, { endDate: { gte: now } }],
        user: { status: UserStatus.ACTIVE },
      },
      select: { userId: true },
    });
    const recipientIds = Array.from(
      new Set((leaders || []).map((l: any) => l.userId).filter(Boolean)),
    ) as string[];

    const dayStart = new Date(`${todayStr}T00:00:00+07:00`);
    for (const recipientUserId of recipientIds) {
      try {
        if ((this.prisma as any).notification?.findFirst) {
          const alreadySentToday = await (this.prisma as any).notification.findFirst({
            where: {
              recipientUserId,
              triggerType: 'POINT_MONTHLY_CLOSING_HELD',
              createdAt: { gte: dayStart },
            },
            select: { id: true },
          });
          if (alreadySentToday) continue;
        }
        await (this.prisma as any).notification.create({
          data: {
            recipientUserId,
            triggerType: 'POINT_MONTHLY_CLOSING_HELD',
            channel: NotificationChannel.IN_APP_CENTER,
            title: `Tutup Buku Poin Bulan ${periodMonth} Ditahan Sementara`,
            message: `Tutup Buku Poin periode ${periodMonth} belum dikunci karena masih terdapat ${pendingCount} item menunggu persetujuan atasan/direktur. Mohon selesaikan seluruh persetujuan di halaman Pemeriksaan Poin Tim.`,
            actionUrl: '/points/reviews',
            relatedEntityType: 'monthly_point_closings',
            relatedEntityId: null,
            status: NotificationStatus.SENT,
            sentAt: now,
          },
        });
      } catch {
        // Jangan gagalkan jadwal utama bila notifikasi bermasalah
      }
    }
  }

  private async createNotificationOnce(params: {
    recipientUserId: string;
    triggerType: string;
    relatedEntityType: string;
    relatedEntityId: string;
    title: string;
    message: string;
    actionUrl: string;
    now: Date;
  }): Promise<boolean> {
    if (!(this.prisma as any).notification?.create) return false;
    try {
      if ((this.prisma as any).notification?.findFirst) {
        const exists = await (this.prisma as any).notification.findFirst({
          where: {
            recipientUserId: params.recipientUserId,
            triggerType: params.triggerType,
            relatedEntityId: params.relatedEntityId,
          },
          select: { id: true },
        });
        if (exists) return false;
      }
      await (this.prisma as any).notification.create({
        data: {
          recipientUserId: params.recipientUserId,
          triggerType: params.triggerType,
          channel: NotificationChannel.IN_APP_CENTER,
          title: params.title.slice(0, 200),
          message: params.message,
          actionUrl: params.actionUrl,
          relatedEntityType: params.relatedEntityType,
          relatedEntityId: params.relatedEntityId,
          status: NotificationStatus.SENT,
          sentAt: params.now,
        },
      });
      return true;
    } catch {
      return false;
    }
  }
}
