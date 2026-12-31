import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PositionStructureTab from './PositionStructureTab.vue';
import { apiClient } from '../../api/client';

vi.mock('../../api/client', () => ({
  apiClient: vi.fn(),
}));

describe('PositionStructureTab.vue (Siklus D.4)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('menampilkan keadaan kosong dengan 2 tombol (Tambah Posisi Pertama & Kelola Daftar Divisi)', async () => {
    (apiClient as any)
      .mockResolvedValueOnce({ data: { data: [] } })
      .mockResolvedValueOnce({ data: { data: [], tree: [], summary: { totalPositions: 0, filledPositions: 0, vacantPositions: 0 } } });

    const wrapper = mount(PositionStructureTab);
    await flushPromises();

    expect(wrapper.find('[data-testid="position-empty-state"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="btn-add-first-position"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="btn-empty-open-divisions"]').exists()).toBe(true);
  });

  it('merender pohon posisi dengan status Belum Terisi + Reviewer Sementara dan mengunci dropdown Divisi saat edit posisi terisi', async () => {
    const headDelivery = {
      id: 'pos-head-dlv',
      code: 'HEAD_DELIVERY',
      title: 'Head of Delivery',
      divisionCode: 'Delivery',
      divisionName: 'Delivery',
      defaultRole: 'HEAD',
      parentPositionId: null,
      parentPositionTitle: null,
      description: null,
      sortOrder: 10,
      isActive: true,
      holders: [],
      holderCount: 0,
      occupancyStatus: 'VACANT',
      temporaryHandlers: [{ userId: 'u-adi', fullName: 'Adi Setiawan', email: 'adi@gmail.com', expiryDate: '2027-06-30' }],
      activeChildCount: 1,
      inactiveChildCount: 0,
      historicalAssignmentCount: 0,
      canDeactivate: false,
      canDelete: false,
      deactivateBlockReasons: ['1 posisi bawahan aktif'],
      deleteBlockReasons: ['1 posisi bawahan aktif'],
      children: [
        {
          id: 'pos-pm',
          code: 'PROJECT_MGR',
          title: 'Project Manager',
          divisionCode: 'Delivery',
          divisionName: 'Delivery',
          defaultRole: 'PROJECT_MANAGER',
          parentPositionId: 'pos-head-dlv',
          parentPositionTitle: 'Head of Delivery',
          description: null,
          sortOrder: 20,
          isActive: true,
          holders: [
            {
              assignmentId: 'asg-1',
              userId: 'u-aisyah',
              fullName: 'Aisyaharani',
              email: 'aisyah@dutamedia.com',
              status: 'INVITED',
              employmentStatus: 'PERMANENT',
              role: 'PROJECT_MANAGER',
              jobTitle: 'Project Manager',
            },
          ],
          holderCount: 1,
          occupancyStatus: 'FILLED',
          temporaryHandlers: [],
          activeChildCount: 0,
          inactiveChildCount: 0,
          historicalAssignmentCount: 0,
          canDeactivate: false,
          canDelete: false,
          deactivateBlockReasons: ['1 karyawan aktif'],
          deleteBlockReasons: ['1 karyawan aktif'],
          children: [],
        },
      ],
    };

    (apiClient as any)
      .mockResolvedValueOnce({
        data: {
          data: [{ id: 'd1', code: 'Delivery', name: 'Delivery', sortOrder: 10, isActive: true, isSystemProtected: false }],
        },
      })
      .mockResolvedValueOnce({
        data: {
          data: [headDelivery, headDelivery.children[0]],
          tree: [headDelivery],
          summary: { totalPositions: 2, filledPositions: 1, vacantPositions: 1 },
        },
      });

    const wrapper = mount(PositionStructureTab);
    await flushPromises();

    expect(wrapper.text()).toContain('Head of Delivery');
    expect(wrapper.text()).toContain('Belum Terisi');
    expect(wrapper.text()).toContain('Ditangani sementara oleh:');
    expect(wrapper.text()).toContain('Adi Setiawan');
    expect(wrapper.text()).toContain('(Belum Aktivasi)');

    // Buka modal edit posisi terisi -> dropdown Divisi wajib terkunci (Audit #3)
    await wrapper.find('[data-testid="btn-edit-position-PROJECT_MGR"]').trigger('click');
    expect(wrapper.find('[data-testid="select-position-division"]').attributes('disabled')).toBeDefined();
    expect(wrapper.find('[data-testid="division-locked-hint"]').exists()).toBe(true);
  });
});
