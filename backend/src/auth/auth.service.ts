import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordHasherService } from './services/password-hasher.service';
import { TokenService } from './services/token.service';
import { LoginDto } from './dto/login.dto';
import { ActivateDto } from './dto/activate.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { AppException } from '../common/exceptions/app.exception';
import { ErrorCode } from '../common/constants/error-codes';
import { CanonicalRole } from '@prisma/client';
import { toJakartaDateOnly } from '../common/time/date-only.util';
import { ensurePolicyOwnersBaselineSynced } from '../policy/policy-owner-sync.util';
import {
  hasActiveBlockerAssignment,
  resolveOwnedBlockerCategories,
} from './utils/category-owner.util';
import {
  ActiveExemptionInfo,
  ReminderScheduleInfo,
  resolveUserProfileExtras,
} from './utils/profile-context.util';

export interface InvitationPreviewResult {
  valid: boolean;
  status: 'PENDING' | 'USED' | 'REVOKED' | 'EXPIRED' | 'NOT_FOUND';
  message?: string;
  account?: {
    fullName: string;
    email: string;
    department: string | null;
    jobTitle: string | null;
  };
}

export interface PasswordResetPreviewResult {
  valid: boolean;
  status: 'PENDING' | 'USED' | 'REVOKED' | 'EXPIRED' | 'NOT_FOUND' | 'INACTIVE_USER';
  message?: string;
  account?: {
    fullName: string;
    email: string;
    department: string | null;
    jobTitle: string | null;
  };
}

function formatFunctionLabel(fn?: string | null): string | null {
  if (!fn) return null;
  switch (fn) {
    case 'OperationsInfrastructure':
      return 'Operations & Infrastructure';
    case 'BusinessDevelopment':
      return 'Business Development';
    case 'SalesEnablementPresales':
      return 'Sales Enablement & Presales';
    case 'RnD':
      return 'R&D';
    default:
      return fn;
  }
}

