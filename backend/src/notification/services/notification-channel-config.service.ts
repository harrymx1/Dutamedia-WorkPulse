import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  CanonicalRole,
  EmailTransportType,
  NotificationChannel,
  NotificationStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  CANONICAL_TRIGGER_MATRIX,
  DEFAULT_EMAIL_FROM_NAME,
  EMAIL_PROVIDER_PRESETS,
  TriggerMatrixMap,
  buildDefaultTriggerMatrixMap,
  maskEmailAddress,
  maskTelegramChatId,
  mergeTriggerMatrix,
  resolveCompanyDisplayName,
} from '../constants/notification-presets';
import {
  computeNotificationEncryptionKeyFingerprint,
  decryptNotificationSecret,
  encryptNotificationSecret,
  formatMaskedSecret,
  generateRandomSecretToken,
  isNotificationEncryptionKeyConfigured,
} from '../utils/notification-secret-crypto.util';
import { validateOutboundSmtpHost } from '../utils/outbound-host-guard.util';
import { resolveBackendWebhookBaseUrl, resolveFrontendPublicUrl } from '../utils/public-app-url.util';
import { TelegramBotClient } from '../adapters/telegram-bot.client';
import {
  UpdateEmailChannelDto,
  UpdateTelegramChannelDto,
  UpdateTriggerMatrixDto,
} from '../dto/notification-channel-config.dto';

export const NOTIFICATION_CONFIG_SINGLETON_KEY = 'DEFAULT';

export interface ResolvedChannelConfigRecord {
  id: string;
  singletonKey: string;
  emailEnabled: boolean;
  emailTransport: EmailTransportType;
  emailPresetCode: string;
  smtpHost: string | null;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUsername: string | null;
  encryptedEmailSecret: string | null;
  emailSecretLast4: string | null;
  emailFromName: string;
  emailFromAddress: string | null;
  emailReplyTo: string | null;
  emailTimeoutMs: number;
  emailLastTestStatus: string | null;
  emailLastTestMessage: string | null;
  emailLastTestLatencyMs: number | null;
  emailLastTestedAt: Date | null;
  emailConsecutiveFailures: number;
  emailCircuitOpenUntil: Date | null;
  emailLastCircuitAlertAt: Date | null;
  telegramEnabled: boolean;
  encryptedTelegramBotToken: string | null;
  telegramBotTokenLast4: string | null;
  telegramBotUsername: string | null;
  encryptedWebhookSecret: string | null;
  telegramWebhookActive: boolean;
  telegramWebhookUrl: string | null;
  telegramTimeoutMs: number;
  telegramLastTestStatus: string | null;
  telegramLastTestMessage: string | null;
  telegramLastTestLatencyMs: number | null;
  telegramLastTestedAt: Date | null;
  telegramConsecutiveFailures: number;
  telegramCircuitOpenUntil: Date | null;
  telegramLastCircuitAlertAt: Date | null;
  encryptionKeyFingerprint: string | null;
  triggerMatrixJson: unknown;
  updatedByUserId: string | null;
  updatedAt: Date;
}

@Injectable()
export class NotificationChannelConfigService {
  private readonly logger = new Logger(NotificationChannelConfigService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
  ) {}

  async getOrCreateConfig(): Promise<ResolvedChannelConfigRecord> {
    const existing = await (this.prisma as any).notificationChannelConfig.findUnique({
      where: { singletonKey: NOTIFICATION_CONFIG_SINGLETON_KEY },
    });
    if (existing) {
      return existing;
    }

    return (this.prisma as any).notificationChannelConfig.create({
      data: {
        singletonKey: NOTIFICATION_CONFIG_SINGLETON_KEY,
        emailEnabled: false,
        emailTransport: EmailTransportType.SMTP,
        emailPresetCode: 'CUSTOM_SMTP',
        smtpPort: 587,
        smtpSecure: false,
        emailFromName: DEFAULT_EMAIL_FROM_NAME,
        emailTimeoutMs: 8000,
        telegramEnabled: false,
        telegramTimeoutMs: 8000,
        triggerMatrixJson: buildDefaultTriggerMatrixMap(),
      },
    });
  }

