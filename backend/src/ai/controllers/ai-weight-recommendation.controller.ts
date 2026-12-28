import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../../auth/guards/auth.guard';
import { CsrfGuard } from '../../auth/guards/csrf.guard';
import { AiWeightRecommendationService } from '../services/ai-weight-recommendation.service';
import { SuggestTaskWeightDto } from '../dto/ai-suggest-weight.dto';

@Controller(['points/ai-suggest-weight', 'api/points/ai-suggest-weight'])
@UseGuards(AuthGuard, CsrfGuard)
export class AiWeightRecommendationController {
  constructor(private readonly recommendationService: AiWeightRecommendationService) {}

  @Post()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async suggestWeight(@Req() req: any, @Body() dto: SuggestTaskWeightDto) {
    return this.recommendationService.suggestWeightForUser(req.user.id, dto);
  }
}
