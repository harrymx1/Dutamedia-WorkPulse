import {
  Body,
  Controller,
  Get,
  Param,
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
import { PointReviewsService } from '../services/point-reviews.service';
import {
  DirectorAlertDecisionDto,
  ResolveIntegrityAlertDto,
  ResolvePointDisputeDto,
  TaskPointDecisionDto,
} from '../dto/point-reviews.dto';

@Controller()
@UseGuards(AuthGuard, CsrfGuard, RolesGuard)
export class PointReviewsController {
  constructor(private readonly reviewsService: PointReviewsService) {}

  @Get(['points/reviews/summary', 'api/points/reviews/summary'])
  async getReviewSummary(@Req() req: any) {
    return this.reviewsService.getReviewSummary(req.user.id);
  }

  @Get(['points/reviews/pending', 'api/points/reviews/pending'])
  async getPendingDailyReviewCards(
    @Req() req: any,
    @Query('division') division?: string,
    @Query('search') search?: string,
  ) {
    return this.reviewsService.getPendingDailyReviewCards(req.user.id, {
      division,
      search,
    });
  }

  @Get(['points/reviews/reviewed', 'api/points/reviews/reviewed'])
  async getReviewedDailyCards(
    @Req() req: any,
    @Query('periodMonth') periodMonth?: string,
    @Query('division') division?: string,
    @Query('search') search?: string,
  ) {
    return this.reviewsService.getReviewedDailyCards(req.user.id, {
      periodMonth,
      division,
      search,
    });
  }

  @Post([
    'points/reviews/tasks/:entityType/:entityId/decision',
    'api/points/reviews/tasks/:entityType/:entityId/decision',
  ])
  async submitTaskDecision(
    @Req() req: any,
    @Param('entityType') entityType: 'commitments' | 'additional_works' | 'overtime_reports',
    @Param('entityId') entityId: string,
    @Body() dto: TaskPointDecisionDto,
  ) {
    return this.reviewsService.submitTaskDecision(req.user.id, entityType, entityId, dto, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post([
    'points/reviews/daily-records/:dailyRecordId/approve-all',
    'api/points/reviews/daily-records/:dailyRecordId/approve-all',
  ])
  async approveAllForDailyRecord(
    @Req() req: any,
    @Param('dailyRecordId') dailyRecordId: string,
  ) {
    return this.reviewsService.approveAllForDailyRecord(req.user.id, dailyRecordId, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }

  @Get(['points/reviews/alerts', 'api/points/reviews/alerts'])
  @Roles(
    CanonicalRole.HEAD,
    CanonicalRole.HRGA,
    CanonicalRole.CEO_MANAGEMENT,
    CanonicalRole.SYSTEM_ADMIN,
  )
  async getIntegrityAlerts(
    @Req() req: any,
    @Query('status') status?: string,
  ) {
    return this.reviewsService.getIntegrityAlerts(req.user.id, status);
  }

  @Post(['points/reviews/alerts/:id/resolve', 'api/points/reviews/alerts/:id/resolve'])
  @Roles(CanonicalRole.HEAD, CanonicalRole.CEO_MANAGEMENT)
  async resolveIntegrityAlert(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ResolveIntegrityAlertDto,
  ) {
    return this.reviewsService.resolveIntegrityAlert(req.user.id, id, dto, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }

  @Get(['points/reviews/director-queue', 'api/points/reviews/director-queue'])
  @Roles(CanonicalRole.CEO_MANAGEMENT)
  async getDirectorApprovalQueue(@Req() req: any) {
    return this.reviewsService.getDirectorApprovalQueue(req.user.id);
  }

  @Post([
    'points/reviews/alerts/:id/director-decision',
    'api/points/reviews/alerts/:id/director-decision',
  ])
  @Roles(CanonicalRole.CEO_MANAGEMENT)
  async submitDirectorAlertDecision(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: DirectorAlertDecisionDto,
  ) {
    return this.reviewsService.submitDirectorAlertDecision(req.user.id, id, dto, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }

  @Get(['points/reviews/disputes', 'api/points/reviews/disputes'])
  async getDisputesQueue(
    @Req() req: any,
    @Query('status') status?: 'ACTIVE' | 'ALL',
  ) {
    return this.reviewsService.getDisputesQueue(
      req.user.id,
      status === 'ALL' ? 'ALL' : 'ACTIVE',
    );
  }

  @Post(['points/reviews/disputes/:id/decision', 'api/points/reviews/disputes/:id/decision'])
  async resolveDispute(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ResolvePointDisputeDto,
  ) {
    return this.reviewsService.resolveDispute(req.user.id, id, dto, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }
}
