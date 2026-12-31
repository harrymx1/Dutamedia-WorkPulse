import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { EmploymentStatus, UserStatus } from '@prisma/client';
import { DivisionService } from '../../organization/services/division.service';
import {
  formatDivisionLabel,
  getActiveDivisionCodes,
  normalizeDivisionCode,
} from '../../organization/constants/division.defaults';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { assertUserIsNotIntern } from '../../organization/utils/employment-status.util';
import { toJakartaDateOnly } from '../../common/time/date-only.util';
import {
  CANONICAL_FUNCTION_LABELS,
  DEFAULT_BLOCKER_CATEGORIES,
  DEFAULT_BLOCKER_IMPACTS,
  DYNAMIC_BLOCKER_IMPACT_LABELS,
  DYNAMIC_BLOCKER_TYPE_LABELS,
  syncDynamicBlockerTaxonomyRegistry,
} from '../constants/blocker-taxonomy.defaults';
import {
  AssignBlockerCategoryOwnerDto,
  CreateBlockerCategoryDto,
  CreateBlockerImpactDto,
  ReorderBlockerCategoryGroupsDto,
  UpdateBlockerCategoryDto,
  UpdateBlockerImpactDto,
} from '../dto/blocker-taxonomy.dto';

export function normalizeTaxonomyCode(rawInput: string): string {
  const cleaned = String(rawInput || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (cleaned.length < 2) {
    throw new AppException({
      code: ErrorCode.VALIDATION_FAILED,
      message: 'Kode taksonomi tidak valid (minimal 2 karakter huruf/angka).',
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }
  return cleaned.slice(0, 64);
}

const FALLBACK_GROUP_NAME = '5. Lainnya';
const FALLBACK_GROUP_ORDER = 999;

function compareCategoriesByGroupThenItem(a: any, b: any): number {
  const ga = Number(a.groupOrder ?? 100);
  const gb = Number(b.groupOrder ?? 100);
  if (ga !== gb) return ga - gb;
  const gNameCmp = String(a.groupName || '').localeCompare(String(b.groupName || ''));
  if (gNameCmp !== 0) return gNameCmp;
  const sa = Number(a.sortOrder ?? 100);
  const sb = Number(b.sortOrder ?? 100);
  if (sa !== sb) return sa - sb;
  return String(a.name || '').localeCompare(String(b.name || ''));
}

@Injectable()
export class BlockerTaxonomyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    @Optional() private readonly divisionService?: DivisionService,
  ) {}

  private async loadRawCategories(): Promise<any[]> {
    if ((this.prisma as any).blockerCategory?.findMany) {
      const rows = await (this.prisma as any).blockerCategory.findMany({
        orderBy: [{ groupOrder: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
      });
      if (Array.isArray(rows) && rows.length > 0) {
        return [...rows].sort(compareCategoriesByGroupThenItem);
      }
    }
    return DEFAULT_BLOCKER_CATEGORIES.map((c) => ({
      id: `default-cat-${c.code}`,
      ...c,
      isActive: true,
    })).sort(compareCategoriesByGroupThenItem);
  }

  private async generateUniqueCode(
    table: 'blockerCategory' | 'blockerImpactConfig',
    rawInput: string,
  ): Promise<string> {
    const base = normalizeTaxonomyCode(rawInput);
    const model = (this.prisma as any)[table];
    if (!model?.findUnique) {
      return base;
    }

    const existingBase = await model.findUnique({ where: { code: base } });
    if (!existingBase) {
      return base;
    }

    for (let suffix = 2; suffix <= 99; suffix++) {
      const tail = `_${suffix}`;
      const candidate = `${base.slice(0, 64 - tail.length)}${tail}`;
      const found = await model.findUnique({ where: { code: candidate } });
      if (!found) {
        return candidate;
      }
    }

    const fallbackTail = `_${Date.now().toString(36).toUpperCase()}`;
    return `${base.slice(0, 64 - fallbackTail.length)}${fallbackTail}`;
  }

  private resolveGroupOrderForGroupName(
    groupName: string,
    allCategories: any[],
    explicitGroupOrder?: number,
  ): number {
    if (groupName === FALLBACK_GROUP_NAME) {
      return FALLBACK_GROUP_ORDER;
    }
    if (explicitGroupOrder !== undefined) {
      return explicitGroupOrder;
    }
    const existingSameGroup = allCategories.find(
      (c) => String(c.groupName || '').trim().toLowerCase() === groupName.toLowerCase(),
    );
    if (existingSameGroup && existingSameGroup.groupOrder !== undefined) {
      return Number(existingSameGroup.groupOrder);
    }
    const nonFallbackOrders = allCategories
      .filter((c) => c.code !== 'OTHER' && c.groupName !== FALLBACK_GROUP_NAME && Number(c.groupOrder ?? 0) < 990)
      .map((c) => Number(c.groupOrder ?? 100));
    const maxOrder = nonFallbackOrders.length > 0 ? Math.max(...nonFallbackOrders) : 40;
    return Math.min(989, maxOrder + 10);
  }

  private computeNextSortOrderInGroup(groupName: string, allCategories: any[]): number {
    if (groupName === FALLBACK_GROUP_NAME) {
      return 10;
    }
    const sameGroupOrders = allCategories
      .filter(
        (c) =>
          String(c.groupName || '').trim().toLowerCase() === groupName.toLowerCase() &&
          c.code !== 'OTHER' &&
          Number(c.sortOrder ?? 0) < 900,
      )
      .map((c) => Number(c.sortOrder ?? 0));
    if (sameGroupOrders.length === 0) {
      return 10;
    }
    return Math.max(...sameGroupOrders) + 10;
  }

  private async loadRawImpacts(): Promise<any[]> {
    if ((this.prisma as any).blockerImpactConfig?.findMany) {
      const rows = await (this.prisma as any).blockerImpactConfig.findMany({
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      });
      if (Array.isArray(rows) && rows.length > 0) {
        return rows;
      }
    }
    return DEFAULT_BLOCKER_IMPACTS.map((i) => ({
      id: `default-imp-${i.code}`,
      ...i,
      isActive: true,
    }));
  }

  private syncRuntimeRegistry(categories: any[], impacts: any[]): void {
    const typeLabels: Record<string, string> = {};
    const impactLabels: Record<string, string> = {};
    const divisionRouting: Record<string, { function: string; label: string }> = {};

    for (const c of categories) {
      typeLabels[c.code] = c.name;
      if (c.defaultDivision) {
        divisionRouting[c.code] = {
          function: String(c.defaultDivision),
          label:
            formatDivisionLabel(c.defaultDivision) ||
            c.defaultDivisionLabel ||
            CANONICAL_FUNCTION_LABELS[c.defaultDivision] ||
            String(c.defaultDivision),
        };
      }
    }

    for (const i of impacts) {
      impactLabels[i.code] = `${i.name} (${i.meaning})`;
    }

    syncDynamicBlockerTaxonomyRegistry({
      typeLabels,
      impactLabels,
      divisionRouting,
    });
  }

  /**
   * Mengembalikan taksonomi Blocker untuk seluruh pengguna terautentikasi
   * (opsi aktif untuk formulir + peta label penuh agar tiket historis selalu terbaca rapi).
   */
  async getPublicTaxonomy() {
    const [allCategories, allImpacts] = await Promise.all([
      this.loadRawCategories(),
      this.loadRawImpacts(),
    ]);

    this.syncRuntimeRegistry(allCategories, allImpacts);

    const activeCategories = allCategories.filter((c) => c.isActive !== false);
    const activeImpacts = allImpacts.filter((i) => i.isActive !== false);

    const groupMap = new Map<string, { groupOrder: number; options: any[] }>();
    for (const cat of activeCategories) {
      const groupName = cat.groupName || FALLBACK_GROUP_NAME;
      const groupOrder = Number(cat.groupOrder ?? (groupName === FALLBACK_GROUP_NAME ? FALLBACK_GROUP_ORDER : 100));
      if (!groupMap.has(groupName)) {
        groupMap.set(groupName, { groupOrder, options: [] });
      }
      groupMap.get(groupName)!.options.push({
        id: cat.id,
        value: cat.code,
        code: cat.code,
        groupName,
        groupOrder,
        name: cat.name,
        examples: cat.examples,
        label: `${cat.name} — ${cat.examples}`,
        defaultDivision: cat.defaultDivision || null,
        defaultDivisionLabel: cat.defaultDivisionLabel || null,
        sortOrder: cat.sortOrder,
        isActive: true,
      });
    }

    const groups = Array.from(groupMap.entries())
      .map(([groupLabel, entry]) => ({
        groupLabel,
        groupOrder: entry.groupOrder,
        options: [...entry.options].sort(
          (a, b) => Number(a.sortOrder ?? 100) - Number(b.sortOrder ?? 100) || a.name.localeCompare(b.name),
        ),
      }))
      .sort(
        (a, b) =>
          a.groupOrder - b.groupOrder || a.groupLabel.localeCompare(b.groupLabel),
      );

    const impacts = activeImpacts.map((imp) => ({
      id: imp.id,
      value: imp.code,
      code: imp.code,
      name: imp.name,
      meaning: imp.meaning,
      examples: imp.examples,
      label: `${imp.name} — ${imp.meaning}`,
      sortOrder: imp.sortOrder,
      isActive: true,
    }));

    const allCategoryMeta: Record<
      string,
      { code: string; name: string; groupName: string; examples: string; isActive: boolean }
    > = {};
    for (const c of allCategories) {
      allCategoryMeta[c.code] = {
        code: c.code,
        name: c.name,
        groupName: c.groupName,
        examples: c.examples,
        isActive: c.isActive !== false,
      };
    }

    const allImpactMeta: Record<
      string,
      { code: string; name: string; meaning: string; examples: string; isActive: boolean }
    > = {};
    for (const i of allImpacts) {
      allImpactMeta[i.code] = {
        code: i.code,
        name: i.name,
        meaning: i.meaning,
        examples: i.examples,
        isActive: i.isActive !== false,
      };
    }

    return {
      groups,
      categories: groups.flatMap((g) => g.options),
      impacts,
      allCategoryMeta,
      allImpactMeta,
    };
  }

  /**
   * Mengembalikan seluruh master data Kategori & Dampak Blocker untuk halaman Administrasi,
   * lengkap dengan jumlah pemakaian tiket, PIC Penanggung Jawab Kategori aktif, dan daftar kandidat PIC.
   */
  async getAdminTaxonomy() {
    const today = toJakartaDateOnly(this.clockService.now());
    const [allCategories, allImpacts, activeOwners, tickets, eligibleUsers] = await Promise.all([
      this.loadRawCategories(),
      this.loadRawImpacts(),
      (this.prisma as any).blockerCategoryOwner?.findMany
        ? (this.prisma as any).blockerCategoryOwner.findMany({
            where: {
              effectiveDate: { lte: today },
              OR: [{ endDate: null }, { endDate: { gte: today } }],
            },
            include: {
              owner: { select: { id: true, fullName: true, email: true } },
            },
            orderBy: { effectiveDate: 'desc' },
          })
        : Promise.resolve([]),
      (this.prisma as any).blockerTicket?.findMany
        ? (this.prisma as any).blockerTicket.findMany({
            select: { type: true, impact: true, impacts: true },
          })
        : Promise.resolve([]),
      (this.prisma as any).user?.findMany
        ? (this.prisma as any).user.findMany({
            where: { status: UserStatus.ACTIVE },
            select: {
              id: true,
              fullName: true,
              email: true,
              orgAssignments: {
                where: { endDate: null },
                orderBy: { effectiveDate: 'desc' },
                take: 1,
                select: { jobTitle: true, function: true, role: true, employmentStatus: true },
              },
            },
            orderBy: { fullName: 'asc' },
          })
        : Promise.resolve([]),
    ]);

    this.syncRuntimeRegistry(allCategories, allImpacts);

    const catUsage = new Map<string, number>();
    const impUsage = new Map<string, number>();
    for (const t of tickets || []) {
      if (t.type) {
        catUsage.set(t.type, (catUsage.get(t.type) || 0) + 1);
      }
      const impList: string[] =
        Array.isArray(t.impacts) && t.impacts.length > 0
          ? t.impacts
          : t.impact
            ? [t.impact]
            : [];
      for (const imp of new Set(impList)) {
        impUsage.set(imp, (impUsage.get(imp) || 0) + 1);
      }
    }

    const ownerByCode = new Map<string, any>();
    for (const row of activeOwners || []) {
      if (!ownerByCode.has(row.blockerType)) {
        ownerByCode.set(row.blockerType, {
          assignmentId: row.id,
          userId: row.ownerUserId,
          fullName: row.owner?.fullName || 'Penanggung Jawab',
          email: row.owner?.email || '',
          assignmentReason: row.assignmentReason,
          effectiveDate:
            row.effectiveDate instanceof Date
              ? row.effectiveDate.toISOString().split('T')[0]
              : String(row.effectiveDate),
        });
      }
    }

    const categories = allCategories.map((c) => ({
      id: c.id,
      code: c.code,
      groupName: c.groupName,
      groupOrder: Number(c.groupOrder ?? (c.groupName === FALLBACK_GROUP_NAME || c.code === 'OTHER' ? FALLBACK_GROUP_ORDER : 100)),
      name: c.name,
      examples: c.examples,
      defaultDivision: c.defaultDivision || null,
      defaultDivisionLabel: c.defaultDivision
        ? formatDivisionLabel(c.defaultDivision) ||
          c.defaultDivisionLabel ||
          CANONICAL_FUNCTION_LABELS[c.defaultDivision] ||
          c.defaultDivision
        : null,
      sortOrder: c.sortOrder,
      isActive: c.isActive !== false,
      isSystemDefault: Boolean(c.isSystemDefault),
      ticketCount: catUsage.get(c.code) || 0,
      activeOwner: ownerByCode.get(c.code) || null,
    }));

    const impacts = allImpacts.map((i) => ({
      id: i.id,
      code: i.code,
      name: i.name,
      meaning: i.meaning,
      examples: i.examples,
      sortOrder: i.sortOrder,
      isActive: i.isActive !== false,
      isSystemDefault: Boolean(i.isSystemDefault),
      ticketCount: impUsage.get(i.code) || 0,
    }));

    const groupStatsMap = new Map<
      string,
      { groupName: string; groupOrder: number; count: number; isFallbackGroup: boolean }
    >();
    for (const c of categories) {
      const gName = c.groupName || FALLBACK_GROUP_NAME;
      const current = groupStatsMap.get(gName);
      const isFallback = gName === FALLBACK_GROUP_NAME || c.code === 'OTHER';
      if (!current) {
        groupStatsMap.set(gName, {
          groupName: gName,
          groupOrder: c.groupOrder,
          count: 1,
          isFallbackGroup: isFallback,
        });
      } else {
        current.count += 1;
        current.groupOrder = Math.min(current.groupOrder, c.groupOrder);
        if (isFallback) current.isFallbackGroup = true;
      }
    }

    const groupsMeta = Array.from(groupStatsMap.values()).sort(
      (a, b) => a.groupOrder - b.groupOrder || a.groupName.localeCompare(b.groupName),
    );
    const existingGroups = groupsMeta.map((g) => g.groupName);
    if (this.divisionService) {
      await this.divisionService.refreshRegistryFromDb();
    }
    const divisionOptions = getActiveDivisionCodes().map((value) => ({
      value,
      label: formatDivisionLabel(value),
    }));

    const eligibleOwners = (eligibleUsers || [])
      .filter((u: any) => {
        const latest = u.orgAssignments?.[0];
        return !latest || latest.employmentStatus !== EmploymentStatus.INTERN;
      })
      .map((u: any) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        jobTitle: u.orgAssignments?.[0]?.jobTitle || 'Karyawan',
        function: u.orgAssignments?.[0]?.function || null,
      }));

    return {
      categories,
      impacts,
      groupsMeta,
      existingGroups,
      divisionOptions,
      eligibleOwners,
    };
  }

  async createCategory(actorUserId: string, dto: CreateBlockerCategoryDto) {
    const trimmedName = dto.name.trim();
    const trimmedGroupName = dto.groupName.trim();
    const allCategories = await this.loadRawCategories();

    const duplicateName = allCategories.find(
      (c) => String(c.name || '').trim().toLowerCase() === trimmedName.toLowerCase(),
    );
    if (duplicateName) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Kategori dengan nama "${trimmedName}" sudah terdaftar. Gunakan nama lain.`,
        statusCode: HttpStatus.CONFLICT,
      });
    }

    let code: string;
    if (dto.code?.trim()) {
      code = normalizeTaxonomyCode(dto.code.trim());
      const existing = await (this.prisma as any).blockerCategory.findUnique({
        where: { code },
      });
      if (existing) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Kategori dengan kode "${code}" sudah terdaftar. Gunakan nama atau kode lain.`,
          statusCode: HttpStatus.CONFLICT,
        });
      }
    } else {
      code = await this.generateUniqueCode('blockerCategory', trimmedName);
    }

    const resolvedGroupOrder = this.resolveGroupOrderForGroupName(
      trimmedGroupName,
      allCategories,
      dto.groupOrder,
    );
    const resolvedSortOrder =
      dto.sortOrder ?? this.computeNextSortOrderInGroup(trimmedGroupName, allCategories);

    const defaultDivision = dto.defaultDivision
      ? this.divisionService
        ? await this.divisionService.assertValidActiveDivisionCode(
            dto.defaultDivision,
            'defaultDivision',
          )
        : normalizeDivisionCode(dto.defaultDivision)
      : null;
    const defaultDivisionLabel = defaultDivision
      ? formatDivisionLabel(defaultDivision) ||
        dto.defaultDivisionLabel?.trim() ||
        CANONICAL_FUNCTION_LABELS[defaultDivision] ||
        String(defaultDivision)
      : null;

    const created = await (this.prisma as any).blockerCategory.create({
      data: {
        code,
        groupName: trimmedGroupName,
        groupOrder: resolvedGroupOrder,
        name: trimmedName,
        examples: dto.examples.trim(),
        defaultDivision,
        defaultDivisionLabel,
        sortOrder: resolvedSortOrder,
        isActive: true,
        isSystemDefault: false,
        createdByUserId: actorUserId,
        updatedByUserId: actorUserId,
      },
    });

    await this.writeAuditLog(actorUserId, 'BLOCKER_CATEGORY_CREATED', created.id, null, {
      code: created.code,
      groupName: created.groupName,
      groupOrder: created.groupOrder,
      name: created.name,
      sortOrder: created.sortOrder,
      defaultDivision: created.defaultDivision,
    });

    const [cats, imps] = await Promise.all([this.loadRawCategories(), this.loadRawImpacts()]);
    this.syncRuntimeRegistry(cats, imps);

    return created;
  }

  async updateCategory(actorUserId: string, categoryId: string, dto: UpdateBlockerCategoryDto) {
    const existing = await (this.prisma as any).blockerCategory.findUnique({
      where: { id: categoryId },
    });

    if (!existing) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Kategori kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (existing.code === 'OTHER' && dto.isActive === false) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Kategori "Kendala Lainnya (OTHER)" wajib tetap aktif sebagai pilihan cadangan.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const allCategories = await this.loadRawCategories();

    if (dto.name !== undefined) {
      const trimmedName = dto.name.trim();
      const dupName = allCategories.find(
        (c) =>
          c.id !== categoryId &&
          String(c.name || '').trim().toLowerCase() === trimmedName.toLowerCase(),
      );
      if (dupName) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Kategori dengan nama "${trimmedName}" sudah terdaftar. Gunakan nama lain.`,
          statusCode: HttpStatus.CONFLICT,
        });
      }
    }

    let nextGroupOrder: number | undefined = dto.groupOrder;
    if (existing.code === 'OTHER') {
      nextGroupOrder = FALLBACK_GROUP_ORDER;
    } else if (dto.groupName !== undefined && dto.groupName.trim() !== existing.groupName && dto.groupOrder === undefined) {
      nextGroupOrder = this.resolveGroupOrderForGroupName(dto.groupName.trim(), allCategories);
    } else if (dto.groupName !== undefined && dto.groupName.trim() === FALLBACK_GROUP_NAME) {
      nextGroupOrder = FALLBACK_GROUP_ORDER;
    }

    const nextDivision =
      dto.defaultDivision !== undefined ? dto.defaultDivision : existing.defaultDivision;
    const nextDivisionLabel = nextDivision
      ? formatDivisionLabel(nextDivision) ||
        (dto.defaultDivisionLabel !== undefined
          ? dto.defaultDivisionLabel?.trim() ||
            CANONICAL_FUNCTION_LABELS[nextDivision] ||
            String(nextDivision)
          : CANONICAL_FUNCTION_LABELS[nextDivision] ||
            existing.defaultDivisionLabel ||
            String(nextDivision))
      : null;

    const updated = await (this.prisma as any).blockerCategory.update({
      where: { id: categoryId },
      data: {
        ...(dto.groupName !== undefined ? { groupName: dto.groupName.trim() } : {}),
        ...(nextGroupOrder !== undefined ? { groupOrder: nextGroupOrder } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.examples !== undefined ? { examples: dto.examples.trim() } : {}),
        ...(dto.defaultDivision !== undefined
          ? { defaultDivision: nextDivision, defaultDivisionLabel: nextDivisionLabel }
          : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        updatedByUserId: actorUserId,
      },
    });

    await this.writeAuditLog(
      actorUserId,
      'BLOCKER_CATEGORY_UPDATED',
      updated.id,
      {
        code: existing.code,
        groupName: existing.groupName,
        groupOrder: existing.groupOrder,
        name: existing.name,
        sortOrder: existing.sortOrder,
        defaultDivision: existing.defaultDivision,
        isActive: existing.isActive,
      },
      {
        code: updated.code,
        groupName: updated.groupName,
        groupOrder: updated.groupOrder,
        name: updated.name,
        sortOrder: updated.sortOrder,
        defaultDivision: updated.defaultDivision,
        isActive: updated.isActive,
      },
    );

    const [cats, imps] = await Promise.all([this.loadRawCategories(), this.loadRawImpacts()]);
    this.syncRuntimeRegistry(cats, imps);

    return updated;
  }

  async reorderCategoryGroups(actorUserId: string, dto: ReorderBlockerCategoryGroupsDto) {
    for (const item of dto.groups) {
      const groupName = item.groupName.trim();
      const targetOrder =
        groupName === FALLBACK_GROUP_NAME ? FALLBACK_GROUP_ORDER : item.groupOrder;

      if ((this.prisma as any).blockerCategory?.updateMany) {
        await (this.prisma as any).blockerCategory.updateMany({
          where: { groupName },
          data: {
            groupOrder: targetOrder,
            updatedByUserId: actorUserId,
          },
        });
      }
    }

    // Pastikan kategori cadangan OTHER tetap di posisi terbawah
    if ((this.prisma as any).blockerCategory?.updateMany) {
      await (this.prisma as any).blockerCategory.updateMany({
        where: { code: 'OTHER' },
        data: { groupOrder: FALLBACK_GROUP_ORDER, sortOrder: FALLBACK_GROUP_ORDER },
      });
    }

    const adminTaxonomy = await this.getAdminTaxonomy();
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const firstValidCategoryUuid = adminTaxonomy.categories.find(
      (c: any) => typeof c.id === 'string' && uuidPattern.test(c.id),
    )?.id;
    const auditEntityId =
      firstValidCategoryUuid ||
      (uuidPattern.test(actorUserId) ? actorUserId : '00000000-0000-0000-0000-000000000000');

    await this.writeAuditLog(
      actorUserId,
      'BLOCKER_CATEGORY_GROUPS_REORDERED',
      auditEntityId,
      null,
      dto.groups.map((g) => ({
        groupName: g.groupName.trim(),
        groupOrder: g.groupName.trim() === FALLBACK_GROUP_NAME ? FALLBACK_GROUP_ORDER : g.groupOrder,
      })),
    );

    return adminTaxonomy;
  }

  async createImpact(actorUserId: string, dto: CreateBlockerImpactDto) {
    const trimmedName = dto.name.trim();
    const allImpacts = await this.loadRawImpacts();
    const duplicateName = allImpacts.find(
      (i) => String(i.name || '').trim().toLowerCase() === trimmedName.toLowerCase(),
    );
    if (duplicateName) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Jenis dampak dengan nama "${trimmedName}" sudah terdaftar. Gunakan nama lain.`,
        statusCode: HttpStatus.CONFLICT,
      });
    }

    let code: string;
    if (dto.code?.trim()) {
      code = normalizeTaxonomyCode(dto.code.trim());
      const existing = await (this.prisma as any).blockerImpactConfig.findUnique({
        where: { code },
      });
      if (existing) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Dampak kendala dengan kode "${code}" sudah terdaftar. Gunakan nama atau kode lain.`,
          statusCode: HttpStatus.CONFLICT,
        });
      }
    } else {
      code = await this.generateUniqueCode('blockerImpactConfig', trimmedName);
    }

    const regularOrders = allImpacts
      .filter((i) => Number(i.sortOrder ?? 0) < 900)
      .map((i) => Number(i.sortOrder ?? 0));
    const nextImpactOrder = regularOrders.length > 0 ? Math.max(...regularOrders) + 10 : 10;

    const created = await (this.prisma as any).blockerImpactConfig.create({
      data: {
        code,
        name: trimmedName,
        meaning: dto.meaning.trim(),
        examples: dto.examples.trim(),
        sortOrder: dto.sortOrder ?? nextImpactOrder,
        isActive: true,
        isSystemDefault: false,
        createdByUserId: actorUserId,
        updatedByUserId: actorUserId,
      },
    });

    await this.writeAuditLog(actorUserId, 'BLOCKER_IMPACT_CREATED', created.id, null, {
      code: created.code,
      name: created.name,
      meaning: created.meaning,
    });

    const [cats, imps] = await Promise.all([this.loadRawCategories(), this.loadRawImpacts()]);
    this.syncRuntimeRegistry(cats, imps);

    return created;
  }

  async updateImpact(actorUserId: string, impactId: string, dto: UpdateBlockerImpactDto) {
    const existing = await (this.prisma as any).blockerImpactConfig.findUnique({
      where: { id: impactId },
    });

    if (!existing) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Jenis dampak kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (dto.isActive === false && existing.isActive) {
      const activeCount = await (this.prisma as any).blockerImpactConfig.count({
        where: { isActive: true },
      });
      if (activeCount <= 1) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Minimal harus ada 1 jenis dampak kendala yang aktif di sistem.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const updated = await (this.prisma as any).blockerImpactConfig.update({
      where: { id: impactId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.meaning !== undefined ? { meaning: dto.meaning.trim() } : {}),
        ...(dto.examples !== undefined ? { examples: dto.examples.trim() } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        updatedByUserId: actorUserId,
      },
    });

    await this.writeAuditLog(
      actorUserId,
      'BLOCKER_IMPACT_UPDATED',
      updated.id,
      { code: existing.code, name: existing.name, isActive: existing.isActive },
      { code: updated.code, name: updated.name, isActive: updated.isActive },
    );

    const [cats, imps] = await Promise.all([this.loadRawCategories(), this.loadRawImpacts()]);
    this.syncRuntimeRegistry(cats, imps);

    return updated;
  }

  async assignCategoryOwner(
    actorUserId: string,
    categoryCode: string,
    dto: AssignBlockerCategoryOwnerDto,
  ) {
    const normalizedCode = normalizeTaxonomyCode(categoryCode);
    const categories = await this.loadRawCategories();
    const category = categories.find((c) => c.code === normalizedCode);
    if (!category) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: `Kategori kendala "${normalizedCode}" tidak ditemukan.`,
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    await assertUserIsNotIntern(this.prisma, dto.ownerUserId, 'penanggung jawab kategori kendala');

    const today = toJakartaDateOnly(this.clockService.now());

    // Tutup penugasan aktif sebelumnya (jika ada) agar setiap kategori punya 1 PIC utama yang jelas
    await (this.prisma as any).blockerCategoryOwner.updateMany({
      where: {
        blockerType: normalizedCode,
        endDate: null,
      },
      data: {
        endDate: today,
      },
    });

    const created = await (this.prisma as any).blockerCategoryOwner.create({
      data: {
        blockerType: normalizedCode,
        ownerUserId: dto.ownerUserId,
        effectiveDate: today,
        assignmentReason: dto.assignmentReason.trim(),
        createdByUserId: actorUserId,
      },
      include: {
        owner: { select: { id: true, fullName: true, email: true } },
      },
    });

    await this.writeAuditLog(
      actorUserId,
      'BLOCKER_CATEGORY_OWNER_ASSIGNED',
      created.id,
      null,
      {
        blockerType: normalizedCode,
        ownerUserId: dto.ownerUserId,
        assignmentReason: created.assignmentReason,
      },
    );

    return created;
  }

  async revokeCategoryOwner(actorUserId: string, assignmentId: string) {
    const existing = await (this.prisma as any).blockerCategoryOwner.findUnique({
      where: { id: assignmentId },
    });
    if (!existing) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Penugasan penanggung jawab kategori tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const yesterday = toJakartaDateOnly(new Date(this.clockService.now().getTime() - 24 * 60 * 60 * 1000));
    const endDate = existing.effectiveDate > yesterday ? existing.effectiveDate : yesterday;

    const updated = await (this.prisma as any).blockerCategoryOwner.update({
      where: { id: assignmentId },
      data: { endDate },
    });

    await this.writeAuditLog(
      actorUserId,
      'BLOCKER_CATEGORY_OWNER_REVOKED',
      assignmentId,
      { blockerType: existing.blockerType, ownerUserId: existing.ownerUserId, endDate: existing.endDate },
      { blockerType: existing.blockerType, ownerUserId: existing.ownerUserId, endDate },
    );

    return updated;
  }

  async validateCategoryCode(categoryCode: string, allowedLegacyCode?: string): Promise<string> {
    const code = String(categoryCode || '').trim().toUpperCase();
    const allCategories = await this.loadRawCategories();
    const allImpacts = await this.loadRawImpacts();
    this.syncRuntimeRegistry(allCategories, allImpacts);

    const matched = allCategories.find((c) => c.code === code);
    if (!matched) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Kategori kendala "${code}" tidak dikenali oleh sistem.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    if (matched.isActive === false && code !== allowedLegacyCode) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Kategori kendala "${matched.name}" sedang dinonaktifkan. Pilih kategori aktif lainnya.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    return code;
  }

  async validateImpactCodes(
    impactsInput?: string[],
    singleImpactInput?: string,
    allowedLegacyCodes: string[] = [],
  ): Promise<string[]> {
    const allImpacts = await this.loadRawImpacts();
    const impactByCode = new Map(allImpacts.map((i) => [i.code, i]));
    const legacySet = new Set(allowedLegacyCodes);

    const rawList =
      impactsInput !== undefined
        ? impactsInput
        : singleImpactInput
          ? [singleImpactInput]
          : [];

    if (!Array.isArray(rawList) || rawList.length < 1 || rawList.length > 3) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Pilih minimal 1 dan maksimal 3 dampak kendala.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const normalized = rawList.map((v) => String(v || '').trim().toUpperCase());
    if (new Set(normalized).size !== normalized.length) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Pilihan dampak kendala tidak boleh duplikat.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    for (const code of normalized) {
      const matched = impactByCode.get(code);
      if (!matched) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Pilihan dampak kendala "${code}" tidak valid.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (matched.isActive === false && !legacySet.has(code)) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Dampak kendala "${matched.name}" sedang dinonaktifkan. Pilih dampak aktif lainnya.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    return normalized;
  }

  async resolveDivisionRouting(
    categoryCode?: string | null,
  ): Promise<{ function: string; label: string } | null> {
    const code = String(categoryCode || '').trim().toUpperCase();
    if (!code) return null;
    const allCategories = await this.loadRawCategories();
    const matched = allCategories.find((c) => c.code === code);
    if (!matched?.defaultDivision) return null;
    return {
      function: String(matched.defaultDivision),
      label:
        formatDivisionLabel(matched.defaultDivision) ||
        matched.defaultDivisionLabel ||
        CANONICAL_FUNCTION_LABELS[matched.defaultDivision] ||
        String(matched.defaultDivision),
    };
  }

  private async writeAuditLog(
    actorUserId: string,
    actionCode: string,
    relatedEntityId: string,
    valueBefore: any,
    valueAfter: any,
  ) {
    if (!(this.prisma as any).auditLog?.create) return;
    await (this.prisma as any).auditLog.create({
      data: {
        actorUserId,
        actionCode,
        relatedEntityType: 'BlockerTaxonomy',
        relatedEntityId,
        valueBefore: valueBefore ?? undefined,
        valueAfter: valueAfter ?? undefined,
      },
    });
  }
}

export {
  DYNAMIC_BLOCKER_TYPE_LABELS as BLOCKER_TYPE_LABELS,
  DYNAMIC_BLOCKER_IMPACT_LABELS as BLOCKER_IMPACT_LABELS,
};
