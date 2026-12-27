import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import BackToTopButton from './BackToTopButton.vue';

function setScrollY(value: number) {
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    writable: true,
    value,
  });
  Object.defineProperty(window, 'pageYOffset', {
    configurable: true,
    writable: true,
    value,
  });
  Object.defineProperty(document.documentElement, 'scrollTop', {
    configurable: true,
    writable: true,
    value,
  });
}

describe('BackToTopButton.vue', () => {
  beforeEach(() => {
    setScrollY(0);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setScrollY(0);
  });

  it('disembunyikan ketika halaman sedang berada di paling atas (scrollY === 0)', () => {
    const wrapper = mount(BackToTopButton);
    expect(wrapper.find('[data-testid="btn-back-to-top"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('langsung muncul begitu halaman digulir turun (scrollY > 0) dan hilang kembali saat mentok atas', async () => {
    const wrapper = mount(BackToTopButton);
    expect(wrapper.find('[data-testid="btn-back-to-top"]').exists()).toBe(false);

    setScrollY(1);
    window.dispatchEvent(new Event('scroll'));
    await nextTick();
    expect(wrapper.find('[data-testid="btn-back-to-top"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="btn-back-to-top"]').text()).toContain('Ke Atas');

    setScrollY(0);
    window.dispatchEvent(new Event('scroll'));
    await nextTick();
    expect(wrapper.find('[data-testid="btn-back-to-top"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it('langsung muncul sejak awal jika halaman dibuka dalam posisi tidak mentok atas', () => {
    setScrollY(150);
    const wrapper = mount(BackToTopButton);
    expect(wrapper.find('[data-testid="btn-back-to-top"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it('menggulir halus ke paling atas ketika tombol Ke Atas diklik', async () => {
    const scrollToSpy = vi.fn();
    Object.defineProperty(window, 'scrollTo', {
      configurable: true,
      writable: true,
      value: scrollToSpy,
    });

    setScrollY(240);
    const wrapper = mount(BackToTopButton);

    await wrapper.find('[data-testid="btn-back-to-top"]').trigger('click');

    expect(scrollToSpy).toHaveBeenCalledTimes(1);
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    wrapper.unmount();
  });

  it('membersihkan listener scroll dan resize saat komponen dilepas', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const wrapper = mount(BackToTopButton);
    wrapper.unmount();

    expect(removeSpy).toHaveBeenCalledWith('scroll', expect.any(Function));
    expect(removeSpy).toHaveBeenCalledWith('resize', expect.any(Function));
  });
});
