import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { TelegramLinkStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  maskTelegramChatId,
  resolveCompanyDisplayName,
} from '../constants/notification-presets';
import {
  decryptNotificationSecret,
  generateRandomSecretToken,
  hashSha256Hex,
  safeTimingEqual,
} from '../utils/notification-secret-crypto.util';
import { escapeTelegramHtml } from '../utils/notification-templates.util';
import { TelegramBotClient, TelegramUpdateItem } from '../adapters/telegram-bot.client';
import { NotificationChannelConfigService } from './notification-channel-config.service';

const LINK_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 menit

@Injectable()
export class TelegramLinkService {
  private readonly logger = new Logger(TelegramLinkService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly configService: NotificationChannelConfigService,
  ) {}

  async getUserTelegramStatus(userId: string) {
    const [user, cfg] = await Promise.all([
      (this.prisma as any).user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          telegramChatId: true,
          telegramUsername: true,
          telegramStatus: true,
          telegramConnectedAt: true,
        },
      }),
      this.configService.getOrCreateConfig(),
    ]);

    if (!user) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Akun pengguna tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    return {
      botConfigured: Boolean(cfg.telegramEnabled && cfg.encryptedTelegramBotToken && cfg.telegramBotUsername),
      botUsername: cfg.telegramBotUsername || null,
      webhookActive: Boolean(cfg.telegramWebhookActive),
      status: user.telegramStatus || TelegramLinkStatus.UNLINKED,
      telegramUsername: user.telegramUsername || null,
      chatIdMasked: maskTelegramChatId(user.telegramChatId),
      connectedAt: user.telegramConnectedAt?.toISOString() || null,
    };
  }

  async createLinkToken(userId: string) {
    const cfg = await this.configService.getOrCreateConfig();
    if (!cfg.telegramEnabled || !cfg.encryptedTelegramBotToken || !cfg.telegramBotUsername) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Bot Telegram kantor belum diaktifkan oleh Admin Sistem. Hubungi Admin atau HRGA terlebih dahulu.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const rawCode = generateRandomSecretToken(16);
    const tokenHash = hashSha256Hex(rawCode);
    const now = this.clockService.now();
    const expiresAt = new Date(now.getTime() + LINK_TOKEN_TTL_MS);

    await (this.prisma as any).telegramLinkToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
      },
    });

    const deepLinkUrl = `https://t.me/${cfg.telegramBotUsername}?start=${rawCode}`;
    return {
      deepLinkUrl,
      botUsername: cfg.telegramBotUsername,
      expiresAt: expiresAt.toISOString(),
      expiresInMinutes: 15,
    };
  }

  async unlinkMyTelegram(userId: string) {
    await (this.prisma as any).user.update({
      where: { id: userId },
      data: {
        telegramChatId: null,
        telegramUsername: null,
        telegramStatus: TelegramLinkStatus.UNLINKED,
        telegramConnectedAt: null,
      },
    });
    return { unlinked: true };
  }

  async sendSelfTestMessage(
    userId: string,
    clientFactory?: (botToken: string, timeoutMs: number) => TelegramBotClient,
  ) {
    const [user, cfg] = await Promise.all([
      (this.prisma as any).user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, telegramChatId: true, telegramStatus: true },
      }),
      this.configService.getOrCreateConfig(),
    ]);

    if (!user?.telegramChatId || user.telegramStatus !== TelegramLinkStatus.CONNECTED) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Akun Telegram Anda belum terhubung. Klik Hubungkan Telegram terlebih dahulu.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (!cfg.telegramEnabled || !cfg.encryptedTelegramBotToken) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Saluran Telegram Bot sedang tidak aktif.',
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

    const client = clientFactory
      ? clientFactory(dec.secret, cfg.telegramTimeoutMs)
      : new TelegramBotClient({ botToken: dec.secret, timeoutMs: cfg.telegramTimeoutMs });

    const res = await client.sendMessage({
      chatId: user.telegramChatId,
      html: `<b>Uji Koneksi Telegram WorkPulse</b>\n\nHalo <b>${escapeTelegramHtml(user.fullName)}</b>, akun Telegram Anda sudah tersambung dengan WorkPulse ${escapeTelegramHtml(resolveCompanyDisplayName())}.`,
    });

    if (res.botBlocked) {
      await (this.prisma as any).user.update({
        where: { id: userId },
        data: { telegramStatus: TelegramLinkStatus.BLOCKED },
      });
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Bot Telegram terdeteksi diblokir di akun Anda. Buka blokir bot lalu klik Hubungkan Ulang Telegram.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (!res.ok) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: res.errorMessage || 'Gagal mengirim pesan uji ke Telegram.',
        statusCode: HttpStatus.BAD_GATEWAY,
      });
    }

    return {
      sent: true,
      latencyMs: res.latencyMs,
      message: 'Pesan uji berhasil dikirim ke akun Telegram Anda.',
    };
  }

  /**
   * Menangani update Webhook Telegram secara aman:
   * - Memverifikasi header X-Telegram-Bot-Api-Secret-Token dengan timingSafeEqual.
   * - Menolak 401/403 HANYA jika header rahasia tidak cocok.
   * - Selalu mengembalikan { ok: true } untuk pesan sah (termasuk pesan non-/start) agar Telegram tidak mengulang 24 jam.
   */
  async handleWebhookUpdate(
    headerSecretToken: string | undefined,
    payload: TelegramUpdateItem,
    clientFactory?: (botToken: string, timeoutMs: number) => TelegramBotClient,
  ): Promise<{ ok: true; linked?: boolean; ignored?: boolean }> {
    const cfg = await this.configService.getOrCreateConfig();
    if (!cfg.encryptedWebhookSecret) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Webhook Telegram belum terdaftar.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const decSecret = decryptNotificationSecret(cfg.encryptedWebhookSecret);
    if (!decSecret.ok || !safeTimingEqual(headerSecretToken || '', decSecret.secret)) {
      throw new AppException({
        code: ErrorCode.AUTH_UNAUTHENTICATED,
        message: 'Token rahasia Webhook Telegram tidak valid.',
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }

    const processed = await this.processSingleUpdate(payload, cfg, clientFactory);
    return { ok: true, ...processed };
  }

  /**
   * Sinkronisasi manual getUpdates khusus saat Webhook tidak aktif (mis. pengujian localhost).
   */
  async syncUpdatesManually(
    clientFactory?: (botToken: string, timeoutMs: number) => TelegramBotClient,
  ) {
    const cfg = await this.configService.getOrCreateConfig();
    if (cfg.telegramWebhookActive) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Webhook Telegram sedang aktif. Sinkronisasi manual hanya digunakan ketika Webhook belum aktif (misalnya di lingkungan lokal).',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    if (!cfg.encryptedTelegramBotToken) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Token Bot Telegram belum disimpan.',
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

    const client = clientFactory
      ? clientFactory(dec.secret, cfg.telegramTimeoutMs)
      : new TelegramBotClient({ botToken: dec.secret, timeoutMs: cfg.telegramTimeoutMs });

    const res = await client.getUpdates();
    if (!res.ok) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: res.errorMessage || 'Gagal mengambil pembaruan dari Telegram.',
        statusCode: HttpStatus.BAD_GATEWAY,
      });
    }

    let linkedCount = 0;
    for (const upd of res.updates) {
      const r = await this.processSingleUpdate(upd, cfg, clientFactory);
      if (r.linked) linkedCount += 1;
    }

    return {
      checkedUpdates: res.updates.length,
      linkedCount,
      message:
        linkedCount > 0
          ? `${linkedCount} akun Telegram karyawan berhasil disambungkan.`
          : `Diperiksa ${res.updates.length} pesan terbaru; belum ada kode tautan baru yang cocok.`,
    };
  }

  private async processSingleUpdate(
    update: TelegramUpdateItem,
    cfg: any,
    clientFactory?: (botToken: string, timeoutMs: number) => TelegramBotClient,
  ): Promise<{ linked?: boolean; ignored?: boolean }> {
    const msg = update?.message;
    const text = String(msg?.text || '').trim();
    const chatId = msg?.chat?.id !== undefined ? String(msg.chat.id) : '';
    const tgUsername = msg?.from?.username || msg?.chat?.username || null;

    if (!chatId || !text.startsWith('/start')) {
      return { ignored: true };
    }

    const parts = text.split(/\s+/);
    const rawCode = parts[1]?.trim();
    if (!rawCode) {
      await this.tryReply(
        cfg,
        chatId,
        `Halo! Untuk menyambungkan akun Telegram Anda ke WorkPulse ${escapeTelegramHtml(resolveCompanyDisplayName())}, buka halaman <b>Profil Saya</b> di WorkPulse lalu klik tombol <b>Hubungkan Telegram</b>.`,
        clientFactory,
      );
      return { ignored: true };
    }

    const tokenHash = hashSha256Hex(rawCode);
    const now = this.clockService.now();
    const linkRow = await (this.prisma as any).telegramLinkToken.findUnique({
      where: { tokenHash },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!linkRow || linkRow.usedAt || new Date(linkRow.expiresAt) < now) {
      await this.tryReply(
        cfg,
        chatId,
        'Kode tautan sudah kedaluwarsa atau pernah digunakan. Silakan klik ulang tombol <b>Hubungkan Telegram</b> di halaman Profil Saya pada WorkPulse.',
        clientFactory,
      );
      return { ignored: true };
    }

    // Pastikan chatId belum dipakai oleh akun WorkPulse lain (@unique)
    const conflictUser = await (this.prisma as any).user.findFirst({
      where: {
        telegramChatId: chatId,
        id: { not: linkRow.userId },
      },
      select: { id: true },
    });

    if (conflictUser) {
      await this.tryReply(
        cfg,
        chatId,
        'Akun Telegram ini sudah terhubung dengan akun WorkPulse lain. Putuskan tautan pada akun sebelumnya terlebih dahulu atau hubungi HRGA / Admin Sistem.',
        clientFactory,
      );
      return { ignored: true };
    }

    await (this.prisma as any).$transaction([
      (this.prisma as any).user.update({
        where: { id: linkRow.userId },
        data: {
          telegramChatId: chatId,
          telegramUsername: tgUsername,
          telegramStatus: TelegramLinkStatus.CONNECTED,
          telegramConnectedAt: now,
        },
      }),
      (this.prisma as any).telegramLinkToken.update({
        where: { id: linkRow.id },
        data: { usedAt: now },
      }),
    ]);

    await this.tryReply(
      cfg,
      chatId,
      `Halo <b>${escapeTelegramHtml(linkRow.user?.fullName || 'Rekan')}</b>, akun Telegram Anda berhasil terhubung dengan WorkPulse <b>${escapeTelegramHtml(resolveCompanyDisplayName())}</b>! Anda sekarang akan menerima pengingat dan pemberitahuan penting langsung di sini.`,
      clientFactory,
    );

    return { linked: true };
  }

  private async tryReply(
    cfg: any,
    chatId: string,
    html: string,
    clientFactory?: (botToken: string, timeoutMs: number) => TelegramBotClient,
  ) {
    if (!cfg?.encryptedTelegramBotToken) return;
    const dec = decryptNotificationSecret(cfg.encryptedTelegramBotToken);
    if (!dec.ok) return;
    try {
      const client = clientFactory
        ? clientFactory(dec.secret, 5000)
        : new TelegramBotClient({ botToken: dec.secret, timeoutMs: 5000 });
      await client.sendMessage({ chatId, html });
    } catch (err: any) {
      this.logger.warn(`Gagal membalas pesan Telegram: ${err?.message || err}`);
    }
  }
}
