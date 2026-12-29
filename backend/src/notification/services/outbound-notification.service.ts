import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  CanonicalRole,
  EmailTransportType,
  NotificationChannel,
  NotificationStatus,
  TelegramLinkStatus,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  CANONICAL_TRIGGER_MATRIX,
  OutboundTriggerCode,
  maskEmailAddress,
  maskTelegramChatId,
  mergeTriggerMatrix,
  resolveCompanyDisplayName,
} from '../constants/notification-presets';
import { decryptNotificationSecret } from '../utils/notification-secret-crypto.util';
import { buildFrontendAbsoluteUrl } from '../utils/public-app-url.util';
import {
  renderAccountInvitationMessage,
  renderOperationalNotificationMessage,
  renderPasswordResetMessage,
} from '../utils/notification-templates.util';
import { EmailProviderAdapter } from '../adapters/email-provider.adapter.interface';
import { SmtpEmailAdapter } from '../adapters/smtp-email.adapter';
import { BrevoHttpEmailAdapter } from '../adapters/brevo-http-email.adapter';
import { ResendHttpEmailAdapter } from '../adapters/resend-http-email.adapter';
import { TelegramBotClient } from '../adapters/telegram-bot.client';
import {
  NotificationChannelConfigService,
  ResolvedChannelConfigRecord,
} from './notification-channel-config.service';

const CIRCUIT_BREAKER_THRESHOLD = 5;
const CIRCUIT_BREAKER_COOLDOWN_MS = 10 * 60 * 1000; // 10 menit
const TELEGRAM_BATCH_THROTTLE_MS = 75;

export interface ChannelDeliveryOutcome {
  status: 'SENT' | 'FAILED' | 'SKIPPED';
  target?: string | null;
  reason?: string;
  latencyMs?: number;
}

export interface CredentialDeliverySummary {
  email: ChannelDeliveryOutcome;
  telegram: ChannelDeliveryOutcome;
  personalEmailCopy?: ChannelDeliveryOutcome;
}

export interface OperationalOutboundRequest {
  triggerType: OutboundTriggerCode;
  recipientUserIds: string[];
  title: string;
  message: string;
  actionUrl?: string | null;
  actionLabel?: string;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  idempotencyBaseKey?: string | null;
}

@Injectable()
export class OutboundNotificationService {
  private readonly logger = new Logger(OutboundNotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly configService: NotificationChannelConfigService,
  ) {}

  private buildEmailAdapter(cfg: ResolvedChannelConfigRecord): {
    ok: true;
    adapter: EmailProviderAdapter;
  } | { ok: false; reason: string } {
    if (!cfg.emailEnabled) {
      return { ok: false, reason: 'Saluran Email belum diaktifkan pada menu Saluran Notifikasi.' };
    }
    if (!cfg.encryptedEmailSecret || !cfg.emailFromAddress) {
      return { ok: false, reason: 'Konfigurasi kredensial atau alamat pengirim Email belum lengkap.' };
    }
    const dec = decryptNotificationSecret(cfg.encryptedEmailSecret);
    if (!dec.ok) {
      return { ok: false, reason: dec.message };
    }

    const timeoutMs = cfg.emailTimeoutMs || 8000;
    if (cfg.emailTransport === EmailTransportType.BREVO_API) {
      return {
        ok: true,
        adapter: new BrevoHttpEmailAdapter({ apiKey: dec.secret, timeoutMs }),
      };
    }
    if (cfg.emailTransport === EmailTransportType.RESEND_API) {
      return {
        ok: true,
        adapter: new ResendHttpEmailAdapter({ apiKey: dec.secret, timeoutMs }),
      };
    }
    if (!cfg.smtpHost) {
      return { ok: false, reason: 'Host server SMTP belum diisi.' };
    }
    return {
      ok: true,
      adapter: new SmtpEmailAdapter({
        host: cfg.smtpHost,
        port: cfg.smtpPort || 587,
        secure: Boolean(cfg.smtpSecure),
        username: cfg.smtpUsername || cfg.emailFromAddress,
        password: dec.secret,
        timeoutMs,
      }),
    };
  }

