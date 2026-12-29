import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BlockerService } from './blocker.service';
import {
  AuthorityContext,
  BlockerImpact,
  BlockerSeverity,
  BlockerStatus,
  BlockerType,
  CanonicalFunction,
  CanonicalRole,
  SlaClockMode,
} from '@prisma/client';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';

describe('BlockerService (WP-EP05 / Blocker Lifecycle & Auto-Escalation SLA)', () => {
  let service: BlockerService;
  let mockPrisma: any;
  let mockClock: any;
  let mockPolicy: any;

  beforeEach(() => {
    mockPrisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: 'owner-1', fullName: 'Budi Lead' }),
      },
      blockerTicket: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
      },
      notification: {
        create: vi.fn(),
      },
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
    };

    mockClock = {
      now: vi.fn(() => new Date('2026-10-28T09:00:00.000Z')),
    };

    mockPolicy = {
      getActivePolicy: vi.fn().mockResolvedValue({
        configurationValues: {
          level1Hours: 4,
          level2Hours: 8,
        },
      }),
    };

    service = new BlockerService(mockPrisma, mockClock, mockPolicy);
  });

  describe('raiseBlocker', () => {
    it('requires projectCodeReference when ownerNeededType is PROJECT_AUTHORITY (DEC-002)', async () => {
      const dto = {
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.TASK,
        description: 'Server database staging mengalami latency tinggi',
        ownerNeededType: AuthorityContext.PROJECT_AUTHORITY,
        assignedOwnerId: 'owner-1',
        // projectCodeReference missing
      };

      await expect(service.raiseBlocker('usr-1', dto as any)).rejects.toThrowError(AppException);
      try {
        await service.raiseBlocker('usr-1', dto as any);
      } catch (err: any) {
        expect(err.message).not.toContain('DEC-002');
        expect(err.message).not.toContain('Prototipe 05');
      }
    });

    it('creates blocker ticket and notifies assigned owner with 4-hour SLA target', async () => {
      const dto = {
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.TASK,
        description: 'Server database staging mengalami latency tinggi',
        ownerNeededType: AuthorityContext.PROJECT_AUTHORITY,
        assignedOwnerId: 'owner-1',
        projectCodeReference: 'PRJ-PORTAL',
      };

      mockPrisma.blockerTicket.create.mockResolvedValue({
        id: 'blk-1',
        status: BlockerStatus.OPEN,
        ...dto,
      });

      const result = await service.raiseBlocker('usr-1', dto as any);

      expect(mockPrisma.blockerTicket.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            raisedByUserId: 'usr-1',
            status: BlockerStatus.OPEN,
            assignedOwnerId: 'owner-1',
            projectCodeReference: 'PRJ-PORTAL',
          }),
        }),
      );

      // Verifikasi notifikasi dikirimkan
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'owner-1',
            triggerType: 'BLOCKER_RAISED',
          }),
        }),
      );

      expect(result.id).toBe('blk-1');
    });

    it('creates structured, untruncated BLOCKER_RAISED notification with clean title, reporter name, full description, and expected help', async () => {
      const longDescription =
        'Integrasi halaman komitmen pagi di frontend gagal menyimpan data karena endpoint POST /daily/commitments merespons HTTP 500 akibat deadlock query transaksi database.';
      const expectedHelp =
        'Perbaikan query transaksi di endpoint backend dan deploy hotfix ke server staging Engineering';
      const dto = {
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.MILESTONE,
        description: `[Endpoint API Komitmen Harian Mengembalikan Error 500 Saat Submit Form] ${longDescription} (Ekspektasi: ${expectedHelp})`,
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
        assignedOwnerId: 'owner-ab',
      };

      mockPrisma.user.findUnique.mockResolvedValue({ id: 'owner-ab', fullName: 'Arif Budiman' });
      mockPrisma.blockerTicket.create.mockResolvedValue({
        id: 'blk-structured-1',
        status: BlockerStatus.OPEN,
        ...dto,
        raisedBy: { id: 'emp-adit', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
        assignedOwner: { id: 'owner-ab', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
      });

      await service.raiseBlocker('emp-adit', dto as any);

      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'owner-ab',
            triggerType: 'BLOCKER_RAISED',
            title: 'Kendala Baru Dialokasikan: Endpoint API Komitmen Harian Mengembalikan Error 500 Saat Submit Form',
            message: expect.stringContaining(longDescription),
          }),
        }),
      );

      const notifCall = mockPrisma.notification.create.mock.calls[0][0].data;
      expect(notifCall.message).toContain(
        'Aditya Nugroho melaporkan kendala baru yang ditugaskan kepada Anda sebagai Penanggung Jawab (PIC). Silakan tinjau rincian di bawah ini untuk segera ditindaklanjuti.',
      );
      expect(notifCall.message).toContain('Judul Kendala: Endpoint API Komitmen Harian Mengembalikan Error 500 Saat Submit Form');
      expect(notifCall.message).toContain('Pelapor: Aditya Nugroho');
      expect(notifCall.message).toContain(`Ekspektasi Bantuan: ${expectedHelp}`);
    });

    it('sends immediate parallel escalation notification to next authority when severity is CRITICAL', async () => {
      const dto = {
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.CRITICAL,
        impact: BlockerImpact.PRODUCTION,
        description: 'Database produksi tidak dapat diakses oleh seluruh layanan',
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
        assignedOwnerId: 'sup-1',
      };

      mockPrisma.user.findUnique.mockResolvedValue({ id: 'sup-1', fullName: 'Bambang Supervisor' });
      mockPrisma.organizationalAssignment = {
        findFirst: vi.fn().mockResolvedValue({
          userId: 'sup-1',
          role: 'SUPERVISOR',
          directManagerId: 'head-1',
        }),
      };
      mockPrisma.blockerTicket.create.mockResolvedValue({
        id: 'blk-crit-1',
        status: BlockerStatus.OPEN,
        ...dto,
      });

      await service.raiseBlocker('usr-1', dto as any);

      expect(mockPrisma.notification.create).toHaveBeenCalledTimes(2);
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'head-1',
            triggerType: 'BLOCKER_CRITICAL_ESCALATION',
            message: expect.stringContaining(
              'melaporkan kendala darurat yang ditugaskan kepada Bambang Supervisor. Pemberitahuan ini diteruskan kepada Anda selaku pimpinan untuk pemantauan dan bantuan percepatan penanganan.',
            ),
          }),
        }),
      );
    });

    it('routes suggested owner to next manager up the chain when direct manager is on APPROVED leave', async () => {
      mockPrisma.organizationalAssignment = {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce({
            userId: 'emp-1',
            function: 'EngineeringProduct',
            directManagerId: 'sup-on-leave',
          })
          .mockResolvedValueOnce({
            userId: 'sup-on-leave',
            function: 'EngineeringProduct',
            directManagerId: 'head-active',
          }),
      };
      mockPrisma.leaveRequest = {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce({ id: 'lv-1', userId: 'sup-on-leave', status: 'APPROVED' })
          .mockResolvedValueOnce(null),
      };
      mockPrisma.user.findFirst = vi.fn().mockResolvedValue({
        id: 'head-active',
        fullName: 'Arif Budiman',
        orgAssignments: [{ jobTitle: 'Head of Engineering' }],
      });

      const suggestion = await service.resolveSuggestedOwner('emp-1', {
        type: 'TECHNICAL',
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      });

      expect(suggestion.owner?.id).toBe('head-active');
      expect(suggestion.reason).toBe('DIRECT_MANAGER');
      expect(suggestion.routingNote).toContain('cuti resmi');
    });

    it('prioritizes active Temporary Reviewer assigned by System Admin for reporter division', async () => {
      mockPrisma.organizationalAssignment = {
        findFirst: vi.fn().mockResolvedValue({
          userId: 'emp-1',
          role: 'EMPLOYEE',
          function: 'Engineering',
          directManagerId: 'head-1',
        }),
      };
      mockPrisma.temporaryReviewerAssignment = {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'tmp-1',
            targetFunction: 'Engineering',
            delegateUserId: 'temp-rev-1',
            createdByUserId: 'admin-1',
          },
        ]),
      };
      mockPrisma.leaveRequest = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.user.findFirst = vi.fn().mockImplementation((args: any) => {
        if (args?.select?.orgAssignments) {
          return Promise.resolve({
            id: 'temp-rev-1',
            fullName: 'Bambang Pratama',
            orgAssignments: [{ jobTitle: 'Technical Lead 1' }],
          });
        }
        return Promise.resolve({ id: 'temp-rev-1' });
      });

      const suggestion = await service.resolveSuggestedOwner('emp-1', {
        type: 'TECHNICAL',
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      });

      expect(suggestion.owner?.id).toBe('temp-rev-1');
      expect(suggestion.routingNote).toContain('Reviewer Sementara');
    });

    it('does NOT route HEAD downward to division Temporary Reviewer; routes upward to CEO instead', async () => {
      mockPrisma.organizationalAssignment = {
        findFirst: vi.fn().mockResolvedValue({
          userId: 'head-1',
          role: 'HEAD',
          function: 'Engineering',
          directManagerId: 'ceo-1',
        }),
      };
      mockPrisma.temporaryReviewerAssignment = {
        findMany: vi.fn().mockResolvedValue([
          { id: 'tmp-1', targetFunction: 'Engineering', delegateUserId: 'staff-temp-1' },
        ]),
      };
      mockPrisma.leaveRequest = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.user.findFirst = vi.fn().mockResolvedValue({
        id: 'ceo-1',
        fullName: 'Hendra Wijaya',
        orgAssignments: [{ jobTitle: 'CEO' }],
      });

      const suggestion = await service.resolveSuggestedOwner('head-1', {
        type: 'TECHNICAL',
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      });

      expect(suggestion.owner?.id).toBe('ceo-1');
      expect(mockPrisma.temporaryReviewerAssignment.findMany).not.toHaveBeenCalled();
    });

    it('does NOT route downward to division SUPERVISOR when INFRA division HEAD is on APPROVED leave without Temporary Reviewer; escalates upward to CEO instead (DEC-014)', async () => {
      mockPrisma.organizationalAssignment = {
        findMany: vi.fn().mockResolvedValue([
          { userId: 'ops-head-leave', role: 'HEAD', directManagerId: 'ceo-1' },
        ]),
        findFirst: vi.fn().mockResolvedValue({
          userId: 'ops-head-leave',
          role: 'HEAD',
          function: 'OperationsInfrastructure',
          directManagerId: 'ceo-1',
        }),
      };
      mockPrisma.leaveRequest = {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce({ id: 'lv-ops', userId: 'ops-head-leave', status: 'APPROVED' })
          .mockResolvedValueOnce({ id: 'lv-ops', userId: 'ops-head-leave', status: 'APPROVED' })
          .mockResolvedValueOnce(null),
      };
      mockPrisma.user.findFirst = vi.fn().mockResolvedValue({
        id: 'ceo-1',
        fullName: 'Hendra Wijaya',
        orgAssignments: [{ jobTitle: 'Chief Executive Officer' }],
      });

      const suggestion = await service.resolveSuggestedOwner('emp-1', {
        type: 'INFRA',
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      });

      expect(suggestion.owner?.id).toBe('ceo-1');
      expect(suggestion.owner?.fullName).toBe('Hendra Wijaya');
      expect(suggestion.reason).toBe('DIVISION_HEAD');
      expect(suggestion.routingNote).toContain('atasan struktural di atasnya');
    });

    it('routes INFRA blocker to division SUPERVISOR ONLY when explicitly mandated as active Temporary Reviewer (DEC-014)', async () => {
      mockPrisma.temporaryReviewerAssignment = {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'tmp-ops-1',
            targetFunction: 'OperationsInfrastructure',
            delegateUserId: 'ops-sup-delegate',
            createdByUserId: 'admin-1',
          },
        ]),
      };
      mockPrisma.leaveRequest = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.user.findFirst = vi.fn().mockImplementation((args: any) => {
        if (args?.select?.orgAssignments) {
          return Promise.resolve({
            id: 'ops-sup-delegate',
            fullName: 'Rian Kurniawan',
            orgAssignments: [{ jobTitle: 'Operations Supervisor' }],
          });
        }
        return Promise.resolve({ id: 'ops-sup-delegate' });
      });

      const suggestion = await service.resolveSuggestedOwner('emp-1', {
        type: 'INFRA',
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      });

      expect(suggestion.owner?.id).toBe('ops-sup-delegate');
      expect(suggestion.owner?.fullName).toBe('Rian Kurniawan');
      expect(suggestion.reason).toBe('DIVISION_HEAD');
      expect(suggestion.routingNote).toContain('Reviewer Sementara aktif');
    });

    it('bypasses on-leave PROJECT_AUTHORITY project manager to available escalation reviewer', async () => {
      mockPrisma.projectAuthorityMapping = {
        findFirst: vi.fn().mockResolvedValue({
          projectCode: 'PRJ-PORTAL',
          projectManagerId: 'pm-on-leave',
          escalationReviewerId: 'head-delivery',
          involvedFunction: 'Delivery',
        }),
      };
      mockPrisma.leaveRequest = {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce({ id: 'lv-pm', userId: 'pm-on-leave', status: 'APPROVED' })
          .mockResolvedValueOnce(null),
      };
      mockPrisma.user.findFirst = vi.fn().mockResolvedValue({
        id: 'head-delivery',
        fullName: 'Dharma Putra',
        orgAssignments: [{ jobTitle: 'Head of Delivery' }],
      });

      const suggestion = await service.resolveSuggestedOwner('emp-1', {
        type: 'REQUIREMENT',
        ownerNeededType: AuthorityContext.PROJECT_AUTHORITY,
        projectCode: 'PRJ-PORTAL',
      });

      expect(suggestion.owner?.id).toBe('head-delivery');
      expect(suggestion.reason).toBe('PROJECT_LEAD');
      expect(suggestion.routingNote).toBeTruthy();
    });

    it('skips on-leave immediate manager during CRITICAL parallel escalation and notifies CEO directly', async () => {
      const dto = {
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.CRITICAL,
        impact: BlockerImpact.PRODUCTION,
        description: 'Database produksi mengalami deadlock masif',
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
        assignedOwnerId: 'temp-1',
      };

      mockPrisma.user.findUnique.mockResolvedValue({ id: 'temp-1', fullName: 'Bambang Pratama' });
      mockPrisma.organizationalAssignment = {
        findFirst: vi.fn().mockImplementation(async ({ where }: any) => {
          if (where?.userId === 'temp-1') {
            return {
              userId: 'temp-1',
              role: 'SUPERVISOR',
              function: 'Engineering',
              employmentStatus: 'PERMANENT',
              directManagerId: 'head-on-leave',
            };
          }
          if (where?.userId === 'head-on-leave') {
            return {
              userId: 'head-on-leave',
              role: 'HEAD',
              function: 'Engineering',
              employmentStatus: 'PERMANENT',
              directManagerId: 'ceo-1',
            };
          }
          return null;
        }),
      };
      mockPrisma.leaveRequest = {
        findFirst: vi.fn().mockImplementation(async ({ where }: any) =>
          where?.userId === 'head-on-leave'
            ? { id: 'lv-head', userId: 'head-on-leave', status: 'APPROVED' }
            : null,
        ),
      };
      mockPrisma.blockerTicket.create.mockResolvedValue({
        id: 'blk-crit-2',
        status: BlockerStatus.OPEN,
        ...dto,
      });

      await service.raiseBlocker('emp-1', dto as any);

      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'ceo-1',
            triggerType: 'BLOCKER_CRITICAL_ESCALATION',
          }),
        }),
      );
    });
  });

  describe('acknowledge and resolve', () => {
    it('acknowledges blocker ticket as assigned PIC, notifies reporter, and rejects non-PIC or reporter callers', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-1',
        status: BlockerStatus.OPEN,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
        description: '[Pool Timeout] Koneksi staging lambat',
        assignedOwner: { id: 'owner-1', fullName: 'Budi Lead' },
      });
      mockPrisma.blockerTicket.update.mockResolvedValue({
        id: 'blk-1',
        status: BlockerStatus.ACKNOWLEDGED,
      });

      // Non-PIC peer tidak berhak Terima & Tangani
      await expect(service.acknowledgeBlocker('other-lead', 'blk-1')).rejects.toThrowError(
        AppException,
      );

      // Pelapor tidak berhak Terima & Tangani tiketnya sendiri
      await expect(service.acknowledgeBlocker('emp-1', 'blk-1')).rejects.toThrowError(
        AppException,
      );

      const res = await service.acknowledgeBlocker('owner-1', 'blk-1');
      expect(res.status).toBe(BlockerStatus.ACKNOWLEDGED);
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'emp-1',
            triggerType: 'BLOCKER_ACKNOWLEDGED',
            title: 'Tiket Kendala Sedang Ditangani: Pool Timeout',
            actionUrl: '/raise-blockers?tab=mine',
            relatedEntityId: 'blk-1',
            message: expect.stringContaining('Penanggung Jawab (PIC): Budi Lead'),
          }),
        }),
      );
    });

    it('resolves blocker ticket with mandatory resolution note', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-1',
        status: BlockerStatus.ACKNOWLEDGED,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
        description: '[Gateway 504] Timeout dari staging',
      });
      mockPrisma.supportContribution = {
        create: vi.fn().mockResolvedValue({ id: 'sup-res-1' }),
      };
      mockPrisma.blockerTicket.update.mockResolvedValue({ id: 'blk-1', status: BlockerStatus.RESOLVED });

      const res = await service.resolveBlocker('owner-1', 'blk-1', {
        resolutionNote: 'Kapasitas instance diperbesar dan indeks telah ditambahkan',
      });
      expect(res.status).toBe(BlockerStatus.RESOLVED);
      expect(mockPrisma.supportContribution.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            blockerId: 'blk-1',
            supporterUserId: 'owner-1',
            actionTaken: 'Solusi Diberikan oleh Penanggung Jawab',
            resultNote: 'Kapasitas instance diperbesar dan indeks telah ditambahkan',
          }),
        }),
      );
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'emp-1',
            triggerType: 'BLOCKER_RESOLVED_AWAITING_CONFIRMATION',
            actionUrl: '/raise-blockers?tab=mine',
          }),
        }),
      );
    });

    it('rejects resolve when ticket is already CLOSED', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-closed',
        status: BlockerStatus.CLOSED,
        assignedOwnerId: 'owner-1',
      });

      await expect(
        service.resolveBlocker('owner-1', 'blk-closed', {
          resolutionNote: 'Catatan resolusi tambahan setelah ditutup',
        }),
      ).rejects.toThrow();
    });

    it('accepts risk with mandatory justification and mitigation plan', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-risk',
        status: BlockerStatus.ACKNOWLEDGED,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
        description: '[Vendor API Terbatas] Quota API pihak ketiga habis',
      });
      mockPrisma.supportContribution = {
        create: vi.fn().mockResolvedValue({ id: 'sup-risk-1' }),
      };
      mockPrisma.blockerTicket.update.mockResolvedValue({
        id: 'blk-risk',
        status: BlockerStatus.ACCEPTED_RISK,
      });

      const res = await service.acceptRiskBlocker('owner-1', 'blk-risk', {
        riskAcceptanceJustification: 'Penambahan kuota vendor membutuhkan persetujuan kuartal depan',
        riskMitigationPlan: 'Gunakan data cache harian dan batasi sinkronisasi ke jam malam',
      });

      expect(res.status).toBe(BlockerStatus.ACCEPTED_RISK);
      expect(mockPrisma.supportContribution.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            blockerId: 'blk-risk',
            supporterUserId: 'owner-1',
            actionTaken: '[PIC_ACCEPTED_RISK] Penambahan kuota vendor membutuhkan persetujuan kuartal depan',
            resultNote: 'Gunakan data cache harian dan batasi sinkronisasi ke jam malam',
          }),
        }),
      );
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'emp-1',
            triggerType: 'BLOCKER_ACCEPTED_RISK_AWAITING_CONFIRMATION',
            actionUrl: '/raise-blockers?tab=mine',
          }),
        }),
      );
    });

    it('allows only original reporter to close RESOLVED/ACCEPTED_RISK ticket permanently', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-res',
        status: BlockerStatus.RESOLVED,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
        description: '[Gateway 504] Timeout',
      });

      await expect(service.closeBlocker('owner-1', 'blk-res')).rejects.toThrow();

      mockPrisma.supportContribution = {
        create: vi.fn().mockResolvedValue({ id: 'sup-close-1' }),
      };
      mockPrisma.blockerTicket.update.mockResolvedValue({
        id: 'blk-res',
        status: BlockerStatus.CLOSED,
      });

      const closed = await service.closeBlocker('emp-1', 'blk-res');
      expect(closed.status).toBe(BlockerStatus.CLOSED);
      expect(mockPrisma.supportContribution.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            blockerId: 'blk-res',
            supporterUserId: 'emp-1',
            actionTaken: 'Dikonfirmasi & Ditutup oleh Pelapor',
          }),
        }),
      );
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'owner-1',
            triggerType: 'BLOCKER_CLOSED_BY_REPORTER',
          }),
        }),
      );
    });

    it('reopens RESOLVED ticket back to ACKNOWLEDGED, preserves missing initial solution snapshot, clears active resolution fields, and sends Solusi Belum Memadai notification', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-reopen',
        status: BlockerStatus.RESOLVED,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
        description: '[Gateway 504] Timeout',
        resolvedAt: new Date('2026-11-13T16:30:00.000Z'),
        resolutionNote: 'Solusi awal staging dicoba',
        riskAcceptanceJustification: null,
        riskMitigationPlan: null,
        raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho' },
      });
      mockPrisma.supportContribution = {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue({ id: 'sup-reopen' }),
      };
      mockPrisma.blockerTicket.update.mockResolvedValue({
        id: 'blk-reopen',
        status: BlockerStatus.ACKNOWLEDGED,
      });

      const reopened = await service.reopenBlocker('emp-1', 'blk-reopen', {
        reopenReason: 'Staging masih mengembalikan HTTP 504 saat load test',
      });

      expect(reopened.status).toBe(BlockerStatus.ACKNOWLEDGED);
      expect(mockPrisma.blockerTicket.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: BlockerStatus.ACKNOWLEDGED,
            resolvedAt: null,
            resolutionNote: null,
            riskAcceptanceJustification: null,
            riskMitigationPlan: null,
          }),
        }),
      );
      expect(mockPrisma.supportContribution.create).toHaveBeenCalledTimes(2);
      expect(mockPrisma.supportContribution.create).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          data: expect.objectContaining({
            blockerId: 'blk-reopen',
            supporterUserId: 'owner-1',
            resultNote: 'Solusi awal staging dicoba',
          }),
        }),
      );
      expect(mockPrisma.supportContribution.create).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          data: expect.objectContaining({
            blockerId: 'blk-reopen',
            supporterUserId: 'emp-1',
            resultNote: 'Staging masih mengembalikan HTTP 504 saat load test',
          }),
        }),
      );
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'owner-1',
            triggerType: 'BLOCKER_REOPENED_BY_REPORTER',
            title: 'Solusi Belum Memadai: Gateway 504',
            message: expect.stringContaining(
              'Aditya Nugroho menyatakan bahwa solusi yang diberikan belum memadai untuk mengatasi kendala, sehingga tiket kembali berstatus Sedang Ditangani.',
            ),
          }),
        }),
      );
      const reopenMsg = mockPrisma.notification.create.mock.calls[0][0].data.message;
      expect(reopenMsg).toContain('Catatan / Alasan Belum Memadai: Staging masih mengembalikan HTTP 504 saat load test');
      expect(reopenMsg).not.toContain('Tiket Dikembalikan Pelapor');
    });

    it('reopens ACCEPTED_RISK ticket back to ACKNOWLEDGED and sends Mitigasi Belum Memadai notification', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-reopen-risk',
        status: BlockerStatus.ACCEPTED_RISK,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
        description: '[Vendor Quota] Limit sandbox hampir habis',
        resolvedAt: new Date('2026-11-13T16:30:00.000Z'),
        resolutionNote: null,
        riskAcceptanceJustification: 'Menunggu top-up kuartal depan',
        riskMitigationPlan: 'Pakai endpoint mock lokal',
        raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho' },
      });
      mockPrisma.supportContribution = {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue({ id: 'sup-reopen-risk' }),
      };
      mockPrisma.blockerTicket.update.mockResolvedValue({
        id: 'blk-reopen-risk',
        status: BlockerStatus.ACKNOWLEDGED,
      });

      await service.reopenBlocker('emp-1', 'blk-reopen-risk', {
        reopenReason: 'Endpoint mock lokal tidak memiliki skema webhook terbaru.',
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'owner-1',
            triggerType: 'BLOCKER_REOPENED_BY_REPORTER',
            title: 'Mitigasi Belum Memadai: Vendor Quota',
            message: expect.stringContaining(
              'Aditya Nugroho menyatakan bahwa arahan mitigasi risiko belum memadai untuk dijalankan, sehingga tiket kembali berstatus Sedang Ditangani.',
            ),
          }),
        }),
      );
      const msg = mockPrisma.notification.create.mock.calls[0][0].data.message;
      expect(msg).toContain(
        'Catatan / Alasan Belum Memadai: Endpoint mock lokal tidak memiliki skema webhook terbaru.',
      );
    });
  });

  describe('supportContribution and escalationAging (Prototipe 09 & 14)', () => {
    it('enforces OPEN lifecycle rules: blocks PIC/reporter support and PIC resolve/acceptRisk while OPEN, but allows non-PIC peer support while OPEN (DEC-015)', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-open',
        status: BlockerStatus.OPEN,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
        description: '[Staging 502] Gateway gagal merespons',
      });
      mockPrisma.supportContribution = {
        create: vi.fn().mockResolvedValue({
          id: 'sup-open-peer-1',
          blockerId: 'blk-open',
          supporterUserId: 'usr-2',
          supporter: { id: 'usr-2', fullName: 'Charlie Ops', email: 'charlie@dutamedia.com' },
          actionTaken: 'Mengecek pool koneksi upstream',
          resultNote: 'Pool koneksi restart sementara untuk memulihkan staging',
        }),
      };

      // PIC tetap harus klik Terima & Tangani sebelum mencatat bantuan / resolve / accept-risk
      await expect(
        service.addSupportContribution(
          'owner-1',
          'blk-open',
          'Mengecek pool koneksi',
          'Belum ada perubahan',
        ),
      ).rejects.toThrowError(AppException);

      // Pelapor tidak boleh memberi bantuan pada tiketnya sendiri
      await expect(
        service.addSupportContribution(
          'emp-1',
          'blk-open',
          'Coba bantu sendiri',
          'Catatan',
        ),
      ).rejects.toThrowError(AppException);

      // Rekan lain (bukan PIC & bukan Pelapor) BOLEH memberi bantuan meskipun status masih OPEN
      const peerSupport = await service.addSupportContribution(
        'usr-2',
        'blk-open',
        'Mengecek pool koneksi upstream',
        'Pool koneksi restart sementara untuk memulihkan staging',
      );
      expect(peerSupport.id).toBe('sup-open-peer-1');
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'emp-1',
            triggerType: 'BLOCKER_SUPPORT_CONTRIBUTED',
            message: expect.stringContaining('Status Tiket: Menunggu Respons'),
          }),
        }),
      );

      // Resolve & AcceptRisk wajib ditolak saat OPEN maupun ketika dipanggil oleh bukan PIC
      await expect(
        service.resolveBlocker('owner-1', 'blk-open', {
          resolutionNote: 'Mencoba langsung resolve tanpa Terima & Tangani',
        }),
      ).rejects.toThrowError(AppException);

      await expect(
        service.acceptRiskBlocker('owner-1', 'blk-open', {
          riskAcceptanceJustification: 'Justifikasi risiko tanpa Terima & Tangani',
          riskMitigationPlan: 'Mitigasi sementara tanpa Terima & Tangani',
        }),
      ).rejects.toThrowError(AppException);

      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-ack-auth',
        status: BlockerStatus.ACKNOWLEDGED,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
      });
      await expect(
        service.resolveBlocker('usr-2', 'blk-ack-auth', {
          resolutionNote: 'Non-PIC mencoba menyelesaikan tiket orang lain',
        }),
      ).rejects.toThrowError(AppException);
      await expect(
        service.acceptRiskBlocker('usr-2', 'blk-ack-auth', {
          riskAcceptanceJustification: 'Non-PIC mencoba accept risk',
          riskMitigationPlan: 'Rencana mitigasi non-PIC',
        }),
      ).rejects.toThrowError(AppException);
    });

    it('rejects addSupportContribution when ticket is RESOLVED or CLOSED', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-res',
        status: BlockerStatus.RESOLVED,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
      });
      await expect(
        service.addSupportContribution('usr-2', 'blk-res', 'Tambahan aksi', 'Catatan hasil'),
      ).rejects.toThrowError(AppException);

      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-closed',
        status: BlockerStatus.CLOSED,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
      });
      await expect(
        service.addSupportContribution('usr-2', 'blk-closed', 'Tambahan aksi', 'Catatan hasil'),
      ).rejects.toThrowError(AppException);
    });

    it('records support contribution on ACKNOWLEDGED ticket: notifies both reporter and PIC when non-PIC helps, and only reporter when PIC helps (DEC-015)', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-1',
        status: BlockerStatus.ACKNOWLEDGED,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
        description: '[Pool Timeout] Latency query database staging tinggi',
        raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho' },
      });
      mockPrisma.supportContribution = {
        create: vi
          .fn()
          .mockResolvedValueOnce({
            id: 'sup-1',
            blockerId: 'blk-1',
            supporterUserId: 'usr-2',
            supporter: { id: 'usr-2', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
            actionTaken: 'Membantu migrasi koneksi pool',
            resultNote: 'Latency turun normal < 50ms',
          })
          .mockResolvedValueOnce({
            id: 'sup-2',
            blockerId: 'blk-1',
            supporterUserId: 'owner-1',
            supporter: { id: 'owner-1', fullName: 'Bambang Pratama', email: 'lead.tech@dutamedia.com' },
            actionTaken: 'Tuning index PostgreSQL',
            resultNote: 'Query plan sudah optimal',
          }),
      };

      const nonPicRes = await service.addSupportContribution(
        'usr-2',
        'blk-1',
        'Membantu migrasi koneksi pool',
        'Latency turun normal < 50ms',
      );
      expect(nonPicRes.id).toBe('sup-1');
      expect(mockPrisma.supportContribution.create).toHaveBeenCalledTimes(1);
      expect(mockPrisma.notification.create).toHaveBeenCalledTimes(2);
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'emp-1',
            triggerType: 'BLOCKER_SUPPORT_CONTRIBUTED',
            actionUrl: '/raise-blockers?tab=mine',
            message: expect.stringContaining('Membantu migrasi koneksi pool'),
          }),
        }),
      );
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'owner-1',
            triggerType: 'BLOCKER_SUPPORT_CONTRIBUTED',
            actionUrl: '/blockers',
            message: expect.stringContaining(
              'Arif Budiman telah menyalurkan kontribusi bantuan pada tiket kendala yang ditugaskan kepada Anda.',
            ),
          }),
        }),
      );

      // Jika PIC sendiri yang mencatat bantuan, hanya Pelapor yang menerima notifikasi
      mockPrisma.notification.create.mockClear();
      const picRes = await service.addSupportContribution(
        'owner-1',
        'blk-1',
        'Tuning index PostgreSQL',
        'Query plan sudah optimal',
      );
      expect(picRes.id).toBe('sup-2');
      expect(mockPrisma.notification.create).toHaveBeenCalledTimes(1);
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'emp-1',
            triggerType: 'BLOCKER_SUPPORT_CONTRIBUTED',
            actionUrl: '/raise-blockers?tab=mine',
          }),
        }),
      );
    });

    it('allows reporter to accept support as final resolution and closes ticket without duplicating PIC_RESOLUTION (DEC-015)', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-sup-close',
        status: BlockerStatus.ACKNOWLEDGED,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
        description: '[Token 403] Endpoint staging gagal akses',
        resolvedAt: null,
        resolutionNote: null,
      });
      mockPrisma.supportContribution = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'sup-1',
          blockerId: 'blk-sup-close',
          supporterUserId: 'supporter-2',
          actionTaken: 'Mengaktifkan role policy staging-reader',
          resultNote: 'Endpoint staging kembali 200 OK',
        }),
        update: vi.fn().mockResolvedValue({
          id: 'sup-1',
          actionTaken: '[SUPPORT_RESOLVED_CLOSED] Mengaktifkan role policy staging-reader',
        }),
        create: vi.fn().mockResolvedValue({ id: 'sup-closed-1' }),
      };
      mockPrisma.blockerTicket.update.mockResolvedValue({
        id: 'blk-sup-close',
        status: BlockerStatus.CLOSED,
      });

      const res = await service.respondToSupportContribution('emp-1', 'blk-sup-close', 'sup-1', {
        decision: 'RESOLVE_AND_CLOSE',
      });

      expect(res.status).toBe(BlockerStatus.CLOSED);
      expect(mockPrisma.supportContribution.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'sup-1' },
          data: expect.objectContaining({
            actionTaken: '[SUPPORT_RESOLVED_CLOSED] Mengaktifkan role policy staging-reader',
            reporterDecision: 'RESOLVE_AND_CLOSE',
            decidedAt: expect.any(Date),
          }),
        }),
      );
      expect(mockPrisma.blockerTicket.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'blk-sup-close' },
          data: expect.objectContaining({ status: BlockerStatus.CLOSED }),
        }),
      );
      expect(mockPrisma.supportContribution.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actionTaken: 'Dikonfirmasi & Ditutup oleh Pelapor',
          }),
        }),
      );
      expect(mockPrisma.notification.create).toHaveBeenCalledTimes(2);
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            triggerType: 'BLOCKER_CLOSED_BY_REPORTER',
          }),
        }),
      );

      // Verifikasi getBlockerQueue tidak mensintesis entri PIC_RESOLUTION palsu jika bantuan yang menutup
      mockPrisma.blockerTicket.findMany.mockResolvedValue([
        {
          id: 'blk-sup-close',
          status: BlockerStatus.CLOSED,
          raisedAt: new Date('2026-11-15T08:00:00.000Z'),
          resolvedAt: new Date('2026-11-15T09:00:00.000Z'),
          closedAt: new Date('2026-11-15T09:00:00.000Z'),
          resolutionNote: 'Mengaktifkan role policy staging-reader — Endpoint staging kembali 200 OK',
          raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
          assignedOwner: { id: 'owner-1', fullName: 'Gunawan Setiawan', email: 'ops@dutamedia.com' },
          supportContributions: [
            {
              id: 'sup-1',
              supporter: { id: 'supporter-2', fullName: 'Rekan Ops', email: 'rekan@dutamedia.com' },
              actionTaken: '[SUPPORT_RESOLVED_CLOSED] Mengaktifkan role policy staging-reader',
              resultNote: 'Endpoint staging kembali 200 OK',
              createdAt: new Date('2026-11-15T08:30:00.000Z'),
            },
            {
              id: 'sup-closed-1',
              supporter: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
              actionTaken: 'Dikonfirmasi & Ditutup oleh Pelapor',
              resultNote: 'Pelapor menerima bantuan sebagai penyelesaian.',
              createdAt: new Date('2026-11-15T09:00:00.000Z'),
            },
          ],
        },
      ]);
      const queue = await service.getBlockerQueue();
      expect(queue[0].supportContributions.map((e: any) => e.entryType)).toEqual([
        'PEER_SUPPORT',
        'REPORTER_CLOSED',
      ]);
    });

    it('validates minimum progress note and allows reporter to accept support as partial progress while keeping ticket ACKNOWLEDGED (DEC-015)', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-sup-acc',
        status: BlockerStatus.ACKNOWLEDGED,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
        description: '[Token 403] Endpoint staging gagal akses',
        raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho' },
      });
      mockPrisma.supportContribution = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'sup-2',
          blockerId: 'blk-sup-acc',
          supporterUserId: 'owner-1',
          actionTaken: 'Membuka firewall port staging',
          resultNote: 'Port sudah terbuka untuk koneksi internal',
        }),
        update: vi.fn().mockResolvedValue({
          id: 'sup-2',
          actionTaken: '[SUPPORT_ACCEPTED_PROGRESS] Membuka firewall port staging',
          resultNote:
            'Port sudah terbuka untuk koneksi internal\n[CATATAN_PROGRES_PELAPOR]: Koneksi ke host staging sudah terbuka, namun endpoint /secrets masih mengembalikan 403.',
        }),
      };

      await expect(
        service.respondToSupportContribution('emp-1', 'blk-sup-acc', 'sup-2', {
          decision: 'ACCEPT_AS_SUPPORT',
          reason: 'Kurang',
        }),
      ).rejects.toThrowError(AppException);

      const res = await service.respondToSupportContribution('emp-1', 'blk-sup-acc', 'sup-2', {
        decision: 'ACCEPT_AS_SUPPORT',
        reason:
          'Koneksi ke host staging sudah terbuka, namun endpoint /secrets masih mengembalikan 403.',
      });

      expect(res.status).toBe(BlockerStatus.ACKNOWLEDGED);
      expect(mockPrisma.supportContribution.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actionTaken: '[SUPPORT_ACCEPTED_PROGRESS] Membuka firewall port staging',
            resultNote:
              'Port sudah terbuka untuk koneksi internal\n[CATATAN_PROGRES_PELAPOR]: Koneksi ke host staging sudah terbuka, namun endpoint /secrets masih mengembalikan 403.',
            reporterDecision: 'ACCEPT_AS_SUPPORT',
            decidedAt: expect.any(Date),
          }),
        }),
      );
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'owner-1',
            triggerType: 'BLOCKER_SUPPORT_ACCEPTED',
            message: expect.stringContaining(
              'Catatan Progres & Sisa Kendala: Koneksi ke host staging sudah terbuka, namun endpoint /secrets masih mengembalikan 403.',
            ),
          }),
        }),
      );
    });

    it('validates minimum reason and rejects unhelpful support while keeping ticket ACKNOWLEDGED (DEC-015)', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-sup-rej',
        status: BlockerStatus.ACKNOWLEDGED,
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
        description: '[Token 403] Endpoint staging gagal akses',
        raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho' },
      });
      mockPrisma.supportContribution = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'sup-3',
          blockerId: 'blk-sup-rej',
          supporterUserId: 'supporter-2',
          actionTaken: 'Reset password VPN pribadi',
          resultNote: 'Silakan dicoba ulang',
        }),
        update: vi.fn().mockResolvedValue({
          id: 'sup-3',
          actionTaken: '[SUPPORT_REJECTED] Reset password VPN pribadi',
        }),
      };

      await expect(
        service.respondToSupportContribution('emp-1', 'blk-sup-rej', 'sup-3', {
          decision: 'REJECT_SUPPORT',
          reason: 'Gagal',
        }),
      ).rejects.toThrowError(AppException);

      // Penolakan oleh bukan pelapor wajib ditolak (FORBIDDEN)
      await expect(
        service.respondToSupportContribution('owner-1', 'blk-sup-rej', 'sup-3', {
          decision: 'ACCEPT_AS_SUPPORT',
        }),
      ).rejects.toThrowError(AppException);

      const res = await service.respondToSupportContribution('emp-1', 'blk-sup-rej', 'sup-3', {
        decision: 'REJECT_SUPPORT',
        reason: 'Masalahnya bukan di akun VPN melainkan role IAM policy vault.',
      });

      expect(res.status).toBe(BlockerStatus.ACKNOWLEDGED);
      expect(mockPrisma.supportContribution.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actionTaken: '[SUPPORT_REJECTED] Reset password VPN pribadi',
            resultNote:
              'Silakan dicoba ulang\n[CATATAN_PENOLAKAN_PELAPOR]: Masalahnya bukan di akun VPN melainkan role IAM policy vault.',
            reporterDecision: 'REJECT_SUPPORT',
            decidedAt: expect.any(Date),
          }),
        }),
      );
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            triggerType: 'BLOCKER_SUPPORT_REJECTED',
            title: 'Tiket Dikembalikan (Bantuan Belum Membantu): Token 403',
            message: expect.stringContaining('Pelapor: Aditya Nugroho'),
          }),
        }),
      );
      const rejectNotifMessage = mockPrisma.notification.create.mock.calls[0][0].data.message;
      expect(rejectNotifMessage).toContain(
        'Aditya Nugroho menginformasikan bahwa bantuan yang diberikan belum membantu mengatasi kendala.',
      );
      expect(rejectNotifMessage.split('\n')[0]).not.toContain('"');
      expect(rejectNotifMessage).toContain('Status Tiket: Sedang Ditangani');
      expect(rejectNotifMessage).toContain('Bantuan yang Dicoba: Reset password VPN pribadi');
      expect(rejectNotifMessage).toContain('Catatan / Kendala yang Masih Terjadi:');
      expect(rejectNotifMessage).toContain('role IAM policy vault');
      expect(rejectNotifMessage).not.toContain('Tindak Lanjut Anda:');
      expect(rejectNotifMessage).not.toContain('Bantuan Ditolak Pelapor');
    });

    it('calculates escalation aging radar metrics and breach status correctly', async () => {
      const now = new Date('2026-10-28T14:00:00.000Z');
      mockClock.now.mockReturnValue(now);

      mockPrisma.blockerTicket.findMany.mockResolvedValue([
        {
          id: 'blk-breached',
          description: 'Sertifikat SSL expired',
          type: BlockerType.INFRA,
          severity: BlockerSeverity.CRITICAL,
          impact: BlockerImpact.PRODUCTION,
          status: BlockerStatus.OPEN,
          raisedAt: new Date('2026-10-28T08:00:00.000Z'),
          targetResolutionAt: new Date('2026-10-28T12:00:00.000Z'), // Passed 2 hours ago -> Breached!
          raisedBy: { id: 'u1', fullName: 'Alice' },
          assignedOwner: { id: 'u2', fullName: 'Bob Lead' },
          projectCodeReference: 'PRJ-CORE',
        },
        {
          id: 'blk-ontime',
          description: 'Menunggu review PR',
          type: BlockerType.APPROVAL,
          severity: BlockerSeverity.HIGH,
          impact: BlockerImpact.TASK,
          status: BlockerStatus.ACKNOWLEDGED,
          raisedAt: new Date('2026-10-28T12:00:00.000Z'),
          targetResolutionAt: new Date('2026-10-28T16:00:00.000Z'), // Still 2 hours left
          raisedBy: { id: 'u3', fullName: 'Charlie' },
          assignedOwner: { id: 'u2', fullName: 'Bob Lead' },
          projectCodeReference: null,
        },
      ]);

      const metrics = await service.getEscalationAgingMetrics();
      expect(metrics.summary.totalOpen).toBe(2);
      expect(metrics.summary.breachedCount).toBe(1);
      expect(metrics.summary.criticalCount).toBe(1);
      expect(metrics.summary.slaComplianceRate).toBe(50);
      expect(metrics.blockers[0].isBreached).toBe(true);
      expect(metrics.blockers[1].isBreached).toBe(false);
    });

    it('orders blocker queue by newest raisedAt descending and tags entryType on contributions', async () => {
      mockPrisma.blockerTicket.findMany.mockResolvedValue([
        {
          id: 'blk-q1',
          supportContributions: [
            {
              id: 'sc-peer',
              actionTaken: 'Cek routing subnet',
              resultNote: 'Ditemukan failover terputus',
              createdAt: new Date('2026-11-13T08:00:00.000Z'),
            },
            {
              id: 'sc-reopen',
              actionTaken: 'Dikembalikan oleh Pelapor (Belum Memadai)',
              resultNote: 'Endpoint /secrets/staging masih merespons 403.',
              createdAt: new Date('2026-11-13T09:00:00.000Z'),
            },
          ],
        },
      ]);

      const queue = await service.getBlockerQueue({ raisedByUserId: 'emp-1' });

      expect(mockPrisma.blockerTicket.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { raisedByUserId: 'emp-1' },
          orderBy: [{ raisedAt: 'desc' }, { id: 'desc' }],
        }),
      );
      expect(queue[0].supportContributions.map((s: any) => s.entryType)).toEqual([
        'PEER_SUPPORT',
        'PIC_RESOLUTION',
        'REPORTER_REOPEN',
      ]);
    });

    it('synthesizes missing PIC resolution, accepted risk, and reporter closure entries chronologically for legacy tickets without duplicating recorded events', async () => {
      mockPrisma.blockerTicket.findMany.mockResolvedValue([
        {
          id: 'blk-legacy-closed',
          status: BlockerStatus.CLOSED,
          raisedAt: new Date('2026-11-13T09:18:00.000Z'),
          resolvedAt: new Date('2026-11-13T09:55:00.000Z'),
          closedAt: new Date('2026-11-13T09:57:00.000Z'),
          resolutionNote: 'Permission role staging-reader telah ditambahkan ke IAM policy dev.frontend.',
          raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
          assignedOwner: { id: 'head-1', fullName: 'Arif Budiman', email: 'arif@dutamedia.com' },
          supportContributions: [
            {
              id: 'sc-reopen',
              supporter: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
              actionTaken: 'Dikembalikan oleh Pelapor (Belum Memadai)',
              resultNote: 'Endpoint /secrets/staging masih merespons 403.',
              createdAt: new Date('2026-11-13T09:37:00.000Z'),
            },
          ],
        },
        {
          id: 'blk-recorded-all',
          status: BlockerStatus.CLOSED,
          raisedAt: new Date('2026-11-14T08:00:00.000Z'),
          resolvedAt: new Date('2026-11-14T09:00:00.000Z'),
          closedAt: new Date('2026-11-14T09:15:00.000Z'),
          riskAcceptanceJustification: 'Menunggu approval vendor',
          riskMitigationPlan: 'Pakai backup cache',
          raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
          assignedOwner: { id: 'head-1', fullName: 'Arif Budiman', email: 'arif@dutamedia.com' },
          supportContributions: [
            {
              id: 'sc-risk',
              supporter: { id: 'head-1', fullName: 'Arif Budiman', email: 'arif@dutamedia.com' },
              actionTaken: '[PIC_ACCEPTED_RISK] Menunggu approval vendor',
              resultNote: 'Pakai backup cache',
              createdAt: new Date('2026-11-14T09:00:00.000Z'),
            },
            {
              id: 'sc-close',
              supporter: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
              actionTaken: 'Dikonfirmasi & Ditutup oleh Pelapor',
              resultNote: 'Pelapor telah mengonfirmasi penyelesaian dan menutup tiket kendala secara permanen.',
              createdAt: new Date('2026-11-14T09:15:00.000Z'),
            },
          ],
        },
      ]);

      const queue = await service.getBlockerQueue();
      expect(queue[0].supportContributions.map((s: any) => s.entryType)).toEqual([
        'PIC_RESOLUTION',
        'REPORTER_REOPEN',
        'PIC_RESOLUTION',
        'REPORTER_CLOSED',
      ]);
      expect(queue[0].supportContributions[0].supporter.fullName).toBe('Arif Budiman');
      expect(queue[0].supportContributions[1].supporter.fullName).toBe('Aditya Nugroho');
      expect(queue[0].supportContributions[2].supporter.fullName).toBe('Arif Budiman');
      expect(queue[0].supportContributions[3].supporter.fullName).toBe('Aditya Nugroho');

      expect(queue[1].supportContributions.map((s: any) => s.entryType)).toEqual([
        'PIC_ACCEPTED_RISK',
        'REPORTER_CLOSED',
      ]);
      expect(queue[1].supportContributions).toHaveLength(2);
    });

    it('allows reporter to update active blocker ticket and notifies PIC, Head, and Supervisor (DEC-016)', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-edit-1',
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.TASK,
        status: BlockerStatus.ACKNOWLEDGED,
        description: '[Judul Lama] Deskripsi lama kendala backend',
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
        raisedAt: new Date('2026-11-16T01:00:00.000Z'),
        raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
        assignedOwner: { id: 'owner-1', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
        supportContributions: [
          { supporterUserId: 'supporter-1' },
        ],
      });
      mockPrisma.blockerTicket.update.mockResolvedValue({
        id: 'blk-edit-1',
        type: BlockerType.REQUIREMENT,
        severity: BlockerSeverity.CRITICAL,
        impact: BlockerImpact.MILESTONE,
        status: BlockerStatus.ACKNOWLEDGED,
        description: '[Judul Baru Revisi] Deskripsi baru lebih jelas (Ekspektasi: Review API)',
        raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
        assignedOwner: { id: 'owner-1', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
      });
      mockPrisma.organizationalAssignment = {
        findFirst: vi.fn().mockResolvedValue({
          userId: 'emp-1',
          function: 'Engineering',
          directManagerId: 'head-1',
        }),
        findMany: vi.fn().mockResolvedValue([
          { userId: 'head-1' },
          { userId: 'lead-1' },
        ]),
      };
      mockPrisma.auditLog = { create: vi.fn() };

      const res = await service.updateBlocker('emp-1', 'blk-edit-1', {
        type: BlockerType.REQUIREMENT,
        severity: BlockerSeverity.CRITICAL,
        impact: BlockerImpact.MILESTONE,
        description: '[Judul Baru Revisi] Deskripsi baru lebih jelas (Ekspektasi: Review API)',
      });

      expect(res.type).toBe(BlockerType.REQUIREMENT);
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorUserId: 'emp-1',
            actionCode: 'BLOCKER_UPDATED_BY_REPORTER',
            relatedEntityId: 'blk-edit-1',
          }),
        }),
      );
      const notifRecipients = mockPrisma.notification.create.mock.calls.map(
        (c: any) => c[0].data.recipientUserId,
      );
      expect(notifRecipients).toEqual(
        expect.arrayContaining(['owner-1', 'head-1', 'supporter-1']),
      );
      expect(notifRecipients).not.toContain('lead-1');
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            triggerType: 'BLOCKER_UPDATED_BY_REPORTER',
            actionUrl: '/blockers',
          }),
        }),
      );
    });

    it('allows reporter to delete active blocker with reason category and mandatory text, cleaning stale notifications and notifying stakeholders (DEC-016)', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-del-1',
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.MILESTONE,
        status: BlockerStatus.OPEN,
        description: '[Salah Akun Saat Lapor] Tiket keliru dibuat dengan akun lain',
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
        raisedBy: { id: 'emp-1', fullName: 'Bambang Pratama', email: 'lead.tech@dutamedia.com' },
        assignedOwner: { id: 'owner-1', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
        supportContributions: [{ supporterUserId: 'supporter-1' }],
      });
      mockPrisma.organizationalAssignment = {
        findFirst: vi.fn().mockResolvedValue({
          userId: 'emp-1',
          function: 'Engineering',
          directManagerId: 'owner-1',
        }),
        findMany: vi.fn().mockResolvedValue([{ userId: 'owner-1' }, { userId: 'lead-2' }]),
      };
      mockPrisma.supportContribution = {
        findMany: vi.fn().mockResolvedValue([]),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      };
      mockPrisma.notification.findMany = vi
        .fn()
        .mockResolvedValue([{ recipientUserId: 'pm-1' }]);
      mockPrisma.notification.deleteMany = vi.fn().mockResolvedValue({ count: 2 });
      mockPrisma.auditLog = { create: vi.fn() };
      mockPrisma.blockerTicket.delete.mockResolvedValue({ id: 'blk-del-1' });

      const res = await service.deleteBlocker('emp-1', 'blk-del-1', {
        reasonCategory: 'OTHER',
        reason: 'Tiket tidak sengaja terbit menggunakan akun tester lain saat demo.',
      });

      expect(res).toEqual({ deleted: true, id: 'blk-del-1' });
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actionCode: 'BLOCKER_DELETED_BY_REPORTER',
            relatedEntityId: 'blk-del-1',
          }),
        }),
      );
      expect(mockPrisma.notification.deleteMany).toHaveBeenCalledWith({
        where: {
          relatedEntityId: 'blk-del-1',
          channel: 'IN_APP_CENTER',
        },
      });
      expect(mockPrisma.supportContribution.deleteMany).toHaveBeenCalledWith({
        where: { blockerId: 'blk-del-1' },
      });
      expect(mockPrisma.blockerTicket.delete).toHaveBeenCalledWith({
        where: { id: 'blk-del-1' },
      });
      const notifRecipients = mockPrisma.notification.create.mock.calls.map(
        (c: any) => c[0].data.recipientUserId,
      );
      expect(notifRecipients).toEqual(
        expect.arrayContaining(['owner-1', 'supporter-1', 'pm-1']),
      );
      expect(notifRecipients).not.toContain('lead-2');
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            triggerType: 'BLOCKER_DELETED_BY_REPORTER',
            message: expect.stringContaining('Kategori Alasan Hapus: Alasan Lainnya'),
          }),
        }),
      );
    });

    it('rejects edit and delete for non-reporter (403), settled tickets (409), and short delete reason (400)', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-guard-1',
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.TASK,
        status: BlockerStatus.ACKNOWLEDGED,
        description: '[Kendala Valid] Deskripsi cukup panjang',
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'owner-1',
      });

      // Non-reporter -> 403
      await expect(
        service.updateBlocker('other-user', 'blk-guard-1', {
          type: BlockerType.TECHNICAL,
          severity: BlockerSeverity.HIGH,
          impact: BlockerImpact.TASK,
          description: '[Update Tidak Sah] Deskripsi baru valid',
        }),
      ).rejects.toThrowError(AppException);

      await expect(
        service.deleteBlocker('other-user', 'blk-guard-1', {
          reasonCategory: 'WRONG_INPUT_OR_DUPLICATE',
          reason: 'Alasan cukup panjang untuk hapus tiket.',
        }),
      ).rejects.toThrowError(AppException);

      // Non-OTHER category deletes cleanly without requiring text reason
      mockPrisma.blockerTicket.delete.mockResolvedValue({ id: 'blk-guard-1' });
      const presetDeleteRes = await service.deleteBlocker('emp-1', 'blk-guard-1', {
        reasonCategory: 'WRONG_INPUT_OR_DUPLICATE',
      });
      expect(presetDeleteRes).toEqual({ deleted: true, id: 'blk-guard-1' });
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            triggerType: 'BLOCKER_DELETED_BY_REPORTER',
            message: expect.stringContaining('Kategori Alasan Hapus: Salah Input / Tiket Duplikat'),
          }),
        }),
      );
      const presetMsg = mockPrisma.notification.create.mock.calls[0][0].data.message;
      expect(presetMsg).not.toContain('Detail Alasan Penghapusan:');

      // Delete reason < 10 chars when OTHER -> 400
      await expect(
        service.deleteBlocker('emp-1', 'blk-guard-1', {
          reasonCategory: 'OTHER',
          reason: 'Pendek',
        }),
      ).rejects.toThrowError(AppException);

      // Settled ticket (RESOLVED / ACCEPTED_RISK / CLOSED) -> 409
      for (const settledStatus of [
        BlockerStatus.RESOLVED,
        BlockerStatus.ACCEPTED_RISK,
        BlockerStatus.CLOSED,
      ]) {
        mockPrisma.blockerTicket.findUnique.mockResolvedValue({
          id: 'blk-settled',
          status: settledStatus,
          raisedByUserId: 'emp-1',
        });

        await expect(
          service.updateBlocker('emp-1', 'blk-settled', {
            type: BlockerType.TECHNICAL,
            severity: BlockerSeverity.HIGH,
            impact: BlockerImpact.TASK,
            description: '[Update Terlambat] Deskripsi baru valid',
          }),
        ).rejects.toThrowError(AppException);

        await expect(
          service.deleteBlocker('emp-1', 'blk-settled', {
            reasonCategory: 'NO_LONGER_RELEVANT',
            reason: 'Alasan penghapusan lebih dari sepuluh karakter.',
          }),
        ).rejects.toThrowError(AppException);
      }
    });

    it('restricts blocker queue, escalation aging radar, and support actions by organizational, project, and cross-functional scope', async () => {
      const engProjectTicket = {
        id: 'blk-wp-core',
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.CRITICAL,
        impact: BlockerImpact.PROJECT,
        status: BlockerStatus.OPEN,
        description: '[Deadlock WP-CORE] Deadlock transaksi mingguan',
        raisedByUserId: 'emp-adit',
        assignedOwnerId: 'lead-bambang',
        projectCodeReference: 'WP-CORE',
        raisedAt: new Date('2026-11-17T05:00:00.000Z'),
        targetResolutionAt: new Date('2026-11-17T07:00:00.000Z'),
        raisedBy: { id: 'emp-adit', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
        assignedOwner: { id: 'lead-bambang', fullName: 'Bambang Pratama', email: 'lead.tech@dutamedia.com' },
        supportContributions: [],
      };
      const infraTicket = {
        id: 'blk-infra-1',
        type: BlockerType.INFRA,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.PRODUCTION,
        status: BlockerStatus.ACKNOWLEDGED,
        description: '[Staging Down] Node staging tidak merespons',
        raisedByUserId: 'emp-adit',
        assignedOwnerId: 'head-ops',
        projectCodeReference: null,
        raisedAt: new Date('2026-11-17T04:00:00.000Z'),
        targetResolutionAt: new Date('2026-11-17T08:00:00.000Z'),
        raisedBy: { id: 'emp-adit', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
        assignedOwner: { id: 'head-ops', fullName: 'Gunawan Setiawan', email: 'head.ops@dutamedia.com' },
        supportContributions: [],
      };

      const sensitiveFinanceTicket = {
        id: 'blk-fin-sens',
        type: BlockerType.FINANCE,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.FINANCIAL,
        status: BlockerStatus.OPEN,
        description: '[Tagihan Vendor] Pencairan invoice server tertahan',
        raisedByUserId: 'pm-dimas',
        assignedOwnerId: 'head-fin',
        projectCodeReference: 'PRJ-PORTAL',
        raisedAt: new Date('2026-11-17T03:00:00.000Z'),
        targetResolutionAt: new Date('2026-11-17T07:00:00.000Z'),
        raisedBy: { id: 'pm-dimas', fullName: 'Dimas PM', email: 'pm@dutamedia.com' },
        assignedOwner: { id: 'head-fin', fullName: 'Rina Finance', email: 'finance@dutamedia.com' },
        supportContributions: [],
      };

      mockPrisma.organizationalAssignment = {
        findMany: vi.fn().mockResolvedValue([
          { userId: 'emp-adit', role: 'EMPLOYEE', function: 'Engineering', directManagerId: 'lead-bambang' },
          { userId: 'emp-qa', role: 'EMPLOYEE', function: 'Quality', directManagerId: 'head-dharma' },
          { userId: 'lead-bambang', role: 'SUPERVISOR', function: 'Engineering', directManagerId: 'head-arif' },
          { userId: 'head-arif', role: 'HEAD', function: 'Engineering', directManagerId: 'ceo-hendra' },
          { userId: 'ceo-hendra', role: 'CEO_MANAGEMENT', function: 'Management', directManagerId: null },
          { userId: 'head-lukman', role: 'HEAD', function: 'SalesPresales', directManagerId: 'ceo-hendra' },
          { userId: 'pm-dimas', role: 'PROJECT_MANAGER', function: 'Delivery', directManagerId: 'head-dharma' },
          { userId: 'head-dharma', role: 'HEAD', function: 'Delivery', directManagerId: 'ceo-hendra' },
          { userId: 'head-ops', role: 'HEAD', function: 'OperationsInfrastructure', directManagerId: 'ceo-hendra' },
          { userId: 'head-fin', role: 'HEAD', function: 'Finance', directManagerId: 'ceo-hendra' },
        ]),
      };
      mockPrisma.projectAuthorityMapping = {
        findMany: vi.fn().mockResolvedValue([
          {
            projectCode: 'WP-CORE',
            projectManagerId: 'lead-bambang',
            escalationReviewerId: 'head-arif',
            involvedFunction: 'Engineering',
          },
          {
            projectCode: 'PRJ-PORTAL',
            projectManagerId: 'pm-dimas',
            escalationReviewerId: 'head-dharma',
            involvedFunction: 'Delivery',
          },
        ]),
      };
      mockPrisma.temporaryReviewerAssignment = {
        findMany: vi.fn().mockResolvedValue([]),
      };
      mockPrisma.blockerTicket.findMany.mockResolvedValue([
        engProjectTicket,
        infraTicket,
        sensitiveFinanceTicket,
      ]);

      // Butir 2.1 (COLLABORATION_QUEUE): Tiket Non-Sensitif (TECHNICAL & INFRA) terbuka lintas tim termasuk EMPLOYEE,
      // sedangkan tiket Sensitif (FINANCE) tersembunyi dari pihak luar cakupan (emp-qa, head-lukman, head-ops, head-arif).
      expect((await service.getBlockerQueue({}, 'emp-qa')).map((t: any) => t.id)).toEqual([
        'blk-wp-core',
        'blk-infra-1',
      ]);
      expect((await service.getBlockerQueue({}, 'head-lukman')).map((t: any) => t.id)).toEqual([
        'blk-wp-core',
        'blk-infra-1',
      ]);
      expect((await service.getBlockerQueue({}, 'head-ops')).map((t: any) => t.id)).toEqual([
        'blk-wp-core',
        'blk-infra-1',
      ]);

      // Pelapor/PM PRJ-PORTAL (pm-dimas), Head Delivery (head-dharma), Head Finance (head-fin), & CEO melihat tiket FINANCE juga
      expect((await service.getBlockerQueue({}, 'pm-dimas')).map((t: any) => t.id)).toEqual([
        'blk-wp-core',
        'blk-infra-1',
        'blk-fin-sens',
      ]);
      expect((await service.getBlockerQueue({}, 'head-dharma')).map((t: any) => t.id)).toEqual([
        'blk-wp-core',
        'blk-infra-1',
        'blk-fin-sens',
      ]);
      expect((await service.getBlockerQueue({}, 'ceo-hendra')).map((t: any) => t.id)).toEqual([
        'blk-wp-core',
        'blk-infra-1',
        'blk-fin-sens',
      ]);

      // Radar penuaan /blockers/aging tetap memakai STRICT_MANAGEMENT_AGING untuk SEMUA kategori
      const salesAging = await service.getEscalationAgingMetrics('head-lukman');
      expect(salesAging.summary.totalOpen).toBe(0);
      expect(salesAging.blockers).toEqual([]);

      const opsAging = await service.getEscalationAgingMetrics('head-ops');
      expect(opsAging.summary.totalOpen).toBe(1);
      expect(opsAging.blockers[0].id).toBe('blk-infra-1');

      // Aksi Beri Bantuan pada tiket SENSITIF (FINANCE) oleh pihak luar cakupan (emp-qa / head-lukman) ditolak 403
      mockPrisma.blockerTicket.findUnique.mockResolvedValue(sensitiveFinanceTicket);
      await expect(
        service.addSupportContribution(
          'emp-qa',
          'blk-fin-sens',
          'Mencoba intervensi tiket sensitif keuangan tanpa wewenang',
          'Catatan tidak sah',
        ),
      ).rejects.toThrowError(AppException);
      await expect(
        service.addSupportContribution(
          'head-lukman',
          'blk-fin-sens',
          'Mencoba intervensi tiket sensitif keuangan lintas divisi',
          'Catatan tidak sah',
        ),
      ).rejects.toThrowError(AppException);

      // Sebaliknya, calon PIC tujuan pada pendingPicTransfer (Tahap 1 #4) tetap diizinkan melihat tiket Sensitif
      const legalTransferTicket = {
        ...sensitiveFinanceTicket,
        id: 'blk-legal-xfer',
        type: BlockerType.LEGAL,
        projectCodeReference: null,
        raisedByUserId: 'head-fin',
        assignedOwnerId: 'head-dharma',
        supportContributions: [
          {
            supporterUserId: 'head-dharma',
            actionTaken: '[PIC_TRANSFER_REQUEST:emp-qa:Nadia QA] Usulan pengalihan PIC',
          },
        ],
      };
      mockPrisma.blockerTicket.findMany.mockResolvedValueOnce([legalTransferTicket]);
      expect((await service.getBlockerQueue({}, 'emp-qa')).map((t: any) => t.id)).toEqual([
        'blk-legal-xfer',
      ]);
    });
  });

  describe('Tahap 3: 16 Kategori, Multi-Dampak (1-3), Penanggung Jawab Kategori (DEC-017) & CROSS_TEAM', () => {
    it('validates multi-impact (accepts 1-3 unique impacts & single-impact fallback; rejects empty, >3, or duplicates)', async () => {
      mockPrisma.blockerTicket.create.mockImplementation(async ({ data }: any) => ({
        id: 'blk-multi-1',
        ...data,
        raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
        assignedOwner: { id: 'owner-1', fullName: 'Budi Lead', email: 'lead@dutamedia.com' },
      }));

      // 1-3 dampak unik diterima
      const resMulti = await service.raiseBlocker('emp-1', {
        type: BlockerType.NETWORK,
        severity: BlockerSeverity.HIGH,
        impacts: [BlockerImpact.TASK, BlockerImpact.COMPANY_OPS, BlockerImpact.TEAM],
        description: '[WiFi Putus] Koneksi kantor lantai 2 mati total',
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
        assignedOwnerId: 'owner-1',
      } as any);
      expect(resMulti.impact).toBe(BlockerImpact.TASK);
      expect(resMulti.impacts).toEqual([
        BlockerImpact.TASK,
        BlockerImpact.COMPANY_OPS,
        BlockerImpact.TEAM,
      ]);

      // Kompatibilitas mundur: impact tunggal otomatis mengisi impacts array
      const resLegacy = await service.raiseBlocker('emp-1', {
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.MILESTONE,
        description: '[Query Lambat] Endpoint laporan butuh optimasi index',
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
        assignedOwnerId: 'owner-1',
      } as any);
      expect(resLegacy.impact).toBe(BlockerImpact.MILESTONE);
      expect(resLegacy.impacts).toEqual([BlockerImpact.MILESTONE]);

      // Array kosong ditolak 400
      await expect(
        service.raiseBlocker('emp-1', {
          type: BlockerType.TECHNICAL,
          severity: BlockerSeverity.HIGH,
          impacts: [],
          description: '[Dampak Kosong] Deskripsi kendala valid minimal 10 karakter',
          ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
          assignedOwnerId: 'owner-1',
        } as any),
      ).rejects.toThrowError(AppException);

      // Lebih dari 3 dampak ditolak 400
      await expect(
        service.raiseBlocker('emp-1', {
          type: BlockerType.TECHNICAL,
          severity: BlockerSeverity.HIGH,
          impacts: [
            BlockerImpact.TASK,
            BlockerImpact.TEAM,
            BlockerImpact.MILESTONE,
            BlockerImpact.PROJECT,
          ],
          description: '[Dampak > 3] Deskripsi kendala valid minimal 10 karakter',
          ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
          assignedOwnerId: 'owner-1',
        } as any),
      ).rejects.toThrowError(AppException);

      // Duplikat dampak ditolak 400
      await expect(
        service.raiseBlocker('emp-1', {
          type: BlockerType.TECHNICAL,
          severity: BlockerSeverity.HIGH,
          impacts: [BlockerImpact.TASK, BlockerImpact.TASK],
          description: '[Dampak Duplikat] Deskripsi kendala valid minimal 10 karakter',
          ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
          assignedOwnerId: 'owner-1',
        } as any),
      ).rejects.toThrowError(AppException);
    });

    it('requires waitingForFunction on CROSS_TEAM when non-project and no explicit owner; routes to target division HEAD', async () => {
      await expect(
        service.raiseBlocker('emp-adit', {
          type: BlockerType.CROSS_TEAM,
          severity: BlockerSeverity.MEDIUM,
          impacts: [BlockerImpact.TASK],
          description: '[Menunggu Review QA] Fitur navigasi siap diuji QA',
          ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
        } as any),
      ).rejects.toThrowError(AppException);

      mockPrisma.temporaryReviewerAssignment = { findMany: vi.fn().mockResolvedValue([]) };
      mockPrisma.organizationalAssignment = {
        findMany: vi.fn().mockResolvedValue([
          { userId: 'head-dharma', role: 'HEAD', directManagerId: 'ceo-hendra' },
        ]),
      };
      mockPrisma.leaveRequest = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.user.findFirst = vi.fn().mockResolvedValue({
        id: 'head-dharma',
        fullName: 'Dharma Putra',
        orgAssignments: [{ jobTitle: 'Head of Delivery' }],
      });

      const suggestion = await service.resolveSuggestedOwner('emp-adit', {
        type: BlockerType.CROSS_TEAM,
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
        waitingForFunction: CanonicalFunction.Delivery,
      });
      expect(suggestion.owner?.id).toBe('head-dharma');
      expect(suggestion.reason).toBe('DIVISION_HEAD');
    });

    it('routes 16 blocker categories accurately using BlockerCategoryOwner, project authority, CROSS_TEAM, and fallback rules (DEC-017)', async () => {
      const categoryOwnersByType: Record<string, string> = {
        TECHNICAL: 'lead-bambang',
        INFRA: 'staff-reza',
        HOSTING_DOMAIN: 'staff-gilang',
        ACCESS_SECURITY: 'staff-taufik',
        NETWORK: 'staff-reza',
        WORK_DEVICE: 'staff-taufik',
        OFFICE_FACILITY: 'staff-eko',
        FINANCE: 'staff-intan',
        CLIENT: 'staff-bayu',
      };
      const usersDirectory: Record<string, { fullName: string; jobTitle: string }> = {
        'lead-bambang': { fullName: 'Bambang Pratama', jobTitle: 'Technical Lead 1' },
        'staff-reza': { fullName: 'Reza Mahendra', jobTitle: 'Network & Infrastructure Engineer' },
        'staff-gilang': { fullName: 'Gilang Ramadhan', jobTitle: 'IT Systems & Cloud Specialist' },
        'staff-taufik': { fullName: 'Taufik Hidayat', jobTitle: 'IT Technical Support' },
        'staff-eko': { fullName: 'Eko Prasetyo', jobTitle: 'General Affairs (GA) Officer' },
        'staff-intan': { fullName: 'Intan Permata', jobTitle: 'Finance & Invoicing Staff' },
        'staff-bayu': { fullName: 'Bayu Santoso', jobTitle: 'Business Development Executive' },
        'head-arif': { fullName: 'Arif Budiman', jobTitle: 'Head of Engineering' },
        'head-dewi': { fullName: 'Dewi Lestari', jobTitle: 'HRGA & Corporate Legal Administration' },
        'head-dharma': { fullName: 'Dharma Putra', jobTitle: 'Head of Delivery' },
        'pm-dimas': { fullName: 'Dimas Prakoso', jobTitle: 'Project Manager 1' },
      };

      mockPrisma.blockerCategoryOwner = {
        findFirst: vi.fn().mockImplementation(async ({ where }: any) => {
          const ownerId = categoryOwnersByType[where?.blockerType];
          return ownerId ? { blockerType: where.blockerType, ownerUserId: ownerId } : null;
        }),
      };
      mockPrisma.projectAuthorityMapping = {
        findFirst: vi.fn().mockResolvedValue({
          projectCode: 'PRJ-PORTAL',
          projectManagerId: 'pm-dimas',
          escalationReviewerId: 'head-dharma',
          involvedFunction: CanonicalFunction.Delivery,
        }),
      };
      mockPrisma.temporaryReviewerAssignment = { findMany: vi.fn().mockResolvedValue([]) };
      mockPrisma.leaveRequest = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.organizationalAssignment = {
        findFirst: vi.fn().mockResolvedValue({
          userId: 'emp-adit',
          role: 'EMPLOYEE',
          function: CanonicalFunction.Engineering,
          directManagerId: 'head-arif',
        }),
        findMany: vi.fn().mockImplementation(async ({ where }: any) => {
          if (where?.function === CanonicalFunction.HRGA) {
            return [{ userId: 'head-dewi', role: 'HRGA', directManagerId: 'ceo-hendra' }];
          }
          if (where?.function === CanonicalFunction.Delivery) {
            return [{ userId: 'head-dharma', role: 'HEAD', directManagerId: 'ceo-hendra' }];
          }
          return [];
        }),
      };
      mockPrisma.user.findFirst = vi.fn().mockImplementation(async ({ where }: any) => {
        const entry = usersDirectory[where?.id];
        return entry
          ? { id: where.id, fullName: entry.fullName, orgAssignments: [{ jobTitle: entry.jobTitle }] }
          : null;
      });

      const cases: Array<{
        type: BlockerType;
        ownerNeededType: AuthorityContext;
        projectCode?: string;
        waitingForFunction?: CanonicalFunction;
        expectedOwnerId: string;
      }> = [
        { type: BlockerType.TECHNICAL, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'lead-bambang' },
        { type: BlockerType.INFRA, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'staff-reza' },
        { type: BlockerType.HOSTING_DOMAIN, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'staff-gilang' },
        { type: BlockerType.ACCESS_SECURITY, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'staff-taufik' },
        { type: BlockerType.NETWORK, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'staff-reza' },
        { type: BlockerType.WORK_DEVICE, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'staff-taufik' },
        { type: BlockerType.OFFICE_FACILITY, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'staff-eko' },
        { type: BlockerType.REQUIREMENT, ownerNeededType: AuthorityContext.PROJECT_AUTHORITY, projectCode: 'PRJ-PORTAL', expectedOwnerId: 'pm-dimas' },
        { type: BlockerType.APPROVAL, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'head-arif' },
        { type: BlockerType.CROSS_TEAM, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, waitingForFunction: CanonicalFunction.Delivery, expectedOwnerId: 'head-dharma' },
        { type: BlockerType.RESOURCE, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'head-arif' },
        { type: BlockerType.CLIENT, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'staff-bayu' },
        { type: BlockerType.VENDOR, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'head-arif' },
        { type: BlockerType.FINANCE, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'staff-intan' },
        { type: BlockerType.LEGAL, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'head-dewi' },
        { type: BlockerType.OTHER, ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY, expectedOwnerId: 'head-arif' },
      ];

      expect(cases).toHaveLength(16);
      for (const tc of cases) {
        const res = await service.resolveSuggestedOwner('emp-adit', {
          type: tc.type,
          ownerNeededType: tc.ownerNeededType,
          projectCode: tc.projectCode,
          waitingForFunction: tc.waitingForFunction,
        });
        expect(res.owner?.id, `Kategori ${tc.type}`).toBe(tc.expectedOwnerId);
      }
    });

    it('escalates upward to Category Owner manager when Category Owner is on APPROVED leave or IS the reporter (DEC-014 & DEC-017)', async () => {
      mockPrisma.blockerCategoryOwner = {
        findFirst: vi.fn().mockResolvedValue({
          blockerType: BlockerType.NETWORK,
          ownerUserId: 'staff-reza',
        }),
      };
      mockPrisma.temporaryReviewerAssignment = { findMany: vi.fn().mockResolvedValue([]) };
      mockPrisma.organizationalAssignment = {
        findFirst: vi.fn().mockImplementation(async ({ where }: any) => {
          if (where?.userId === 'staff-reza') {
            return {
              userId: 'staff-reza',
              role: 'EMPLOYEE',
              function: CanonicalFunction.OperationsInfrastructure,
              directManagerId: 'head-gunawan',
            };
          }
          if (where?.userId === 'head-gunawan') {
            return {
              userId: 'head-gunawan',
              role: 'HEAD',
              function: CanonicalFunction.OperationsInfrastructure,
              directManagerId: 'ceo-hendra',
            };
          }
          return null;
        }),
      };
      mockPrisma.user.findFirst = vi.fn().mockImplementation(async ({ where }: any) => {
        if (where?.id === 'head-gunawan') {
          return {
            id: 'head-gunawan',
            fullName: 'Gunawan Setiawan',
            orgAssignments: [{ jobTitle: 'Head of Operations & Infrastructure' }],
          };
        }
        return null;
      });

      // Kasus 1: Reza sedang cuti resmi -> naik ke Pak Gunawan (bukan ke rekan Operations)
      mockPrisma.leaveRequest = {
        findFirst: vi.fn().mockImplementation(async ({ where }: any) => {
          if (where?.userId === 'staff-reza') {
            return { id: 'lv-fk', status: 'APPROVED' };
          }
          return null;
        }),
      };
      const resOnLeave = await service.resolveSuggestedOwner('emp-adit', {
        type: BlockerType.NETWORK,
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      });
      expect(resOnLeave.owner?.id).toBe('head-gunawan');
      expect(resOnLeave.reason).toBe('CATEGORY_OWNER');
      expect(resOnLeave.routingNote).toContain('cuti resmi');
      expect(resOnLeave.routingNote).toContain('atasan langsung');

      // Kasus 1B: Reza TIDAK sedang cuti tetapi akunnya belum aktif (INVITED/INACTIVE) -> pesan jujur "belum aktif atau tidak tersedia"
      mockPrisma.leaveRequest.findFirst.mockResolvedValue(null);
      const resNotActive = await service.resolveSuggestedOwner('emp-adit', {
        type: BlockerType.NETWORK,
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      });
      expect(resNotActive.owner?.id).toBe('head-gunawan');
      expect(resNotActive.reason).toBe('CATEGORY_OWNER');
      expect(resNotActive.routingNote).toContain('belum aktif atau tidak tersedia');
      expect(resNotActive.routingNote).not.toContain('cuti resmi');

      // Kasus 2: Pelapor adalah Reza sendiri -> langsung naik ke atasannya (Pak Gunawan), tidak ke dirinya sendiri
      mockPrisma.leaveRequest.findFirst.mockResolvedValue(null);
      const resSelf = await service.resolveSuggestedOwner('staff-reza', {
        type: BlockerType.NETWORK,
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      });
      expect(resSelf.owner?.id).toBe('head-gunawan');
      expect(resSelf.reason).toBe('DIRECT_MANAGER');
    });

    it('includes full category label and all impacts in BLOCKER_RAISED, BLOCKER_CRITICAL_ESCALATION, UPDATE, and DELETE notifications', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: 'staff-reza', fullName: 'Reza Mahendra' });
      mockPrisma.organizationalAssignment = {
        findFirst: vi.fn().mockResolvedValue({
          userId: 'staff-reza',
          role: 'EMPLOYEE',
          function: CanonicalFunction.OperationsInfrastructure,
          directManagerId: 'head-gunawan',
        }),
        findMany: vi.fn().mockResolvedValue([{ userId: 'head-gunawan' }]),
      };
      mockPrisma.leaveRequest = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.blockerTicket.create.mockResolvedValue({
        id: 'blk-notif-full',
        type: BlockerType.NETWORK,
        severity: BlockerSeverity.CRITICAL,
        impact: BlockerImpact.COMPANY_OPS,
        impacts: [BlockerImpact.COMPANY_OPS, BlockerImpact.TEAM],
        status: BlockerStatus.OPEN,
        description: '[Internet Mati Total] Seluruh jaringan lantai 2 terputus',
        raisedBy: { id: 'emp-adit', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
        assignedOwner: { id: 'staff-reza', fullName: 'Reza Mahendra', email: 'network.infra@dutamedia.com' },
      });

      await service.raiseBlocker('emp-adit', {
        type: BlockerType.NETWORK,
        severity: BlockerSeverity.CRITICAL,
        impacts: [BlockerImpact.COMPANY_OPS, BlockerImpact.TEAM],
        description: '[Internet Mati Total] Seluruh jaringan lantai 2 terputus',
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
        assignedOwnerId: 'staff-reza',
      } as any);

      expect(mockPrisma.notification.create).toHaveBeenCalledTimes(2);
      const raisedMsg = mockPrisma.notification.create.mock.calls[0][0].data.message;
      const critMsg = mockPrisma.notification.create.mock.calls[1][0].data.message;
      for (const msg of [raisedMsg, critMsg]) {
        expect(msg).toContain('Kategori Kendala: Jaringan & Koneksi');
        expect(msg).not.toContain('(NETWORK)');
        expect(msg).toContain('Operasional Kantor');
        expect(msg).toContain('Satu Tim / Divisi');
        expect(msg).not.toContain('[COMPANY_OPS]');
        expect(msg).not.toContain('[TEAM]');
      }

      // Update & Delete notification formatting
      mockPrisma.notification.create.mockClear();
      mockPrisma.auditLog = { create: vi.fn() };
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-notif-full',
        type: BlockerType.NETWORK,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.TASK,
        impacts: [BlockerImpact.TASK, BlockerImpact.COMPANY_OPS],
        status: BlockerStatus.OPEN,
        description: '[Internet Lambat] Koneksi tidak stabil',
        raisedByUserId: 'emp-adit',
        assignedOwnerId: 'staff-reza',
        raisedAt: new Date('2026-11-18T01:00:00.000Z'),
        raisedBy: { id: 'emp-adit', fullName: 'Aditya Nugroho' },
        assignedOwner: { id: 'staff-reza', fullName: 'Reza Mahendra' },
        supportContributions: [],
      });
      mockPrisma.blockerTicket.update.mockResolvedValue({
        id: 'blk-notif-full',
        type: BlockerType.OFFICE_FACILITY,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.COMPANY_OPS,
        impacts: [BlockerImpact.COMPANY_OPS, BlockerImpact.MILESTONE],
        status: BlockerStatus.OPEN,
        description: '[Listrik Lantai 2 Padam] Panel listrik ruang kerja turun',
        raisedBy: { id: 'emp-adit', fullName: 'Aditya Nugroho' },
        assignedOwner: { id: 'staff-reza', fullName: 'Reza Mahendra' },
      });

      await service.updateBlocker('emp-adit', 'blk-notif-full', {
        type: BlockerType.OFFICE_FACILITY,
        severity: BlockerSeverity.HIGH,
        impacts: [BlockerImpact.COMPANY_OPS, BlockerImpact.MILESTONE],
        description: '[Listrik Lantai 2 Padam] Panel listrik ruang kerja turun',
      });
      const updateMsg = mockPrisma.notification.create.mock.calls[0][0].data.message;
      expect(updateMsg).toContain('Kategori Kendala: Fasilitas & Sarana Kantor');
      expect(updateMsg).not.toContain('(OFFICE_FACILITY)');
      expect(updateMsg).toContain('Operasional Kantor');
      expect(updateMsg).toContain('Target & Tenggat Waktu');
      expect(updateMsg).not.toContain('[MILESTONE]');

      mockPrisma.notification.create.mockClear();
      mockPrisma.blockerTicket.delete.mockResolvedValue({ id: 'blk-notif-full' });
      await service.deleteBlocker('emp-adit', 'blk-notif-full', {
        reasonCategory: 'SELF_RESOLVED',
      });
      const deleteMsg = mockPrisma.notification.create.mock.calls[0][0].data.message;
      expect(deleteMsg).toContain('Kategori Kendala: Jaringan & Koneksi');
      expect(deleteMsg).not.toContain('(NETWORK)');
      expect(deleteMsg).toContain('Tugas Pribadi');
      expect(deleteMsg).toContain('Operasional Kantor');
    });

    it('reroutes assignedOwnerId on OPEN ticket when category changes in updateBlocker, and keeps PIC when already ACKNOWLEDGED', async () => {
      mockPrisma.auditLog = { create: vi.fn() };
      mockPrisma.blockerCategoryOwner = {
        findFirst: vi.fn().mockResolvedValue({
          blockerType: BlockerType.NETWORK,
          ownerUserId: 'staff-reza',
        }),
      };
      mockPrisma.temporaryReviewerAssignment = { findMany: vi.fn().mockResolvedValue([]) };
      mockPrisma.leaveRequest = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.organizationalAssignment = {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
      };
      mockPrisma.user.findFirst = vi.fn().mockResolvedValue({
        id: 'staff-reza',
        fullName: 'Reza Mahendra',
        orgAssignments: [{ jobTitle: 'Network & Infrastructure Engineer' }],
      });

      // Kasus 1: Status masih OPEN dan kategori diubah dari TECHNICAL -> NETWORK => pindah ke staff-reza
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-reroute-open',
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.TASK,
        impacts: [BlockerImpact.TASK],
        status: BlockerStatus.OPEN,
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
        description: '[Kendala Jaringan] Salah pilih kategori sebelumnya',
        raisedByUserId: 'emp-adit',
        assignedOwnerId: 'lead-bambang',
        raisedAt: new Date('2026-11-18T01:00:00.000Z'),
        raisedBy: { id: 'emp-adit', fullName: 'Aditya Nugroho' },
        assignedOwner: { id: 'lead-bambang', fullName: 'Bambang Pratama' },
        supportContributions: [],
      });
      mockPrisma.blockerTicket.update.mockResolvedValue({
        id: 'blk-reroute-open',
        type: BlockerType.NETWORK,
        assignedOwnerId: 'staff-reza',
        raisedBy: { id: 'emp-adit', fullName: 'Aditya Nugroho' },
        assignedOwner: { id: 'staff-reza', fullName: 'Reza Mahendra' },
      });

      await service.updateBlocker('emp-adit', 'blk-reroute-open', {
        type: BlockerType.NETWORK,
        severity: BlockerSeverity.HIGH,
        impacts: [BlockerImpact.TASK, BlockerImpact.COMPANY_OPS],
        description: '[Kendala Jaringan] Ternyata kabel LAN kantor putus',
      });

      expect(mockPrisma.blockerTicket.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: BlockerType.NETWORK,
            assignedOwnerId: 'staff-reza',
          }),
        }),
      );
      const recipientsOpen = mockPrisma.notification.create.mock.calls.map(
        (c: any) => c[0].data.recipientUserId,
      );
      expect(recipientsOpen).toEqual(
        expect.arrayContaining(['staff-reza', 'lead-bambang']),
      );

      // Kasus 2: Status sudah ACKNOWLEDGED => PIC tidak berpindah meski kategori diedit
      mockPrisma.notification.create.mockClear();
      mockPrisma.blockerTicket.update.mockClear();
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-keep-ack',
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.TASK,
        impacts: [BlockerImpact.TASK],
        status: BlockerStatus.ACKNOWLEDGED,
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
        description: '[Sudah Ditangani] Sedang dicek Mas Bambang',
        raisedByUserId: 'emp-adit',
        assignedOwnerId: 'lead-bambang',
        raisedAt: new Date('2026-11-18T01:00:00.000Z'),
        raisedBy: { id: 'emp-adit', fullName: 'Aditya Nugroho' },
        assignedOwner: { id: 'lead-bambang', fullName: 'Bambang Pratama' },
        supportContributions: [],
      });
      mockPrisma.blockerTicket.update.mockResolvedValue({
        id: 'blk-keep-ack',
        type: BlockerType.NETWORK,
        assignedOwnerId: 'lead-bambang',
        raisedBy: { id: 'emp-adit', fullName: 'Aditya Nugroho' },
        assignedOwner: { id: 'lead-bambang', fullName: 'Bambang Pratama' },
      });

      await service.updateBlocker('emp-adit', 'blk-keep-ack', {
        type: BlockerType.NETWORK,
        severity: BlockerSeverity.HIGH,
        impacts: [BlockerImpact.TASK],
        description: '[Sudah Ditangani] Diperbarui kategorinya tetapi PIC tetap',
      });

      expect(mockPrisma.blockerTicket.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: BlockerType.NETWORK,
            assignedOwnerId: 'lead-bambang',
          }),
        }),
      );
    });
  });

  describe('Audit #9: Filter status Sedang Ditangani & validasi server tindakan bantuan', () => {
    it('includes both ACKNOWLEDGED and IN_PROGRESS when getBlockerQueue filters by status=ACKNOWLEDGED', async () => {
      mockPrisma.blockerTicket.findMany.mockResolvedValue([]);

      await service.getBlockerQueue({ status: BlockerStatus.ACKNOWLEDGED });

      expect(mockPrisma.blockerTicket.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: { in: [BlockerStatus.ACKNOWLEDGED, BlockerStatus.IN_PROGRESS] },
          }),
        }),
      );
    });

    it('rejects addSupportContribution when actionTaken is shorter than 5 trimmed characters (400 VALIDATION_FAILED)', async () => {
      mockPrisma.supportContribution = { create: vi.fn() };

      await expect(
        service.addSupportContribution('usr-2', 'blk-1', 'Cek', 'Catatan'),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
      });

      await expect(
        service.addSupportContribution('usr-2', 'blk-1', '   ', 'Catatan'),
      ).rejects.toThrowError(/minimal 5 karakter/i);

      expect(mockPrisma.supportContribution.create).not.toHaveBeenCalled();
    });

    it('rejects manual assignedOwnerId when the selected owner is on approved leave today (422)', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'emp-gilang',
        fullName: 'Gilang Ramadhan',
      });
      mockPrisma.organizationalAssignment = {
        findFirst: vi.fn().mockResolvedValue({ employmentStatus: 'PERMANENT' }),
      };
      mockPrisma.leaveRequest = {
        findFirst: vi.fn().mockResolvedValue({
          id: 'lv-gilang',
          userId: 'emp-gilang',
          status: 'APPROVED',
        }),
      };

      let caughtError: any = null;
      try {
        await service.raiseBlocker('usr-raka', {
          type: BlockerType.HOSTING_DOMAIN,
          severity: BlockerSeverity.HIGH,
          impacts: [BlockerImpact.TASK],
          description: 'SSL staging belum diperbarui sejak pagi',
          ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
          assignedOwnerId: 'emp-gilang',
        } as any);
      } catch (err) {
        caughtError = err;
      }

      expect(caughtError).toBeInstanceOf(AppException);
      expect(caughtError.code).toBe(ErrorCode.VALIDATION_FAILED);
      expect(caughtError.getStatus()).toBe(422);
      expect(caughtError.message).toContain('sedang dalam masa cuti resmi hari ini');
      expect(mockPrisma.blockerTicket.create).not.toHaveBeenCalled();
    });

    it('menghitung Mode Jam Kerja vs Mode Darurat 24/7 saat raiseBlocker serta mengizinkan changeSlaClockMode oleh Head Divisi', async () => {
      // Jumat 27 Nov 2026 pukul 16:30 WIB (09:30 UTC)
      const friAfternoon = new Date('2026-11-27T09:30:00.000Z');
      mockClock.now.mockReturnValue(friAfternoon);
      mockPrisma.companyHoliday = { findMany: vi.fn().mockResolvedValue([]) };
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'head-eng',
        fullName: 'Arif Budiman',
        email: 'head.eng@dutamedia.com',
        status: 'ACTIVE',
      });
      mockPrisma.organizationalAssignment = {
        findFirst: vi.fn().mockResolvedValue({ employmentStatus: 'PERMANENT', role: 'HEAD' }),
      };

      // 1) CRITICAL non-PRODUCTION -> default BUSINESS_HOURS (Jumat 16:30 + 2 jam = Senin 10:30 WIB / 03:30 UTC)
      mockPrisma.blockerTicket.create.mockImplementationOnce(async ({ data }: any) => ({
        id: 'blk-biz-crit',
        ...data,
        raisedBy: { id: 'usr-1', fullName: 'Aditya' },
        assignedOwner: { id: 'head-eng', fullName: 'Arif Budiman' },
      }));

      const bizCrit = await service.raiseBlocker('usr-1', {
        type: BlockerType.APPROVAL,
        severity: BlockerSeverity.CRITICAL,
        impacts: [BlockerImpact.TASK],
        description: 'Menunggu persetujuan dokumen pengadaan kantor',
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
        assignedOwnerId: 'head-eng',
      });
      expect(bizCrit.slaClockMode).toBe(SlaClockMode.BUSINESS_HOURS);
      expect(new Date(bizCrit.targetResolutionAt!).toISOString()).toBe('2026-11-30T03:30:00.000Z');

      // 2) CRITICAL + PRODUCTION -> otomatis EMERGENCY_24_7 (Jumat 16:30 + 2 jam = Jumat 18:30 WIB / 11:30 UTC)
      mockPrisma.blockerTicket.create.mockImplementationOnce(async ({ data }: any) => ({
        id: 'blk-emg-crit',
        ...data,
        raisedBy: { id: 'usr-1', fullName: 'Aditya' },
        assignedOwner: { id: 'head-eng', fullName: 'Arif Budiman' },
      }));

      const emgCrit = await service.raiseBlocker('usr-1', {
        type: BlockerType.INFRA,
        severity: BlockerSeverity.CRITICAL,
        impacts: [BlockerImpact.PRODUCTION],
        description: 'Server produksi utama down tidak bisa diakses klien',
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
        assignedOwnerId: 'head-eng',
      });
      expect(emgCrit.slaClockMode).toBe(SlaClockMode.EMERGENCY_24_7);
      expect(new Date(emgCrit.targetResolutionAt!).toISOString()).toBe('2026-11-27T11:30:00.000Z');

      // 3) Ubah mode BUSINESS_HOURS -> EMERGENCY_24_7 oleh HEAD wajib menyertakan alasan >= 10 karakter
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-biz-crit',
        status: BlockerStatus.OPEN,
        severity: BlockerSeverity.CRITICAL,
        slaClockMode: SlaClockMode.BUSINESS_HOURS,
        raisedAt: friAfternoon,
        targetResolutionAt: new Date('2026-11-30T03:30:00.000Z'),
        raisedByUserId: 'usr-1',
        assignedOwnerId: 'head-eng',
        description: '[Dokumen Mendesak] Harus dikirim malam ini ke klien',
        pauseLogs: [],
      });
      mockPrisma.blockerTicket.update.mockImplementationOnce(async ({ data }: any) => ({
        id: 'blk-biz-crit',
        raisedAt: friAfternoon,
        status: BlockerStatus.OPEN,
        severity: BlockerSeverity.CRITICAL,
        ...data,
      }));
      mockPrisma.supportContribution = { create: vi.fn().mockResolvedValue({ id: 'sc-mode' }) };

      const changed = await service.changeSlaClockMode('head-eng', 'blk-biz-crit', {
        slaClockMode: SlaClockMode.EMERGENCY_24_7,
        reason: 'Klien meminta dokumen harus ditandatangani malam ini juga',
      });
      expect(changed.slaClockMode).toBe(SlaClockMode.EMERGENCY_24_7);
      expect(new Date(changed.targetResolutionAt!).toISOString()).toBe('2026-11-27T11:30:00.000Z');
    });
  });

  describe('Perbaikan #4 — Alihkan PIC pada Tiket Blocker Aktif', () => {
    const baseTicket = {
      id: 'blk-xfer-1',
      status: BlockerStatus.IN_PROGRESS,
      severity: BlockerSeverity.HIGH,
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
      raisedAt: new Date('2026-11-27T02:00:00.000Z'),
      targetResolutionAt: new Date('2026-11-30T08:00:00.000Z'),
      raisedByUserId: 'emp-reporter',
      assignedOwnerId: 'head-eng',
      description: '[API Auth] Token kedaluwarsa lebih cepat',
      raisedBy: { id: 'emp-reporter', fullName: 'Siti Pelapor' },
      assignedOwner: { id: 'head-eng', fullName: 'Arif Budiman' },
      pauseLogs: [],
    };

    beforeEach(() => {
      mockClock.now.mockReturnValue(new Date('2026-11-27T04:00:00.000Z'));
      mockPrisma.companyHoliday = { findMany: vi.fn().mockResolvedValue([]) };
      mockPrisma.leaveRequest = { findFirst: vi.fn().mockResolvedValue(null) };
      mockPrisma.temporaryReviewerAssignment = { findMany: vi.fn().mockResolvedValue([]) };
      mockPrisma.supportContribution = {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn(),
        create: vi.fn().mockResolvedValue({ id: 'sc-xfer-1' }),
        update: vi.fn().mockResolvedValue({ id: 'sc-xfer-1' }),
      };
      mockPrisma.auditLog = { create: vi.fn().mockResolvedValue({ id: 'al-xfer' }) };
      mockPrisma.notification = { createMany: vi.fn().mockResolvedValue({ count: 2 }) };
      mockPrisma.organizationalAssignment = {
        findMany: vi.fn().mockResolvedValue([
          { userId: 'head-eng', role: CanonicalRole.HEAD, function: 'Engineering', directManagerId: 'ceo-1' },
          { userId: 'emp-sub', role: CanonicalRole.EMPLOYEE, function: 'Engineering', directManagerId: 'head-eng' },
          { userId: 'emp-ops', role: CanonicalRole.EMPLOYEE, function: 'Operations', directManagerId: 'head-ops' },
          { userId: 'emp-intern', role: CanonicalRole.EMPLOYEE, function: 'Engineering', directManagerId: 'head-eng' },
        ]),
        findFirst: vi.fn().mockImplementation(async ({ where }: any) => {
          if (where?.userId === 'emp-intern') {
            return { employmentStatus: 'INTERN', role: CanonicalRole.EMPLOYEE };
          }
          return { employmentStatus: 'PERMANENT', role: CanonicalRole.EMPLOYEE };
        }),
      };
    });

    it('mengalihkan PIC langsung tanpa persetujuan saat target adalah bawahan sendiri', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({ ...baseTicket });
      mockPrisma.user.findUnique.mockImplementation(async ({ where }: any) => ({
        id: where.id,
        fullName: where.id === 'emp-sub' ? 'Aditya Bawahan' : 'Arif Budiman',
        status: 'ACTIVE',
      }));
      mockPrisma.blockerTicket.update.mockResolvedValue({
        ...baseTicket,
        assignedOwnerId: 'emp-sub',
      });

      const res = await service.requestOrExecutePicTransfer('head-eng', 'blk-xfer-1', {
        targetUserId: 'emp-sub',
        reason: 'Modul autentikasi berada di bawah tanggung jawab harian Aditya.',
      });

      expect(res.mode).toBe('DIRECT');
      expect(mockPrisma.blockerTicket.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'blk-xfer-1' },
          data: { assignedOwnerId: 'emp-sub' },
        }),
      );
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actionCode: 'BLOCKER_PIC_TRANSFERRED',
          }),
        }),
      );
    });

    it('membuat usulan pending saat target bukan bawahan, lalu mendukung ACCEPT dan REJECT', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({ ...baseTicket });
      mockPrisma.user.findUnique.mockImplementation(async ({ where }: any) => ({
        id: where.id,
        fullName: where.id === 'emp-ops' ? 'Reza Ops' : 'Arif Budiman',
        status: 'ACTIVE',
      }));

      const reqRes = await service.requestOrExecutePicTransfer('head-eng', 'blk-xfer-1', {
        targetUserId: 'emp-ops',
        reason: 'Akar kendala ternyata ada pada konfigurasi firewall tim Ops.',
      });
      expect(reqRes.mode).toBe('PENDING_APPROVAL');
      expect(mockPrisma.blockerTicket.update).not.toHaveBeenCalled();

      // REJECT oleh calon PIC baru mempertahankan PIC lama
      mockPrisma.supportContribution.findUnique.mockResolvedValue({
        id: 'sc-xfer-1',
        blockerId: 'blk-xfer-1',
        supporterUserId: 'head-eng',
        actionTaken: '[PIC_TRANSFER_REQUEST:emp-ops:Reza Ops] Usulan pengalihan PIC',
        resultNote: 'Alasan: Firewall',
      });
      const rejRes = await service.respondToPicTransfer('emp-ops', 'blk-xfer-1', 'sc-xfer-1', {
        decision: 'REJECT',
        note: 'Firewall tim Ops tidak bermasalah, silakan cek layanan Auth.',
      });
      expect(rejRes.decision).toBe('REJECT');
      expect(mockPrisma.blockerTicket.update).not.toHaveBeenCalled();

      // ACCEPT oleh calon PIC baru memindahkan assignedOwnerId dan menjaga reporterDecision tetap PENDING
      mockPrisma.blockerTicket.update.mockResolvedValue({
        ...baseTicket,
        assignedOwnerId: 'emp-ops',
      });
      const accRes = await service.respondToPicTransfer('emp-ops', 'blk-xfer-1', 'sc-xfer-1', {
        decision: 'ACCEPT',
      });
      expect(accRes.decision).toBe('ACCEPT');
      expect(mockPrisma.blockerTicket.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'blk-xfer-1' },
          data: { assignedOwnerId: 'emp-ops' },
        }),
      );
      expect(mockPrisma.supportContribution.update).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: { id: 'sc-xfer-1' },
          data: expect.objectContaining({
            reporterDecision: 'PENDING',
          }),
        }),
      );
    });

    it('menolak pengalihan PIC ke pelapor tiket sendiri, karyawan magang, atau pengguna sedang cuti', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({ ...baseTicket });
      mockPrisma.user.findUnique.mockImplementation(async ({ where }: any) => ({
        id: where.id,
        fullName: where.id,
        status: 'ACTIVE',
      }));

      // 1. Ke pelapor sendiri
      await expect(
        service.requestOrExecutePicTransfer('head-eng', 'blk-xfer-1', {
          targetUserId: 'emp-reporter',
          reason: 'Mencoba kembalikan tiket kepada pelapor tiket sendiri.',
        }),
      ).rejects.toThrow(/pelapor tiket sendiri/i);

      // 2. Ke karyawan magang
      await expect(
        service.requestOrExecutePicTransfer('head-eng', 'blk-xfer-1', {
          targetUserId: 'emp-intern',
          reason: 'Mencoba menunjuk karyawan magang sebagai PIC tiket.',
        }),
      ).rejects.toThrow(/Intern/i);

      // 3. Ke pengguna sedang cuti resmi
      mockPrisma.leaveRequest.findFirst.mockResolvedValue({ id: 'lv-1' });
      await expect(
        service.requestOrExecutePicTransfer('head-eng', 'blk-xfer-1', {
          targetUserId: 'emp-sub',
          reason: 'Mencoba menunjuk karyawan yang sedang cuti resmi.',
        }),
      ).rejects.toThrow(/cuti resmi/i);
    });
  });

  describe('Butir 2.3 & 2.4.2 — Undang Rekan Membantu (Non-Sensitif, maks. 3 rekan)', () => {
    beforeEach(() => {
      mockClock.now.mockReturnValue(new Date('2026-12-26T04:00:00.000Z'));
      mockPrisma.companyHoliday = { findMany: vi.fn().mockResolvedValue([]) };
      mockPrisma.leaveRequest = { findFirst: vi.fn().mockResolvedValue(null), findMany: vi.fn().mockResolvedValue([]) };
      mockPrisma.temporaryReviewerAssignment = { findMany: vi.fn().mockResolvedValue([]) };
      mockPrisma.supportContribution = {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn(),
        create: vi.fn().mockResolvedValue({ id: 'sc-help-inv' }),
        update: vi.fn().mockResolvedValue({ id: 'sc-help-inv' }),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      };
      mockPrisma.auditLog = { create: vi.fn().mockResolvedValue({ id: 'aud-help-inv' }) };
      mockPrisma.notification = {
        create: vi.fn().mockResolvedValue({ id: 'notif-help-inv' }),
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
        findMany: vi.fn().mockResolvedValue([]),
      };
      mockPrisma.user.findMany = vi.fn().mockResolvedValue([]);
      mockPrisma.organizationalAssignment = {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
      };
    });

    it('mengizinkan undangan rekan membantu pada tiket Non-Sensitif, mencatat PENDING + notifikasi + audit, dan menolak >3 rekan / kategori Sensitif / cuti / pihak tidak berwenang', async () => {
      const baseTicket: any = {
        id: 'blk-help-1',
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.TASK,
        status: BlockerStatus.OPEN,
        description: '[Bug Payment] Gagal proses webhook staging',
        raisedByUserId: 'emp-rep',
        assignedOwnerId: 'lead-pic',
        raisedBy: { id: 'emp-rep', fullName: 'Aditya' },
        assignedOwner: { id: 'lead-pic', fullName: 'Bambang' },
        supportContributions: [],
      };

      mockPrisma.blockerTicket.findUnique.mockResolvedValue(baseTicket);
      mockPrisma.organizationalAssignment.findMany.mockResolvedValue([
        { userId: 'emp-rep', role: CanonicalRole.EMPLOYEE, function: CanonicalFunction.Engineering, directManagerId: 'head-eng' },
        { userId: 'lead-pic', role: CanonicalRole.SUPERVISOR, function: CanonicalFunction.Engineering, directManagerId: 'head-eng' },
        { userId: 'emp-helper-1', role: CanonicalRole.EMPLOYEE, function: CanonicalFunction.Engineering, directManagerId: 'head-eng' },
        { userId: 'emp-helper-2', role: CanonicalRole.EMPLOYEE, function: CanonicalFunction.Engineering, directManagerId: 'head-eng' },
      ]);
      mockPrisma.user.findMany.mockResolvedValue([
        { id: 'emp-helper-1', fullName: 'Siti Rahma', orgAssignments: [{ role: CanonicalRole.EMPLOYEE }] },
        { id: 'emp-helper-2', fullName: 'Reza Mahendra', orgAssignments: [{ role: CanonicalRole.EMPLOYEE }] },
      ]);
      mockPrisma.leaveRequest.findFirst.mockResolvedValue(null);

      // 1. Pelapor mengundang 2 rekan -> sukses
      const res = await service.inviteBlockerHelpers('emp-rep', 'blk-help-1', {
        helperUserIds: ['emp-helper-1', 'emp-helper-2'],
        note: 'Mohon bantu cek payload webhook di modul billing.',
      });
      expect(res.totalInvitedCount).toBe(2);
      expect(mockPrisma.supportContribution.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actionTaken: expect.stringContaining('[HELP_INVITED:emp-helper-1:Siti Rahma]'),
            reporterDecision: 'PENDING',
          }),
        }),
      );
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientUserId: 'emp-helper-1',
            triggerType: 'BLOCKER_HELP_INVITED',
            actionUrl: '/blockers?ticketId=blk-help-1',
          }),
        }),
      );
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actionCode: 'BLOCKER_HELP_INVITED',
          }),
        }),
      );

      // 2. Penonton biasa (bukan Pelapor/PIC/atasan PIC) ditolak 403
      await expect(
        service.inviteBlockerHelpers('emp-helper-1', 'blk-help-1', {
          helperUserIds: ['emp-helper-2'],
        }),
      ).rejects.toThrow(/Pelapor, PIC tiket saat ini/i);

      // 3. Kategori Sensitif (FINANCE) ditolak
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        ...baseTicket,
        type: BlockerType.FINANCE,
      });
      await expect(
        service.inviteBlockerHelpers('emp-rep', 'blk-help-1', {
          helperUserIds: ['emp-helper-1'],
        }),
      ).rejects.toThrow(/sensitif/i);

      // 4. Melebihi batas total 3 rekan per tiket ditolak
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        ...baseTicket,
        supportContributions: [
          { actionTaken: '[HELP_INVITED:u-a:Rekan A] Diundang membantu oleh Aditya' },
          { actionTaken: '[HELP_INVITED:u-b:Rekan B] Diundang membantu oleh Aditya' },
        ],
      });
      await expect(
        service.inviteBlockerHelpers('emp-rep', 'blk-help-1', {
          helperUserIds: ['emp-helper-1', 'emp-helper-2'],
        }),
      ).rejects.toThrow(/Maksimal 3 rekan/i);

      // 5. Rekan sedang cuti resmi ditolak
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({ ...baseTicket });
      mockPrisma.leaveRequest.findFirst.mockResolvedValue({ id: 'lv-today' });
      await expect(
        service.inviteBlockerHelpers('emp-rep', 'blk-help-1', {
          helperUserIds: ['emp-helper-1'],
        }),
      ).rejects.toThrow(/cuti resmi/i);
    });

    it('menghapus undangan rekan membantu saat kategori tiket diubah ke Sensitif dan menonaktifkan isViewerInvitedHelper jika rekan menjadi PIC (Butir 2.4.2)', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-sens-edit',
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.TASK,
        impacts: [BlockerImpact.TASK],
        status: BlockerStatus.OPEN,
        ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
        description: '[Bug Kontrak] Kendala awal teknis',
        raisedByUserId: 'emp-rep',
        assignedOwnerId: 'lead-pic',
        raisedAt: new Date('2026-12-26T02:00:00.000Z'),
        raisedBy: { id: 'emp-rep', fullName: 'Aditya', email: 'aditya@dutamedia.com' },
        assignedOwner: { id: 'lead-pic', fullName: 'Bambang', email: 'bambang@dutamedia.com' },
        supportContributions: [],
      });
      mockPrisma.blockerTicket.update.mockResolvedValue({
        id: 'blk-sens-edit',
        type: BlockerType.LEGAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.COMPLIANCE,
        impacts: [BlockerImpact.COMPLIANCE],
        status: BlockerStatus.OPEN,
        description: '[Revisi Kontrak NDA] Berubah menjadi kategori legal sensitif',
        raisedByUserId: 'emp-rep',
        assignedOwnerId: 'hrga-1',
        raisedBy: { id: 'emp-rep', fullName: 'Aditya', email: 'aditya@dutamedia.com' },
        assignedOwner: { id: 'hrga-1', fullName: 'Dewi HRGA', email: 'hrga@dutamedia.com' },
      });

      await service.updateBlocker('emp-rep', 'blk-sens-edit', {
        type: BlockerType.LEGAL,
        severity: BlockerSeverity.HIGH,
        impacts: [BlockerImpact.COMPLIANCE],
        description: '[Revisi Kontrak NDA] Berubah menjadi kategori legal sensitif',
      });

      expect(mockPrisma.supportContribution.deleteMany).toHaveBeenCalledWith({
        where: {
          blockerId: 'blk-sens-edit',
          actionTaken: { startsWith: '[HELP_INVITED:' },
        },
      });

      // Cek getBlockerQueue: jika emp-helper sudah naik menjadi assignedOwnerId, isViewerInvitedHelper = false
      mockPrisma.blockerTicket.findMany.mockResolvedValue([
        {
          id: 'blk-promoted-pic',
          type: BlockerType.TECHNICAL,
          severity: BlockerSeverity.MEDIUM,
          impact: BlockerImpact.TASK,
          impacts: [BlockerImpact.TASK],
          status: BlockerStatus.IN_PROGRESS,
          description: '[Fix Redis] Kendala cache',
          raisedByUserId: 'emp-rep',
          assignedOwnerId: 'emp-helper',
          raisedAt: new Date('2026-12-26T02:00:00.000Z'),
          raisedBy: { id: 'emp-rep', fullName: 'Aditya', email: 'aditya@dutamedia.com' },
          assignedOwner: { id: 'emp-helper', fullName: 'Siti', email: 'siti@dutamedia.com' },
          supportContributions: [
            {
              id: 'sc-inv-1',
              actionTaken: '[HELP_INVITED:emp-helper:Siti] Diundang membantu oleh Aditya',
              resultNote: 'Mohon bantu cek',
              createdAt: new Date('2026-12-26T02:05:00.000Z'),
              supporter: { id: 'emp-rep', fullName: 'Aditya', email: 'aditya@dutamedia.com' },
            },
          ],
          dependencies: [],
          dependents: [],
          pauseLogs: [],
        },
      ]);
      mockPrisma.organizationalAssignment.findMany.mockResolvedValue([
        { userId: 'emp-helper', role: CanonicalRole.EMPLOYEE, function: CanonicalFunction.Engineering, directManagerId: 'head-eng' },
      ]);
      const queueAsNewPic = await service.getBlockerQueue({}, 'emp-helper');
      expect(queueAsNewPic[0].isViewerInvitedHelper).toBe(false);
      expect(queueAsNewPic[0].invitedHelpers).toEqual([]);
    });

    it('updateBlocker mengizinkan ubah komitmen tertaut serta jalur/proyek/PIC khusus saat OPEN dan menolak ubah jalur/PIC saat IN_PROGRESS', async () => {
      mockPrisma.commitment = {
        findUnique: vi.fn().mockResolvedValue({
          id: 'cmt-1',
          dailyRecord: { userId: 'emp-rep' },
        }),
      };
      mockPrisma.user.findUnique = vi.fn().mockResolvedValue({
        id: 'pm-1',
        status: 'ACTIVE',
      });
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-edit-1',
        type: 'TECHNICAL',
        severity: 'HIGH',
        impact: 'TASK',
        impacts: ['TASK'],
        status: 'OPEN',
        ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
        projectCodeReference: null,
        assignedOwnerId: 'lead-pic',
        raisedByUserId: 'emp-rep',
        linkedCommitmentId: null,
        description: '[Judul Awal Tiket] Deskripsi awal tiket kendala yang lengkap.',
        raisedAt: new Date('2026-12-26T02:00:00.000Z'),
        raisedBy: { id: 'emp-rep', fullName: 'Aditya', email: 'dev.frontend@dutamedia.com' },
        assignedOwner: { id: 'lead-pic', fullName: 'Bambang', email: 'lead.tech@dutamedia.com' },
        supportContributions: [],
      });
      mockPrisma.blockerTicket.update.mockResolvedValue({
        id: 'blk-edit-1',
        type: 'TECHNICAL',
        severity: 'HIGH',
        impact: 'TASK',
        impacts: ['TASK'],
        status: 'OPEN',
        ownerNeededType: 'PROJECT_AUTHORITY',
        projectCodeReference: 'WP-CORE',
        assignedOwnerId: 'pm-1',
        linkedCommitmentId: 'cmt-1',
        description: '[Judul Awal Tiket] Deskripsi awal tiket kendala yang lengkap.',
        raisedBy: { id: 'emp-rep', fullName: 'Aditya', email: 'dev.frontend@dutamedia.com' },
        assignedOwner: { id: 'pm-1', fullName: 'Dimas', email: 'pm@dutamedia.com' },
      });

      const okRes = await service.updateBlocker('emp-rep', 'blk-edit-1', {
        type: 'TECHNICAL',
        severity: 'HIGH' as any,
        impacts: ['TASK'],
        description: '[Judul Awal Tiket] Deskripsi awal tiket kendala yang lengkap.',
        linkedCommitmentId: 'cmt-1',
        ownerNeededType: 'PROJECT_AUTHORITY' as any,
        projectCodeReference: 'WP-CORE',
        assignedOwnerId: 'pm-1',
      });
      expect(okRes.ownerNeededType).toBe('PROJECT_AUTHORITY');
      expect(mockPrisma.blockerTicket.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            linkedCommitmentId: 'cmt-1',
            ownerNeededType: 'PROJECT_AUTHORITY',
            projectCodeReference: 'WP-CORE',
            assignedOwnerId: 'pm-1',
          }),
        }),
      );

      // Saat status IN_PROGRESS, perubahan jalur/proyek/PIC ditolak 400
      mockPrisma.blockerTicket.findUnique.mockResolvedValueOnce({
        id: 'blk-edit-2',
        type: 'TECHNICAL',
        severity: 'HIGH',
        impact: 'TASK',
        impacts: ['TASK'],
        status: 'IN_PROGRESS',
        ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
        projectCodeReference: null,
        assignedOwnerId: 'lead-pic',
        raisedByUserId: 'emp-rep',
        linkedCommitmentId: null,
        description: '[Judul Tiket Jalan] Deskripsi tiket sedang ditangani PIC.',
        raisedAt: new Date('2026-12-26T02:00:00.000Z'),
        raisedBy: { id: 'emp-rep', fullName: 'Aditya', email: 'dev.frontend@dutamedia.com' },
        assignedOwner: { id: 'lead-pic', fullName: 'Bambang', email: 'lead.tech@dutamedia.com' },
        supportContributions: [],
      });

      await expect(
        service.updateBlocker('emp-rep', 'blk-edit-2', {
          type: 'TECHNICAL',
          severity: 'HIGH' as any,
          impacts: ['TASK'],
          description: '[Judul Tiket Jalan] Deskripsi tiket sedang ditangani PIC.',
          ownerNeededType: 'PROJECT_AUTHORITY' as any,
          projectCodeReference: 'WP-CORE',
        }),
      ).rejects.toMatchObject({ status: 400 });
    });

    it('menyesuaikan notifikasi edit tiket per peran (PIC baru & PIC lama) dan mencegah spam ke rekan diundang bantu maupun pengarah eskalasi non-CRITICAL', async () => {
      mockPrisma.auditLog = { create: vi.fn() };
      mockPrisma.blockerTicket.findUnique.mockResolvedValueOnce({
        id: 'blk-edit-role-1',
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.TASK,
        impacts: [BlockerImpact.TASK],
        status: BlockerStatus.OPEN,
        ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
        projectCodeReference: null,
        assignedOwnerId: 'pic-bambang',
        raisedByUserId: 'emp-aditya',
        linkedCommitmentId: null,
        description: '[Cache Redis Timeout] Koneksi pool Redis timeout di staging.',
        raisedAt: new Date('2026-12-26T02:00:00.000Z'),
        raisedBy: { id: 'emp-aditya', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
        assignedOwner: { id: 'pic-bambang', fullName: 'Bambang Pratama', email: 'lead.tech@dutamedia.com' },
        supportContributions: [
          {
            supporterUserId: 'emp-aditya',
            actionTaken: '[HELP_INVITED:u-siti:Siti Rahma] Diundang membantu oleh Aditya Nugroho',
          },
          {
            supporterUserId: 'peer-supporter-1',
            actionTaken: 'Mengecek log koneksi Redis staging',
          },
        ],
      });
      mockPrisma.projectAuthorityMapping = {
        findFirst: vi.fn().mockResolvedValue({
          projectCode: 'PRJ-PORTAL',
          projectManagerId: 'pm-dimas',
          escalationReviewerId: 'head-dharma',
          projectManager: { id: 'pm-dimas', fullName: 'Dimas Prakoso', email: 'pm@dutamedia.com', status: 'ACTIVE' },
        }),
      };
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'pm-dimas',
        fullName: 'Dimas Prakoso',
        status: 'ACTIVE',
      });
      mockPrisma.blockerTicket.update.mockResolvedValueOnce({
        id: 'blk-edit-role-1',
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.TASK,
        impacts: [BlockerImpact.TASK],
        status: BlockerStatus.OPEN,
        ownerNeededType: 'PROJECT_AUTHORITY',
        projectCodeReference: 'PRJ-PORTAL',
        assignedOwnerId: 'pm-dimas',
        raisedByUserId: 'emp-aditya',
        description: '[Cache Redis Timeout] Koneksi pool Redis timeout di staging.',
        raisedBy: { id: 'emp-aditya', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
        assignedOwner: { id: 'pm-dimas', fullName: 'Dimas Prakoso', email: 'pm@dutamedia.com' },
      });

      await service.updateBlocker('emp-aditya', 'blk-edit-role-1', {
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impacts: [BlockerImpact.TASK],
        description: '[Cache Redis Timeout] Koneksi pool Redis timeout di staging.',
        ownerNeededType: 'PROJECT_AUTHORITY' as any,
        projectCodeReference: 'PRJ-PORTAL',
        assignedOwnerId: 'pm-dimas',
      });

      const calls = mockPrisma.notification.create.mock.calls.map((c: any) => c[0].data);
      const recipients = calls.map((n: any) => n.recipientUserId);
      const newPicNotif = calls.find((n: any) => n.recipientUserId === 'pm-dimas');
      const oldPicNotif = calls.find((n: any) => n.recipientUserId === 'pic-bambang');

      expect(newPicNotif).toBeDefined();
      expect(newPicNotif.title).toContain('Penugasan PIC Baru');
      expect(newPicNotif.message).toContain(
        'menugaskan Anda sebagai Penanggung Jawab (PIC) baru (sebelumnya: Bambang Pratama). Silakan tinjau rincian di bawah ini untuk segera ditindaklanjuti.',
      );
      expect(newPicNotif.message).not.toContain(', yaitu mengubah');
      expect(newPicNotif.message).toContain('Jalur Kewenangan: Proyek (PRJ-PORTAL) (sebelumnya: Struktural)');

      expect(oldPicNotif).toBeDefined();
      expect(oldPicNotif.title).toContain('PIC Tiket Dialihkan');
      expect(oldPicNotif.message).toContain(
        'memindahkan Penanggung Jawab (PIC) dari Anda ke Dimas Prakoso',
      );

      // Rekan diundang bantu (u-siti), penolong yang tak terdampak perubahan jalur saja (peer-supporter-1),
      // dan pengarah eskalasi proyek non-CRITICAL (head-dharma) tidak boleh kena spam edit
      expect(recipients).not.toContain('u-siti');
      expect(recipients).not.toContain('peer-supporter-1');
      expect(recipients).not.toContain('head-dharma');
    });

    it('mengirim notifikasi ke PIC, rekan diundang bantu, dan PIC tiket terkait saat tiket dihapus', async () => {
      mockPrisma.auditLog = { create: vi.fn() };
      mockPrisma.blockerTicket.findUnique.mockResolvedValueOnce({
        id: 'blk-del-dep',
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.TASK,
        impacts: [BlockerImpact.TASK],
        status: BlockerStatus.OPEN,
        ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
        projectCodeReference: null,
        assignedOwnerId: 'pic-bambang',
        raisedByUserId: 'emp-aditya',
        description: '[Tiket Redis Dihapus] Kendala sudah selesai sendiri.',
        raisedBy: { id: 'emp-aditya', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
        assignedOwner: { id: 'pic-bambang', fullName: 'Bambang Pratama', email: 'lead.tech@dutamedia.com' },
        supportContributions: [
          {
            supporterUserId: 'emp-aditya',
            actionTaken: '[HELP_INVITED:u-siti:Siti Rahma] Diundang membantu oleh Aditya Nugroho',
          },
        ],
      });
      mockPrisma.blockerDependency = {
        findMany: vi.fn().mockResolvedValue([
          {
            blockerId: 'blk-del-dep',
            dependsOnBlockerId: 'blk-wifi',
            blocker: {
              id: 'blk-del-dep',
              description: '[Tiket Redis Dihapus] Kendala sudah selesai sendiri.',
              assignedOwnerId: 'pic-bambang',
              raisedByUserId: 'emp-aditya',
            },
            dependsOnBlocker: {
              id: 'blk-wifi',
              description: '[Koneksi WiFi Terputus] Jaringan lantai 2 putus.',
              assignedOwnerId: 'pic-reza',
              raisedByUserId: 'emp-siti',
            },
          },
        ]),
      };
      mockPrisma.notification.findMany = vi.fn().mockResolvedValue([]);
      mockPrisma.notification.deleteMany = vi.fn().mockResolvedValue({ count: 0 });
      mockPrisma.supportContribution = {
        findMany: vi.fn().mockResolvedValue([]),
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      };
      mockPrisma.blockerTicket.delete.mockResolvedValueOnce({ id: 'blk-del-dep' });

      await service.deleteBlocker('emp-aditya', 'blk-del-dep', {
        reasonCategory: 'SELF_RESOLVED',
      });

      const calls = mockPrisma.notification.create.mock.calls.map((c: any) => c[0].data);
      const bambangNotif = calls.find((n: any) => n.recipientUserId === 'pic-bambang');
      const sitiNotif = calls.find((n: any) => n.recipientUserId === 'u-siti');
      const rezaNotif = calls.find((n: any) => n.recipientUserId === 'pic-reza');

      expect(bambangNotif).toBeDefined();
      expect(bambangNotif.triggerType).toBe('BLOCKER_DELETED_BY_REPORTER');
      expect(sitiNotif).toBeDefined();
      expect(sitiNotif.triggerType).toBe('BLOCKER_DELETED_BY_REPORTER');
      expect(rezaNotif).toBeDefined();
      expect(rezaNotif.triggerType).toBe('BLOCKER_DEPENDENCY_REMOVED');
      expect(rezaNotif.title).toContain('[Tiket Terkait Dihapus] Koneksi WiFi Terputus');
      expect(rezaNotif.message).toContain(
        'Aditya Nugroho telah menghapus tiket "Tiket Redis Dihapus" yang sebelumnya terhubung dengan tiket kendala Anda',
      );
      expect(rezaNotif.actionUrl).toBe('/blockers?ticketId=blk-wifi');
    });
  });
});