  private computeNeedsRekey(cfg: ResolvedChannelConfigRecord): boolean {
    const hasEncrypted = Boolean(
      cfg.encryptedEmailSecret || cfg.encryptedTelegramBotToken || cfg.encryptedWebhookSecret,
    );
    if (!hasEncrypted) return false;
    const currentFp = computeNotificationEncryptionKeyFingerprint();
    if (!currentFp) return true;
    if (cfg.encryptionKeyFingerprint && cfg.encryptionKeyFingerprint !== currentFp) {
      return true;
    }
    if (cfg.encryptedEmailSecret) {
      const dec = decryptNotificationSecret(cfg.encryptedEmailSecret);
      if (!dec.ok) return true;
    }
    if (cfg.encryptedTelegramBotToken) {
      const dec = decryptNotificationSecret(cfg.encryptedTelegramBotToken);
      if (!dec.ok) return true;
    }
    return false;
  }

  async getChannelView(viewerRole?: CanonicalRole | string) {
    const cfg = await this.getOrCreateConfig();
    const now = this.clockService.now();
    const encryptionReady = isNotificationEncryptionKeyConfigured();
    const needsRekey = this.computeNeedsRekey(cfg);
    const canEditCredentials =
      viewerRole === CanonicalRole.SYSTEM_ADMIN ||
      viewerRole === CanonicalRole.CEO_MANAGEMENT;

    const emailHasSecret = Boolean(cfg.encryptedEmailSecret);
    const telegramHasToken = Boolean(cfg.encryptedTelegramBotToken);

    const emailCircuitOpen = Boolean(
      cfg.emailCircuitOpenUntil && new Date(cfg.emailCircuitOpenUntil) > now,
    );
    const telegramCircuitOpen = Boolean(
      cfg.telegramCircuitOpenUntil && new Date(cfg.telegramCircuitOpenUntil) > now,
    );

    const emailReady = Boolean(
      cfg.emailEnabled &&
        emailHasSecret &&
        !needsRekey &&
        cfg.emailFromAddress &&
        (cfg.emailTransport !== EmailTransportType.SMTP || Boolean(cfg.smtpHost)),
    );
    const telegramReady = Boolean(
      cfg.telegramEnabled && telegramHasToken && !needsRekey,
    );

    const webhookTarget = resolveBackendWebhookBaseUrl();
    const frontendPublicUrl = resolveFrontendPublicUrl();
    const triggerMatrix = mergeTriggerMatrix(cfg.triggerMatrixJson);

    const recentLogsRaw = (this.prisma as any).notification?.findMany
      ? await (this.prisma as any).notification.findMany({
          where: {
            channel: { in: [NotificationChannel.EMAIL, NotificationChannel.TELEGRAM] },
          },
          orderBy: { createdAt: 'desc' },
          take: 30,
          select: {
            id: true,
            triggerType: true,
            channel: true,
            title: true,
            message: true,
            recipientAddress: true,
            status: true,
            errorMessage: true,
            latencyMs: true,
            sentAt: true,
            createdAt: true,
          },
        })
      : [];

    const recentLogs = (recentLogsRaw || []).map((log: any) => ({
      id: log.id,
      timestamp: (log.sentAt || log.createdAt)?.toISOString?.() || String(log.createdAt || ''),
      channel: log.channel,
      channelLabel: log.channel === NotificationChannel.TELEGRAM ? 'Telegram Bot' : 'Email',
      triggerType: log.triggerType,
      title: log.title,
      recipient: log.recipientAddress || '-',
      status: log.status,
      success: log.status === NotificationStatus.SENT,
      statusLabel:
        log.status === NotificationStatus.SENT
          ? 'Terkirim'
          : log.status === NotificationStatus.FAILED
            ? 'Gagal'
            : 'Menunggu',
      message: log.errorMessage || log.message,
      latencyMs: typeof log.latencyMs === 'number' ? log.latencyMs : undefined,
    }));

    const emailStatusLabel = needsRekey && emailHasSecret
      ? 'Perlu Input Ulang Kredensial'
      : emailCircuitOpen
        ? 'Jeda Gangguan Sementara'
        : emailReady
          ? 'Aktif'
          : emailHasSecret
            ? 'Nonaktif (Tersimpan)'
            : 'Belum Diatur';

    const telegramStatusLabel = needsRekey && telegramHasToken
      ? 'Perlu Input Ulang Token'
      : telegramCircuitOpen
        ? 'Jeda Gangguan Sementara'
        : telegramReady
          ? 'Aktif'
          : telegramHasToken
            ? 'Nonaktif (Tersimpan)'
            : 'Belum Diatur';

    const activeExternalCount = (emailReady ? 1 : 0) + (telegramReady ? 1 : 0);

    return {
      canEditCredentials,
      encryptionReady,
      needsRekey,
      frontendPublicUrl,
      webhookPreview: {
        baseUrl: webhookTarget.baseUrl,
        source: webhookTarget.source,
        targetUrl: webhookTarget.webhookUrl,
        isHttps: webhookTarget.isHttps,
      },
      presets: EMAIL_PROVIDER_PRESETS,
      channels: [
        {
          id: 'IN_APP_CENTER',
          name: 'Notifikasi Dalam Aplikasi',
          provider: 'Pusat Notifikasi WorkPulse',
          status: 'ACTIVE',
          statusLabel: 'Aktif',
          detailLabel: 'Selalu aktif untuk seluruh pengguna WorkPulse',
          description: 'Tampil langsung pada ikon lonceng dan halaman Pusat Notifikasi.',
          isConfigured: true,
          enabled: true,
        },
        {
          id: 'EMAIL',
          name: 'Email (SMTP / HTTP API)',
          provider:
            EMAIL_PROVIDER_PRESETS.find((p) => p.code === cfg.emailPresetCode)?.label ||
            cfg.emailTransport,
          status: emailReady
            ? emailCircuitOpen
              ? 'CIRCUIT_OPEN'
              : 'ACTIVE'
            : emailHasSecret
              ? 'INACTIVE'
              : 'UNCONFIGURED',
          statusLabel: emailStatusLabel,
          detailLabel: emailReady
            ? `${cfg.emailFromAddress} · ${cfg.emailTransport}`
            : emailHasSecret
              ? `Kredensial tersimpan (${formatMaskedSecret(cfg.emailSecretLast4)})`
              : 'Belum ada kredensial Email tersimpan',
          description:
            'Mengirim undangan akun baru ke Email Pribadi, reset kata sandi, dan peringatan penting.',
          isConfigured: emailHasSecret && !needsRekey,
          enabled: cfg.emailEnabled,
        },
        {
          id: 'TELEGRAM',
          name: 'Telegram Bot',
          provider: cfg.telegramBotUsername
            ? `@${cfg.telegramBotUsername}`
            : 'Telegram Bot API Resmi',
          status: telegramReady
            ? telegramCircuitOpen
              ? 'CIRCUIT_OPEN'
              : 'ACTIVE'
            : telegramHasToken
              ? 'INACTIVE'
              : 'UNCONFIGURED',
          statusLabel: telegramStatusLabel,
          detailLabel: cfg.telegramBotUsername
            ? `@${cfg.telegramBotUsername} · ${cfg.telegramWebhookActive ? 'Webhook Aktif' : 'Webhook Belum Aktif'}`
            : telegramHasToken
              ? `Token tersimpan (${formatMaskedSecret(cfg.telegramBotTokenLast4)})`
              : 'Belum ada Token Bot Telegram tersimpan',
          description:
            'Mengirim pengingat pagi/sore, kendala kritis, eskalasi, dan tautan reset ke Telegram karyawan.',
          isConfigured: telegramHasToken && !needsRekey,
          enabled: cfg.telegramEnabled,
        },
      ],
      emailConfig: {
        emailEnabled: cfg.emailEnabled,
        emailTransport: cfg.emailTransport,
        emailPresetCode: cfg.emailPresetCode,
        smtpHost: cfg.smtpHost || '',
        smtpPort: cfg.smtpPort,
        smtpSecure: cfg.smtpSecure,
        smtpUsername: canEditCredentials ? cfg.smtpUsername || '' : cfg.smtpUsername ? maskEmailAddress(cfg.smtpUsername) : '',
        hasSecret: emailHasSecret,
        secretMasked: formatMaskedSecret(cfg.emailSecretLast4),
        emailFromName: cfg.emailFromName,
        emailFromAddress: cfg.emailFromAddress || '',
        emailReplyTo: cfg.emailReplyTo || '',
        emailTimeoutMs: cfg.emailTimeoutMs,
        lastTestStatus: cfg.emailLastTestStatus,
        lastTestMessage: cfg.emailLastTestMessage,
        lastTestLatencyMs: cfg.emailLastTestLatencyMs,
        lastTestedAt: cfg.emailLastTestedAt?.toISOString() || null,
        consecutiveFailures: cfg.emailConsecutiveFailures,
        circuitOpenUntil: cfg.emailCircuitOpenUntil?.toISOString() || null,
        circuitOpen: emailCircuitOpen,
      },
      telegramConfig: {
        telegramEnabled: cfg.telegramEnabled,
        hasBotToken: telegramHasToken,
        botTokenMasked: formatMaskedSecret(cfg.telegramBotTokenLast4),
        botUsername: cfg.telegramBotUsername || null,
        webhookActive: cfg.telegramWebhookActive,
        webhookUrl: cfg.telegramWebhookUrl || null,
        telegramTimeoutMs: cfg.telegramTimeoutMs,
        lastTestStatus: cfg.telegramLastTestStatus,
        lastTestMessage: cfg.telegramLastTestMessage,
        lastTestLatencyMs: cfg.telegramLastTestLatencyMs,
        lastTestedAt: cfg.telegramLastTestedAt?.toISOString() || null,
        consecutiveFailures: cfg.telegramConsecutiveFailures,
        circuitOpenUntil: cfg.telegramCircuitOpenUntil?.toISOString() || null,
        circuitOpen: telegramCircuitOpen,
      },
      triggerMatrix,
      recentLogs,
      summary: {
        totalChannels: 3,
        activeChannels: 1 + activeExternalCount,
        totalTriggers: triggerMatrix.length,
      },
    };
  }

