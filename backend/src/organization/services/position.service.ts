import { HttpStatus, Injectable } from '@nestjs/common';
import { CanonicalRole, EmploymentStatus, UserStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { DivisionService } from './division.service';
import {
  formatDivisionLabel,
  generatePositionCode,
} from '../constants/division.defaults';
import { CreatePositionDto, UpdatePositionDto } from '../dto/position.dto';

export interface PositionHolderSummary {
  assignmentId: string;
  userId: string;
  fullName: string;
  email: string;
  status: UserStatus;
  employmentStatus: EmploymentStatus;
  role: CanonicalRole;
  jobTitle: string;
}

export interface TemporaryHandlerSummary {
  userId: string;
  fullName: string;
  email: string;
  expiryDate: Date;
}

export interface PositionTreeNode {
  id: string;
  code: string;
  title: string;
  divisionCode: string;
  divisionName: string;
  defaultRole: CanonicalRole;
  parentPositionId: string | null;
  parentPositionTitle: string | null;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  holders: PositionHolderSummary[];
  holderCount: number;
  occupancyStatus: 'FILLED' | 'VACANT';
  temporaryHandlers: TemporaryHandlerSummary[];
  activeChildCount: number;
  inactiveChildCount: number;
  historicalAssignmentCount: number;
  canDeactivate: boolean;
  canDelete: boolean;
  deactivateBlockReasons: string[];
  deleteBlockReasons: string[];
  children: PositionTreeNode[];
}

export type ManagerResolutionMode =
  | 'EXACT_SINGLE'
  | 'MULTIPLE_HOLDERS'
  | 'FALLBACK_ANCESTOR'
  | 'TOP_LEVEL'
  | 'NO_ELIGIBLE_HOLDER';

@Injectable()
export class PositionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly divisionService: DivisionService,
  ) {}

  private getTodayWibDateOnly(): Date {
    const jakartaIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    return new Date(`${jakartaIso}T00:00:00.000Z`);
  }

  private async generateUniqueCode(title: string): Promise<string> {
    const base = generatePositionCode(title);
    if (base.length < 2) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Nama posisi harus mengandung minimal 2 huruf atau angka.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const existingBase = await this.prisma.organizationPosition.findUnique({
      where: { code: base },
    });
    if (!existingBase) return base;

    for (let suffix = 2; suffix <= 99; suffix++) {
      const tail = `_${suffix}`;
      const candidate = `${base.slice(0, 64 - tail.length)}${tail}`;
      const found = await this.prisma.organizationPosition.findUnique({
        where: { code: candidate },
      });
      if (!found) return candidate;
    }

    const fallbackTail = `_${Date.now().toString(36).toUpperCase()}`;
    return `${base.slice(0, 64 - fallbackTail.length)}${fallbackTail}`;
  }

  private async detectPositionCycle(
    positionId: string,
    proposedParentId: string | null,
  ): Promise<boolean> {
    if (!proposedParentId) return false;
    if (positionId === proposedParentId) return true;

    const visited = new Set<string>([positionId]);
    let currentId: string | null = proposedParentId;
    let depth = 0;

    while (currentId && depth < 50) {
      if (visited.has(currentId)) return true;
      visited.add(currentId);
      const node: { parentPositionId: string | null } | null =
        await this.prisma.organizationPosition.findUnique({
          where: { id: currentId },
          select: { parentPositionId: true },
        });
      currentId = node?.parentPositionId ?? null;
      depth++;
    }
    return false;
  }

  async listPositions(options?: {
    includeInactive?: boolean;
    divisionCode?: string;
    occupancy?: 'ALL' | 'FILLED' | 'VACANT';
    search?: string;
  }) {
    await this.divisionService.refreshRegistryFromDb();
    const today = this.getTodayWibDateOnly();

    const [allPositions, activeAssignments, allLinkedCounts, activeTempReviewers] =
      await Promise.all([
        this.prisma.organizationPosition.findMany({
          orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
        }),
        this.prisma.organizationalAssignment.findMany({
          where: {
            positionId: { not: null },
            endDate: null,
            user: {
              status: { in: [UserStatus.ACTIVE, UserStatus.INVITED] },
            },
          },
          select: {
            id: true,
            positionId: true,
            userId: true,
            role: true,
            jobTitle: true,
            employmentStatus: true,
            user: {
              select: {
                id: true,
                fullName: true,
                email: true,
                status: true,
              },
            },
          },
          orderBy: { user: { fullName: 'asc' } },
        }),
        this.prisma.organizationalAssignment.groupBy({
          by: ['positionId'],
          where: { positionId: { not: null } },
          _count: { _all: true },
        }),
        this.prisma.temporaryReviewerAssignment.findMany({
          where: { expiryDate: { gte: today } },
          select: {
            targetFunction: true,
            expiryDate: true,
            delegateUser: {
              select: {
                id: true,
                fullName: true,
                email: true,
                status: true,
              },
            },
          },
          orderBy: { expiryDate: 'desc' },
        }),
      ]);

    const holdersByPosId = new Map<string, PositionHolderSummary[]>();
    for (const asg of activeAssignments) {
      if (!asg.positionId) continue;
      const list = holdersByPosId.get(asg.positionId) || [];
      list.push({
        assignmentId: asg.id,
        userId: asg.userId,
        fullName: asg.user.fullName,
        email: asg.user.email,
        status: asg.user.status,
        employmentStatus: asg.employmentStatus,
        role: asg.role,
        jobTitle: asg.jobTitle,
      });
      holdersByPosId.set(asg.positionId, list);
    }

    const totalLinkedByPosId = new Map<string, number>();
    for (const row of allLinkedCounts) {
      if (row.positionId) {
        totalLinkedByPosId.set(row.positionId, row._count._all);
      }
    }

    const tempHandlersByDiv = new Map<string, TemporaryHandlerSummary[]>();
    for (const tr of activeTempReviewers) {
      if (!tr.delegateUser || tr.delegateUser.status === UserStatus.INACTIVE) continue;
      const list = tempHandlersByDiv.get(tr.targetFunction) || [];
      if (!list.some((h) => h.userId === tr.delegateUser.id)) {
        list.push({
          userId: tr.delegateUser.id,
          fullName: tr.delegateUser.fullName,
          email: tr.delegateUser.email,
          expiryDate: tr.expiryDate,
        });
      }
      tempHandlersByDiv.set(tr.targetFunction, list);
    }

    const posById = new Map(allPositions.map((p) => [p.id, p]));
    const activeChildCountMap = new Map<string, number>();
    const inactiveChildCountMap = new Map<string, number>();

    for (const p of allPositions) {
      if (!p.parentPositionId) continue;
      if (p.isActive) {
        activeChildCountMap.set(
          p.parentPositionId,
          (activeChildCountMap.get(p.parentPositionId) || 0) + 1,
        );
      } else {
        inactiveChildCountMap.set(
          p.parentPositionId,
          (inactiveChildCountMap.get(p.parentPositionId) || 0) + 1,
        );
      }
    }

    const enrichedAll: PositionTreeNode[] = allPositions.map((p) => {
      const holders = holdersByPosId.get(p.id) || [];
      const holderCount = holders.length;
      const totalLinked = totalLinkedByPosId.get(p.id) || 0;
      const historicalAssignmentCount = Math.max(0, totalLinked - holderCount);
      const activeChildCount = activeChildCountMap.get(p.id) || 0;
      const inactiveChildCount = inactiveChildCountMap.get(p.id) || 0;
      const parentTitle = p.parentPositionId
        ? posById.get(p.parentPositionId)?.title || null
        : null;

      const temporaryHandlers =
        p.defaultRole === CanonicalRole.HEAD && holderCount === 0
          ? tempHandlersByDiv.get(p.divisionCode) || []
          : [];

      const deactivateBlockReasons: string[] = [];
      if (holderCount > 0) {
        deactivateBlockReasons.push(`${holderCount} karyawan aktif/menunggu aktivasi`);
      }
      if (activeChildCount > 0) {
        deactivateBlockReasons.push(`${activeChildCount} posisi bawahan aktif`);
      }

      const canDeactivate = holderCount === 0 && activeChildCount === 0;

      const deleteBlockReasons = [...deactivateBlockReasons];
      if (canDeactivate && (historicalAssignmentCount > 0 || inactiveChildCount > 0)) {
        deleteBlockReasons.push(
          'Pernah dipakai dalam riwayat penugasan lama atau memiliki posisi bawahan nonaktif. Gunakan tombol Nonaktifkan agar riwayat tetap utuh.',
        );
      }

      const canDelete =
        canDeactivate && historicalAssignmentCount === 0 && inactiveChildCount === 0;

      return {
        id: p.id,
        code: p.code,
        title: p.title,
        divisionCode: p.divisionCode,
        divisionName: formatDivisionLabel(p.divisionCode),
        defaultRole: p.defaultRole,
        parentPositionId: p.parentPositionId,
        parentPositionTitle: parentTitle,
        description: p.description,
        sortOrder: p.sortOrder,
        isActive: p.isActive,
        holders,
        holderCount,
        occupancyStatus: holderCount > 0 ? 'FILLED' : 'VACANT',
        temporaryHandlers,
        activeChildCount,
        inactiveChildCount,
        historicalAssignmentCount,
        canDeactivate,
        canDelete,
        deactivateBlockReasons,
        deleteBlockReasons,
        children: [],
      };
    });

    const visibleBase = options?.includeInactive
      ? enrichedAll
      : enrichedAll.filter((p) => p.isActive);

    const searchLower = String(options?.search || '').trim().toLowerCase();
    const filtered = visibleBase.filter((p) => {
      if (options?.divisionCode && options.divisionCode !== 'ALL' && p.divisionCode !== options.divisionCode) {
        return false;
      }
      if (options?.occupancy === 'FILLED' && p.holderCount === 0) {
        return false;
      }
      if (options?.occupancy === 'VACANT' && p.holderCount > 0) {
        return false;
      }
      if (searchLower) {
        const matchTitle = p.title.toLowerCase().includes(searchLower);
        const matchDiv = p.divisionName.toLowerCase().includes(searchLower);
        const matchHolder = p.holders.some((h) =>
          h.fullName.toLowerCase().includes(searchLower),
        );
        if (!matchTitle && !matchDiv && !matchHolder) return false;
      }
      return true;
    });

    // Bangun pohon hierarki vertikal dari daftar terfilter
    const nodeMap = new Map<string, PositionTreeNode>();
    for (const item of filtered) {
      nodeMap.set(item.id, { ...item, children: [] });
    }
    const roots: PositionTreeNode[] = [];
    for (const node of nodeMap.values()) {
      if (node.parentPositionId && nodeMap.has(node.parentPositionId)) {
        nodeMap.get(node.parentPositionId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }

    const totalPositions = visibleBase.length;
    const filledPositions = visibleBase.filter((p) => p.holderCount > 0).length;
    const vacantPositions = totalPositions - filledPositions;

    return {
      data: filtered,
      tree: roots,
      summary: {
        totalPositions,
        filledPositions,
        vacantPositions,
      },
    };
  }

  async createPosition(dto: CreatePositionDto, actorUserId: string) {
    const cleanTitle = String(dto.title || '').trim();
    if (cleanTitle.length < 2) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Nama posisi minimal 2 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const validDivisionCode = await this.divisionService.assertValidActiveDivisionCode(
      dto.divisionCode,
      'divisionCode',
    );

    const sameDivPositions = await this.prisma.organizationPosition.findMany({
      where: { divisionCode: validDivisionCode },
    });
    const duplicateTitle = sameDivPositions.find(
      (p) => p.title.trim().toLowerCase() === cleanTitle.toLowerCase(),
    );
    if (duplicateTitle) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: `Posisi "${cleanTitle}" sudah terdaftar di divisi ${formatDivisionLabel(validDivisionCode)}.`,
        statusCode: HttpStatus.CONFLICT,
      });
    }

    if (dto.parentPositionId) {
      const parent = await this.prisma.organizationPosition.findUnique({
        where: { id: dto.parentPositionId },
      });
      if (!parent || !parent.isActive) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Posisi atasan induk tidak ditemukan atau sedang nonaktif.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const code = await this.generateUniqueCode(cleanTitle);
    const maxSort = sameDivPositions.reduce((acc, p) => Math.max(acc, p.sortOrder || 0), 0);
    const sortOrder = dto.sortOrder !== undefined ? dto.sortOrder : maxSort + 10;
    const description = dto.description ? dto.description.trim() : null;

    const created = await this.prisma.$transaction(async (tx) => {
      const pos = await tx.organizationPosition.create({
        data: {
          code,
          title: cleanTitle,
          divisionCode: validDivisionCode,
          defaultRole: dto.defaultRole,
          parentPositionId: dto.parentPositionId ?? null,
          description,
          sortOrder,
          isActive: true,
          createdByUserId: actorUserId,
          updatedByUserId: actorUserId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId,
          actionCode: 'ORGANIZATION_POSITION_CREATED',
          relatedEntityType: 'OrganizationPosition',
          relatedEntityId: pos.id,
          valueAfter: {
            code: pos.code,
            title: pos.title,
            divisionCode: pos.divisionCode,
            defaultRole: pos.defaultRole,
            parentPositionId: pos.parentPositionId,
            sortOrder: pos.sortOrder,
          },
        },
      });

      return pos;
    });

    return {
      ...created,
      divisionName: formatDivisionLabel(created.divisionCode),
    };
  }

  async updatePosition(id: string, dto: UpdatePositionDto, actorUserId: string) {
    const existing = await this.prisma.organizationPosition.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Posisi tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const activeHolderCount = await this.prisma.organizationalAssignment.count({
      where: {
        positionId: existing.id,
        endDate: null,
        user: { status: { in: [UserStatus.ACTIVE, UserStatus.INVITED] } },
      },
    });

    const nextTitle = dto.title !== undefined ? dto.title.trim() : existing.title;
    if (nextTitle.length < 2) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Nama posisi minimal 2 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    let nextDivisionCode = existing.divisionCode;
    if (dto.divisionCode !== undefined && dto.divisionCode !== existing.divisionCode) {
      // Perbaikan Audit #3: Kunci perubahan divisi selama masih ditempati karyawan aktif
      if (activeHolderCount > 0) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Divisi tidak dapat diubah selama masih ada ${activeHolderCount} karyawan aktif di posisi ini. Pindahkan penugasan karyawan tersebut di tab Penugasan Karyawan terlebih dahulu, atau buat posisi baru di divisi tujuan.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      nextDivisionCode = await this.divisionService.assertValidActiveDivisionCode(
        dto.divisionCode,
        'divisionCode',
      );
    }

    // Validasi keunikan nama posisi per divisi
    if (
      nextTitle.toLowerCase() !== existing.title.trim().toLowerCase() ||
      nextDivisionCode !== existing.divisionCode
    ) {
      const sameDiv = await this.prisma.organizationPosition.findMany({
        where: { divisionCode: nextDivisionCode },
      });
      const dup = sameDiv.find(
        (p) => p.id !== existing.id && p.title.trim().toLowerCase() === nextTitle.toLowerCase(),
      );
      if (dup) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: `Posisi "${nextTitle}" sudah terdaftar di divisi ${formatDivisionLabel(nextDivisionCode)}.`,
          statusCode: HttpStatus.CONFLICT,
        });
      }
    }

    const nextParentPositionId =
      dto.parentPositionId !== undefined ? dto.parentPositionId : existing.parentPositionId;
    if (nextParentPositionId !== existing.parentPositionId && nextParentPositionId) {
      const parent = await this.prisma.organizationPosition.findUnique({
        where: { id: nextParentPositionId },
      });
      if (!parent || !parent.isActive) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Posisi atasan induk tidak ditemukan atau sedang nonaktif.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const hasCycle = await this.detectPositionCycle(existing.id, nextParentPositionId);
      if (hasCycle) {
        throw new AppException({
          code: ErrorCode.BUSINESS_RULE_REPORTING_CYCLE,
          message:
            'Posisi tidak dapat diarahkan ke dirinya sendiri atau ke posisi yang berada di bawahnya (jalur atasan melingkar).',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const wantsDeactivate = dto.isActive === false && existing.isActive === true;
    if (wantsDeactivate) {
      const activeChildCount = await this.prisma.organizationPosition.count({
        where: { parentPositionId: existing.id, isActive: true },
      });
      if (activeHolderCount > 0 || activeChildCount > 0) {
        const parts: string[] = [];
        if (activeHolderCount > 0) parts.push(`${activeHolderCount} karyawan aktif`);
        if (activeChildCount > 0) parts.push(`${activeChildCount} posisi bawahan aktif`);
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Posisi belum dapat dinonaktifkan karena masih memiliki ${parts.join(' dan ')}. Pindahkan terlebih dahulu sebelum menonaktifkan.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const titleChanged = nextTitle !== existing.title;
    const shouldSyncJobTitle =
      titleChanged && dto.syncActiveHoldersJobTitle === true && activeHolderCount > 0;

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.organizationPosition.update({
        where: { id: existing.id },
        data: {
          title: nextTitle,
          divisionCode: nextDivisionCode,
          defaultRole: dto.defaultRole ?? existing.defaultRole,
          parentPositionId: nextParentPositionId,
          description:
            dto.description !== undefined
              ? dto.description
                ? dto.description.trim()
                : null
              : existing.description,
          sortOrder: dto.sortOrder ?? existing.sortOrder,
          isActive: dto.isActive ?? existing.isActive,
          updatedByUserId: actorUserId,
        },
      });

      let syncedHoldersCount = 0;
      if (shouldSyncJobTitle) {
        // Perbaikan Audit #3: HANYA perbarui jobTitle pada baris aktif, DILARANG mengubah pointTargetTier diam-diam!
        const updateRes = await tx.organizationalAssignment.updateMany({
          where: {
            positionId: existing.id,
            endDate: null,
            user: { status: { in: [UserStatus.ACTIVE, UserStatus.INVITED] } },
          },
          data: {
            jobTitle: nextTitle,
          },
        });
        syncedHoldersCount = updateRes.count;

        if (syncedHoldersCount > 0) {
          await tx.auditLog.create({
            data: {
              actorUserId,
              actionCode: 'ORGANIZATION_POSITION_JOB_TITLE_SYNCED',
              relatedEntityType: 'OrganizationPosition',
              relatedEntityId: updated.id,
              valueBefore: { jobTitle: existing.title },
              valueAfter: { jobTitle: nextTitle, affectedActiveAssignments: syncedHoldersCount },
            },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          actorUserId,
          actionCode: wantsDeactivate
            ? 'ORGANIZATION_POSITION_DEACTIVATED'
            : dto.isActive === true && !existing.isActive
              ? 'ORGANIZATION_POSITION_REACTIVATED'
              : 'ORGANIZATION_POSITION_UPDATED',
          relatedEntityType: 'OrganizationPosition',
          relatedEntityId: updated.id,
          valueBefore: {
            title: existing.title,
            divisionCode: existing.divisionCode,
            defaultRole: existing.defaultRole,
            parentPositionId: existing.parentPositionId,
            sortOrder: existing.sortOrder,
            isActive: existing.isActive,
          },
          valueAfter: {
            title: updated.title,
            divisionCode: updated.divisionCode,
            defaultRole: updated.defaultRole,
            parentPositionId: updated.parentPositionId,
            sortOrder: updated.sortOrder,
            isActive: updated.isActive,
            syncedHoldersCount,
          },
        },
      });

      return { updated, syncedHoldersCount };
    });

    return {
      ...result.updated,
      divisionName: formatDivisionLabel(result.updated.divisionCode),
      syncedHoldersCount: result.syncedHoldersCount,
    };
  }

  async deletePosition(id: string, actorUserId: string) {
    const existing = await this.prisma.organizationPosition.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Posisi tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const [activeHolders, totalLinked, activeChildren, totalChildren] = await Promise.all([
      this.prisma.organizationalAssignment.count({
        where: {
          positionId: existing.id,
          endDate: null,
          user: { status: { in: [UserStatus.ACTIVE, UserStatus.INVITED] } },
        },
      }),
      this.prisma.organizationalAssignment.count({
        where: { positionId: existing.id },
      }),
      this.prisma.organizationPosition.count({
        where: { parentPositionId: existing.id, isActive: true },
      }),
      this.prisma.organizationPosition.count({
        where: { parentPositionId: existing.id },
      }),
    ]);

    if (activeHolders > 0 || activeChildren > 0) {
      const parts: string[] = [];
      if (activeHolders > 0) parts.push(`${activeHolders} karyawan aktif`);
      if (activeChildren > 0) parts.push(`${activeChildren} posisi bawahan aktif`);
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Posisi belum dapat dihapus karena masih memiliki ${parts.join(' dan ')}. Pindahkan terlebih dahulu.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const historicalCount = Math.max(0, totalLinked - activeHolders);
    const inactiveChildren = Math.max(0, totalChildren - activeChildren);
    if (historicalCount > 0 || inactiveChildren > 0) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Posisi "${existing.title}" tidak dapat dihapus permanen karena masih memiliki riwayat penugasan lama atau posisi bawahan nonaktif. Gunakan tombol Nonaktifkan agar catatan riwayat tetap utuh.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.organizationPosition.delete({ where: { id: existing.id } });
      await tx.auditLog.create({
        data: {
          actorUserId,
          actionCode: 'ORGANIZATION_POSITION_DELETED',
          relatedEntityType: 'OrganizationPosition',
          relatedEntityId: existing.id,
          valueBefore: {
            code: existing.code,
            title: existing.title,
            divisionCode: existing.divisionCode,
            defaultRole: existing.defaultRole,
            parentPositionId: existing.parentPositionId,
          },
        },
      });
    });

    return {
      deleted: true,
      id: existing.id,
      code: existing.code,
      title: existing.title,
    };
  }

  async getAssignmentDefaults(positionId: string) {
    await this.divisionService.refreshRegistryFromDb();

    const position = await this.prisma.organizationPosition.findUnique({
      where: { id: positionId },
      include: {
        parentPosition: {
          select: { id: true, title: true, parentPositionId: true },
        },
      },
    });

    if (!position || !position.isActive) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Posisi aktif tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const fetchEligibleHolders = async (posId: string) => {
      const rows = await this.prisma.organizationalAssignment.findMany({
        where: {
          positionId: posId,
          endDate: null,
          employmentStatus: { not: EmploymentStatus.INTERN },
          user: { status: { in: [UserStatus.ACTIVE, UserStatus.INVITED] } },
        },
        select: {
          userId: true,
          user: { select: { id: true, fullName: true, email: true, status: true } },
        },
        orderBy: { user: { fullName: 'asc' } },
      });
      return rows.map((r) => ({
        userId: r.userId,
        fullName: r.user.fullName,
        email: r.user.email,
        status: r.user.status,
      }));
    };

    let managerResolutionMode: ManagerResolutionMode = 'TOP_LEVEL';
    let suggestedDirectManagerId: string | null = null;
    let suggestedDirectManagerName: string | null = null;
    let suggestedDirectManagerStatus: UserStatus | null = null;
    let candidateManagerIds: string[] = [];
    let resolutionNotice = 'Posisi pucuk pimpinan — tidak memerlukan atasan langsung.';

    if (position.parentPositionId && position.parentPosition) {
      const directParentHolders = await fetchEligibleHolders(position.parentPositionId);

      if (directParentHolders.length === 1) {
        const holder = directParentHolders[0];
        managerResolutionMode = 'EXACT_SINGLE';
        suggestedDirectManagerId = holder.userId;
        suggestedDirectManagerName = holder.fullName;
        suggestedDirectManagerStatus = holder.status;
        candidateManagerIds = [holder.userId];
        resolutionNotice =
          holder.status === UserStatus.INVITED
            ? `Atasan langsung disarankan dari pemegang posisi ${position.parentPosition.title}: ${holder.fullName} (Belum Aktivasi).`
            : `Atasan langsung diisi otomatis dari pemegang posisi ${position.parentPosition.title}: ${holder.fullName}.`;
      } else if (directParentHolders.length > 1) {
        managerResolutionMode = 'MULTIPLE_HOLDERS';
        candidateManagerIds = directParentHolders.map((h) => h.userId);
        resolutionNotice = `Posisi atasan induk (${position.parentPosition.title}) saat ini diisi oleh ${directParentHolders.length} orang. Nama mereka ditampilkan di urutan teratas daftar Atasan Langsung agar Anda dapat memilih secara tepat.`;
      } else {
        // Telusuri naik ke posisi induk di atasnya
        let ancestorId = position.parentPosition.parentPositionId;
        let depth = 0;
        let foundAncestor = false;

        while (ancestorId && depth < 20) {
          const ancestor = await this.prisma.organizationPosition.findUnique({
            where: { id: ancestorId },
            select: { id: true, title: true, parentPositionId: true },
          });
          if (!ancestor) break;

          const ancestorHolders = await fetchEligibleHolders(ancestor.id);
          if (ancestorHolders.length === 1) {
            const holder = ancestorHolders[0];
            managerResolutionMode = 'FALLBACK_ANCESTOR';
            suggestedDirectManagerId = holder.userId;
            suggestedDirectManagerName = holder.fullName;
            suggestedDirectManagerStatus = holder.status;
            candidateManagerIds = [holder.userId];
            resolutionNotice = `Posisi atasan langsung (${position.parentPosition.title}) belum terisi. Sistem menyarankan atasan di atasnya (${ancestor.title} — ${holder.fullName}${holder.status === UserStatus.INVITED ? ', Belum Aktivasi' : ''}), atau silakan pilih atasan sementara lainnya.`;
            foundAncestor = true;
            break;
          } else if (ancestorHolders.length > 1) {
            managerResolutionMode = 'FALLBACK_ANCESTOR';
            candidateManagerIds = ancestorHolders.map((h) => h.userId);
            resolutionNotice = `Posisi atasan langsung (${position.parentPosition.title}) belum terisi. Posisi di atasnya (${ancestor.title}) diisi oleh ${ancestorHolders.length} orang — silakan pilih atasan sementara dari daftar teratas.`;
            foundAncestor = true;
            break;
          }

          ancestorId = ancestor.parentPositionId;
          depth++;
        }

        if (!foundAncestor) {
          managerResolutionMode = 'NO_ELIGIBLE_HOLDER';
          resolutionNotice = `Posisi atasan langsung (${position.parentPosition.title}) belum terisi. Silakan pilih Atasan Langsung secara manual bila diperlukan.`;
        }
      }
    }

    // Cari karyawan aktif pada posisi bawahan langsung (untuk opsi pengalihan atasan saat posisi induk kosong baru diisi)
    const directChildPositions = await this.prisma.organizationPosition.findMany({
      where: { parentPositionId: position.id, isActive: true },
      select: { id: true, title: true },
    });

    const childPositionIds = directChildPositions.map((c) => c.id);
    const currentHoldersOfThisPos = await this.prisma.organizationalAssignment.findMany({
      where: {
        positionId: position.id,
        endDate: null,
        user: { status: { in: [UserStatus.ACTIVE, UserStatus.INVITED] } },
      },
      select: { userId: true },
    });
    const currentHolderSet = new Set(currentHoldersOfThisPos.map((h) => h.userId));

    const directChildAssignments =
      childPositionIds.length > 0
        ? await this.prisma.organizationalAssignment.findMany({
            where: {
              positionId: { in: childPositionIds },
              endDate: null,
              user: { status: { in: [UserStatus.ACTIVE, UserStatus.INVITED] } },
            },
            select: {
              userId: true,
              jobTitle: true,
              directManagerId: true,
              user: { select: { fullName: true, status: true } },
            },
            orderBy: { user: { fullName: 'asc' } },
          })
        : [];

    const reassignableSubordinates = directChildAssignments
      .filter((a) => !a.directManagerId || !currentHolderSet.has(a.directManagerId))
      .map((a) => ({
        userId: a.userId,
        fullName: a.user.fullName,
        jobTitle: a.jobTitle,
        status: a.user.status,
      }));

    return {
      positionId: position.id,
      positionCode: position.code,
      divisionCode: position.divisionCode,
      divisionName: formatDivisionLabel(position.divisionCode),
      jobTitle: position.title,
      defaultRole: position.defaultRole,
      parentPositionId: position.parentPositionId,
      parentPositionTitle: position.parentPosition?.title || null,
      managerResolutionMode,
      suggestedDirectManagerId,
      suggestedDirectManagerName,
      suggestedDirectManagerStatus,
      candidateManagerIds,
      resolutionNotice,
      reassignableSubordinatesCount: reassignableSubordinates.length,
      reassignableSubordinates,
    };
  }
}
