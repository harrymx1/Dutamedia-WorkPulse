import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { CanonicalRole } from '@prisma/client';
import { NotificationService } from '../services/notification.service';
import { NotificationChannelConfigService } from '../services/notification-channel-config.service';
import { OutboundNotificationService } from '../services/outbound-notification.service';
import { TelegramLinkService } from '../services/telegram-link.service';
import {
  TestChannelDeliveryDto,
  UpdateEmailChannelDto,
  UpdateTelegramChannelDto,
  UpdateTriggerMatrixDto,
} from '../dto/notification-channel-config.dto';
import { AuthGuard } from '../../auth/guards/auth.guard';
import { CsrfGuard } from '../../auth/guards/csrf.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@Controller(['notifications', 'api/notifications', 'api/v1/notifications'])
@UseGuards(AuthGuard, CsrfGuard)
export class NotificationController {
  constructor(
    private readonly notificationService: NotificationService,
    private readonly channelConfigService: NotificationChannelConfigService,
    private readonly outboundNotificationService: OutboundNotificationService,
    private readonly telegramLinkService: TelegramLinkService,
  ) {}

  @Get()
  async getUserNotifications(
    @Req() req: any,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    return this.notificationService.getUserNotifications(
      req.user.id,
      unreadOnly === 'true',
    );
  }

  @Get('unread-count')
  async getUnreadCount(@Req() req: any) {
    const result = await this.notificationService.getUserNotifications(req.user.id);
    return { unreadCount: result.unreadCount };
  }

  @Post(['read-all', 'mark-all-read'])
  async markAllAsRead(@Req() req: any) {
    return this.notificationService.markAllAsRead(req.user.id);
  }

  @Post(':id/read')
  async markAsRead(@Req() req: any, @Param('id') id: string) {
    return this.notificationService.markAsRead(req.user.id, id);
  }

  // --- Koneksi Telegram Mandiri Karyawan (/profile) ---

  @Get('telegram/status')
  async getMyTelegramStatus(@Req() req: any) {
    return this.telegramLinkService.getUserTelegramStatus(req.user.id);
  }

  @Post('telegram/link-token')
  async createMyTelegramLinkToken(@Req() req: any) {
    return this.telegramLinkService.createLinkToken(req.user.id);
  }

  @Post('telegram/test-me')
  async sendMyTelegramSelfTest(@Req() req: any) {
    return this.telegramLinkService.sendSelfTestMessage(req.user.id);
  }

  @Delete('telegram/unlink')
  async unlinkMyTelegram(@Req() req: any) {
    return this.telegramLinkService.unlinkMyTelegram(req.user.id);
  }

  // --- Pengaturan Saluran Notifikasi (/admin/notifications) ---

  @Get('channels')
  @UseGuards(RolesGuard)
  @Roles(
    CanonicalRole.SYSTEM_ADMIN,
    CanonicalRole.HRGA,
    CanonicalRole.CEO_MANAGEMENT,
  )
  async getChannelConfigurations(@Req() req: any) {
    return this.channelConfigService.getChannelView(req.user?.role);
  }

  @Put('channels/email')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
  async updateEmailChannel(
    @Req() req: any,
    @Body() dto: UpdateEmailChannelDto,
  ) {
    return this.channelConfigService.updateEmailConfig(req.user.id, dto);
  }

  @Delete('channels/email/secret')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
  async deleteEmailChannelSecret(@Req() req: any) {
    return this.channelConfigService.deleteEmailSecret(req.user.id);
  }

  @Put('channels/telegram')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
  async updateTelegramChannel(
    @Req() req: any,
    @Body() dto: UpdateTelegramChannelDto,
  ) {
    return this.channelConfigService.updateTelegramConfig(req.user.id, dto);
  }

  @Delete('channels/telegram/secret')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
  async deleteTelegramChannelSecret(@Req() req: any) {
    return this.channelConfigService.deleteTelegramSecret(req.user.id);
  }

  @Post('channels/telegram/webhook/register')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
  async registerTelegramWebhook(@Req() req: any) {
    return this.channelConfigService.registerTelegramWebhook(req.user.id);
  }

  @Delete('channels/telegram/webhook')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
  async deleteTelegramWebhook(@Req() req: any) {
    return this.channelConfigService.deleteTelegramWebhook(req.user.id);
  }

  @Post('channels/telegram/sync-manual')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
  async syncTelegramManual() {
    return this.telegramLinkService.syncUpdatesManually();
  }

  @Put('channels/trigger-matrix')
  @UseGuards(RolesGuard)
  @Roles(
    CanonicalRole.SYSTEM_ADMIN,
    CanonicalRole.HRGA,
    CanonicalRole.CEO_MANAGEMENT,
  )
  async updateTriggerMatrix(
    @Req() req: any,
    @Body() dto: UpdateTriggerMatrixDto,
  ) {
    return this.channelConfigService.updateTriggerMatrix(
      req.user.id,
      req.user?.role,
      dto,
    );
  }

  @Post(['channels/test', 'test-delivery'])
  @UseGuards(RolesGuard)
  @Roles(
    CanonicalRole.SYSTEM_ADMIN,
    CanonicalRole.HRGA,
    CanonicalRole.CEO_MANAGEMENT,
  )
  async testChannelDelivery(
    @Req() req: any,
    @Body() dto: TestChannelDeliveryDto,
  ) {
    return this.outboundNotificationService.sendRealChannelTest({
      actorUserId: req.user.id,
      channel: dto.channel,
      recipient: dto.recipient,
      eventType: dto.eventType,
    });
  }

  // Kompatibilitas aman untuk cache browser lama (tidak 404)
  @Post('push-subscription')
  async registerPushSubscription() {
    return {
      success: false,
      message: 'Saluran Browser Push telah digantikan oleh Telegram Bot.',
    };
  }
}
