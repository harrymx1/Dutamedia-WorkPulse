import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import BlockerTaxonomyAdminView from './BlockerTaxonomyAdminView.vue';
import * as clientModule from '../../api/client';

vi.mock('../../components/TopBar.vue', () => ({
  default: {
    props: ['breadcrumb'],
    template: '<div class="topbar-stub">{{ breadcrumb }}</div>',
  },
}));

describe('BlockerTaxonomyAdminView.vue (Gelombang 2B — Master Kategori & Dampak Blocker)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('memuat daftar kategori & dampak dari API dan mendukung perpindahan tab serta pembuatan kategori baru', async () => {
    const spy = vi.spyOn(clientModule, 'apiClient').mockImplementation(async (endpoint: string, options?: any) => {
      if (endpoint === '/admin/blocker-taxonomy') {
        return {
          data: {
            categories: [
              {
                id: 'cat-1',
                code: 'TECHNICAL',
                groupName: '1. Teknis & Sistem',
                groupOrder: 10,
                name: 'Teknis & Kode Program',
                examples: 'Bug aplikasi, error kode',
                defaultDivision: null,
                defaultDivisionLabel: null,
                sortOrder: 10,
                isActive: true,
                isSystemDefault: true,
                ticketCount: 4,
                activeOwner: {
                  assignmentId: 'own-1',
                  userId: 'usr-tech',
                  fullName: 'Bambang Pratama',
                  email: 'lead.tech@dutamedia.com',
                  assignmentReason: 'Lead teknis',
                  effectiveDate: '2026-11-18',
                },
              },
              {
                id: 'cat-2',
                code: 'NETWORK',
                groupName: '2. Kantor & Perangkat',
                groupOrder: 20,
                name: 'Jaringan & Koneksi',
                examples: 'Internet mati',
                defaultDivision: null,
                defaultDivisionLabel: null,
                sortOrder: 10,
                isActive: true,
                isSystemDefault: true,
                ticketCount: 1,
                activeOwner: null,
              },
              {
                id: 'cat-other',
                code: 'OTHER',
                groupName: '5. Lainnya',
                groupOrder: 999,
                name: 'Kendala Lainnya',
                examples: 'Kendala umum',
                defaultDivision: null,
                defaultDivisionLabel: null,
                sortOrder: 999,
                isActive: true,
                isSystemDefault: true,
                ticketCount: 0,
                activeOwner: null,
              },
            ],
            groupsMeta: [
              { groupName: '1. Teknis & Sistem', groupOrder: 10, count: 1, isFallbackGroup: false },
              { groupName: '2. Kantor & Perangkat', groupOrder: 20, count: 1, isFallbackGroup: false },
              { groupName: '5. Lainnya', groupOrder: 999, count: 1, isFallbackGroup: true },
            ],
            impacts: [
              {
                id: 'imp-1',
                code: 'PRODUCTION',
                name: 'Layanan Langsung Pengguna',
                meaning: 'Sistem aktif klien mengalami gangguan',
                examples: 'Server website klien mati',
                sortOrder: 60,
                isActive: true,
                isSystemDefault: true,
                ticketCount: 2,
              },
            ],
            existingGroups: ['1. Teknis & Sistem', '2. Kantor & Perangkat', '4. Pihak Luar, Uang & Hukum'],
            divisionOptions: [{ value: 'HRGA', label: 'HRGA & Legal' }],
            eligibleOwners: [
              {
                id: 'usr-tech',
                fullName: 'Bambang Pratama',
                email: 'lead.tech@dutamedia.com',
                jobTitle: 'Technical Lead',
                function: 'Engineering',
              },
            ],
          },
        };
      }
      if (endpoint === '/admin/blocker-taxonomy/categories' && options?.method === 'POST') {
        return { data: { id: 'cat-new', code: 'LOGISTIK_KANTOR' } };
      }
      return { data: {} };
    });

    const wrapper = mount(BlockerTaxonomyAdminView);
    await flushPromises();

    expect(wrapper.find('.topbar-stub').text()).toBe('Administration / Kategori & Dampak Blocker');
    expect(wrapper.text()).toContain('Teknis & Kode Program');
    expect(wrapper.text()).toContain('Bambang Pratama');

    // Buka modal tambah kategori baru — pastikan field Kode Sistem TIDAK tampil (#1)
    await wrapper.find('[data-testid="btn-add-category"]').trigger('click');
    const modal = wrapper.find('.modal-card');
    expect(modal.exists()).toBe(true);
    expect(modal.text()).not.toContain('Kode Sistem');

    const inputs = modal.findAll('input');
    await inputs[0].setValue('Logistik Kantor');
    const groupSelect = modal.find('[data-testid="cat-group-select"]');
    expect(groupSelect.findAll('option').length).toBe(4); // 3 kelompok + Buat Kelompok Baru
    await groupSelect.setValue('2. Kantor & Perangkat');
    await modal.find('textarea').setValue('Kurir pengiriman perangkat proyek terlambat datang');
    await modal.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(spy).toHaveBeenCalledWith(
      '/admin/blocker-taxonomy/categories',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"groupName":"2. Kantor & Perangkat"'),
      }),
    );

    // Uji pengurutan kelompok (Kelompok #2 Naik ke posisi #1)
    await wrapper.find('[data-testid="btn-move-group-up-1"]').trigger('click');
    await flushPromises();
    expect(spy).toHaveBeenCalledWith(
      '/admin/blocker-taxonomy/groups/reorder',
      expect.objectContaining({
        method: 'PATCH',
      }),
    );

    // Pindah ke tab Dampak Kendala & cek modal Tambah Dampak juga tanpa Kode Sistem
    await wrapper.find('[data-testid="tab-impacts"]').trigger('click');
    expect(wrapper.text()).toContain('Layanan Langsung Pengguna');
    await wrapper.find('[data-testid="btn-add-impact"]').trigger('click');
    expect(wrapper.find('.modal-card').text()).not.toContain('Kode Sistem');
  });
});
