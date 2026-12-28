import { Body, Controller, Delete, Get, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { CanonicalRole } from '@prisma/client';
import { AuthGuard } from '../../auth/guards/auth.guard';
import { CsrfGuard } from '../../auth/guards/csrf.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { AiConfigService } from '../services/ai-config.service';
import { TestAiAccuracyDto, UpdateAiProviderConfigDto } from '../dto/ai-config.dto';

@Controller(['admin/ai-config', 'api/admin/ai-config', 'api/v1/admin/ai-config'])
@UseGuards(AuthGuard, CsrfGuard, RolesGuard)
@Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
export class AiConfigController {
  constructor(private readonly aiConfigService: AiConfigService) {}

  @Get()
  async getConfig() {
    return this.aiConfigService.getConfig();
  }

  @Put()
  async updateConfig(@Req() req: any, @Body() dto: UpdateAiProviderConfigDto) {
    return this.aiConfigService.updateConfig(req.user.id, dto, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }

  @Delete('api-key')
  async deleteApiKey(@Req() req: any) {
    return this.aiConfigService.deleteApiKey(req.user.id, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post('test-connection')
  async testConnection() {
    return this.aiConfigService.testConnection();
  }

  @Post('test-accuracy')
  async testAccuracy(@Body() dto: TestAiAccuracyDto) {
    return this.aiConfigService.testDivisionAccuracy(dto.division);
  }

  @Get('stats')
  async getStats(@Query('periodMonth') periodMonth?: string) {
    return this.aiConfigService.getStats(periodMonth);
  }
}
