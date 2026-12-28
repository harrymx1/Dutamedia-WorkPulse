import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  CommitmentOutcome,
  EvidenceStage,
  EvidenceStorageProvider,
  EvidenceType,
} from '@prisma/client';
import {
  WorkEvidenceService,
  assertSmartMandatoryAfterEvidence,
  assertSmartMandatoryBeforeEvidence,
  enrichWorkItemWithEvidences,
  normalizeEvidenceLinks,
} from './work-evidence.service';
import { StorageService } from '../../common/storage/storage.service';
import { AppException } from '../../common/exceptions/app.exception';

describe('WorkEvidenceService & Smart Mandatory Rules (Gelombang 2A)', () => {
  let service: WorkEvidenceService;
  let mockPrisma: any;
  let storageService: StorageService;
  let mockScopeResolver: any;

  beforeEach(() => {
    mockPrisma = {
      workEvidence: {
        create: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        updateMany: vi.fn(),
        delete: vi.fn(),
        deleteMany: vi.fn(),
      },
    };
    storageService = new StorageService();
    storageService.registerAdapterForTest({
      provider: EvidenceStorageProvider.LOCAL_DISK,
      bucket: 'test-bucket',
      upload: vi.fn().mockImplementation(async (key: string) => ({
        provider: EvidenceStorageProvider.LOCAL_DISK,
        bucket: 'test-bucket',
        key,
      })),
      download: vi.fn().mockResolvedValue(Buffer.from('%PDF-1.7-from-storage')),
      delete: vi.fn().mockResolvedValue(undefined),
      healthCheck: vi.fn().mockResolvedValue({
        ok: true,
        provider: EvidenceStorageProvider.LOCAL_DISK,
      }),
    });
    mockScopeResolver = {
      enforceUserScope: vi.fn().mockResolvedValue(undefined),
    };
    service = new WorkEvidenceService(mockPrisma, storageService, mockScopeResolver);
  });

  const validPngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);

  describe('uploadDraftEvidence', () => {
    it('accepts valid image upload (<= 5MB), stores in object storage (fileData=null), and strips binary from response', async () => {
      mockPrisma.workEvidence.create.mockResolvedValue({
        id: 'ev-1',
        stage: EvidenceStage.BEFORE,
        evidenceType: EvidenceType.FILE,
        fileName: 'before-error.png',
        mimeType: 'image/png',
        fileSize: 1024,
        externalUrl: null,
        caption: 'Screenshot awal',
        createdAt: new Date('2026-11-29T02:00:00.000Z'),
      });

      const res = await service.uploadDraftEvidence(
        'user-1',
        {
          originalname: 'before-error.png',
          mimetype: 'image/png',
          size: 1024,
          buffer: validPngBuffer,
        },
        'BEFORE',
        'Screenshot awal',
      );

      expect(res.id).toBe('ev-1');
      expect(res.isImage).toBe(true);
      expect(res.isPdf).toBe(false);
      expect(res.downloadUrl).toBe('/api/daily/evidences/ev-1/file');
      expect((res as any).fileData).toBeUndefined();
      const createData = mockPrisma.workEvidence.create.mock.calls[0][0].data;
      expect(createData.fileData).toBeNull();
      expect(createData.storageProvider).toBeDefined();
      expect(createData.storageKey).toContain('evidences/');
    });

    it('rejects disguised non-PNG file via magic bytes validation', async () => {
      await expect(
        service.uploadDraftEvidence(
          'user-1',
          {
            originalname: 'spoof.png',
            mimetype: 'image/png',
            size: 128,
            buffer: Buffer.from('not-actually-a-png-file'),
          },
          'BEFORE',
        ),
      ).rejects.toThrow(/tidak sesuai dengan format gambar PNG/i);
    });

    it('cleans up uploaded storage object if DB insert fails (anti-orphan rollback)', async () => {
      const deleteSpy = vi.spyOn(storageService, 'deleteWorkEvidence');
      mockPrisma.workEvidence.create.mockRejectedValueOnce(new Error('DB write error'));

      await expect(
        service.uploadDraftEvidence(
          'user-1',
          {
            originalname: 'ok.png',
            mimetype: 'image/png',
            size: 100,
            buffer: validPngBuffer,
          },
          'BEFORE',
        ),
      ).rejects.toThrow('DB write error');

      expect(deleteSpy).toHaveBeenCalledTimes(1);
    });

    it('rejects files larger than 5 MB', async () => {
      await expect(
        service.uploadDraftEvidence(
          'user-1',
          {
            originalname: 'huge.pdf',
            mimetype: 'application/pdf',
            size: 6 * 1024 * 1024,
            buffer: Buffer.alloc(16),
          },
          'AFTER',
        ),
      ).rejects.toThrow(/melebihi batas maksimum 5 MB/i);
    });

    it('rejects unsupported executable MIME types', async () => {
      await expect(
        service.uploadDraftEvidence(
          'user-1',
          {
            originalname: 'malware.exe',
            mimetype: 'application/x-msdownload',
            size: 512,
            buffer: Buffer.from('MZ'),
          },
          'BEFORE',
        ),
      ).rejects.toThrow(/tidak didukung/i);
    });
  });

  describe('deleteEvidence', () => {
    it('allows deleting an unattached draft uploaded by the same user', async () => {
      mockPrisma.workEvidence.findUnique.mockResolvedValue({
        id: 'ev-draft',
        uploadedByUserId: 'user-1',
        stage: EvidenceStage.BEFORE,
        storageProvider: EvidenceStorageProvider.LOCAL_DISK,
        storageKey: 'evidences/2026/12/user-1/draft.png',
        commitment: null,
        additionalWork: null,
      });
      mockPrisma.workEvidence.delete.mockResolvedValue({ id: 'ev-draft' });
      const deleteStorageSpy = vi.spyOn(storageService, 'deleteWorkEvidence');

      const res = await service.deleteEvidence('user-1', 'ev-draft');
      expect(res).toEqual({ deleted: true, id: 'ev-draft' });
      expect(deleteStorageSpy).toHaveBeenCalledWith({
        provider: EvidenceStorageProvider.LOCAL_DISK,
        key: 'evidences/2026/12/user-1/draft.png',
      });
    });

    it('blocks deleting BEFORE evidence attached to a locked morning commitment (anti-backdating)', async () => {
      mockPrisma.workEvidence.findUnique.mockResolvedValue({
        id: 'ev-locked',
        uploadedByUserId: 'user-1',
        stage: EvidenceStage.BEFORE,
        commitment: {
          id: 'c-1',
          dailyRecord: {
            morningSubmittedAt: new Date('2026-11-29T01:30:00.000Z'),
            eodSubmittedAt: null,
          },
        },
        additionalWork: null,
      });

      await expect(service.deleteEvidence('user-1', 'ev-locked')).rejects.toThrow(AppException);
      expect(mockPrisma.workEvidence.delete).not.toHaveBeenCalled();
    });
  });

  describe('getEvidenceFileForDownload', () => {
    it('allows owner to download directly without invoking scopeResolver', async () => {
      mockPrisma.workEvidence.findUnique.mockResolvedValue({
        id: 'ev-1',
        uploadedByUserId: 'user-1',
        evidenceType: EvidenceType.FILE,
        fileName: 'hasil.pdf',
        mimeType: 'application/pdf',
        fileSize: 4,
        fileData: Buffer.from('%PDF'),
        commitment: { dailyRecord: { userId: 'user-1' } },
        additionalWork: null,
      });

      const file = await service.getEvidenceFileForDownload('user-1', 'ev-1');
      expect(file.inlinePreview).toBe(true);
      expect(file.mimeType).toBe('application/pdf');
      expect(mockScopeResolver.enforceUserScope).not.toHaveBeenCalled();
    });

    it('enforces scopeResolver when another user requests download', async () => {
      mockPrisma.workEvidence.findUnique.mockResolvedValue({
        id: 'ev-1',
        uploadedByUserId: 'emp-1',
        evidenceType: EvidenceType.FILE,
        fileName: 'laporan.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        fileSize: 4,
        fileData: Buffer.from('PK..'),
        commitment: { dailyRecord: { userId: 'emp-1' } },
        additionalWork: null,
      });

      const file = await service.getEvidenceFileForDownload('head-1', 'ev-1');
      expect(mockScopeResolver.enforceUserScope).toHaveBeenCalledWith('head-1', 'emp-1');
      expect(file.inlinePreview).toBe(false);
    });

    it('downloads from object storage when storageKey is present and fileData is null', async () => {
      mockPrisma.workEvidence.findUnique.mockResolvedValue({
        id: 'ev-ext-1',
        uploadedByUserId: 'user-1',
        evidenceType: EvidenceType.FILE,
        fileName: 'bukti.pdf',
        mimeType: 'application/pdf',
        fileSize: 21,
        fileData: null,
        storageProvider: EvidenceStorageProvider.LOCAL_DISK,
        storageBucket: 'test-bucket',
        storageKey: 'evidences/2026/12/user-1/bukti.pdf',
        commitment: { dailyRecord: { userId: 'user-1' } },
        additionalWork: null,
      });

      const file = await service.getEvidenceFileForDownload('user-1', 'ev-ext-1');
      expect(file.fileData.toString()).toBe('%PDF-1.7-from-storage');
      expect(file.inlinePreview).toBe(true);
    });
  });

  describe('Smart Mandatory Validation Rules (Wajib Cerdas)', () => {
    it('rejects BEFORE stage when neither file, link, referenceLink, nor noBeforeEvidenceDeclared is provided', () => {
      expect(() =>
        assertSmartMandatoryBeforeEvidence({
          itemLabel: 'Komitmen #1',
          beforeEvidenceIds: [],
          beforeEvidenceLinks: [],
          referenceLink: '',
          noBeforeEvidenceDeclared: false,
        }),
      ).toThrow(/wajib melampirkan minimal 1 bukti kondisi awal/i);
    });

    it('passes BEFORE stage when file ID, link, referenceLink, OR noBeforeEvidenceDeclared is provided', () => {
      expect(() =>
        assertSmartMandatoryBeforeEvidence({
          itemLabel: 'Komitmen #1',
          beforeEvidenceIds: ['ev-1'],
        }),
      ).not.toThrow();

      expect(() =>
        assertSmartMandatoryBeforeEvidence({
          itemLabel: 'Komitmen #1',
          referenceLink: 'https://github.com/org/repo/issues/1',
        }),
      ).not.toThrow();

      expect(() =>
        assertSmartMandatoryBeforeEvidence({
          itemLabel: 'Komitmen #1',
          noBeforeEvidenceDeclared: true,
        }),
      ).not.toThrow();
    });

    it('requires AFTER evidence for COMPLETED and PARTIALLY_COMPLETED outcomes', () => {
      expect(() =>
        assertSmartMandatoryAfterEvidence({
          itemLabel: 'Komitmen #1',
          outcome: CommitmentOutcome.COMPLETED,
          afterEvidenceIds: [],
          afterEvidenceLinks: [],
        }),
      ).toThrow(/wajib menyertakan minimal 1 bukti penyelesaian/i);

      expect(() =>
        assertSmartMandatoryAfterEvidence({
          itemLabel: 'Komitmen #1',
          outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
          afterEvidenceIds: [],
          afterEvidenceLinks: [],
        }),
      ).toThrow(/wajib menyertakan minimal 1 bukti penyelesaian/i);

      expect(() =>
        assertSmartMandatoryAfterEvidence({
          itemLabel: 'Komitmen #1',
          outcome: CommitmentOutcome.COMPLETED,
          afterEvidenceLinks: ['https://github.com/org/repo/pull/42'],
        }),
      ).not.toThrow();
    });

    it('allows NOT_COMPLETED and CANCELLED outcomes without AFTER evidence', () => {
      expect(() =>
        assertSmartMandatoryAfterEvidence({
          itemLabel: 'Komitmen #1',
          outcome: CommitmentOutcome.NOT_COMPLETED,
        }),
      ).not.toThrow();

      expect(() =>
        assertSmartMandatoryAfterEvidence({
          itemLabel: 'Komitmen #1',
          outcome: CommitmentOutcome.CANCELLED,
        }),
      ).not.toThrow();
    });

    it('rejects malformed URLs in normalizeEvidenceLinks', () => {
      expect(() => normalizeEvidenceLinks(['javascript:alert(1)'])).toThrow(/tidak valid/i);
      expect(normalizeEvidenceLinks([' https://example.com/a ', 'https://example.com/a'])).toEqual([
        'https://example.com/a',
      ]);
    });

    it('enrichWorkItemWithEvidences cleanly splits BEFORE and AFTER and preserves legacy referenceLink', () => {
      const enriched = enrichWorkItemWithEvidences(
        {
          id: 'c-1',
          referenceLink: 'https://jira.local/WP-1',
          noBeforeEvidenceDeclared: false,
          evidences: [
            {
              id: 'ev-after',
              stage: EvidenceStage.AFTER,
              evidenceType: EvidenceType.FILE,
              fileName: 'after.png',
              mimeType: 'image/png',
              fileSize: 2048,
              createdAt: new Date('2026-11-29T10:00:00.000Z'),
            },
          ],
        },
        'https://jira.local/WP-1',
      );
      expect(enriched.beforeEvidences).toHaveLength(1);
      expect(enriched.beforeEvidences[0].externalUrl).toBe('https://jira.local/WP-1');
      expect(enriched.afterEvidences).toHaveLength(1);
      expect(enriched.afterEvidences[0].isImage).toBe(true);
      expect(enriched.hasBeforeEvidence).toBe(true);
      expect(enriched.hasAfterEvidence).toBe(true);
    });
  });
});
