import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CanonicalFunction } from '@prisma/client';
import {
  BlockerTaxonomyService,
  normalizeTaxonomyCode,
} from './blocker-taxonomy.service';
import { AppException } from '../../common/exceptions/app.exception';

describe('BlockerTaxonomyService (Gelombang 2B — Master Kategori & Dampak Dinamis)', () => {
  let service: BlockerTaxonomyService;
  let mockPrisma: any;
  let mockClock: any;

  beforeEach(() => {
    mockPrisma = {
      blockerCategory: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      blockerImpactConfig: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
        update: vi.fn(),
        count: vi.fn().mockResolvedValue(2),
      },
      blockerCategoryOwner: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        create: vi.fn(),
        update: vi.fn(),
      },
      blockerTicket: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      user: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue({ id: 'usr-pic', status: 'ACTIVE' }),
      },
      organizationalAssignment: {
        findFirst: vi.fn().mockResolvedValue({ employmentStatus: 'PERMANENT', endDate: null }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'aud-1' }),
      },
    };
    mockClock = {
      now: vi.fn(() => new Date('2026-11-29T03:00:00.000Z')),
    };
    service = new BlockerTaxonomyService(mockPrisma, mockClock);
  });

  it('normalizes user-friendly names into clean uppercase taxonomy codes', () => {
    expect(normalizeTaxonomyCode('Logistik & Pengiriman')).toBe('LOGISTIK_PENGIRIMAN');
    expect(normalizeTaxonomyCode('  custom-cat 01  ')).toBe('CUSTOM_CAT_01');
  });

  it('returns 16 default categories (5 groups) and 9 default impacts when DB tables are empty', async () => {
    const res = await service.getPublicTaxonomy();
    expect(res.groups).toHaveLength(5);
    expect(res.categories).toHaveLength(16);
    expect(res.impacts).toHaveLength(9);
    expect(res.allCategoryMeta.TECHNICAL.name).toBe('Teknis & Kode Program');
    expect(res.allImpactMeta.PRODUCTION.name).toBe('Layanan Langsung Pengguna');
  });

  it('creates custom blocker category with auto-generated code and writes audit log', async () => {
    mockPrisma.blockerCategory.create.mockResolvedValue({
      id: 'cat-custom-1',
      code: 'LOGISTIK_PENGIRIMAN',
      groupName: '2. Kantor & Perangkat',
      name: 'Logistik & Pengiriman',
      examples: 'Kurir telat, paket perangkat proyek tertahan di ekspedisi',
      defaultDivision: CanonicalFunction.HRGA,
      defaultDivisionLabel: 'HRGA & Legal',
      sortOrder: 75,
      isActive: true,
      isSystemDefault: false,
    });

    const created = await service.createCategory('admin-1', {
      groupName: '2. Kantor & Perangkat',
      name: 'Logistik & Pengiriman',
      examples: 'Kurir telat, paket perangkat proyek tertahan di ekspedisi',
      defaultDivision: CanonicalFunction.HRGA,
      sortOrder: 75,
    });

    expect(created.code).toBe('LOGISTIK_PENGIRIMAN');
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actionCode: 'BLOCKER_CATEGORY_CREATED',
        }),
      }),
    );
  });

  it('blocks deactivating the fallback OTHER category', async () => {
    mockPrisma.blockerCategory.findUnique.mockResolvedValue({
      id: 'cat-other',
      code: 'OTHER',
      name: 'Kendala Lainnya',
      isActive: true,
    });

    await expect(
      service.updateCategory('admin-1', 'cat-other', { isActive: false }),
    ).rejects.toThrow(AppException);
  });

  it('blocks deactivating the very last active impact', async () => {
    mockPrisma.blockerImpactConfig.findUnique.mockResolvedValue({
      id: 'imp-last',
      code: 'TASK',
      name: 'Tugas Pribadi',
      isActive: true,
    });
    mockPrisma.blockerImpactConfig.count.mockResolvedValue(1);

    await expect(
      service.updateImpact('admin-1', 'imp-last', { isActive: false }),
    ).rejects.toThrow(AppException);
  });

  it('validates custom active category and rejects inactive category on new tickets', async () => {
    mockPrisma.blockerCategory.findMany.mockResolvedValue([
      { code: 'CUSTOM_OPS', name: 'Operasional Khusus', groupName: '2. Kantor', examples: 'Contoh', isActive: true },
      { code: 'OLD_CAT', name: 'Kategori Lama', groupName: '5. Lainnya', examples: 'Contoh', isActive: false },
    ]);

    await expect(service.validateCategoryCode('CUSTOM_OPS')).resolves.toBe('CUSTOM_OPS');
    await expect(service.validateCategoryCode('OLD_CAT')).rejects.toThrow(/dinonaktifkan/i);
    // Allowed when editing existing legacy ticket that already used OLD_CAT
    await expect(service.validateCategoryCode('OLD_CAT', 'OLD_CAT')).resolves.toBe('OLD_CAT');
  });

  it('validates 1-3 dynamic impacts and rejects duplicates or unknown codes', async () => {
    mockPrisma.blockerImpactConfig.findMany.mockResolvedValue([
      { code: 'TASK', name: 'Tugas Pribadi', meaning: 'M', examples: 'E', isActive: true },
      { code: 'BRAND_REPUTATION', name: 'Citra Merek', meaning: 'M2', examples: 'E2', isActive: true },
    ]);

    await expect(service.validateImpactCodes(['TASK', 'BRAND_REPUTATION'])).resolves.toEqual([
      'TASK',
      'BRAND_REPUTATION',
    ]);
    await expect(service.validateImpactCodes(['TASK', 'TASK'])).rejects.toThrow(/duplikat/i);
    await expect(service.validateImpactCodes(['UNKNOWN_CODE'])).rejects.toThrow(/tidak valid/i);
  });

  it('auto-generates unique taxonomy code with numeric suffix when base code already exists', async () => {
    mockPrisma.blockerCategory.findUnique
      .mockResolvedValueOnce({ id: 'old-cat', code: 'LOGISTIK_KANTOR' })
      .mockResolvedValueOnce(null);
    mockPrisma.blockerCategory.findMany.mockResolvedValue([
      {
        id: 'cat-1',
        code: 'OFFICE_FACILITY',
        groupName: '2. Kantor & Perangkat',
        groupOrder: 20,
        name: 'Fasilitas & Sarana Kantor',
        examples: 'Listrik mati',
        sortOrder: 30,
        isActive: true,
      },
    ]);
    mockPrisma.blockerCategory.create.mockImplementation(async ({ data }: any) => ({
      id: 'cat-new',
      ...data,
    }));

    const created = await service.createCategory('admin-1', {
      groupName: '2. Kantor & Perangkat',
      name: 'Logistik Kantor',
      examples: 'Pengiriman perlengkapan kerja tertunda di kurir',
    });

    expect(created.code).toBe('LOGISTIK_KANTOR_2');
    expect(created.groupOrder).toBe(20);
    expect(created.sortOrder).toBe(40);
  });

  it('rejects duplicate category or impact name (case-insensitive) cleanly', async () => {
    mockPrisma.blockerCategory.findMany.mockResolvedValue([
      {
        id: 'cat-1',
        code: 'NETWORK',
        groupName: '2. Kantor & Perangkat',
        groupOrder: 20,
        name: 'Jaringan & Koneksi',
        examples: 'WiFi putus',
        sortOrder: 10,
        isActive: true,
      },
    ]);

    await expect(
      service.createCategory('admin-1', {
        groupName: '2. Kantor & Perangkat',
        name: '  jaringan & koneksi  ',
        examples: 'Contoh duplikat nama kategori',
      }),
    ).rejects.toThrow(/sudah terdaftar/i);

    mockPrisma.blockerImpactConfig.findMany.mockResolvedValue([
      { code: 'TASK', name: 'Tugas Pribadi', meaning: 'M', examples: 'E', sortOrder: 10, isActive: true },
    ]);

    await expect(
      service.createImpact('admin-1', {
        name: 'tugas pribadi',
        meaning: 'Arti duplikat dampak',
        examples: 'Contoh duplikat dampak',
      }),
    ).rejects.toThrow(/sudah terdaftar/i);
  });

  it('sorts categories 2-level by groupOrder first, then per-group sortOrder, keeping OTHER last', async () => {
    mockPrisma.blockerCategory.findMany.mockResolvedValue([
      {
        id: 'c-other',
        code: 'OTHER',
        groupName: '5. Lainnya',
        groupOrder: 999,
        name: 'Kendala Lainnya',
        examples: 'Lainnya',
        sortOrder: 999,
        isActive: true,
      },
      {
        id: 'c-g2-2',
        code: 'WORK_DEVICE',
        groupName: '2. Kantor & Perangkat',
        groupOrder: 20,
        name: 'Perangkat Kerja',
        examples: 'Laptop rusak',
        sortOrder: 20,
        isActive: true,
      },
      {
        id: 'c-g1-1',
        code: 'TECHNICAL',
        groupName: '1. Teknis & Sistem',
        groupOrder: 10,
        name: 'Teknis & Kode Program',
        examples: 'Bug',
        sortOrder: 10,
        isActive: true,
      },
      {
        id: 'c-g2-1',
        code: 'NETWORK',
        groupName: '2. Kantor & Perangkat',
        groupOrder: 20,
        name: 'Jaringan & Koneksi',
        examples: 'Internet mati',
        sortOrder: 10,
        isActive: true,
      },
    ]);

    const pub = await service.getPublicTaxonomy();
    expect(pub.groups.map((g) => g.groupLabel)).toEqual([
      '1. Teknis & Sistem',
      '2. Kantor & Perangkat',
      '5. Lainnya',
    ]);
    expect(pub.categories.map((c) => c.code)).toEqual([
      'TECHNICAL',
      'NETWORK',
      'WORK_DEVICE',
      'OTHER',
    ]);

    const adminRes = await service.getAdminTaxonomy();
    expect(adminRes.groupsMeta.map((g) => g.groupName)).toEqual([
      '1. Teknis & Sistem',
      '2. Kantor & Perangkat',
      '5. Lainnya',
    ]);
  });

  it('reorders category groups while keeping 5. Lainnya / OTHER pinned at 999 and logs a valid UUID to AuditLog', async () => {
    const actorUuid = '11111111-1111-4111-8111-111111111111';
    await service.reorderCategoryGroups(actorUuid, {
      groups: [
        { groupName: '2. Kantor & Perangkat', groupOrder: 10 },
        { groupName: '1. Teknis & Sistem', groupOrder: 20 },
        { groupName: '5. Lainnya', groupOrder: 5 },
      ],
    });

    expect(mockPrisma.blockerCategory.updateMany).toHaveBeenCalledWith({
      where: { groupName: '2. Kantor & Perangkat' },
      data: { groupOrder: 10, updatedByUserId: actorUuid },
    });
    expect(mockPrisma.blockerCategory.updateMany).toHaveBeenCalledWith({
      where: { groupName: '5. Lainnya' },
      data: { groupOrder: 999, updatedByUserId: actorUuid },
    });
    expect(mockPrisma.blockerCategory.updateMany).toHaveBeenCalledWith({
      where: { code: 'OTHER' },
      data: { groupOrder: 999, sortOrder: 999 },
    });
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actionCode: 'BLOCKER_CATEGORY_GROUPS_REORDERED',
          relatedEntityId: expect.stringMatching(
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
          ),
        }),
      }),
    );
  });
});
