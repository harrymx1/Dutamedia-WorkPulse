import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import ProjectRiskView from './ProjectRiskView.vue';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';

describe('ProjectRiskView.vue (Prototipe 13 / EP12 - Project Risk Radar)', () => {
  let router: any;

  beforeEach(() => {
    setActivePinia(createPinia());
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (url.includes('/dashboard/projects')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: [
              {
                id: 'prj-1',
                code: 'CPE-01',
                name: 'Core Payment Engine',
                clientName: 'Bank ABC',
                leadName: 'Hendra Gunawan',
                activeCommitmentsCount: 8,
                openBlockersCount: 2,
                riskLevel: 'HIGH',
                healthScore: 68,
                topBlockerTitle: 'Timeout koneksi Redis staging',
              },
              {
                id: 'prj-2',
                code: 'MP-02',
                name: 'Merchant Portal Web',
                leadName: 'Siti Aminah',
                activeCommitmentsCount: 5,
                openBlockersCount: 0,
                riskLevel: 'LOW',
                healthScore: 95,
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
        { path: '/projects/risk', component: ProjectRiskView },
        { path: '/dashboard', component: { template: '<div>Dashboard</div>' } },
        { path: '/blockers', component: { template: '<div>Blockers</div>' } },
      ],
    });
  });

  it('renders portfolio projects and risk metric cards', async () => {
    const wrapper = mount(ProjectRiskView, {
      global: {
        plugins: [router],
        stubs: {
          RouterLink: true,
        },
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.find('h1').text()).toBe('Radar Risiko Proyek');
    expect(wrapper.text()).toContain('Core Payment Engine');
    expect(wrapper.text()).toContain('Merchant Portal Web');
    expect(wrapper.text()).toContain('Tinggi (68%)');
    expect(wrapper.text()).toContain('Rendah (95%)');
    expect(wrapper.text()).not.toContain('HIGH (68%)');
  });

  it('opens project detail modal when Rincian button is clicked and closes on backdrop click', async () => {
    const wrapper = mount(ProjectRiskView, {
      global: {
        plugins: [router],
        stubs: {
          RouterLink: true,
        },
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    const rincianBtns = wrapper.findAll('button');
    const rincianBtn = rincianBtns.find((b) => b.text().includes('Rincian'));
    expect(rincianBtn).toBeDefined();

    await rincianBtn!.trigger('click');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(wrapper.find('.modal-card').exists()).toBe(true);
    expect(wrapper.text()).toContain('Rincian Risiko Proyek');
    expect(wrapper.text()).toContain('Timeout koneksi Redis staging');
    expect(wrapper.find('.modal-detail-box').text()).toContain('Tinggi');

    await wrapper.find('.modal-backdrop').trigger('click');
    expect(wrapper.find('.modal-card').exists()).toBe(false);
  });

  it('searches by division/client name and resets empty filter via Tampilkan Semua Proyek button', async () => {
    const wrapper = mount(ProjectRiskView, {
      global: {
        plugins: [router],
        stubs: {
          RouterLink: true,
        },
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    const searchInput = wrapper.find('.search-input');
    await searchInput.setValue('Bank ABC');
    expect(wrapper.findAll('tbody tr')).toHaveLength(1);
    expect(wrapper.text()).toContain('Core Payment Engine');

    await searchInput.setValue('Proyek Tidak Ada');
    expect(wrapper.findAll('tbody tr')).toHaveLength(0);
    const resetBtn = wrapper.find('.btn-reset-filter');
    expect(resetBtn.exists()).toBe(true);
    expect(resetBtn.text()).toBe('Tampilkan Semua Proyek');

    await resetBtn.trigger('click');
    expect(wrapper.findAll('tbody tr')).toHaveLength(2);
  });

  it('links Buka Antrean Blocker Terkait modal button to project-filtered blockers queue', async () => {
    const authStore = (await import('../../stores/auth')).useAuthStore();
    authStore.user = {
      id: 'head-eng',
      fullName: 'Arif Budiman',
      role: 'HEAD',
      hasSubordinates: true,
    } as any;

    const wrapper = mount(ProjectRiskView, {
      global: {
        plugins: [router],
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    const rincianBtn = wrapper.findAll('button').find((b) => b.text().includes('Rincian'));
    expect(rincianBtn).toBeDefined();
    await rincianBtn!.trigger('click');
    await new Promise((resolve) => setTimeout(resolve, 50));

    const blockerLink = wrapper.find('[data-testid="open-project-blockers-link"]');
    expect(blockerLink.exists()).toBe(true);
    expect(blockerLink.attributes('href')).toBe('/blockers?projectCode=CPE-01');
  });
});

