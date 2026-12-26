import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import MorningCommitmentView from './MorningCommitmentView.vue';
import { useAuthStore } from '../../stores/auth';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';

describe('MorningCommitmentView.vue (WP-EP05-TK006 / Prototipe 02 & DEF-001 Verification)', () => {
  let router: any;

  beforeEach(() => {
    window.localStorage.clear();
    setActivePinia(createPinia());
    router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/', component: { template: '<div>Dashboard</div>' } },
        { path: '/daily/morning', component: MorningCommitmentView },
        { path: '/daily/additional-work', component: { template: '<div>Add</div>' } },
        { path: '/daily/eod', component: { template: '<div>EOD</div>' } },
        { path: '/daily/overtime', component: { template: '<div>Overtime</div>' } },
        { path: '/daily/history', component: { template: '<div>History</div>' } },
        { path: '/profile', component: { template: '<div>Profile</div>' } },
        { path: '/corrections/morning', component: { template: '<div>MorningCorrection</div>' } },
        { path: '/raise-blockers', component: { template: '<div>Raise</div>' } },
      ],
    });
  });

  it('renders Morning Commitment header and context panels', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-10-28',
          currentTime: '08:30',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: null,
          tomorrowPriority: 'Selesaikan optimasi redis sebelum sprint review',
          availableCarryOvers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(wrapper.text()).toContain('Morning Commitment');
    expect(wrapper.text()).toContain('Konteks Hari Ini');
    expect(wrapper.text()).toContain('Batas On-Time');
    expect(wrapper.text()).toContain('Initial Daily Status');
  });

  it('renders restructured and decluttered context metric cards with dynamic date badge (IMP-027)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-10-30',
          currentTime: '08:45',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '23:59',
            isMorningLocked: false,
          },
          record: null,
          tomorrowPriority: 'Selesaikan optimasi redis sebelum sprint review',
          availableCarryOvers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 30));

    // 1. Right header tag renders dynamic Indonesian day and date
    const dateBadge = wrapper.find('[data-testid="context-date-badge"]');
    expect(dateBadge.exists()).toBe(true);
    expect(dateBadge.text()).toBe('Jumat, 30 Oktober 2026');

    // 2. Subkotak 1: Batas On-Time without subtext
    const ontimeCard = wrapper.find('[data-testid="context-item-ontime"]');
    expect(ontimeCard.exists()).toBe(true);
    expect(ontimeCard.text()).toContain('Batas On-Time');
    expect(ontimeCard.text()).toContain('09:00 WIB');
    expect(ontimeCard.find('.context-sub').exists()).toBe(false);

    // 3. Subkotak 2: Batas Cut-Off without subtext
    const cutoffCard = wrapper.find('[data-testid="context-item-cutoff"]');
    expect(cutoffCard.exists()).toBe(true);
    expect(cutoffCard.text()).toContain('Batas Cut-Off');
    expect(cutoffCard.text()).toContain('23:59 WIB');
    expect(cutoffCard.find('.context-sub').exists()).toBe(false);

    // 4. Subkotak 3: Status Waktu without server time subtext
    const timeStatusCard = wrapper.find('[data-testid="context-item-time-status"]');
    expect(timeStatusCard.exists()).toBe(true);
    expect(timeStatusCard.text()).toContain('Status Waktu');
    expect(timeStatusCard.text()).toContain('ON-TIME');
    expect(timeStatusCard.text()).not.toContain('Jam Server');

    // 5. Subkotak 4: Status Awal Hari without risk aggregation subtext
    const riskStatusCard = wrapper.find('[data-testid="context-item-initial-status"]');
    expect(riskStatusCard.exists()).toBe(true);
    expect(riskStatusCard.text()).toContain('Status Awal Hari');
    expect(riskStatusCard.text()).toContain('GREEN — Terkendali');
    expect(riskStatusCard.text()).not.toContain('Agregasi Tingkat Risiko');

    // Redundant text eliminated
    expect(wrapper.text()).not.toContain('Hari Kerja Aktif');
    expect(wrapper.text()).not.toContain('Kebijakan: On-Time');
  });

  it('renders human-friendly late banner and Terlambat (LATE) badge without Grace Period jargon (IMP-028)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-10-30',
          currentTime: '09:15',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '23:59',
            isMorningLocked: false,
          },
          record: null,
          tomorrowPriority: 'Selesaikan optimasi redis sebelum sprint review',
          availableCarryOvers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 30));

    // 1. Late alert banner is rendered cleanly without redundant range in title
    const lateBanner = wrapper.find('[data-testid="late-alert-banner"]');
    expect(lateBanner.exists()).toBe(true);
    expect(lateBanner.text()).toContain('Pengisian Melewati Batas Waktu:');
    expect(lateBanner.text()).toContain('Batas waktu On-Time (09:00 WIB) telah berakhir');
    expect(lateBanner.text()).toContain('sebelum sistem terkunci pada pukul 23:59 WIB');
    expect(lateBanner.text()).toContain('Terlambat (LATE)');

    // 2. Technical and confusing jargon is completely eliminated
    expect(wrapper.text()).not.toContain('Grace Period');
    expect(wrapper.text()).not.toContain('Jendela Toleransi');

    // 3. Status Waktu badge in Subkotak 3 displays "Terlambat (LATE)"
    const timeStatusCard = wrapper.find('[data-testid="context-item-time-status"]');
    expect(timeStatusCard.exists()).toBe(true);
    expect(timeStatusCard.text()).toContain('Terlambat (LATE)');
  });

  it('eliminates internal architecture code DEC-004 from zero commitment checkbox label (IMP-029)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-10-30',
          currentTime: '08:30',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '23:59',
            isMorningLocked: false,
          },
          record: null,
          tomorrowPriority: 'Selesaikan optimasi redis sebelum sprint review',
          availableCarryOvers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 20));

    const zeroLabel = wrapper.find('[data-testid="zero-commitment-label"]');
    expect(zeroLabel.exists()).toBe(true);
    expect(zeroLabel.text()).toBe('Hari ini tidak ada komitmen harian khusus (0 Komitmen)');
    expect(zeroLabel.text()).not.toContain('DEC-004');
    expect(zeroLabel.text()).not.toContain('Zero Commitment');
  });

  it('toggles zero commitment mode on checkbox check (DEC-004)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-10-28',
          currentTime: '08:30',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: null,
          tomorrowPriority: 'Selesaikan optimasi redis sebelum sprint review',
          availableCarryOvers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 20));

    const checkbox = wrapper.find('input[type="checkbox"]');
    expect(checkbox.exists()).toBe(true);

    await checkbox.setValue(true);
    expect(wrapper.text()).toContain('Alasan Tidak Menetapkan Komitmen');
    expect(wrapper.text()).toContain('Bebas Komitmen (Disetujui)');
  });

  it('transforms zero commitment explanation into business language (IMP-030)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-10-30',
          currentTime: '08:30',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '23:59',
            isMorningLocked: false,
          },
          record: null,
          tomorrowPriority: 'Selesaikan optimasi redis sebelum sprint review',
          availableCarryOvers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 20));

    const checkbox = wrapper.find('[data-testid="zero-commitment-checkbox"]');
    await checkbox.setValue(true);

    const subtext = wrapper.find('[data-testid="zero-commitment-subtext"]');
    expect(subtext.exists()).toBe(true);
    expect(subtext.text()).toContain('Bebas Komitmen (Disetujui)');
    expect(subtext.text()).toContain('Pelanggaran Pengisian (No Submission)');
    expect(subtext.text()).not.toContain('NOT_APPLICABLE');
    expect(subtext.text()).not.toContain('NO_COMMITMENT');
  });

  it('allows adding commitment slots up to 3 (DEC-004)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-10-28',
          currentTime: '08:30',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: null,
          tomorrowPriority: 'Selesaikan optimasi redis sebelum sprint review',
          availableCarryOvers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(wrapper.text()).toContain('Daftar Komitmen Hari Ini (1/3)');

    const addBtn = wrapper.findAll('button').find(b => b.text().includes('Tambah Slot'));
    expect(addBtn).toBeDefined();

    await addBtn?.trigger('click');
    expect(wrapper.text()).toContain('Daftar Komitmen Hari Ini (2/3)');
  });

  // =========================================================================
  // PENGUJIAN TIGA KONDISI DEF-001 (Kondisi A, B, C)
  // =========================================================================

  it('Kondisi A — Belum Submit: timestamp null, sebelum cutoff, form aktif dan submit tersedia', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-10-28',
          currentTime: '08:30',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: null, // Belum ada record submission
          availableCarryOvers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 20));

    // 1. Form dapat diisi (tidak disabled)
    const textarea = wrapper.find('textarea');
    expect(textarea.attributes('disabled')).toBeUndefined();

    // 2. Tombol submit tersedia di action footer
    const submitBtn = wrapper.findAll('button').find(b => b.text().includes('Kirim Morning Commitment'));
    expect(submitBtn).toBeDefined();

    // 3. Banner terkunci tidak ditampilkan
    expect(wrapper.find('.alert-banner.submitted').exists()).toBe(false);
    expect(wrapper.text()).toContain('ON-TIME');
    expect(wrapper.text()).not.toContain('SUBMITTED (Terkunci)');
  });

  it('Kondisi B — Sudah Submit: timestamp tersedia, form terkunci dan submit tersembunyi (DEF-001)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-10-28',
          currentTime: '08:50',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: {
            id: 'rec-1',
            morningSubmittedAt: '2026-10-28T08:45:00.000Z', // Sudah disubmit
            initialDailyStatus: 'GREEN',
            commitments: [
              {
                taskText: 'Selesaikan sprint delivery',
                initialRisk: 'GREEN',
                referenceLink: null,
                carryOverDaysCount: 0,
              },
            ],
          },
          availableCarryOvers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 20));

    // 1. Banner status terkunci ditampilkan dengan benar
    expect(wrapper.find('.alert-banner.submitted').exists()).toBe(true);
    expect(wrapper.text()).toContain('Morning Commitment Telah Terkunci (Baseline Locked)');
    expect(wrapper.text()).toContain('SUBMITTED (Terkunci)');

    // 2. Tampilan beralih ke Summary View resmi (tidak ada lagi input textarea yang meminta isian)
    expect(wrapper.find('[data-testid="morning-summary-panel"]').exists()).toBe(true);
    expect(wrapper.find('textarea').exists()).toBe(false);
    expect(wrapper.text()).toContain('Proyek:');
    expect(wrapper.text()).not.toContain('Tautan / PR / Tiket:');
    expect(wrapper.text()).not.toContain('Blocker Aktif:');

    // 3. Tombol submit tidak tersedia (action footer disembunyikan)
    const submitBtn = wrapper.findAll('button').find(b => b.text().includes('Kirim Morning Commitment'));
    expect(submitBtn).toBeUndefined();

    // 4. Tombol tambah slot juga disembunyikan
    const addBtn = wrapper.findAll('button').find(b => b.text().includes('Tambah Slot'));
    expect(addBtn).toBeUndefined();

    // 5. Tautan ke rute koreksi resmi tersedia
    const correctionLink = wrapper.findAllComponents({ name: 'AccessLink' }).find(c => c.props('to') === '/corrections/morning');
    expect(correctionLink).toBeDefined();
  });

  it('Kondisi C — Setelah Refresh: status dimuat dari backend dan form tetap terkunci persisten', async () => {
    // Tahap 1: Memuat halaman pertama kali saat sudah disubmit
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-10-28',
          currentTime: '09:10',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: {
            id: 'rec-today-persisted',
            morningSubmittedAt: '2026-10-28T08:40:00.000Z',
            initialDailyStatus: 'AMBER',
            commitments: [
              {
                taskText: 'Investigasi blocker infrastruktur',
                initialRisk: 'AMBER',
                knownBlockerNote: 'Menunggu kredensial staging',
                carryOverDaysCount: 0,
              },
            ],
          },
          availableCarryOvers: [],
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });

    await new Promise((resolve) => setTimeout(resolve, 20));

    // Verifikasi kondisi awal terkunci beralih ke Summary View
    expect(wrapper.text()).toContain('SUBMITTED (Terkunci)');
    expect(wrapper.find('[data-testid="morning-summary-panel"]').exists()).toBe(true);
    expect(wrapper.find('textarea').exists()).toBe(false);
    expect(wrapper.findAll('button').find(b => b.text().includes('Kirim Morning Commitment'))).toBeUndefined();

    // Tahap 2: Simulasikan refresh halaman (komponen dimuat ulang dan fetch dipanggil kembali)
    const refreshedWrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 20));

    // Form harus tetap terkunci persisten dari data database dan tetap di Summary View
    expect(fetchMock).toHaveBeenCalled();
    expect(refreshedWrapper.text()).toContain('SUBMITTED (Terkunci)');
    expect(refreshedWrapper.find('.alert-banner.submitted').exists()).toBe(true);
    expect(refreshedWrapper.find('[data-testid="morning-summary-panel"]').exists()).toBe(true);
    expect(refreshedWrapper.find('textarea').exists()).toBe(false);
    expect(refreshedWrapper.findAll('button').find(b => b.text().includes('Kirim Morning Commitment'))).toBeUndefined();
  });

  it('renders consistent "Laporkan Blocker" button linking to /blockers/raise on workflow bar (IMP-016)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-10-28',
          currentTime: '08:30',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: null,
          tomorrowPriority: 'Selesaikan optimasi redis sebelum sprint review',
          availableCarryOvers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 20));

    const blockerBtn = wrapper.find('[data-testid="report-blocker-btn"]');
    expect(blockerBtn.exists()).toBe(true);
    expect(blockerBtn.text()).toContain('Laporkan Blocker');
    expect(blockerBtn.attributes('href')).toBe('/raise-blockers');
  });

  it('renders role-based responsive placeholder with canonical prompt hint (PRD v1.6 FR-12 / AC-37)', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'usr-1',
      fullName: 'Aditya Nugroho',
      email: 'dev.frontend@dutamedia.com',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
    };

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-11-04',
          currentTime: '08:30',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: null,
          tomorrowPriority: 'Selesaikan optimasi redis sebelum sprint review',
          availableCarryOvers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 20));

    const textarea = wrapper.find('.slots-body textarea.input-control');
    expect(textarea.exists()).toBe(true);
    expect(textarea.attributes('placeholder')).toContain('Deskripsikan deliverable utama yang dapat diverifikasi selesai hari ini.');
    expect(textarea.attributes('placeholder')).toContain('Menyelesaikan implementasi fitur dan memastikan perubahan siap diuji');
  });

  it('menampilkan placeholder komitmen pagi sesuai divisi asli akun (Delivery & Finance, Temuan 1)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-11-22',
          currentTime: '08:30',
          cutoffTimings: { morningOnTimeCutoff: '09:00', morningLockCutoff: '09:30', isMorningLocked: false },
          record: null,
          availableCarryOvers: [],
        },
      }),
    }));

    const authStore = useAuthStore();
    authStore.user = {
      id: 'usr-del',
      fullName: 'Bagas Saputra',
      email: 'product@dutamedia.com',
      role: 'PROJECT_MANAGER',
      function: 'Delivery',
      status: 'ACTIVE',
    };

    const wrapperDelivery = mount(MorningCommitmentView, { global: { plugins: [router] } });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(wrapperDelivery.find('.slots-body textarea.input-control').attributes('placeholder')).toContain(
      'Menyelesaikan koordinasi atau pekerjaan yang mendukung delivery proyek hari ini',
    );

    authStore.user = {
      id: 'usr-fin',
      fullName: 'Intan Permata',
      email: 'staff.finance@dutamedia.com',
      role: 'EMPLOYEE',
      function: 'Finance',
      status: 'ACTIVE',
    };

    const wrapperFinance = mount(MorningCommitmentView, { global: { plugins: [router] } });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(wrapperFinance.find('.slots-body textarea.input-control').attributes('placeholder')).toContain(
      'Menyelesaikan rekonsiliasi atau proses administrasi keuangan yang menjadi prioritas hari ini',
    );
  });

  it('handles Copy-Forward UX: clean titles, non-destructive slot placement, single-click disable, and reset on delete', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-11-06',
          currentTime: '08:30',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: null,
          tomorrowPriority: 'Selesaikan optimasi redis sebelum sprint review',
          availableCarryOvers: [
            {
              originCommitmentId: 'origin-123',
              taskText: 'Tugas Lanjutan Kemarin',
              suggestedRisk: 'AMBER',
              carryOverDaysCount: 1,
              isAmberWarningAdvised: false,
              projectCode: 'PRJ-CORE',
              referenceLink: '',
              continuationReason: 'Menunggu hasil pengujian benchmark',
            },
          ],
          availableProjects: [
            { projectCode: 'PRJ-CORE', projectName: 'Proyek Inti Uji' },
          ],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 20));

    // 1. Verify clean titles
    const copyPanel = wrapper.find('.copy-forward-panel');
    expect(copyPanel.exists()).toBe(true);
    expect(copyPanel.find('h2').text()).toBe('Draf Tugas Berlanjut dari Kemarin');

    // Expand panel
    await copyPanel.find('.panel-head').trigger('click');
    expect(copyPanel.find('.copy-desc').text()).toBe('Pilih tugas dari hari kerja sebelumnya untuk disalin ke slot komitmen hari ini:');
    expect(copyPanel.find('.carry-note').exists()).toBe(true);
    expect(copyPanel.find('.carry-note .note-val').text()).toBe('"Menunggu hasil pengujian benchmark"');

    // Verify Tomorrow Priority banner from yesterday EOD
    const tomorrowBanner = wrapper.find('[data-testid="tomorrow-priority-banner"]');
    expect(tomorrowBanner.exists()).toBe(true);
    expect(tomorrowBanner.text()).toContain('Prioritas Kemarin Sore:');
    expect(tomorrowBanner.text()).toContain('Selesaikan optimasi redis sebelum sprint review');

    // 2. Put user input in Slot 1 (e.g. choose a project) to test non-destructive placement
    const projectSelect = wrapper.find('.slot-card select');
    await projectSelect.setValue('PRJ-CORE');

    // 3. Click "Salin ke Slot"
    const copyBtn = copyPanel.find('.carry-card button');
    expect(copyBtn.text()).toContain('Salin ke Slot');
    await copyBtn.trigger('click');

    // 4. Verify Slot 1 was NOT overridden, and a new slot was added
    const slotCards = wrapper.findAll('.slot-card');
    expect(slotCards.length).toBe(2);
    // Slot 1 still has projectCode, taskText is empty
    expect(slotCards[0].find('textarea').element.value).toBe('');
    // Slot 2 has the copied carry-over
    expect(slotCards[1].find('textarea').element.value).toBe('Tugas Lanjutan Kemarin');

    // 5. Verify button is now disabled and displays "Sudah Tersalin"
    expect(copyBtn.attributes('disabled')).toBeDefined();
    expect(copyBtn.text()).toContain('Sudah Tersalin');

    // 6. Delete Slot 2 (which holds the draft)
    const removeBtnSlot2 = slotCards[1].find('.remove-btn');
    await removeBtnSlot2.trigger('click');

    // Verify draft button is re-enabled!
    expect(copyBtn.attributes('disabled')).toBeUndefined();
    expect(copyBtn.text()).toContain('Salin ke Slot');
  });

  it('automatically synchronizes state to locked mode when multi-tab submission collision (422 ALREADY_SUBMITTED) occurs', async () => {
    let callCount = 0;
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string, opts?: any) => {
      callCount++;
      // Initial load: record is null
      if (url.includes('/daily/today') && callCount === 1) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              workDate: '2026-11-06',
              currentTime: '08:30',
              cutoffTimings: {
                morningOnTimeCutoff: '09:00',
                morningLockCutoff: '09:30',
                isMorningLocked: false,
              },
              record: null,
              availableCarryOvers: [],
            },
          }),
        });
      }

      // Submit POST call fails with 422
      if (url.includes('/daily/morning') && opts?.method === 'POST') {
        return Promise.resolve({
          ok: false,
          status: 422,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            code: 'BUSINESS_RULE_ALREADY_SUBMITTED',
            message: 'Morning Commitment hari ini telah diserahkan dan terkunci. Perubahan data wajib melalui alur permohonan koreksi resmi.',
            statusCode: 422,
          }),
        });
      }

      // Subsequent /daily/today load returns the submitted record
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: {
            workDate: '2026-11-06',
            currentTime: '08:35',
            cutoffTimings: {
              morningOnTimeCutoff: '09:00',
              morningLockCutoff: '09:30',
              isMorningLocked: false,
            },
            record: {
              id: 'rec-123',
              morningSubmittedAt: '2026-11-06T08:32:00.000Z',
              initialDailyStatus: 'GREEN',
              commitments: [
                {
                  id: 'c-1',
                  sequenceNo: 1,
                  taskText: 'Submitted from Tab 1',
                  initialRisk: 'GREEN',
                },
              ],
            },
            availableCarryOvers: [],
          },
        }),
      });
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((r) => setTimeout(r, 50));

    // Fill in commitment text + declare no before evidence (Wajib Cerdas)
    const textarea = wrapper.find('textarea');
    await textarea.setValue('Task from Tab 2');
    await wrapper.find('.eu-declare-row input[type="checkbox"]').setValue(true);

    // Click submit
    const submitBtn = wrapper.findAll('button').find((b) => b.text().includes('Kirim Morning Commitment'));
    expect(submitBtn).toBeDefined();
    await submitBtn!.trigger('click');
    await new Promise((r) => setTimeout(r, 50));

    // Error toast should appear with clean message without DEC-001
    const errorToast = wrapper.find('.toast-popup.error');
    expect(errorToast.exists()).toBe(true);
    expect(errorToast.text()).toContain('Morning Commitment hari ini telah diserahkan dan terkunci.');
    expect(errorToast.text()).not.toContain('DEC-001');

    // View should have automatically loaded the locked baseline
    expect(wrapper.text()).toContain('Morning Commitment Telah Terkunci');
    expect(wrapper.text()).toContain('Submitted from Tab 1');
  });

  it('menampilkan Prioritas Kemarin Sore bahkan setelah Morning Commitment terkunci (Temuan 1a)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-11-20',
          currentTime: '08:45',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          tomorrowPriority: 'Validasi kriteria UAT modul billing bersama QA',
          record: {
            id: 'rec-submitted-with-tp',
            morningSubmittedAt: '2026-11-20T01:35:00.000Z',
            initialDailyStatus: 'GREEN',
            commitments: [
              {
                taskText: 'Finalisasi spesifikasi modul billing',
                initialRisk: 'GREEN',
                referenceLink: null,
                carryOverDaysCount: 0,
              },
            ],
          },
          availableCarryOvers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((r) => setTimeout(r, 30));

    const banner = wrapper.find('[data-testid="tomorrow-priority-banner"]');
    expect(banner.exists()).toBe(true);
    expect(banner.text()).toContain('Prioritas Kemarin Sore:');
    expect(banner.text()).toContain('Validasi kriteria UAT modul billing bersama QA');
  });

  it('mendukung peringatan Carry-Over #2+, auto-isi Catatan EOD untuk AMBER, dan pemilihan multi-item via checkbox (Temuan 1b)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-11-20',
          currentTime: '08:30',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: null,
          tomorrowPriority: 'Prioritas hari ini',
          availableCarryOvers: [
            {
              originCommitmentId: 'co-2',
              taskText: 'Finalisasi spesifikasi penagihan PRJ-PORTAL',
              suggestedRisk: 'AMBER',
              carryOverDaysCount: 2,
              isAmberWarningAdvised: true,
              projectCode: 'PRJ-PORTAL',
              referenceLink: 'https://github.com/dutamedia/workpulse/issues/214',
              continuationReason: 'Masih menunggu tabel tarif pajak final dari Finance',
            },
            {
              originCommitmentId: 'co-1',
              taskText: 'Menyusun dokumen Acceptance Criteria SSO Enterprise',
              suggestedRisk: 'GREEN',
              carryOverDaysCount: 1,
              isAmberWarningAdvised: false,
              projectCode: 'PRJ-CORE',
              referenceLink: '',
              continuationReason: 'Tinggal melengkapi skenario batas sesi paralel',
            },
          ],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((r) => setTimeout(r, 30));

    const copyPanel = wrapper.find('.copy-forward-panel');
    await copyPanel.find('.panel-head').trigger('click');

    // 1. Peringatan amber muncul pada Carry-Over #2 dengan teks 2+ hari berturut-turut
    expect(copyPanel.text()).toContain('Carry-Over Berulang · Hari ke-2');
    expect(copyPanel.text()).toContain('Carry-Over · Hari ke-1');
    expect(copyPanel.text()).toContain('Tugas berlanjut 2+ hari berturut-turut — Disarankan YELLOW (Waspada)');
    expect(copyPanel.text()).toContain('Sumber:');
    expect(copyPanel.text()).toContain('Keputusan EOD:');

    // 2. Centang kedua item dan klik tombol "Gunakan Item Terpilih ke Slot Hari Ini"
    const checkboxes = copyPanel.findAll('[data-testid="carry-over-checkbox"]');
    expect(checkboxes.length).toBe(2);
    await checkboxes[0].setValue(true);
    await checkboxes[1].setValue(true);

    const applySelectedBtn = copyPanel.find('[data-testid="btn-apply-selected-carry-overs"]');
    expect(applySelectedBtn.exists()).toBe(true);
    await applySelectedBtn.trigger('click');

    // 3. Kedua slot otomatis terisi dan slot berulang menyorot peringatan carry-over berulang
    const slotCards = wrapper.findAll('.slot-card');
    expect(slotCards.length).toBe(2);
    expect(slotCards[0].find('[data-testid="carry-over-recurring-alert"]').exists()).toBe(true);
    expect(slotCards[0].find('textarea').element.value).toBe('Finalisasi spesifikasi penagihan PRJ-PORTAL');
    const slot0Textareas = slotCards[0].findAll('textarea');
    expect(slot0Textareas[1].element.value).toBe('Masih menunggu tabel tarif pajak final dari Finance');
    expect(slotCards[1].find('textarea').element.value).toBe('Menyusun dokumen Acceptance Criteria SSO Enterprise');
  });

  it('menyimpan draf ke localStorage, memulihkan setelah refresh (F5), dan membersihkan draf setelah submit resmi (Temuan 1c)', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'usr-dio-1',
      fullName: 'Bagas Saputra',
      email: 'product@dutamedia.com',
      role: 'PROJECT_MANAGER',
      status: 'ACTIVE',
    };

    let submitted = false;
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string, opts?: any) => {
      if (url.includes('/daily/morning') && opts?.method === 'POST') {
        submitted = true;
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: { morningSubmittedAt: '2026-11-20T01:40:00.000Z' },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: {
            workDate: '2026-11-20',
            currentTime: '08:30',
            cutoffTimings: {
              morningOnTimeCutoff: '09:00',
              morningLockCutoff: '09:30',
              isMorningLocked: false,
            },
            record: submitted
              ? {
                  id: 'rec-new-1',
                  morningSubmittedAt: '2026-11-20T01:40:00.000Z',
                  initialDailyStatus: 'GREEN',
                  commitments: [
                    {
                      taskText: 'Menyelesaikan draf UAT modul baru untuk sprint berjalan',
                      initialRisk: 'GREEN',
                      carryOverDaysCount: 0,
                    },
                  ],
                }
              : null,
            availableCarryOvers: [],
          },
        }),
      });
    }));

    const wrapper1 = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((r) => setTimeout(r, 30));

    // 1. Isi teks komitmen & klik tombol "Simpan Draf"
    expect(wrapper1.find('.footer-info-text').text()).toBe(
      'Pastikan seluruh komitmen telah diisi dengan akurat sebelum batas cut-off.',
    );
    await wrapper1.find('.slots-body textarea.input-control').setValue(
      'Menyelesaikan draf UAT modul baru untuk sprint berjalan',
    );
    const saveDraftBtn = wrapper1.find('[data-testid="btn-save-draft"]');
    expect(saveDraftBtn.exists()).toBe(true);
    await saveDraftBtn.trigger('click');

    expect(wrapper1.find('[data-testid="draft-saved-status"]').exists()).toBe(true);
    expect(window.localStorage.getItem('wp_morning_draft_usr-dio-1_2026-11-20')).toBeTruthy();

    // 2. Simulasikan refresh halaman (mount ulang komponen tanpa submit)
    const wrapper2 = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((r) => setTimeout(r, 30));

    expect((wrapper2.find('.slots-body textarea.input-control').element as HTMLTextAreaElement).value).toBe(
      'Menyelesaikan draf UAT modul baru untuk sprint berjalan',
    );
    expect(wrapper2.find('[data-testid="draft-saved-status"]').exists()).toBe(true);

    // 3. Submit resmi -> draf lokal harus otomatis dibersihkan
    await wrapper2.find('.eu-declare-row input[type="checkbox"]').setValue(true);
    await wrapper2.find('[data-testid="btn-submit-morning"]').trigger('click');
    await new Promise((r) => setTimeout(r, 40));

    expect(window.localStorage.getItem('wp_morning_draft_usr-dio-1_2026-11-20')).toBeNull();
  });

  it('auto-locks Morning Commitment when activeExemption is active without requiring 0 commitments (DEC-018)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-11-24',
          currentTime: '08:30',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          activeLeave: null,
          activeExemption: {
            id: 'ex-today-1',
            exemptionCategory: 'Dinas Luar',
            officialReferenceNumber: 'ST/HRGA/2026/XI/104',
            startDate: '2026-11-24',
            endDate: '2026-11-25',
            reason: 'Kunjungan implementasi ke kantor klien',
          },
          record: null,
          availableCarryOvers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((r) => setTimeout(r, 30));

    expect(wrapper.find('[data-testid="exemption-active-banner"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="exemption-notice-box"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Dinas Luar');
    expect(wrapper.text()).toContain('ST/HRGA/2026/XI/104');
    expect(wrapper.find('[data-testid="btn-submit-morning"]').exists()).toBe(false);
  });

  it('enforces RED requires active blocker ticket with Cara A shortcut and keeps AMBER optional (DEC-020 & DEC-021)', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'usr-red-1',
      email: 'dev@dutamedia.com',
      fullName: 'Aditya Nugroho',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
    } as any;

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-11-24',
          currentTime: '08:30',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: null,
          availableCarryOvers: [],
          activeBlockers: [
            {
              id: 'blk-100',
              code: '#BLK-100',
              description: 'Database staging error',
              severity: 'CRITICAL',
              projectCodeReference: 'PRJ-CORE',
              status: 'OPEN',
            },
          ],
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((r) => setTimeout(r, 30));

    await wrapper.find('.slots-body textarea.input-control').setValue('Deploy integrasi pembayaran ke staging');

    // 1. Pilih AMBER tanpa blocker -> harus bisa dikirim bila uraian risiko diisi
    await wrapper.find('input[type="radio"][value="AMBER"]').setValue(true);
    expect(wrapper.find('[data-testid="amber-blocker-hint-0"]').exists()).toBe(true);

    // 2. Pilih RED tanpa blocker -> muncul CTA + Buat Tiket Blocker Sekarang dan submit ditolak sebelum API POST
    await wrapper.find('input[type="radio"][value="RED"]').setValue(true);
    expect(wrapper.find('[data-testid="red-blocker-cta-0"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="btn-create-blocker-for-slot-0"]').exists()).toBe(true);

    await wrapper.find('[data-testid="btn-submit-morning"]').trigger('click');
    await new Promise((r) => setTimeout(r, 20));
    expect(wrapper.text()).toContain('Komitmen berisiko RED wajib mengaitkan tiket Blocker penyebab hambatan');
    expect(fetchMock).toHaveBeenCalledTimes(1); // Hanya GET /daily/today, tidak mengirim POST
  });

  it('auto-links returned linkedBlockerId query param after Cara A redirect from RaiseBlockerView (DEC-020)', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'usr-return-1',
      email: 'dev@dutamedia.com',
      fullName: 'Aditya Nugroho',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
    } as any;

    window.localStorage.setItem(
      'wp_morning_draft_usr-return-1_2026-11-24',
      JSON.stringify({
        isZeroCommitment: false,
        zeroCommitmentReason: '',
        commitmentSlots: [
          {
            taskText: 'Rilis API ke server staging hari ini',
            referenceLink: '',
            projectCode: 'PRJ-CORE',
            linkedBlockerId: '',
            initialRisk: 'RED',
            knownBlockerNote: '',
            supportNeeded: '',
            carryOverDaysCount: 0,
          },
        ],
        savedAt: '2026-11-24T01:30:00.000Z',
      }),
    );

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-11-24',
          currentTime: '08:35',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: null,
          availableCarryOvers: [],
          activeBlockers: [
            {
              id: 'blk-new-77',
              code: '#BLK-NEW77',
              description: 'Server staging kehabisan disk space',
              severity: 'CRITICAL',
              projectCodeReference: 'PRJ-CORE',
              status: 'OPEN',
            },
          ],
        },
      }),
    }));

    await router.push('/daily/morning?linkedBlockerId=blk-new-77&slot=0');
    await router.isReady();

    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    const scrollIntoViewMock = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    try {
      const wrapper = mount(MorningCommitmentView, {
        global: { plugins: [router] },
      });
      await new Promise((r) => setTimeout(r, 40));

      const selectEl = wrapper.find('[data-testid="hindered-blocker-select-0"]').element as HTMLSelectElement;
      expect(selectEl.value).toBe('blk-new-77');
      expect(wrapper.text()).toContain('Tiket Blocker baru berhasil ditautkan ke Komitmen #1');

      const slotCard = wrapper.find('[data-testid="commitment-slot-card-0"]');
      expect(slotCard.exists()).toBe(true);
      expect(slotCard.classes()).toContain('slot-linked-highlight');
      expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

  it('auto-scrolls and highlights Komitmen #2 cleanly when returning with slot=1, and supports returnSlot cancel flow', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'usr-return-2',
      email: 'dev@dutamedia.com',
      fullName: 'Aditya Nugroho',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
    } as any;

    window.localStorage.setItem(
      'wp_morning_draft_usr-return-2_2026-11-24',
      JSON.stringify({
        isZeroCommitment: false,
        zeroCommitmentReason: '',
        commitmentSlots: [
          {
            taskText: 'Selesaikan unit test modul auth',
            referenceLink: '',
            projectCode: 'PRJ-CORE',
            linkedBlockerId: '',
            initialRisk: 'GREEN',
            knownBlockerNote: '',
            supportNeeded: '',
            carryOverDaysCount: 0,
          },
          {
            taskText: 'Deploy API ke server staging',
            referenceLink: '',
            projectCode: 'PRJ-CORE',
            linkedBlockerId: '',
            initialRisk: 'RED',
            knownBlockerNote: '',
            supportNeeded: '',
            carryOverDaysCount: 0,
          },
        ],
        savedAt: '2026-11-24T01:30:00.000Z',
      }),
    );

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-11-24',
          currentTime: '08:35',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: null,
          availableCarryOvers: [],
          activeBlockers: [
            {
              id: 'blk-slot-2',
              code: '#BLK-SLOT2',
              description: 'Credential staging expired',
              severity: 'CRITICAL',
              projectCodeReference: 'PRJ-CORE',
              status: 'OPEN',
            },
          ],
        },
      }),
    }));

    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    const scrollIntoViewMock = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    try {
      await router.push('/daily/morning?linkedBlockerId=blk-slot-2&slot=1');
      await router.isReady();

      const wrapper = mount(MorningCommitmentView, {
        global: { plugins: [router] },
      });
      await new Promise((r) => setTimeout(r, 40));

      const select2 = wrapper.find('[data-testid="hindered-blocker-select-1"]').element as HTMLSelectElement;
      expect(select2.value).toBe('blk-slot-2');
      expect(wrapper.find('[data-testid="commitment-slot-card-0"]').classes()).not.toContain('slot-linked-highlight');
      expect(wrapper.find('[data-testid="commitment-slot-card-1"]').classes()).toContain('slot-linked-highlight');
      expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
      expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });

      // Cancel flow with returnSlot=1 scrolls back without highlight or success toast
      scrollIntoViewMock.mockClear();
      await router.push('/daily/morning?returnSlot=1');
      const wrapperCancel = mount(MorningCommitmentView, {
        global: { plugins: [router] },
      });
      await new Promise((r) => setTimeout(r, 40));

      expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
      expect(wrapperCancel.find('[data-testid="commitment-slot-card-1"]').classes()).not.toContain('slot-linked-highlight');
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

  it('menghilangkan notifikasi toast error validasi secara adaptif (6-10 detik), menjeda saat hover, dan mendukung tutup manual', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            workDate: '2026-11-26',
            currentTime: '08:20',
            cutoffTimings: {
              morningOnTimeCutoff: '09:00',
              morningLockCutoff: '09:30',
              isMorningLocked: false,
            },
            record: null,
            availableCarryOvers: [],
            activeBlockers: [],
          },
        }),
      }));

      await router.push('/daily/morning');
      await router.isReady();

      const wrapper = mount(MorningCommitmentView, {
        global: { plugins: [router] },
      });
      await vi.advanceTimersByTimeAsync(50);

      const submitBtn = wrapper.findAll('button').find((b) => b.text().includes('Kirim Morning Commitment'));
      expect(submitBtn).toBeDefined();
      await submitBtn!.trigger('click');

      const errorToast = wrapper.find('.toast-popup.error');
      expect(errorToast.exists()).toBe(true);
      expect(wrapper.find('.toast-popup.error [data-testid="toast-close-btn"]').exists()).toBe(true);

      // Pause on hover keeps toast visible even past 10 seconds
      await errorToast.trigger('mouseenter');
      await vi.advanceTimersByTimeAsync(12000);
      expect(wrapper.find('.toast-popup.error').exists()).toBe(true);

      // Resumes and auto-dismisses after leaving hover within adaptive window (<= 10s)
      await errorToast.trigger('mouseleave');
      await vi.advanceTimersByTimeAsync(10100);
      expect(wrapper.find('.toast-popup.error').exists()).toBe(false);

      // Re-trigger validation error and close immediately via manual button
      await submitBtn!.trigger('click');
      expect(wrapper.find('.toast-popup.error').exists()).toBe(true);
      await wrapper.find('.toast-popup.error [data-testid="toast-close-btn"]').trigger('click');
      expect(wrapper.find('.toast-popup.error').exists()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('menyesuaikan jumlah slot awal (= min) dan tombol tambah (= max) secara dinamis sesuai batas divisi (Fase 1.3 / R-01)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-12-14',
          currentTime: '08:30',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          commitmentLimits: {
            min: 2,
            max: 5,
            division: 'Engineering',
            divisionLabel: 'Engineering',
          },
          record: null,
          availableCarryOvers: [],
          activeBlockers: [],
        },
      }),
    }));

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 40));

    // Slot awal otomatis 2 (= min Engineering)
    expect(wrapper.findAll('[data-testid^="commitment-slot-card-"]').length).toBe(2);
    expect(wrapper.find('[data-testid="division-commitment-limit-badge"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Tetapkan 2 hingga 5 komitmen terukur');
    expect(wrapper.text()).toContain('Daftar Komitmen Hari Ini (2/5)');
    // Tombol hapus tidak muncul saat jumlah slot masih tepat pada batas minimal (2)
    expect(wrapper.findAll('.remove-btn').length).toBe(0);

    // Tambah sampai maksimal 5 slot
    const addBtn = () => wrapper.find('[data-testid="add-slot-btn"]');
    await addBtn().trigger('click');
    await addBtn().trigger('click');
    await addBtn().trigger('click');
    expect(wrapper.findAll('[data-testid^="commitment-slot-card-"]').length).toBe(5);
    expect(addBtn().exists()).toBe(false);
    expect(wrapper.text()).toContain('Batas maksimal 5 komitmen harian telah tercapai.');
  });

  it('menampilkan status 0 Komitmen (Menunggu / Disetujui / Ditolak Pelanggaran) dan membuka ulang formulir saat REJECTED_REOPENED aktif (Fase 1.4 / K-04)', async () => {
    // 1. Status PENDING -> tampil badge Menunggu Pemeriksaan Atasan
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-12-14',
          currentTime: '08:45',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
            isMorningReopenedActive: false,
          },
          record: {
            id: 'rec-z-1',
            morningSubmittedAt: '2026-12-14T01:40:00.000Z',
            initialDailyStatus: 'NOT_APPLICABLE_NO_COMMITMENT',
            zeroCommitmentReason: 'Mengikuti pelatihan sistem internal seharian penuh',
            zeroCommitmentReviewStatus: 'PENDING',
            commitments: [],
            additionalWorks: [],
          },
          availableCarryOvers: [],
          activeBlockers: [],
        },
      }),
    }));

    const wrapperPending = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(wrapperPending.find('[data-testid="zero-review-status-badge"]').text()).toContain(
      'Menunggu Pemeriksaan Atasan',
    );

    // 2. Status REJECTED_REOPENED aktif -> banner buka ulang tampil & formulir komitmen terbuka kembali
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-12-14',
          currentTime: '10:15',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
            isMorningReopenedActive: true,
            morningReopenedUntil: '2026-12-14T04:00:00.000Z',
          },
          commitmentLimits: { min: 1, max: 3, division: 'Engineering', divisionLabel: 'Engineering' },
          record: {
            id: 'rec-z-1',
            morningSubmittedAt: '2026-12-14T01:40:00.000Z',
            initialDailyStatus: 'NOT_APPLICABLE_NO_COMMITMENT',
            zeroCommitmentReason: 'Mengikuti pelatihan sistem internal seharian penuh',
            zeroCommitmentReviewStatus: 'REJECTED_REOPENED',
            zeroCommitmentReviewNote: 'Pelatihan baru mulai siang, isi komitmen pagi dulu',
            zeroCommitmentReviewedBy: { id: 'mgr-1', fullName: 'Arif Budiman' },
            morningReopenedUntil: '2026-12-14T04:00:00.000Z',
            commitments: [],
            additionalWorks: [],
          },
          availableCarryOvers: [],
          activeBlockers: [],
        },
      }),
    }));

    const wrapperReopen = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 40));

    const reopenBanner = wrapperReopen.find('[data-testid="zero-reopened-banner"]');
    expect(reopenBanner.exists()).toBe(true);
    expect(reopenBanner.text()).toContain('Diminta Mengisi Komitmen Ulang');
    expect(reopenBanner.text()).toContain('Pelatihan baru mulai siang');
    // Formulir slot terbuka (tidak terkunci) dan checkbox 0 Komitmen disembunyikan selama jendela isi ulang
    expect(wrapperReopen.find('[data-testid="zero-commitment-checkbox"]').exists()).toBe(false);
    expect(wrapperReopen.findAll('[data-testid^="commitment-slot-card-"]').length).toBe(1);
  });

  it('menampilkan kartu Tanggal Merah dengan tombol Tetap Isi untuk HOLIDAY_OPTIONAL_WORK dan penanda ramah untuk WEEKEND (Fase 1.5 / R-04)', async () => {
    // 1. Tanggal Merah bagi karyawan biasa -> kartu informasi tampil dulu, klik tombol -> formulir terbuka
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-12-25',
          currentTime: '11:00',
          dayContext: {
            dayCategory: 'HOLIDAY_OPTIONAL_WORK',
            holidayName: 'Hari Raya Natal',
            isOptionalWorkday: true,
          },
          cutoffTimings: {
            morningOnTimeCutoff: '21:00',
            morningLockCutoff: '21:00',
            isMorningLocked: false,
          },
          record: null,
          availableCarryOvers: [],
          activeBlockers: [],
        },
      }),
    }));

    const wrapperHoliday = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 40));

    const holidayCard = wrapperHoliday.find('[data-testid="holiday-optional-card"]');
    expect(holidayCard.exists()).toBe(true);
    expect(holidayCard.text()).toContain('Hari Ini Tanggal Merah Resmi (Hari Raya Natal)');
    expect(wrapperHoliday.findAll('[data-testid^="commitment-slot-card-"]').length).toBe(0);

    await wrapperHoliday.find('[data-testid="btn-opt-in-holiday-work"]').trigger('click');
    await wrapperHoliday.vm.$nextTick();
    expect(wrapperHoliday.find('[data-testid="holiday-optional-card"]').exists()).toBe(false);
    expect(wrapperHoliday.findAll('[data-testid^="commitment-slot-card-"]').length).toBe(1);

    // 2. Akhir Pekan (Sabtu/Minggu) -> penanda ramah tampil dan formulir langsung terbuka
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-12-12',
          currentTime: '14:00',
          dayContext: {
            dayCategory: 'WEEKEND',
            holidayName: null,
            isOptionalWorkday: true,
          },
          cutoffTimings: {
            morningOnTimeCutoff: '21:00',
            morningLockCutoff: '21:00',
            isMorningLocked: false,
          },
          record: null,
          availableCarryOvers: [],
          activeBlockers: [],
        },
      }),
    }));

    const wrapperWeekend = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 40));

    const weekendBanner = wrapperWeekend.find('[data-testid="weekend-optional-banner"]');
    expect(weekendBanner.exists()).toBe(true);
    expect(weekendBanner.text()).toContain('Akhir Pekan (Sabtu/Minggu)');
    expect(wrapperWeekend.findAll('[data-testid^="commitment-slot-card-"]').length).toBe(1);
  });

  it('tidak menampilkan catatan hijau bebas pelanggaran saat status 0 Komitmen masih PENDING atau REJECTED_VIOLATION (Fase 1.4 audit)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-12-15',
          currentTime: '08:45',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: {
            id: 'rec-zero-viol',
            morningSubmittedAt: '2026-12-15T01:30:00.000Z',
            initialDailyStatus: 'NOT_APPLICABLE_NO_COMMITMENT',
            zeroCommitmentReason: 'Alasan tidak valid',
            zeroCommitmentReviewStatus: 'REJECTED_VIOLATION',
            zeroCommitmentReviewNote: 'Dicatat pelanggaran',
            commitments: [],
          },
          availableCarryOvers: [],
          activeBlockers: [],
        },
      }),
    }));

    const wrapperViol = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(wrapperViol.find('[data-testid="zero-commitment-summary"]').exists()).toBe(true);
    expect(wrapperViol.find('[data-testid="zero-approved-note"]').exists()).toBe(false);
    expect(wrapperViol.find('[data-testid="zero-pending-note"]').exists()).toBe(false);
  });

  it('supports weight/priority selection, self-selected High Priority cap (2/day), division examples panel, and AdditionalWork carry-over (Fase 3.2)', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/daily/today')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              workDate: '2026-10-28',
              currentTime: '08:30',
              cutoffTimings: {
                morningOnTimeCutoff: '09:00',
                morningLockCutoff: '09:30',
                isMorningLocked: false,
              },
              commitmentLimits: { min: 1, max: 4, division: 'Engineering', divisionLabel: 'Engineering' },
              pointSystem: {
                basePoints: { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 },
                priorityBonusLowMedium: 5,
                priorityBonusHighVeryHigh: 10,
                maxSelfHighPriorityPerDay: 2,
                overtimeBonusPoints: 5,
                holidayWorkBonusPoints: 5,
              },
              divisionExamples: {
                function: 'Engineering',
                divisionLabel: 'Engineering',
                totalCount: 1,
                grouped: {
                  LOW: [
                    { id: 'ex-low', function: 'Engineering', weight: 'LOW', exampleText: 'Perbaiki teks tombol UI' },
                  ],
                  MEDIUM: [],
                  HIGH: [],
                  VERY_HIGH: [],
                },
              },
              record: null,
              availableCarryOvers: [
                {
                  draftKey: 'aw:aw-yest-1',
                  originType: 'ADDITIONAL_WORK',
                  originCommitmentId: null,
                  originAdditionalWorkId: 'aw-yest-1',
                  taskText: 'Lanjutkan perbaikan query dashboard',
                  referenceLink: null,
                  projectCode: 'PRJ-01',
                  weight: 'HIGH',
                  priorityLevel: 'HIGH',
                  carryOverDaysCount: 1,
                  suggestedRisk: 'GREEN',
                  isAmberWarningAdvised: false,
                },
              ],
              activeBlockers: [],
            },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ success: true, data: {} }) });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 30));

    // Panel contoh divisi bisa dibuka pada bobot Low
    await wrapper.find('[data-testid="slot-0-weight-LOW"] input').setValue(true);
    await wrapper.find('[data-testid="btn-open-examples-0"]').trigger('click');
    expect(wrapper.find('[data-testid="weight-examples-body"]').text()).toContain('Perbaiki teks tombol UI');

    // Terapkan draf carry-over dari Pekerjaan Tambahan Kemarin -> membawa weight HIGH & priority HIGH
    await wrapper.find('.copy-forward-panel .panel-head').trigger('click');
    expect(wrapper.find('.copy-forward-panel').text()).toContain('Pekerjaan Tambahan Kemarin');
    await wrapper.find('.carry-card button').trigger('click');
    expect((wrapper.find('[data-testid="slot-0-weight-HIGH"] input').element as HTMLInputElement).checked).toBe(true);
    expect((wrapper.find('[data-testid="slot-0-priority-HIGH"] input').element as HTMLInputElement).checked).toBe(true);

    // Tambah slot 2 (HIGH) & slot 3 -> slot 3 tidak boleh pilih HIGH karena kuota 2/2 sudah penuh
    await wrapper.find('[data-testid="add-slot-btn"]').trigger('click');
    await wrapper.find('[data-testid="slot-1-priority-HIGH"] input').setValue(true);
    await wrapper.find('[data-testid="add-slot-btn"]').trigger('click');
    expect(wrapper.find('[data-testid="slot-2-priority-HIGH"] input').attributes('disabled')).toBeDefined();
    expect(wrapper.find('[data-testid="priority-quota-hint-2"]').text()).toContain('2/2');

    // Isi slot 2 & slot 3, deklarasi tanpa berkas awal, dan kirim
    const cards = wrapper.findAll('[data-testid^="commitment-slot-card-"]');
    await cards[1].find('textarea').setValue('Selesaikan pengujian API modul laporan');
    await cards[2].find('textarea').setValue('Update dokumentasi deployment staging');
    for (const card of cards) {
      await card.find('.eu-declare-row input[type="checkbox"]').setValue(true);
    }
    await wrapper.find('[data-testid="btn-submit-morning"]').trigger('click');
    await new Promise((resolve) => setTimeout(resolve, 30));

    const postCall = fetchMock.mock.calls.find(
      ([url, opts]: any) => String(url).includes('/daily/morning') && opts?.method === 'POST',
    );
    expect(postCall).toBeTruthy();
    const sent = JSON.parse(postCall![1].body);
    expect(sent.commitments[0]).toMatchObject({
      originAdditionalWorkId: 'aw-yest-1',
      weight: 'HIGH',
      priorityLevel: 'HIGH',
    });
    expect(sent.commitments[2]).toMatchObject({
      weight: 'MEDIUM',
      priorityLevel: 'NORMAL',
    });
  });

  it('memisahkan Proyek Terkait, Tiket Blocker Aktif, dan Tautan Referensi jadi 3 kolom sejajar tanpa duplikasi dropdown dan menjaga status GREEN saat memilih Blocker', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-12-22',
          currentTime: '08:15',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          availableProjects: [{ projectCode: 'WP-CORE', projectName: 'WorkPulse Core' }],
          activeBlockers: [
            {
              id: 'blk-oom-1',
              code: '#BLK-OOM1',
              severity: 'HIGH',
              status: 'OPEN',
              description: '[CI Runner OOM] Build runner kehabisan memori saat minifikasi',
              projectCodeReference: 'WP-CORE',
              raisedByUserId: 'usr-other',
              assignedOwnerId: 'usr-pic',
            },
            {
              id: 'blk-self-1',
              code: '#BLK-SELF1',
              severity: 'MEDIUM',
              status: 'OPEN',
              description: '[Laporan Sendiri] Tiket hambatan milik saya sendiri',
              projectCodeReference: 'WP-CORE',
              raisedByUserId: 'usr-test-ctx',
              assignedOwnerId: 'usr-other-pic',
            },
          ],
          record: null,
          availableCarryOvers: [],
        },
      }),
    }));

    const authStore = useAuthStore();
    authStore.user = {
      id: 'usr-test-ctx',
      email: 'dev@dutamedia.com',
      fullName: 'Aditya Nugroho',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
    } as any;

    await router.push('/daily/morning');
    await router.isReady();

    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 30));

    // Baris 3 kolom sejajar langsung tersedia saat risiko GREEN dengan dropdown Blocker yang Dikerjakan
    const contextRow = wrapper.find('[data-testid="morning-context-row-0"]');
    expect(contextRow.exists()).toBe(true);
    expect(wrapper.find('[data-testid="resolve-blocker-picker-0"]').exists()).toBe(false);
    expect(wrapper.findAll('[data-testid="resolving-blocker-select-0"]')).toHaveLength(1);
    expect(wrapper.find('[data-testid="morning-blocker-link-helper-0"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="morning-blocker-link-helper-0"]').text()).toContain(
      'Pilih Blocker di sini hanya jika perbaikan Blocker tersebut menjadi pekerjaan utama komitmen Anda',
    );
    expect(wrapper.find('[data-testid="morning-blocker-link-helper-0"]').text()).not.toContain(
      'terhambat',
    );
    // Tiket laporan sendiri tidak muncul di dropdown Blocker yang Dikerjakan (atas)
    const resolvingOptionValues = wrapper
      .findAll('[data-testid="resolving-blocker-select-0"] option')
      .map((o) => (o.element as HTMLOptionElement).value);
    expect(resolvingOptionValues).toContain('blk-oom-1');
    expect(resolvingOptionValues).not.toContain('blk-self-1');
    // Saat GREEN, dropdown Tiket Blocker Penyebab Hambatan (bawah) belum tampil
    expect(wrapper.findAll('[data-testid="hindered-blocker-select-0"]')).toHaveLength(0);
    // Helper teks harus berada di luar baris 2 kolom (langsung setelah context row)
    expect(contextRow.find('[data-testid="morning-blocker-link-helper-0"]').exists()).toBe(false);
    // Input duplikat Tautan Referensi (Opsional) sudah dihapus dari context row
    expect(wrapper.find('[data-testid="input-ref-link-0"]').exists()).toBe(false);

    // Pilih Blocker yang Dikerjakan saat risiko GREEN -> tidak mengubah risiko menjadi AMBER
    await wrapper.find('[data-testid="resolving-blocker-select-0"]').setValue('blk-oom-1');

    expect((wrapper.find('[data-testid="select-project-0"]').element as HTMLSelectElement).value).toBe('WP-CORE');
    expect((wrapper.find('input[type="radio"][value="GREEN"]').element as HTMLInputElement).checked).toBe(true);

    // Saat pindah ke YELLOW/RED, dropdown Tiket Blocker Penyebab Hambatan tampil terpisah di bawah
    await wrapper.find('input[type="radio"][value="RED"]').setValue(true);
    expect(wrapper.findAll('[data-testid="resolving-blocker-select-0"]')).toHaveLength(1);
    expect(wrapper.findAll('[data-testid="hindered-blocker-select-0"]')).toHaveLength(1);
    await wrapper.find('[data-testid="hindered-blocker-select-0"]').setValue('blk-self-1');
    expect((wrapper.find('[data-testid="hindered-blocker-select-0"]').element as HTMLSelectElement).value).toBe(
      'blk-self-1',
    );

    // Saat kembali ke GREEN, linkedBlockerId dibersihkan tanpa menghapus resolvingBlockerId
    await wrapper.find('input[type="radio"][value="GREEN"]').setValue(true);
    expect(wrapper.findAll('[data-testid="hindered-blocker-select-0"]')).toHaveLength(0);
    expect((wrapper.find('[data-testid="resolving-blocker-select-0"]').element as HTMLSelectElement).value).toBe(
      'blk-oom-1',
    );
  });

  it('Butir 2.6: menampilkan kotak pengingat Laporan Lembur Kemarin dengan tombol /daily/overtime?workDate=... saat previousWorkdayOvertimeReminder.eligible = true', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          workDate: '2026-12-23',
          currentTime: '08:45',
          cutoffTimings: {
            morningOnTimeCutoff: '09:00',
            morningLockCutoff: '09:30',
            isMorningLocked: false,
          },
          record: null,
          availableCarryOvers: [
            {
              draftKey: 'cmt:c-prev-1',
              originCommitmentId: 'c-prev-1',
              taskText: 'Tuntaskan migrasi skema pembayaran',
              carryOverDaysCount: 1,
              suggestedRisk: 'GREEN',
              isAmberWarningAdvised: false,
            },
          ],
          previousWorkdayOvertimeReminder: {
            eligible: true,
            workDate: '2026-12-22',
            cutoffTime: '09:30',
            continuableCount: 1,
          },
        },
      }),
    }));

    await router.push('/daily/morning');
    await router.isReady();
    const wrapper = mount(MorningCommitmentView, {
      global: { plugins: [router] },
    });
    await new Promise((resolve) => setTimeout(resolve, 25));

    const banner = wrapper.find('[data-testid="morning-overtime-reminder-banner"]');
    expect(banner.exists()).toBe(true);
    expect(banner.text()).toContain('09:30 WIB');
    const link = wrapper.find('[data-testid="btn-open-prev-overtime"]');
    expect(link.exists()).toBe(true);
    expect(link.attributes('href') || link.attributes('to')).toContain('/daily/overtime?workDate=2026-12-22');
  });
});
