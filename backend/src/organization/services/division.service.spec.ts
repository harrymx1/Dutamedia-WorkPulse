import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DivisionService } from './division.service';
import {
  DEFAULT_ORGANIZATION_DIVISIONS,
  formatDivisionLabel,
  getActiveDivisionCodes,
} from '../constants/division.defaults';

describe('DivisionService (Siklus D.2)', () => {
  let service: DivisionService;
  let prismaMock: any;

  const baseDivisions = DEFAULT_ORGANIZATION_DIVISIONS.map((d, idx) => ({
    id: `div-${idx + 1}`,
    ...d,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));

  beforeEach(() => {
    prismaMock = {
      organizationDivision: {
        findMany: vi.fn().mockResolvedValue(baseDivisions),
        findUnique: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(baseDivisions.length),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      organizationalAssignment: { count: vi.fn().mockResolvedValue(0) },
      organizationPosition: { count: vi.fn().mockResolvedValue(0) },
      projectAuthorityMapping: { count: vi.fn().mockResolvedValue(0) },
      temporaryReviewerAssignment: { count: vi.fn().mockResolvedValue(0) },
      blockerCategory: {
        count: vi.fn().mockResolvedValue(0),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      workWeightExample: { count: vi.fn().mockResolvedValue(0) },
      blockerTicket: { count: vi.fn().mockResolvedValue(0) },
      aiWeightEvaluation: { count: vi.fn().mockResolvedValue(0) },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
      $transaction: vi.fn().mockImplementation((cb) => cb(prismaMock)),
    };

    service = new DivisionService(prismaMock);
  });

  it('onModuleInit tetap aman memakai 8 divisi bawaan bila DB belum siap', async () => {
    prismaMock.organizationDivision.findMany.mockRejectedValueOnce(new Error('table missing'));
    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(getActiveDivisionCodes()).toContain('Engineering');
    expect(formatDivisionLabel('OperationsInfrastructure')).toBe('Operations & Infrastructure');
  });

  it('membuat divisi baru dengan kode otomatis unik, sortOrder otomatis, dan AuditLog', async () => {
    const createdDiv = {
      id: 'div-mkt',
      code: 'Marketing',
      name: 'Marketing',
      shortCode: 'MKT',
      description: 'Tim pemasaran',
      sortOrder: 90,
      isActive: true,
      isSystemProtected: false,
    };
    prismaMock.organizationDivision.create.mockResolvedValue(createdDiv);
    prismaMock.organizationDivision.findMany
      .mockResolvedValueOnce(baseDivisions)
      .mockResolvedValueOnce([...baseDivisions, createdDiv]);

    const res = await service.createDivision(
      { name: 'Marketing', shortCode: 'mkt', description: 'Tim pemasaran' },
      'admin-1',
    );

    expect(res.code).toBe('Marketing');
    expect(prismaMock.organizationDivision.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          code: 'Marketing',
          name: 'Marketing',
          shortCode: 'MKT',
          sortOrder: 90,
        }),
      }),
    );
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ actionCode: 'ORGANIZATION_DIVISION_CREATED' }),
      }),
    );
    expect(formatDivisionLabel('Marketing')).toBe('Marketing');
  });

  it('menolak pembuatan divisi jika nama sama (case-insensitive)', async () => {
    await expect(
      service.createDivision({ name: 'engineering' }, 'admin-1'),
    ).rejects.toThrow(/sudah terdaftar/i);
  });

  it('mengubah nama divisi menyinkronkan blocker_categories.default_division_label (Audit #4)', async () => {
    const salesDiv = baseDivisions.find((d) => d.code === 'Sales')!;
    const renamed = { ...salesDiv, name: 'Commercial & Sales' };
    prismaMock.organizationDivision.findUnique.mockResolvedValue(salesDiv);
    prismaMock.organizationDivision.update.mockResolvedValue(renamed);
    prismaMock.organizationDivision.findMany
      .mockResolvedValueOnce(baseDivisions)
      .mockResolvedValueOnce(baseDivisions.map((d) => (d.code === 'Sales' ? renamed : d)));

    const res = await service.updateDivision(
      salesDiv.id,
      { name: 'Commercial & Sales' },
      'admin-1',
    );

    expect(res.name).toBe('Commercial & Sales');
    expect(prismaMock.blockerCategory.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { defaultDivision: 'Sales' },
        data: expect.objectContaining({ defaultDivisionLabel: 'Commercial & Sales' }),
      }),
    );
    expect(formatDivisionLabel('Sales')).toBe('Commercial & Sales');
  });

  it('menolak menonaktifkan atau menghapus divisi Management (dilindungi sistem)', async () => {
    const mgtDiv = baseDivisions.find((d) => d.code === 'Management')!;
    prismaMock.organizationDivision.findUnique.mockResolvedValue(mgtDiv);

    await expect(
      service.updateDivision(mgtDiv.id, { isActive: false }, 'admin-1'),
    ).rejects.toThrow(/dilindungi/i);

    await expect(service.deleteDivision(mgtDiv.id, 'admin-1')).rejects.toThrow(/dilindungi/i);
  });

  it('Tingkat 1: menolak nonaktifkan & hapus divisi yang masih dipakai aktif dengan rincian angka', async () => {
    const salesDiv = baseDivisions.find((d) => d.code === 'Sales')!;
    prismaMock.organizationDivision.findUnique.mockResolvedValue(salesDiv);
    prismaMock.organizationalAssignment.count.mockResolvedValue(3);
    prismaMock.organizationPosition.count.mockResolvedValue(2);

    await expect(
      service.updateDivision(salesDiv.id, { isActive: false }, 'admin-1'),
    ).rejects.toThrow(/3 karyawan aktif, 2 posisi aktif/i);

    await expect(service.deleteDivision(salesDiv.id, 'admin-1')).rejects.toThrow(
      /3 karyawan aktif, 2 posisi aktif/i,
    );
  });

  it('Tingkat 2: divisi tanpa pemakaian aktif tetapi punya riwayat lama boleh dinonaktifkan, ditolak hapus permanen', async () => {
    const salesDiv = baseDivisions.find((d) => d.code === 'Sales')!;
    prismaMock.organizationDivision.findUnique.mockResolvedValue(salesDiv);
    // 0 active, 5 historical workWeightExamples
    prismaMock.workWeightExample.count.mockResolvedValue(5);
    prismaMock.organizationDivision.update.mockResolvedValue({ ...salesDiv, isActive: false });

    await expect(service.deleteDivision(salesDiv.id, 'admin-1')).rejects.toThrow(
      /Gunakan tombol Nonaktifkan/i,
    );

    const updated = await service.updateDivision(salesDiv.id, { isActive: false }, 'admin-1');
    expect(updated.isActive).toBe(false);
  });

  it('Tingkat 3: divisi dengan 0 pemakaian aktif dan 0 riwayat boleh dihapus permanen', async () => {
    const unusedDiv = {
      id: 'div-unused',
      code: 'Experimental',
      name: 'Experimental',
      shortCode: 'EXP',
      description: null,
      sortOrder: 99,
      isActive: true,
      isSystemProtected: false,
    };
    prismaMock.organizationDivision.findUnique.mockResolvedValue(unusedDiv);
    prismaMock.organizationDivision.delete.mockResolvedValue(unusedDiv);

    const res = await service.deleteDivision(unusedDiv.id, 'admin-1');
    expect(res.deleted).toBe(true);
    expect(prismaMock.organizationDivision.delete).toHaveBeenCalledWith({
      where: { id: unusedDiv.id },
    });
  });
});
