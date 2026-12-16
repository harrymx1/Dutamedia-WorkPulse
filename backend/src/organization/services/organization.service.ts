import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AssignOrgDto } from '../dto/assign-org.dto';
import { HierarchyCycleDetector } from '../utils/hierarchy-cycle.detector';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { CanonicalFunction, CanonicalRole, EmploymentStatus, PointTargetTier } from '@prisma/client';
import { toJakartaDateOnly } from '../../common/time/date-only.util';
import { assertUserIsNotIntern } from '../utils/employment-status.util';
import { resolveDefaultPointTargetTier } from '../utils/point-target-tier.util';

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

const FUNCTION_LABELS: Record<CanonicalFunction, string> = {
  [CanonicalFunction.Engineering]: 'Engineering',
  [CanonicalFunction.Quality]: 'Quality',
  [CanonicalFunction.OperationsInfrastructure]: 'Operations & Infrastructure',
  [CanonicalFunction.RnD]: 'R&D',
  [CanonicalFunction.Delivery]: 'Delivery',
  [CanonicalFunction.BusinessDevelopment]: 'Business Development',
  [CanonicalFunction.SalesEnablementPresales]: 'Sales Enablement & Presales',
  [CanonicalFunction.Finance]: 'Finance',
  [CanonicalFunction.HRGA]: 'HRGA',
  [CanonicalFunction.Management]: 'Management',
};

@Injectable()
export class OrganizationService {
  constructor(private readonly prisma: PrismaService) {}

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

