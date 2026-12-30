import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import { useAuthStore } from './stores/auth';

describe('App.vue', () => {
  it('renders router-view container successfully', async () => {
    const router = createRouter({
      history: createWebHistory(),
      routes: [
        {
          path: '/',
          component: { template: '<div class="test-home">Home View</div>' },
        },
      ],
    });

    router.push('/');
    await router.isReady();

    const wrapper = mount(App, {
      global: {
        plugins: [router, createPinia()],
      },
    });

    expect(wrapper.find('.test-home').exists()).toBe(true);
    // Belum login -> menu global tidak tampil
    expect(wrapper.find('[data-testid="nav-shell"]').exists()).toBe(false);
  });

  it('renders notification bell and profile avatar inside mobile top header when authenticated (T5-03)', async () => {
    const pinia = createPinia();
    const authStore = useAuthStore(pinia);
    authStore.user = {
      id: 'usr-1',
      fullName: 'Harry Phalosa Telumbanua',
      email: 'ryyphalosa@gmail.com',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
    };

    const router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/daily/morning', component: { template: '<div>Morning</div>' } },
        { path: '/raise-blockers', component: { template: '<div>Raise Blocker</div>' } },
        { path: '/notifications', component: { template: '<div>Notifications</div>' } },
        { path: '/profile', component: { template: '<div>Profile</div>' } },
      ],
    });

    await router.push('/daily/morning');
    await router.isReady();

    const wrapper = mount(App, {
      global: {
        plugins: [router, pinia],
        stubs: { EnterpriseSidebar: true },
      },
    });

    const blockerBtn = wrapper.find('[data-testid="mobile-header-raise-blocker"]');
    const notif = wrapper.find('[data-testid="mobile-header-notifications"]');
    const avatar = wrapper.find('[data-testid="mobile-header-profile-avatar"]');
    expect(blockerBtn.exists()).toBe(true);
    expect(blockerBtn.attributes('href')).toBe('/raise-blockers');
    expect(notif.exists()).toBe(true);
    expect(notif.attributes('href')).toBe('/notifications');
    expect(avatar.exists()).toBe(true);
    expect(avatar.attributes('href')).toBe('/profile');
    expect(avatar.text()).toBe('HT');
  });

  it('hides mobile raise-blocker icon for SYSTEM_ADMIN without /raise-blockers access (T5-09)', async () => {
    const pinia = createPinia();
    const authStore = useAuthStore(pinia);
    authStore.user = {
      id: 'adm-1',
      fullName: 'Sistem Administrator',
      email: 'admin@dutamedia.com',
      role: 'SYSTEM_ADMIN',
      status: 'ACTIVE',
    };

    const router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/admin/users', component: { template: '<div>Users</div>' } },
        { path: '/notifications', component: { template: '<div>Notifications</div>' } },
        { path: '/profile', component: { template: '<div>Profile</div>' } },
      ],
    });

    await router.push('/admin/users');
    await router.isReady();

    const wrapper = mount(App, {
      global: {
        plugins: [router, pinia],
        stubs: { EnterpriseSidebar: true },
      },
    });

    expect(wrapper.find('[data-testid="mobile-header-raise-blocker"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="mobile-header-notifications"]').exists()).toBe(true);
  });
});
