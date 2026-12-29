import { Body, Controller, Headers, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Public } from '../../auth/decorators/public.decorator';
import { BypassEnvelope } from '../../common/decorators/bypass-envelope.decorator';
import { TelegramLinkService } from '../services/telegram-link.service';
import { TelegramUpdateItem } from '../adapters/telegram-bot.client';

@Controller(['api/v1/webhooks/telegram', 'webhooks/telegram'])
export class TelegramWebhookController {
  constructor(private readonly telegramLinkService: TelegramLinkService) {}

  @Public()
  @BypassEnvelope()
  @Post()
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Headers('x-telegram-bot-api-secret-token') secretHeader: string | undefined,
    @Body() body: Record<string, any>,
  ) {
    return this.telegramLinkService.handleWebhookUpdate(
      secretHeader,
      body as TelegramUpdateItem,
    );
  }
}
