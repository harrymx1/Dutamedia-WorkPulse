import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AssignOrgDto } from '../dto/assign-org.dto';
import { HierarchyCycleDetector } from '../utils/hierarchy-cycle.detector';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { CanonicalRole, EmploymentStatus, UserStatus } from '@prisma/client';
import { toJakartaDateOnly } from '../../common/time/date-only.util';
import { assertUserIsNotIntern } from '../utils/employment-status.util';
import { resolveDefaultPointTargetTier } from '../utils/point-target-tier.util';
import { DivisionService } from './division.service';
import {
  formatDivisionLabel,
  normalizeDivisionCode,
} from '../constants/division.defaults';

const ROLE_RANK: Record<CanonicalRole, number> = {
  [CanonicalRole.EMPLOYEE]: 1,
  [CanonicalRole.SUPERVISOR]: 2,
  [CanonicalRole.PROJECT_MANAGER]: 2,
  [CanonicalRole.HEAD]: 3,
  [CanonicalRole.HRGA]: 3,
  [CanonicalRole.CEO_MANAGEMENT]: 4,
  [CanonicalRole.SYSTEM_ADMIN]: 4,
};

const ROLE_LABELS: Record<CanonicalRole, string> = {
  [CanonicalRole.EMPLOYEE]: 'Karyawan',
  [CanonicalRole.SUPERVISOR]: 'Supervisor',
  [CanonicalRole.PROJECT_MANAGER]: 'Manajer Proyek',
  [CanonicalRole.HEAD]: 'Kepala Divisi',
  [CanonicalRole.HRGA]: 'HRGA',
  [CanonicalRole.CEO_MANAGEMENT]: 'Direktur / CEO',
  [CanonicalRole.SYSTEM_ADMIN]: 'Admin Sistem',
};

export interface ValidateAssignmentGovernanceParams {
  targetUserId?: string | null;
  targetUserName?: string | null;
  role: CanonicalRole;
  functionCode: string;
  positionId?: string | null;
  employmentStatus: EmploymentStatus;
  directManagerId?: string | null;
  effectiveDate: Date;
  endDate?: Date | null;
}

