import { HttpStatus, Injectable, OnModuleInit } from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  DEFAULT_ORGANIZATION_DIVISIONS,
  generateDivisionCode,
  isActiveDivisionCode,
  normalizeDivisionCode,
  syncDynamicDivisionRegistry,
} from '../constants/division.defaults';
import { CreateDivisionDto, UpdateDivisionDto } from '../dto/division.dto';

export interface DivisionUsageSummary {
  activeAssignments: number;
  activePositions: number;
  activeProjects: number;
  activeTempReviewers: number;
  activeBlockerCategories: number;
  totalActiveUsage: number;
  historicalAssignments: number;
  inactivePositions: number;
  historicalProjects: number;
  historicalTempReviewers: number;
  workWeightExamples: number;
  blockerTickets: number;
  aiWeightEvaluations: number;
  inactiveBlockerCategories: number;
  totalHistoricalUsage: number;
  canDeactivate: boolean;
  canDelete: boolean;
  deactivateBlockReasons: string[];
  deleteBlockReasons: string[];
}

@Injectable()
export class DivisionService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.refreshRegistryFromDb();
    } catch {
      // Tetap aman memakai 8 divisi bawaan di memori jika tabel belum tersedia saat uji unit / startup awal
      syncDynamicDivisionRegistry(DEFAULT_ORGANIZATION_DIVISIONS);
    }
  }

  private getTodayWibDateOnly(): Date {
    const jakartaIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    return new Date(`${jakartaIso}T00:00:00.000Z`);
  }

  async refreshRegistryFromDb(): Promise<any[]> {
    const model = (this.prisma as any).organizationDivision;
    if (!model?.findMany) {
      syncDynamicDivisionRegistry(DEFAULT_ORGANIZATION_DIVISIONS);
      return DEFAULT_ORGANIZATION_DIVISIONS.map((d) => ({
        id: `default-div-${d.code}`,
        ...d,
        isActive: true,
      }));
    }

    const rows = await model.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    if (Array.isArray(rows) && rows.length > 0) {
      syncDynamicDivisionRegistry(rows);
      return rows;
    }

    syncDynamicDivisionRegistry(DEFAULT_ORGANIZATION_DIVISIONS);
    return DEFAULT_ORGANIZATION_DIVISIONS.map((d) => ({
      id: `default-div-${d.code}`,
      ...d,
      isActive: true,
    }));
  }

  async listDivisions(options?: {
    includeInactive?: boolean;
    includeUsage?: boolean;
  }) {
    const rows = await this.refreshRegistryFromDb();
    const filtered = options?.includeInactive
      ? rows
      : rows.filter((d) => d.isActive !== false);

    if (!options?.includeUsage) {
      return {
        data: filtered,
        total: filtered.length,
      };
    }

    const activeCount = rows.filter((d) => d.isActive !== false).length;
    const enriched = await Promise.all(
      filtered.map(async (div) => {
        const usage = await this.computeDivisionUsage(
          div.code,
          Boolean(div.isSystemProtected),
          activeCount,
          div.isActive !== false,
        );
        return {
          ...div,
          usage,
        };
      }),
    );

    return {
      data: enriched,
      total: enriched.length,
      activeCount,
    };
  }

  async getActiveDivisionCodesFromDb(): Promise<string[]> {
    const rows = await this.refreshRegistryFromDb();
    return rows.filter((d) => d.isActive !== false).map((d) => d.code);
  }

  async assertValidActiveDivisionCode(
    rawCode: string,
    fieldName = 'function',
  ): Promise<string> {
    const normalized = normalizeDivisionCode(rawCode);
    if (!normalized) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Divisi wajib dipilih.',
        statusCode: HttpStatus.BAD_REQUEST,
        details: [{ field: fieldName, issue: 'Divisi tidak boleh kosong.' }],
      });
    }

    const model = (this.prisma as any).organizationDivision;
    if (model?.findUnique) {
      const div = await model.findUnique({ where: { code: normalized } });
      if (div) {
        if (!div.isActive) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Divisi "${div.name}" sedang nonaktif sehingga tidak dapat dipilih untuk data baru.`,
            statusCode: HttpStatus.BAD_REQUEST,
            details: [{ field: fieldName, issue: 'Divisi berstatus nonaktif.' }],
          });
        }
        return div.code;
      }

      // Cek apakah tabel memang kosong (mis. uji unit dengan mock sebagian)
      const count = model.count ? await model.count() : 1;
      if (count > 0) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Divisi "${rawCode}" tidak ditemukan di daftar divisi perusahaan.`,
          statusCode: HttpStatus.BAD_REQUEST,
          details: [{ field: fieldName, issue: 'Kode divisi tidak valid.' }],
        });
      }
    }

    if (!isActiveDivisionCode(normalized)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Divisi "${rawCode}" tidak valid atau sedang nonaktif.`,
        statusCode: HttpStatus.BAD_REQUEST,
        details: [{ field: fieldName, issue: 'Kode divisi tidak valid.' }],
      });
    }

    return normalized;
  }

  private async generateUniqueCode(name: string): Promise<string> {
    const base = generateDivisionCode(name);
    if (base.length < 2) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Nama divisi harus mengandung minimal 2 huruf atau angka.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const model = (this.prisma as any).organizationDivision;
    if (!model?.findUnique) return base;

    const existingBase = await model.findUnique({ where: { code: base } });
    if (!existingBase) return base;

    for (let suffix = 2; suffix <= 99; suffix++) {
      const tail = `_${suffix}`;
      const candidate = `${base.slice(0, 64 - tail.length)}${tail}`;
      const found = await model.findUnique({ where: { code: candidate } });
      if (!found) return candidate;
    }

    const fallbackTail = `_${Date.now().toString(36).toUpperCase()}`;
    return `${base.slice(0, 64 - fallbackTail.length)}${fallbackTail}`;
  }

  private async computeDivisionUsage(
    divisionCode: string,
    isSystemProtected: boolean,
    totalActiveDivisions: number,
    isCurrentlyActive: boolean,
  ): Promise<DivisionUsageSummary> {
    const today = this.getTodayWibDateOnly();

    const [
      activeAssignments,
      totalAssignments,
      activePositions,
      totalPositions,
      activeProjects,
      totalProjects,
      activeTempReviewers,
      totalTempReviewers,
      activeBlockerCategories,
      totalBlockerCategories,
      workWeightExamples,
      blockerTickets,
      aiWeightEvaluations,
    ] = await Promise.all([
      this.prisma.organizationalAssignment.count({
        where: {
          function: divisionCode,
          endDate: null,
          user: { status: { in: [UserStatus.ACTIVE, UserStatus.INVITED] } },
        },
      }),
      this.prisma.organizationalAssignment.count({
        where: { function: divisionCode },
      }),
      (this.prisma as any).organizationPosition
        ? (this.prisma as any).organizationPosition.count({
            where: { divisionCode, isActive: true },
          })
        : Promise.resolve(0),
      (this.prisma as any).organizationPosition
        ? (this.prisma as any).organizationPosition.count({
            where: { divisionCode },
          })
        : Promise.resolve(0),
      this.prisma.projectAuthorityMapping.count({
        where: {
          endDate: null,
          OR: [
            { involvedFunction: divisionCode },
            { involvedFunctions: { has: divisionCode } },
          ],
        },
      }),
      this.prisma.projectAuthorityMapping.count({
        where: {
          OR: [
            { involvedFunction: divisionCode },
            { involvedFunctions: { has: divisionCode } },
          ],
        },
      }),
      this.prisma.temporaryReviewerAssignment.count({
        where: {
          targetFunction: divisionCode,
          expiryDate: { gte: today },
        },
      }),
      this.prisma.temporaryReviewerAssignment.count({
        where: { targetFunction: divisionCode },
      }),
      this.prisma.blockerCategory.count({
        where: { defaultDivision: divisionCode, isActive: true },
      }),
      this.prisma.blockerCategory.count({
        where: { defaultDivision: divisionCode },
      }),
      this.prisma.workWeightExample.count({
        where: { function: divisionCode },
      }),
      this.prisma.blockerTicket.count({
        where: { waitingForFunction: divisionCode },
      }),
      this.prisma.aiWeightEvaluation.count({
        where: { division: divisionCode },
      }),
    ]);

    const historicalAssignments = Math.max(0, totalAssignments - activeAssignments);
    const inactivePositions = Math.max(0, totalPositions - activePositions);
    const historicalProjects = Math.max(0, totalProjects - activeProjects);
    const historicalTempReviewers = Math.max(0, totalTempReviewers - activeTempReviewers);
    const inactiveBlockerCategories = Math.max(
      0,
      totalBlockerCategories - activeBlockerCategories,
    );

    const totalActiveUsage =
      activeAssignments +
      activePositions +
      activeProjects +
      activeTempReviewers +
      activeBlockerCategories;

    const totalHistoricalUsage =
      historicalAssignments +
      inactivePositions +
      historicalProjects +
      historicalTempReviewers +
      inactiveBlockerCategories +
      workWeightExamples +
      blockerTickets +
      aiWeightEvaluations;

    const activeReasons: string[] = [];
    if (isSystemProtected) {
      activeReasons.push('Divisi inti sistem yang dilindungi tidak dapat dinonaktifkan atau dihapus.');
    }
    if (isCurrentlyActive && totalActiveDivisions <= 1) {
      activeReasons.push('Minimal harus selalu tersisa 1 divisi aktif di dalam sistem.');
    }
    if (activeAssignments > 0) {
      activeReasons.push(`${activeAssignments} karyawan aktif/menunggu aktivasi`);
    }
    if (activePositions > 0) {
      activeReasons.push(`${activePositions} posisi aktif di Bagan & Posisi`);
    }
    if (activeProjects > 0) {
      activeReasons.push(`${activeProjects} pemetaan proyek aktif`);
    }
    if (activeTempReviewers > 0) {
      activeReasons.push(`${activeTempReviewers} penugasan Reviewer Sementara aktif`);
    }
    if (activeBlockerCategories > 0) {
      activeReasons.push(`${activeBlockerCategories} kategori Blocker aktif`);
    }

    const canDeactivate =
      !isSystemProtected &&
      !(isCurrentlyActive && totalActiveDivisions <= 1) &&
      totalActiveUsage === 0;

    const deleteReasons = [...activeReasons];
    if (totalActiveUsage === 0 && totalHistoricalUsage > 0) {
      deleteReasons.push(
        `Masih memiliki ${totalHistoricalUsage} data riwayat/referensi lama (penugasan lama, contoh bobot, atau tiket Blocker). Gunakan tombol Nonaktifkan agar laporan masa lalu tetap utuh.`,
      );
    }

    const canDelete = canDeactivate && totalHistoricalUsage === 0;

    return {
      activeAssignments,
      activePositions,
      activeProjects,
      activeTempReviewers,
      activeBlockerCategories,
      totalActiveUsage,
      historicalAssignments,
      inactivePositions,
      historicalProjects,
      historicalTempReviewers,
      workWeightExamples,
      blockerTickets,
      aiWeightEvaluations,
      inactiveBlockerCategories,
      totalHistoricalUsage,
      canDeactivate,
      canDelete,
      deactivateBlockReasons: activeReasons,
      deleteBlockReasons: deleteReasons,
    };
  }

  private buildActiveUsageMessage(action: 'dinonaktifkan' | 'dihapus', usage: DivisionUsageSummary): string {
    const parts: string[] = [];
    if (usage.activeAssignments > 0) parts.push(`${usage.activeAssignments} karyawan aktif`);
    if (usage.activePositions > 0) parts.push(`${usage.activePositions} posisi aktif`);
    if (usage.activeProjects > 0) parts.push(`${usage.activeProjects} proyek aktif`);
    if (usage.activeTempReviewers > 0) parts.push(`${usage.activeTempReviewers} Reviewer Sementara aktif`);
    if (usage.activeBlockerCategories > 0) parts.push(`${usage.activeBlockerCategories} kategori Blocker aktif`);
    return `Divisi belum dapat ${action} karena masih digunakan oleh ${parts.join(', ')}. Pindahkan atau tutup data tersebut terlebih dahulu.`;
  }

  async createDivision(dto: CreateDivisionDto, actorUserId: string) {
    const cleanName = String(dto.name || '').trim();
    if (cleanName.length < 2) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Nama divisi minimal 2 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const existingAll = await this.prisma.organizationDivision.findMany();
    const duplicateName = existingAll.find(
      (d) => d.name.trim().toLowerCase() === cleanName.toLowerCase(),
    );
    if (duplicateName) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: `Nama divisi "${cleanName}" sudah terdaftar.`,
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const code = await this.generateUniqueCode(cleanName);
    const maxSort = existingAll.reduce((acc, d) => Math.max(acc, d.sortOrder || 0), 0);
    const sortOrder = dto.sortOrder !== undefined ? dto.sortOrder : maxSort + 10;
    const shortCode = dto.shortCode ? dto.shortCode.trim().toUpperCase().slice(0, 20) : null;
    const description = dto.description ? dto.description.trim() : null;

    const created = await this.prisma.$transaction(async (tx) => {
      const div = await tx.organizationDivision.create({
        data: {
          code,
          name: cleanName,
          shortCode,
          description,
          sortOrder,
          isActive: true,
          isSystemProtected: false,
          createdByUserId: actorUserId,
          updatedByUserId: actorUserId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId,
          actionCode: 'ORGANIZATION_DIVISION_CREATED',
          relatedEntityType: 'OrganizationDivision',
          relatedEntityId: div.id,
          valueAfter: {
            code: div.code,
            name: div.name,
            shortCode: div.shortCode,
            description: div.description,
            sortOrder: div.sortOrder,
          },
        },
      });

      return div;
    });

    await this.refreshRegistryFromDb();
    return created;
  }

  async updateDivision(id: string, dto: UpdateDivisionDto, actorUserId: string) {
    const existing = await this.prisma.organizationDivision.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Divisi tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const nextName = dto.name !== undefined ? dto.name.trim() : existing.name;
    if (nextName.length < 2) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Nama divisi minimal 2 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (nextName.toLowerCase() !== existing.name.trim().toLowerCase()) {
      const all = await this.prisma.organizationDivision.findMany();
      const duplicate = all.find(
        (d) => d.id !== existing.id && d.name.trim().toLowerCase() === nextName.toLowerCase(),
      );
      if (duplicate) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: `Nama divisi "${nextName}" sudah digunakan oleh divisi lain.`,
          statusCode: HttpStatus.CONFLICT,
        });
      }
    }

    const wantsDeactivate = dto.isActive === false && existing.isActive === true;
    const wantsReactivate = dto.isActive === true && existing.isActive === false;

    if (wantsDeactivate) {
      if (existing.isSystemProtected) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Divisi "${existing.name}" adalah divisi inti sistem yang dilindungi dan tidak dapat dinonaktifkan. Anda tetap dapat mengubah nama tampilannya.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const activeCount = await this.prisma.organizationDivision.count({
        where: { isActive: true },
      });
      if (activeCount <= 1) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Minimal harus selalu tersisa 1 divisi aktif di dalam sistem.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const usage = await this.computeDivisionUsage(
        existing.code,
        existing.isSystemProtected,
        activeCount,
        existing.isActive,
      );
      if (usage.totalActiveUsage > 0) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: this.buildActiveUsageMessage('dinonaktifkan', usage),
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const nextShortCode =
      dto.shortCode !== undefined
        ? dto.shortCode
          ? dto.shortCode.trim().toUpperCase().slice(0, 20)
          : null
        : existing.shortCode;
    const nextDescription =
      dto.description !== undefined
        ? dto.description
          ? dto.description.trim()
          : null
        : existing.description;
    const nextSortOrder =
      dto.sortOrder !== undefined ? dto.sortOrder : existing.sortOrder;
    const nextIsActive =
      dto.isActive !== undefined ? dto.isActive : existing.isActive;
    const nameChanged = nextName !== existing.name;

    const updated = await this.prisma.$transaction(async (tx) => {
      const div = await tx.organizationDivision.update({
        where: { id: existing.id },
        data: {
          name: nextName,
          shortCode: nextShortCode,
          description: nextDescription,
          sortOrder: nextSortOrder,
          isActive: nextIsActive,
          updatedByUserId: actorUserId,
        },
      });

      // Perbaikan Audit #4: sinkronkan label nama divisi pada kategori Blocker terkait saat nama divisi diubah
      if (nameChanged) {
        await tx.blockerCategory.updateMany({
          where: { defaultDivision: existing.code },
          data: {
            defaultDivisionLabel: nextName,
            updatedByUserId: actorUserId,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId,
          actionCode: wantsDeactivate
            ? 'ORGANIZATION_DIVISION_DEACTIVATED'
            : wantsReactivate
              ? 'ORGANIZATION_DIVISION_REACTIVATED'
              : 'ORGANIZATION_DIVISION_UPDATED',
          relatedEntityType: 'OrganizationDivision',
          relatedEntityId: div.id,
          valueBefore: {
            name: existing.name,
            shortCode: existing.shortCode,
            description: existing.description,
            sortOrder: existing.sortOrder,
            isActive: existing.isActive,
          },
          valueAfter: {
            name: div.name,
            shortCode: div.shortCode,
            description: div.description,
            sortOrder: div.sortOrder,
            isActive: div.isActive,
          },
        },
      });

      return div;
    });

    await this.refreshRegistryFromDb();
    return updated;
  }

  async deleteDivision(id: string, actorUserId: string) {
    const existing = await this.prisma.organizationDivision.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Divisi tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (existing.isSystemProtected) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Divisi "${existing.name}" adalah divisi inti sistem yang dilindungi dan tidak dapat dihapus.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const activeCount = await this.prisma.organizationDivision.count({
      where: { isActive: true },
    });
    if (existing.isActive && activeCount <= 1) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Minimal harus selalu tersisa 1 divisi aktif di dalam sistem.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const usage = await this.computeDivisionUsage(
      existing.code,
      existing.isSystemProtected,
      activeCount,
      existing.isActive,
    );

    if (usage.totalActiveUsage > 0) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: this.buildActiveUsageMessage('dihapus', usage),
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (usage.totalHistoricalUsage > 0) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Divisi "${existing.name}" tidak dapat dihapus permanen karena masih memiliki ${usage.totalHistoricalUsage} catatan riwayat/referensi lama. Silakan gunakan tombol Nonaktifkan agar data laporan masa lalu tetap utuh.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.organizationDivision.delete({
        where: { id: existing.id },
      });

      await tx.auditLog.create({
        data: {
          actorUserId,
          actionCode: 'ORGANIZATION_DIVISION_DELETED',
          relatedEntityType: 'OrganizationDivision',
          relatedEntityId: existing.id,
          valueBefore: {
            code: existing.code,
            name: existing.name,
            shortCode: existing.shortCode,
            description: existing.description,
            sortOrder: existing.sortOrder,
            isActive: existing.isActive,
          },
        },
      });
    });

    await this.refreshRegistryFromDb();
    return {
      deleted: true,
      id: existing.id,
      code: existing.code,
      name: existing.name,
    };
  }
}
