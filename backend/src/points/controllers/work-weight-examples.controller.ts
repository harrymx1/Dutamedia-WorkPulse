import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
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
import { WorkWeightExamplesService } from '../services/work-weight-examples.service';
import {
  CreateWorkWeightExampleDto,
  SeedDivisionExamplesDto,
  UpdateWorkWeightExampleDto,
} from '../dto/work-weight-example.dto';

@Controller()
@UseGuards(AuthGuard, CsrfGuard, RolesGuard)
export class WorkWeightExamplesController {
  constructor(private readonly examplesService: WorkWeightExamplesService) {}

  /**
   * Daftar contoh bobot pekerjaan aktif untuk form harian karyawan (semua user login).
   */
  @Get(['points/examples', 'api/points/examples'])
  async getDivisionExamplesForDailyForm(
    @Req() req: any,
    @Query('function') fn?: string,
  ) {
    return this.examplesService.getDivisionExamplesForDailyForm(req.user.id, fn);
  }

  /**
   * Data manajemen contoh bobot pekerjaan per divisi (HEAD, HRGA, CEO_MANAGEMENT, SYSTEM_ADMIN).
   */
  @Get(['points/examples/manage', 'api/points/examples/manage'])
  @Roles(
    CanonicalRole.SYSTEM_ADMIN,
    CanonicalRole.CEO_MANAGEMENT,
    CanonicalRole.HRGA,
    CanonicalRole.HEAD,
  )
  async getManageExamples(
    @Req() req: any,
    @Query('function') fn?: string,
  ) {
    return this.examplesService.getManageExamples(req.user.id, fn);
  }

  @Post(['points/examples', 'api/points/examples'])
  @Roles(
    CanonicalRole.SYSTEM_ADMIN,
    CanonicalRole.CEO_MANAGEMENT,
    CanonicalRole.HRGA,
    CanonicalRole.HEAD,
  )
  async createExample(
    @Req() req: any,
    @Body() dto: CreateWorkWeightExampleDto,
  ) {
    return this.examplesService.createExample(req.user.id, dto, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post(['points/examples/seed-division', 'api/points/examples/seed-division'])
  @Roles(
    CanonicalRole.SYSTEM_ADMIN,
    CanonicalRole.CEO_MANAGEMENT,
    CanonicalRole.HRGA,
    CanonicalRole.HEAD,
  )
  async seedDivisionStarterExamples(
    @Req() req: any,
    @Body() dto: SeedDivisionExamplesDto,
  ) {
    return this.examplesService.seedDivisionStarterExamples(req.user.id, dto.function, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }

  @Patch(['points/examples/:id', 'api/points/examples/:id'])
  @Roles(
    CanonicalRole.SYSTEM_ADMIN,
    CanonicalRole.CEO_MANAGEMENT,
    CanonicalRole.HRGA,
    CanonicalRole.HEAD,
  )
  async updateExample(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateWorkWeightExampleDto,
  ) {
    return this.examplesService.updateExample(req.user.id, id, dto, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }

  @Delete(['points/examples/:id', 'api/points/examples/:id'])
  @Roles(
    CanonicalRole.SYSTEM_ADMIN,
    CanonicalRole.CEO_MANAGEMENT,
    CanonicalRole.HRGA,
    CanonicalRole.HEAD,
  )
  async deleteExample(@Req() req: any, @Param('id') id: string) {
    return this.examplesService.deleteExample(req.user.id, id, {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  }
}
