import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import OrgMappingView from './OrgMappingView.vue';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';

describe('OrgMappingView.vue (WP-EP03-TK007 / Prototipe 15)', () => {
  let router: any;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    setActivePinia(createPinia());
    fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/v1/organization/divisions') || url.includes('/v1/admin/organization/divisions')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              data: [
                { id: 'd1', code: 'Delivery', name: 'Delivery', shortCode: 'DLV', sortOrder: 10, isActive: true, isSystemProtected: false },
                { id: 'd2', code: 'Engineering', name: 'Engineering', shortCode: 'ENG', sortOrder: 20, isActive: true, isSystemProtected: false },
                { id: 'd3', code: 'OperationsInfrastructure', name: 'Operations & Infrastructure', shortCode: 'OPS', sortOrder: 30, isActive: true, isSystemProtected: false },
                { id: 'd4', code: 'RnD', name: 'R&D & Technical Advisory', shortCode: 'R&D', sortOrder: 40, isActive: true, isSystemProtected: false },
                { id: 'd5', code: 'Sales', name: 'Sales', shortCode: 'SLS', sortOrder: 50, isActive: true, isSystemProtected: false },
                { id: 'd6', code: 'Finance', name: 'Finance', shortCode: 'FIN', sortOrder: 60, isActive: true, isSystemProtected: false },
                { id: 'd7', code: 'HRGA', name: 'HR & GA', shortCode: 'HRGA', sortOrder: 70, isActive: true, isSystemProtected: false },
                { id: 'd8', code: 'Management', name: 'Management', shortCode: 'MGT', sortOrder: 80, isActive: true, isSystemProtected: true },
              ],
            },
          }),
        });
      }
      if (url.includes('/v1/admin/organization/positions') || url.includes('/v1/organization/positions')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              data: [],
              tree: [],
              summary: { totalPositions: 0, filledPositions: 0, vacantPositions: 0 },
            },
          }),
        });
      }
      if (url.includes('/v1/admin/organization/assignments')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              data: [
                {
                  id: 'asg-1',
                  userId: 'u-1',
                  jobTitle: 'Head of Engineering',
                  role: 'HEAD',
                  function: 'Engineering',
                  employmentStatus: 'PERMANENT',
                  directManagerId: null,
                  effectiveDate: '2026-01-01',
                  endDate: null,
                  assignmentReason: 'Penugasan awal',
                  user: { id: 'u-1', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
                  directManager: null,
                },
                {
                  id: 'asg-2',
                  userId: 'u-2',
                  jobTitle: 'Frontend Developer',
                  role: 'EMPLOYEE',
                  function: 'Delivery',
                  employmentStatus: 'CONTRACT',
                  directManagerId: 'u-1',
                  effectiveDate: '2026-01-01',
                  endDate: '2025-12-31',
                  assignmentReason: 'Riwayat penugasan lama',
                  user: { id: 'u-2', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
                  directManager: { id: 'u-1', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
                },
              ],
            },
          }),
        });
      }
      if (url.includes('/v1/admin/project-authorities')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              data: [
                {
                  id: 'pa-1',
                  projectCode: 'PRJ-PORTAL',
                  projectName: 'Dutamedia Client Portal v2.4',
                  projectManagerId: 'u-3',
                  escalationReviewerId: 'u-1',
                  involvedFunction: 'Delivery',
                  involvedFunctions: ['Delivery', 'Engineering'],
                  effectiveDate: '2026-01-01',
                  endDate: null,
                  assignmentReason: 'Lead portal',
                  projectManager: { id: 'u-3', fullName: 'Dimas Prakoso', email: 'pm@dutamedia.com' },
                  escalationReviewer: { id: 'u-1', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
                },
              ],
            },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: {
            data: [
              { id: 'u-1', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com', employmentStatus: 'PERMANENT' },
              { id: 'u-3', fullName: 'Dimas Prakoso', email: 'pm@dutamedia.com', employmentStatus: 'PERMANENT' },
            ],
          },
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/', component: { template: '<div>Dashboard</div>' } },
        { path: '/admin/organization', component: OrgMappingView },
        { path: '/admin/users', component: { template: '<div>Users</div>' } },
        { path: '/admin/temporary-reviewers', component: { template: '<div>Reviewers</div>' } },
        { path: '/profile', component: { template: '<div>Profile</div>' } },
      ],
    });
  });

  it('renders 4-tab layout with Bagan & Posisi default, switches to Penugasan Karyawan, and formats Indonesian role labels', async () => {
    const wrapper = mount(OrgMappingView, {
      global: {
        plugins: [router],
      },
    });

    await flushPromises();

    expect(wrapper.text()).toContain('Struktur Organisasi & Kewenangan Proyek');
    expect(wrapper.text()).not.toContain('(/admin/organization)');
    expect(wrapper.find('[data-testid="tab-positions"]').classes()).toContain('active');
    expect(wrapper.find('[data-testid="position-structure-tab"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Bagan & Posisi');
    expect(wrapper.text()).toContain('Penugasan Karyawan');
    expect(wrapper.text()).toContain('Daftar Divisi');
    expect(wrapper.text()).toContain('Kewenangan Proyek');

    await wrapper.find('[data-testid="tab-assignments"]').trigger('click');
    await flushPromises();
    await wrapper.find('#orgStatusFilter').setValue('ALL');
    await flushPromises();

    expect(wrapper.text()).toContain('Kepala Divisi');
    expect(wrapper.text()).toContain('Karyawan');
    expect(wrapper.find('.role-badge').text()).toBe('Kepala Divisi');

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/v1/admin/organization/assignments?'),
      expect.anything(),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/v1/admin/project-authorities?limit=100'),
      expect.anything(),
    );
  });

  it('filters assignments by search, division, and status, and opens in-app confirmation modal on Tutup Wewenang', async () => {
    const wrapper = mount(OrgMappingView, {
      global: {
        plugins: [router],
      },
    });

    await flushPromises();
    await wrapper.find('[data-testid="tab-assignments"]').trigger('click');
    await flushPromises();

    // Default status filter adalah ACTIVE -> 1 baris aktif
    expect(wrapper.findAll('tbody tr')).toHaveLength(1);
    expect(wrapper.text()).toContain('Arif Budiman');

    await wrapper.find('#orgStatusFilter').setValue('ALL');
    await flushPromises();
    expect(wrapper.findAll('tbody tr')).toHaveLength(2);

    await wrapper.find('#orgSearchInput').setValue('tidak-ada');
    expect(wrapper.text()).toContain('Tidak Ada Penugasan yang Cocok');
    await wrapper.find('.btn-reset-filter').trigger('click');
    expect(wrapper.findAll('tbody tr')).toHaveLength(2);

    await wrapper.find('[data-testid="tab-projects"]').trigger('click');
    expect(wrapper.text()).toContain('Tetapkan Wewenang Proyek');

    await wrapper.find('.btn-end-pa').trigger('click');
    expect(wrapper.find('.modal-confirm-box').exists()).toBe(true);
    expect(wrapper.text()).toContain('Konfirmasi Tutup Wewenang Proyek');
    expect(wrapper.text()).toContain('Dutamedia Client Portal v2.4 (PRJ-PORTAL)');
  });

  it('rejects Project Authority submission when Project Manager and Pengarah Proyek are identical', async () => {
    const wrapper = mount(OrgMappingView, {
      global: {
        plugins: [router],
      },
    });

    await flushPromises();

    await wrapper.find('[data-testid="tab-projects"]').trigger('click');
    await wrapper.find('.header-actions .btn-primary').trigger('click');

    // Alasan penunjukan tidak tampil di mode tambah proyek baru
    expect(wrapper.find('#pa-reason').exists()).toBe(false);

    await wrapper.find('#pa-name').setValue('Proyek Duplikat');
    // Kode proyek terisi otomatis dari nama proyek
    expect((wrapper.find('#pa-code').element as HTMLInputElement).value).toBe('PROY-DUPL');

    await wrapper.find('#pa-pm').setValue('u-1');
    await wrapper.find('#pa-rev').setValue('u-1');
    await wrapper.find('form').trigger('submit.prevent');

    expect(wrapper.find('.alert-banner.error').text()).toContain(
      'Project Manager dan Pengarah Proyek tidak boleh dijabat oleh orang yang sama.',
    );
  });

  it('supports editing an active project with locked projectCode, multi-divisions, and optional reason', async () => {
    const wrapper = mount(OrgMappingView, {
      global: {
        plugins: [router],
      },
    });

    await flushPromises();

    await wrapper.find('[data-testid="tab-projects"]').trigger('click');
    expect(wrapper.text()).toContain('PENGARAH PROYEK');
    expect(wrapper.text()).toContain('DIVISI TERLIBAT');

    await wrapper.find('[data-testid="btn-edit-pa"]').trigger('click');

    expect(wrapper.text()).toContain('Ubah Proyek & Penanggung Jawab');
    expect((wrapper.find('#pa-code').element as HTMLInputElement).disabled).toBe(true);
    expect(wrapper.find('#pa-reason').exists()).toBe(true);

    await wrapper.find('#pa-name').setValue('Dutamedia Client Portal v2.5');
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/v1/admin/project-authorities/pa-1'),
      expect.objectContaining({
        method: 'PATCH',
      }),
    );
  });

  it('immediately shows Ditutup badge instead of Tutup Wewenang button when project authority endDate equals today WIB', async () => {
    const { getTodayIsoWib } = await import('../../utils/dateTime');
    const todayIso = getTodayIsoWib();

    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (url.includes('/v1/admin/project-authorities')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              data: [
                {
                  id: 'pa-closed-today',
                  projectCode: 'PRJ-TEST',
                  projectName: 'Proyek Uji Mode Dashboard',
                  projectManagerId: 'u-1',
                  escalationReviewerId: 'u-3',
                  involvedFunction: 'Engineering',
                  effectiveDate: todayIso,
                  endDate: todayIso,
                  assignmentReason: 'Uji tutup wewenang hari ini',
                  projectManager: { id: 'u-1', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
                  escalationReviewer: { id: 'u-3', fullName: 'Dimas Prakoso', email: 'pm@dutamedia.com' },
                },
              ],
            },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: { data: [] },
        }),
      });
    }));

    const wrapper = mount(OrgMappingView, {
      global: { plugins: [router] },
    });

    await flushPromises();
    await wrapper.find('[data-testid="tab-projects"]').trigger('click');

    expect(wrapper.find('[data-testid="pa-closed-badge"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="pa-closed-badge"]').text()).toBe('Ditutup');
    expect(wrapper.find('.btn-end-pa').exists()).toBe(false);

    vi.unstubAllGlobals();
  });

  it('sends valid division codes (OperationsInfrastructure, RnD) and displays readable division labels', async () => {
    const wrapper = mount(OrgMappingView, {
      global: { plugins: [router] },
    });

    await flushPromises();
    await wrapper.find('[data-testid="tab-projects"]').trigger('click');
    await wrapper.find('.header-actions .btn-primary').trigger('click');

    await wrapper.find('#pa-name').setValue('WorkPulse Dutamedia');
    await wrapper.find('#pa-pm').setValue('u-3');
    await wrapper.find('#pa-rev').setValue('u-1');

    const opsCheckbox = wrapper.find('input[type="checkbox"][value="OperationsInfrastructure"]');
    const rndCheckbox = wrapper.find('input[type="checkbox"][value="RnD"]');
    expect(opsCheckbox.exists()).toBe(true);
    expect(rndCheckbox.exists()).toBe(true);

    await opsCheckbox.setValue(true);
    await rndCheckbox.setValue(true);
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    const postCall = fetchMock.mock.calls.find(
      ([url, opts]) => String(url).includes('/v1/admin/project-authorities') && opts?.method === 'POST',
    );
    expect(postCall).toBeDefined();
    const body = JSON.parse(String(postCall?.[1]?.body));
    expect(body.involvedFunctions).toEqual(
      expect.arrayContaining(['Delivery', 'OperationsInfrastructure', 'RnD']),
    );
    expect(body.involvedFunctions).not.toContain('Operations & Infrastructure');
    expect(body.involvedFunctions).not.toContain('R&D');
  });

  it('does not display point target tier labels or dropdown in org mapping page and does not send pointTargetTier on submit', async () => {
    const wrapper = mount(OrgMappingView, {
      global: { plugins: [router] },
    });

    await flushPromises();
    await wrapper.find('[data-testid="tab-assignments"]').trigger('click');
    await flushPromises();

    expect(wrapper.text()).not.toContain('350 poin');
    expect(wrapper.text()).not.toContain('500 poin');
    expect(wrapper.text()).not.toContain('Dikecualikan Target Poin');
    expect(wrapper.text()).not.toContain('Kelompok Target Poin');

    await wrapper.find('.header-actions .btn-primary').trigger('click');
    expect(wrapper.find('[data-testid="select-org-point-tier"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('Kelompok Target Poin');

    await wrapper.find('#asg-title').setValue('Junior Backend Developer');
    await wrapper.find('#asg-reason').setValue('Penugasan staf level Junior');
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    const postCall = fetchMock.mock.calls.find(
      ([url, opts]) => String(url).includes('/v1/admin/organization/assignments') && opts?.method === 'POST',
    );
    expect(postCall).toBeDefined();
    const sent = JSON.parse(String(postCall?.[1]?.body));
    expect(sent).not.toHaveProperty('pointTargetTier');
  });

  it('places Intern/Kontrak badges below email in column 1, omits Karyawan Tetap label, and keeps column 2 free of employment status text', async () => {
    const baseImpl = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url: string, opts?: any) => {
      if (url.includes('/v1/organization/divisions') || url.includes('/v1/admin/organization/divisions')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              data: [
                { id: 'd1', code: 'Delivery', name: 'Delivery', shortCode: 'DLV', sortOrder: 10, isActive: true, isSystemProtected: false },
                { id: 'd2', code: 'Engineering', name: 'Engineering', shortCode: 'ENG', sortOrder: 20, isActive: true, isSystemProtected: false },
                { id: 'd3', code: 'OperationsInfrastructure', name: 'Operations & Infrastructure', shortCode: 'OPS', sortOrder: 30, isActive: true, isSystemProtected: false },
                { id: 'd4', code: 'RnD', name: 'R&D & Technical Advisory', shortCode: 'R&D', sortOrder: 40, isActive: true, isSystemProtected: false },
                { id: 'd5', code: 'Sales', name: 'Sales', shortCode: 'SLS', sortOrder: 50, isActive: true, isSystemProtected: false },
                { id: 'd6', code: 'Finance', name: 'Finance', shortCode: 'FIN', sortOrder: 60, isActive: true, isSystemProtected: false },
                { id: 'd7', code: 'HRGA', name: 'HR & GA', shortCode: 'HRGA', sortOrder: 70, isActive: true, isSystemProtected: false },
                { id: 'd8', code: 'Management', name: 'Management', shortCode: 'MGT', sortOrder: 80, isActive: true, isSystemProtected: true },
              ],
            },
          }),
        });
      }
      if (url.includes('/v1/admin/organization/positions') || url.includes('/v1/organization/positions')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              data: [],
              tree: [],
              summary: { totalPositions: 0, filledPositions: 0, vacantPositions: 0 },
            },
          }),
        });
      }
      if (url.includes('/v1/admin/organization/assignments')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              data: [
                {
                  id: 'asg-perm',
                  userId: 'u-perm',
                  jobTitle: 'Sales Executive',
                  role: 'EMPLOYEE',
                  function: 'Sales',
                  employmentStatus: 'PERMANENT',
                  directManagerId: null,
                  effectiveDate: '2026-11-01',
                  endDate: null,
                  assignmentReason: 'Staf tetap',
                  user: { id: 'u-perm', fullName: 'Bayu Santoso', email: 'sales.bd@dutamedia.com' },
                  directManager: null,
                },
                {
                  id: 'asg-contract',
                  userId: 'u-contract',
                  jobTitle: 'Frontend Developer',
                  role: 'EMPLOYEE',
                  function: 'Engineering',
                  employmentStatus: 'CONTRACT',
                  directManagerId: null,
                  effectiveDate: '2026-11-01',
                  endDate: '2027-06-30',
                  assignmentReason: 'Staf kontrak',
                  user: { id: 'u-contract', fullName: 'Nama Karyawan Kontrak yang Cukup Panjang', email: 'kontrak@dutamedia.com' },
                  directManager: null,
                },
                {
                  id: 'asg-intern',
                  userId: 'u-intern',
                  jobTitle: 'Finance Staff',
                  role: 'EMPLOYEE',
                  function: 'Finance',
                  employmentStatus: 'INTERN',
                  directManagerId: null,
                  effectiveDate: '2026-11-01',
                  endDate: '2027-03-20',
                  assignmentReason: 'Peserta magang',
                  user: { id: 'u-intern', fullName: 'Nisa Amelia', email: 'intern.finance@dutamedia.com' },
                  directManager: null,
                },
              ],
            },
          }),
        });
      }
      return baseImpl(url, opts);
    });

    const wrapper = mount(OrgMappingView, {
      global: { plugins: [router] },
    });
    await flushPromises();
    await wrapper.find('[data-testid="tab-assignments"]').trigger('click');
    await flushPromises();

    const rows = wrapper.findAll('tbody tr');
    expect(rows).toHaveLength(3);

    // Kolom 2 tidak boleh memuat teks status kepegawaian
    expect(wrapper.text()).not.toContain('Karyawan Tetap');
    for (const row of rows) {
      const col2 = row.findAll('td')[1];
      expect(col2.text()).not.toContain('Intern');
      expect(col2.text()).not.toContain('Kontrak');
      expect(col2.text()).not.toContain('Karyawan Tetap');
    }

    // PERMANENT: tidak ada badge status di bawah email
    expect(rows[0].findAll('td')[0].find('.user-status-badges').exists()).toBe(false);

    // CONTRACT: badge Kontrak berada di dalam .user-status-badges setelah email
    const contractCol1 = rows[1].findAll('td')[0];
    expect(contractCol1.find('.user-status-badges .badge-contract').text()).toBe('Kontrak');
    expect(contractCol1.find('.user-email-text + .user-status-badges').exists()).toBe(true);

    // INTERN: badge Intern berada di dalam .user-status-badges setelah email
    const internCol1 = rows[2].findAll('td')[0];
    expect(internCol1.find('.user-status-badges .badge-intern').text()).toBe('Intern');
    expect(internCol1.find('.user-email-text + .user-status-badges').exists()).toBe(true);
  });
});