  private buildTelegramClient(cfg: ResolvedChannelConfigRecord): {
    ok: true;
    client: TelegramBotClient;
  } | { ok: false; reason: string } {
    if (!cfg.telegramEnabled) {
      return {
        ok: false,
        reason: 'Saluran Telegram Bot belum diaktifkan pada menu Saluran Notifikasi.',
      };
    }
    if (!cfg.encryptedTelegramBotToken) {
      return { ok: false, reason: 'Token Bot Telegram belum disimpan.' };
    }
    const dec = decryptNotificationSecret(cfg.encryptedTelegramBotToken);
    if (!dec.ok) {
      return { ok: false, reason: dec.message };
    }
    return {
      ok: true,
      client: new TelegramBotClient({
        botToken: dec.secret,
        timeoutMs: cfg.telegramTimeoutMs || 8000,
      }),
    };
  }

  private isCircuitOpen(until?: Date | null): boolean {
    if (!until) return false;
    return new Date(until) > this.clockService.now();
  }

  private async recordDeliveryOutcome(
    cfg: ResolvedChannelConfigRecord,
    channel: 'EMAIL' | 'TELEGRAM',
    ok: boolean,
    errorReason?: string,
  ): Promise<void> {
    const now = this.clockService.now();
    try {
      if (channel === 'EMAIL') {
        if (ok) {
          if (cfg.emailConsecutiveFailures > 0 || cfg.emailCircuitOpenUntil) {
            await (this.prisma as any).notificationChannelConfig.update({
              where: { id: cfg.id },
              data: { emailConsecutiveFailures: 0, emailCircuitOpenUntil: null },
            });
          }
          return;
        }
        const nextFails = (cfg.emailConsecutiveFailures || 0) + 1;
        const shouldOpen = nextFails >= CIRCUIT_BREAKER_THRESHOLD;
        const openUntil = shouldOpen ? new Date(now.getTime() + CIRCUIT_BREAKER_COOLDOWN_MS) : null;
        await (this.prisma as any).notificationChannelConfig.update({
          where: { id: cfg.id },
          data: {
            emailConsecutiveFailures: nextFails,
            ...(shouldOpen ? { emailCircuitOpenUntil: openUntil } : {}),
          },
        });
        if (shouldOpen) {
          await this.emitChannelCircuitAlert(cfg, 'EMAIL', errorReason);
        }
      } else {
        if (ok) {
          if (cfg.telegramConsecutiveFailures > 0 || cfg.telegramCircuitOpenUntil) {
            await (this.prisma as any).notificationChannelConfig.update({
              where: { id: cfg.id },
              data: { telegramConsecutiveFailures: 0, telegramCircuitOpenUntil: null },
            });
          }
          return;
        }
        const nextFails = (cfg.telegramConsecutiveFailures || 0) + 1;
        const shouldOpen = nextFails >= CIRCUIT_BREAKER_THRESHOLD;
        const openUntil = shouldOpen ? new Date(now.getTime() + CIRCUIT_BREAKER_COOLDOWN_MS) : null;
        await (this.prisma as any).notificationChannelConfig.update({
          where: { id: cfg.id },
          data: {
            telegramConsecutiveFailures: nextFails,
            ...(shouldOpen ? { telegramCircuitOpenUntil: openUntil } : {}),
          },
        });
        if (shouldOpen) {
          await this.emitChannelCircuitAlert(cfg, 'TELEGRAM', errorReason);
        }
      }
    } catch {
      // Abaikan kegagalan update circuit breaker sekunder
    }
  }

  private async emitChannelCircuitAlert(
    cfg: ResolvedChannelConfigRecord,
    channel: 'EMAIL' | 'TELEGRAM',
    reason?: string,
  ): Promise<void> {
    const now = this.clockService.now();
    const lastAlert =
      channel === 'EMAIL' ? cfg.emailLastCircuitAlertAt : cfg.telegramLastCircuitAlertAt;
    if (lastAlert && now.getTime() - new Date(lastAlert).getTime() < 30 * 60 * 1000) {
      return;
    }

    const admins = await (this.prisma as any).user.findMany({
      where: {
        status: UserStatus.ACTIVE,
        orgAssignments: {
          some: {
            endDate: null,
            role: { in: [CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT] },
          },
        },
      },
      select: { id: true },
    });

    const label = channel === 'EMAIL' ? 'Email (SMTP / HTTP API)' : 'Telegram Bot';
    const title = `Gangguan Saluran Notifikasi: ${label}`;
    const message = `Saluran ${label} gagal mengirim ${CIRCUIT_BREAKER_THRESHOLD} kali beruntun dan dijeda otomatis selama 10 menit.${reason ? ` Penyebab terakhir: ${reason}` : ''} Silakan periksa pengaturan di halaman Saluran Notifikasi.`;

    for (const admin of admins || []) {
      await (this.prisma as any).notification.create({
        data: {
          recipientUserId: admin.id,
          triggerType: 'NOTIFICATION_CHANNEL_CIRCUIT_OPEN',
          channel: NotificationChannel.IN_APP_CENTER,
          title,
          message,
          actionUrl: '/admin/notifications',
          status: NotificationStatus.SENT,
          sentAt: now,
        },
      });
    }

    await (this.prisma as any).notificationChannelConfig.update({
      where: { id: cfg.id },
      data:
        channel === 'EMAIL'
          ? { emailLastCircuitAlertAt: now }
          : { telegramLastCircuitAlertAt: now },
    });
  }

