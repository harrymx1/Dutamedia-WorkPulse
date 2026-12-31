import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import DivisionManagementTab from './DivisionManagementTab.vue';
import { apiClient } from '../../api/client';

vi.mock('../../api/client', () => ({
  apiClient: vi.fn(),
}));

describe('DivisionManagementTab.vue (Siklus D.4)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('menampilkan tabel divisi beserta perlindungan Management dan menonaktifkan tombol hapus pada divisi dipakai', async () => {
    (apiClient as any).mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'd-mgt',
            code: 'Management',
            name: 'Management',
            shortCode: 'MGT',
            description: 'Direksi & Admin',
            sortOrder: 80,
            isActive: true,
            isSystemProtected: true,
            usage: {
              activeAssignments: 2,
              activePositions: 2,
              activeProjects: 0,
              activeTempReviewers: 0,
              activeBlockerCategories: 0,
              totalActiveUsage: 4,
              totalHistoricalUsage: 0,
              canDeactivate: false,
              canDelete: false,
              deactivateBlockReasons: ['Dilindungi'],
              deleteBlockReasons: ['Dilindungi'],
            },
          },
          {
            id: 'd-new',
            code: 'Marketing',
            name: 'Marketing',
            shortCode: 'MKT',
            description: 'Tim pemasaran',
            sortOrder: 90,
            isActive: true,
            isSystemProtected: false,
            usage: {
              activeAssignments: 0,
              activePositions: 0,
              activeProjects: 0,
              activeTempReviewers: 0,
              activeBlockerCategories: 0,
              totalActiveUsage: 0,
              totalHistoricalUsage: 0,
              canDeactivate: true,
              canDelete: true,
              deactivateBlockReasons: [],
              deleteBlockReasons: [],
            },
          },
        ],
      },
    });

    const wrapper = mount(DivisionManagementTab);
    await flushPromises();

    expect(wrapper.text()).toContain('Management');
    expect(wrapper.text()).toContain('Dilindungi Sistem');
    expect(wrapper.find('[data-testid="btn-delete-division-Management"]').attributes('disabled')).toBeDefined();
    expect(wrapper.find('[data-testid="btn-delete-division-Marketing"]').attributes('disabled')).toBeUndefined();
  });
});
