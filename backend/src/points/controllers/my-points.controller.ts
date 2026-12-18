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
import { AuthGuard } from '../../auth/guards/auth.guard';
import { CsrfGuard } from '../../auth/guards/csrf.guard';
import { MyPointsService } from '../services/my-points.service';
import {
  CreatePointDisputeDto,
  EscalatePointDisputeDto,
} from '../dto/my-points.dto';

@Controller()
@UseGuards(AuthGuard, CsrfGuard)
export class MyPointsController {
  constructor(private readonly myPointsService: MyPointsService) {}

  @Get(['points/me', 'api/points/me'])
  async getMyPointReport(
    @Req() req: any,
    @Query('periodMonth') periodMonth?: string,
  ) {
    return this.myPointsService.getMyPointReport(req.user.id, periodMonth);
  }

  @Post(['points/me/disputes', 'api/points/me/disputes'])
  async createPointDispute(
    @Req() req: any,
    @Body() dto: CreatePointDisputeDto,
  ) {
    return this.myPointsService.createPointDispute(req.user.id, dto, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post([
    'points/me/disputes/:id/escalate',
    'api/points/me/disputes/:id/escalate',
  ])
  async escalatePointDispute(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: EscalatePointDisputeDto,
  ) {
    return this.myPointsService.escalatePointDispute(req.user.id, id, dto, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }
}
