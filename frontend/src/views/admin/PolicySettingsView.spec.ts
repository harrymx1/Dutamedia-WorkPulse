import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import PolicySettingsView from './PolicySettingsView.vue';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

describe('PolicySettingsView.vue (WP-EP04-TK006 / Prototipe 18)', () => {
  let router: any;

  beforeEach(() => {
    setActivePinia(createPinia());
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          policies: [
            {
              id: 'pol-1',
              category: 'CHECKIN_TIMING',
              configurationValues: {
                morningOnTimeCutoff: '09:00',
                morningLockCutoff: '09:30',
                eodOnTimeCutoff: '17:00',
                eodLockCutoff: '21:00',
              },
              isIllustrative: true,
              isFallback: false,
              effectiveDate: '2026-10-01',
              endDate: null,
              createdBy: { id: 'u1', fullName: 'Direktur', email: 'dir@test.com' },
              createdAt: '2026-10-01',
            },
          ],
          owners: [],
        },
      }),
    }));

    router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/', component: { template: '<div>Dashboard</div>' } },
        { path: '/admin/policies', component: PolicySettingsView },
        { path: '/admin/organization', component: { template: '<div>Org</div>' } },
        { path: '/admin/temporary-reviewers', component: { template: '<div>Reviewers</div>' } },
        { path: '/admin/users', component: { template: '<div>Users</div>' } },
        { path: '/point-examples', component: { template: '<div>Point Examples</div>' } },
        { path: '/profile', component: { template: '<div>Profile</div>' } },
      ],
    });
  });

  it('renders page header, kicker, and metrics summary', () => {
    const wrapper = mount(PolicySettingsView, {
      global: {
        plugins: [router],
      },
    });

    expect(wrapper.text()).toContain('Pengaturan Kebijakan Sistem (Policy Settings)');
    expect(wrapper.text()).toContain('Administration · Policy Governance & Versioned Audit');
    expect(wrapper.text()).toContain('Morning Cut-Off');
    expect(wrapper.text()).toContain('EOD Cut-Off');
    expect(wrapper.text()).toContain('Target Waktu Penanganan Kendala');
    expect(wrapper.text()).toContain('+ Buat Versi Kebijakan Baru');
  });

  it('renders 5 canonical policy sections with clean business wording without internal DEC codes or confusing SLA jargon (IMP-062, IMP-064)', () => {
    const wrapper = mount(PolicySettingsView, {
      global: {
        plugins: [router],
      },
    });

    expect(wrapper.text()).toContain('1. Jam Kerja, Batas Pengiriman & Penguncian Cut-Off');
    expect(wrapper.text()).toContain('2. Jadwal Tanggal Merah, Akhir Pekan & Kelompok Diwajarkan Masuk');
    expect(wrapper.text()).toContain('3. Target Waktu Respon & Eskalasi Berjenjang Kendala');
    expect(wrapper.text()).toContain('Batas Respon Jenjang Pertama');
    expect(wrapper.text()).toContain('Batas Penanganan Jenjang Lanjutan');
    expect(wrapper.text()).toContain('Batas Waktu Naik ke Atasan Berikutnya');
    expect(wrapper.text()).toContain('Jam Kerja Perhitungan Waktu');
    expect(wrapper.text()).toContain('4. Ambang Batas Carry-Over Berulang & Larangan Kunci GREEN');
    expect(wrapper.text()).toContain('5. Kebijakan Hari Bebas Komitmen (Zero-Commitment) & Batas Komitmen per Divisi');
    expect(wrapper.text()).toContain('6. Penegakan Tanggal Efektif & Larangan Ubah Surut (Anti-Backdating)');
    expect(wrapper.text()).toContain('7. Jendela Pengajuan Koreksi & Ambang Pengingat Otomatis');
    // Daftar Hari Libur Kantor berada di atas Penugasan Pemilik Kebijakan
    const fullText = wrapper.text();
    expect(fullText.indexOf('Daftar Hari Libur Kantor & Tanggal Merah')).toBeLessThan(
      fullText.indexOf('Penugasan Pemilik Kebijakan (Policy Owners)'),
    );
    expect(wrapper.text()).not.toContain('DEC-002');
    expect(wrapper.text()).not.toContain('DEC-003');
    expect(wrapper.text()).not.toContain('DEC-004');
    expect(wrapper.text()).not.toContain('DEC-008');
  });

  it('opens and closes modal on button click and escape key', async () => {
    const wrapper = mount(PolicySettingsView, {
      global: {
        plugins: [router],
      },
    });

    // Modal is initially closed
    expect(wrapper.find('.modal-backdrop').exists()).toBe(false);

    // Click open button
    const openBtn = wrapper.findAll('button').find(b => b.text().includes('Buat Versi Kebijakan Baru'));
    expect(openBtn).toBeDefined();
    await openBtn?.trigger('click');

    expect(wrapper.find('.modal-backdrop').exists()).toBe(true);

    // Escape closes modal
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await wrapper.vm.$nextTick();

    expect(wrapper.find('.modal-backdrop').exists()).toBe(false);
  });

  it('renders Policy Owners panel and opens owner assignment dialog (TC-CEO-001 / IMP-069)', async () => {
    const wrapper = mount(PolicySettingsView, {
      global: {
        plugins: [router],
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.text()).toContain('Penugasan Pemilik Kebijakan (Policy Owners)');
    expect(wrapper.text()).toContain('Jam Kerja & Batas Pengiriman Harian');
    expect(wrapper.text()).toContain('Jadwal Tanggal Merah & Akhir Pekan');
    expect(wrapper.text()).toContain('Batas Komitmen Harian per Divisi');
    expect(wrapper.text()).toContain('Target Waktu Respon & Penanganan Kendala');
    expect(wrapper.text()).not.toContain('SLA');
    expect(wrapper.text()).not.toContain('(Check-in Timing)');

    const ownerBtn = wrapper.findAll('button').find(b => b.text().includes('Tetapkan Pemilik'));
    expect(ownerBtn).toBeDefined();
    await ownerBtn?.trigger('click');

    expect(wrapper.find('#ownerModalTitle').exists()).toBe(true);
    expect(wrapper.find('#ownerModalTitle').text()).toContain('Tetapkan Pemilik Kebijakan (Policy Owner)');
  });

  it('renders multiple active policy owners for the same category and opens revoke modal on click', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          policies: [],
          owners: [
            {
              id: 'poa-1',
              policyCategory: 'CHECKIN_TIMING',
              effectiveDate: '2026-10-01',
              user: { id: 'u1', fullName: 'Dewi Lestari', email: 'hrga@dutamedia.com' },
            },
            {
              id: 'poa-2',
              policyCategory: 'CHECKIN_TIMING',
              effectiveDate: '2026-10-01',
              user: { id: 'u2', fullName: 'Hendra Wijaya', email: 'direktur@dutamedia.com' },
            },
          ],
        },
      }),
    }));

    const wrapper = mount(PolicySettingsView, {
      global: {
        plugins: [router],
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.text()).toContain('Dewi Lestari');
    expect(wrapper.text()).toContain('Hendra Wijaya');
    expect(wrapper.text()).toContain('2 Pemilik Aktif');

    const revokeButtons = wrapper.findAll('.btn-revoke-owner');
    expect(revokeButtons.length).toBeGreaterThanOrEqual(2);

    await revokeButtons[0].trigger('click');
    expect(wrapper.find('#revokeModalTitle').exists()).toBe(true);
    expect(wrapper.find('#revokeModalTitle').text()).toContain('Cabut Wewenang Pemilik Kebijakan');
  });

  it('renders all 5 policy categories in Policy Owners table and opens edit modal via Ubah button', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'u2',
      email: 'direktur@dutamedia.com',
      fullName: 'Hendra Wijaya',
      role: 'CEO_MANAGEMENT',
      status: 'ACTIVE',
    };

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          policies: [],
          owners: [
            {
              id: 'poa-1',
              policyCategory: 'CHECKIN_TIMING',
              effectiveDate: '2026-10-01',
              user: { id: 'u1', fullName: 'Dewi Lestari', email: 'hrga@dutamedia.com' },
            },
          ],
          availableUsers: [
            { id: 'u1', fullName: 'Dewi Lestari', email: 'hrga@dutamedia.com', role: 'HRGA', jobTitle: 'HRGA Lead' },
            { id: 'u2', fullName: 'Hendra Wijaya', email: 'direktur@dutamedia.com', role: 'CEO_MANAGEMENT', jobTitle: 'CEO / Direktur Utama' },
          ],
        },
      }),
    }));

    const wrapper = mount(PolicySettingsView, {
      global: {
        plugins: [router],
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.text()).toContain('Ambang Batas Pengingat & Notifikasi');
    expect(wrapper.text()).not.toContain('(Notification Reminder)');

    const editButtons = wrapper.findAll('.btn-edit-owner');
    expect(editButtons.length).toBe(1);

    await editButtons[0].trigger('click');
    expect(wrapper.find('#ownerModalTitle').exists()).toBe(true);
    expect(wrapper.find('#ownerModalTitle').text()).toContain('Ubah Penugasan Pemilik Kebijakan');
  });

  it('hides Policy Owner CRUD buttons for HRGA/non-CEO roles and enforces strict table-based category edit lock', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'u-hrga',
      email: 'hrga@dutamedia.com',
      fullName: 'Dewi Lestari',
      role: 'HRGA',
      status: 'ACTIVE',
    };

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          policies: [],
          owners: [
            {
              id: 'poa-1',
              policyCategory: 'CHECKIN_TIMING',
              effectiveDate: '2026-10-01',
              user: { id: 'u-hrga', fullName: 'Dewi Lestari', email: 'hrga@dutamedia.com' },
            },
          ],
        },
      }),
    }));

    const wrapper = mount(PolicySettingsView, {
      global: {
        plugins: [router],
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    // HRGA cannot add, edit, or revoke Policy Owners (only Direktur & Admin)
    expect(wrapper.find('.btn-edit-owner').exists()).toBe(false);
    expect(wrapper.find('.btn-revoke-owner').exists()).toBe(false);
    expect(wrapper.text()).toContain('Dikelola Direktur & Admin');

    // Open Create Policy Version modal and check strict authority per category
    const openBtn = wrapper.findAll('button').find((b) => b.text().includes('Buat Versi Kebijakan Baru'));
    await openBtn?.trigger('click');

    const selectCat = wrapper.find('#select-cat');
    const options = selectCat.findAll('option');
    expect(options[0].text()).toContain('[Wewenang Anda Aktif]');
    expect(options[1].text()).toContain('[Terkunci: Bukan Pemilik]');

    // Switch to locked category BLOCKER_SLA and verify clean warning wording (no BR-15 / FR-34)
    await selectCat.setValue('BLOCKER_SLA');
    expect(wrapper.find('.category-wewenang-alert').exists()).toBe(true);
    expect(wrapper.find('.category-wewenang-alert').text()).toContain('Perhatian: Anda tidak terdaftar sebagai Pemilik Kebijakan aktif');
    expect(wrapper.text()).not.toContain('BR-15');
    expect(wrapper.text()).not.toContain('FR-34');
  });

  it('shows clean revoke confirmation wording without BR-15 or FR-34 codes', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          policies: [],
          owners: [
            {
              id: 'poa-1',
              policyCategory: 'CHECKIN_TIMING',
              effectiveDate: '2026-10-01',
              user: { id: 'u1', fullName: 'Hendra Wijaya', email: 'direktur@dutamedia.com' },
            },
            {
              id: 'poa-2',
              policyCategory: 'CHECKIN_TIMING',
              effectiveDate: '2026-10-01',
              user: { id: 'u2', fullName: 'Sistem Administrator', email: 'admin@dutamedia.com' },
            },
          ],
        },
      }),
    }));

    const wrapper = mount(PolicySettingsView, {
      global: {
        plugins: [router],
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));
    await wrapper.find('.btn-revoke-owner').trigger('click');
    expect(wrapper.find('#revokeModalTitle').exists()).toBe(true);
    expect(wrapper.text()).toContain('Pencabutan ini akan menonaktifkan hak akses personil tersebut untuk menerbitkan versi baru pada kategori kebijakan ini. Tindakan ini akan dicatat dalam Jejak Audit resmi.');
    expect(wrapper.text()).not.toContain('BR-15');
    expect(wrapper.text()).not.toContain('FR-34');
  });

  it('prevents revoking the last active owner of a category and disables confirm button', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'u-admin',
      email: 'admin@dutamedia.com',
      fullName: 'Sistem Administrator',
      role: 'SYSTEM_ADMIN',
      status: 'ACTIVE',
    };

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          policies: [],
          owners: [
            {
              id: 'poa-only',
              policyCategory: 'CHECKIN_TIMING',
              effectiveDate: '2026-10-01',
              user: { id: 'u1', fullName: 'Hendra Wijaya', email: 'direktur@dutamedia.com' },
            },
          ],
        },
      }),
    }));

    const wrapper = mount(PolicySettingsView, {
      global: {
        plugins: [router],
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));
    await wrapper.find('.btn-revoke-owner').trigger('click');
    expect(wrapper.find('.last-owner-warning-box').exists()).toBe(true);
    expect(wrapper.text()).toContain('Tidak Dapat Mencabut Pemilik Terakhir');
    expect(wrapper.text()).toContain('pemilik kebijakan pengganti terlebih dahulu');
    expect((wrapper.find('.btn-danger').element as HTMLButtonElement).disabled).toBe(true);
  });

  it('requires extra confirmation checkbox when revoking own policy ownership', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'u1',
      email: 'direktur@dutamedia.com',
      fullName: 'Hendra Wijaya',
      role: 'CEO_MANAGEMENT',
      status: 'ACTIVE',
    };

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          policies: [],
          owners: [
            {
              id: 'poa-1',
              policyCategory: 'CHECKIN_TIMING',
              effectiveDate: '2026-10-01',
              user: { id: 'u1', fullName: 'Hendra Wijaya', email: 'direktur@dutamedia.com' },
            },
            {
              id: 'poa-2',
              policyCategory: 'CHECKIN_TIMING',
              effectiveDate: '2026-10-01',
              user: { id: 'u2', fullName: 'Sistem Administrator', email: 'admin@dutamedia.com' },
            },
          ],
        },
      }),
    }));

    const wrapper = mount(PolicySettingsView, {
      global: {
        plugins: [router],
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));
    await wrapper.find('.btn-revoke-owner').trigger('click');

    expect(wrapper.find('.self-revoke-warning-box').exists()).toBe(true);
    expect(wrapper.text()).toContain('Peringatan: Anda Mencabut Wewenang Akun Anda Sendiri');

    const confirmBtn = wrapper.find('.btn-danger').element as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    const checkbox = wrapper.find('#confirm-self-revoke-checkbox');
    await checkbox.setValue(true);
    expect(confirmBtn.disabled).toBe(false);
  });

  it('renders Section 6 with dynamic correction window & reminder values, plus Section 1 & Section 3 dynamic descriptions without SLA text', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/policies/audit')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: [],
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            policies: [
              {
                id: 'pol-comp',
                category: 'COMPLIANCE_THRESHOLD',
                configurationValues: { carryOverAmberDays: 4, allowGreenWithCarryOver: true },
                isIllustrative: false,
                isFallback: false,
                effectiveDate: '2026-10-01',
                endDate: null,
                createdBy: { id: 'u1', fullName: 'Direktur', email: 'dir@test.com' },
                createdAt: '2026-10-01',
              },
              {
                id: 'pol-corr',
                category: 'CORRECTION_WINDOW',
                configurationValues: { maxCorrectionDays: 10 },
                isIllustrative: false,
                isFallback: false,
                effectiveDate: '2026-10-01',
                endDate: null,
                createdBy: { id: 'u1', fullName: 'Direktur', email: 'dir@test.com' },
                createdAt: '2026-10-01',
              },
              {
                id: 'pol-notif',
                category: 'NOTIFICATION_REMINDER_THRESHOLD',
                configurationValues: {
                  morningReminderMinutesBefore: 45,
                  eodReminderMinutesBefore: 30,
                  slaWarningPercent: 80,
                },
                isIllustrative: false,
                isFallback: false,
                effectiveDate: '2026-10-01',
                endDate: null,
                createdBy: { id: 'u1', fullName: 'Direktur', email: 'dir@test.com' },
                createdAt: '2026-10-01',
              },
            ],
            owners: [],
          },
        }),
      });
    }));

    const wrapper = mount(PolicySettingsView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.text()).toContain('7. Jendela Pengajuan Koreksi & Ambang Pengingat Otomatis');
    expect(wrapper.text()).toContain('Batas Jendela Pengajuan Koreksi');
    expect(wrapper.text()).toContain('Pengingat Komitmen Pagi');
    expect(wrapper.text()).toContain('Pengingat Evaluasi Sore (EOD)');
    expect(wrapper.text()).toContain('Ambang Peringatan Batas Waktu Kendala');
    expect(wrapper.text()).toContain('45 menit sebelumnya');
    expect(wrapper.text()).toContain('Hari ke-4+');
    expect(wrapper.text()).toContain('sebanyak 4 hari berturut-turut');
    expect(wrapper.text()).toContain('10');
    expect(wrapper.text()).toContain('80');
    expect(wrapper.text()).not.toContain('SLA');
  });

  it('formats before/after audit diffs for CORRECTION_WINDOW & NOTIFICATION_REMINDER_THRESHOLD and supports audit search/filter reset', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/policies/audit')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: [
              {
                id: 'aud-corr',
                timestamp: '2026-10-28T03:00:00.000Z',
                actor: { fullName: 'Hendra Wijaya', email: 'direktur@dutamedia.com' },
                actionCode: 'POLICY_VERSION_CREATED',
                category: 'CORRECTION_WINDOW',
                effectiveDate: '2026-10-29',
                changeJustification: 'Perpanjang batas koreksi akhir bulan',
                valueBefore: { maxCorrectionDays: 7 },
                valueAfter: { maxCorrectionDays: 10 },
              },
              {
                id: 'aud-notif',
                timestamp: '2026-10-28T02:00:00.000Z',
                actor: { fullName: 'Dewi Lestari', email: 'hrga@dutamedia.com' },
                actionCode: 'POLICY_VERSION_CREATED',
                category: 'NOTIFICATION_REMINDER_THRESHOLD',
                effectiveDate: '2026-10-29',
                changeJustification: 'Majukan pengingat pagi dan batas kendala',
                valueBefore: {
                  morningReminderMinutesBefore: 60,
                  eodReminderMinutesBefore: 60,
                  slaWarningPercent: 75,
                },
                valueAfter: {
                  morningReminderMinutesBefore: 45,
                  eodReminderMinutesBefore: 30,
                  slaWarningPercent: 80,
                },
              },
            ],
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          data: { policies: [], owners: [] },
        }),
      });
    }));

    const wrapper = mount(PolicySettingsView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.text()).toContain('Batas Koreksi: 7 → 10 Hari Kerja');
    expect(wrapper.text()).toContain('Pengingat Pagi: 60 → 45 menit');
    expect(wrapper.text()).toContain('Pengingat Sore: 60 → 30 menit');
    expect(wrapper.text()).toContain('Peringatan Batas Kendala: 75% → 80%');
    expect(wrapper.text()).toContain('Menampilkan 2 dari 2 catatan');
    expect(wrapper.text()).not.toContain('SLA');

    await wrapper.find('#auditCategoryFilter').setValue('CORRECTION_WINDOW');
    expect(wrapper.text()).toContain('Menampilkan 1 dari 2 catatan');
    expect(wrapper.text()).toContain('Perpanjang batas koreksi akhir bulan');
    expect(wrapper.text()).not.toContain('Majukan pengingat pagi dan batas kendala');

    await wrapper.find('#auditSearchInput').setValue('tidak-ditemukan-xyz');
    expect(wrapper.text()).toContain('Tidak ada catatan jejak audit yang cocok');
    await wrapper.find('.btn-reset-audit-filter').trigger('click');
    expect(wrapper.text()).toContain('Menampilkan 2 dari 2 catatan');
  });

  it('shows live reason char counter, disables submit on locked category, and validates cutoff chronology & endDate in modal', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'u-hrga',
      email: 'hrga@dutamedia.com',
      fullName: 'Dewi Lestari',
      role: 'HRGA',
      status: 'ACTIVE',
    };

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/policies/audit')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: [] }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            policies: [],
            owners: [
              {
                id: 'poa-hrga',
                policyCategory: 'CHECKIN_TIMING',
                effectiveDate: '2026-10-01',
                user: { id: 'u-hrga', fullName: 'Dewi Lestari', email: 'hrga@dutamedia.com' },
              },
            ],
          },
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(PolicySettingsView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    const openBtn = wrapper.findAll('button').find((b) => b.text().includes('Buat Versi Kebijakan Baru'));
    await openBtn?.trigger('click');

    // Counter starts at 0 / 15
    expect(wrapper.find('.char-counter').text()).toContain('0 / 15 karakter minimum');

    const submitBtn = wrapper.find('.modal-form button[type="submit"]').element as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(false);

    // Locked category disables submit
    await wrapper.find('#select-cat').setValue('BLOCKER_SLA');
    expect(submitBtn.disabled).toBe(true);

    // Switch back to owned CHECKIN_TIMING and test endDate < effectiveDate & inverted cutoffs
    await wrapper.find('#select-cat').setValue('CHECKIN_TIMING');
    expect(submitBtn.disabled).toBe(false);

    await wrapper.find('#input-reason').setValue('Penyesuaian batas waktu operasional pagi untuk uji validasi');
    expect(wrapper.find('.char-counter').text()).toContain('Alasan memenuhi syarat');

    await wrapper.find('#input-end-date').setValue('2026-01-01');
    await wrapper.find('.modal-form').trigger('submit');
    expect(wrapper.find('.modal-error-alert').text()).toContain(
      'Tanggal berakhir kebijakan tidak boleh mendahului tanggal mulai berlaku',
    );

    await wrapper.find('#input-end-date').setValue('');
    await wrapper.find('#input-morning-ontime').setValue('09:30');
    await wrapper.find('#input-morning-cutoff').setValue('09:00');
    await wrapper.find('.modal-form').trigger('submit');
    expect(wrapper.find('.modal-error-alert').text()).toContain(
      'Batas Kunci Pengisian Pagi (Cut-Off) harus lebih lambat daripada Batas Tepat Waktu Pagi',
    );
  });

  it('allows editing an existing Policy Owner while preserving an earlier effectiveDate, and rejects changing to a different past date', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'u-dir',
      email: 'direktur@dutamedia.com',
      fullName: 'Hendra Wijaya',
      role: 'CEO_MANAGEMENT',
      status: 'ACTIVE',
    };

    const fetchMock = vi.fn().mockImplementation((url: string, opts?: any) => {
      if (opts?.method === 'PUT') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: { id: 'poa-old' } }),
        });
      }
      if (String(url).includes('/policies/audit')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: [] }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            policies: [],
            owners: [
              {
                id: 'poa-old',
                policyCategory: 'CHECKIN_TIMING',
                effectiveDate: '2026-10-01',
                user: { id: 'u1', fullName: 'Dewi Lestari', email: 'hrga@dutamedia.com' },
              },
            ],
            availableUsers: [
              { id: 'u1', fullName: 'Dewi Lestari', email: 'hrga@dutamedia.com', role: 'HRGA' },
              { id: 'u2', fullName: 'Hendra Wijaya', email: 'direktur@dutamedia.com', role: 'CEO_MANAGEMENT' },
            ],
          },
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(PolicySettingsView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    await wrapper.find('.btn-edit-owner').trigger('click');
    const effInput = wrapper.find('#owner-effective');
    expect((effInput.element as HTMLInputElement).value).toBe('2026-10-01');
    expect(effInput.attributes('min')).toBe('2026-10-01');

    // Change user while preserving original past effectiveDate -> allowed!
    await wrapper.find('#owner-user').setValue('u2');
    await wrapper.find('.modal-form').trigger('submit');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/policies/owners/poa-old'),
      expect.objectContaining({ method: 'PUT' }),
    );

    // Re-open edit and change to a DIFFERENT past date -> blocked client-side!
    await wrapper.find('.btn-edit-owner').trigger('click');
    await wrapper.find('#owner-effective').setValue('2026-09-15');
    await wrapper.find('.modal-form').trigger('submit');
    expect(wrapper.find('.modal-error-alert').text()).toContain(
      'Tanggal mulai berlaku penugasan tidak boleh di masa lampau',
    );
  });

  it('displays dynamic operating hours and supports adding & deleting CompanyHoliday entries (Gelombang 3)', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'u-hrga',
      email: 'hrga@dutamedia.com',
      fullName: 'Dewi Lestari',
      role: 'HRGA',
      status: 'ACTIVE',
    };

    const holidayRows = [
      { id: 'hol-1', holidayDate: '2026-12-25', holidayName: 'Hari Raya Natal' },
    ];

    const fetchMock = vi.fn().mockImplementation((url: string, opts?: RequestInit) => {
      const u = String(url);
      if (u.includes('/policies/holidays') && opts?.method === 'POST') {
        holidayRows.push({
          id: 'hol-2',
          holidayDate: '2026-12-31',
          holidayName: 'Cuti Bersama Akhir Tahun',
        });
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: holidayRows[1] }),
        });
      }
      if (u.includes('/policies/holidays') && opts?.method === 'DELETE') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: { deleted: true } }),
        });
      }
      if (u.includes('/policies/holidays')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: [...holidayRows] }),
        });
      }
      if (u.includes('/policies/audit')) {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: [] }) });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            policies: [
              {
                id: 'pol-sla',
                category: 'BLOCKER_SLA',
                configurationValues: {
                  level1Hours: 4,
                  level2Hours: 8,
                  autoEscalateAfterHours: 4,
                  operatingHoursStart: '08:30',
                  operatingHoursEnd: '16:30',
                },
                isIllustrative: false,
                isFallback: false,
                effectiveDate: '2026-12-01',
                endDate: null,
                createdBy: { id: 'u1', fullName: 'Direktur', email: 'dir@dutamedia.com' },
                createdAt: '2026-12-01',
              },
            ],
            owners: [],
          },
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(PolicySettingsView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.find('[data-testid="policy-operating-hours-display"]').text()).toBe('08:30 - 16:30');
    const holidaySection = wrapper.find('[data-testid="company-holidays-section"]');
    expect(holidaySection.exists()).toBe(true);
    expect(holidaySection.text()).toContain('Hari Raya Natal');

    await wrapper.find('[data-testid="input-holiday-date"]').setValue('2026-12-31');
    await wrapper.find('[data-testid="input-holiday-name"]').setValue('Cuti Bersama Akhir Tahun');
    await wrapper.find('.holiday-add-form').trigger('submit');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(
      fetchMock.mock.calls.some(([u, o]) => String(u).includes('/policies/holidays') && o?.method === 'POST'),
    ).toBe(true);
    expect(holidaySection.text()).toContain('Cuti Bersama Akhir Tahun');
  });

  it('displays and saves per-division min/max commitment limits in COMPLIANCE_THRESHOLD policy modal (Fase 1.3 / R-01)', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'usr-dir',
      fullName: 'Direktur',
      email: 'dir@dutamedia.com',
      role: 'CEO_MANAGEMENT',
      status: 'ACTIVE',
    };

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (String(url).includes('/policies/audit')) {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: [] }) });
      }
      if (String(url).includes('/policies/holidays')) {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: [] }) });
      }
      if (init?.method === 'POST' && String(url).includes('/policies')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: { id: 'pol-comp-new' } }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            policies: [
              {
                id: 'pol-quota',
                category: 'COMMITMENT_QUOTA',
                configurationValues: {
                  divisionCommitmentLimits: {
                    Engineering: { minCommitmentsPerDay: 2, maxCommitmentsPerDay: 5 },
                  },
                },
                isIllustrative: false,
                isFallback: false,
                effectiveDate: '2026-12-01',
                endDate: null,
                createdBy: { id: 'usr-dir', fullName: 'Direktur', email: 'dir@dutamedia.com' },
                createdAt: '2026-12-01',
              },
            ],
            owners: [
              {
                id: 'own-1',
                policyCategory: 'COMMITMENT_QUOTA',
                user: { id: 'usr-dir', fullName: 'Direktur', email: 'dir@dutamedia.com' },
              },
            ],
          },
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(PolicySettingsView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Tabel ringkasan batas komitmen per divisi tampil di Section 4
    const summaryTable = wrapper.find('[data-testid="division-commitment-limits-table"]');
    expect(summaryTable.exists()).toBe(true);
    expect(summaryTable.text()).toContain('Engineering');
    expect(summaryTable.text()).toContain('2–5 Komitmen');

    // Buka modal & pilih COMMITMENT_QUOTA
    const openBtn = wrapper.findAll('button').find((b) => b.text().includes('Buat Versi Kebijakan Baru'));
    await openBtn!.trigger('click');
    await wrapper.find('#select-cat').setValue('COMMITMENT_QUOTA');
    await wrapper.vm.$nextTick();

    expect(wrapper.find('[data-testid="division-limits-editor"]').exists()).toBe(true);

    // Uji validasi tolak min > max
    await wrapper.find('[data-testid="input-div-min-Finance"]').setValue(6);
    await wrapper.find('[data-testid="input-div-max-Finance"]').setValue(3);
    await wrapper.find('#input-reason').setValue('Penyesuaian batas komitmen untuk divisi Finance');
    await wrapper.find('.modal-form').trigger('submit.prevent');
    await wrapper.vm.$nextTick();
    expect(wrapper.text()).toContain('tidak boleh lebih besar daripada Batas Maksimalnya');

    // Perbaiki ke nilai sah (Finance: 2-4) lalu kirim
    await wrapper.find('[data-testid="input-div-min-Finance"]').setValue(2);
    await wrapper.find('[data-testid="input-div-max-Finance"]').setValue(4);
    await wrapper.find('.modal-form').trigger('submit.prevent');
    await new Promise((resolve) => setTimeout(resolve, 50));

    const postCall = fetchMock.mock.calls.find(
      ([u, o]) => String(u).includes('/policies') && !String(u).includes('holidays') && o?.method === 'POST',
    );
    expect(postCall).toBeDefined();
    const sentBody = JSON.parse(String(postCall?.[1]?.body));
    expect(sentBody.category).toBe('COMMITMENT_QUOTA');
    expect(sentBody.configurationValues.divisionCommitmentLimits.Engineering).toEqual({
      minCommitmentsPerDay: 2,
      maxCommitmentsPerDay: 5,
    });
    expect(sentBody.configurationValues.divisionCommitmentLimits.Finance).toEqual({
      minCommitmentsPerDay: 2,
      maxCommitmentsPerDay: 4,
    });
  });

  it('displays and saves holiday/weekend morning cutoffs and holidayWorkExpectations in CHECKIN_TIMING modal (Fase 1.5 / R-04)', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'usr-dir',
      fullName: 'Direktur',
      email: 'dir@dutamedia.com',
      role: 'CEO_MANAGEMENT',
      status: 'ACTIVE',
    };

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (String(url).includes('/policies/audit') || String(url).includes('/policies/holidays')) {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: [] }) });
      }
      if (init?.method === 'POST' && String(url).includes('/policies')) {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: { id: 'pol-t-new' } }) });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            policies: [
              {
                id: 'pol-holiday',
                category: 'HOLIDAY_WORK_POLICY',
                configurationValues: {
                  holidayExpectedMorningOnTimeCutoff: '12:00',
                  holidayExpectedMorningLockCutoff: '12:30',
                  optionalWorkdayMorningLockCutoff: '21:00',
                  holidayWorkExpectations: {
                    divisions: ['OperationsInfrastructure'],
                    roles: [],
                    userIds: [],
                  },
                },
                isIllustrative: false,
                isFallback: false,
                effectiveDate: '2026-12-01',
                endDate: null,
                createdBy: { id: 'usr-dir', fullName: 'Direktur', email: 'dir@dutamedia.com' },
                createdAt: '2026-12-01',
              },
            ],
            owners: [
              {
                id: 'own-h',
                policyCategory: 'HOLIDAY_WORK_POLICY',
                user: { id: 'usr-dir', fullName: 'Direktur', email: 'dir@dutamedia.com' },
              },
            ],
          },
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(PolicySettingsView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 50));

    const summary = wrapper.find('[data-testid="holiday-work-expectations-summary"]');
    expect(summary.exists()).toBe(true);
    expect(summary.text()).toContain('Tepat Waktu 12:00 · Kunci 12:30 WIB');
    expect(summary.text()).toContain('Operations & Infrastructure');

    await wrapper.find('[data-testid="btn-edit-section-holiday-policy"]').trigger('click');
    await wrapper.vm.$nextTick();

    await wrapper.find('[data-testid="input-holiday-ontime"]').setValue('11:30');
    await wrapper.find('[data-testid="input-holiday-lock"]').setValue('12:15');
    await wrapper.find('[data-testid="chk-holiday-div-Delivery"]').setValue(true);
    await wrapper.find('#input-reason').setValue('Penyesuaian jadwal libur tim operasional dan delivery');
    await wrapper.find('.modal-form').trigger('submit.prevent');
    await new Promise((resolve) => setTimeout(resolve, 50));

    const postCall = fetchMock.mock.calls.find(
      ([u, o]) => String(u).includes('/policies') && !String(u).includes('holidays') && o?.method === 'POST',
    );
    expect(postCall).toBeDefined();
    const sentBody = JSON.parse(String(postCall?.[1]?.body));
    expect(sentBody.category).toBe('HOLIDAY_WORK_POLICY');
    expect(sentBody.configurationValues.holidayExpectedMorningOnTimeCutoff).toBe('11:30');
    expect(sentBody.configurationValues.holidayExpectedMorningLockCutoff).toBe('12:15');
    expect(sentBody.configurationValues.holidayWorkExpectations.divisions).toContain('Delivery');
  });

  it('allows saving when ONLY nested holidayWorkExpectations changes without false identical-policy rejection', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'usr-dir',
      email: 'dir@dutamedia.com',
      fullName: 'Direktur',
      role: 'CEO_MANAGEMENT',
      status: 'ACTIVE',
      isPolicyOwner: true,
      ownedPolicyCategories: ['HOLIDAY_WORK_POLICY'],
    } as any;

    const fetchMock = vi.fn().mockImplementation((url: string, opts?: any) => {
      if (String(url).includes('/policies/audit') || String(url).includes('/policies/holidays')) {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: [] }) });
      }
      if (String(url).includes('/v1/admin/users')) {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: { data: [] } }) });
      }
      if (String(url).includes('/policies') && opts?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: { id: 'pol-new' } }) });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            policies: [
              {
                id: 'pol-holiday-2',
                category: 'HOLIDAY_WORK_POLICY',
                configurationValues: {
                  holidayExpectedMorningOnTimeCutoff: '12:00',
                  holidayExpectedMorningLockCutoff: '12:30',
                  optionalWorkdayMorningLockCutoff: '21:00',
                  holidayWorkExpectations: {
                    divisions: ['OperationsInfrastructure'],
                    roles: [],
                    userIds: [],
                  },
                },
                isIllustrative: false,
                isFallback: false,
                effectiveDate: '2026-12-01',
                endDate: null,
                createdBy: { id: 'usr-dir', fullName: 'Direktur', email: 'dir@dutamedia.com' },
                createdAt: '2026-12-01',
              },
            ],
            owners: [
              {
                id: 'own-h2',
                policyCategory: 'HOLIDAY_WORK_POLICY',
                user: { id: 'usr-dir', fullName: 'Direktur', email: 'dir@dutamedia.com' },
              },
            ],
          },
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(PolicySettingsView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 50));

    const openBtn = wrapper.findAll('button').find((b) => b.text().includes('Buat Versi Kebijakan Baru'));
    await openBtn!.trigger('click');
    await wrapper.find('#select-cat').setValue('HOLIDAY_WORK_POLICY');
    await wrapper.vm.$nextTick();

    // Ubah HANYA daftar divisi di dalam nested holidayWorkExpectations (semua jam tetap sama)
    await wrapper.find('[data-testid="chk-holiday-div-Delivery"]').setValue(true);
    await wrapper.find('#input-reason').setValue('Menambah divisi Delivery ke kelompok tanggal merah');
    await wrapper.find('.modal-form').trigger('submit.prevent');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.find('.modal-error-alert').exists()).toBe(false);
    const postCall = fetchMock.mock.calls.find(
      ([u, o]) => String(u).includes('/policies') && !String(u).includes('holidays') && o?.method === 'POST',
    );
    expect(postCall).toBeDefined();
  });

  it('provides direct Ubah Batas Komitmen button on Section 4, clear category label, and updated 0-commitment review text', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'usr-dir',
      email: 'dir@dutamedia.com',
      fullName: 'Direktur',
      role: 'CEO_MANAGEMENT',
      status: 'ACTIVE',
      isPolicyOwner: true,
      ownedPolicyCategories: ['COMMITMENT_QUOTA', 'HOLIDAY_WORK_POLICY'],
    } as any;

    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/policies/audit') || String(url).includes('/policies/holidays')) {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: [] }) });
      }
      if (String(url).includes('/v1/admin/users')) {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: { data: [] } }) });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            policies: [],
            owners: [
              {
                id: 'own-q',
                policyCategory: 'COMMITMENT_QUOTA',
                user: { id: 'usr-dir', fullName: 'Direktur', email: 'dir@dutamedia.com' },
              },
              {
                id: 'own-h',
                policyCategory: 'HOLIDAY_WORK_POLICY',
                user: { id: 'usr-dir', fullName: 'Direktur', email: 'dir@dutamedia.com' },
              },
            ],
          },
        }),
      });
    }));

    const wrapper = mount(PolicySettingsView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Teks lama "otomatis menjadi Bebas Komitmen (Disetujui)" sudah diganti dengan alur pemeriksaan atasan Fase 1.4
    expect(wrapper.text()).not.toContain('Status otomatis menjadi Bebas Komitmen (Disetujui)');
    expect(wrapper.text()).toContain('langsung dikirim ke atasan untuk diperiksa');

    const editLimitsBtn = wrapper.find('[data-testid="btn-edit-section-commitment-limits"]');
    expect(editLimitsBtn.exists()).toBe(true);
    expect(editLimitsBtn.text()).toContain('Ubah Batas Komitmen');

    const editHolidayBtn = wrapper.find('[data-testid="btn-edit-section-holiday-policy"]');
    expect(editHolidayBtn.exists()).toBe(true);
    expect(editHolidayBtn.text()).toContain('Ubah Pengaturan');
    expect(wrapper.text()).not.toContain('Ubah Jadwal Libur');
    expect(wrapper.text()).not.toContain('Sedang Berlaku');

    await editLimitsBtn.trigger('click');
    await wrapper.vm.$nextTick();

    const selectEl = wrapper.find('#select-cat').element as HTMLSelectElement;
    expect(selectEl.value).toBe('COMMITMENT_QUOTA');
    expect(wrapper.find('#select-cat').text()).toContain('Batas Komitmen Harian per Divisi');
  });

  it('renders Section 8 POINT_SYSTEM, shortcut to /point-examples, validates basePoints order, submits POST /policies, and formats audit trail in plain Indonesian', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'usr-adm',
      email: 'admin@dutamedia.com',
      fullName: 'Sistem Administrator',
      role: 'SYSTEM_ADMIN',
      status: 'ACTIVE',
      isPolicyOwner: true,
      ownedPolicyCategories: ['POINT_SYSTEM'],
    } as any;

    const fetchMock = vi.fn().mockImplementation((url: string, options?: any) => {
      if (String(url).includes('/policies/audit')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: [
              {
                id: 'aud-pt-1',
                timestamp: '2026-12-16T04:00:00.000Z',
                actor: { fullName: 'Sistem Administrator', email: 'admin@dutamedia.com' },
                actionCode: 'POLICY_VERSION_CREATED',
                category: 'POINT_SYSTEM',
                effectiveDate: '2026-12-16',
                changeJustification: 'Aktivasi konfigurasi awal sistem poin performa',
                valueBefore: null,
                valueAfter: {
                  validationMode: 'MODE_1_MANUAL',
                  targetPointsJuniorIntern: 350,
                  targetPointsStaffSenior: 500,
                  basePoints: { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 },
                  overtimeBonusPoints: 5,
                  holidayWorkBonusPoints: 5,
                },
              },
            ],
          }),
        });
      }
      if (String(url).includes('/policies/holidays')) {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: [] }) });
      }
      if (String(url).includes('/v1/admin/users') || String(url).includes('/v1/organization/users')) {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: { data: [] } }) });
      }
      if (String(url).includes('/policies') && options?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: { id: 'pol-pt-new' } }) });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            policies: [],
            owners: [
              {
                id: 'own-pt',
                policyCategory: 'POINT_SYSTEM',
                user: { id: 'usr-adm', fullName: 'Sistem Administrator', email: 'admin@dutamedia.com' },
              },
            ],
          },
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(PolicySettingsView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 60));

    expect(wrapper.find('[data-testid="point-system-section"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="point-system-penalties-card"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="point-system-penalties-card"]').text()).toContain('-5 / -10');
    expect(wrapper.find('[data-testid="point-system-penalties-card"]').text()).toContain('-25 / -50');
    expect(wrapper.find('[data-testid="point-system-penalties-card"]').text()).toContain('-20');
    expect(wrapper.find('[data-testid="point-system-guardrails-card"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="point-system-guardrails-card"]').text()).toContain('Maks. 5 / hari');
    expect(wrapper.find('[data-testid="link-point-examples"]').attributes('href')).toBe('/point-examples');
    expect(wrapper.text()).toContain('8. Aturan Angka & Mode Sistem Poin Performa');
    expect(wrapper.find('[data-testid="ps-max-self-high-row"]').text()).toContain('2 tugas / hari');
    expect(wrapper.text()).toContain('Mode: Mode 1 (Pemeriksaan Penuh Atasan)');
    expect(wrapper.text()).toContain('Target: 350/500');

    await wrapper.find('[data-testid="btn-edit-section-point-system"]').trigger('click');
    await wrapper.vm.$nextTick();

    expect((wrapper.find('#select-cat').element as HTMLSelectElement).value).toBe('POINT_SYSTEM');
    expect(wrapper.find('[data-testid="point-system-editor"]').exists()).toBe(true);
    // Pastikan 3 mode validasi Fase 4 terbuka dan parameter AI tampil saat Mode 2 / Shadow dipilih
    await wrapper.find('[data-testid="select-pt-mode"]').setValue('MODE_2_AI');
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[data-testid="point-system-ai-params"]').exists()).toBe(true);
    await wrapper.find('[data-testid="select-pt-mode"]').setValue('MODE_1_MANUAL');
    await wrapper.vm.$nextTick();

    // Uji validasi urutan poin dasar yang salah (Low = 15 >= Medium = 10)
    await wrapper.find('[data-testid="input-pt-base-low"]').setValue(15);
    await wrapper.find('#input-reason').setValue('Uji ubah konfigurasi aturan angka sistem poin');
    await wrapper.find('.modal-form').trigger('submit.prevent');
    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(wrapper.find('.modal-error-alert').exists()).toBe(true);
    expect(wrapper.find('.modal-error-alert').text()).toContain('Low < Medium < High < Very High');

    // Perbaiki kembali Low = 5, ubah tambahan lembur ke 7 dan batas Prioritas Tinggi mandiri ke 3, lalu simpan sukses
    await wrapper.find('[data-testid="input-pt-base-low"]').setValue(5);
    await wrapper.find('[data-testid="input-pt-prio-lm"]').setValue(6);
    await wrapper.find('[data-testid="input-pt-prio-hv"]').setValue(12);
    await wrapper.find('[data-testid="input-pt-max-self-high"]').setValue(3);
    await wrapper.find('[data-testid="input-pt-overtime"]').setValue(7);
    await wrapper.find('.modal-form').trigger('submit.prevent');
    await new Promise((resolve) => setTimeout(resolve, 50));

    const postCall = fetchMock.mock.calls.find(
      ([u, o]) => String(u).includes('/policies') && !String(u).includes('holidays') && o?.method === 'POST',
    );
    expect(postCall).toBeDefined();
    const sentBody = JSON.parse(String(postCall?.[1]?.body));
    expect(sentBody.category).toBe('POINT_SYSTEM');
    expect(sentBody.configurationValues.overtimeBonusPoints).toBe(7);
    expect(sentBody.configurationValues.priorityBonusLowMedium).toBe(6);
    expect(sentBody.configurationValues.priorityBonusHighVeryHigh).toBe(12);
    expect(sentBody.configurationValues.maxSelfHighPriorityPerDay).toBe(3);
  });
});

