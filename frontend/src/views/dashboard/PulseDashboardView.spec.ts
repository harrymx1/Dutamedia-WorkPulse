import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import PulseDashboardView from './PulseDashboardView.vue';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '../../stores/auth';

describe('PulseDashboardView.vue (Prototipe 08 / EP12 - Pulse Dashboard & Exception Radar)', () => {
  let router: any;

  beforeEach(() => {
    setActivePinia(createPinia());
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (url.includes('/dashboard/metrics')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              totalEmployees: 32,
              submittedCount: 28,
              noSubmissionCount: 4,
              amberCommitmentsCount: 5,
              redCommitmentsCount: 3,
              unacknowledgedBlockersCount: 2,
              completionRatePercent: 87.5,
            },
          }),
        });
      }
      if (url.includes('/dashboard/feed')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: [
              {
                id: 'feed-1',
                supporterName: 'Hendra Gunawan',
                blockerTitle: 'Redis Timeout di Staging',
                actionTaken: 'Membantu migrasi konfigurasi pool koneksi redis.',
                resultNote: 'Latency normal kembali di bawah 20ms.',
                createdAt: '2026-10-21T11:00:00Z',
              },
            ],
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: {} }),
      });
    }));

    router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/', component: { template: '<div>Home</div>' } },
        { path: '/dashboard', component: PulseDashboardView },
        { path: '/projects/risk', component: { template: '<div>Project Risk</div>' } },
        { path: '/blockers', component: { template: '<div>Blockers</div>' } },
        { path: '/coaching', component: { template: '<div>Coaching</div>' } },
      ],
    });
  });

  it('renders Team Pulse dashboard with 4 exception metric cards and feed', async () => {
    const wrapper = mount(PulseDashboardView, {
      global: {
        plugins: [router],
        stubs: {
          RouterLink: true,
        },
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.find('h1').text()).toBe('Management Dashboard');
    expect(wrapper.text()).toContain('Belum Mengisi Komitmen');
    expect(wrapper.text()).toContain('Komitmen Waspada (Yellow)');
    expect(wrapper.text()).toContain('Komitmen Kritis (Merah)');
    expect(wrapper.text()).toContain('Blocker Belum Direspon');
    expect(wrapper.text()).toContain('Hendra Gunawan');
    expect(wrapper.text()).toContain('Membantu: Redis Timeout di Staging');
  });

  it('switches scope tab to Divisi Saya (Function Pulse)', async () => {
    const wrapper = mount(PulseDashboardView, {
      global: {
        plugins: [router],
        stubs: {
          RouterLink: true,
        },
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    const functionTab = wrapper.findAll('.scope-tab')[1];
    expect(functionTab.text()).toContain('Divisi Saya');

    await functionTab.trigger('click');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.find('h1').text()).toBe('Management Dashboard');
    expect(wrapper.find('.eyebrow').exists()).toBe(false);
  });

  it('restricts tabs for HEAD role: defaults to Divisi Saya (Function Pulse) and omits Seluruh Perusahaan', async () => {
    const authStore = (await import('../../stores/auth')).useAuthStore();
    authStore.user = {
      id: 'head-id',
      email: 'head@dutamedia.com',
      fullName: 'Bambang Pratama',
      role: 'HEAD',
      function: 'Engineering',
      status: 'ACTIVE',
    } as any;

    const wrapper = mount(PulseDashboardView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: true },
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    // Default pendaratan HEAD adalah Divisi Saya dengan judul konsisten Management Dashboard
    expect(wrapper.find('h1').text()).toBe('Management Dashboard');
    expect(wrapper.find('[data-testid="active-scope-badge"]').text()).toBe('Divisi Engineering');
    // Head non-Project Lead hanya punya 1 mode sehingga bar tab pengalih tidak ditampilkan
    const tabs = wrapper.findAll('.scope-tab');
    expect(tabs).toHaveLength(0);
    expect(wrapper.text()).not.toContain('Seluruh Perusahaan');
    // Filter Proyek tidak ditampilkan pada tab Divisi Saya
    expect(wrapper.find('[data-testid="filter-project-select"]').exists()).toBe(false);
  });

  it('shows Tim (Proyek) and Divisi Saya tabs when HEAD is also a Project Lead', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (url.includes('/dashboard/metrics')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              totalEmployees: 8,
              submittedCount: 6,
              noSubmissionCount: 2,
              amberCommitmentsCount: 1,
              redCommitmentsCount: 0,
              unacknowledgedBlockersCount: 0,
              completionRatePercent: 75,
              isProjectLead: true,
              ledProjects: [{ projectCode: 'PRJ-CORE', projectName: 'Enterprise Core Engine' }],
            },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: [] }),
      });
    }));

    const authStore = (await import('../../stores/auth')).useAuthStore();
    authStore.user = {
      id: 'head-id',
      email: 'head@dutamedia.com',
      fullName: 'Bambang Pratama',
      role: 'HEAD',
      function: 'Engineering',
      status: 'ACTIVE',
    } as any;

    const wrapper = mount(PulseDashboardView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: true },
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    const tabs = wrapper.findAll('.scope-tab');
    expect(tabs.length).toBe(2);
    expect(tabs[0].text()).toContain('Tim (Proyek)');
    expect(tabs[1].text()).toContain('Divisi Saya');
  });

  it('restricts tabs for SUPERVISOR / Project Lead role: hides single-option tab and shows project filter defaulting to Team Pulse', async () => {
    const authStore = (await import('../../stores/auth')).useAuthStore();
    authStore.user = {
      id: 'spv-id',
      email: 'spv@dutamedia.com',
      fullName: 'Supervisor Lead',
      role: 'SUPERVISOR',
      function: 'Engineering',
      status: 'ACTIVE',
    } as any;

    const wrapper = mount(PulseDashboardView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: true },
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.find('h1').text()).toBe('Management Dashboard');
    expect(wrapper.findAll('.scope-tab')).toHaveLength(0);
    expect(wrapper.find('[data-testid="active-scope-badge"]').text()).toBe('Tim Proyek Aktif');
    expect(wrapper.find('[data-testid="filter-project-select"]').exists()).toBe(true);
  });

  it('hides single-option scope tab for CEO_MANAGEMENT and dynamically updates active-scope-badge when division filter changes', async () => {
    const authStore = (await import('../../stores/auth')).useAuthStore();
    authStore.user = {
      id: 'ceo-id',
      email: 'ceo@dutamedia.com',
      fullName: 'Hendra Wijaya',
      role: 'CEO_MANAGEMENT',
      function: 'Management',
      status: 'ACTIVE',
    } as any;

    const wrapper = mount(PulseDashboardView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: true },
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.findAll('.scope-tab')).toHaveLength(0);
    expect(wrapper.find('[data-testid="filter-division-select"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="filter-project-select"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="active-scope-badge"]').text()).toBe('PT Dutamedia Mandiri Pratama');

    await wrapper.find('[data-testid="filter-division-select"]').setValue('Engineering');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.find('[data-testid="active-scope-badge"]').text()).toBe('Divisi Engineering');
  });

  it('reloads metrics and feed with period parameter when period selector changes and updates panel label', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/dashboard/metrics')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              totalEmployees: 10,
              exemptedOrLeaveCount: 2,
              submittedCount: 8,
              noSubmissionCount: 2,
              amberCommitmentsCount: 1,
              redCommitmentsCount: 0,
              unacknowledgedBlockersCount: 0,
              completionRatePercent: 80,
            },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: [] }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(PulseDashboardView, {
      global: { plugins: [router], stubs: { RouterLink: true } },
    });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.text()).toContain('Personil Butuh Bantuan Hari Ini');
    expect(wrapper.find('[data-testid="participation-summary"]').text()).toContain('2 Cuti/Dispensasi');
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('period=today'))).toBe(true);

    const periodSelect = wrapper.find('[data-testid="filter-period-select"]');
    await periodSelect.setValue('yesterday');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.text()).toContain('Personil Butuh Bantuan Kemarin');
    expect(
      fetchMock.mock.calls.some(
        ([u]) => String(u).includes('/dashboard/metrics') && String(u).includes('period=yesterday'),
      ),
    ).toBe(true);
    expect(
      fetchMock.mock.calls.some(
        ([u]) => String(u).includes('/dashboard/feed') && String(u).includes('period=yesterday'),
      ),
    ).toBe(true);

    await periodSelect.setValue('week');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.text()).toContain('Personil Butuh Bantuan Pekan Ini');
    expect(
      fetchMock.mock.calls.some(
        ([u]) => String(u).includes('/dashboard/metrics') && String(u).includes('period=week'),
      ),
    ).toBe(true);

    await periodSelect.setValue('month');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.text()).toContain('Personil Butuh Bantuan 1 Bulan Terakhir');
    expect(
      fetchMock.mock.calls.some(
        ([u]) => String(u).includes('/dashboard/metrics') && String(u).includes('period=month'),
      ),
    ).toBe(true);
  });

  it('renders Gelombang 2A Daily Team Pulse: completion ratio, hidden-risk warning, full member outputs modal with evidence, missing list, and recurring carry-overs', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (url.includes('/dashboard/metrics')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              totalEmployees: 3,
              submittedCount: 2,
              noSubmissionCount: 1,
              amberCommitmentsCount: 1,
              redCommitmentsCount: 1,
              unacknowledgedBlockersCount: 0,
              completionRatePercent: 67,
              outputSummary: {
                totalCommitments: 4,
                completedCount: 3,
                partialCount: 0,
                notCompletedCount: 1,
                cancelledCount: 0,
                pendingOutcomeCount: 0,
                additionalWorksCount: 1,
                additionalCompletedCount: 1,
                evaluableCount: 4,
                outputCompletionRatioPct: 75,
                totalCarryOverCount: 1,
                recurringCarryOverCount: 1,
              },
              warnings: [
                {
                  id: 'w-hidden-1',
                  type: 'HIDDEN_RISK_SUSPECTED',
                  severity: 'CRITICAL',
                  title: 'Indikasi Risiko Disembunyikan (Perlu Verifikasi Atasan)',
                  userName: 'Budi Santoso',
                  function: 'Engineering',
                  description: 'Komitmen terus dilaporkan GREEN lalu gagal di hari H.',
                  recommendation: 'Cek fakta lapangan bersama karyawan terkait.',
                  actionUrl: '/coaching',
                  actionLabel: 'Tinjau & Catat',
                },
              ],
              notSubmittedList: [
                {
                  userId: 'u-miss',
                  fullName: 'Siti Rahayu',
                  jobTitle: 'Backend Developer',
                  function: 'Engineering',
                  employmentStatus: 'PERMANENT',
                  hasSubmittedMorning: false,
                  hasSubmittedEod: false,
                  missingStatus: 'BOTH',
                  missingLabel: 'Belum Morning & EOD',
                },
              ],
              carryOverList: [
                {
                  id: 'co-1',
                  userId: 'u-budi',
                  userName: 'Budi Santoso',
                  jobTitle: 'Frontend Developer',
                  function: 'Engineering',
                  workDate: '2026-12-03',
                  taskText: 'Integrasi gateway klien',
                  projectCode: 'PRJ-PORTAL',
                  carryOverDaysCount: 3,
                  isRecurring: true,
                  initialRisk: 'GREEN',
                  outcome: 'NOT_COMPLETED',
                  continuationReason: 'Menunggu kredensial API sandbox',
                  hasActiveBlocker: false,
                  linkedBlockerId: null,
                },
              ],
              teamOutputs: [
                {
                  userId: 'u-budi',
                  fullName: 'Budi Santoso',
                  jobTitle: 'Frontend Developer',
                  function: 'Engineering',
                  employmentStatus: 'PERMANENT',
                  isExcusedToday: false,
                  submittedMorningDays: 1,
                  submittedEodDays: 1,
                  latestMorningSubmitted: true,
                  latestEodSubmitted: true,
                  latestRiskStatus: 'RED',
                  totalCommitments: 2,
                  completedCount: 1,
                  partialCount: 0,
                  notCompletedCount: 1,
                  cancelledCount: 0,
                  pendingCount: 0,
                  additionalWorksCount: 1,
                  additionalCompletedCount: 1,
                  carryOverCount: 1,
                  recurringCarryOverCount: 1,
                  activeBlockersCount: 0,
                  completionRatioPct: 50,
                  items: [
                    {
                      id: 'item-1',
                      kind: 'COMMITMENT',
                      workDate: '2026-12-03',
                      sequenceNo: 1,
                      taskText: 'Integrasi gateway klien',
                      initialRisk: 'GREEN',
                      outcome: 'NOT_COMPLETED',
                      isCarryOver: true,
                      carryOverDaysCount: 3,
                      noBeforeEvidenceDeclared: true,
                      beforeEvidences: [],
                      afterEvidences: [
                        {
                          id: 'ev-after-1',
                          stage: 'AFTER',
                          evidenceType: 'LINK',
                          fileName: null,
                          mimeType: null,
                          fileSize: null,
                          externalUrl: 'https://github.com/dutamedia/workpulse/pull/55',
                          caption: 'PR Draft',
                          createdAt: '2026-12-03T09:00:00Z',
                          isImage: false,
                          isPdf: false,
                          downloadUrl: null,
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: [] }),
      });
    }));

    const wrapper = mount(PulseDashboardView, {
      global: { plugins: [router], stubs: { RouterLink: true } },
    });
    await new Promise((resolve) => setTimeout(resolve, 60));

    expect(wrapper.find('[data-testid="output-completion-ratio"]').text()).toBe('75%');
    expect(wrapper.find('[data-testid="pulse-warnings-panel"]').text()).toContain(
      'Indikasi Risiko Disembunyikan (Perlu Verifikasi Atasan)',
    );
    expect(wrapper.find('[data-testid="team-output-pulse-panel"]').text()).toContain('Budi Santoso');

    // Buka Detail Output anggota -> tampil bukti Before-After & badge Carry-Over Berulang
    await wrapper.find('[data-testid="btn-view-member-output-u-budi"]').trigger('click');
    const modal = wrapper.find('[data-testid="member-output-modal"]');
    expect(modal.exists()).toBe(true);
    expect(modal.text()).toContain('Integrasi gateway klien');
    expect(modal.text()).toContain('Carry-Over Berulang · Hari ke-3');

    // Pindah tab ke Belum Submit
    await wrapper.find('[data-testid="pulse-subtab-missing"]').trigger('click');
    expect(wrapper.find('[data-testid="team-output-pulse-panel"]').text()).toContain('Siti Rahayu');
    expect(wrapper.find('[data-testid="team-output-pulse-panel"]').text()).toContain('Belum Morning & EOD');

    // Pindah tab ke Carry-Over
    await wrapper.find('[data-testid="pulse-subtab-carryover"]').trigger('click');
    expect(wrapper.find('[data-testid="team-output-pulse-panel"]').text()).toContain('Tanpa Blocker Sah');
  });

  it('displays Selesai Hari Ini pill instead of red Tanpa Blocker Sah for completed recurring carry-overs', async () => {
    const authStore = (await import('../../stores/auth')).useAuthStore();
    authStore.user = {
      id: 'head-id',
      email: 'head.eng@dutamedia.com',
      fullName: 'Arif Budiman',
      role: 'HEAD',
      function: 'Engineering',
      status: 'ACTIVE',
    } as any;

    vi.stubGlobal('fetch', vi.fn((url: string) => {
      if (url.includes('/dashboard/metrics')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              date: '2026-12-07',
              period: 'today',
              summary: {
                totalEmployees: 1,
                checkedInCount: 1,
                participationRate: 100,
                noSubmissionCount: 0,
                exemptedOrLeaveCount: 0,
                eodSubmittedCount: 1,
                criticalBlockersCount: 0,
                unacknowledgedBlockersCount: 0,
                greenCount: 1,
                amberCount: 0,
                redCount: 0,
              },
              outputSummary: {
                totalCommitments: 1,
                completedCount: 1,
                partialCount: 0,
                notCompletedCount: 0,
                cancelledCount: 0,
                pendingOutcomeCount: 0,
                additionalWorksCount: 0,
                additionalCompletedCount: 0,
                evaluableCount: 1,
                outputCompletionRatioPct: 100,
                totalCarryOverCount: 1,
                recurringCarryOverCount: 1,
              },
              warnings: [],
              notSubmittedList: [],
              carryOverList: [
                {
                  id: 'co-done-1',
                  userId: 'u-aditya',
                  userName: 'Aditya Nugroho',
                  jobTitle: 'Frontend Developer',
                  function: 'Engineering',
                  workDate: '2026-12-07',
                  taskText: 'Integrasi filter ekspor laporan CSV klien PRJ-PORTAL',
                  projectCode: 'PRJ-PORTAL',
                  carryOverDaysCount: 3,
                  isRecurring: true,
                  initialRisk: 'AMBER',
                  outcome: 'COMPLETED',
                  continuationReason: null,
                  hasActiveBlocker: false,
                  linkedBlockerId: null,
                },
              ],
              teamOutputs: [],
              attentionItems: [],
              peerSupportFeed: [],
            },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: [] }),
      });
    }));

    const wrapper = mount(PulseDashboardView, {
      global: { plugins: [router], stubs: { RouterLink: true } },
    });
    await new Promise((resolve) => setTimeout(resolve, 60));

    await wrapper.find('[data-testid="pulse-subtab-carryover"]').trigger('click');
    const panelText = wrapper.find('[data-testid="team-output-pulse-panel"]').text();
    expect(panelText).toContain('Carry-Over Berulang · Hari ke-3');
    expect(panelText).toContain('Selesai Hari Ini');
    expect(panelText).not.toContain('Tanpa Blocker Sah');
  });

  it('renders zero-commitment review panel with 3 decision buttons and submits manager review decision (Fase 1.4 / K-04)', async () => {
    const auth = useAuthStore();
    auth.user = {
      id: 'u-head',
      fullName: 'Arif Budiman',
      email: 'head.eng@dutamedia.com',
      role: 'HEAD',
      function: 'Engineering',
      status: 'ACTIVE',
    };

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (String(url).includes('/daily/records/rec-z-1/review-zero-commitment') && init?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              recordId: 'rec-z-1',
              reviewStatus: 'REJECTED_REOPENED',
              message: 'Formulir Komitmen Pagi dibuka kembali hingga pukul 11:00 WIB.',
            },
          }),
        });
      }
      if (String(url).includes('/dashboard/metrics')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              date: '2026-12-14',
              period: 'today',
              totalEmployees: 3,
              submittedCount: 1,
              noSubmissionCount: 2,
              amberCommitmentsCount: 0,
              redCommitmentsCount: 0,
              unacknowledgedBlockersCount: 0,
              completionRatePercent: 33,
              warnings: [],
              notSubmittedList: [],
              carryOverList: [],
              teamOutputs: [],
              attentionItems: [],
              zeroCommitmentReviews: [
                {
                  recordId: 'rec-z-1',
                  userId: 'u-budi',
                  fullName: 'Budi Santoso',
                  jobTitle: 'Backend Developer',
                  function: 'Engineering',
                  workDate: '2026-12-14',
                  morningSubmittedAt: '2026-12-14T01:30:00.000Z',
                  zeroCommitmentReason: 'Pelatihan internal seharian penuh',
                  reviewStatus: 'PENDING',
                  reviewedByName: null,
                  reviewedAt: null,
                  reviewNote: null,
                  morningReopenedUntil: null,
                  isReopenExpired: false,
                  canReopenToday: true,
                  canReview: true,
                  additionalWorksCount: 0,
                },
              ],
            },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: [] }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(PulseDashboardView, {
      global: { plugins: [router], stubs: { RouterLink: true } },
    });
    await new Promise((resolve) => setTimeout(resolve, 60));

    const panel = wrapper.find('[data-testid="zero-commitment-review-panel"]');
    expect(panel.exists()).toBe(true);
    expect(panel.text()).toContain('Budi Santoso');
    expect(panel.text()).toContain('Pelatihan internal seharian penuh');
    expect(panel.text()).not.toContain('WIB WIB');
    expect(wrapper.find('[data-testid="btn-zero-approve-rec-z-1"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="btn-zero-reopen-rec-z-1"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="btn-zero-violation-rec-z-1"]').exists()).toBe(true);

    // Isi catatan lalu klik Tolak & Minta Isi Komitmen Sekarang
    await wrapper
      .find('[data-testid="zero-review-note-rec-z-1"]')
      .setValue('Pelatihan baru mulai jam 13.00, silakan isi komitmen pagi');
    await wrapper.find('[data-testid="btn-zero-reopen-rec-z-1"]').trigger('click');
    await new Promise((resolve) => setTimeout(resolve, 50));

    const reviewCall = fetchMock.mock.calls.find(
      ([u, o]) => String(u).includes('/daily/records/rec-z-1/review-zero-commitment') && o?.method === 'POST',
    );
    expect(reviewCall).toBeDefined();
    expect(JSON.parse(String(reviewCall?.[1]?.body))).toEqual({
      decision: 'REJECT_AND_REOPEN',
      note: 'Pelatihan baru mulai jam 13.00, silakan isi komitmen pagi',
    });
  });

  it('merapikan teks banner pengingat poin tanpa tanda titik di awal dan mengarahkan langsung ke tab keputusan Direktur bila hanya ada usulan Direktur', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/points/reviews/summary')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              pendingCardsCount: 0,
              pendingTasksCount: 0,
              openAlertsCount: 0,
              directorPendingCount: 1,
              openDisputesCount: 0,
              totalActionableCount: 1,
            },
          }),
        });
      }
      if (url.includes('/dashboard/metrics')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ success: true, data: {} }),
        });
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: [] }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(PulseDashboardView, {
      global: {
        plugins: [router],
        stubs: {
          RouterLink: true,
          AccessLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        },
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 60));

    expect(wrapper.find('[data-testid="point-review-reminder-title"]').text().trim()).toBe(
      '1 Usulan Pengurangan Berat Menunggu Keputusan Anda',
    );
    const metaText = wrapper.find('[data-testid="point-review-reminder-meta"]').text().trim();
    expect(metaText).toBe('1 usulan pengurangan -50 poin menunggu keputusan Direktur');
    expect(metaText.startsWith('·')).toBe(false);

    const link = wrapper.find('[data-testid="point-review-reminder-link"]');
    expect(link.text()).toContain('Buka Keputusan Direktur');
    expect(link.attributes('href')).toBe('/points/reviews?tab=director');
  });
});
