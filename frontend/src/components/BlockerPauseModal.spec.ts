import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import BlockerPauseModal from './BlockerPauseModal.vue';

describe('BlockerPauseModal.vue (Pilar 3B — Jeda Tiket Sementara)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates external party name and submits EXTERNAL_DEPENDENCY pause request', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: { id: 'blk-1', status: 'PAUSED' },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(BlockerPauseModal, {
      props: {
        open: true,
        ticketId: 'blk-1',
        ticketTitle: 'Integrasi Payment Gateway',
      },
    });

    await flushPromises();
    expect(wrapper.find('[data-testid="blocker-pause-modal"]').exists()).toBe(true);
    // Langkah Sementara & Transparansi tampil juga pada pilihan Eksternal
    expect(wrapper.text()).toContain('Langkah Sementara Selama Menunggu');
    expect(wrapper.text()).toContain('Transparansi Jeda:');
    expect(wrapper.find('#pauseEvidenceNote').exists()).toBe(true);

    // Submit without filling external party -> inline error
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.text()).toContain('Nama pihak eksternal');

    await wrapper.find('#pauseExternalParty').setValue('Vendor Midtrans');
    await wrapper
      .find('#pauseReason')
      .setValue('Menunggu whitelist IP server produksi dari tim teknis vendor.');

    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/blockers/blk-1/pause'),
      expect.objectContaining({
        method: 'POST',
      }),
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.category).toBe('EXTERNAL_DEPENDENCY');
    expect(body.externalPartyName).toBe('Vendor Midtrans');
    expect(wrapper.emitted('paused')).toBeTruthy();
  });

  it('enforces Kondisi Internal requirements (min 20 chars reason, temporary step, future resume date)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: { id: 'blk-2', status: 'PAUSED' },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(BlockerPauseModal, {
      props: {
        open: true,
        ticketId: 'blk-2',
        ticketTitle: 'Migrasi Database Master',
      },
    });

    await wrapper.find('[data-testid="pause-cat-internal"] input').setValue(true);
    await flushPromises();

    // Transparency banner must appear for Kondisi Internal
    expect(wrapper.text()).toContain('Pengawasan Jeda Internal:');
    expect(wrapper.find('#pauseEvidenceNote').exists()).toBe(true);

    // Short reason (< 20 chars) must be rejected client-side
    await wrapper.find('#pauseReason').setValue('Alasan pendek');
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.text()).toContain('minimal 20 karakter');
    expect(fetchMock).not.toHaveBeenCalled();

    // Fill valid strict internal pause fields
    await wrapper
      .find('#pauseReason')
      .setValue(
        'Migrasi tabel inti harus dijalankan pada jendela pemeliharaan malam agar transaksi aktif tidak terputus.',
      );
    await wrapper
      .find('#pauseEvidenceNote')
      .setValue('Skrip migrasi sudah lolos uji staging dan rollback siap.');
    await wrapper.find('#pauseExpectedResume').setValue('2099-12-20T22:00');

    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/blockers/blk-2/pause'),
      expect.objectContaining({ method: 'POST' }),
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.category).toBe('INTERNAL_JUSTIFIED');
    expect(body.evidenceNote).toContain('staging');
    expect(body.expectedResumeAt).toBeTruthy();
    expect(wrapper.emitted('paused')).toBeTruthy();
  });
});
