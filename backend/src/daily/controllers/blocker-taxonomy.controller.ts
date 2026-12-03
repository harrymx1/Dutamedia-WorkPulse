import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { CanonicalRole } from '@prisma/client';
import { AuthGuard } from '../../auth/guards/auth.guard';
import { CsrfGuard } from '../../auth/guards/csrf.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { BlockerTaxonomyService } from '../services/blocker-taxonomy.service';
import {
  AssignBlockerCategoryOwnerDto,
  CreateBlockerCategoryDto,
  CreateBlockerImpactDto,
  ReorderBlockerCategoryGroupsDto,
  UpdateBlockerCategoryDto,
  UpdateBlockerImpactDto,
} from '../dto/blocker-taxonomy.dto';

@Controller()
@UseGuards(AuthGuard, CsrfGuard, RolesGuard)
export class BlockerTaxonomyController {
  constructor(private readonly taxonomyService: BlockerTaxonomyService) {}

  /**
   * Daftar kategori & dampak Blocker aktif untuk semua pengguna terautentikasi.
   */
  @Get(['blockers/taxonomy', 'api/blockers/taxonomy'])
  async getPublicTaxonomy() {
    return this.taxonomyService.getPublicTaxonomy();
  }

  /**
   * Master data lengkap untuk halaman Administrasi Kategori & Dampak Blocker.
   */
  @Get(['admin/blocker-taxonomy', 'api/admin/blocker-taxonomy'])
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async getAdminTaxonomy() {
    return this.taxonomyService.getAdminTaxonomy();
  }

  @Post(['admin/blocker-taxonomy/categories', 'api/admin/blocker-taxonomy/categories'])
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async createCategory(@Req() req: any, @Body() dto: CreateBlockerCategoryDto) {
    return this.taxonomyService.createCategory(req.user.id, dto);
  }

  @Patch(['admin/blocker-taxonomy/categories/:id', 'api/admin/blocker-taxonomy/categories/:id'])
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async updateCategory(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateBlockerCategoryDto,
  ) {
    return this.taxonomyService.updateCategory(req.user.id, id, dto);
  }

  @Patch(['admin/blocker-taxonomy/groups/reorder', 'api/admin/blocker-taxonomy/groups/reorder'])
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async reorderCategoryGroups(
    @Req() req: any,
    @Body() dto: ReorderBlockerCategoryGroupsDto,
  ) {
    return this.taxonomyService.reorderCategoryGroups(req.user.id, dto);
  }

  @Post(['admin/blocker-taxonomy/impacts', 'api/admin/blocker-taxonomy/impacts'])
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async createImpact(@Req() req: any, @Body() dto: CreateBlockerImpactDto) {
    return this.taxonomyService.createImpact(req.user.id, dto);
  }

  @Patch(['admin/blocker-taxonomy/impacts/:id', 'api/admin/blocker-taxonomy/impacts/:id'])
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async updateImpact(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateBlockerImpactDto,
  ) {
    return this.taxonomyService.updateImpact(req.user.id, id, dto);
  }

  @Post([
    'admin/blocker-taxonomy/categories/:code/owner',
    'api/admin/blocker-taxonomy/categories/:code/owner',
  ])
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async assignCategoryOwner(
    @Req() req: any,
    @Param('code') code: string,
    @Body() dto: AssignBlockerCategoryOwnerDto,
  ) {
    return this.taxonomyService.assignCategoryOwner(req.user.id, code, dto);
  }

  @Delete([
    'admin/blocker-taxonomy/category-owners/:id',
    'api/admin/blocker-taxonomy/category-owners/:id',
  ])
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.HRGA, CanonicalRole.CEO_MANAGEMENT)
  async revokeCategoryOwner(@Req() req: any, @Param('id') id: string) {
    return this.taxonomyService.revokeCategoryOwner(req.user.id, id);
  }
}