  private async logOutboundNotification(params: {
    recipientUserId: string;
    triggerType: string;
    channel: NotificationChannel;
    title: string;
    safeSummaryMessage: string;
    recipientAddress: string | null;
    status: NotificationStatus;
    errorMessage?: string | null;
    latencyMs?: number | null;
    relatedEntityType?: string | null;
    relatedEntityId?: string | null;
    idempotencyKey?: string | null;
  }): Promise<void> {
    if (!(this.prisma as any).notification?.create) return;
    try {
      await (this.prisma as any).notification.create({
        data: {
          recipientUserId: params.recipientUserId,
          triggerType: params.triggerType,
          channel: params.channel,
          title: params.title.slice(0, 195),
          message: params.safeSummaryMessage,
          recipientAddress: params.recipientAddress,
          status: params.status,
          errorMessage: params.errorMessage ? params.errorMessage.slice(0, 290) : null,
          latencyMs: params.latencyMs ?? null,
          relatedEntityType: params.relatedEntityType || null,
          relatedEntityId: params.relatedEntityId || null,
          idempotencyKey: params.idempotencyKey || null,
          sentAt: params.status === NotificationStatus.SENT ? this.clockService.now() : null,
        },
      });
    } catch (err: any) {
      if (err?.code !== 'P2002') {
        this.logger.warn(`Gagal mencatat riwayat pengiriman ${params.channel}: ${err?.message || err}`);
      }
    }
  }

