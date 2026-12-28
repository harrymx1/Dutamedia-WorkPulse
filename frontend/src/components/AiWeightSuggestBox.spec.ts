import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import AiWeightSuggestBox from './AiWeightSuggestBox.vue';
import { apiClient } from '../api/client';

vi.mock('../api/client', () => ({
  apiClient: vi.fn(),
}));

const mockedApi = vi.mocked(apiClient);

describe('AiWeightSuggestBox (Siklus 4.6)', () => {
  beforeEach(() => {
    mockedApi.mockReset();
  });

  it('tidak merender apa pun saat enabled=false (Mode 1 Manual / Shadow Mode)', () => {
    const wrapper = mount(AiWeightSuggestBox, {
      props: {
        enabled: false,
        taskText: 'Membuat halaman laporan bulanan dengan filter',
        selectedWeight: 'MEDIUM',
        sourceStage: 'MORNING_DRAFT',
      },
    });
    expect(wrapper.find('[data-testid="ai-weight-suggest-box"]').exists()).toBe(false);
  });

  it('menonaktifkan tombol saat teks < 10 karakter, lalu memanggil AI, menerima 1 klik Pakai Saran Ini, dan menandai usang saat teks diubah', async () => {
    mockedApi.mockResolvedValueOnce({
      data: {
        available: true,
        recommendedWeight: 'HIGH',
        confidence: 89,
        reason: 'Integrasi lintas modul sesuai contoh High divisi Engineering.',
        fromCache: false,
      },
    } as any);

    const wrapper = mount(AiWeightSuggestBox, {
      props: {
        enabled: true,
        taskText: 'Singkat',
        selectedWeight: 'MEDIUM',
        sourceStage: 'MORNING_DRAFT',
      },
    });

    const btn = wrapper.find('[data-testid="btn-request-ai-suggest"]');
    expect((btn.element as HTMLButtonElement).disabled).toBe(true);

    await wrapper.setProps({
      taskText: 'Membangun integrasi modul notifikasi real-time lintas layanan',
    });
    expect((btn.element as HTMLButtonElement).disabled).toBe(false);

    await btn.trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-testid="ai-suggest-result"]').text()).toContain('High');
    expect(wrapper.find('[data-testid="ai-suggest-result"]').text()).toContain('89%');
    expect(wrapper.find('[data-testid="ai-diff-note"]').exists()).toBe(true);

    // 1 klik Pakai Saran Ini
    await wrapper.find('[data-testid="btn-apply-ai-suggest"]').trigger('click');
    expect(wrapper.emitted('apply')).toEqual([['HIGH']]);

    // Ubah teks tugas -> muncul peringatan usang
    await wrapper.setProps({
      selectedWeight: 'HIGH',
      taskText: 'Ubah warna teks label tombol halaman profil saja',
    });
    expect(wrapper.find('[data-testid="ai-stale-note"]').text()).toContain(
      'Teks tugas diubah',
    );
  });

  it('menampilkan pesan fallback tenang tanpa memblokir saat layanan AI gagal atau kuota habis', async () => {
    mockedApi.mockResolvedValueOnce({
      data: {
        available: false,
        message: 'Batas permintaan saran AI harian Anda sudah tercapai. Silakan pilih bobot secara manual.',
      },
    } as any);

    const wrapper = mount(AiWeightSuggestBox, {
      props: {
        enabled: true,
        taskText: 'Menyusun dokumentasi teknis integrasi API klien baru',
        selectedWeight: 'MEDIUM',
        sourceStage: 'ADDITIONAL_WORK_DRAFT',
      },
    });

    await wrapper.find('[data-testid="btn-request-ai-suggest"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-testid="ai-fallback-note"]').text()).toContain('manual');
  });
});