    if (targetEmploymentStatus === EmploymentStatus.INTERN) {
      if (dto.role !== CanonicalRole.EMPLOYEE) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Karyawan berstatus Intern hanya dapat menggunakan peran Staff / Employee.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (!parsedEndDate || isNaN(parsedEndDate.getTime())) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Tanggal selesai magang wajib diisi untuk karyawan berstatus Intern.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (dto.pointTargetTier && dto.pointTargetTier !== PointTargetTier.JUNIOR_INTERN) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Karyawan berstatus Magang / Intern wajib menggunakan Kelompok Target Poin Magang / Junior.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const isNonTargetExecRole =
      dto.role === CanonicalRole.CEO_MANAGEMENT || dto.role === CanonicalRole.SYSTEM_ADMIN;

    if (dto.pointTargetTier === PointTargetTier.EXEMPT && !isNonTargetExecRole) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Kelompok Dikecualikan Target Poin hanya untuk Direktur / Admin Sistem. Untuk karyawan operasional, gunakan menu Manajemen Dispensasi.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const resolvedPointTargetTier =
      targetEmploymentStatus === EmploymentStatus.INTERN
        ? PointTargetTier.JUNIOR_INTERN
        : isNonTargetExecRole
          ? PointTargetTier.EXEMPT
          : dto.pointTargetTier || resolveDefaultPointTargetTier(dto.role, targetEmploymentStatus);

    if (parsedEndDate && parsedEndDate < effectiveDate) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tanggal selesai penugasan tidak boleh lebih awal dari tanggal efektif.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (dto.directManagerId) {
      if (dto.userId === dto.directManagerId) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Karyawan tidak dapat ditugaskan sebagai atasan langsung bagi dirinya sendiri.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const manager = await this.prisma.user.findUnique({
        where: { id: dto.directManagerId },
      });

      if (!manager) {
        throw new AppException({
          code: ErrorCode.RESOURCE_NOT_FOUND,
          message: 'Atasan langsung yang dipilih tidak ditemukan.',
          statusCode: HttpStatus.NOT_FOUND,
        });
      }

      await assertUserIsNotIntern(
        this.prisma,
        dto.directManagerId,
        'atasan langsung',
        effectiveDate,
      );

      // Deteksi Siklus Pelaporan Hierarki (WP-EP03-TK003)
      const effectiveDateParsed = new Date(dto.effectiveDate);
      const cycleResult = await HierarchyCycleDetector.detectCycle(
        dto.userId,
        dto.directManagerId,
        async (userId) => {
          const active = await this.getUserActiveAssignment(userId, effectiveDateParsed);
          return active?.directManagerId || null;
        },
      );

      if (cycleResult.hasCycle) {
        const uniqueCycleIds = Array.from(new Set(cycleResult.cyclePath));
        const nameMap = new Map<string, string>();
        if (user?.fullName) nameMap.set(user.id, user.fullName);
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

      // Pastikan pangkat peran atasan langsung minimal setara atau lebih tinggi (tidak di bawah bawahan)
      const managerActiveAssignment = await this.getUserActiveAssignment(
        dto.directManagerId,
        effectiveDateParsed,
      );
      if (
        managerActiveAssignment &&
        (ROLE_RANK[managerActiveAssignment.role] ?? 0) < (ROLE_RANK[dto.role] ?? 0)
      ) {
        const managerRoleLabel =
          ROLE_LABELS[managerActiveAssignment.role] || managerActiveAssignment.role;
        const assigneeRoleLabel = ROLE_LABELS[dto.role] || dto.role;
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

    // Pastikan maksimal 1 Kepala Divisi (HEAD) aktif per divisi pada periode berlaku yang bersinggungan
    if (dto.role === CanonicalRole.HEAD && this.prisma.organizationalAssignment?.findFirst) {
      const existingHead = await this.prisma.organizationalAssignment.findFirst({
        where: {
          function: dto.function,
          role: CanonicalRole.HEAD,
          userId: { not: dto.userId },
          user: { status: 'ACTIVE' },
          ...(parsedEndDate ? { effectiveDate: { lte: parsedEndDate } } : {}),
          OR: [{ endDate: null }, { endDate: { gte: effectiveDate } }],
        },
        include: {
          user: { select: { id: true, fullName: true } },
        },
        orderBy: { effectiveDate: 'desc' },
      });

      if (existingHead) {
        const divLabel = FUNCTION_LABELS[dto.function] || dto.function;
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

    // Eksekusi Effective-Dating dalam Satu Transaksi (WP-EP03-TK002)
    return await this.prisma.$transaction(async (tx) => {
      // 1. Cari penugasan aktif sebelumnya yang bersinggungan
      const activeAssignments = await tx.organizationalAssignment.findMany({
        where: {
          userId: dto.userId,
          OR: [{ endDate: null }, { endDate: { gte: effectiveDate } }],
        },
      });

      // 2. Tutup penugasan lama (set endDate = effectiveDate - 1 hari)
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

      // 3. Masukkan baris penugasan baru
      const newAssignment = await tx.organizationalAssignment.create({
        data: {
          userId: dto.userId,
          jobTitle: dto.jobTitle.trim(),
          role: dto.role,
          function: dto.function,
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

      return newAssignment;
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
    function?: CanonicalFunction;
    role?: CanonicalRole;
    activeOnly?: boolean;
  }) {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(options.limit) || 20));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (options.function) where.function = options.function;
    if (options.role) where.role = options.role;
    if (options.activeOnly) {
      const today = toJakartaDateOnly();
      where.effectiveDate = { lte: today };
      where.OR = [{ endDate: null }, { endDate: { gte: today } }];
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

  async listActiveUsers(): Promise<Array<{
    id: string;
    fullName: string;
    email: string;
    jobTitle?: string | null;
    role?: CanonicalRole | null;
    function?: CanonicalFunction | null;
    employmentStatus?: EmploymentStatus;
    pointTargetTier?: PointTargetTier;
    assignmentEndDate?: string | null;
    directManagerId?: string | null;
  }>> {
    const today = toJakartaDateOnly();
    const users = await this.prisma.user.findMany({
      where: { status: 'ACTIVE' },
      select: {
        id: true,
        fullName: true,
        email: true,
        orgAssignments: {
          where: {
            effectiveDate: { lte: today },
            OR: [{ endDate: null }, { endDate: { gte: today } }],
          },
          orderBy: { effectiveDate: 'desc' },
          take: 1,
          select: {
            jobTitle: true,
            role: true,
            function: true,
            employmentStatus: true,
            pointTargetTier: true,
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
        jobTitle: activeOrg?.jobTitle || null,
        role: activeOrg?.role || null,
        function: activeOrg?.function || null,
        employmentStatus: (activeOrg as any)?.employmentStatus || EmploymentStatus.PERMANENT,
        pointTargetTier:
          (activeOrg as any)?.pointTargetTier ||
          resolveDefaultPointTargetTier(activeOrg?.role, (activeOrg as any)?.employmentStatus),
        assignmentEndDate: activeOrg?.endDate
          ? new Date(activeOrg.endDate).toISOString().split('T')[0]
          : null,
        directManagerId: activeOrg?.directManagerId || null,
      };
    });
  }
}

