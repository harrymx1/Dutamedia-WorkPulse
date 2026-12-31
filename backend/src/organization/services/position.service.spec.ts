import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CanonicalRole, EmploymentStatus, UserStatus } from '@prisma/client';
import { PositionService } from './position.service';
import { DEFAULT_ORGANIZATION_DIVISIONS, syncDynamicDivisionRegistry } from '../constants/division.defaults';

describe('PositionService (Siklus D.2)', () => {
  let service: PositionService;
  let prismaMock: any;
  let divisionServiceMock: any;

  beforeEach(() => {
    syncDynamicDivisionRegistry(DEFAULT_ORGANIZATION_DIVISIONS);
    prismaMock = {
      organizationPosition: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      organizationalAssignment: {
        findMany: vi.fn().mockResolvedValue([]),
        groupBy: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      temporaryReviewerAssignment: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({}),
      },
      $transaction: vi.fn().mockImplementation((cb) => cb(prismaMock)),
    };

    divisionServiceMock = {
      refreshRegistryFromDb: vi.fn().mockResolvedValue(DEFAULT_ORGANIZATION_DIVISIONS),
      assertValidActiveDivisionCode: vi.fn().mockImplementation(async (code: string) => code),
    };

    service = new PositionService(prismaMock, divisionServiceMock);
  });

  it('listPositions menghitung pengisi ACTIVE + INVITED dan menampilkan Reviewer Sementara pada posisi HEAD kosong (Audit #1)', async () => {
    prismaMock.organizationPosition.findMany.mockResolvedValue([
      {
        id: 'pos-dir',
        code: 'DIR_UTAMA',
        title: 'Direktur',
        divisionCode: 'Management',
        defaultRole: CanonicalRole.CEO_MANAGEMENT,
        parentPositionId: null,
        description: null,
        sortOrder: 10,
        isActive: true,
      },
      {
        id: 'pos-head-dlv',
        code: 'HEAD_DELIVERY',
        title: 'Head of Delivery',
        divisionCode: 'Delivery',
        defaultRole: CanonicalRole.HEAD,
        parentPositionId: 'pos-dir',
        description: null,
        sortOrder: 20,
        isActive: true,
      },
      {
        id: 'pos-pm',
        code: 'PROJECT_MGR',
        title: 'Project Manager',
        divisionCode: 'Delivery',
        defaultRole: CanonicalRole.PROJECT_MANAGER,
        parentPositionId: 'pos-head-dlv',
        description: null,
        sortOrder: 30,
        isActive: true,
      },
    ]);

    prismaMock.organizationalAssignment.findMany.mockResolvedValue([
      {
        id: 'asg-dir',
        positionId: 'pos-dir',
        userId: 'usr-dir',
        role: CanonicalRole.CEO_MANAGEMENT,
        jobTitle: 'Direktur',
        employmentStatus: EmploymentStatus.PERMANENT,
        user: { id: 'usr-dir', fullName: 'Eka Budi', email: 'dhika@dutamedia.com', status: UserStatus.ACTIVE },
      },
      {
        id: 'asg-pm',
        positionId: 'pos-pm',
        userId: 'usr-pm',
        role: CanonicalRole.PROJECT_MANAGER,
        jobTitle: 'Project Manager',
        employmentStatus: EmploymentStatus.PERMANENT,
        user: { id: 'usr-pm', fullName: 'Aisyaharani', email: 'aisyah@dutamedia.com', status: UserStatus.INVITED },
      },
    ]);
    prismaMock.organizationalAssignment.groupBy.mockResolvedValue([
      { positionId: 'pos-dir', _count: { _all: 1 } },
      { positionId: 'pos-pm', _count: { _all: 1 } },
    ]);
    prismaMock.temporaryReviewerAssignment.findMany.mockResolvedValue([
      {
        targetFunction: 'Delivery',
        expiryDate: new Date('2027-06-30T00:00:00.000Z'),
        delegateUser: { id: 'usr-adi', fullName: 'Adi Setiawan', email: 'adi@gmail.com', status: UserStatus.ACTIVE },
      },
    ]);

    const res = await service.listPositions();
    expect(res.summary).toEqual({ totalPositions: 3, filledPositions: 2, vacantPositions: 1 });
    expect(res.tree).toHaveLength(1);
    const headDlv = res.tree[0].children[0];
    expect(headDlv.occupancyStatus).toBe('VACANT');
    expect(headDlv.temporaryHandlers).toHaveLength(1);
    expect(headDlv.temporaryHandlers[0].fullName).toBe('Adi Setiawan');
    expect(headDlv.children[0].holders[0].status).toBe(UserStatus.INVITED);
  });

  it('menolak perubahan divisi posisi saat masih ada karyawan aktif (Audit #3)', async () => {
    prismaMock.organizationPosition.findUnique.mockResolvedValue({
      id: 'pos-dev',
      code: 'FRONTEND_DEV',
      title: 'Front End Developer',
      divisionCode: 'Engineering',
      defaultRole: CanonicalRole.EMPLOYEE,
      parentPositionId: 'pos-head-eng',
      description: null,
      sortOrder: 40,
      isActive: true,
    });
    prismaMock.organizationalAssignment.count.mockResolvedValue(2);

    await expect(
      service.updatePosition('pos-dev', { divisionCode: 'Delivery' }, 'admin-1'),
    ).rejects.toThrow(/masih ada 2 karyawan aktif/i);
  });

  it('ubah nama posisi dengan syncActiveHoldersJobTitle hanya memperbarui jobTitle tanpa mengubah pointTargetTier (Audit #3)', async () => {
    const existing = {
      id: 'pos-dev',
      code: 'FRONTEND_DEV',
      title: 'Front End Developer',
      divisionCode: 'Engineering',
      defaultRole: CanonicalRole.EMPLOYEE,
      parentPositionId: 'pos-head-eng',
      description: null,
      sortOrder: 40,
      isActive: true,
    };
    prismaMock.organizationPosition.findUnique.mockResolvedValue(existing);
    prismaMock.organizationalAssignment.count.mockResolvedValue(2);
    prismaMock.organizationPosition.findMany.mockResolvedValue([existing]);
    prismaMock.organizationPosition.update.mockResolvedValue({ ...existing, title: 'Junior Frontend Engineer' });
    prismaMock.organizationalAssignment.updateMany.mockResolvedValue({ count: 2 });

    const res = await service.updatePosition(
      'pos-dev',
      { title: 'Junior Frontend Engineer', syncActiveHoldersJobTitle: true },
      'admin-1',
    );

    expect(res.syncedHoldersCount).toBe(2);
    expect(prismaMock.organizationalAssignment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { jobTitle: 'Junior Frontend Engineer' },
      }),
    );
    const updateData = prismaMock.organizationalAssignment.updateMany.mock.calls[0][0].data;
    expect(updateData.pointTargetTier).toBeUndefined();
  });

  it('menolak jalur atasan posisi melingkar (parentPositionId menunjuk bawahannya)', async () => {
    prismaMock.organizationPosition.findUnique
      .mockResolvedValueOnce({
        id: 'pos-parent',
        code: 'HEAD_ENG',
        title: 'Head of Engineering',
        divisionCode: 'Engineering',
        defaultRole: CanonicalRole.HEAD,
        parentPositionId: null,
        isActive: true,
      })
      .mockResolvedValueOnce({
        id: 'pos-child',
        code: 'TECH_LEAD',
        title: 'Technical Lead',
        divisionCode: 'Engineering',
        defaultRole: CanonicalRole.SUPERVISOR,
        parentPositionId: 'pos-parent',
        isActive: true,
      })
      .mockResolvedValueOnce({ parentPositionId: 'pos-parent' });

    await expect(
      service.updatePosition('pos-parent', { parentPositionId: 'pos-child' }, 'admin-1'),
    ).rejects.toThrow(/melingkar/i);
  });

  it('getAssignmentDefaults menelusuri naik ke Direktur (FALLBACK_ANCESTOR) bila Head of Delivery kosong', async () => {
    prismaMock.organizationPosition.findUnique
      .mockResolvedValueOnce({
        id: 'pos-pm',
        code: 'PROJECT_MGR',
        title: 'Project Manager',
        divisionCode: 'Delivery',
        defaultRole: CanonicalRole.PROJECT_MANAGER,
        parentPositionId: 'pos-head-dlv',
        isActive: true,
        parentPosition: { id: 'pos-head-dlv', title: 'Head of Delivery', parentPositionId: 'pos-dir' },
      })
      .mockResolvedValueOnce({
        id: 'pos-dir',
        title: 'Direktur',
        parentPositionId: null,
      });

    // 1. Direct parent (Head of Delivery) -> 0 holders
    // 2. Ancestor (Direktur) -> 1 holder (Eka Budi)
    // 3. Current holders of pos-pm -> []
    prismaMock.organizationalAssignment.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          userId: 'usr-dir',
          user: { id: 'usr-dir', fullName: 'Eka Budi', email: 'dhika@dutamedia.com', status: UserStatus.ACTIVE },
        },
      ])
      .mockResolvedValueOnce([]);
    prismaMock.organizationPosition.findMany.mockResolvedValue([]);

    const defaults = await service.getAssignmentDefaults('pos-pm');
    expect(defaults.managerResolutionMode).toBe('FALLBACK_ANCESTOR');
    expect(defaults.suggestedDirectManagerId).toBe('usr-dir');
    expect(defaults.resolutionNotice).toContain('Head of Delivery');
    expect(defaults.resolutionNotice).toContain('Direktur');
  });

  it('getAssignmentDefaults mengembalikan MULTIPLE_HOLDERS tanpa menebak acak bila posisi induk diisi >1 orang', async () => {
    prismaMock.organizationPosition.findUnique.mockResolvedValueOnce({
      id: 'pos-dev',
      code: 'DEV',
      title: 'Developer',
      divisionCode: 'Engineering',
      defaultRole: CanonicalRole.EMPLOYEE,
      parentPositionId: 'pos-lead',
      isActive: true,
      parentPosition: { id: 'pos-lead', title: 'Technical Lead', parentPositionId: 'pos-head' },
    });

    prismaMock.organizationalAssignment.findMany
      .mockResolvedValueOnce([
        { userId: 'lead-1', user: { id: 'lead-1', fullName: 'Lead Satu', email: 'l1@d.com', status: UserStatus.ACTIVE } },
        { userId: 'lead-2', user: { id: 'lead-2', fullName: 'Lead Dua', email: 'l2@d.com', status: UserStatus.ACTIVE } },
      ])
      .mockResolvedValueOnce([]);
    prismaMock.organizationPosition.findMany.mockResolvedValue([]);

    const defaults = await service.getAssignmentDefaults('pos-dev');
    expect(defaults.managerResolutionMode).toBe('MULTIPLE_HOLDERS');
    expect(defaults.suggestedDirectManagerId).toBeNull();
    expect(defaults.candidateManagerIds).toEqual(['lead-1', 'lead-2']);
  });
});
