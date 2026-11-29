import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import PulseDashboardView from './PulseDashboardView.vue';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';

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
  });
});