  async updateEmailConfig(
    actorUserId: string,
    dto: UpdateEmailChannelDto,
    hostGuardOptions?: { allowedPrivateHosts?: string[]; dnsLookup?: any },
  ) {
    const existing = await this.getOrCreateConfig();
    const needsRekey = this.computeNeedsRekey(existing);
    const hasNewSecret = Boolean(dto.emailSecret && dto.emailSecret.trim().length > 0);

    if (dto.emailEnabled && needsRekey && !hasNewSecret) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Kunci enkripsi server telah berubah. Masukkan ulang kata sandi SMTP atau Kunci API Email baru sebelum mengaktifkan saluran Email.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const willHaveSecret = hasNewSecret || Boolean(existing.encryptedEmailSecret);
    if (dto.emailEnabled && !willHaveSecret) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Kata sandi SMTP atau Kunci API Email wajib diisi sebelum mengaktifkan saluran Email.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const fromAddress = String(dto.emailFromAddress || '').trim();
    if (dto.emailEnabled && !fromAddress) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Alamat Email Pengirim wajib diisi sebelum mengaktifkan saluran Email.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const replyTo = String(dto.emailReplyTo || '').trim();
    if (replyTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyTo)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Format alamat Email Balas (Reply-To) tidak valid.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    let normalizedSmtpHost: string | null = null;
    const smtpPort = dto.smtpPort ?? (dto.emailTransport === EmailTransportType.SMTP ? 587 : 443);

    if (dto.emailTransport === EmailTransportType.SMTP) {
      const rawHost = String(dto.smtpHost || '').trim();
      if (dto.emailEnabled || rawHost) {
        const hostCheck = await validateOutboundSmtpHost(rawHost, smtpPort, hostGuardOptions);
        if (!hostCheck.ok) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: hostCheck.reason,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        normalizedSmtpHost = hostCheck.normalizedHost;
      }
    }

    let encryptedEmailSecret = existing.encryptedEmailSecret;
    let emailSecretLast4 = existing.emailSecretLast4;
    let encryptionKeyFingerprint = existing.encryptionKeyFingerprint;

    if (hasNewSecret) {
      const enc = encryptNotificationSecret(dto.emailSecret!);
      if (!enc.ok) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: enc.message,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      encryptedEmailSecret = enc.encrypted;
      emailSecretLast4 = enc.last4;
      encryptionKeyFingerprint = enc.fingerprint;
    }

    const updated = await (this.prisma as any).notificationChannelConfig.update({
      where: { id: existing.id },
      data: {
        emailEnabled: dto.emailEnabled,
        emailTransport: dto.emailTransport,
        emailPresetCode: dto.emailPresetCode,
        smtpHost: normalizedSmtpHost,
        smtpPort,
        smtpSecure: Boolean(dto.smtpSecure),
        smtpUsername: String(dto.smtpUsername || '').trim() || null,
        encryptedEmailSecret,
        emailSecretLast4,
        emailFromName: String(dto.emailFromName || 'WorkPulse').trim(),
        emailFromAddress: fromAddress || null,
        emailReplyTo: replyTo || null,
        emailTimeoutMs: dto.emailTimeoutMs ?? 8000,
        encryptionKeyFingerprint,
        // Reset circuit breaker saat konfigurasi diperbarui
        emailConsecutiveFailures: 0,
        emailCircuitOpenUntil: null,
        updatedByUserId: actorUserId,
      },
    });

    await this.writeConfigAuditLog(actorUserId, 'NOTIFICATION_EMAIL_CONFIG_UPDATED', updated.id, {
      emailEnabled: updated.emailEnabled,
      emailTransport: updated.emailTransport,
      emailPresetCode: updated.emailPresetCode,
      smtpHost: updated.smtpHost,
      smtpPort: updated.smtpPort,
      emailFromAddress: updated.emailFromAddress,
      secretRotated: hasNewSecret,
    });

    return this.getChannelView(CanonicalRole.SYSTEM_ADMIN);
  }

