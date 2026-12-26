import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import BlockerDependencyPanel from './BlockerDependencyPanel.vue';

describe('BlockerDependencyPanel.vue (Pilar 3A — Keterkaitan & Dependensi DAG)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders blocking prerequisites, dependents, related links and emits select-ticket on click', async () => {
    const wrapper = mount(BlockerDependencyPanel, {
      props: {
        ticketId: 'blk-main',
        dependencies: [
          {
            id: 'edge-1',
            blockerId: 'blk-main',
            dependsOnBlockerId: 'blk-prereq-1',
            relationType: 'BLOCKS',
            dependsOnBlocker: {
              id: 'blk-prereq-1',
              description: '[Server Staging Down] Perlu restart node staging',
              status: 'OPEN',
              severity: 'CRITICAL',
              assignedOwner: { id: 'u-pic', fullName: 'Bambang Pratama' },
            },
          },
          {
            id: 'edge-2',
            blockerId: 'blk-main',
            dependsOnBlockerId: 'blk-rel-1',
            relationType: 'RELATED',
            dependsOnBlocker: {
              id: 'blk-rel-1',
              description: '[Audit Log Lambat] Terkait indeks yang sama',
              status: 'ACKNOWLEDGED',
              severity: 'MEDIUM',
              assignedOwner: { id: 'u-pic', fullName: 'Bambang Pratama' },
            },
          },
        ],
        dependents: [
          {
            id: 'edge-3',
            blockerId: 'blk-child-1',
            dependsOnBlockerId: 'blk-main',
            relationType: 'BLOCKS',
            blocker: {
              id: 'blk-child-1',
              description: '[Rilis Mobile Tertahan] Menunggu API siap',
              status: 'PAUSED',
              severity: 'HIGH',
              raisedBy: { id: 'u-rep', fullName: 'Aditya Nugroho' },
              assignedOwner: { id: 'u-pic', fullName: 'Bambang Pratama' },
            },
          },
        ],
      },
    });

    expect(wrapper.text()).toContain('Menunggu 1 prasyarat aktif');
    expect(wrapper.text()).toContain('Sedang Menunggu Kendala Lain (1)');
    expect(wrapper.text()).toContain('Sedang Ditunggu oleh Kendala Lain (1)');
    expect(wrapper.text()).toContain('Server Staging Down');
    expect(wrapper.text()).toContain('Penanggung Jawab: Bambang Pratama');
    expect(wrapper.text()).toContain('Rilis Mobile Tertahan');
    expect(wrapper.text()).toContain('Pelapor: Aditya Nugroho');
    expect(wrapper.text()).toContain('Audit Log Lambat');
    expect(wrapper.text()).toContain('Sekadar Berkaitan (1)');

    // Click prerequisite ticket -> emits select-ticket
    const firstBtn = wrapper.find('.dep-item-main');
    await firstBtn.trigger('click');
    expect(wrapper.emitted('select-ticket')?.[0]).toEqual(['blk-prereq-1']);
  });

  it('loads candidates, submits new dependency, and displays backend cycle error cleanly', async () => {
    const fetchMock = vi
      .fn()
      // 1st call: load link-candidates
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [
            {
              id: 'blk-cand-9',
              code: '#blk-cand',
              description: '[Perbaikan DNS Kantor] Domain internal belum resolve',
              severity: 'HIGH',
              status: 'OPEN',
            },
          ],
        }),
      })
      // 2nd call: POST dependency rejected as cycle
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: false,
          message: 'Keterkaitan ditolak: akan membentuk lingkaran ketergantungan.',
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(BlockerDependencyPanel, {
      props: {
        ticketId: 'blk-main',
        dependencies: [],
        dependents: [],
      },
    });

    await wrapper.find('[data-testid="btn-open-add-dependency"]').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Menunggu kendala tersebut selesai dulu');
    expect(wrapper.text()).toContain('Sekadar berkaitan');

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/blockers/link-candidates?excludeId=blk-main'),
      expect.anything(),
    );

    await wrapper.find('[data-testid="select-dependency-target"]').setValue('blk-cand-9');
    await wrapper.find('[data-testid="btn-submit-dependency"]').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('lingkaran ketergantungan');
    expect(wrapper.emitted('updated')).toBeFalsy();
  });

  it('hides the empty dependency box cleanly when ticket is read-only (canManage=false) and has no links', () => {
    const wrapper = mount(BlockerDependencyPanel, {
      props: {
        ticketId: 'blk-closed',
        dependencies: [],
        dependents: [],
        canManage: false,
      },
    });

    expect(wrapper.find('[data-testid="blocker-dependency-panel"]').exists()).toBe(false);
  });

  it('closes the inline add form and clears error when switching to a different ticketId', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: [] }),
      }),
    );

    const wrapper = mount(BlockerDependencyPanel, {
      props: {
        ticketId: 'blk-2',
        dependencies: [],
        dependents: [],
      },
    });

    await wrapper.find('[data-testid="btn-open-add-dependency"]').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Menunggu kendala tersebut selesai dulu');
    expect(wrapper.text()).toContain('Sekadar berkaitan');
    expect(wrapper.find('[data-testid="select-dependency-target"]').exists()).toBe(true);

    await wrapper.setProps({ ticketId: 'blk-1' });
    await flushPromises();
    expect(wrapper.find('[data-testid="select-dependency-target"]').exists()).toBe(false);
  });

  it('displays full ticket titles in candidate dropdown even when the title itself contains square brackets', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [
            {
              id: 'blk-nested-1',
              code: '#blk-nest',
              description:
                '[[UJI-G13] Halaman Checkout Klien Gagal Uji Integrasi] Pengujian akhir gagal (Ekspektasi: Cek API)',
              severity: 'HIGH',
              status: 'ACKNOWLEDGED',
              assignedOwnerName: 'Bambang Pratama',
            },
          ],
        }),
      }),
    );

    const wrapper = mount(BlockerDependencyPanel, {
      props: {
        ticketId: 'blk-b',
        ticketTitle: 'API Pembayaran Staging Gagal Merespons',
        dependencies: [],
        dependents: [],
      },
    });

    await wrapper.find('[data-testid="btn-open-add-dependency"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-testid="dep-add-source-title"]').text()).toContain(
      'API Pembayaran Staging Gagal Merespons',
    );
    const optionText = wrapper.find('[data-testid="select-dependency-target"]').text();
    expect(optionText).toContain('[UJI-G13] Halaman Checkout Klien Gagal Uji Integrasi');
    expect(optionText).toContain('Penanggung Jawab: Bambang Pratama');
  });

  it('autoOpenAddForm membuka formulir tambah keterkaitan otomatis saat 0 keterkaitan dan mendukung Edit Keterkaitan (PATCH)', async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/blockers/link-candidates')) {
        return {
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ success: true, data: [] }),
        };
      }
      if (url.includes('/blockers/blk-1/dependencies/edge-1') && init?.method === 'PATCH') {
        return {
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ success: true, data: { id: 'edge-1', relationType: 'RELATED' } }),
        };
      }
      return {
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: {} }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    // 1. autoOpenAddForm = true saat 0 keterkaitan langsung membuka form tambah
    const emptyWrapper = mount(BlockerDependencyPanel, {
      props: {
        ticketId: 'blk-empty',
        dependencies: [],
        dependents: [],
        canManage: true,
        autoOpenAddForm: true,
      },
    });
    await flushPromises();
    expect(emptyWrapper.find('[data-testid="select-dependency-target"]').exists()).toBe(true);

    // 2. Edit keterkaitan yang sudah ada
    const editWrapper = mount(BlockerDependencyPanel, {
      props: {
        ticketId: 'blk-1',
        dependencies: [
          {
            id: 'edge-1',
            blockerId: 'blk-1',
            dependsOnBlockerId: 'blk-2',
            relationType: 'BLOCKS',
            note: 'Catatan lama',
            dependsOnBlocker: {
              id: 'blk-2',
              description: '[Server Staging Mati] Detail',
              status: 'OPEN',
              severity: 'HIGH',
            },
          },
        ],
        dependents: [],
        canManage: true,
      },
    });
    await flushPromises();

    await editWrapper.find('[data-testid="btn-edit-dependency-edge-1"]').trigger('click');
    await flushPromises();
    expect(editWrapper.find('[data-testid="edit-dependency-box-edge-1"]').exists()).toBe(true);

    const radios = editWrapper.findAll('[data-testid="edit-dependency-box-edge-1"] input[type="radio"]');
    await radios[1].setValue(true); // RELATED
    await editWrapper.find('[data-testid="edit-dependency-box-edge-1"] input[type="text"]').setValue('Saling terkait API');
    await editWrapper.find('[data-testid="btn-save-edit-dependency-edge-1"]').trigger('click');
    await flushPromises();

    const patchCall = fetchMock.mock.calls.find(
      (c) => String(c[0]).includes('/blockers/blk-1/dependencies/edge-1') && c[1]?.method === 'PATCH',
    );
    expect(patchCall).toBeDefined();
    expect(JSON.parse(String(patchCall![1]!.body))).toEqual({
      relationType: 'RELATED',
      note: 'Saling terkait API',
    });

    vi.unstubAllGlobals();
  });
});
