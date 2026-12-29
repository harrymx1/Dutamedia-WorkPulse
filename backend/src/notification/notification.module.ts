import { Module } from '@nestjs/common';
import { NotificationController } from './controllers/notification.controller';
import { TelegramWebhookController } from './controllers/telegram-webhook.controller';
import { NotificationService } from './services/notification.service';
import { NotificationChannelConfigService } from './services/notification-channel-config.service';
import { OutboundNotificationService } from './services/outbound-notification.service';
import { TelegramLinkService } from './services/telegram-link.service';
import { DailyReminderSchedulerService } from './services/daily-reminder-scheduler.service';
import { ClockService } from '../common/time/clock.service';
import { AuthModule } from '../auth/auth.module';
import { PolicyModule } from '../policy/policy.module';
import { SystemJobLockModule } from '../common/concurrency/system-job-lock.module';

@Module({
  imports: [AuthModule, PolicyModule, SystemJobLockModule],
  controllers: [NotificationController, TelegramWebhookController],
  providers: [
    NotificationService,
    NotificationChannelConfigService,
    OutboundNotificationService,
    TelegramLinkService,
    DailyReminderSchedulerService,
    ClockService,
  ],
  exports: [
    NotificationService,
    NotificationChannelConfigService,
    OutboundNotificationService,
    TelegramLinkService,
    DailyReminderSchedulerService,
  ],
})
export class NotificationModule {}