  async deleteEmailSecret(actorUserId: string) {
    const existing = await this.getOrCreateConfig();
    const updated = await (this.prisma as any).notificationChannelConfig.update({
      where: { id: existing.id },
      data: {
        emailEnabled: false,
        encryptedEmailSecret: null,
        emailSecretLast4: null,
        emailLastTestStatus: null,
        emailLastTestMessage: null,
        emailLastTestLatencyMs: null,
        emailLastTestedAt: null,
        emailConsecutiveFailures: 0,
        emailCircuitOpenUntil: null,
        updatedByUserId: actorUserId,
      },
    });

    await this.writeConfigAuditLog(actorUserId, 'NOTIFICATION_EMAIL_SECRET_DELETED', updated.id, {
      emailEnabled: false,
      secretDeleted: true,
    });

    return this.getChannelView(CanonicalRole.SYSTEM_ADMIN);
  }

  async updateTelegramConfig(
    actorUserId: string,
    dto: UpdateTelegramChannelDto,
    clientFactory?: (botToken: string, timeoutMs: number) => TelegramBotClient,
  ) {
    const existing = await this.getOrCreateConfig();
    const needsRekey = this.computeNeedsRekey(existing);
    const hasNewToken = Boolean(dto.telegramBotToken && dto.telegramBotToken.trim().length > 0);

    if (dto.telegramEnabled && needsRekey && !hasNewToken) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Kunci enkripsi server telah berubah. Masukkan ulang Token Bot Telegram baru sebelum mengaktifkan saluran Telegram.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const willHaveToken = hasNewToken || Boolean(existing.encryptedTelegramBotToken);
    if (dto.telegramEnabled && !willHaveToken) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Token Bot Telegram dari @BotFather wajib diisi sebelum mengaktifkan saluran Telegram.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    let encryptedTelegramBotToken = existing.encryptedTelegramBotToken;
    let telegramBotTokenLast4 = existing.telegramBotTokenLast4;
    let encryptionKeyFingerprint = existing.encryptionKeyFingerprint;
    let plainTokenForVerify: string | null = null;

    if (hasNewToken) {
      const cleanedToken = dto.telegramBotToken!.trim();
      const enc = encryptNotificationSecret(cleanedToken);
      if (!enc.ok) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: enc.message,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      encryptedTelegramBotToken = enc.encrypted;
      telegramBotTokenLast4 = enc.last4;
      encryptionKeyFingerprint = enc.fingerprint;
      plainTokenForVerify = cleanedToken;
    } else if (existing.encryptedTelegramBotToken && !existing.telegramBotUsername) {
      const dec = decryptNotificationSecret(existing.encryptedTelegramBotToken);
      if (dec.ok) plainTokenForVerify = dec.secret;
    }

    const timeoutMs = dto.telegramTimeoutMs ?? existing.telegramTimeoutMs ?? 8000;

    // Simpan konfigurasi terlebih dahulu ke DB agar jaringan lambat ke Telegram tidak menggagalkan penyimpanan
    const saved = await (this.prisma as any).notificationChannelConfig.update({
      where: { id: existing.id },
      data: {
        telegramEnabled: dto.telegramEnabled,
        encryptedTelegramBotToken,
        telegramBotTokenLast4,
        telegramTimeoutMs: timeoutMs,
        encryptionKeyFingerprint,
        telegramConsecutiveFailures: 0,
        telegramCircuitOpenUntil: null,
        updatedByUserId: actorUserId,
      },
    });

    let detectedUsername = saved.telegramBotUsername;
    if (plainTokenForVerify) {
      const client = clientFactory
        ? clientFactory(plainTokenForVerify, 5000)
        : new TelegramBotClient({ botToken: plainTokenForVerify, timeoutMs: 5000 });
      const me = await client.getMe(5000);
      if (me.ok && me.bot) {
        detectedUsername = me.bot.username || detectedUsername;
        await (this.prisma as any).notificationChannelConfig.update({
          where: { id: saved.id },
          data: {
            telegramBotUsername: detectedUsername,
            telegramLastTestStatus: 'SUCCESS',
            telegramLastTestMessage: `Bot @${me.bot.username} berhasil terverifikasi.`,
            telegramLastTestLatencyMs: me.latencyMs,
            telegramLastTestedAt: this.clockService.now(),
          },
        });
      } else {
        await (this.prisma as any).notificationChannelConfig.update({
          where: { id: saved.id },
          data: {
            telegramLastTestStatus: 'FAILED',
            telegramLastTestMessage:
              me.errorMessage || 'Token tersimpan, namun verifikasi otomatis getMe belum berhasil.',
            telegramLastTestLatencyMs: me.latencyMs,
            telegramLastTestedAt: this.clockService.now(),
          },
        });
      }
    }

    await this.writeConfigAuditLog(actorUserId, 'NOTIFICATION_TELEGRAM_CONFIG_UPDATED', saved.id, {
      telegramEnabled: dto.telegramEnabled,
      telegramBotUsername: detectedUsername,
      tokenRotated: hasNewToken,
    });

    return this.getChannelView(CanonicalRole.SYSTEM_ADMIN);
  }

