import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  BlockerStatus,
  NotificationChannel,
  NotificationStatus,
  SlaClockMode,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { BlockerService, flattenInlineNotificationText, parseBlockerDescription } from './blocker.service';
import { OperatingHoursCalculator } from './operating-hours.calculator';
import { PointLedgerEngineService } from '../../points/services/point-ledger-engine.service';
import { SystemJobLockService } from '../../common/concurrency/system-job-lock.service';
import { OutboundNotificationService } from '../../notification/services/outbound-notification.service';

export interface EscalationEvaluationResult {
  evaluatedAt: string;
  checkedCount: number;
  escalatedCount: number;
  skippedOutsideHoursCount: number;
  escalatedIds: string[];
}

@Injectable()
export class BlockerEscalationWorkerService {
  private readonly logger = new Logger(BlockerEscalationWorkerService.name);
  private isRunning = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly blockerService: BlockerService,
    @Optional() private readonly operatingHoursCalculator?: OperatingHoursCalculator,
    @Optional() private readonly pointLedgerEngine?: PointLedgerEngineService,
    @Optional() private readonly jobLockService?: SystemJobLockService,
    @Optional() private readonly outboundNotificationService?: OutboundNotificationService,
  ) {}

  private getCalculator(): OperatingHoursCalculator {
    return this.operatingHoursCalculator || new OperatingHoursCalculator();
  }

  @Cron('*/5 * * * *')
  async handleScheduledEvaluation(): Promise<void> {
    if (process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST)) {
      return;
    }
    if (this.isRunning) {
      return;
    }
    this.isRunning = true;
    try {
      const execute = async () => {
        const res = await this.evaluateAndEscalateStalledBlockers();
        if (res.escalatedCount > 0) {
          this.logger.log(
            `Eskalasi otomatis SLA: ${res.escalatedCount} tiket dieskalasi dari ${res.checkedCount} tiket aktif.`,
          );
        }
      };

      if (this.jobLockService) {
        await this.jobLockService.withJobLease('blocker_escalation_5m', 240, execute);
      } else {
        await execute();
      }
    } catch (err: any) {
      this.logger.error(
        `Gagal menjalankan evaluasi eskalasi otomatis: ${err?.message || err}`,
      );
    } finally {
      this.isRunning = false;
    }
  }

  async evaluateAndEscalateStalledBlockers(
    nowOverride?: Date,
  ): Promise<EscalationEvaluationResult> {
    const now = nowOverride || this.clockService.now();
    const calc = this.getCalculator();
    const [policyCfg, holidays] = await Promise.all([
      this.blockerService.getBlockerSlaPolicyConfig(),
      this.blockerService.loadHolidaysSet(now),
    ]);

    const withinBusinessHours = calc.isWithinOperatingHours(now, holidays, policyCfg);

    const activeTickets = await (this.prisma as any).blockerTicket.findMany({
      where: {
        status: {
          in: [
            BlockerStatus.OPEN,
            BlockerStatus.ACKNOWLEDGED,
            BlockerStatus.IN_PROGRESS,
          ],
        },
        isPaused: false,
        autoEscalationLevel: { lt: 2 },
      },
      include: {
        raisedBy: { select: { id: true, fullName: true } },
        assignedOwner: { select: { id: true, fullName: true } },
        pauseLogs: { select: { pausedAt: true, resumedAt: true } },
      },
    });

    const escalatedIds: string[] = [];
    let skippedOutsideHoursCount = 0;

    for (const ticket of activeTickets || []) {
      const mode: SlaClockMode =
        ticket.slaClockMode === SlaClockMode.EMERGENCY_24_7
          ? SlaClockMode.EMERGENCY_24_7
          : SlaClockMode.BUSINESS_HOURS;

      // Di luar jam kantor / hari libur, tiket Mode Jam Kerja TIDAK PERNAH dieskalasi
      if (mode === SlaClockMode.BUSINESS_HOURS && !withinBusinessHours) {
        skippedOutsideHoursCount += 1;
        continue;
      }

      const elapsedSeconds = calc.calculateActiveElapsedSeconds(
        new Date(ticket.raisedAt),
        now,
        mode,
        Array.isArray(ticket.pauseLogs) ? ticket.pauseLogs : [],
        holidays,
        policyCfg,
      );

      // Pengurangan #3 — Blocker lewat batas waktu (1x idempoten per tiket)
      const severityTargetMinutes = Number(
        policyCfg.severityMinutes[
          ticket.severity as keyof typeof policyCfg.severityMinutes
        ] || 240,
      );
      if (this.pointLedgerEngine && elapsedSeconds > severityTargetMinutes * 60) {
        try {
          await this.pointLedgerEngine.recordBlockerSlaBreachPenalty(ticket, now);
        } catch {
          // Jangan hentikan eskalasi bila pencatatan penalti poin gagal
        }
      }

      let level1ThresholdSeconds: number;
      let level2ThresholdSeconds: number;

      if (mode === SlaClockMode.EMERGENCY_24_7) {
        const sevMinutes =
          policyCfg.severityMinutes[
            ticket.severity as keyof typeof policyCfg.severityMinutes
          ] || 120;
        level1ThresholdSeconds = Math.min(
          policyCfg.autoEscalateAfterHours * 3600,
          Math.max(1800, Math.round(sevMinutes * 0.5 * 60)),
        );
        level2ThresholdSeconds = Math.min(
          policyCfg.level2Hours * 3600,
          Math.max(3600, sevMinutes * 60),
        );
      } else {
        const autoEscSec = policyCfg.autoEscalateAfterHours * 3600;
        const l1Sec = policyCfg.level1Hours * 3600;
        level1ThresholdSeconds =
          ticket.status === BlockerStatus.OPEN ? Math.min(autoEscSec, l1Sec) : l1Sec;
        level2ThresholdSeconds = policyCfg.level2Hours * 3600;
      }

      let targetLevel = 0;
      if (elapsedSeconds >= level2ThresholdSeconds) {
        targetLevel = 2;
      } else if (elapsedSeconds >= level1ThresholdSeconds) {
        targetLevel = 1;
      }

      const currentLevel = Number(ticket.autoEscalationLevel || 0);
      if (targetLevel <= currentLevel) {
        continue;
      }

      // Kunci atomik idempoten: hanya naikkan bila DB masih < targetLevel & tidak dijeda
      const claimed = await (this.prisma as any).blockerTicket.updateMany({
        where: {
          id: ticket.id,
          isPaused: false,
          autoEscalationLevel: { lt: targetLevel },
        },
        data: {
          autoEscalationLevel: targetLevel,
          lastEscalatedAt: now,
        },
      });

      if (!claimed || Number(claimed.count || 0) === 0) {
        continue;
      }

      const level1AuthorityId =
        await this.blockerService.resolveNextEscalationAuthority(
          ticket.assignedOwnerId,
          ticket.ownerNeededType,
          ticket.projectCodeReference,
        );

      let recipientAuthorityId = level1AuthorityId;
      if (targetLevel >= 2 && level1AuthorityId) {
        const level2AuthorityId =
          await this.blockerService.resolveNextEscalationAuthority(
            level1AuthorityId,
            ticket.ownerNeededType,
            ticket.projectCodeReference,
          );
        if (level2AuthorityId) {
          recipientAuthorityId = level2AuthorityId;
        }
      }

      if ((this.prisma as any).auditLog?.create) {
        try {
          await (this.prisma as any).auditLog.create({
            data: {
              actorUserId: recipientAuthorityId || ticket.assignedOwnerId || null,
              actionCode: 'BLOCKER_AUTO_ESCALATED',
              relatedEntityType: 'blocker_tickets',
              relatedEntityId: ticket.id,
              valueBefore: {
                autoEscalationLevel: currentLevel,
                status: ticket.status,
              },
              valueAfter: {
                autoEscalationLevel: targetLevel,
                slaClockMode: mode,
                elapsedHours: Math.round((elapsedSeconds / 3600) * 10) / 10,
                escalatedToUserId: recipientAuthorityId,
              },
            },
          });
        } catch {
          // Jangan hentikan loop worker bila log audit gagal
        }
      }

      const parsed = parseBlockerDescription(ticket.description);
      const inlineTitle = flattenInlineNotificationText(parsed.title);
      const modeText =
        mode === SlaClockMode.EMERGENCY_24_7 ? 'Darurat 24/7' : 'Jam Kerja Kantor';
      const elapsedHoursText = Math.round((elapsedSeconds / 3600) * 10) / 10;
      const stallReason =
        ticket.status === BlockerStatus.OPEN
          ? 'Belum ditanggapi PIC sejak dilaporkan'
          : 'Sudah diterima PIC namun belum tuntas melewati ambang eskalasi (Acknowledge-and-Stall)';

      const recipients = Array.from(
        new Set(
          [recipientAuthorityId, ticket.assignedOwnerId].filter(
            (id): id is string => Boolean(id),
          ),
        ),
      );

      if ((this.prisma as any).notification?.create && recipients.length > 0) {
        const title = `Eskalasi Otomatis Level ${targetLevel}: ${inlineTitle}`.slice(0, 200);
        const message = [
          `Tiket kendala "${inlineTitle}" otomatis naik ke Eskalasi Level ${targetLevel} (${modeText}).`,
          `Penyebab: ${stallReason}.`,
          `Pelapor: ${ticket.raisedBy?.fullName || 'Pelapor'}`,
          `PIC Saat Ini: ${ticket.assignedOwner?.fullName || 'Penanggung Jawab'}`,
          `Waktu Kerja Efektif Terpakai: ${elapsedHoursText} jam`,
        ].join('\n');

        for (const recipientUserId of recipients) {
          try {
            await (this.prisma as any).notification.create({
              data: {
                recipientUserId,
                triggerType: 'BLOCKER_SLA_AUTO_ESCALATED',
                channel: NotificationChannel.IN_APP_CENTER,
                title,
                message,
                actionUrl: `/blockers?ticketId=${ticket.id}`,
                relatedEntityType: 'blocker_tickets',
                relatedEntityId: ticket.id,
                status: NotificationStatus.SENT,
                sentAt: now,
              },
            });
          } catch {
            // Abaikan error pengiriman per penerima
          }
        }

        this.outboundNotificationService?.dispatchOperationalEventAsync({
          triggerType: 'BLOCKER_ESCALATED',
          recipientUserIds: recipients,
          title,
          message,
          actionUrl: `/blockers?ticketId=${ticket.id}`,
          actionLabel: 'Buka Antrean Blocker',
          relatedEntityType: 'blocker_tickets',
          relatedEntityId: ticket.id,
        });
      }

      escalatedIds.push(ticket.id);
    }

    // Evaluasi Jeda Kondisi Internal > 24 jam kerja tanpa pembaruan (Pengurangan #3)
    if (this.pointLedgerEngine) {
      try {
        await this.pointLedgerEngine.evaluateOverdueInternalPauses(now);
      } catch {
        // Abaikan agar worker eskalasi tetap mengembalikan hasil normal
      }
    }

    return {
      evaluatedAt: now.toISOString(),
      checkedCount: (activeTickets || []).length,
      escalatedCount: escalatedIds.length,
      skippedOutsideHoursCount,
      escalatedIds,
    };
  }
}
