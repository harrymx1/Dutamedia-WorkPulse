import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { PolicyService } from '../services/policy.service';
import { CreatePolicyVersionDto } from '../dto/create-policy-version.dto';
import { AssignPolicyOwnerDto } from '../dto/assign-policy-owner.dto';
import { UpdatePolicyOwnerDto } from '../dto/update-policy-owner.dto';
import { AuthGuard } from '../../auth/guards/auth.guard';
import { CsrfGuard } from '../../auth/guards/csrf.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CanonicalRole, PolicyCategory } from '@prisma/client';

@Controller(['policies', 'api/policies', 'api/v1/policies', 'v1/policies'])
@UseGuards(AuthGuard, CsrfGuard, RolesGuard)
export class PolicyController {
  constructor(private readonly policyService: PolicyService) {}

  @Get()
  async getAllActivePolicies(
    @Req() req: any,
    @Query('date') date?: string,
  ) {
    await this.policyService.assertCanViewPolicies(req.user);
    const targetDate = date ? new Date(date) : undefined;
    return this.policyService.getAllActivePolicies(targetDate);
  }

  @Get('audit')
  async getAuditTrail(
    @Req() req: any,
    @Query('category') category?: PolicyCategory,
  ) {
    await this.policyService.assertCanViewPolicies(req.user);
    return this.policyService.getAuditTrail(category);
  }

  @Get('owners')
  async getPolicyOwners(@Req() req: any) {
    await this.policyService.assertCanViewPolicies(req.user);
    return this.policyService.getPolicyOwners();
  }

  @Post()
  async createPolicyVersion(
    @Body() dto: CreatePolicyVersionDto,
    @Req() req: any,
  ) {
    const actorUserId = req.user.id;
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    };
    return this.policyService.createPolicyVersion(actorUserId, dto, meta);
  }

  @Post('owners')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
  async assignPolicyOwner(
    @Body() dto: AssignPolicyOwnerDto,
    @Req() req: any,
  ) {
    const actorUserId = req.user.id;
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    };
    return this.policyService.assignPolicyOwner(actorUserId, dto, meta);
  }

  @Put('owners/:id')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
  async updatePolicyOwner(
    @Param('id') id: string,
    @Body() dto: UpdatePolicyOwnerDto,
    @Req() req: any,
  ) {
    const actorUserId = req.user.id;
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    };
    return this.policyService.updatePolicyOwner(actorUserId, id, dto, meta);
  }

  @Patch('owners/:id')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
  async updatePolicyOwnerPatch(
    @Param('id') id: string,
    @Body() dto: UpdatePolicyOwnerDto,
    @Req() req: any,
  ) {
    const actorUserId = req.user.id;
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    };
    return this.policyService.updatePolicyOwner(actorUserId, id, dto, meta);
  }

  @Delete('owners/:id')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
  async revokePolicyOwner(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    const actorUserId = req.user.id;
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    };
    return this.policyService.revokePolicyOwner(actorUserId, id, meta);
  }

  @Post('owners/:id/revoke')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
  async revokePolicyOwnerPost(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    const actorUserId = req.user.id;
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    };
    return this.policyService.revokePolicyOwner(actorUserId, id, meta);
  }

  @Post('seed')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN)
  async seedIllustrativePolicies(@Req() req: any) {
    const actorUserId = req.user.id;
    return this.policyService.seedIllustrativePolicies(actorUserId);
  }

  @Get('holidays')
  async listCompanyHolidays(@Req() req: any) {
    await this.policyService.assertCanViewPolicies(req.user);
    return this.policyService.listCompanyHolidays();
  }

  @Post('holidays')
  @UseGuards(RolesGuard)
  @Roles(
    CanonicalRole.SYSTEM_ADMIN,
    CanonicalRole.CEO_MANAGEMENT,
    CanonicalRole.HRGA,
  )
  async createCompanyHoliday(
    @Body() dto: { holidayDate: string; holidayName: string },
    @Req() req: any,
  ) {
    const actorUserId = req.user.id;
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    };
    return this.policyService.createCompanyHoliday(actorUserId, dto, meta);
  }

  @Delete('holidays/:id')
  @UseGuards(RolesGuard)
  @Roles(
    CanonicalRole.SYSTEM_ADMIN,
    CanonicalRole.CEO_MANAGEMENT,
    CanonicalRole.HRGA,
  )
  async deleteCompanyHoliday(@Param('id') id: string, @Req() req: any) {
    const actorUserId = req.user.id;
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
    };
    return this.policyService.deleteCompanyHoliday(actorUserId, id, meta);
  }
}

