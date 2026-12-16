import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import WorkWeightExamplesView from './WorkWeightExamplesView.vue';
import * as clientModule from '../../api/client';

vi.mock('../../components/TopBar.vue', () => ({
  default: {
    props: ['breadcrumb'],
    template: '<div class="topbar-stub">{{ breadcrumb }}</div>',
  },
}));

describe('WorkWeightExamplesView.vue (Fase 3.1 — Contoh Bobot Pekerjaan Divisi)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('memuat daftar contoh untuk HRGA, mendukung perpindahan divisi, tambah contoh, dan hapus contoh', async () => {
    const spy = vi.spyOn(clientModule, 'apiClient').mockImplementation(
      async (endpoint: string, options?: any) => {
        if (
          endpoint === '/points/examples/manage' ||
          endpoint === '/points/examples/manage?function=Engineering'
        ) {
          return {
            data: {
              canManageAllDivisions: true,
              selectedDivision: 'Engineering',
              selectedDivisionLabel: 'Engineering',
              availableDivisions: [
                { value: 'Engineering', label: 'Engineering' },
                { value: 'Finance', label: 'Finance' },
              ],
              basePoints: { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 },
              selectedCounts: { LOW: 1, MEDIUM: 1, HIGH: 0, VERY_HIGH: 0 },
              divisionSummaries: [
                {
                  function: 'Engineering',
                  divisionLabel: 'Engineering',
                  counts: { LOW: 1, MEDIUM: 1, HIGH: 0, VERY_HIGH: 0 },
                  total: 2,
                },
                {
                  function: 'Finance',
                  divisionLabel: 'Finance',
                  counts: { LOW: 0, MEDIUM: 0, HIGH: 0, VERY_HIGH: 0 },
                  total: 0,
                },
              ],
              items: [
                {
                  id: 'ex-1',
                  function: 'Engineering',
                  weight: 'LOW',
                  roleTitleScope: null,
                  exampleText: 'Memperbaiki teks label tombol pada 1 halaman',
                  hintNote: 'Screenshot before-after',
                  sortOrder: 10,
                  isActive: true,
                  isSystemDefault: true,
                },
                {
                  id: 'ex-2',
                  function: 'Engineering',
                  weight: 'MEDIUM',
                  roleTitleScope: 'Frontend Developer',
                  exampleText: 'Membuat halaman formulir lengkap dengan validasi',
                  hintNote: 'Lolos uji dasar',
                  sortOrder: 20,
                  isActive: true,
                  isSystemDefault: false,
                },
              ],
            },
          };
        }
        if (endpoint === '/points/examples/manage?function=Finance') {
          return {
            data: {
              canManageAllDivisions: true,
              selectedDivision: 'Finance',
              selectedDivisionLabel: 'Finance',
              availableDivisions: [
                { value: 'Engineering', label: 'Engineering' },
                { value: 'Finance', label: 'Finance' },
              ],
              basePoints: { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 },
              selectedCounts: { LOW: 0, MEDIUM: 0, HIGH: 0, VERY_HIGH: 0 },
              divisionSummaries: [],
              items: [],
            },
          };
        }
        if (endpoint === '/points/examples' && options?.method === 'POST') {
          return { data: { id: 'ex-created' } };
        }
        if (endpoint === '/points/examples/seed-division' && options?.method === 'POST') {
          return { data: { function: 'Finance', insertedCount: 11 } };
        }
        if (endpoint === '/points/examples/ex-1' && options?.method === 'DELETE') {
          return { data: { success: true, deletedId: 'ex-1' } };
        }
        return { data: {} };
      },
    );

    const wrapper = mount(WorkWeightExamplesView);
    await flushPromises();

    expect(wrapper.find('[data-testid="select-division"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Low (+5 poin)');
    expect(wrapper.text()).toContain('Memperbaiki teks label tombol pada 1 halaman');
    expect(wrapper.text()).toContain('Khusus: Frontend Developer');

    // Tambah contoh baru
    await wrapper.find('[data-testid="btn-add-example"]').trigger('click');
    await wrapper.find('[data-testid="input-example-weight"]').setValue('HIGH');
    await wrapper.find('[data-testid="input-example-text"]').setValue('Integrasi layanan pihak luar + uji menyeluruh');
    await wrapper.find('.modal-form').trigger('submit.prevent');
    await flushPromises();

    expect(spy).toHaveBeenCalledWith(
      '/points/examples',
      expect.objectContaining({ method: 'POST' }),
    );

    // Hapus contoh ex-1
    await wrapper.find('[data-testid="btn-delete-example-ex-1"]').trigger('click');
    await wrapper.find('[data-testid="btn-confirm-delete-example"]').trigger('click');
    await flushPromises();

    expect(spy).toHaveBeenCalledWith(
      '/points/examples/ex-1',
      expect.objectContaining({ method: 'DELETE' }),
    );

    // Pindah ke divisi Finance yang kosong lalu isi contoh awal
    await wrapper.find('[data-testid="select-division"]').setValue('Finance');
    await flushPromises();

    expect(wrapper.find('[data-testid="btn-seed-division"]').exists()).toBe(true);
    await wrapper.find('[data-testid="btn-seed-division"]').trigger('click');
    await flushPromises();

    expect(spy).toHaveBeenCalledWith(
      '/points/examples/seed-division',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ function: 'Finance' }),
      }),
    );
  });

  it('mengunci pemilih divisi saat pengguna berperan HEAD dan tidak menampilkan dropdown lintas divisi', async () => {
    vi.spyOn(clientModule, 'apiClient').mockResolvedValue({
      data: {
        canManageAllDivisions: false,
        selectedDivision: 'Delivery',
        selectedDivisionLabel: 'Delivery',
        availableDivisions: [{ value: 'Delivery', label: 'Delivery' }],
        basePoints: { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 },
        selectedCounts: { LOW: 2, MEDIUM: 1, HIGH: 0, VERY_HIGH: 0 },
        divisionSummaries: [
          {
            function: 'Delivery',
            divisionLabel: 'Delivery',
            counts: { LOW: 2, MEDIUM: 1, HIGH: 0, VERY_HIGH: 0 },
            total: 3,
          },
        ],
        items: [],
      },
    });

    const wrapper = mount(WorkWeightExamplesView);
    await flushPromises();

    expect(wrapper.find('[data-testid="select-division"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="locked-division-badge"]').text()).toContain('Delivery (Divisi Anda)');
  });
});