  /**
   * Mengirim otomatis undangan akun baru (R-02):
   * - Email dikirim ke personalEmail bila diisi, atau jatuh cadangan ke email perusahaan.
   * - Telegram dikirim bila telegramChatId sudah diisi.
   * - Token mentah TIDAK PERNAH ditulis ke tabel notifications maupun log server.
   */
  async sendAccountInvitation(params: {
    userId: string;
    fullName: string;
    companyEmail: string;
    personalEmail?: string | null;
    telegramChatId?: string | null;
    division?: string | null;
    jobTitle?: string | null;
    rawToken: string;
    activationUrl: string;
    expiresAt: Date;
  }): Promise<CredentialDeliverySummary> {
    const cfg = await this.configService.getOrCreateConfig();
    const matrix = mergeTriggerMatrix(cfg.triggerMatrixJson);
    const triggerRule = matrix.find((m) => m.trigger === 'ACCOUNT_INVITATION');

    const rendered = renderAccountInvitationMessage({
      fullName: params.fullName,
      companyEmail: params.companyEmail,
      division: params.division,
      jobTitle: params.jobTitle,
      rawToken: params.rawToken,
      activationUrl: params.activationUrl,
      expiresAt: params.expiresAt,
    });

    const targetEmail = (params.personalEmail || '').trim() || params.companyEmail;
    const isPersonal = Boolean((params.personalEmail || '').trim());
    const emailOutcome: ChannelDeliveryOutcome = {
      status: 'SKIPPED',
      target: targetEmail,
    };

    if (this.isCircuitOpen(cfg.emailCircuitOpenUntil)) {
      emailOutcome.status = 'FAILED';
      emailOutcome.reason =
        'Saluran Email sedang jeda gangguan sementara. Gunakan tombol salin cadangan di bawah.';
    } else {
      const adapterRes = this.buildEmailAdapter(cfg);
      if (!adapterRes.ok) {
        emailOutcome.status = 'SKIPPED';
        emailOutcome.reason = adapterRes.reason;
      } else {
        const res = await adapterRes.adapter.sendEmail({
          to: targetEmail,
          toName: params.fullName,
          subject: rendered.subject,
          html: rendered.emailHtml,
          text: rendered.emailText,
          fromName: cfg.emailFromName || `WorkPulse ${resolveCompanyDisplayName()}`,
          fromAddress: cfg.emailFromAddress!,
          replyTo: cfg.emailReplyTo,
        });
        await this.recordDeliveryOutcome(cfg, 'EMAIL', res.ok, res.errorMessage);
        emailOutcome.status = res.ok ? 'SENT' : 'FAILED';
        emailOutcome.latencyMs = res.latencyMs;
        emailOutcome.reason = res.ok ? undefined : res.errorMessage;

        const maskedTarget = maskEmailAddress(targetEmail);
        await this.logOutboundNotification({
          recipientUserId: params.userId,
          triggerType: 'ACCOUNT_INVITATION',
          channel: NotificationChannel.EMAIL,
          title: 'Undangan Aktivasi Akun WorkPulse',
          safeSummaryMessage: `Tautan aktivasi akun (${isPersonal ? 'Email Pribadi' : 'Email Perusahaan'}: ${maskedTarget}) berlaku 72 jam.`,
          recipientAddress: maskedTarget,
          status: res.ok ? NotificationStatus.SENT : NotificationStatus.FAILED,
          errorMessage: res.errorMessage,
          latencyMs: res.latencyMs,
        });
      }
    }

    const telegramOutcome: ChannelDeliveryOutcome = {
      status: 'SKIPPED',
      target: params.telegramChatId ? maskTelegramChatId(params.telegramChatId) : null,
    };

    if (params.telegramChatId && triggerRule?.telegram) {
      if (this.isCircuitOpen(cfg.telegramCircuitOpenUntil)) {
        telegramOutcome.status = 'FAILED';
        telegramOutcome.reason = 'Saluran Telegram sedang jeda gangguan sementara.';
      } else {
        const tgRes = this.buildTelegramClient(cfg);
        if (!tgRes.ok) {
          telegramOutcome.status = 'SKIPPED';
          telegramOutcome.reason = tgRes.reason;
        } else {
          const sendRes = await tgRes.client.sendMessage({
            chatId: params.telegramChatId,
            html: rendered.telegramHtml,
          });
          if (sendRes.botBlocked) {
            await this.markUserTelegramBlocked(params.userId);
          } else {
            await this.recordDeliveryOutcome(cfg, 'TELEGRAM', sendRes.ok, sendRes.errorMessage);
          }
          telegramOutcome.status = sendRes.ok ? 'SENT' : 'FAILED';
          telegramOutcome.latencyMs = sendRes.latencyMs;
          telegramOutcome.reason = sendRes.ok ? undefined : sendRes.errorMessage;

          const maskedChat = maskTelegramChatId(params.telegramChatId);
          await this.logOutboundNotification({
            recipientUserId: params.userId,
            triggerType: 'ACCOUNT_INVITATION',
            channel: NotificationChannel.TELEGRAM,
            title: 'Undangan Aktivasi Akun WorkPulse',
            safeSummaryMessage: `Tautan aktivasi akun dikirim ke Telegram ${maskedChat} (berlaku 72 jam).`,
            recipientAddress: maskedChat,
            status: sendRes.ok ? NotificationStatus.SENT : NotificationStatus.FAILED,
            errorMessage: sendRes.errorMessage,
            latencyMs: sendRes.latencyMs,
          });
        }
      }
    }

    return { email: emailOutcome, telegram: telegramOutcome };
  }

