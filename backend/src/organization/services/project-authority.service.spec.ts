import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProjectAuthorityService } from './project-authority.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { CanonicalFunction } from '@prisma/client';

describe('ProjectAuthorityService (Prototipe 15 - Project Authority & Fase 1.6)', () => {
  let service: ProjectAuthorityService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      user: {
        findUnique: vi.fn(),
      },
      organizationalAssignment: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
      },
      projectAuthorityMapping: {
        count: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      $transaction: vi.fn().mockImplementation(async (cb) => cb(mockPrisma)),
    };

    service = new ProjectAuthorityService(mockPrisma);
  });

  it('rejects project authority assignment when projectManagerId equals escalationReviewerId', async () => {
    await expect(
      service.createProjectAuthority(
        {
          projectCode: 'PRJ-TEST',
          projectName: 'Proyek Uji',
          projectManagerId: 'usr-same',
          escalationReviewerId: 'usr-same',
          involvedFunctions: [CanonicalFunction.Engineering],
          effectiveDate: '2026-12-15',
        },
        'admin-1',
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
      message: 'Project Manager dan Pengarah Proyek tidak boleh dijabat oleh orang yang sama.',
    });

    try {
      await service.createProjectAuthority(
        {
          projectCode: 'PRJ-TEST',
          projectName: 'Proyek Uji',
          projectManagerId: 'usr-same',
          escalationReviewerId: 'usr-same',
          involvedFunctions: [CanonicalFunction.Engineering],
          effectiveDate: '2026-12-15',
        },
        'admin-1',
      );
    } catch (err) {
      expect(err).toBeInstanceOf(AppException);
    }
    expect(mockPrisma.projectAuthorityMapping.create).not.toHaveBeenCalled();
  });

  it('creates project with multiple equal divisions, auto-default assignmentReason, and writes AuditLog', async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({ id: 'u-pm', fullName: 'Dimas Prakoso' })
      .mockResolvedValueOnce({ id: 'u-rev', fullName: 'Arif Budiman' });
    mockPrisma.projectAuthorityMapping.findFirst.mockResolvedValue(null);
    mockPrisma.projectAuthorityMapping.create.mockResolvedValue({
      id: 'pa-new',
      projectCode: 'WP-DUTA',
      projectName: 'WorkPulse Dutamedia',
      projectManagerId: 'u-pm',
      escalationReviewerId: 'u-rev',
      involvedFunction: CanonicalFunction.Engineering,
      involvedFunctions: [CanonicalFunction.Engineering, CanonicalFunction.Delivery],
      effectiveDate: new Date('2026-12-15T00:00:00.000Z'),
      endDate: null,
      assignmentReason: 'Penambahan proyek baru',
    });

    const result = await service.createProjectAuthority(
      {
        projectCode: 'wp-duta',
        projectName: 'WorkPulse Dutamedia',
        projectManagerId: 'u-pm',
        escalationReviewerId: 'u-rev',
        involvedFunctions: [CanonicalFunction.Engineering, CanonicalFunction.Delivery],
        effectiveDate: '2026-12-15',
      },
      'admin-1',
    );

    expect(mockPrisma.projectAuthorityMapping.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          projectCode: 'WP-DUTA',
          involvedFunction: CanonicalFunction.Engineering,
          involvedFunctions: [CanonicalFunction.Engineering, CanonicalFunction.Delivery],
          assignmentReason: 'Penambahan proyek baru',
        }),
      }),
    );
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actionCode: 'PROJECT_AUTHORITY_CREATED',
          relatedEntityId: 'pa-new',
        }),
      }),
    );
    expect(result.involvedFunctions).toEqual([
      CanonicalFunction.Engineering,
      CanonicalFunction.Delivery,
    ]);
  });

  it('rejects creating a new project when an active project with the same projectCode already exists', async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({ id: 'u-pm', fullName: 'Dimas Prakoso' })
      .mockResolvedValueOnce({ id: 'u-rev', fullName: 'Arif Budiman' });
    mockPrisma.projectAuthorityMapping.findFirst.mockResolvedValue({
      id: 'pa-existing',
      projectCode: 'PRJ-PORTAL',
      endDate: null,
    });

    await expect(
      service.createProjectAuthority(
        {
          projectCode: 'PRJ-PORTAL',
          projectName: 'Proyek Bentrok',
          projectManagerId: 'u-pm',
          escalationReviewerId: 'u-rev',
          involvedFunctions: [CanonicalFunction.Delivery],
          effectiveDate: '2026-12-15',
        },
        'admin-1',
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.RESOURCE_CONFLICT,
    });

    expect(mockPrisma.projectAuthorityMapping.create).not.toHaveBeenCalled();
  });

  it('updates project metadata and multi-divisions in-place with optional reason and logs AuditLog', async () => {
    mockPrisma.projectAuthorityMapping.findUnique.mockResolvedValue({
      id: 'pa-1',
      projectCode: 'PRJ-PORTAL',
      projectName: 'Portal Lama',
      projectManagerId: 'u-pm',
      escalationReviewerId: 'u-rev',
      involvedFunction: CanonicalFunction.Delivery,
      involvedFunctions: [CanonicalFunction.Delivery],
      effectiveDate: new Date('2026-11-27T00:00:00.000Z'),
      endDate: null,
      assignmentReason: 'Penambahan proyek baru',
    });
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({ id: 'u-pm', fullName: 'Dimas Prakoso' })
      .mockResolvedValueOnce({ id: 'u-rev', fullName: 'Arif Budiman' });
    mockPrisma.projectAuthorityMapping.update.mockResolvedValue({
      id: 'pa-1',
      projectCode: 'PRJ-PORTAL',
      projectName: 'Portal Baru',
      projectManagerId: 'u-pm',
      escalationReviewerId: 'u-rev',
      involvedFunction: CanonicalFunction.Delivery,
      involvedFunctions: [CanonicalFunction.Delivery, CanonicalFunction.Engineering],
      effectiveDate: new Date('2026-11-27T00:00:00.000Z'),
      endDate: null,
      assignmentReason: 'Perubahan proyek: Nama Proyek, Divisi Terlibat',
    });

    const updated = await service.updateProjectAuthority(
      'pa-1',
      {
        projectName: 'Portal Baru',
        involvedFunctions: [CanonicalFunction.Delivery, CanonicalFunction.Engineering],
      },
      'admin-1',
    );

    expect(mockPrisma.projectAuthorityMapping.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pa-1' },
        data: expect.objectContaining({
          projectName: 'Portal Baru',
          involvedFunctions: [CanonicalFunction.Delivery, CanonicalFunction.Engineering],
          assignmentReason: 'Perubahan proyek: Nama Proyek, Divisi Terlibat',
        }),
      }),
    );
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actionCode: 'PROJECT_AUTHORITY_UPDATED',
          relatedEntityId: 'pa-1',
        }),
      }),
    );
    expect(updated.projectName).toBe('Portal Baru');
  });

  it('combines search and activeOnly filters inside where.AND without overwriting OR conditions', async () => {
    mockPrisma.projectAuthorityMapping.count.mockResolvedValue(1);
    mockPrisma.projectAuthorityMapping.findMany.mockResolvedValue([]);

    await service.listProjectAuthorities({
      search: 'portal',
      activeOnly: true,
      limit: 100,
    });

    expect(mockPrisma.projectAuthorityMapping.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            {
              OR: [
                { projectCode: { contains: 'portal', mode: 'insensitive' } },
                { projectName: { contains: 'portal', mode: 'insensitive' } },
              ],
            },
            expect.objectContaining({
              effectiveDate: { lte: expect.any(Date) },
              OR: [{ endDate: null }, { endDate: { gt: expect.any(Date) } }],
            }),
          ],
        },
      }),
    );
  });

  it('closes project authority by setting endDate to today in Jakarta WIB', async () => {
    mockPrisma.projectAuthorityMapping.findUnique.mockResolvedValue({
      id: 'pa-test',
      projectCode: 'PRJ-TEST',
      endDate: null,
    });
    mockPrisma.projectAuthorityMapping.update.mockResolvedValue({
      id: 'pa-test',
      projectCode: 'PRJ-TEST',
      endDate: new Date('2026-12-15T00:00:00.000Z'),
    });

    await service.endProjectAuthority('pa-test', 'admin-1');

    expect(mockPrisma.projectAuthorityMapping.update).toHaveBeenCalledWith({
      where: { id: 'pa-test' },
      data: expect.objectContaining({
        endDate: expect.any(Date),
      }),
    });
  });
});
