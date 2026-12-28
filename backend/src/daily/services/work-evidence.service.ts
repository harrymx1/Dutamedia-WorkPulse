import { HttpStatus, Injectable } from '@nestjs/common';
import {
  CommitmentOutcome,
  EvidenceStage,
  EvidenceStorageProvider,
  EvidenceType,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../common/storage/storage.service';
import { ScopeResolverService } from '../../organization/services/scope-resolver.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';

export const MAX_EVIDENCES_PER_STAGE = 3;

export interface UploadedEvidenceFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface SerializedWorkEvidence {
  id: string;
  stage: EvidenceStage;
  evidenceType: EvidenceType;
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  externalUrl: string | null;
  caption: string | null;
  createdAt: string;
  isImage: boolean;
  isPdf: boolean;
  downloadUrl: string | null;
}

export const WORK_EVIDENCE_METADATA_SELECT = {
  id: true,
  stage: true,
  evidenceType: true,
  fileName: true,
  mimeType: true,
  fileSize: true,
  externalUrl: true,
  caption: true,
  createdAt: true,
} as const;

export function normalizeEvidenceLinks(rawLinks?: string[] | null): string[] {
  if (!Array.isArray(rawLinks)) return [];
  const cleaned: string[] = [];
  const seen = new Set<string>();
  for (const raw of rawLinks) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    if (!/^https?:\/\/\S+$/i.test(trimmed)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Tautan bukti "${trimmed}" tidak valid. Gunakan awalan http:// atau https://.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    if (trimmed.length > 1000) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Panjang tautan bukti maksimal 1000 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      cleaned.push(trimmed);
    }
  }
  if (cleaned.length > MAX_EVIDENCES_PER_STAGE) {
    throw new AppException({
      code: ErrorCode.VALIDATION_FAILED,
      message: `Maksimal ${MAX_EVIDENCES_PER_STAGE} tautan bukti per tahap.`,
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }
  return cleaned;
}

export function serializeWorkEvidence(ev: any): SerializedWorkEvidence {
  const mimeType = ev.mimeType || null;
  const isImage = Boolean(mimeType && String(mimeType).startsWith('image/'));
  const isPdf = mimeType === 'application/pdf';
  const createdAt =
    ev.createdAt instanceof Date
      ? ev.createdAt.toISOString()
      : String(ev.createdAt || new Date().toISOString());

  return {
    id: ev.id,
    stage: ev.stage,
    evidenceType: ev.evidenceType,
    fileName: ev.fileName || null,
    mimeType,
    fileSize: typeof ev.fileSize === 'number' ? ev.fileSize : null,
    externalUrl: ev.externalUrl || null,
    caption: ev.caption || null,
    createdAt,
    isImage,
    isPdf,
    downloadUrl:
      ev.evidenceType === EvidenceType.FILE ? `/api/daily/evidences/${ev.id}/file` : null,
  };
}

export function enrichWorkItemWithEvidences<T extends Record<string, any>>(
  item: T,
  legacyReferenceLink?: string | null,
): T & {
  beforeEvidences: SerializedWorkEvidence[];
  afterEvidences: SerializedWorkEvidence[];
  hasBeforeEvidence: boolean;
  hasAfterEvidence: boolean;
  noBeforeEvidenceDeclared: boolean;
} {
  const rawList: any[] = Array.isArray(item.evidences) ? item.evidences : [];
  const serialized = rawList.map(serializeWorkEvidence);

  const beforeEvidences = serialized.filter((e) => e.stage === EvidenceStage.BEFORE);
  const afterEvidences = serialized.filter((e) => e.stage === EvidenceStage.AFTER);

  const fallbackRef = (legacyReferenceLink ?? item.referenceLink ?? '').trim();
  const hasLegacyRefAlready =
    Boolean(fallbackRef) &&
    beforeEvidences.some(
      (e) => e.evidenceType === EvidenceType.LINK && e.externalUrl === fallbackRef,
    );

  if (fallbackRef && !hasLegacyRefAlready) {
    beforeEvidences.push({
      id: `legacy-ref-${item.id || 'item'}`,
      stage: EvidenceStage.BEFORE,
      evidenceType: EvidenceType.LINK,
      fileName: null,
      mimeType: null,
      fileSize: null,
      externalUrl: fallbackRef,
      caption: 'Tautan Referensi',
      createdAt:
        item.createdAt instanceof Date
          ? item.createdAt.toISOString()
          : String(item.createdAt || new Date().toISOString()),
      isImage: false,
      isPdf: false,
      downloadUrl: null,
    });
  }

  return {
    ...item,
    beforeEvidences,
    afterEvidences,
    hasBeforeEvidence: beforeEvidences.length > 0,
    hasAfterEvidence: afterEvidences.length > 0,
    noBeforeEvidenceDeclared: Boolean(item.noBeforeEvidenceDeclared),
  };
}

/**
 * Validasi Wajib Cerdas (Smart Mandatory) untuk Tahap Sebelum (Komitmen Pagi & Pekerjaan Tambahan).
 */
export function assertSmartMandatoryBeforeEvidence(params: {
  itemLabel: string;
  beforeEvidenceIds?: string[] | null;
  beforeEvidenceLinks?: string[] | null;
  referenceLink?: string | null;
  noBeforeEvidenceDeclared?: boolean;
}): void {
  const fileCount = Array.isArray(params.beforeEvidenceIds)
    ? params.beforeEvidenceIds.filter(Boolean).length
    : 0;
  const linkCount = Array.isArray(params.beforeEvidenceLinks)
    ? params.beforeEvidenceLinks.filter((l) => Boolean(String(l || '').trim())).length
    : 0;
  const hasLegacyRef = Boolean(params.referenceLink && params.referenceLink.trim().length > 0);

  if (fileCount > MAX_EVIDENCES_PER_STAGE) {
    throw new AppException({
      code: ErrorCode.VALIDATION_FAILED,
      message: `${params.itemLabel}: maksimal ${MAX_EVIDENCES_PER_STAGE} berkas bukti pada tahap Sebelum.`,
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }

  const hasAnyBefore = fileCount > 0 || linkCount > 0 || hasLegacyRef;
  if (!hasAnyBefore && !params.noBeforeEvidenceDeclared) {
    throw new AppException({
      code: ErrorCode.VALIDATION_FAILED,
      message: `${params.itemLabel} wajib melampirkan minimal 1 bukti kondisi awal (file, gambar, atau tautan) atau mencentang "Belum ada berkas/tautan awal".`,
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }
}

/**
 * Validasi Wajib Cerdas (Smart Mandatory) untuk Tahap Sesudah (Evaluasi Sore / EOD Outcome).
 * Wajib minimal 1 bukti untuk status Selesai (COMPLETED) dan Sebagian (PARTIALLY_COMPLETED).
 * Opsional untuk status Belum Selesai (NOT_COMPLETED) dan Dibatalkan (CANCELLED).
 */
export function assertSmartMandatoryAfterEvidence(params: {
  itemLabel: string;
  outcome: CommitmentOutcome;
  afterEvidenceIds?: string[] | null;
  afterEvidenceLinks?: string[] | null;
  existingAfterCount?: number;
}): void {
  const fileCount = Array.isArray(params.afterEvidenceIds)
    ? params.afterEvidenceIds.filter(Boolean).length
    : 0;
  const linkCount = Array.isArray(params.afterEvidenceLinks)
    ? params.afterEvidenceLinks.filter((l) => Boolean(String(l || '').trim())).length
    : 0;

  if (fileCount > MAX_EVIDENCES_PER_STAGE) {
    throw new AppException({
      code: ErrorCode.VALIDATION_FAILED,
      message: `${params.itemLabel}: maksimal ${MAX_EVIDENCES_PER_STAGE} berkas bukti pada tahap Sesudah.`,
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }

  const requiresAfterEvidence =
    params.outcome === CommitmentOutcome.COMPLETED ||
    params.outcome === CommitmentOutcome.PARTIALLY_COMPLETED;

  if (!requiresAfterEvidence) {
    return;
  }

  const totalAfter = fileCount + linkCount + (params.existingAfterCount || 0);
  if (totalAfter === 0) {
    const statusText =
      params.outcome === CommitmentOutcome.COMPLETED ? 'Selesai (Tuntas)' : 'Sebagian';
    throw new AppException({
      code: ErrorCode.VALIDATION_FAILED,
      message: `${params.itemLabel} berstatus ${statusText} wajib menyertakan minimal 1 bukti penyelesaian (file, gambar, atau tautan) pada tahap Sesudah.`,
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }
}

@Injectable()
export class WorkEvidenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly scopeResolver: ScopeResolverService,
  ) {}

  async uploadDraftEvidence(
    userId: string,
    file: UploadedEvidenceFile | undefined,
    rawStage?: string,
    caption?: string,
  ): Promise<SerializedWorkEvidence> {
    if (!file || !file.buffer) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Berkas bukti pekerjaan wajib dipilih sebelum mengunggah.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const stage =
      String(rawStage || 'BEFORE').toUpperCase() === 'AFTER'
        ? EvidenceStage.AFTER
        : EvidenceStage.BEFORE;

    this.storageService.validateWorkEvidenceFile({
      mimetype: file.mimetype,
      size: file.size,
      originalname: file.originalname,
      buffer: file.buffer,
    });

    const safeFileName = this.storageService.sanitizeFileName(file.originalname);
    const normalizedMimeType =
      /\.(md|markdown)$/i.test(safeFileName) &&
      (!file.mimetype || file.mimetype === 'application/octet-stream')
        ? 'text/markdown'
        : file.mimetype;

    const stored = await this.storageService.uploadWorkEvidence({
      userId,
      buffer: file.buffer,
      mimeType: normalizedMimeType,
      originalName: safeFileName,
    });

    try {
      const created = await (this.prisma as any).workEvidence.create({
        data: {
          uploadedByUserId: userId,
          stage,
          evidenceType: EvidenceType.FILE,
          fileName: safeFileName,
          mimeType: normalizedMimeType,
          fileSize: file.size,
          fileData: null,
          storageProvider: stored.provider,
          storageBucket: stored.bucket,
          storageKey: stored.key,
          caption: caption && caption.trim() ? caption.trim().slice(0, 300) : null,
        },
        select: WORK_EVIDENCE_METADATA_SELECT,
      });

      return serializeWorkEvidence(created);
    } catch (err) {
      await this.storageService.deleteWorkEvidence({
        provider: stored.provider,
        key: stored.key,
      });
      throw err;
    }
  }

  async deleteEvidence(userId: string, evidenceId: string): Promise<{ deleted: true; id: string }> {
    const evidence = await (this.prisma as any).workEvidence.findUnique({
      where: { id: evidenceId },
      include: {
        commitment: {
          select: {
            id: true,
            dailyRecord: {
              select: { morningSubmittedAt: true, eodSubmittedAt: true },
            },
          },
        },
        additionalWork: {
          select: {
            id: true,
            dailyRecord: {
              select: { eodSubmittedAt: true },
            },
          },
        },
        overtimeReport: {
          select: {
            id: true,
            overtimeApprovalStatus: true,
            weightApprovalStatus: true,
          },
        },
      },
    });

    if (!evidence || evidence.uploadedByUserId !== userId) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Bukti pekerjaan tidak ditemukan atau bukan milik Anda.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    // Lindungi integritas anti-backdating: bukti yang tertaut ke catatan terkunci tidak bisa dihapus
    if (evidence.commitment?.dailyRecord) {
      const rec = evidence.commitment.dailyRecord;
      if (evidence.stage === EvidenceStage.BEFORE && rec.morningSubmittedAt != null) {
        throw new AppException({
          code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
          message: 'Bukti Sebelum pada Komitmen Pagi yang sudah terkunci tidak dapat dihapus.',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }
      if (evidence.stage === EvidenceStage.AFTER && rec.eodSubmittedAt != null) {
        throw new AppException({
          code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
          message: 'Bukti Sesudah pada Evaluasi Sore yang sudah terkunci tidak dapat dihapus.',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }
    }

    if (evidence.additionalWork?.dailyRecord?.eodSubmittedAt != null) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: 'Bukti pada Pekerjaan Tambahan yang sudah dievaluasi sore tidak dapat dihapus.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    if (
      evidence.overtimeReport &&
      evidence.overtimeReport.overtimeApprovalStatus !== 'PENDING'
    ) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: 'Bukti pada Laporan Lembur yang sudah diperiksa atasan tidak dapat dihapus.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    await (this.prisma as any).workEvidence.delete({ where: { id: evidenceId } });
    if (evidence.storageKey && evidence.storageProvider) {
      await this.storageService.deleteWorkEvidence({
        provider: evidence.storageProvider,
        key: evidence.storageKey,
      });
    }
    return { deleted: true, id: evidenceId };
  }

  async cleanupStorageObjects(
    evidences: Array<{
      storageProvider?: EvidenceStorageProvider | null;
      storageKey?: string | null;
    }>,
  ): Promise<void> {
    for (const ev of evidences || []) {
      if (ev?.storageKey && ev?.storageProvider) {
        await this.storageService.deleteWorkEvidence({
          provider: ev.storageProvider,
          key: ev.storageKey,
        });
      }
    }
  }

  async getEvidenceFileForDownload(
    requesterUserId: string,
    evidenceId: string,
  ): Promise<{
    fileName: string;
    mimeType: string;
    fileSize: number;
    fileData: Buffer;
    inlinePreview: boolean;
  }> {
    const evidence = await (this.prisma as any).workEvidence.findUnique({
      where: { id: evidenceId },
      include: {
        commitment: {
          select: { dailyRecord: { select: { userId: true } } },
        },
        additionalWork: {
          select: { dailyRecord: { select: { userId: true } } },
        },
        overtimeReport: {
          select: { userId: true },
        },
      },
    });

    const hasExternalObject = Boolean(
      evidence?.storageKey &&
        evidence?.storageProvider &&
        evidence.storageProvider !== EvidenceStorageProvider.DATABASE_LEGACY,
    );
    const hasLegacyBlob = Boolean(evidence?.fileData);

    if (
      !evidence ||
      evidence.evidenceType !== EvidenceType.FILE ||
      (!hasExternalObject && !hasLegacyBlob)
    ) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Berkas bukti pekerjaan tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const ownerUserId =
      evidence.commitment?.dailyRecord?.userId ||
      evidence.additionalWork?.dailyRecord?.userId ||
      evidence.overtimeReport?.userId ||
      evidence.uploadedByUserId;

    if (ownerUserId !== requesterUserId) {
      await this.scopeResolver.enforceUserScope(requesterUserId, ownerUserId);
    }

    const mimeType = evidence.mimeType || 'application/octet-stream';
    let fileData: Buffer;
    if (hasExternalObject) {
      try {
        fileData = await this.storageService.downloadWorkEvidence({
          provider: evidence.storageProvider,
          key: evidence.storageKey,
        });
      } catch {
        if (hasLegacyBlob) {
          fileData = Buffer.isBuffer(evidence.fileData)
            ? evidence.fileData
            : Buffer.from(evidence.fileData);
        } else {
          throw new AppException({
            code: ErrorCode.RESOURCE_NOT_FOUND,
            message: 'Berkas bukti pekerjaan tidak ditemukan pada penyimpanan.',
            statusCode: HttpStatus.NOT_FOUND,
          });
        }
      }
    } else {
      fileData = Buffer.isBuffer(evidence.fileData)
        ? evidence.fileData
        : Buffer.from(evidence.fileData);
    }

    return {
      fileName: this.storageService.sanitizeFileName(evidence.fileName || 'bukti-pekerjaan'),
      mimeType,
      fileSize: evidence.fileSize || fileData.length,
      fileData,
      inlinePreview: mimeType.startsWith('image/') || mimeType === 'application/pdf',
    };
  }

  async attachEvidencesInTx(
    tx: any,
    params: {
      userId: string;
      stage: EvidenceStage;
      commitmentId?: string;
      additionalWorkId?: string;
      overtimeReportId?: string;
      evidenceIds?: string[] | null;
      evidenceLinks?: string[] | null;
      replaceExistingLinks?: boolean;
    },
  ): Promise<void> {
    if (!tx?.workEvidence) {
      return;
    }

    const uniqueIds = Array.from(new Set((params.evidenceIds || []).filter(Boolean)));
    if (uniqueIds.length > MAX_EVIDENCES_PER_STAGE) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Maksimal ${MAX_EVIDENCES_PER_STAGE} berkas bukti per tahap.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (uniqueIds.length > 0) {
      const found = await tx.workEvidence.findMany({
        where: {
          id: { in: uniqueIds },
          uploadedByUserId: params.userId,
          evidenceType: EvidenceType.FILE,
        },
        select: {
          id: true,
          stage: true,
          commitmentId: true,
          additionalWorkId: true,
          overtimeReportId: true,
        },
      });

      if (found.length !== uniqueIds.length) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Sebagian berkas bukti yang dipilih tidak ditemukan atau bukan milik Anda.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      for (const row of found) {
        const linkedElsewhere =
          (row.commitmentId && row.commitmentId !== params.commitmentId) ||
          (row.additionalWorkId && row.additionalWorkId !== params.additionalWorkId) ||
          (row.overtimeReportId && row.overtimeReportId !== params.overtimeReportId);
        if (linkedElsewhere) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Berkas bukti tersebut sudah ditautkan ke pekerjaan lain.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }

      await tx.workEvidence.updateMany({
        where: { id: { in: uniqueIds } },
        data: {
          stage: params.stage,
          ...(params.commitmentId ? { commitmentId: params.commitmentId } : {}),
          ...(params.additionalWorkId ? { additionalWorkId: params.additionalWorkId } : {}),
          ...(params.overtimeReportId ? { overtimeReportId: params.overtimeReportId } : {}),
        },
      });
    }

    const normalizedLinks = normalizeEvidenceLinks(params.evidenceLinks);

    if (
      params.replaceExistingLinks &&
      (params.commitmentId || params.additionalWorkId || params.overtimeReportId)
    ) {
      await tx.workEvidence.deleteMany({
        where: {
          stage: params.stage,
          evidenceType: EvidenceType.LINK,
          ...(params.commitmentId ? { commitmentId: params.commitmentId } : {}),
          ...(params.additionalWorkId ? { additionalWorkId: params.additionalWorkId } : {}),
          ...(params.overtimeReportId ? { overtimeReportId: params.overtimeReportId } : {}),
        },
      });
    }

    for (const url of normalizedLinks) {
      await tx.workEvidence.create({
        data: {
          uploadedByUserId: params.userId,
          commitmentId: params.commitmentId || null,
          additionalWorkId: params.additionalWorkId || null,
          overtimeReportId: params.overtimeReportId || null,
          stage: params.stage,
          evidenceType: EvidenceType.LINK,
          externalUrl: url,
        },
      });
    }
  }
}
