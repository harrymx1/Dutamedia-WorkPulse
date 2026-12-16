import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  CanonicalRole,
  ComplianceEventStage,
  ManagerNoteType,
  NotificationChannel,
  UserStatus,
  ZeroCommitmentReviewStatus,
} from '@prisma/client';

@Injectable()
export class ComplianceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
  ) {}

  /**
   * Mengambil antrean peristiwa kepatuhan untuk pengawasan HRGA (Prototipe 11).
   */
  async getComplianceQueue(filters?: {
    stage?: ComplianceEventStage;
    status?: string;
  }) {
    return this.prisma.complianceEvent.findMany({
      where: {
        ...(filters?.stage && { stage: filters.stage }),
        ...(filters?.status && { followUpStatus: filters.status }),
      },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        dailyRecord: true,
        followUpManagerNote: {
          include: { authorUser: { select: { id: true, fullName: true } } },
        },
      },
      orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
    });
  }

  /**
   * Menindaklanjuti peristiwa kepatuhan dengan menautkan, memperbarui, atau membuat
   * catatan di Catatan Coaching (Bimbingan / Tindakan Korektif).
   */
  async addressComplianceEvent(
    eventId: string,
    followUpManagerNoteId: string,
    actorUserId?: string,
    requestedNoteType?: string,
  ) {
    const cleanInput = followUpManagerNoteId?.trim() || '';
    const isUuid =
      !!cleanInput &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanInput);

    if (!cleanInput || (!isUuid && cleanInput.length < 5)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Catatan tindak lanjut minimal 5 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (
      requestedNoteType !== undefined &&
      requestedNoteType !== null &&
      requestedNoteType !== '' &&
      requestedNoteType !== ManagerNoteType.COACHING &&
      requestedNoteType !== ManagerNoteType.CORRECTIVE
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Jenis catatan tindak lanjut kepatuhan hanya boleh Bimbingan (COACHING) atau Tindakan Korektif (CORRECTIVE).',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const event = await this.prisma.complianceEvent.findUnique({
      where: { id: eventId },
      include: {
        dailyRecord: {
          select: {
            zeroCommitmentReviewStatus: true,
          },
        },
      },
    });

    if (!event) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Peristiwa kepatuhan tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const isViolationDefault =
      event.stage === ComplianceEventStage.RECORDED_WARNING ||
      event.stage === ComplianceEventStage.FORMAL_HR_ESCALATION ||
      event.dailyRecord?.zeroCommitmentReviewStatus ===
        ZeroCommitmentReviewStatus.REJECTED_VIOLATION;

    const resolvedNoteType: ManagerNoteType =
      requestedNoteType === ManagerNoteType.CORRECTIVE
        ? ManagerNoteType.CORRECTIVE
        : requestedNoteType === ManagerNoteType.COACHING
          ? ManagerNoteType.COACHING
          : isViolationDefault
            ? ManagerNoteType.CORRECTIVE
            : ManagerNoteType.COACHING;

    let noteId: string | null = null;

    if (!this.prisma.managerNote) {
      noteId = cleanInput;
    } else if (cleanInput) {
      if (isUuid) {
        try {
          const existingNote = await this.prisma.managerNote.findUnique({
            where: { id: cleanInput },
          });
          if (existingNote) {
            noteId = existingNote.id;
          }
        } catch {
          // Ignored
        }
      }

      // Jika peristiwa sudah memiliki catatan tertaut & HRGA sedang mengubah teks/jenisnya, perbarui catatan tertaut agar tidak menggandakan entri di Catatan Coaching
      if (
        !noteId &&
        event.followUpManagerNoteId &&
        this.prisma.managerNote.update
      ) {
        try {
          const updatedNote = await this.prisma.managerNote.update({
            where: { id: event.followUpManagerNoteId },
            data: {
              content: cleanInput,
              noteType: resolvedNoteType,
            },
          });
          noteId = updatedNote.id;
        } catch {
          // Fallback ke pembuatan catatan baru bila ID lama tidak valid
        }
      }

      // Jika input adalah teks bebas (bukan UUID) atau belum ada catatan tertaut, buatkan rekaman ManagerNote baru
      if (!noteId && this.prisma.managerNote.create) {
        try {
          let resolvedAuthorId: string = actorUserId || '';
          if (!resolvedAuthorId) {
            const hrOrAdminAssignment = (this.prisma as any).organizationalAssignment?.findFirst
              ? await (this.prisma as any).organizationalAssignment.findFirst({
                  where: {
                    role: { in: [CanonicalRole.HRGA, CanonicalRole.SYSTEM_ADMIN] },
                    OR: [{ endDate: null }, { endDate: { gte: this.clockService.now() } }],
                    user: { status: UserStatus.ACTIVE },
                  },
                  select: { userId: true },
                })
              : null;
            resolvedAuthorId = String(hrOrAdminAssignment?.userId || event.userId);
          }

          const createdNote = await this.prisma.managerNote.create({
            data: {
              subjectUserId: event.userId,
              authorUserId: resolvedAuthorId,
              noteType: resolvedNoteType,
              visibility: 'SHARED_WITH_EMPLOYEE',
              content: cleanInput,
            },
            include: {
              authorUser: { select: { id: true, fullName: true } },
            },
          });
          noteId = createdNote.id;

          if (this.prisma.notification?.create && event.userId) {
            const authorName = createdNote.authorUser?.fullName || 'Tim HRGA / Pimpinan';
            const isCorrective = resolvedNoteType === ManagerNoteType.CORRECTIVE;
            await this.prisma.notification.create({
              data: {
                recipientUserId: event.userId,
                triggerType: 'MANAGER_NOTE_SHARED',
                channel: NotificationChannel.IN_APP_CENTER,
                title: isCorrective
                  ? 'Tindak Lanjut Kepatuhan (Tindakan Korektif)'
                  : 'Tindak Lanjut Kepatuhan & Pembinaan',
                message: isCorrective
                  ? `${authorName} mencatat Tindakan Korektif atas peristiwa kepatuhan Anda: "${cleanInput}"`
                  : `${authorName} mencatat tindak lanjut kepatuhan: "${cleanInput}"`,
                actionUrl: '/notifications',
                relatedEntityType: 'manager_notes',
                relatedEntityId: createdNote.id,
              },
            });
          }
        } catch {
          if (!noteId) {
            noteId = cleanInput;
          }
        }
      }
    }

    return this.prisma.complianceEvent.update({
      where: { id: eventId },
      data: {
        followUpStatus: 'ADDRESSED',
        followUpManagerNoteId: noteId,
      },
      include: {
        user: { select: { id: true, fullName: true } },
        followUpManagerNote: true,
      },
    });
  }

  /**
   * Ringkasan metrik kepatuhan HRGA (Prototipe 11).
   */
  async getComplianceSummary() {
    const allEvents = await this.prisma.complianceEvent.findMany();
    const patternCount = allEvents.filter(
      (e) => e.stage === ComplianceEventStage.PATTERN_FLAG_3X,
    ).length;
    const warningCount = allEvents.filter(
      (e) => e.stage === ComplianceEventStage.RECORDED_WARNING,
    ).length;
    const escalationCount = allEvents.filter(
      (e) => e.stage === ComplianceEventStage.FORMAL_HR_ESCALATION,
    ).length;
    const noSubmissionCount = allEvents.filter(
      (e) => e.stage === ComplianceEventStage.NO_SUBMISSION,
    ).length;
    const openCount = allEvents.filter((e) => e.followUpStatus === 'OPEN').length;

    return {
      totalEvents: allEvents.length,
      openCount,
      patternCount,
      warningCount,
      escalationCount,
      noSubmissionCount,
    };
  }
}