  /**
   * Mengirim otomatis tautan Reset Kata Sandi (L-02):
   * - Bawaannya dikirim ke Email Perusahaan (+ Telegram jika CONNECTED).
   * - Jika alsoSendToPersonalEmail=true dan personalEmail berbeda, ikut dikirim ke Email Pribadi.
   */
  async sendPasswordReset(params: {
    userId: string;
    fullName: string;
    companyEmail: string;
    personalEmail?: string | null;
    alsoSendToPersonalEmail?: boolean;
    telegramChatId?: string | null;
    telegramStatus?: TelegramLinkStatus | null;
    resetUrl: string;
    expiresAt: Date;
  }): Promise<CredentialDeliverySummary> {
    const cfg = await this.configService.getOrCreateConfig();
    const matrix = mergeTriggerMatrix(cfg.triggerMatrixJson);
    const triggerRule = matrix.find((m) => m.trigger === 'PASSWORD_RESET');

    const rendered = renderPasswordResetMessage({
      fullName: params.fullName,
      companyEmail: params.companyEmail,
      resetUrl: params.resetUrl,
      expiresAt: params.expiresAt,
    });

    const emailOutcome: ChannelDeliveryOutcome = {
      status: 'SKIPPED',
      target: params.companyEmail,
    };
    let personalEmailCopy: ChannelDeliveryOutcome | undefined;

    if (this.isCircuitOpen(cfg.emailCircuitOpenUntil)) {
      emailOutcome.status = 'FAILED';
      emailOutcome.reason = 'Saluran Email sedang jeda gangguan sementara.';
    } else {
      const adapterRes = this.buildEmailAdapter(cfg);
      if (!adapterRes.ok) {
        emailOutcome.status = 'SKIPPED';
        emailOutcome.reason = adapterRes.reason;
      } else {
        const res = await adapterRes.adapter.sendEmail({
          to: params.companyEmail,
          toName: params.fullName,
          subject: rendered.subject,
          html: rendered.emailHtml,
          text: rendered.emailText,
          fromName: cfg.emailFromName || `WorkPulse ${resolveCompanyDisplayName()}`,
          fromAddress: cfg.emailFromAddress!,
          replyTo: cfg.emailReplyTo,
        });
        await this.recordDeliveryOutcome(cfg, 'EMAIL', res.ok, res.errorMessage);
        emailOutcome.status = res.ok ? 'SENT' : 'FAILED';
        emailOutcome.latencyMs = res.latencyMs;
        emailOutcome.reason = res.ok ? undefined : res.errorMessage;

        const maskedCompany = maskEmailAddress(params.companyEmail);
        await this.logOutboundNotification({
          recipientUserId: params.userId,
          triggerType: 'PASSWORD_RESET',
          channel: NotificationChannel.EMAIL,
          title: 'Atur Ulang Kata Sandi WorkPulse',
          safeSummaryMessage: `Tautan atur ulang kata sandi dikirim ke Email Perusahaan ${maskedCompany} (berlaku 72 jam).`,
          recipientAddress: maskedCompany,
          status: res.ok ? NotificationStatus.SENT : NotificationStatus.FAILED,
          errorMessage: res.errorMessage,
          latencyMs: res.latencyMs,
        });

        const cleanPersonal = (params.personalEmail || '').trim();
        if (
          params.alsoSendToPersonalEmail &&
          cleanPersonal &&
          cleanPersonal.toLowerCase() !== params.companyEmail.toLowerCase()
        ) {
          const pRes = await adapterRes.adapter.sendEmail({
            to: cleanPersonal,
            toName: params.fullName,
            subject: rendered.subject,
            html: rendered.emailHtml,
            text: rendered.emailText,
            fromName: cfg.emailFromName || `WorkPulse ${resolveCompanyDisplayName()}`,
            fromAddress: cfg.emailFromAddress!,
            replyTo: cfg.emailReplyTo,
          });
          personalEmailCopy = {
            status: pRes.ok ? 'SENT' : 'FAILED',
            target: cleanPersonal,
            latencyMs: pRes.latencyMs,
            reason: pRes.ok ? undefined : pRes.errorMessage,
          };
          const maskedPersonal = maskEmailAddress(cleanPersonal);
          await this.logOutboundNotification({
            recipientUserId: params.userId,
            triggerType: 'PASSWORD_RESET',
            channel: NotificationChannel.EMAIL,
            title: 'Atur Ulang Kata Sandi WorkPulse',
            safeSummaryMessage: `Salinan tautan atur ulang kata sandi dikirim ke Email Pribadi ${maskedPersonal} (berlaku 72 jam).`,
            recipientAddress: maskedPersonal,
            status: pRes.ok ? NotificationStatus.SENT : NotificationStatus.FAILED,
            errorMessage: pRes.errorMessage,
            latencyMs: pRes.latencyMs,
          });
        }
      }
    }

    const telegramOutcome: ChannelDeliveryOutcome = {
      status: 'SKIPPED',
      target: params.telegramChatId ? maskTelegramChatId(params.telegramChatId) : null,
    };

    if (
      params.telegramChatId &&
      params.telegramStatus === TelegramLinkStatus.CONNECTED &&
      triggerRule?.telegram
    ) {
      if (this.isCircuitOpen(cfg.telegramCircuitOpenUntil)) {
        telegramOutcome.status = 'FAILED';
        telegramOutcome.reason = 'Saluran Telegram sedang jeda gangguan sementara.';
      } else {
        const tgRes = this.buildTelegramClient(cfg);
        if (!tgRes.ok) {
          telegramOutcome.status = 'SKIPPED';
          telegramOutcome.reason = tgRes.reason;
        } else {
          const sendRes = await tgRes.client.sendMessage({
            chatId: params.telegramChatId,
            html: rendered.telegramHtml,
          });
          if (sendRes.botBlocked) {
            await this.markUserTelegramBlocked(params.userId);
          } else {
            await this.recordDeliveryOutcome(cfg, 'TELEGRAM', sendRes.ok, sendRes.errorMessage);
          }
          telegramOutcome.status = sendRes.ok ? 'SENT' : 'FAILED';
          telegramOutcome.latencyMs = sendRes.latencyMs;
          telegramOutcome.reason = sendRes.ok ? undefined : sendRes.errorMessage;

          const maskedChat = maskTelegramChatId(params.telegramChatId);
          await this.logOutboundNotification({
            recipientUserId: params.userId,
            triggerType: 'PASSWORD_RESET',
            channel: NotificationChannel.TELEGRAM,
            title: 'Atur Ulang Kata Sandi WorkPulse',
            safeSummaryMessage: `Tautan atur ulang kata sandi dikirim ke Telegram ${maskedChat} (berlaku 72 jam).`,
            recipientAddress: maskedChat,
            status: sendRes.ok ? NotificationStatus.SENT : NotificationStatus.FAILED,
            errorMessage: sendRes.errorMessage,
            latencyMs: sendRes.latencyMs,
          });
        }
      }
    }

    return {
      email: emailOutcome,
      telegram: telegramOutcome,
      ...(personalEmailCopy ? { personalEmailCopy } : {}),
    };
  }