export interface LoginResult {
  accessToken: string;
  csrfToken: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: string;
    status: string;
    jobTitle?: string | null;
    function?: string | null;
    employmentStatus?: string | null;
    assignmentEffectiveDate?: string | null;
    assignmentEndDate?: string | null;
    managerName?: string | null;
    hasSubordinates?: boolean;
    isTemporaryReviewer?: boolean;
    isProjectLead?: boolean;
    isPolicyOwner?: boolean;
    ownedPolicyCategories?: string[];
    isCategoryOwner?: boolean;
    ownedBlockerCategories?: string[];
    hasAssignedBlockers?: boolean;
    activeExemption?: ActiveExemptionInfo | null;
    reminderSchedule?: ReminderScheduleInfo | null;
  };
  session: {
    id: string;
    expiresAt: Date;
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasherService,
    private readonly tokenService: TokenService,
  ) {}

  async login(
    loginDto: LoginDto,
    meta: { ipAddress?: string; userAgent?: string } = {},
  ): Promise<LoginResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: loginDto.email.toLowerCase().trim() },
    });

    if (!user) {
      throw new AppException({
        code: ErrorCode.AUTH_UNAUTHENTICATED,
        message: 'Alamat email atau kata sandi tidak valid.',
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }

    if (user.status === 'INVITED') {
      throw new AppException({
        code: ErrorCode.AUTH_UNAUTHENTICATED,
        message:
          'Akun Anda belum diaktifkan. Silakan periksa tautan aktivasi pada email Anda atau hubungi administrator.',
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }

    if (user.status === 'INACTIVE') {
      throw new AppException({
        code: ErrorCode.AUTH_UNAUTHENTICATED,
        message:
          'Akun Anda dinonaktifkan oleh administrator. Hubungi HRGA untuk informasi lebih lanjut.',
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }

    if (user.mustResetPassword) {
      throw new AppException({
        code: ErrorCode.AUTH_UNAUTHENTICATED,
        message:
          'Kata sandi akun Anda sedang dalam proses atur ulang oleh Admin/HRGA. Silakan gunakan tautan atau token atur ulang kata sandi untuk membuat kata sandi baru.',
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }

    if (!user.passwordHash) {
      throw new AppException({
        code: ErrorCode.AUTH_UNAUTHENTICATED,
        message: 'Akun belum memiliki kata sandi aktif.',
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }

    const isPasswordValid = await this.passwordHasher.verify(
      loginDto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new AppException({
        code: ErrorCode.AUTH_UNAUTHENTICATED,
        message: 'Alamat email atau kata sandi tidak valid.',
        statusCode: HttpStatus.UNAUTHORIZED,
      });
    }

    // Resolusi Peran Aktif Pengguna dari Penugasan Organisasi Aktif
    const today = toJakartaDateOnly();
    const activeOrg = await this.prisma.organizationalAssignment.findFirst({
      where: {
        userId: user.id,
        effectiveDate: { lte: today },
        OR: [{ endDate: null }, { endDate: { gte: today } }],
      },
      orderBy: { effectiveDate: 'desc' },
      include: {
        directManager: { select: { fullName: true } },
      },
    });

    const role: string = activeOrg?.role || CanonicalRole.EMPLOYEE;
    const jobTitle: string | null = (activeOrg as any)?.jobTitle || null;
    const orgFunction: string | null = (activeOrg as any)?.function || null;
    const employmentStatus: string = (activeOrg as any)?.employmentStatus || 'PERMANENT';
    const assignmentEffectiveDate: string | null = (activeOrg as any)?.effectiveDate
      ? new Date((activeOrg as any).effectiveDate).toISOString().split('T')[0]
      : null;
    const assignmentEndDate: string | null = (activeOrg as any)?.endDate
      ? new Date((activeOrg as any).endDate).toISOString().split('T')[0]
      : null;
    const managerName: string | null =
      (activeOrg as any)?.directManager?.fullName || null;

    const subordinateCount = this.prisma.organizationalAssignment?.count
      ? await this.prisma.organizationalAssignment.count({
          where: {
            directManagerId: user.id,
            effectiveDate: { lte: today },
            OR: [{ endDate: null }, { endDate: { gte: today } }],
          },
        })
      : 0;

    const tempReviewerCount = this.prisma.temporaryReviewerAssignment?.count
      ? await this.prisma.temporaryReviewerAssignment.count({
          where: {
            delegateUserId: user.id,
            effectiveDate: { lte: today },
            expiryDate: { gte: today },
          },
        })
      : 0;

    const projectLeadCount = this.prisma.projectAuthorityMapping?.count
      ? await this.prisma.projectAuthorityMapping.count({
          where: {
            projectManagerId: user.id,
            effectiveDate: { lte: today },
            OR: [{ endDate: null }, { endDate: { gt: today } }],
          },
        })
      : 0;

    await ensurePolicyOwnersBaselineSynced(this.prisma, today);

    const policyOwnerRecords = this.prisma.policyOwnerAssignment?.findMany
      ? await this.prisma.policyOwnerAssignment.findMany({
          where: {
            userId: user.id,
            effectiveDate: { lte: today },
            OR: [{ endDate: null }, { endDate: { gte: today } }],
          },
          select: { policyCategory: true },
        })
      : [];
    const ownedPolicyCategories = Array.from(
      new Set((policyOwnerRecords || []).map((r: any) => String(r.policyCategory))),
    );

    const ownedBlockerCategories = await resolveOwnedBlockerCategories(this.prisma, user.id, today);
    const hasAssignedBlockers = await hasActiveBlockerAssignment(this.prisma, user.id);
    const { activeExemption, reminderSchedule } = await resolveUserProfileExtras(
      this.prisma,
      user.id,
      role,
      today,
    );

    // Penerbitan Sesi Baru (24 Jam)
    const sessionTokenRaw = this.tokenService.generateRandomToken(32);
    const sessionTokenHash = this.tokenService.hashToken(sessionTokenRaw);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        sessionTokenHash,
        expiresAt,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });

    // JWT Access Token
    const accessToken = this.tokenService.signAccessToken({
      sub: user.id,
      sessionId: session.id,
      email: user.email,
      role,
      fullName: user.fullName,
    });

    // CSRF Token (Random Hex untuk Double Submit)
    const csrfToken = this.tokenService.generateRandomToken(24);

    return {
      accessToken,
      csrfToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role,
        status: user.status,
        jobTitle,
        function: orgFunction,
        employmentStatus,
        assignmentEffectiveDate,
        assignmentEndDate,
        managerName,
        hasSubordinates: subordinateCount > 0,
        isTemporaryReviewer: tempReviewerCount > 0,
        isProjectLead: projectLeadCount > 0,
        isPolicyOwner: ownedPolicyCategories.length > 0,
        ownedPolicyCategories,
        isCategoryOwner: ownedBlockerCategories.length > 0,
        ownedBlockerCategories,
        hasAssignedBlockers,
        activeExemption,
        reminderSchedule,
      },
      session: {
        id: session.id,
        expiresAt,
      },
    };
  }

  async logout(sessionId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async getInvitationPreview(rawToken: string): Promise<InvitationPreviewResult> {
    const cleanToken = (rawToken || '').trim();
    if (!cleanToken) {
      return {
        valid: false,
        status: 'NOT_FOUND',
        message: 'Token aktivasi tidak valid atau tidak ditemukan.',
      };
    }

    const tokenHash = this.tokenService.hashToken(cleanToken);
    const invitation = await this.prisma.userInvitation.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            status: true,
          },
        },
      },
    });

    if (!invitation || !invitation.user) {
      return {
        valid: false,
        status: 'NOT_FOUND',
        message: 'Token aktivasi tidak valid atau tidak ditemukan.',
      };
    }

    if (invitation.status === 'USED') {
      return {
        valid: false,
        status: 'USED',
        message: 'Tautan aktivasi ini telah digunakan sebelumnya. Silakan login langsung.',
      };
    }

    if (invitation.status === 'REVOKED') {
      return {
        valid: false,
        status: 'REVOKED',
        message: 'Tautan aktivasi ini telah dibatalkan atau dicabut oleh administrator.',
      };
    }

    if (invitation.status === 'EXPIRED' || new Date(invitation.expiresAt) <= new Date()) {
      return {
        valid: false,
        status: 'EXPIRED',
        message:
          'Tautan aktivasi telah kedaluwarsa (melebihi batas waktu 72 jam). Hubungi administrator untuk mengirimkan ulang tautan undangan.',
      };
    }

    const today = toJakartaDateOnly();
    const activeOrg = this.prisma.organizationalAssignment?.findFirst
      ? await this.prisma.organizationalAssignment.findFirst({
          where: {
            userId: invitation.userId,
            effectiveDate: { lte: today },
            OR: [{ endDate: null }, { endDate: { gte: today } }],
          },
          orderBy: { effectiveDate: 'desc' },
          select: { function: true, jobTitle: true },
        })
      : null;

    return {
      valid: true,
      status: 'PENDING',
      account: {
        fullName: invitation.user.fullName,
        email: invitation.user.email,
        department: formatFunctionLabel((activeOrg as any)?.function),
        jobTitle: (activeOrg as any)?.jobTitle || null,
      },
    };
  }

  async activate(activateDto: ActivateDto): Promise<{ message: string }> {
    if (
      activateDto.password.length < 8 ||
      !/[A-Za-z]/.test(activateDto.password) ||
      !/[0-9]/.test(activateDto.password)
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Kata sandi wajib minimal 8 karakter dengan kombinasi huruf dan angka.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const tokenHash = this.tokenService.hashToken(activateDto.token.trim());

    const invitation = await this.prisma.userInvitation.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!invitation) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Token aktivasi tidak valid atau tidak ditemukan.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (invitation.status !== 'PENDING') {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          invitation.status === 'USED'
            ? 'Tautan aktivasi ini telah digunakan sebelumnya. Silakan login langsung.'
            : 'Tautan aktivasi ini telah dibatalkan atau dicabut oleh administrator.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (new Date(invitation.expiresAt) <= new Date()) {
      await this.prisma.userInvitation.update({
        where: { id: invitation.id },
        data: { status: 'EXPIRED' },
      });

      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Tautan aktivasi telah kedaluwarsa (melebihi batas waktu 72 jam). Hubungi administrator untuk mengirimkan ulang tautan undangan.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const passwordHash = await this.passwordHasher.hash(activateDto.password);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: invitation.userId },
        data: {
          passwordHash,
          status: 'ACTIVE',
          updatedAt: new Date(),
        },
      });

      await tx.userInvitation.update({
        where: { id: invitation.id },
        data: {
          status: 'USED',
          usedAt: new Date(),
        },
      });
    });

    return {
      message:
        'Akun Anda berhasil diaktifkan dengan aman. Silakan masuk menggunakan kata sandi yang baru dibuat.',
    };
  }

  async changePassword(
    userId: string,
    changePasswordDto: ChangePasswordDto,
    currentSessionId?: string,
  ): Promise<{ message: string; revokedOtherSessionsCount: number }> {
    const { currentPassword, newPassword, revokeOtherSessions } = changePasswordDto;

    if (!newPassword || newPassword.length < 8) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Kata sandi baru minimal 8 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Kata sandi baru harus kombinasi huruf dan angka.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (newPassword === currentPassword) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Kata sandi baru harus berbeda dari kata sandi saat ini.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.passwordHash) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pengguna tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const isCurrentValid = await this.passwordHasher.verify(
      currentPassword,
      user.passwordHash,
    );

    if (!isCurrentValid) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Kata sandi lama yang Anda masukkan tidak sesuai.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const newPasswordHash = await this.passwordHasher.hash(newPassword);

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: newPasswordHash,
        mustResetPassword: false,
        updatedAt: new Date(),
      },
    });

    let revokedOtherSessionsCount = 0;
    if (revokeOtherSessions && this.prisma.session?.updateMany) {
      const revokeRes = await this.prisma.session.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
        },
        data: { revokedAt: new Date() },
      });
      revokedOtherSessionsCount = revokeRes?.count ?? 0;
    }

    return {
      message: revokeOtherSessions
        ? 'Kata sandi berhasil diperbarui dan seluruh sesi aktif di perangkat/peramban lain telah diakhiri.'
        : 'Kata sandi berhasil diperbarui dengan aman.',
      revokedOtherSessionsCount,
    };
  }

  /**
   * Memeriksa keabsahan token atur ulang kata sandi sebelum pengguna mengisi kata sandi baru.
   */
  async getPasswordResetPreview(rawToken: string): Promise<PasswordResetPreviewResult> {
    const cleanToken = (rawToken || '').trim();
    if (!cleanToken) {
      return {
        valid: false,
        status: 'NOT_FOUND',
        message: 'Token atur ulang kata sandi tidak valid atau tidak ditemukan.',
      };
    }

    const tokenHash = this.tokenService.hashToken(cleanToken);
    const resetRecord = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            status: true,
          },
        },
      },
    });

    if (!resetRecord || !resetRecord.user) {
      return {
        valid: false,
        status: 'NOT_FOUND',
        message: 'Token atur ulang kata sandi tidak valid atau tidak ditemukan.',
      };
    }

    if (resetRecord.user.status !== 'ACTIVE') {
      return {
        valid: false,
        status: 'INACTIVE_USER',
        message: 'Akun ini sedang tidak aktif. Hubungi Admin Sistem atau HRGA.',
      };
    }

    if (resetRecord.status === 'USED') {
      return {
        valid: false,
        status: 'USED',
        message:
          'Tautan atur ulang kata sandi ini sudah pernah digunakan. Silakan masuk menggunakan kata sandi baru Anda.',
      };
    }

    if (resetRecord.status === 'REVOKED') {
      return {
        valid: false,
        status: 'REVOKED',
        message:
          'Tautan atur ulang kata sandi ini telah dibatalkan atau diganti dengan tautan yang lebih baru.',
      };
    }

    if (resetRecord.status === 'EXPIRED' || new Date(resetRecord.expiresAt) <= new Date()) {
      return {
        valid: false,
        status: 'EXPIRED',
        message:
          'Tautan atur ulang kata sandi telah kedaluwarsa (melebihi 72 jam). Hubungi Admin atau HRGA untuk meminta tautan baru.',
      };
    }

    const today = toJakartaDateOnly();
    const activeOrg = this.prisma.organizationalAssignment?.findFirst
      ? await this.prisma.organizationalAssignment.findFirst({
          where: {
            userId: resetRecord.userId,
            effectiveDate: { lte: today },
            OR: [{ endDate: null }, { endDate: { gte: today } }],
          },
          orderBy: { effectiveDate: 'desc' },
          select: { function: true, jobTitle: true },
        })
      : null;

    return {
      valid: true,
      status: 'PENDING',
      account: {
        fullName: resetRecord.user.fullName,
        email: resetRecord.user.email,
        department: formatFunctionLabel((activeOrg as any)?.function),
        jobTitle: (activeOrg as any)?.jobTitle || null,
      },
    };
  }

  /**
   * Menyimpan kata sandi baru menggunakan token reset dari Admin/HRGA,
   * menandai token sudah terpakai, menghentikan seluruh sesi lama, dan mencatat audit.
   */
  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    if (
      !dto.password ||
      dto.password.length < 8 ||
      !/[A-Za-z]/.test(dto.password) ||
      !/[0-9]/.test(dto.password)
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Kata sandi baru wajib minimal 8 karakter dengan kombinasi huruf dan angka.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const tokenHash = this.tokenService.hashToken((dto.token || '').trim());
    const resetRecord = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!resetRecord || !resetRecord.user) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Token atur ulang kata sandi tidak valid atau tidak ditemukan.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (resetRecord.user.status !== 'ACTIVE') {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Akun ini sedang tidak aktif sehingga kata sandi tidak dapat diatur ulang.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (resetRecord.status !== 'PENDING') {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          resetRecord.status === 'USED'
            ? 'Tautan atur ulang kata sandi ini sudah pernah digunakan. Silakan masuk langsung.'
            : 'Tautan atur ulang kata sandi ini sudah tidak berlaku atau telah diganti.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (new Date(resetRecord.expiresAt) <= new Date()) {
      await this.prisma.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { status: 'EXPIRED' },
      });

      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Tautan atur ulang kata sandi telah kedaluwarsa (melebihi 72 jam). Hubungi Admin atau HRGA untuk meminta tautan baru.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const passwordHash = await this.passwordHasher.hash(dto.password);
    const now = new Date();

    await this.prisma.$transaction(async (tx: any) => {
      await tx.user.update({
        where: { id: resetRecord.userId },
        data: {
          passwordHash,
          mustResetPassword: false,
          updatedAt: now,
        },
      });

      await tx.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: {
          status: 'USED',
          usedAt: now,
        },
      });

      if (tx.session?.updateMany) {
        await tx.session.updateMany({
          where: { userId: resetRecord.userId, revokedAt: null },
          data: { revokedAt: now },
        });
      }

      if (tx.auditLog?.create) {
        await tx.auditLog.create({
          data: {
            actorUserId: resetRecord.userId,
            actionCode: 'USER_PASSWORD_RESET_COMPLETED',
            relatedEntityType: 'User',
            relatedEntityId: resetRecord.userId,
            valueAfter: {
              resetTokenId: resetRecord.id,
            },
          },
        });
      }
    });

    return {
      message:
        'Kata sandi baru Anda berhasil disimpan. Silakan masuk menggunakan kata sandi yang baru dibuat.',
    };
  }
}