  async deleteTelegramSecret(
    actorUserId: string,
    clientFactory?: (botToken: string, timeoutMs: number) => TelegramBotClient,
  ) {
    const existing = await this.getOrCreateConfig();

    // Best-effort deleteWebhook ke Telegram sebelum menghapus token di DB
    if (existing.encryptedTelegramBotToken) {
      const dec = decryptNotificationSecret(existing.encryptedTelegramBotToken);
      if (dec.ok) {
        try {
          const client = clientFactory
            ? clientFactory(dec.secret, 5000)
            : new TelegramBotClient({ botToken: dec.secret, timeoutMs: 5000 });
          await client.deleteWebhook();
        } catch (err: any) {
          this.logger.warn(`deleteWebhook best-effort gagal saat hapus token: ${err?.message || err}`);
        }
      }
    }

    const updated = await (this.prisma as any).notificationChannelConfig.update({
      where: { id: existing.id },
      data: {
        telegramEnabled: false,
        encryptedTelegramBotToken: null,
        telegramBotTokenLast4: null,
        telegramBotUsername: null,
        encryptedWebhookSecret: null,
        telegramWebhookActive: false,
        telegramWebhookUrl: null,
        telegramLastTestStatus: null,
        telegramLastTestMessage: null,
        telegramLastTestLatencyMs: null,
        telegramLastTestedAt: null,
        telegramConsecutiveFailures: 0,
        telegramCircuitOpenUntil: null,
        updatedByUserId: actorUserId,
      },
    });

    await this.writeConfigAuditLog(actorUserId, 'NOTIFICATION_TELEGRAM_SECRET_DELETED', updated.id, {
      telegramEnabled: false,
      secretDeleted: true,
    });

    return this.getChannelView(CanonicalRole.SYSTEM_ADMIN);
  }

