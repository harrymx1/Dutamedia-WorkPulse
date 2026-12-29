import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CanonicalFunction, CanonicalRole, PolicyCategory, WorkWeight } from '@prisma/client';
import { WorkWeightExamplesService } from './work-weight-examples.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';

describe('WorkWeightExamplesService (Fase 3.1)', () => {
  let service: WorkWeightExamplesService;
  let mockPrisma: any;
  let mockClock: any;
  let mockPolicyService: any;

  beforeEach(() => {
    mockPrisma = {
      organizationalAssignment: {
        findFirst: vi.fn(),
      },
      workWeightExample: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
        createMany: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
      $transaction: vi.fn().mockImplementation(async (cb) => cb(mockPrisma)),
    };

    mockClock = {
      now: vi.fn().mockReturnValue(new Date('2026-12-16T03:00:00.000Z')),
    };

    mockPolicyService = {
      getActivePolicy: vi.fn().mockResolvedValue({
        category: PolicyCategory.POINT_SYSTEM,
        configurationValues: {
          basePoints: { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 },
        },
      }),
    };

    service = new WorkWeightExamplesService(mockPrisma, mockClock, mockPolicyService);
  });

  it('returns active division examples from DB for daily form users', async () => {
    mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.Engineering,
    });
    mockPrisma.workWeightExample.findMany.mockResolvedValue([
      {
        id: 'ex-1',
        function: CanonicalFunction.Engineering,
        weight: WorkWeight.LOW,
        exampleText: 'Perbaiki teks tombol',
        hintNote: 'Screenshot before-after',
        roleTitleScope: null,
        sortOrder: 10,
      },
      {
        id: 'ex-2',
        function: CanonicalFunction.Engineering,
        weight: WorkWeight.HIGH,
        exampleText: 'Integrasi layanan notifikasi',
        hintNote: 'Lolos uji alur',
        roleTitleScope: 'Backend',
        sortOrder: 10,
      },
    ]);

    const res = await service.getDivisionExamplesForDailyForm('usr-dev');

    expect(res.function).toBe(CanonicalFunction.Engineering);
    expect(res.divisionLabel).toBe('Engineering');
    expect(res.totalCount).toBe(2);
    expect(res.grouped.LOW).toHaveLength(1);
    expect(res.grouped.HIGH).toHaveLength(1);
    expect(res.basePoints).toEqual({ LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 });
  });

  it('rejects non-HEAD / non-ADMIN roles on manage endpoint and restricts HEAD to own division only', async () => {
    mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.Engineering,
    });

    await expect(service.getManageExamples('usr-emp')).rejects.toMatchObject({
      code: ErrorCode.AUTH_FORBIDDEN_ROLE,
    });

    mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
      role: CanonicalRole.HEAD,
      function: CanonicalFunction.Engineering,
    });

    await expect(
      service.getManageExamples('usr-head-eng', CanonicalFunction.Finance),
    ).rejects.toMatchObject({
      code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
    });
  });

  it('allows HEAD to view & create examples only in own division and logs audit entry', async () => {
    mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
      role: CanonicalRole.HEAD,
      function: CanonicalFunction.Delivery,
    });
    mockPrisma.workWeightExample.findMany.mockResolvedValue([
      { id: 'ex-d1', function: CanonicalFunction.Delivery, weight: WorkWeight.MEDIUM, isActive: true },
    ]);

    const managed = await service.getManageExamples('usr-head-del');
    expect(managed.canManageAllDivisions).toBe(false);
    expect(managed.selectedDivision).toBe(CanonicalFunction.Delivery);
    expect(managed.availableDivisions).toEqual([{ value: 'Delivery', label: 'Delivery' }]);

    mockPrisma.workWeightExample.create.mockResolvedValue({
      id: 'ex-new',
      function: CanonicalFunction.Delivery,
      weight: WorkWeight.HIGH,
      roleTitleScope: 'Project Manager',
      exampleText: 'Susun jadwal rilis multi-divisi penuh',
    });

    const created = await service.createExample('usr-head-del', {
      function: CanonicalFunction.Delivery,
      weight: WorkWeight.HIGH,
      roleTitleScope: 'Project Manager',
      exampleText: 'Susun jadwal rilis multi-divisi penuh',
    });

    expect(created.id).toBe('ex-new');
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actionCode: 'WORK_WEIGHT_EXAMPLE_CREATED',
          relatedEntityId: 'ex-new',
        }),
      }),
    );
  });

  it('allows HRGA to seed starter examples for an empty division and rejects duplicate seed with 409', async () => {
    mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
      role: CanonicalRole.HRGA,
      function: CanonicalFunction.HRGA,
    });
    mockPrisma.workWeightExample.count.mockResolvedValueOnce(0);

    const seeded = await service.seedDivisionStarterExamples(
      'usr-hrga',
      CanonicalFunction.Finance,
    );
    expect(seeded.function).toBe(CanonicalFunction.Finance);
    expect(seeded.insertedCount).toBeGreaterThan(5);
    expect(mockPrisma.workWeightExample.createMany).toHaveBeenCalledTimes(1);

    mockPrisma.workWeightExample.count.mockResolvedValueOnce(11);
    await expect(
      service.seedDivisionStarterExamples('usr-hrga', CanonicalFunction.Finance),
    ).rejects.toThrowError(AppException);
  });

  it('updates and deletes an example while enforcing division ownership', async () => {
    mockPrisma.workWeightExample.findUnique.mockResolvedValue({
      id: 'ex-fin-1',
      function: CanonicalFunction.Finance,
      weight: WorkWeight.LOW,
      roleTitleScope: null,
      exampleText: 'Cek 1 bukti kwitansi',
      isActive: true,
    });
    mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
      role: CanonicalRole.HEAD,
      function: CanonicalFunction.Engineering,
    });

    await expect(
      service.updateExample('usr-head-eng', 'ex-fin-1', { exampleText: 'Diubah dari divisi lain' }),
    ).rejects.toMatchObject({
      code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
    });

    mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
      role: CanonicalRole.HRGA,
      function: CanonicalFunction.HRGA,
    });
    mockPrisma.workWeightExample.update.mockResolvedValue({
      id: 'ex-fin-1',
      function: CanonicalFunction.Finance,
      weight: WorkWeight.MEDIUM,
      roleTitleScope: null,
      exampleText: 'Rekap tagihan mingguan klien',
      isActive: true,
    });

    const updated = await service.updateExample('usr-hrga', 'ex-fin-1', {
      weight: WorkWeight.MEDIUM,
      exampleText: 'Rekap tagihan mingguan klien',
    });
    expect(updated.weight).toBe(WorkWeight.MEDIUM);

    const deleted = await service.deleteExample('usr-hrga', 'ex-fin-1');
    expect(deleted).toEqual({ success: true, deletedId: 'ex-fin-1' });
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actionCode: 'WORK_WEIGHT_EXAMPLE_DELETED',
        }),
      }),
    );
  });

  it('HEAD dengan TemporaryReviewerAssignment aktif untuk Delivery boleh mengelola Delivery tetapi tetap ditolak untuk Finance', async () => {
    mockPrisma.organizationalAssignment.findFirst.mockResolvedValue({
      role: CanonicalRole.HEAD,
      function: CanonicalFunction.Engineering,
    });
    (mockPrisma as any).temporaryReviewerAssignment = {
      findMany: vi.fn().mockResolvedValue([{ targetFunction: CanonicalFunction.Delivery }]),
    };
    mockPrisma.workWeightExample.findMany.mockResolvedValue([]);

    const manageDelivery = await service.getManageExamples('usr-head-adi', 'Delivery');
    expect(manageDelivery.selectedDivision).toBe(CanonicalFunction.Delivery);
    expect(manageDelivery.availableDivisions.map((d: any) => d.value)).toEqual([
      CanonicalFunction.Engineering,
      CanonicalFunction.Delivery,
    ]);

    await expect(service.getManageExamples('usr-head-adi', 'Finance')).rejects.toThrow(
      /Kepala Divisi hanya berwenang/,
    );
  });
});
