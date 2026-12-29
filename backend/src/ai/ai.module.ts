import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { PolicyModule } from '../policy/policy.module';
import { NotificationModule } from '../notification/notification.module';
import { ClockService } from '../common/time/clock.service';
import { OpenAiCompatibleAdapter } from './adapters/openai-compatible.adapter';
import { GeminiAiAdapter } from './adapters/gemini.adapter';
import { AnthropicAiAdapter } from './adapters/anthropic.adapter';
import { AiConfigService } from './services/ai-config.service';
import { AiWeightRecommendationService } from './services/ai-weight-recommendation.service';
import { AiConfigController } from './controllers/ai-config.controller';
import { AiWeightRecommendationController } from './controllers/ai-weight-recommendation.controller';

@Module({
  imports: [PrismaModule, AuthModule, PolicyModule, NotificationModule],
  controllers: [AiConfigController, AiWeightRecommendationController],
  providers: [
    ClockService,
    OpenAiCompatibleAdapter,
    GeminiAiAdapter,
    AnthropicAiAdapter,
    AiConfigService,
    AiWeightRecommendationService,
  ],
  exports: [AiConfigService, AiWeightRecommendationService],
})
export class AiModule {}
