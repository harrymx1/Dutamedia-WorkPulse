import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useDivisionsStore, formatDynamicDivisionLabel } from './divisions';
import { apiClient } from '../api/client';

vi.mock('../api/client', () => ({
  apiClient: vi.fn(),
}));

describe('useDivisionsStore (Siklus D.4)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('memuat daftar divisi dari API dan memperbarui label dinamis secara instan', async () => {
    (apiClient as any).mockResolvedValueOnce({
      data: {
        data: [
          { id: '1', code: 'Marketing', name: 'Marketing & Branding', shortCode: 'MKT', sortOrder: 10, isActive: true, isSystemProtected: false },
          { id: '2', code: 'OldDiv', name: 'Divisi Lama', shortCode: 'OLD', sortOrder: 20, isActive: false, isSystemProtected: false },
        ],
      },
    });

    const store = useDivisionsStore();
    await store.fetchDivisions(true);

    expect(store.activeDivisions).toHaveLength(1);
    expect(store.defaultDivisionCode).toBe('Marketing');
    expect(store.formatLabel('Marketing')).toBe('Marketing & Branding');
    expect(store.formatLabel('OldDiv')).toBe('Divisi Lama');
    expect(formatDynamicDivisionLabel('Marketing')).toBe('Marketing & Branding');
  });

  it('createDivision otomatis menyegarkan daftar divisi admin & publik', async () => {
    (apiClient as any)
      .mockResolvedValueOnce({ data: { id: '3', code: 'Legal', name: 'Legal' } })
      .mockResolvedValueOnce({
        data: {
          data: [
            { id: '3', code: 'Legal', name: 'Legal', sortOrder: 10, isActive: true, isSystemProtected: false },
          ],
        },
      });

    const store = useDivisionsStore();
    await store.createDivision({ name: 'Legal', shortCode: 'LGL' });

    expect(apiClient).toHaveBeenNthCalledWith(
      1,
      '/v1/admin/organization/divisions',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(store.activeDivisions.map((d) => d.code)).toContain('Legal');
  });
});