  /**
   * Memicu pengiriman operasional ke Email Perusahaan & Telegram sesuai Matriks 12 Pemicu.
   * Non-blocking (fire-and-forget aman) agar tidak memperlambat aksi utama pengguna.
   */
  dispatchOperationalEventAsync(request: OperationalOutboundRequest): void {
    this.dispatchOperationalEvent(request).catch((err: any) => {
      this.logger.warn(
        `Pengiriman saluran luar (${request.triggerType}) gagal di latar belakang: ${err?.message || err}`,
      );
    });
  }

  async dispatchOperationalEvent(request: OperationalOutboundRequest): Promise<{
    emailSent: number;
    telegramSent: number;
  }> {
    const uniqueIds = Array.from(new Set((request.recipientUserIds || []).filter(Boolean)));
    if (uniqueIds.length === 0) return { emailSent: 0, telegramSent: 0 };

    const cfg = await this.configService.getOrCreateConfig();
    const matrix = mergeTriggerMatrix(cfg.triggerMatrixJson);
    const rule = matrix.find((m) => m.trigger === request.triggerType);
    if (!rule) return { emailSent: 0, telegramSent: 0 };

    const wantEmail = Boolean(rule.email && cfg.emailEnabled && !this.isCircuitOpen(cfg.emailCircuitOpenUntil));
    const wantTelegram = Boolean(
      rule.telegram && cfg.telegramEnabled && !this.isCircuitOpen(cfg.telegramCircuitOpenUntil),
    );
    if (!wantEmail && !wantTelegram) return { emailSent: 0, telegramSent: 0 };

    const emailAdapterRes = wantEmail ? this.buildEmailAdapter(cfg) : { ok: false as const, reason: '' };
    const tgClientRes = wantTelegram ? this.buildTelegramClient(cfg) : { ok: false as const, reason: '' };
    if (!emailAdapterRes.ok && !tgClientRes.ok) return { emailSent: 0, telegramSent: 0 };

    // Hanya kirim ke akun ACTIVE — tidak pernah ke INACTIVE atau INVITED; operasional tidak pernah ke personalEmail
    const users = await (this.prisma as any).user.findMany({
      where: {
        id: { in: uniqueIds },
        status: UserStatus.ACTIVE,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        telegramChatId: true,
        telegramStatus: true,
      },
    });

    const def = CANONICAL_TRIGGER_MATRIX.find((m) => m.trigger === request.triggerType);
    const categoryLabel = def?.label || request.triggerType;
    const absoluteActionUrl = request.actionUrl
      ? request.actionUrl.startsWith('http')
        ? request.actionUrl
        : buildFrontendAbsoluteUrl(request.actionUrl)
      : null;

    let emailSent = 0;
    let telegramSent = 0;
    let tgCount = 0;

    for (const user of users || []) {
      const rendered = renderOperationalNotificationMessage({
        recipientName: user.fullName || 'Rekan',
        categoryLabel,
        title: request.title,
        message: request.message,
        actionUrl: absoluteActionUrl,
        actionLabel: request.actionLabel,
      });

      if (emailAdapterRes.ok && user.email) {
        const emailIdemKey = request.idempotencyBaseKey
          ? `${request.idempotencyBaseKey}:${user.id}:EMAIL`
          : null;
        if (!(await this.hasExistingIdempotencyKey(emailIdemKey))) {
          const res = await emailAdapterRes.adapter.sendEmail({
            to: user.email,
            toName: user.fullName,
            subject: rendered.subject,
            html: rendered.emailHtml,
            text: rendered.emailText,
            fromName: cfg.emailFromName || `WorkPulse ${resolveCompanyDisplayName()}`,
            fromAddress: cfg.emailFromAddress!,
            replyTo: cfg.emailReplyTo,
          });
          await this.recordDeliveryOutcome(cfg, 'EMAIL', res.ok, res.errorMessage);
          if (res.ok) emailSent += 1;

          await this.logOutboundNotification({
            recipientUserId: user.id,
            triggerType: request.triggerType,
            channel: NotificationChannel.EMAIL,
            title: request.title,
            safeSummaryMessage: request.message.slice(0, 280),
            recipientAddress: maskEmailAddress(user.email),
            status: res.ok ? NotificationStatus.SENT : NotificationStatus.FAILED,
            errorMessage: res.errorMessage,
            latencyMs: res.latencyMs,
            relatedEntityType: request.relatedEntityType,
            relatedEntityId: request.relatedEntityId,
            idempotencyKey: emailIdemKey,
          });
        }
      }

      if (
        tgClientRes.ok &&
        user.telegramChatId &&
        user.telegramStatus === TelegramLinkStatus.CONNECTED
      ) {
        const tgIdemKey = request.idempotencyBaseKey
          ? `${request.idempotencyBaseKey}:${user.id}:TELEGRAM`
          : null;
        if (!(await this.hasExistingIdempotencyKey(tgIdemKey))) {
          if (tgCount > 0) {
            await this.sleep(TELEGRAM_BATCH_THROTTLE_MS);
          }
          tgCount += 1;

          let res = await tgClientRes.client.sendMessage({
            chatId: user.telegramChatId,
            html: rendered.telegramHtml,
          });

          if (!res.ok && res.retryAfterSeconds && res.retryAfterSeconds <= 5) {
            await this.sleep(res.retryAfterSeconds * 1000);
            res = await tgClientRes.client.sendMessage({
              chatId: user.telegramChatId,
              html: rendered.telegramHtml,
            });
          }

          if (res.botBlocked) {
            await this.markUserTelegramBlocked(user.id);
          } else {
            await this.recordDeliveryOutcome(cfg, 'TELEGRAM', res.ok, res.errorMessage);
          }
          if (res.ok) telegramSent += 1;

          await this.logOutboundNotification({
            recipientUserId: user.id,
            triggerType: request.triggerType,
            channel: NotificationChannel.TELEGRAM,
            title: request.title,
            safeSummaryMessage: request.message.slice(0, 280),
            recipientAddress: maskTelegramChatId(user.telegramChatId),
            status: res.ok ? NotificationStatus.SENT : NotificationStatus.FAILED,
            errorMessage: res.errorMessage,
            latencyMs: res.latencyMs,
            relatedEntityType: request.relatedEntityType,
            relatedEntityId: request.relatedEntityId,
            idempotencyKey: tgIdemKey,
          });
        }
      }
    }

    return { emailSent, telegramSent };
  }

