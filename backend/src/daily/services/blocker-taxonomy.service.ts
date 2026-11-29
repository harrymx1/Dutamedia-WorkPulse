import { HttpStatus, Injectable } from '@nestjs/common';
import { CanonicalFunction, EmploymentStatus, UserStatus } from '@prisma/client';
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

@Injectable()
export class BlockerTaxonomyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
  ) {}

  private async loadRawCategories(): Promise<any[]> {
    if ((this.prisma as any).blockerCategory?.findMany) {
      const rows = await (this.prisma as any).blockerCategory.findMany({
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      });
      if (Array.isArray(rows) && rows.length > 0) {
        return rows;
      }
    }
    return DEFAULT_BLOCKER_CATEGORIES.map((c) => ({
      id: `default-cat-${c.code}`,
      ...c,
      isActive: true,
    }));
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
    const divisionRouting: Record<string, { function: CanonicalFunction; label: string }> = {};

    for (const c of categories) {
      typeLabels[c.code] = c.name;
      if (c.defaultDivision) {
        divisionRouting[c.code] = {
          function: c.defaultDivision as CanonicalFunction,
          label:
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

    const groupMap = new Map<string, any[]>();
    for (const cat of activeCategories) {
      const groupName = cat.groupName || 'Lainnya';
      if (!groupMap.has(groupName)) {
        groupMap.set(groupName, []);
      }
      groupMap.get(groupName)!.push({
        id: cat.id,
        value: cat.code,
        code: cat.code,
        groupName,
        name: cat.name,
        examples: cat.examples,
        label: `${cat.name} — ${cat.examples}`,
        defaultDivision: cat.defaultDivision || null,
        defaultDivisionLabel: cat.defaultDivisionLabel || null,
        sortOrder: cat.sortOrder,
        isActive: true,
      });
    }

    const groups = Array.from(groupMap.entries()).map(([groupLabel, options]) => ({
      groupLabel,
      options,
    }));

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
      name: c.name,
      examples: c.examples,
      defaultDivision: c.defaultDivision || null,
      defaultDivisionLabel:
        c.defaultDivisionLabel ||
        (c.defaultDivision ? CANONICAL_FUNCTION_LABELS[c.defaultDivision] || c.defaultDivision : null),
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

    const existingGroups = Array.from(new Set(categories.map((c) => c.groupName)));
    const divisionOptions = Object.entries(CANONICAL_FUNCTION_LABELS).map(([value, label]) => ({
      value,
      label,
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
      existingGroups,
      divisionOptions,
      eligibleOwners,
    };
  }

  async createCategory(actorUserId: string, dto: CreateBlockerCategoryDto) {
    const code = normalizeTaxonomyCode(dto.code?.trim() || dto.name);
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

    const defaultDivision = dto.defaultDivision || null;
    const defaultDivisionLabel = defaultDivision
      ? dto.defaultDivisionLabel?.trim() ||
        CANONICAL_FUNCTION_LABELS[defaultDivision] ||
        String(defaultDivision)
      : null;

    const created = await (this.prisma as any).blockerCategory.create({
      data: {
        code,
        groupName: dto.groupName.trim(),
        name: dto.name.trim(),
        examples: dto.examples.trim(),
        defaultDivision,
        defaultDivisionLabel,
        sortOrder: dto.sortOrder ?? 200,
        isActive: true,
        isSystemDefault: false,
        createdByUserId: actorUserId,
        updatedByUserId: actorUserId,
      },
    });

    await this.writeAuditLog(actorUserId, 'BLOCKER_CATEGORY_CREATED', created.id, null, {
      code: created.code,
      groupName: created.groupName,
      name: created.name,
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

    const nextDivision =
      dto.defaultDivision !== undefined ? dto.defaultDivision : existing.defaultDivision;
    const nextDivisionLabel = nextDivision
      ? dto.defaultDivisionLabel !== undefined
        ? dto.defaultDivisionLabel?.trim() ||
          CANONICAL_FUNCTION_LABELS[nextDivision] ||
          String(nextDivision)
        : CANONICAL_FUNCTION_LABELS[nextDivision] || existing.defaultDivisionLabel || String(nextDivision)
      : null;

    const updated = await (this.prisma as any).blockerCategory.update({
      where: { id: categoryId },
      data: {
        ...(dto.groupName !== undefined ? { groupName: dto.groupName.trim() } : {}),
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
        name: existing.name,
        defaultDivision: existing.defaultDivision,
        isActive: existing.isActive,
      },
      {
        code: updated.code,
        groupName: updated.groupName,
        name: updated.name,
        defaultDivision: updated.defaultDivision,
        isActive: updated.isActive,
      },
    );

    const [cats, imps] = await Promise.all([this.loadRawCategories(), this.loadRawImpacts()]);
    this.syncRuntimeRegistry(cats, imps);

    return updated;
  }

  async createImpact(actorUserId: string, dto: CreateBlockerImpactDto) {
    const code = normalizeTaxonomyCode(dto.code?.trim() || dto.name);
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

    const created = await (this.prisma as any).blockerImpactConfig.create({
      data: {
        code,
        name: dto.name.trim(),
        meaning: dto.meaning.trim(),
        examples: dto.examples.trim(),
        sortOrder: dto.sortOrder ?? 200,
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
  ): Promise<{ function: CanonicalFunction; label: string } | null> {
    const code = String(categoryCode || '').trim().toUpperCase();
    if (!code) return null;
    const allCategories = await this.loadRawCategories();
    const matched = allCategories.find((c) => c.code === code);
    if (!matched?.defaultDivision) return null;
    return {
      function: matched.defaultDivision as CanonicalFunction,
      label:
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
