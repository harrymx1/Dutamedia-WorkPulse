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
import { DivisionService } from '../services/division.service';
import { CreateDivisionDto, UpdateDivisionDto } from '../dto/division.dto';

@Controller('api/v1')
@UseGuards(AuthGuard, CsrfGuard)
export class DivisionController {
  constructor(private readonly divisionService: DivisionService) {}

  @Get('organization/divisions')
  async listPublicDivisions(@Query('includeInactive') includeInactive?: string) {
    return await this.divisionService.listDivisions({
      includeInactive: includeInactive === 'true',
      includeUsage: false,
    });
  }

  @Get('admin/organization/divisions')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async listAdminDivisions(@Query('includeInactive') includeInactive?: string) {
    return await this.divisionService.listDivisions({
      includeInactive: includeInactive !== 'false',
      includeUsage: true,
    });
  }

  @Post('admin/organization/divisions')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async createDivision(
    @Body() dto: CreateDivisionDto,
    @CurrentUser('id') actorUserId: string,
  ) {
    return await this.divisionService.createDivision(dto, actorUserId);
  }

  @Patch('admin/organization/divisions/:id')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async updateDivision(
    @Param('id') id: string,
    @Body() dto: UpdateDivisionDto,
    @CurrentUser('id') actorUserId: string,
  ) {
    return await this.divisionService.updateDivision(id, dto, actorUserId);
  }

  @Delete('admin/organization/divisions/:id')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async deleteDivision(
    @Param('id') id: string,
    @CurrentUser('id') actorUserId: string,
  ) {
    return await this.divisionService.deleteDivision(id, actorUserId);
  }
}
