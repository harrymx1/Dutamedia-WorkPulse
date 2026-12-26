import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { CanonicalRole } from '@prisma/client';
import { AuthGuard } from '../../auth/guards/auth.guard';
import { CsrfGuard } from '../../auth/guards/csrf.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { TeamPointsRecapService } from '../services/team-points-recap.service';
import {
  CloseMonthlyPointsDto,
  CreateManualPointAdjustmentDto,
} from '../dto/team-points-recap.dto';

@Controller()
@UseGuards(AuthGuard, CsrfGuard, RolesGuard)
export class TeamPointsRecapController {
  constructor(private readonly recapService: TeamPointsRecapService) {}

  @Get(['points/team-recap', 'api/points/team-recap'])
  async getTeamPointsRecap(
    @Req() req: any,
    @Query('periodMonth') periodMonth?: string,
    @Query('division') division?: string,
    @Query('search') search?: string,
    @Query('category') category?: string,
  ) {
    return this.recapService.getTeamPointsRecap(req.user.id, {
      periodMonth,
      division,
      search,
      category,
    });
  }

  @Get(['points/team-recap/export', 'api/points/team-recap/export'])
  async exportTeamPointsCsv(
    @Req() req: any,
    @Query('periodMonth') periodMonth?: string,
    @Query('division') division?: string,
    @Query('search') search?: string,
    @Query('category') category?: string,
  ) {
    return this.recapService.exportTeamPointsCsv(req.user.id, {
      periodMonth,
      division,
      search,
      category,
    });
  }

  @Get(['points/team-recap/adjustment-context', 'api/points/team-recap/adjustment-context'])
  async getAdjustmentContext(
    @Req() req: any,
    @Query('targetUserId') targetUserId: string,
    @Query('periodMonth') periodMonth?: string,
  ) {
    return this.recapService.getAdjustmentContext(req.user.id, targetUserId, periodMonth);
  }

  @Post(['points/team-recap/adjustments', 'api/points/team-recap/adjustments'])
  async createManualPointAdjustment(
    @Req() req: any,
    @Body() dto: CreateManualPointAdjustmentDto,
  ) {
    return this.recapService.createManualPointAdjustment(req.user.id, dto, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post(['points/team-recap/close-period', 'api/points/team-recap/close-period'])
  @Roles(
    CanonicalRole.HRGA,
    CanonicalRole.CEO_MANAGEMENT,
    CanonicalRole.SYSTEM_ADMIN,
  )
  async closeMonthlyPeriod(
    @Req() req: any,
    @Body() dto: CloseMonthlyPointsDto,
  ) {
    return this.recapService.closeMonthlyPeriod(req.user.id, dto, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }
}
