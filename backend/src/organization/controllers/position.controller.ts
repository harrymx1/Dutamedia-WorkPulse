import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CanonicalRole } from '@prisma/client';
import { AuthGuard } from '../../auth/guards/auth.guard';
import { CsrfGuard } from '../../auth/guards/csrf.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { PositionService } from '../services/position.service';
import { CreatePositionDto, UpdatePositionDto } from '../dto/position.dto';

@Controller('api/v1')
@UseGuards(AuthGuard, CsrfGuard)
export class PositionController {
  constructor(private readonly positionService: PositionService) {}

  @Get('organization/positions')
  async listPublicPositions(
    @Query('includeInactive') includeInactive?: string,
    @Query('divisionCode') divisionCode?: string,
  ) {
    return await this.positionService.listPositions({
      includeInactive: includeInactive === 'true',
      divisionCode,
    });
  }

  @Get('admin/organization/positions')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async listAdminPositions(
    @Query('includeInactive') includeInactive?: string,
    @Query('divisionCode') divisionCode?: string,
    @Query('occupancy') occupancy?: 'ALL' | 'FILLED' | 'VACANT',
    @Query('search') search?: string,
  ) {
    return await this.positionService.listPositions({
      includeInactive: includeInactive === 'true',
      divisionCode,
      occupancy: occupancy || 'ALL',
      search,
    });
  }

  @Get('admin/organization/positions/:id/assignment-defaults')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async getAssignmentDefaults(@Param('id') id: string) {
    return await this.positionService.getAssignmentDefaults(id);
  }

  @Post('admin/organization/positions')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async createPosition(
    @Body() dto: CreatePositionDto,
    @CurrentUser('id') actorUserId: string,
  ) {
    return await this.positionService.createPosition(dto, actorUserId);
  }

  @Patch('admin/organization/positions/:id')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async updatePosition(
    @Param('id') id: string,
    @Body() dto: UpdatePositionDto,
    @CurrentUser('id') actorUserId: string,
  ) {
    return await this.positionService.updatePosition(id, dto, actorUserId);
  }

  @Delete('admin/organization/positions/:id')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async deletePosition(
    @Param('id') id: string,
    @CurrentUser('id') actorUserId: string,
  ) {
    return await this.positionService.deletePosition(id, actorUserId);
  }
}
