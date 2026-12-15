import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import ResetPasswordView from './ResetPasswordView.vue';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '../../stores/auth';

describe('ResetPasswordView.vue (Fase 1.2 / L-02: Atur Ulang Kata Sandi Murni Tautan)', () => {
  let router: any;

  beforeEach(() => {
    setActivePinia(createPinia());
    router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/', component: { template: '<div>Home</div>' } },
        { path: '/reset-password', component: ResetPasswordView },
        { path: '/login', component: { template: '<div>Login</div>' } },
      ],
    });
  });

  it('shows friendly missing-link card without manual token box or tab switcher when opened without query token', async () => {
    await router.push('/reset-password');
    await router.isReady();

    const wrapper = mount(ResetPasswordView, {
      global: { plugins: [router] },
    });

    expect(wrapper.find('.tab-switcher').exists()).toBe(false);
    expect(wrapper.find('[data-testid="btn-back-to-login"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="missing-reset-link-card"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Tautan Atur Ulang Tidak Ditemukan');
    expect(wrapper.find('#reset-token').exists()).toBe(false);
    expect(wrapper.find('#reset-password').exists()).toBe(false);
  });

  it('fetches token preview from query param without showing manual token input, validates password rules, and completes password reset', async () => {
    const authStore = useAuthStore();
    vi.spyOn(authStore, 'previewPasswordReset').mockResolvedValueOnce({
      valid: true,
      status: 'PENDING',
      account: {
        fullName: 'Budi Santoso',
        email: 'budi@dutamedia.com',
        department: 'Engineering',
        jobTitle: 'Backend Developer',
      },
    });
    const resetSpy = vi
      .spyOn(authStore, 'resetPassword')
      .mockResolvedValueOnce(
        'Kata sandi baru Anda berhasil disimpan. Silakan masuk menggunakan kata sandi yang baru dibuat.',
      );

    await router.push('/reset-password?token=reset_token_72h_valid_secret');
    await router.isReady();

    const wrapper = mount(ResetPasswordView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    // Tidak ada input token manual 64 karakter
    expect(wrapper.find('#reset-token').exists()).toBe(false);

    const previewCard = wrapper.find('[data-testid="reset-account-preview-card"]');
    expect(previewCard.exists()).toBe(true);
    expect(previewCard.text()).toContain('BS');
    expect(previewCard.text()).toContain('Budi Santoso');
    expect(previewCard.text()).toContain('budi@dutamedia.com · Engineering');
    expect(previewCard.text()).toContain('TAUTAN SAH');
    expect(wrapper.find('[data-testid="reset-password-criteria-checklist"]').exists()).toBe(true);

    // Tolak kata sandi lemah (tanpa angka)
    await wrapper.find('#reset-password').setValue('hanyahuruf');
    await wrapper.find('#reset-confirm').setValue('hanyahuruf');
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.text()).toContain(
      'Kata sandi wajib minimal 8 karakter dengan kombinasi huruf dan angka.',
    );
    expect(resetSpy).not.toHaveBeenCalled();

    // Tolak konfirmasi tidak cocok
    await wrapper.find('#reset-password').setValue('SandiBaru2026!');
    await wrapper.find('#reset-confirm').setValue('BedaSandi2026!');
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.text()).toContain('Konfirmasi kata sandi tidak cocok.');
    expect(resetSpy).not.toHaveBeenCalled();

    // Toggle mata pada konfirmasi kata sandi
    const confirmInput = wrapper.find('#reset-confirm');
    expect(confirmInput.attributes('type')).toBe('password');
    await wrapper.find('[data-testid="toggle-reset-confirm-password"]').trigger('click');
    expect(confirmInput.attributes('type')).toBe('text');

    // Kirim data valid
    await wrapper.find('#reset-confirm').setValue('SandiBaru2026!');
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(resetSpy).toHaveBeenCalledWith('reset_token_72h_valid_secret', 'SandiBaru2026!');
    expect(wrapper.find('[data-testid="reset-success-card"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Kata Sandi Diperbarui!');
    const gotoLogin = wrapper.find('[data-testid="btn-goto-login-after-reset"]');
    expect(gotoLogin.exists()).toBe(true);
  });

  it('displays invalid-link card and hides password form when reset token is expired or already used', async () => {
    const authStore = useAuthStore();
    vi.spyOn(authStore, 'previewPasswordReset').mockResolvedValueOnce({
      valid: false,
      status: 'EXPIRED',
      message: 'Tautan atur ulang kata sandi telah kedaluwarsa (melebihi 72 jam).',
    });

    await router.push('/reset-password?token=expired_token_1234567890');
    await router.isReady();

    const wrapper = mount(ResetPasswordView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    const warningBanner = wrapper.find('[data-testid="invalid-reset-token-banner"]');
    expect(warningBanner.exists()).toBe(true);
    expect(warningBanner.text()).toContain('Tautan Tidak Berlaku');
    expect(warningBanner.text()).toContain('kedaluwarsa');
    expect(wrapper.find('#reset-password').exists()).toBe(false);
  });
});
