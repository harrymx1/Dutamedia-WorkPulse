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
});
