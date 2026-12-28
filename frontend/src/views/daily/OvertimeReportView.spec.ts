import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { createRouter, createMemoryHistory } from 'vue-router';
import { createPinia, setActivePinia } from 'pinia';
import OvertimeReportView from './OvertimeReportView.vue';

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/daily/morning', component: { template: '<div>Morning</div>' } },
      { path: '/daily/additional-work', component: { template: '<div>Additional</div>' } },
      { path: '/daily/eod', component: { template: '<div>EOD</div>' } },
      { path: '/daily/overtime', component: OvertimeReportView },
      { path: '/raise-blockers', component: { template: '<div>Blocker</div>' } },
      { path: '/notifications', component: { template: '<div>Notif</div>' } },
    ],
  });
}

describe('OvertimeReportView.vue (Laporan Lembur Terpisah)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setActivePinia(createPinia());
  });

  it('menampilkan tab ke-4 aktif, daftar tanggal, pilihan Jenis A/B, dan dapat mengirim laporan lembur baru', async () => {
    const router = createTestRouter();
    await router.push('/daily/overtime');
    await router.isReady();

    const fetchMock = vi.fn().mockImplementation((url: string, opts?: any) => {
      if (String(url).includes('/daily/overtime/context')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              selectedWorkDate: '2026-12-21',
              availableDates: [
                {
                  workDate: '2026-12-21',
                  dayCategory: 'REGULAR_WORKDAY',
                  holidayName: null,
                  isRegularWorkday: true,
                  hasEodSubmitted: true,
                  hasApprovedZeroCommitment: false,
                  exemptionReason: null,
                  isEligible: true,
                  ineligibleReason: null,
                  submittedCount: 0,
                },
              ],
              selectedDateStatus: {
                workDate: '2026-12-21',
                dayCategory: 'REGULAR_WORKDAY',
                holidayName: null,
                isRegularWorkday: true,
                hasEodSubmitted: true,
                hasApprovedZeroCommitment: false,
                exemptionReason: null,
                isEligible: true,
                ineligibleReason: null,
                submittedCount: 0,
              },
              continuableTasks: [
                {
                  reportType: 'CONTINUE_COMMITMENT',
                  sourceId: 'cmt-1',
                  sequenceNo: 1,
                  taskText: 'Selesaikan integrasi webhook pembayaran',
                  outcome: 'PARTIALLY_COMPLETED',
                  weight: 'HIGH',
                  priorityLevel: 'NORMAL',
                  projectCode: 'PRJ-01',
                  linkedBlockerId: null,
                },
              ],
              submittedReports: [],
              availableProjects: [{ projectCode: 'PRJ-01', projectName: 'WorkPulse Core' }],
              activeBlockers: [
                {
                  id: 'blk-301',
                  code: '#BLK-301',
                  severity: 'HIGH',
                  status: 'IN_PROGRESS',
                  description: '[Server Lambat] Timeout pada layanan laporan',
                  projectCodeReference: 'PRJ-01',
                },
              ],
              pointSystem: {
                basePoints: { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 },
                priorityBonusLowMedium: 5,
                priorityBonusHighVeryHigh: 10,
                maxSelfHighPriorityPerDay: 2,
                overtimeBonusPoints: 5,
                holidayWorkBonusPoints: 5,
                overtimeReportWindowWorkdays: 1,
              },
            },
          }),
        });
      }
      if (String(url).includes('/points/examples/my-division')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: null }),
        });
      }
      if (String(url).endsWith('/daily/overtime') && opts?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: { id: 'ot-new-1' },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ success: true, data: {} }) });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(OvertimeReportView, {
      global: { plugins: [router] },
    });
    await new Promise((r) => setTimeout(r, 30));

    // Step 4 aktif di workflow-bar
    expect(wrapper.find('.step-item.active').text()).toContain('Laporan Lembur');
    expect(wrapper.find('[data-testid="overtime-date-panel"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="overtime-form-panel"]').exists()).toBe(true);

    // Default Jenis A (CONTINUE) karena ada continuableTasks
    expect(wrapper.find('[data-testid="ot-source-select"]').exists()).toBe(true);

    // Pindah ke Jenis B (NEW)
    await wrapper.find('[data-testid="ot-mode-new"]').trigger('click');
    expect(wrapper.find('[data-testid="select-overtime-blocker"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="ot-blocker-link-helper"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="ot-priority-NORMAL"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="ot-priority-HIGH"]').exists()).toBe(true);

    await wrapper.find('[data-testid="ot-task-text"]').setValue('Hotfix timeout server pembayaran malam');
    await wrapper.find('[data-testid="select-overtime-blocker"]').setValue('blk-301');
    await wrapper.find('[data-testid="ot-incident-checkbox"]').setValue(true);
    expect(wrapper.find('[data-testid="ot-priority-NORMAL"] input').attributes('disabled')).toBeDefined();
    await wrapper.find('[data-testid="ot-weight-HIGH"] input').setValue(true);
    await wrapper.find('[data-testid="ot-start-time"]').setValue('22:00');
    await wrapper.find('[data-testid="ot-end-time"]').setValue('00:30');
    expect(wrapper.find('[data-testid="ot-duration-box"]').text()).toContain('2 jam 30 menit');

    await wrapper
      .find('[data-testid="ot-note"]')
      .setValue('Memperbaiki konfigurasi timeout dan verifikasi transaksi kembali normal.');

    // Tambah bukti link Before & After (karena default EvidenceUploader mungkin memakai mode link langsung)
    const beforeCheckboxes = wrapper.findAll('.eu-no-before-check input[type="checkbox"], [data-testid="evidence-uploader-dropzone"] input[type="checkbox"], input[type="checkbox"]');
    const beforeLinkInputs = wrapper.findAll('.eu-link-input');
    const beforeAddBtns = wrapper.findAll('.eu-add-link-btn');
    if (beforeLinkInputs.length >= 2) {
      await beforeLinkInputs[0].setValue('https://docs.dutamedia.internal/before-205');
      await beforeAddBtns[0].trigger('click');
      await beforeLinkInputs[beforeLinkInputs.length - 1].setValue(
        'https://github.com/dutamedia/workpulse/pull/205',
      );
      await beforeAddBtns[beforeAddBtns.length - 1].trigger('click');
    } else {
      expect(beforeCheckboxes.length).toBeGreaterThan(0);
    }

    // Kirim form
    await wrapper.find('form').trigger('submit.prevent');
    await new Promise((r) => setTimeout(r, 40));

    const postCall = fetchMock.mock.calls.find(
      ([url, opts]: any) => String(url).endsWith('/daily/overtime') && opts?.method === 'POST',
    );
    expect(postCall).toBeTruthy();
    const sent = JSON.parse(postCall![1].body);
    expect(sent).toMatchObject({
      workDate: '2026-12-21',
      reportType: 'NEW_OVERTIME_TASK',
      isOperationalIncident: true,
      linkedBlockerId: 'blk-301',
      weight: 'HIGH',
      priorityLevel: 'HIGH',
      startTime: '22:00',
      endTime: '00:30',
      outcome: 'COMPLETED',
    });
  });

  it('menampilkan banner tidak memenuhi syarat ketika Evaluasi Sore belum dikirim', async () => {
    const router = createTestRouter();
    await router.push('/daily/overtime');
    await router.isReady();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (String(url).includes('/daily/overtime/context')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              data: {
                selectedWorkDate: '2026-12-21',
                availableDates: [
                  {
                    workDate: '2026-12-21',
                    dayCategory: 'REGULAR_WORKDAY',
                    holidayName: null,
                    isRegularWorkday: true,
                    hasEodSubmitted: false,
                    hasApprovedZeroCommitment: false,
                    exemptionReason: null,
                    isEligible: false,
                    ineligibleReason:
                      'Kirim Evaluasi Sore untuk tanggal 2026-12-21 terlebih dahulu sebelum mengisi Laporan Lembur.',
                    submittedCount: 0,
                  },
                ],
                selectedDateStatus: {
                  workDate: '2026-12-21',
                  dayCategory: 'REGULAR_WORKDAY',
                  holidayName: null,
                  isRegularWorkday: true,
                  hasEodSubmitted: false,
                  hasApprovedZeroCommitment: false,
                  exemptionReason: null,
                  isEligible: false,
                  ineligibleReason:
                    'Kirim Evaluasi Sore untuk tanggal 2026-12-21 terlebih dahulu sebelum mengisi Laporan Lembur.',
                  submittedCount: 0,
                },
                continuableTasks: [],
                submittedReports: [],
                availableProjects: [],
                activeBlockers: [],
              },
            }),
          });
        }
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: null }) });
      }),
    );

    const wrapper = mount(OvertimeReportView, {
      global: { plugins: [router] },
    });
    await new Promise((r) => setTimeout(r, 30));

    expect(wrapper.find('[data-testid="overtime-ineligible-banner"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="overtime-ineligible-banner"]').text()).toContain(
      'Kirim Evaluasi Sore',
    );
    expect(wrapper.find('[data-testid="overtime-form-panel"]').exists()).toBe(false);
  });

  it('menampilkan panel gagal muat dan tombol Muat Ulang saat API context gagal tanpa menampilkan formulir kosong', async () => {
    const router = createTestRouter();
    await router.push('/daily/overtime');
    await router.isReady();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (String(url).includes('/daily/overtime/context')) {
          return Promise.resolve({
            ok: false,
            status: 500,
            json: async () => ({
              success: false,
              error: { message: 'Terjadi kesalahan internal pada sistem.' },
            }),
          });
        }
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: null }) });
      }),
    );

    const wrapper = mount(OvertimeReportView, {
      global: { plugins: [router] },
    });
    await new Promise((r) => setTimeout(r, 30));

    expect(wrapper.find('[data-testid="overtime-error-panel"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="btn-retry-overtime"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="overtime-form-panel"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="overtime-date-panel"]').exists()).toBe(false);
  });

  it('menyediakan opsi Penugasan Baru dari Atasan di mode Tugas Lembur Baru yang membuka kuota Prioritas Tinggi (#7)', async () => {
    const router = createTestRouter();
    await router.push('/daily/overtime');
    await router.isReady();

    const fetchMock = vi.fn().mockImplementation((url: string, opts?: any) => {
      if (String(url).includes('/v1/organization/users')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: [
              { id: 'mgr-2', fullName: 'Arif Budiman', jobTitle: 'Head Engineering', employmentStatus: 'PERMANENT' },
              { id: 'int-1', fullName: 'Anak Magang', jobTitle: 'Intern', employmentStatus: 'INTERN' },
            ],
          }),
        });
      }
      if (String(url).includes('/daily/overtime/context')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              selectedWorkDate: '2026-12-22',
              availableDates: [
                {
                  workDate: '2026-12-22',
                  dayCategory: 'REGULAR_WORKDAY',
                  holidayName: null,
                  isRegularWorkday: true,
                  hasEodSubmitted: true,
                  hasApprovedZeroCommitment: false,
                  exemptionReason: null,
                  isEligible: true,
                  ineligibleReason: null,
                  submittedCount: 0,
                },
              ],
              selectedDateStatus: {
                workDate: '2026-12-22',
                dayCategory: 'REGULAR_WORKDAY',
                holidayName: null,
                isRegularWorkday: true,
                hasEodSubmitted: true,
                hasApprovedZeroCommitment: false,
                exemptionReason: null,
                isEligible: true,
                ineligibleReason: null,
                submittedCount: 0,
              },
              continuableTasks: [],
              submittedReports: [],
              availableProjects: [],
              activeBlockers: [],
              selfHighPriorityUsed: 2,
              pointSystem: { maxSelfHighPriorityPerDay: 2 },
            },
          }),
        });
      }
      if (String(url).endsWith('/daily/overtime') && opts?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: { message: 'Terkirim' } }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ success: true, data: null }) });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(OvertimeReportView, {
      global: { plugins: [router] },
    });
    await new Promise((r) => setTimeout(r, 35));

    // Saat kuota 2/2 penuh dan belum dicentang -> Prioritas Tinggi terkunci
    expect(wrapper.find('[data-testid="ot-priority-HIGH"] input').attributes('disabled')).toBeDefined();

    // Centang Penugasan Baru dari Atasan -> dropdown muncul & Prioritas Tinggi terbuka
    await wrapper.find('[data-testid="ot-manager-assigned-checkbox"]').setValue(true);
    const mgrSelect = wrapper.find('[data-testid="ot-assigned-by-select"]');
    expect(mgrSelect.exists()).toBe(true);
    expect(mgrSelect.text()).toContain('Arif Budiman');
    expect(mgrSelect.text()).not.toContain('Anak Magang');
    expect(wrapper.find('[data-testid="ot-priority-HIGH"] input').attributes('disabled')).toBeUndefined();

    await mgrSelect.setValue('mgr-2');
    await wrapper.find('[data-testid="ot-task-text"]').setValue('Rilis darurat diminta atasan malam ini');
    await wrapper.find('[data-testid="ot-priority-HIGH"] input').setValue(true);
    await wrapper.find('#ot-note').setValue('Menuntaskan rilis malam sesuai arahan langsung atasan.');

    // Lampirkan 1 link Before & 1 link After lewat EvidenceUploader
    const linkInputs = wrapper.findAll('.eu-link-input');
    const addBtns = wrapper.findAll('.eu-add-link-btn');
    expect(linkInputs.length).toBeGreaterThanOrEqual(2);
    await linkInputs[0].setValue('https://docs.dutamedia.internal/before-99');
    await addBtns[0].trigger('click');
    await linkInputs[1].setValue('https://github.com/dutamedia/workpulse/pull/99');
    await addBtns[1].trigger('click');

    await wrapper.find('form').trigger('submit.prevent');
    await new Promise((r) => setTimeout(r, 35));

    const postCall = fetchMock.mock.calls.find(
      ([u, opts]: any) => String(u).endsWith('/daily/overtime') && opts?.method === 'POST',
    );
    expect(postCall).toBeTruthy();
    const sent = JSON.parse(postCall![1].body);
    expect(sent.isManagerAssigned).toBe(true);
    expect(sent.assignedByUserId).toBe('mgr-2');
    expect(sent.priorityLevel).toBe('HIGH');
  });

  it('Butir 2.6: membaca query ?workDate= saat mount dan menampilkan teks batas susulan 09:30 WIB pada badge', async () => {
    const router = createTestRouter();
    await router.push('/daily/overtime?workDate=2026-12-22');
    await router.isReady();

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/daily/overtime/context')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              selectedWorkDate: '2026-12-22',
              availableDates: [
                {
                  workDate: '2026-12-23',
                  dayCategory: 'REGULAR_WORKDAY',
                  holidayName: null,
                  isRegularWorkday: true,
                  hasEodSubmitted: false,
                  hasApprovedZeroCommitment: false,
                  exemptionReason: null,
                  isEligible: false,
                  ineligibleReason: 'Kirim Evaluasi Sore dulu',
                  submittedCount: 0,
                },
                {
                  workDate: '2026-12-22',
                  dayCategory: 'REGULAR_WORKDAY',
                  holidayName: null,
                  isRegularWorkday: true,
                  hasEodSubmitted: true,
                  hasApprovedZeroCommitment: false,
                  exemptionReason: null,
                  isEligible: true,
                  ineligibleReason: null,
                  submittedCount: 0,
                },
              ],
              selectedDateStatus: {
                workDate: '2026-12-22',
                dayCategory: 'REGULAR_WORKDAY',
                holidayName: null,
                isRegularWorkday: true,
                hasEodSubmitted: true,
                hasApprovedZeroCommitment: false,
                exemptionReason: null,
                isEligible: true,
                ineligibleReason: null,
                submittedCount: 0,
              },
              continuableTasks: [],
              submittedReports: [],
              availableProjects: [],
              activeBlockers: [],
              pointSystem: {
                overtimeReportWindowWorkdays: 1,
                overtimeNextWorkdayCutoff: '09:30',
                overtimeBonusPoints: 5,
              },
            },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ success: true, data: null }) });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(OvertimeReportView, {
      global: { plugins: [router] },
    });
    await new Promise((r) => setTimeout(r, 35));

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/daily/overtime/context?workDate=2026-12-22'),
      expect.anything(),
    );
    expect(wrapper.find('[data-testid="overtime-window-badge"]').text()).toContain('09:30 WIB');
  });

  it('Butir 2.7: menempatkan Laporan Lembur Terkirim di atas, melipat formulir di balik tombol + Tambah Laporan Lembur Lain, dan menampilkan info +5 tercakup', async () => {
    const router = createTestRouter();
    await router.push('/daily/overtime');
    await router.isReady();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (String(url).includes('/daily/overtime/context')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              data: {
                selectedWorkDate: '2026-12-22',
                availableDates: [
                  {
                    workDate: '2026-12-22',
                    dayCategory: 'REGULAR_WORKDAY',
                    holidayName: null,
                    isRegularWorkday: true,
                    hasEodSubmitted: true,
                    hasApprovedZeroCommitment: false,
                    exemptionReason: null,
                    isEligible: true,
                    ineligibleReason: null,
                    submittedCount: 1,
                  },
                ],
                selectedDateStatus: {
                  workDate: '2026-12-22',
                  dayCategory: 'REGULAR_WORKDAY',
                  holidayName: null,
                  isRegularWorkday: true,
                  hasEodSubmitted: true,
                  hasApprovedZeroCommitment: false,
                  exemptionReason: null,
                  isEligible: true,
                  ineligibleReason: null,
                  submittedCount: 1,
                },
                continuableTasks: [],
                hasDailyOvertimeBonusClaimed: true,
                submittedReports: [
                  {
                    id: 'ot-sub-1',
                    workDate: '2026-12-22',
                    reportType: 'NEW_OVERTIME_TASK',
                    taskText: 'Perbaikan sinkronisasi cache malam',
                    projectCode: null,
                    linkedBlockerId: null,
                    isOperationalIncident: false,
                    startTime: '18:00',
                    endTime: '20:00',
                    durationMinutes: 120,
                    outcome: 'COMPLETED',
                    continuation: 'DO_NOT_CONTINUE',
                    overtimeNote: 'Selesai diuji di staging.',
                    weight: 'MEDIUM',
                    approvedWeight: null,
                    weightApprovalStatus: 'PENDING',
                    priorityLevel: 'NORMAL',
                    overtimeApprovalStatus: 'PENDING',
                    noBeforeEvidenceDeclared: true,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                ],
                availableProjects: [],
                activeBlockers: [],
                pointSystem: {
                  overtimeBonusPoints: 5,
                  overtimeReportWindowWorkdays: 1,
                  overtimeNextWorkdayCutoff: '09:30',
                },
              },
            }),
          });
        }
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: null }) });
      }),
    );

    const wrapper = mount(OvertimeReportView, {
      global: { plugins: [router] },
    });
    await new Promise((r) => setTimeout(r, 35));

    // Saat sudah ada 1 laporan terkirim -> panel daftar tampil, formulir terlipat, tombol tambah tidak dobel '+'
    expect(wrapper.find('[data-testid="overtime-submitted-list"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="overtime-form-panel"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="btn-toggle-add-overtime"]').text().trim()).toBe(
      'Tambah Laporan Lembur Lain',
    );
    expect(wrapper.find('[data-testid="btn-edit-overtime"]').exists()).toBe(true);

    // Klik Tambah Laporan Lembur Lain -> formulir terbuka & info +5 harian tampil
    await wrapper.find('[data-testid="btn-toggle-add-overtime"]').trigger('click');
    expect(wrapper.find('[data-testid="overtime-form-panel"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="ot-daily-bonus-already-claimed-info"]').exists()).toBe(true);

    // Klik Edit pada laporan terkirim -> formulir masuk mode edit dan mengirim PATCH saat disimpan
    await wrapper.find('[data-testid="btn-edit-overtime"]').trigger('click');
    expect(wrapper.find('[data-testid="btn-submit-overtime"]').text()).toContain('Simpan Perubahan');
    expect(wrapper.find('[data-testid="ot-daily-bonus-already-claimed-info"]').exists()).toBe(false);
  });
});