  /**
   * Uji kirim sungguhan dari layar /admin/notifications (menggantikan simulasi palsu 142 ms).
   */
  async sendRealChannelTest(params: {
    actorUserId: string;
    channel: string;
    recipient: string;
    eventType?: string;
  }) {
    const rawChannel = String(params.channel || '').trim().toUpperCase();
    const trimmedRecipient = String(params.recipient || '').trim();
    if (!trimmedRecipient) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Target penerima uji wajib diisi.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const cfg = await this.configService.getOrCreateConfig();
    const companyName = resolveCompanyDisplayName();
    const testTitle = 'Uji Koneksi Saluran Notifikasi WorkPulse';
    const testBody = `Halo, ini adalah pesan uji koneksi nyata dari sistem WorkPulse ${companyName}. Saluran notifikasi Anda telah tersambung dengan baik.`;
    const rendered = renderOperationalNotificationMessage({
      recipientName: 'Administrator WorkPulse',
      categoryLabel: 'Uji Kirim Saluran',
      title: testTitle,
      message: testBody,
      actionUrl: buildFrontendAbsoluteUrl('/admin/notifications'),
      actionLabel: 'Buka Saluran Notifikasi',
    });

    if (rawChannel === 'EMAIL') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedRecipient)) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Format alamat email penerima uji tidak valid.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const adapterRes = this.buildEmailAdapter({ ...cfg, emailEnabled: true });
      if (!adapterRes.ok) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: adapterRes.reason,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const res = await adapterRes.adapter.sendEmail({
        to: trimmedRecipient,
        subject: rendered.subject,
        html: rendered.emailHtml,
        text: rendered.emailText,
        fromName: cfg.emailFromName || `WorkPulse ${companyName}`,
        fromAddress: cfg.emailFromAddress!,
        replyTo: cfg.emailReplyTo,
      });

      const msg = res.ok
        ? `Email uji berhasil dikirim ke ${trimmedRecipient} (${res.latencyMs} ms).`
        : res.errorMessage || 'Pengiriman email uji gagal.';

      await this.configService.recordTestOutcome('EMAIL', res.ok, msg, res.latencyMs);
      await this.logOutboundNotification({
        recipientUserId: params.actorUserId,
        triggerType: params.eventType || 'CHANNEL_TEST',
        channel: NotificationChannel.EMAIL,
        title: testTitle,
        safeSummaryMessage: msg,
        recipientAddress: maskEmailAddress(trimmedRecipient),
        status: res.ok ? NotificationStatus.SENT : NotificationStatus.FAILED,
        errorMessage: res.ok ? null : res.errorMessage,
        latencyMs: res.latencyMs,
      });

      return {
        success: res.ok,
        channel: NotificationChannel.EMAIL,
        statusLabel: res.ok ? 'Terkirim' : 'Gagal',
        recipient: trimmedRecipient,
        message: msg,
        deliveredAt: this.clockService.now().toISOString(),
        latencyMs: res.latencyMs,
      };
    }

    if (rawChannel === 'TELEGRAM') {
      if (!/^-?\d{5,20}$/.test(trimmedRecipient)) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Format Telegram Chat ID tidak valid. Chat ID harus berupa angka (contoh: 123456789).',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const tgRes = this.buildTelegramClient({ ...cfg, telegramEnabled: true });
      if (!tgRes.ok) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: tgRes.reason,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const res = await tgRes.client.sendMessage({
        chatId: trimmedRecipient,
        html: rendered.telegramHtml,
      });

      const msg = res.ok
        ? `Pesan uji Telegram berhasil dikirim ke Chat ID ${maskTelegramChatId(trimmedRecipient)} (${res.latencyMs} ms).`
        : res.botBlocked
          ? 'Telegram menolak pesan (403): pastikan pemilik Chat ID sudah menekan tombol Start pada bot terlebih dahulu.'
          : res.errorMessage || 'Pengiriman pesan uji Telegram gagal.';

      await this.configService.recordTestOutcome('TELEGRAM', res.ok, msg, res.latencyMs);
      await this.logOutboundNotification({
        recipientUserId: params.actorUserId,
        triggerType: params.eventType || 'CHANNEL_TEST',
        channel: NotificationChannel.TELEGRAM,
        title: testTitle,
        safeSummaryMessage: msg,
        recipientAddress: maskTelegramChatId(trimmedRecipient),
        status: res.ok ? NotificationStatus.SENT : NotificationStatus.FAILED,
        errorMessage: res.ok ? null : res.errorMessage,
        latencyMs: res.latencyMs,
      });

      return {
        success: res.ok,
        channel: NotificationChannel.TELEGRAM,
        statusLabel: res.ok ? 'Terkirim' : 'Gagal',
        recipient: trimmedRecipient,
        message: msg,
        deliveredAt: this.clockService.now().toISOString(),
        latencyMs: res.latencyMs,
      };
    }

    throw new AppException({
      code: ErrorCode.VALIDATION_FAILED,
      message: 'Saluran uji yang didukung hanya EMAIL atau TELEGRAM.',
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }

  private async hasExistingIdempotencyKey(key: string | null): Promise<boolean> {
    if (!key || !(this.prisma as any).notification?.findUnique) return false;
    try {
      const found = await (this.prisma as any).notification.findUnique({
        where: { idempotencyKey: key },
        select: { id: true },
      });
      return Boolean(found);
    } catch {
      return false;
    }
  }

  private async markUserTelegramBlocked(userId: string): Promise<void> {
    try {
      await (this.prisma as any).user.update({
        where: { id: userId },
        data: { telegramStatus: TelegramLinkStatus.BLOCKED },
      });
    } catch {
      // Abaikan jika gagal menandai status BLOCKED
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