@Injectable()
export class OrganizationService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly divisionService?: DivisionService,
  ) {}

  /**
   * Satu aturan validasi tata kelola penugasan bersama (Perbaikan Audit #2).
   * Dipakai oleh OrganizationService.assignUser DAN AdminUsersService.createUser.
   */
  async validateAssignmentGovernance(
    params: ValidateAssignmentGovernanceParams,
  ): Promise<{ normalizedFunction: string; validatedPositionId: string | null }> {
    const {
      targetUserId,
      targetUserName,
      role,
      functionCode,
      positionId,
      employmentStatus,
      directManagerId,
      effectiveDate,
      endDate,
    } = params;

    const normalizedFunction = this.divisionService
      ? await this.divisionService.assertValidActiveDivisionCode(functionCode, 'function')
      : normalizeDivisionCode(functionCode);

    if (!normalizedFunction) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Divisi wajib diisi.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    let validatedPositionId: string | null = null;
    if (positionId) {
      const posModel = (this.prisma as any).organizationPosition;
      if (posModel?.findUnique) {
        const position = await posModel.findUnique({ where: { id: positionId } });
        if (!position || !position.isActive) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Posisi yang dipilih tidak ditemukan atau sedang nonaktif.',
            statusCode: HttpStatus.BAD_REQUEST,
            details: [{ field: 'positionId', issue: 'Posisi tidak valid atau nonaktif.' }],
          });
        }
        if (position.divisionCode !== normalizedFunction) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Posisi "${position.title}" berada di divisi ${formatDivisionLabel(position.divisionCode)}, tidak cocok dengan divisi ${formatDivisionLabel(normalizedFunction)}.`,
            statusCode: HttpStatus.BAD_REQUEST,
            details: [{ field: 'positionId', issue: 'Divisi posisi tidak cocok.' }],
          });
        }
      }
      validatedPositionId = positionId;
    }

    if (employmentStatus === EmploymentStatus.INTERN) {
      if (role !== CanonicalRole.EMPLOYEE) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Karyawan berstatus Intern hanya dapat menggunakan peran Staff / Employee.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (!endDate || isNaN(endDate.getTime())) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Tanggal selesai magang wajib diisi untuk karyawan berstatus Intern.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    if (endDate && endDate < effectiveDate) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tanggal selesai penugasan tidak boleh lebih awal dari tanggal efektif.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (directManagerId) {
      if (targetUserId && targetUserId === directManagerId) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Karyawan tidak dapat ditugaskan sebagai atasan langsung bagi dirinya sendiri.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const manager = await this.prisma.user.findUnique({
        where: { id: directManagerId },
      });

      if (!manager) {
        throw new AppException({
          code: ErrorCode.RESOURCE_NOT_FOUND,
          message: 'Atasan langsung yang dipilih tidak ditemukan.',
          statusCode: HttpStatus.NOT_FOUND,
        });
      }

      if (manager.status === UserStatus.INACTIVE) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Atasan langsung yang dipilih berstatus nonaktif sehingga tidak dapat ditugaskan.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      await assertUserIsNotIntern(
        this.prisma,
        directManagerId,
        'atasan langsung',
        effectiveDate,
      );

      // Deteksi Siklus Pelaporan Hierarki bila userId sudah ada
      if (targetUserId) {
        const cycleResult = await HierarchyCycleDetector.detectCycle(
          targetUserId,
          directManagerId,
          async (userId) => {
            const active = await this.getUserActiveAssignment(userId, effectiveDate);
            return active?.directManagerId || null;
          },
        );

        if (cycleResult.hasCycle) {
          const uniqueCycleIds = Array.from(new Set(cycleResult.cyclePath));
          const nameMap = new Map<string, string>();
          if (targetUserName) nameMap.set(targetUserId, targetUserName);
          if (manager?.fullName) nameMap.set(manager.id, manager.fullName);

          if (this.prisma.user?.findMany) {
            const cycleUsers = await this.prisma.user.findMany({
              where: { id: { in: uniqueCycleIds } },
              select: { id: true, fullName: true },
            });
            for (const u of cycleUsers || []) {
              if (u.fullName) nameMap.set(u.id, u.fullName);
            }
          }

          const readablePath = cycleResult.cyclePath
            .map((id) => nameMap.get(id) || id)
            .join(' → ');

          throw new AppException({
            code: ErrorCode.BUSINESS_RULE_REPORTING_CYCLE,
            message: `Penugasan ditolak: Atasan langsung yang dipilih berada di bawah garis pelaporan karyawan ini sehingga membentuk siklus melingkar (${readablePath}).`,
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            details: [
              {
                field: 'directManagerId',
                issue: `Siklus pelaporan hierarki melingkar: ${readablePath}`,
              },
            ],
          });
        }
      }

      // Pastikan pangkat peran atasan langsung minimal setara atau lebih tinggi
      const managerActiveAssignment = await this.getUserActiveAssignment(
        directManagerId,
        effectiveDate,
      );
      if (
        managerActiveAssignment &&
        (ROLE_RANK[managerActiveAssignment.role] ?? 0) < (ROLE_RANK[role] ?? 0)
      ) {
        const managerRoleLabel =
          ROLE_LABELS[managerActiveAssignment.role] || managerActiveAssignment.role;
        const assigneeRoleLabel = ROLE_LABELS[role] || role;
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Penugasan ditolak: ${manager.fullName || 'Atasan langsung yang dipilih'} memiliki peran ${managerRoleLabel} yang lebih rendah dari ${assigneeRoleLabel}, sehingga tidak dapat ditugaskan sebagai atasan langsung.`,
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          details: [
            {
              field: 'directManagerId',
              issue: 'Direct manager role rank is lower than assignee role rank',
            },
          ],
        });
      }
    }

    // Pastikan maksimal 1 Kepala Divisi (HEAD) aktif/menunggu aktivasi per divisi
    if (role === CanonicalRole.HEAD && this.prisma.organizationalAssignment?.findFirst) {
      const existingHead = await this.prisma.organizationalAssignment.findFirst({
        where: {
          function: normalizedFunction,
          role: CanonicalRole.HEAD,
          ...(targetUserId ? { userId: { not: targetUserId } } : {}),
          user: { status: { in: [UserStatus.ACTIVE, UserStatus.INVITED] } },
          ...(endDate ? { effectiveDate: { lte: endDate } } : {}),
          OR: [{ endDate: null }, { endDate: { gte: effectiveDate } }],
        },
        include: {
          user: { select: { id: true, fullName: true } },
        },
        orderBy: { effectiveDate: 'desc' },
      });

      if (existingHead) {
        const divLabel = formatDivisionLabel(normalizedFunction);
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Penugasan ditolak: Divisi ${divLabel} sudah memiliki Kepala Divisi aktif (${existingHead.user?.fullName || 'pejabat lain'}). Mutasikan atau ubah peran Kepala Divisi sebelumnya terlebih dahulu sebelum menunjuk penggantinya.`,
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          details: [
            {
              field: 'role',
              issue: 'Division already has an active HEAD',
            },
          ],
        });
      }
    }

    return { normalizedFunction, validatedPositionId };
  }

  /**
   * Mengalihkan atasan langsung karyawan aktif pada posisi bawahan langsung ke pejabat baru,
   * dengan membuat baris effective-dating baru (>= hari ini WIB agar patuh trg_no_backdating)
   * dan menutup baris lama pada H-1 (Perbaikan Audit #3).
   */
  async reassignDirectChildSubordinatesTx(
    tx: any,
    params: {
      positionId: string;
      newManagerUserId: string;
      newManagerRole: CanonicalRole;
      effectiveDate: Date;
      adminUserId: string;
    },
  ): Promise<{ reassignedCount: number; skippedCount: number }> {
    const posModel = tx.organizationPosition;
    if (!posModel?.findMany) {
      return { reassignedCount: 0, skippedCount: 0 };
    }

    const childPositions = await posModel.findMany({
      where: { parentPositionId: params.positionId, isActive: true },
      select: { id: true },
    });
    const childPosIds = childPositions.map((p: any) => p.id);
    if (childPosIds.length === 0) {
      return { reassignedCount: 0, skippedCount: 0 };
    }

    const todayWib = toJakartaDateOnly();
    const safeEffectiveDate =
      params.effectiveDate >= todayWib ? params.effectiveDate : todayWib;

    const childAssignments = await tx.organizationalAssignment.findMany({
      where: {
        positionId: { in: childPosIds },
        endDate: null,
        userId: { not: params.newManagerUserId },
        user: { status: { in: [UserStatus.ACTIVE, UserStatus.INVITED] } },
      },
    });

    let reassignedCount = 0;
    let skippedCount = 0;

    for (const sub of childAssignments) {
      if (sub.directManagerId === params.newManagerUserId) {
        continue;
      }
      if ((ROLE_RANK[params.newManagerRole] ?? 0) < (ROLE_RANK[sub.role as CanonicalRole] ?? 0)) {
        skippedCount += 1;
        continue;
      }

      const cycleCheck = await HierarchyCycleDetector.detectCycle(
        sub.userId,
        params.newManagerUserId,
        async (uid) => {
          const active = await tx.organizationalAssignment.findFirst({
            where: {
              userId: uid,
              effectiveDate: { lte: safeEffectiveDate },
              OR: [{ endDate: null }, { endDate: { gte: safeEffectiveDate } }],
            },
            orderBy: { effectiveDate: 'desc' },
          });
          return active?.directManagerId || null;
        },
      );
      if (cycleCheck.hasCycle) {
        skippedCount += 1;
        continue;
      }

      const closingDate = new Date(safeEffectiveDate);
      closingDate.setDate(closingDate.getDate() - 1);
      const safeClosingDate =
        closingDate >= sub.effectiveDate ? closingDate : sub.effectiveDate;

      await tx.organizationalAssignment.update({
        where: { id: sub.id },
        data: {
          endDate: safeClosingDate,
          updatedAt: new Date(),
        },
      });

      const created = await tx.organizationalAssignment.create({
        data: {
          userId: sub.userId,
          positionId: sub.positionId,
          jobTitle: sub.jobTitle,
          role: sub.role,
          function: sub.function,
          employmentStatus: sub.employmentStatus,
          pointTargetTier: sub.pointTargetTier,
          directManagerId: params.newManagerUserId,
          effectiveDate: safeEffectiveDate,
          endDate: sub.endDate,
          assignmentReason:
            'Penyesuaian otomatis atasan langsung mengikuti pengisian posisi atasan induk',
          createdByUserId: params.adminUserId,
        },
      });

      if (tx.auditLog?.create) {
        await tx.auditLog.create({
          data: {
            actorUserId: params.adminUserId,
            actionCode: 'ORGANIZATION_SUBORDINATE_MANAGER_REASSIGNED',
            relatedEntityType: 'OrganizationalAssignment',
            relatedEntityId: created.id,
            valueBefore: {
              userId: sub.userId,
              directManagerId: sub.directManagerId,
            },
            valueAfter: {
              userId: sub.userId,
              directManagerId: params.newManagerUserId,
              effectiveDate: safeEffectiveDate.toISOString().split('T')[0],
            },
          },
        });
      }

      reassignedCount += 1;
    }

    return { reassignedCount, skippedCount };
  }

  async assignUser(dto: AssignOrgDto, adminUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
    });

    if (!user) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pengguna yang akan ditugaskan tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const targetEmploymentStatus = dto.employmentStatus || EmploymentStatus.PERMANENT;
    const effectiveDate = new Date(dto.effectiveDate);
    const parsedEndDate = dto.endDate ? new Date(dto.endDate) : null;

    const { normalizedFunction, validatedPositionId } =
      await this.validateAssignmentGovernance({
        targetUserId: dto.userId,
        targetUserName: user.fullName,
        role: dto.role,
        functionCode: dto.function,
        positionId: dto.positionId,
        employmentStatus: targetEmploymentStatus,
        directManagerId: dto.directManagerId,
        effectiveDate,
        endDate: parsedEndDate,
      });

    const resolvedPointTargetTier = resolveDefaultPointTargetTier(
      dto.role,
      targetEmploymentStatus,
      dto.jobTitle,
    );

    // Eksekusi Effective-Dating dalam Satu Transaksi (WP-EP03-TK002)
    return await this.prisma.$transaction(async (tx) => {
      const activeAssignments = await tx.organizationalAssignment.findMany({
        where: {
          userId: dto.userId,
          OR: [{ endDate: null }, { endDate: { gte: effectiveDate } }],
        },
      });

      for (const oldAssignment of activeAssignments) {
        const closingDate = new Date(effectiveDate);
        closingDate.setDate(closingDate.getDate() - 1);

        const safeClosingDate =
          closingDate >= oldAssignment.effectiveDate
            ? closingDate
            : oldAssignment.effectiveDate;

        await tx.organizationalAssignment.update({
          where: { id: oldAssignment.id },
          data: {
            endDate: safeClosingDate,
            updatedAt: new Date(),
          },
        });
      }

      const newAssignment = await tx.organizationalAssignment.create({
        data: {
          userId: dto.userId,
          positionId: validatedPositionId,
          jobTitle: dto.jobTitle.trim(),
          role: dto.role,
          function: normalizedFunction,
          employmentStatus: targetEmploymentStatus,
          pointTargetTier: resolvedPointTargetTier,
          directManagerId: dto.directManagerId || null,
          effectiveDate,
          endDate: parsedEndDate,
          assignmentReason: dto.assignmentReason.trim(),
          createdByUserId: adminUserId,
        },
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          directManager: { select: { id: true, fullName: true, email: true } },
        },
      });

      let subordinateReassignment = { reassignedCount: 0, skippedCount: 0 };
      if (dto.reassignDirectChildSubordinates && validatedPositionId) {
        subordinateReassignment = await this.reassignDirectChildSubordinatesTx(tx, {
          positionId: validatedPositionId,
          newManagerUserId: dto.userId,
          newManagerRole: dto.role,
          effectiveDate,
          adminUserId,
        });
      }

      return {
        ...newAssignment,
        reassignedSubordinatesCount: subordinateReassignment.reassignedCount,
        skippedSubordinatesCount: subordinateReassignment.skippedCount,
      };
    });
  }

  async getUserActiveAssignment(userId: string, targetDate = new Date()) {
    const dateOnly = toJakartaDateOnly(targetDate);
    return await this.prisma.organizationalAssignment.findFirst({
      where: {
        userId,
        effectiveDate: { lte: dateOnly },
        OR: [{ endDate: null }, { endDate: { gte: dateOnly } }],
      },
      orderBy: { effectiveDate: 'desc' },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        directManager: { select: { id: true, fullName: true, email: true } },
      },
    });
  }

  async listAssignments(options: {
    page?: number;
    limit?: number;
    function?: string;
    role?: CanonicalRole;
    activeOnly?: boolean;
    statusFilter?: 'active' | 'historical' | 'all';
  }) {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(options.limit) || 20));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (options.function) where.function = normalizeDivisionCode(options.function);
    if (options.role) where.role = options.role;

    const today = toJakartaDateOnly();
    const effectiveFilter =
      options.statusFilter || (options.activeOnly ? 'active' : 'all');

    if (effectiveFilter === 'active') {
      where.effectiveDate = { lte: today };
      where.OR = [{ endDate: null }, { endDate: { gte: today } }];
    } else if (effectiveFilter === 'historical') {
      where.endDate = { lt: today };
    }

    const [totalRecords, data] = await Promise.all([
      this.prisma.organizationalAssignment.count({ where }),
      this.prisma.organizationalAssignment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { effectiveDate: 'desc' },
        include: {
          user: { select: { id: true, fullName: true, email: true, status: true } },
          position: { select: { id: true, code: true, title: true } },
          directManager: { select: { id: true, fullName: true, email: true } },
        },
      }),
    ]);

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

  async listActiveUsers(options?: { includeInvited?: boolean }): Promise<
    Array<{
      id: string;
      fullName: string;
      email: string;
      status?: UserStatus;
      positionId?: string | null;
      jobTitle?: string | null;
      role?: CanonicalRole | null;
      function?: string | null;
      employmentStatus?: EmploymentStatus;
      assignmentEndDate?: string | null;
      directManagerId?: string | null;
    }>
  > {
    const today = toJakartaDateOnly();
    const allowedStatuses = options?.includeInvited
      ? [UserStatus.ACTIVE, UserStatus.INVITED]
      : [UserStatus.ACTIVE];

    const users = await this.prisma.user.findMany({
      where: { status: { in: allowedStatuses } },
      select: {
        id: true,
        fullName: true,
        email: true,
        status: true,
        orgAssignments: {
          where: {
            effectiveDate: { lte: today },
            OR: [{ endDate: null }, { endDate: { gte: today } }],
          },
          orderBy: { effectiveDate: 'desc' },
          take: 1,
          select: {
            positionId: true,
            jobTitle: true,
            role: true,
            function: true,
            employmentStatus: true,
            endDate: true,
            directManagerId: true,
          },
        },
      },
      orderBy: { fullName: 'asc' },
    });

    return users.map((u) => {
      const activeOrg = u.orgAssignments?.[0];
      return {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        status: u.status,
        positionId: (activeOrg as any)?.positionId || null,
        jobTitle: activeOrg?.jobTitle || null,
        role: activeOrg?.role || null,
        function: activeOrg?.function || null,
        employmentStatus: (activeOrg as any)?.employmentStatus || EmploymentStatus.PERMANENT,
        assignmentEndDate: activeOrg?.endDate
          ? new Date(activeOrg.endDate).toISOString().split('T')[0]
          : null,
        directManagerId: activeOrg?.directManagerId || null,
      };
    });
  }
}
