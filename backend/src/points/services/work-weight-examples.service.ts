import { HttpStatus, Injectable } from '@nestjs/common';
import {
  CanonicalFunction,
  CanonicalRole,
  PolicyCategory,
  WorkWeight,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { PolicyService } from '../../policy/services/policy.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { toJakartaDateOnly } from '../../common/time/date-only.util';
import {
  CANONICAL_DIVISION_KEYS,
  CANONICAL_POLICY_FALLBACKS,
  formatCanonicalDivisionLabel,
  normalizeCanonicalDivisionKey,
} from '../../policy/policy.constants';
import {
  CreateWorkWeightExampleDto,
  UpdateWorkWeightExampleDto,
} from '../dto/work-weight-example.dto';
import { STARTER_WORK_WEIGHT_EXAMPLES } from '../constants/starter-work-weight-examples';

const ADMIN_LEVEL_ROLES = new Set<string>([
  CanonicalRole.SYSTEM_ADMIN,
  CanonicalRole.CEO_MANAGEMENT,
  CanonicalRole.HRGA,
]);

const WEIGHT_ORDER: WorkWeight[] = [
  WorkWeight.LOW,
  WorkWeight.MEDIUM,
  WorkWeight.HIGH,
  WorkWeight.VERY_HIGH,
];

@Injectable()
export class WorkWeightExamplesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly policyService: PolicyService,
  ) {}

  private async resolveActivePointPolicyValues(targetDate?: Date) {
    const fallback = CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM];
    try {
      const policy = await this.policyService.getActivePolicy(
        PolicyCategory.POINT_SYSTEM,
        targetDate,
      );
      return {
        ...fallback,
        ...(policy?.configurationValues && typeof policy.configurationValues === 'object'
          ? policy.configurationValues
          : {}),
      };
    } catch {
      return fallback;
    }
  }

  private async getActorOrgContext(actorUserId: string): Promise<{
    role: string;
    function: CanonicalFunction | null;
    managedFunctions: CanonicalFunction[];
    isAdminLevel: boolean;
  }> {
    const today = toJakartaDateOnly(this.clockService.now());
    const [assignment, tempReviews] = await Promise.all([
      this.prisma.organizationalAssignment.findFirst({
        where: {
          userId: actorUserId,
          effectiveDate: { lte: today },
          OR: [{ endDate: null }, { endDate: { gte: today } }],
        },
        orderBy: { effectiveDate: 'desc' },
        select: {
          role: true,
          function: true,
        },
      }),
      this.prisma.temporaryReviewerAssignment?.findMany
        ? this.prisma.temporaryReviewerAssignment.findMany({
            where: {
              delegateUserId: actorUserId,
              effectiveDate: { lte: today },
              expiryDate: { gte: today },
            },
            select: { targetFunction: true },
          })
        : Promise.resolve([]),
    ]);

    const role = assignment?.role || CanonicalRole.EMPLOYEE;
    const managedSet = new Set<CanonicalFunction>();
    if (assignment?.function) {
      managedSet.add(assignment.function);
    }
    for (const tr of tempReviews || []) {
      if (tr?.targetFunction) {
        managedSet.add(tr.targetFunction as CanonicalFunction);
      }
    }

    return {
      role,
      function: assignment?.function || null,
      managedFunctions: Array.from(managedSet),
      isAdminLevel: ADMIN_LEVEL_ROLES.has(role),
    };
  }

  private parseCanonicalDivisionOrThrow(rawFn?: string | null): CanonicalFunction {
    const normalized = normalizeCanonicalDivisionKey(rawFn);
    if (!normalized || !CANONICAL_DIVISION_KEYS.includes(normalized as CanonicalFunction)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Divisi yang dipilih tidak dikenali di sistem.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    return normalized as CanonicalFunction;
  }

  private assertCanManageDivision(
    actorCtx: {
      role: string;
      function: CanonicalFunction | null;
      managedFunctions: CanonicalFunction[];
      isAdminLevel: boolean;
    },
    targetFunction?: CanonicalFunction | null,
  ): CanonicalFunction {
    if (!actorCtx.isAdminLevel && actorCtx.role !== CanonicalRole.HEAD) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_ROLE,
        message:
          'Akses ditolak. Pengelolaan contoh bobot pekerjaan hanya untuk Kepala Divisi, HRGA, Direktur, atau Admin Sistem.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (actorCtx.isAdminLevel) {
      return targetFunction || actorCtx.function || CanonicalFunction.Engineering;
    }

    if (actorCtx.managedFunctions.length === 0) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Penugasan divisi aktif Kepala Divisi tidak ditemukan.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (targetFunction && !actorCtx.managedFunctions.includes(targetFunction)) {
      const allowedLabels = actorCtx.managedFunctions
        .map((fn) => formatCanonicalDivisionLabel(fn))
        .join(', ');
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: `Kepala Divisi hanya berwenang mengelola contoh pekerjaan untuk divisi ${allowedLabels}.`,
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    return targetFunction || actorCtx.function || actorCtx.managedFunctions[0];
  }

  private groupExamplesByWeight(items: any[]) {
    const grouped: Record<WorkWeight, any[]> = {
      LOW: [],
      MEDIUM: [],
      HIGH: [],
      VERY_HIGH: [],
    };
    for (const item of items) {
      const w = item.weight as WorkWeight;
      if (grouped[w]) grouped[w].push(item);
    }
    return grouped;
  }

  /**
   * Mengambil daftar contoh bobot pekerjaan aktif (dari database) untuk ditampilkan
   * di samping formulir harian karyawan (Komitmen Pagi & Pekerjaan Tambahan).
   */
  async getDivisionExamplesForDailyForm(
    actorUserId: string,
    requestedFunction?: string,
  ) {
    const actorCtx = await this.getActorOrgContext(actorUserId);
    const targetFn = requestedFunction
      ? this.parseCanonicalDivisionOrThrow(requestedFunction)
      : actorCtx.function || CanonicalFunction.Engineering;

    const [items, pointCfg] = await Promise.all([
      this.prisma.workWeightExample.findMany({
        where: {
          function: targetFn,
          isActive: true,
        },
        orderBy: [{ weight: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          function: true,
          roleTitleScope: true,
          weight: true,
          exampleText: true,
          hintNote: true,
          sortOrder: true,
        },
      }),
      this.resolveActivePointPolicyValues(),
    ]);

    return {
      function: targetFn,
      divisionLabel: formatCanonicalDivisionLabel(targetFn),
      basePoints: pointCfg.basePoints,
      totalCount: items.length,
      grouped: this.groupExamplesByWeight(items),
      items,
    };
  }

  /**
   * Mengambil data lengkap pengelolaan contoh bobot pekerjaan untuk /point-examples.
   */
  async getManageExamples(actorUserId: string, requestedFunction?: string) {
    const actorCtx = await this.getActorOrgContext(actorUserId);
    const parsedTargetFn = requestedFunction
      ? this.parseCanonicalDivisionOrThrow(requestedFunction)
      : undefined;
    const selectedDivision = this.assertCanManageDivision(actorCtx, parsedTargetFn);

    const accessibleDivisions = actorCtx.isAdminLevel
      ? CANONICAL_DIVISION_KEYS
      : actorCtx.managedFunctions;

    const [items, allActiveRows, pointCfg] = await Promise.all([
      this.prisma.workWeightExample.findMany({
        where: { function: selectedDivision },
        orderBy: [{ weight: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
        include: {
          createdBy: { select: { id: true, fullName: true } },
          updatedBy: { select: { id: true, fullName: true } },
        },
      }),
      this.prisma.workWeightExample.findMany({
        where: {
          function: { in: accessibleDivisions },
          isActive: true,
        },
        select: {
          id: true,
          function: true,
          weight: true,
        },
      }),
      this.resolveActivePointPolicyValues(),
    ]);

    const divisionSummaries = accessibleDivisions.map((divKey) => {
      const counts: Record<WorkWeight, number> = {
        LOW: 0,
        MEDIUM: 0,
        HIGH: 0,
        VERY_HIGH: 0,
      };
      for (const row of allActiveRows) {
        if (row.function === divKey && counts[row.weight as WorkWeight] !== undefined) {
          counts[row.weight as WorkWeight] += 1;
        }
      }
      const total = WEIGHT_ORDER.reduce((acc, w) => acc + counts[w], 0);
      return {
        function: divKey,
        divisionLabel: formatCanonicalDivisionLabel(divKey),
        counts,
        total,
      };
    });

    const activeItems = items.filter((it: any) => it.isActive);
    const selectedCounts: Record<WorkWeight, number> = {
      LOW: 0,
      MEDIUM: 0,
      HIGH: 0,
      VERY_HIGH: 0,
    };
    for (const it of activeItems) {
      if (selectedCounts[it.weight as WorkWeight] !== undefined) {
        selectedCounts[it.weight as WorkWeight] += 1;
      }
    }

    return {
      canManageAllDivisions: actorCtx.isAdminLevel,
      selectedDivision,
      selectedDivisionLabel: formatCanonicalDivisionLabel(selectedDivision),
      availableDivisions: accessibleDivisions.map((divKey) => ({
        value: divKey,
        label: formatCanonicalDivisionLabel(divKey),
      })),
      basePoints: pointCfg.basePoints,
      selectedCounts,
      totalRecordsInDivision: items.length,
      divisionSummaries,
      items,
    };
  }

  async createExample(
    actorUserId: string,
    dto: CreateWorkWeightExampleDto,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const actorCtx = await this.getActorOrgContext(actorUserId);
    const targetFn = this.assertCanManageDivision(actorCtx, dto.function);

    const exampleText = dto.exampleText.trim();
    const roleTitleScope = dto.roleTitleScope?.trim() || null;
    const hintNote = dto.hintNote?.trim() || null;
    const sortOrder = dto.sortOrder ?? 100;

    return this.prisma.$transaction(async (tx: any) => {
      const created = await tx.workWeightExample.create({
        data: {
          function: targetFn,
          weight: dto.weight,
          roleTitleScope,
          exampleText,
          hintNote,
          sortOrder,
          isActive: true,
          isSystemDefault: false,
          createdByUserId: actorUserId,
          updatedByUserId: actorUserId,
        },
        include: {
          createdBy: { select: { id: true, fullName: true } },
          updatedBy: { select: { id: true, fullName: true } },
        },
      });

      if (tx.auditLog?.create) {
        await tx.auditLog.create({
          data: {
            actorUserId,
            actionCode: 'WORK_WEIGHT_EXAMPLE_CREATED',
            relatedEntityType: 'work_weight_examples',
            relatedEntityId: created.id,
            valueAfter: {
              function: created.function,
              weight: created.weight,
              roleTitleScope: created.roleTitleScope,
              exampleText: created.exampleText,
            },
            ipAddress: meta?.ipAddress,
            userAgent: meta?.userAgent,
          },
        });
      }

      return created;
    });
  }

  async updateExample(
    actorUserId: string,
    id: string,
    dto: UpdateWorkWeightExampleDto,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const existing = await this.prisma.workWeightExample.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Contoh pekerjaan yang dipilih tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const actorCtx = await this.getActorOrgContext(actorUserId);
    this.assertCanManageDivision(actorCtx, existing.function);
    const nextFunction = dto.function
      ? this.assertCanManageDivision(actorCtx, dto.function)
      : existing.function;

    return this.prisma.$transaction(async (tx: any) => {
      const updated = await tx.workWeightExample.update({
        where: { id },
        data: {
          function: nextFunction,
          ...(dto.weight !== undefined && { weight: dto.weight }),
          ...(dto.roleTitleScope !== undefined && {
            roleTitleScope: dto.roleTitleScope?.trim() || null,
          }),
          ...(dto.exampleText !== undefined && { exampleText: dto.exampleText.trim() }),
          ...(dto.hintNote !== undefined && { hintNote: dto.hintNote?.trim() || null }),
          ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
          updatedByUserId: actorUserId,
        },
        include: {
          createdBy: { select: { id: true, fullName: true } },
          updatedBy: { select: { id: true, fullName: true } },
        },
      });

      if (tx.auditLog?.create) {
        await tx.auditLog.create({
          data: {
            actorUserId,
            actionCode: 'WORK_WEIGHT_EXAMPLE_UPDATED',
            relatedEntityType: 'work_weight_examples',
            relatedEntityId: updated.id,
            valueBefore: {
              function: existing.function,
              weight: existing.weight,
              roleTitleScope: existing.roleTitleScope,
              exampleText: existing.exampleText,
              isActive: existing.isActive,
            },
            valueAfter: {
              function: updated.function,
              weight: updated.weight,
              roleTitleScope: updated.roleTitleScope,
              exampleText: updated.exampleText,
              isActive: updated.isActive,
            },
            ipAddress: meta?.ipAddress,
            userAgent: meta?.userAgent,
          },
        });
      }

      return updated;
    });
  }

  async deleteExample(
    actorUserId: string,
    id: string,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const existing = await this.prisma.workWeightExample.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Contoh pekerjaan yang ingin dihapus tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const actorCtx = await this.getActorOrgContext(actorUserId);
    this.assertCanManageDivision(actorCtx, existing.function);

    return this.prisma.$transaction(async (tx: any) => {
      await tx.workWeightExample.delete({ where: { id } });

      if (tx.auditLog?.create) {
        await tx.auditLog.create({
          data: {
            actorUserId,
            actionCode: 'WORK_WEIGHT_EXAMPLE_DELETED',
            relatedEntityType: 'work_weight_examples',
            relatedEntityId: existing.id,
            valueBefore: {
              function: existing.function,
              weight: existing.weight,
              exampleText: existing.exampleText,
            },
            ipAddress: meta?.ipAddress,
            userAgent: meta?.userAgent,
          },
        });
      }

      return { success: true, deletedId: id };
    });
  }

  async seedDivisionStarterExamples(
    actorUserId: string,
    targetDivision: CanonicalFunction,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const actorCtx = await this.getActorOrgContext(actorUserId);
    const verifiedDivision = this.assertCanManageDivision(actorCtx, targetDivision);

    const existingCount = await this.prisma.workWeightExample.count({
      where: { function: verifiedDivision },
    });

    if (existingCount > 0) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: `Divisi ${formatCanonicalDivisionLabel(verifiedDivision)} sudah memiliki ${existingCount} contoh pekerjaan di sistem. Hapus atau ubah daftar yang sudah ada bila ingin mengganti.`,
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const starterItems = STARTER_WORK_WEIGHT_EXAMPLES.filter(
      (item) => item.function === verifiedDivision,
    );

    if (starterItems.length === 0) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: `Daftar contoh awal untuk divisi ${formatCanonicalDivisionLabel(verifiedDivision)} belum tersedia.`,
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    return this.prisma.$transaction(async (tx: any) => {
      await tx.workWeightExample.createMany({
        data: starterItems.map((item) => ({
          function: item.function,
          roleTitleScope: item.roleTitleScope || null,
          weight: item.weight,
          exampleText: item.exampleText,
          hintNote: item.hintNote || null,
          sortOrder: item.sortOrder,
          isActive: true,
          isSystemDefault: true,
          createdByUserId: actorUserId,
          updatedByUserId: actorUserId,
        })),
      });

      if (tx.auditLog?.create) {
        await tx.auditLog.create({
          data: {
            actorUserId,
            actionCode: 'WORK_WEIGHT_EXAMPLES_SEEDED',
            relatedEntityType: 'work_weight_examples',
            relatedEntityId: actorUserId,
            valueAfter: {
              function: verifiedDivision,
              insertedCount: starterItems.length,
            },
            ipAddress: meta?.ipAddress,
            userAgent: meta?.userAgent,
          },
        });
      }

      return {
        function: verifiedDivision,
        divisionLabel: formatCanonicalDivisionLabel(verifiedDivision),
        insertedCount: starterItems.length,
      };
    });
  }
}