  async registerTelegramWebhook(
    actorUserId: string,
    clientFactory?: (botToken: string, timeoutMs: number) => TelegramBotClient,
  ) {
    const cfg = await this.getOrCreateConfig();
    if (!cfg.encryptedTelegramBotToken) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Simpan Token Bot Telegram terlebih dahulu sebelum mendaftarkan Webhook.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const dec = decryptNotificationSecret(cfg.encryptedTelegramBotToken);
    if (!dec.ok) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: dec.message,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const target = resolveBackendWebhookBaseUrl();
    if (!target.webhookUrl || !target.isHttps) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Pendaftaran Webhook Telegram memerlukan alamat HTTPS publik pada variabel BACKEND_PUBLIC_URL (atau APP_PUBLIC_URL untuk server kantor 1 domain). Untuk komputer lokal (localhost), gunakan tombol Sinkronkan Pesan Bot (Manual).',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const secretToken = generateRandomSecretToken(24);
    const encSecret = encryptNotificationSecret(secretToken);
    if (!encSecret.ok) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: encSecret.message,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const client = clientFactory
      ? clientFactory(dec.secret, cfg.telegramTimeoutMs)
      : new TelegramBotClient({ botToken: dec.secret, timeoutMs: cfg.telegramTimeoutMs });

    const res = await client.setWebhook({
      webhookUrl: target.webhookUrl,
      secretToken,
    });

    if (!res.ok) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: res.errorMessage || 'Gagal mendaftarkan Webhook ke Telegram.',
        statusCode: HttpStatus.BAD_GATEWAY,
      });
    }

    await (this.prisma as any).notificationChannelConfig.update({
      where: { id: cfg.id },
      data: {
        encryptedWebhookSecret: encSecret.encrypted,
        telegramWebhookActive: true,
        telegramWebhookUrl: target.webhookUrl,
        encryptionKeyFingerprint: encSecret.fingerprint,
        updatedByUserId: actorUserId,
      },
    });

    await this.writeConfigAuditLog(actorUserId, 'NOTIFICATION_TELEGRAM_WEBHOOK_REGISTERED', cfg.id, {
      webhookUrl: target.webhookUrl,
    });

    return {
      registered: true,
      webhookUrl: target.webhookUrl,
      latencyMs: res.latencyMs,
      configView: await this.getChannelView(CanonicalRole.SYSTEM_ADMIN),
    };
  }

  async deleteTelegramWebhook(
    actorUserId: string,
    clientFactory?: (botToken: string, timeoutMs: number) => TelegramBotClient,
  ) {
    const cfg = await this.getOrCreateConfig();
    if (cfg.encryptedTelegramBotToken) {
      const dec = decryptNotificationSecret(cfg.encryptedTelegramBotToken);
      if (dec.ok) {
        const client = clientFactory
          ? clientFactory(dec.secret, cfg.telegramTimeoutMs)
          : new TelegramBotClient({ botToken: dec.secret, timeoutMs: cfg.telegramTimeoutMs });
        await client.deleteWebhook();
      }
    }

    await (this.prisma as any).notificationChannelConfig.update({
      where: { id: cfg.id },
      data: {
        encryptedWebhookSecret: null,
        telegramWebhookActive: false,
        telegramWebhookUrl: null,
        updatedByUserId: actorUserId,
      },
    });

    await this.writeConfigAuditLog(actorUserId, 'NOTIFICATION_TELEGRAM_WEBHOOK_DELETED', cfg.id, {
      telegramWebhookActive: false,
    });

    return this.getChannelView(CanonicalRole.SYSTEM_ADMIN);
  }

  async updateTriggerMatrix(
    actorUserId: string,
    viewerRole: CanonicalRole | string,
    dto: UpdateTriggerMatrixDto,
  ) {
    const existing = await this.getOrCreateConfig();
    const currentMerged = mergeTriggerMatrix(existing.triggerMatrixJson);
    const nextMap: TriggerMatrixMap = {} as TriggerMatrixMap;

    for (const row of currentMerged) {
      nextMap[row.trigger] = { email: row.email, telegram: row.telegram };
    }

    const validCodes = new Set(CANONICAL_TRIGGER_MATRIX.map((c) => c.trigger));
    for (const item of dto.items || []) {
      const code = String(item.trigger || '').trim() as keyof TriggerMatrixMap;
      if (!validCodes.has(code)) continue;
      const def = CANONICAL_TRIGGER_MATRIX.find((c) => c.trigger === code)!;
      nextMap[code] = {
        email: def.emailLocked ? true : Boolean(item.email),
        telegram: Boolean(item.telegram),
      };
    }

    await (this.prisma as any).notificationChannelConfig.update({
      where: { id: existing.id },
      data: {
        triggerMatrixJson: nextMap,
        updatedByUserId: actorUserId,
      },
    });

    await this.writeConfigAuditLog(actorUserId, 'NOTIFICATION_TRIGGER_MATRIX_UPDATED', existing.id, {
      triggerMatrix: nextMap,
    });

    return this.getChannelView(viewerRole);
  }

  async recordTestOutcome(
    channel: 'EMAIL' | 'TELEGRAM',
    ok: boolean,
    message: string,
    latencyMs: number,
  ) {
    const cfg = await this.getOrCreateConfig();
    const now = this.clockService.now();
    if (channel === 'EMAIL') {
      await (this.prisma as any).notificationChannelConfig.update({
        where: { id: cfg.id },
        data: {
          emailLastTestStatus: ok ? 'SUCCESS' : 'FAILED',
          emailLastTestMessage: String(message || '').slice(0, 290),
          emailLastTestLatencyMs: latencyMs,
          emailLastTestedAt: now,
          ...(ok ? { emailConsecutiveFailures: 0, emailCircuitOpenUntil: null } : {}),
        },
      });
    } else {
      await (this.prisma as any).notificationChannelConfig.update({
        where: { id: cfg.id },
        data: {
          telegramLastTestStatus: ok ? 'SUCCESS' : 'FAILED',
          telegramLastTestMessage: String(message || '').slice(0, 290),
          telegramLastTestLatencyMs: latencyMs,
          telegramLastTestedAt: now,
          ...(ok ? { telegramConsecutiveFailures: 0, telegramCircuitOpenUntil: null } : {}),
        },
      });
    }
  }

  private async writeConfigAuditLog(
    actorUserId: string,
    actionCode: string,
    entityId: string,
    valueAfter: Record<string, any>,
  ) {
    if (!(this.prisma as any).auditLog?.create) return;
    try {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId,
          actionCode,
          relatedEntityType: 'notification_channel_configs',
          relatedEntityId: entityId,
          valueAfter,
        },
      });
    } catch {
      // Abaikan kegagalan audit sekunder agar konfigurasi tetap tersimpan
    }
  }

  maskTargetForLog(channel: NotificationChannel, rawTarget?: string | null): string | null {
    if (!rawTarget) return null;
    if (channel === NotificationChannel.EMAIL) return maskEmailAddress(rawTarget);
    if (channel === NotificationChannel.TELEGRAM) return maskTelegramChatId(rawTarget);
    return rawTarget;
  }
}
