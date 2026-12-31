import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DivisionService } from './division.service';
import { normalizeDivisionCode } from '../constants/division.defaults';
import {
  CreateProjectAuthorityDto,
  UpdateProjectAuthorityDto,
} from '../dto/project-authority.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { toJakartaDateOnly } from '../../common/time/date-only.util';
import { assertUserIsNotIntern } from '../utils/employment-status.util';

@Injectable()
export class ProjectAuthorityService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly divisionService?: DivisionService,
  ) {}

  private async resolveInvolvedFunctions(dto: {
    involvedFunctions?: string[];
    involvedFunction?: string;
  }): Promise<string[]> {
    const rawList =
      Array.isArray(dto.involvedFunctions) && dto.involvedFunctions.length > 0
        ? dto.involvedFunctions
        : dto.involvedFunction
          ? [dto.involvedFunction]
          : [];

    const dedupedRaw = Array.from(new Set(rawList.filter(Boolean)));
    if (dedupedRaw.length === 0) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Minimal 1 divisi terlibat wajib dipilih.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const validated: string[] = [];
    for (const rawDiv of dedupedRaw) {
      const code = this.divisionService
        ? await this.divisionService.assertValidActiveDivisionCode(rawDiv, 'involvedFunctions')
        : normalizeDivisionCode(rawDiv);
      if (code && !validated.includes(code)) {
        validated.push(code);
      }
    }
    return validated;
  }

  private normalizeRow<
    T extends {
      involvedFunction?: string | null;
      involvedFunctions?: string[] | null;
    },
  >(row: T): T & { involvedFunctions: string[] } {
    const divisions =
      Array.isArray(row?.involvedFunctions) && row.involvedFunctions.length > 0
        ? row.involvedFunctions
        : row?.involvedFunction
          ? [row.involvedFunction]
          : [];
    return {
      ...row,
      involvedFunctions: divisions,
    };
  }

  private buildAutoProjectCode(projectName: string, existingCodes: Set<string>): string {
    const words = projectName
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9\s]+/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

    let base = 'PRJ';
    if (words.length >= 2) {
      const first = words[0].slice(0, 4);
      const second = words[1].slice(0, 4);
      base = `${first}-${second}`;
    } else if (words.length === 1) {
      base = `PRJ-${words[0].slice(0, 8)}`;
    }
    base = base.slice(0, 40);

    if (!existingCodes.has(base)) {
      return base;
    }
    let counter = 2;
    while (existingCodes.has(`${base}-${counter}`)) {
      counter += 1;
    }
    return `${base}-${counter}`;
  }

  private async writeAuditLog(
    actorUserId: string,
    actionCode: string,
    entityId: string,
    valueBefore: Record<string, any> | null,
    valueAfter: Record<string, any> | null,
  ) {
    if (!(this.prisma as any).auditLog?.create) {
      return;
    }
    await (this.prisma as any).auditLog.create({
      data: {
        actorUserId,
        actionCode,
        relatedEntityType: 'ProjectAuthorityMapping',
        relatedEntityId: entityId,
        valueBefore: valueBefore ?? undefined,
        valueAfter: valueAfter ?? undefined,
      },
    });
  }

  async createProjectAuthority(
    dto: CreateProjectAuthorityDto,
    adminUserId: string,
  ) {
    if (dto.projectManagerId === dto.escalationReviewerId) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Project Manager dan Pengarah Proyek tidak boleh dijabat oleh orang yang sama.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const involvedFunctions = await this.resolveInvolvedFunctions(dto);

    const [pm, reviewer] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: dto.projectManagerId } }),
      this.prisma.user.findUnique({ where: { id: dto.escalationReviewerId } }),
    ]);

    if (!pm) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pengguna Project Manager yang dipilih tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (!reviewer) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pengguna Pengarah Proyek yang dipilih tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const effectiveDate = new Date(dto.effectiveDate);
    const today = toJakartaDateOnly();

    await assertUserIsNotIntern(
      this.prisma,
      dto.projectManagerId,
      'Project Manager',
      effectiveDate,
    );
    await assertUserIsNotIntern(
      this.prisma,
      dto.escalationReviewerId,
      'Pengarah Proyek',
      effectiveDate,
    );

    const trimmedInputCode = String(dto.projectCode || '').trim().toUpperCase();
    let finalCode = trimmedInputCode;

    if (!finalCode) {
      const allExisting =
        (await this.prisma.projectAuthorityMapping.findMany({
          select: { projectCode: true },
        })) || [];
      const existingCodes = new Set(
        allExisting.map((r) => String(r.projectCode || '').trim().toUpperCase()),
      );
      finalCode = this.buildAutoProjectCode(dto.projectName, existingCodes);
    }

    // Tolak kode proyek kembar yang masih aktif agar tambah proyek baru tidak diam-diam menimpa proyek lama
    const activeDuplicate = await this.prisma.projectAuthorityMapping.findFirst({
      where: {
        projectCode: finalCode,
        OR: [{ endDate: null }, { endDate: { gt: today } }],
      },
    });

    if (activeDuplicate) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: `Kode Proyek "${finalCode}" sudah digunakan oleh proyek aktif lain. Gunakan kode lain atau klik tombol Ubah pada proyek tersebut.`,
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const assignmentReason =
      String(dto.assignmentReason || '').trim() || 'Penambahan proyek baru';

    const created = await this.prisma.$transaction(async (tx) => {
      return await tx.projectAuthorityMapping.create({
        data: {
          projectCode: finalCode,
          projectName: dto.projectName.trim(),
          projectManagerId: dto.projectManagerId,
          escalationReviewerId: dto.escalationReviewerId,
          involvedFunction: involvedFunctions[0],
          involvedFunctions,
          effectiveDate,
          assignmentReason,
          createdByUserId: adminUserId,
        },
        include: {
          projectManager: { select: { id: true, fullName: true, email: true } },
          escalationReviewer: { select: { id: true, fullName: true, email: true } },
        },
      });
    });

    const normalized = this.normalizeRow(created);

    await this.writeAuditLog(
      adminUserId,
      'PROJECT_AUTHORITY_CREATED',
      created.id,
      null,
      {
        projectCode: normalized.projectCode,
        projectName: normalized.projectName,
        projectManagerId: normalized.projectManagerId,
        escalationReviewerId: normalized.escalationReviewerId,
        involvedFunctions: normalized.involvedFunctions,
        effectiveDate: dto.effectiveDate,
        assignmentReason,
      },
    );

    return normalized;
  }

  async updateProjectAuthority(
    id: string,
    dto: UpdateProjectAuthorityDto,
    adminUserId: string,
  ) {
    const existing = await this.prisma.projectAuthorityMapping.findUnique({
      where: { id },
      include: {
        projectManager: { select: { id: true, fullName: true, email: true } },
        escalationReviewer: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!existing) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Data proyek tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const today = toJakartaDateOnly();
    if (existing.endDate && existing.endDate <= today) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Proyek yang sudah ditutup tidak dapat diubah.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const prevDivisions =
      Array.isArray((existing as any).involvedFunctions) &&
      (existing as any).involvedFunctions.length > 0
        ? ((existing as any).involvedFunctions as string[])
        : [existing.involvedFunction];

    const nextName =
      dto.projectName !== undefined ? dto.projectName.trim() : existing.projectName;
    if (!nextName) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Nama proyek wajib diisi.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const nextPmId = dto.projectManagerId ?? existing.projectManagerId;
    const nextRevId = dto.escalationReviewerId ?? existing.escalationReviewerId;

    if (nextPmId === nextRevId) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Project Manager dan Pengarah Proyek tidak boleh dijabat oleh orang yang sama.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const nextDivisions =
      dto.involvedFunctions !== undefined || dto.involvedFunction !== undefined
        ? await this.resolveInvolvedFunctions(dto)
        : prevDivisions;

    const [pm, reviewer] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: nextPmId } }),
      this.prisma.user.findUnique({ where: { id: nextRevId } }),
    ]);

    if (!pm) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pengguna Project Manager yang dipilih tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }
    if (!reviewer) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pengguna Pengarah Proyek yang dipilih tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const personChanged =
      nextPmId !== existing.projectManagerId ||
      nextRevId !== existing.escalationReviewerId;

    const targetEffectiveDate = dto.effectiveDate
      ? new Date(dto.effectiveDate)
      : today;

    await assertUserIsNotIntern(
      this.prisma,
      nextPmId,
      'Project Manager',
      personChanged ? targetEffectiveDate : today,
    );
    await assertUserIsNotIntern(
      this.prisma,
      nextRevId,
      'Pengarah Proyek',
      personChanged ? targetEffectiveDate : today,
    );

    const changedLabels: string[] = [];
    if (nextName !== existing.projectName) changedLabels.push('Nama Proyek');
    if (nextPmId !== existing.projectManagerId) changedLabels.push('Project Manager');
    if (nextRevId !== existing.escalationReviewerId) changedLabels.push('Pengarah Proyek');
    if (
      prevDivisions.length !== nextDivisions.length ||
      prevDivisions.some((d) => !nextDivisions.includes(d))
    ) {
      changedLabels.push('Divisi Terlibat');
    }

    const autoReason =
      changedLabels.length > 0
        ? `Perubahan proyek: ${changedLabels.join(', ')}`
        : 'Pembaruan data proyek';
    const nextReason = String(dto.assignmentReason || '').trim() || autoReason;

    const valueBefore = {
      projectCode: existing.projectCode,
      projectName: existing.projectName,
      projectManagerId: existing.projectManagerId,
      escalationReviewerId: existing.escalationReviewerId,
      involvedFunctions: prevDivisions,
      effectiveDate: existing.effectiveDate,
      assignmentReason: existing.assignmentReason,
    };

    // Jika terjadi pergantian penanggung jawab pada tanggal efektif baru (> tanggal efektif lama),
    // tutup versi lama dan buat baris versi baru agar histori penanggung jawab proyek tetap terjaga.
    const shouldCreateNewVersion =
      personChanged &&
      targetEffectiveDate.getTime() >= today.getTime() &&
      targetEffectiveDate.getTime() > existing.effectiveDate.getTime();

    if (personChanged && dto.effectiveDate && targetEffectiveDate.getTime() < today.getTime()) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tanggal efektif pergantian penanggung jawab tidak boleh di masa lampau.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const saved = await this.prisma.$transaction(async (tx) => {
      if (shouldCreateNewVersion) {
        const closingDate = new Date(targetEffectiveDate);
        closingDate.setDate(closingDate.getDate() - 1);
        const safeClosingDate =
          closingDate >= existing.effectiveDate ? closingDate : existing.effectiveDate;

        await tx.projectAuthorityMapping.update({
          where: { id: existing.id },
          data: {
            endDate: safeClosingDate,
            updatedAt: new Date(),
          },
        });

        return await tx.projectAuthorityMapping.create({
          data: {
            projectCode: existing.projectCode,
            projectName: nextName,
            projectManagerId: nextPmId,
            escalationReviewerId: nextRevId,
            involvedFunction: nextDivisions[0],
            involvedFunctions: nextDivisions,
            effectiveDate: targetEffectiveDate,
            assignmentReason: nextReason,
            createdByUserId: adminUserId,
          },
          include: {
            projectManager: { select: { id: true, fullName: true, email: true } },
            escalationReviewer: { select: { id: true, fullName: true, email: true } },
          },
        });
      }

      return await tx.projectAuthorityMapping.update({
        where: { id: existing.id },
        data: {
          projectName: nextName,
          projectManagerId: nextPmId,
          escalationReviewerId: nextRevId,
          involvedFunction: nextDivisions[0],
          involvedFunctions: nextDivisions,
          assignmentReason: nextReason,
          updatedAt: new Date(),
        },
        include: {
          projectManager: { select: { id: true, fullName: true, email: true } },
          escalationReviewer: { select: { id: true, fullName: true, email: true } },
        },
      });
    });

    const normalized = this.normalizeRow(saved);

    await this.writeAuditLog(
      adminUserId,
      'PROJECT_AUTHORITY_UPDATED',
      normalized.id,
      valueBefore,
      {
        projectCode: normalized.projectCode,
        projectName: normalized.projectName,
        projectManagerId: normalized.projectManagerId,
        escalationReviewerId: normalized.escalationReviewerId,
        involvedFunctions: normalized.involvedFunctions,
        effectiveDate: normalized.effectiveDate,
        assignmentReason: nextReason,
        versionedFromId: shouldCreateNewVersion ? existing.id : null,
      },
    );

    return normalized;
  }

  async listProjectAuthorities(options: {
    page?: number;
    limit?: number;
    search?: string;
    activeOnly?: boolean;
  }) {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(options.limit) || 20));
    const skip = (page - 1) * limit;

    const conditions: any[] = [];
    if (options.search) {
      const q = options.search.trim();
      conditions.push({
        OR: [
          { projectCode: { contains: q, mode: 'insensitive' } },
          { projectName: { contains: q, mode: 'insensitive' } },
        ],
      });
    }

    if (options.activeOnly) {
      const today = toJakartaDateOnly();
      conditions.push({
        effectiveDate: { lte: today },
        OR: [{ endDate: null }, { endDate: { gt: today } }],
      });
    }

    const where: any = conditions.length > 0 ? { AND: conditions } : {};

    const [totalRecords, rows] = await Promise.all([
      this.prisma.projectAuthorityMapping.count({ where }),
      this.prisma.projectAuthorityMapping.findMany({
        where,
        skip,
        take: limit,
        orderBy: { effectiveDate: 'desc' },
        include: {
          projectManager: { select: { id: true, fullName: true, email: true } },
          escalationReviewer: { select: { id: true, fullName: true, email: true } },
        },
      }),
    ]);

    const data = rows.map((row) => this.normalizeRow(row));
    const totalPages = Math.ceil(totalRecords / limit) || 1;

    return {
      data,
      pagination: {
        page,
        limit,
        totalRecords,
        totalPages,
      },
    };
  }

  async endProjectAuthority(id: string, adminUserId: string) {
    const existing = await this.prisma.projectAuthorityMapping.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pemetaan wewenang proyek tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const today = toJakartaDateOnly();
    const updated = await this.prisma.projectAuthorityMapping.update({
      where: { id },
      data: {
        endDate: today,
        updatedAt: new Date(),
      },
    });

    await this.writeAuditLog(
      adminUserId,
      'PROJECT_AUTHORITY_ENDED',
      updated.id,
      { projectCode: existing.projectCode, endDate: existing.endDate },
      { projectCode: updated.projectCode, endDate: updated.endDate },
    );

    return updated;
  }

  async getAuthorityForProject(projectCode: string, targetDate = new Date()) {
    const dateOnly = toJakartaDateOnly(targetDate);
    const row = await this.prisma.projectAuthorityMapping.findFirst({
      where: {
        projectCode: projectCode.toUpperCase(),
        effectiveDate: { lte: dateOnly },
        OR: [{ endDate: null }, { endDate: { gt: dateOnly } }],
      },
      orderBy: { effectiveDate: 'desc' },
      include: {
        projectManager: true,
        escalationReviewer: true,
      },
    });
    return row ? this.normalizeRow(row) : null;
  }
}
