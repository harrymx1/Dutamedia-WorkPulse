import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import BlockerQueueView from './BlockerQueueView.vue';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '../../stores/auth';

describe('BlockerQueueView.vue (WP-EP06 / Prototipe 09 - Antrean Eskalasi Blocker & Support)', () => {
  let router: any;

  beforeEach(() => {
    setActivePinia(createPinia());
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: [
          {
            id: 'blk-001',
            description: 'Database query timeout pada reporting query',
            type: 'TECHNICAL',
            severity: 'CRITICAL',
            impact: 'TASK',
            status: 'OPEN',
            raisedAt: '2026-10-28T09:00:00.000Z',
            targetResolutionAt: '2026-10-28T13:00:00.000Z',
            ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
            raisedBy: { id: 'u1', fullName: 'Alice Dev', email: 'alice@dutamedia.com' },
            assignedOwner: { id: 'u2', fullName: 'Bob Lead', email: 'bob@dutamedia.com' },
            supportContributions: [
              {
                id: 'sup-1',
                supporter: { id: 'u3', fullName: 'Charlie Ops', email: 'charlie@dutamedia.com' },
                actionTaken: 'Tambahkan indexing di tabel log',
                resultNote: 'Query time turun ke 120ms',
                createdAt: '2026-10-28T10:00:00.000Z',
              },
            ],
          },
        ],
      }),
    }));

    router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/', component: { template: '<div>Home</div>' } },
        { path: '/blockers', component: BlockerQueueView },
        { path: '/blockers/aging', component: { template: '<div>Aging</div>' } },
        { path: '/raise-blockers', component: { template: '<div>Raise</div>' } },
        { path: '/blockers/raise', redirect: '/raise-blockers' },
      ],
    });
  });

  it('renders metric summary cards and enforces Stage 1 OPEN shows only Terima & Tangani (DEC-015)', async () => {
    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });

    await flushPromises();

    expect(wrapper.text()).toContain('Antrean Eskalasi Blocker');
    expect(wrapper.text()).toContain('Management');
    expect(wrapper.text()).toContain('Kritis Belum Selesai');
    expect(wrapper.text()).toContain('Menunggu Respons');
    expect(wrapper.text()).toContain('Terima & Tangani');
    expect(wrapper.text()).not.toContain('Beri Bantuan');
    expect(wrapper.text()).not.toContain('Terima Risiko');
    expect(wrapper.text()).not.toContain('Selesaikan');
    expect(wrapper.text()).toContain('Database query timeout');
    expect(wrapper.text()).toContain('Alice Dev');
    expect(wrapper.text()).toContain('Charlie Ops');

    // Pastikan istilah lama / kode teknis mentah sudah hilang dari UI
    expect(wrapper.text()).not.toContain('Menunggu Acknowledge');
    expect(wrapper.text()).not.toContain('Terbuka (OPEN)');
    expect(wrapper.text()).not.toContain('Ditangani (ACKNOWLEDGED)');
    expect(wrapper.text()).not.toContain('Ditutup Final (CLOSED)');

    const statusOptions = wrapper.findAll('select').at(0)!.findAll('option').map((o) => o.text());
    expect(statusOptions).toEqual([
      'Semua Status',
      'Menunggu Respons',
      'Sedang Ditangani',
      'Dijeda Sementara',
      'Solusi Diberikan',
      'Lanjut dengan Mitigasi',
      'Selesai Ditutup',
    ]);
  });

  it('opens support contribution modal when Beri Bantuan is clicked on ACKNOWLEDGED ticket', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: [
          {
            id: 'blk-ack-1',
            description: 'Database query timeout pada reporting query',
            type: 'TECHNICAL',
            severity: 'CRITICAL',
            impact: 'TASK',
            status: 'ACKNOWLEDGED',
            raisedAt: '2026-10-28T09:00:00.000Z',
            targetResolutionAt: '2026-10-28T13:00:00.000Z',
            ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
            raisedBy: { id: 'u1', fullName: 'Alice Dev', email: 'alice@dutamedia.com' },
            assignedOwner: { id: 'u2', fullName: 'Bob Lead', email: 'bob@dutamedia.com' },
            supportContributions: [],
          },
        ],
      }),
    }));

    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });

    await flushPromises();

    const supportBtn = wrapper.findAll('button').find(b => b.text().includes('Beri Bantuan'));
    expect(supportBtn).toBeDefined();
    await supportBtn!.trigger('click');

    expect(wrapper.text()).toContain('Catat Bantuan / Progres Penanganan Bertahap');
    expect(wrapper.text()).toContain('tindakan bantuan bertahap atau solusi percobaan sementara');
    expect(wrapper.text()).toContain('gunakan tombol Selesaikan');

    await wrapper.find('.modal-card .btn-secondary').trigger('click');
    const resolveBtn = wrapper.findAll('button').find(b => b.text().includes('Selesaikan'));
    expect(resolveBtn).toBeDefined();
    await resolveBtn!.trigger('click');

    expect(wrapper.text()).toContain('Selesaikan Kendala');
    expect(wrapper.text()).toContain('sudah teratasi sepenuhnya (100% tuntas)');
  });

  it('renders clean authority label without SLA wording and opens Terima Risiko modal on ACKNOWLEDGED ticket', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: [
          {
            id: 'blk-ack-2',
            description: 'Database query timeout pada reporting query',
            type: 'TECHNICAL',
            severity: 'CRITICAL',
            impact: 'TASK',
            status: 'ACKNOWLEDGED',
            raisedAt: '2026-10-28T09:00:00.000Z',
            targetResolutionAt: '2026-10-28T13:00:00.000Z',
            ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
            raisedBy: { id: 'u1', fullName: 'Alice Dev', email: 'alice@dutamedia.com' },
            assignedOwner: { id: 'u2', fullName: 'Bob Lead', email: 'bob@dutamedia.com' },
            supportContributions: [],
          },
        ],
      }),
    }));

    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });

    await flushPromises();

    expect(wrapper.text()).not.toContain('SLA');
    expect(wrapper.text()).toContain('Struktural Organisasi (Atasan Langsung / Divisi)');
    expect(wrapper.text()).toContain('Target Batas Penanganan');

    const acceptRiskBtn = wrapper.findAll('button').find(b => b.text().includes('Lanjut dengan Mitigasi'));
    expect(acceptRiskBtn).toBeDefined();
    await acceptRiskBtn!.trigger('click');

    expect(wrapper.text()).toContain('Tetapkan Lanjut dengan Mitigasi');
  });

  it('auto-scrolls to detail panel on tablet/mobile card click and scrolls back to list', async () => {
    const scrollDetailSpy = vi.fn();
    const scrollListSpy = vi.fn();
    const matchMediaMock = vi.fn().mockReturnValue({ matches: true });
    vi.stubGlobal('matchMedia', matchMediaMock);

    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    const detailPanel = wrapper.find('[data-testid="ticket-detail-panel"]').element as HTMLElement;
    const listPanel = wrapper.find('[data-testid="ticket-list-panel"]').element as HTMLElement;
    detailPanel.scrollIntoView = scrollDetailSpy;
    listPanel.scrollIntoView = scrollListSpy;

    await wrapper.find('[data-testid="ticket-card-blk-001"]').trigger('click');
    await flushPromises();

    expect(matchMediaMock).toHaveBeenCalledWith('(max-width: 1024px)');
    expect(scrollDetailSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });

    await wrapper.find('[data-testid="btn-back-to-list"]').trigger('click');
    expect(scrollListSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });

    // Di desktop (> 1024px), tidak memicu auto-scroll
    scrollDetailSpy.mockClear();
    matchMediaMock.mockReturnValue({ matches: false });
    await wrapper.find('[data-testid="ticket-card-blk-001"]').trigger('click');
    await flushPromises();
    expect(scrollDetailSpy).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
  });

  it('orders queue tickets newest-first across default and category-filtered views and selects newest first', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [
            {
              id: 'blk-old-crit',
              description: '[Tiket Lama Critical] Sudah lama',
              type: 'INFRA',
              severity: 'CRITICAL',
              impact: 'PRODUCTION',
              status: 'CLOSED',
              raisedAt: '2026-11-13T07:00:00.000Z',
              targetResolutionAt: '2026-11-13T09:00:00.000Z',
              raisedBy: { id: 'u1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
              supportContributions: [],
            },
            {
              id: 'blk-newest-high',
              description: '[Tiket Baru High] Token vault 403',
              type: 'APPROVAL',
              severity: 'HIGH',
              impact: 'MILESTONE',
              status: 'OPEN',
              raisedAt: '2026-11-13T09:20:00.000Z',
              targetResolutionAt: '2026-11-13T13:20:00.000Z',
              raisedBy: { id: 'u1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
              supportContributions: [],
            },
            {
              id: 'blk-mid-high',
              description: '[Tiket Tengah Approval] Menunggu izin',
              type: 'APPROVAL',
              severity: 'MEDIUM',
              impact: 'TASK',
              status: 'OPEN',
              raisedAt: '2026-11-13T08:10:00.000Z',
              targetResolutionAt: '2026-11-13T16:10:00.000Z',
              raisedBy: { id: 'u1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
              supportContributions: [],
            },
          ],
        }),
      }),
    );

    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    const orderedCards = wrapper
      .findAll('[data-testid^="ticket-card-"]')
      .map((el) => el.attributes('data-testid'));
    expect(orderedCards).toEqual([
      'ticket-card-blk-newest-high',
      'ticket-card-blk-mid-high',
      'ticket-card-blk-old-crit',
    ]);
    expect(wrapper.find('[data-testid="ticket-detail-panel"]').text()).toContain('Token vault 403');

    // Filter kategori tetap terurut dari paling baru ke paling lama
    await wrapper.findAll('select').at(2)!.setValue('APPROVAL');
    const filteredCards = wrapper
      .findAll('[data-testid^="ticket-card-"]')
      .map((el) => el.attributes('data-testid'));
    expect(filteredCards).toEqual(['ticket-card-blk-newest-high', 'ticket-card-blk-mid-high']);

    vi.unstubAllGlobals();
  });

  it('renders flexible history cards distinguishing reporter reopen reasons from peer support contributions', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [
            {
              id: 'blk-reopened-only',
              description: '[Token Vault 403] Ditolak 403 saat start',
              type: 'APPROVAL',
              severity: 'HIGH',
              impact: 'MILESTONE',
              status: 'ACKNOWLEDGED',
              raisedAt: '2026-11-13T09:18:00.000Z',
              targetResolutionAt: '2026-11-13T13:18:00.000Z',
              raisedBy: { id: 'u1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
              supportContributions: [
                {
                  id: 'sup-reopen-1',
                  entryType: 'REPORTER_REOPEN',
                  supporter: { id: 'u1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
                  actionTaken: 'Dikembalikan oleh Pelapor (Belum Memadai)',
                  resultNote: 'Token baru masih merespons 403 karena role policy belum aktif.',
                  createdAt: '2026-11-13T09:37:00.000Z',
                },
              ],
            },
            {
              id: 'blk-mixed',
              description: '[Timeout Staging] Masih error setelah support',
              type: 'INFRA',
              severity: 'CRITICAL',
              impact: 'PRODUCTION',
              status: 'ACKNOWLEDGED',
              raisedAt: '2026-11-13T08:00:00.000Z',
              targetResolutionAt: '2026-11-13T10:00:00.000Z',
              raisedBy: { id: 'u1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
              supportContributions: [
                {
                  id: 'sup-accepted-1',
                  supporter: { id: 'u2', fullName: 'Bambang Pratama', email: 'bambang@dutamedia.com' },
                  actionTaken: '[SUPPORT_ACCEPTED_PROGRESS] Naikkan timeout gateway sementara',
                  resultNote:
                    'Timeout dinaikkan ke 15 detik\n[CATATAN_PROGRES_PELAPOR]: Request GET sudah lancar, namun submit batch masih macet.',
                  createdAt: '2026-11-13T08:10:00.000Z',
                },
                {
                  id: 'sup-rejected-1',
                  supporter: { id: 'u2', fullName: 'Bambang Pratama', email: 'bambang@dutamedia.com' },
                  actionTaken: '[SUPPORT_REJECTED] Cek null-check controller',
                  resultNote: 'Endpoint di-restart\n[CATATAN_PENOLAKAN_PELAPOR]: Masih error 500 karena transaksi DB',
                  createdAt: '2026-11-13T08:15:00.000Z',
                },
                {
                  id: 'sup-peer-1',
                  supporter: { id: 'u2', fullName: 'Bambang Pratama', email: 'bambang@dutamedia.com' },
                  actionTaken: 'Pengecekan routing subnet staging',
                  resultNote: 'Rute subnet node-02 diperbaiki',
                  createdAt: '2026-11-13T08:30:00.000Z',
                },
                {
                  id: 'sup-reopen-2',
                  supporter: { id: 'u1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
                  actionTaken: 'Dikembalikan oleh Pelapor (Belum Memadai)',
                  resultNote: 'Healthcheck masih timeout di endpoint /payments',
                  createdAt: '2026-11-13T08:45:00.000Z',
                },
              ],
            },
            {
              id: 'blk-rejected-only',
              description: '[Error Staging] Bantuan awal belum membantu',
              type: 'TECHNICAL',
              severity: 'HIGH',
              impact: 'TASK',
              status: 'ACKNOWLEDGED',
              raisedAt: '2026-11-13T07:00:00.000Z',
              targetResolutionAt: '2026-11-13T11:00:00.000Z',
              raisedBy: { id: 'u1', fullName: 'Aditya Nugroho', email: 'adit@dutamedia.com' },
              supportContributions: [
                {
                  id: 'sup-only-rej',
                  supporter: { id: 'u2', fullName: 'Bambang Pratama', email: 'bambang@dutamedia.com' },
                  actionTaken: '[SUPPORT_REJECTED] Restart pod staging',
                  resultNote: 'Sudah restart\n[CATATAN_PENOLAKAN_PELAPOR]: Tetap gagal konek ke database',
                  createdAt: '2026-11-13T07:30:00.000Z',
                },
              ],
            },
          ],
        }),
      }),
    );

    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    // Kartu antrean kiri tidak lagi menampilkan badge X Bantuan agar tetap ringkas dan seragam
    const firstCard = wrapper.find('[data-testid="ticket-card-blk-reopened-only"]');
    expect(firstCard.find('[data-testid="card-support-count"]').exists()).toBe(false);

    const rejectedOnlyCard = wrapper.find('[data-testid="ticket-card-blk-rejected-only"]');
    expect(rejectedOnlyCard.find('[data-testid="card-support-count"]').exists()).toBe(false);

    // Tiket kedua memiliki 1 bantuan ditolak ([SUPPORT_REJECTED]) + 1 bantuan efektif + pre-reopen + reopen
    // Kartu kiri tidak merender card-support-count, sedangkan linimasa kanan menampilkan seluruh 4 riwayat
    const secondCard = wrapper.find('[data-testid="ticket-card-blk-mixed"]');
    expect(secondCard.find('[data-testid="card-support-count"]').exists()).toBe(false);

    // Detail tiket pertama memakai judul & label alasan pengembalian yang tepat (didahului solusi awal)
    expect(wrapper.text()).toContain('Riwayat Penanganan & Kontribusi (2)');
    const initialResCard = wrapper.find('[data-testid="history-item-synthetic-pre-reopen-blk-reopened-only-0"]');
    expect(initialResCard.exists()).toBe(true);
    expect(initialResCard.classes()).toContain('variant-resolution');
    expect(initialResCard.text()).toContain('Solusi Diberikan');
    const reopenCard = wrapper.find('[data-testid="history-item-sup-reopen-1"]');
    expect(reopenCard.classes()).toContain('variant-reopen');
    expect(reopenCard.text()).toContain('Dikembalikan Pelapor (Belum Memadai)');
    expect(reopenCard.text()).toContain('Alasan Pengembalian:');
    expect(reopenCard.text()).toContain('Token baru masih merespons 403');
    expect(reopenCard.text()).not.toContain('Tindakan:');
    expect(reopenCard.text()).not.toContain('Hasil / Solusi:');

    // Klik tiket kedua dan pastikan format peer support, catatan sebagian, vs reopen berdampingan rapi
    await secondCard.trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Riwayat Penanganan & Kontribusi (5)');
    const acceptedItem = wrapper.find('[data-testid="history-item-sup-accepted-1"]');
    expect(acceptedItem.text()).toContain('Bantuan Diterima (Membantu Sebagian)');
    expect(acceptedItem.text()).toContain('Catatan Progres & Sisa Kendala:');
    expect(acceptedItem.text()).toContain('Request GET sudah lancar, namun submit batch masih macet.');
    const peerItem = wrapper.find('[data-testid="history-item-sup-peer-1"]');
    expect(peerItem.classes()).toContain('variant-support');
    expect(peerItem.text()).toContain('Kontribusi Bantuan');
    expect(peerItem.text()).toContain('Tindakan:');
    expect(peerItem.text()).toContain('Hasil / Solusi:');

    const mixedReopenItem = wrapper.find('[data-testid="history-item-sup-reopen-2"]');
    expect(mixedReopenItem.classes()).toContain('variant-reopen');
    expect(mixedReopenItem.text()).toContain('Alasan Pengembalian:');

    vi.unstubAllGlobals();
  });

  it('renders complete PIC resolution, accepted risk, and reporter closure timeline plus PIC ownership badges', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'owner-ab',
      email: 'head.eng@dutamedia.com',
      fullName: 'Arif Budiman',
      role: 'HEAD',
      status: 'ACTIVE',
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [
            {
              id: 'blk-closed-s2',
              description: '[Token Vault 403] Token akses vault environment staging ditolak 403',
              type: 'APPROVAL',
              severity: 'HIGH',
              impact: 'MILESTONE',
              status: 'CLOSED',
              raisedAt: '2026-11-13T09:18:00.000Z',
              resolvedAt: '2026-11-13T09:55:00.000Z',
              closedAt: '2026-11-13T09:57:00.000Z',
              resolutionNote: 'Permission role staging-reader telah ditambahkan ke IAM policy dev.frontend.',
              ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
              raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
              assignedOwner: { id: 'owner-ab', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
              supportContributions: [
                {
                  id: 'sup-reopen',
                  entryType: 'REPORTER_REOPEN',
                  supporter: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
                  actionTaken: 'Dikembalikan oleh Pelapor (Belum Memadai)',
                  resultNote: 'Token baru masih merespons 403.',
                  createdAt: '2026-11-13T09:37:00.000Z',
                },
                {
                  id: 'sup-res-2',
                  entryType: 'PIC_RESOLUTION',
                  supporter: { id: 'owner-ab', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
                  actionTaken: 'Solusi Diberikan oleh Penanggung Jawab',
                  resultNote: 'Permission role staging-reader telah ditambahkan ke IAM policy dev.frontend.',
                  createdAt: '2026-11-13T09:55:00.000Z',
                },
              ],
            },
            {
              id: 'blk-other-pic-risk',
              description: '[Gateway Staging 504] Menunggu upgrade kuota vendor',
              type: 'INFRA',
              severity: 'CRITICAL',
              impact: 'PRODUCTION',
              status: 'ACCEPTED_RISK',
              raisedAt: '2026-11-13T07:18:00.000Z',
              resolvedAt: '2026-11-13T08:00:00.000Z',
              riskAcceptanceJustification: 'Menunggu approval kuartal depan',
              riskMitigationPlan: 'Gunakan fallback cache',
              ownerNeededType: 'PROJECT_AUTHORITY',
              raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
              assignedOwner: { id: 'owner-bp', fullName: 'Bambang Pratama', email: 'lead.tech@dutamedia.com' },
              supportContributions: [],
            },
            {
              id: 'blk-reopened-stale',
              description: '[CI Runner] Token deploy gagal',
              type: 'TECHNICAL',
              severity: 'HIGH',
              impact: 'MILESTONE',
              status: 'ACKNOWLEDGED',
              raisedAt: '2026-11-13T06:00:00.000Z',
              resolutionNote: 'Solusi lama sebelum dikembalikan',
              riskAcceptanceJustification: 'Justifikasi lama',
              ownerNeededType: 'TECH_LEAD',
              raisedBy: { id: 'emp-1', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
              assignedOwner: { id: 'owner-ab', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
              supportContributions: [],
            },
          ],
        }),
      }),
    );

    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    // Kepemilikan pada kartu daftar: 'Tugas Anda' vs 'PIC: <Nama>'
    const myCard = wrapper.find('[data-testid="ticket-card-blk-closed-s2"]');
    expect(myCard.find('[data-testid="card-owner-badge"]').text()).toBe('Tugas Anda');
    expect(myCard.find('[data-testid="card-support-count"]').exists()).toBe(false);

    const otherCard = wrapper.find('[data-testid="ticket-card-blk-other-pic-risk"]');
    expect(otherCard.find('[data-testid="card-owner-badge"]').text()).toBe('PIC: Bambang Pratama');

    // Detail panel tiket pertama: 4 entri riwayat lengkap (solusi awal + reopen + resolusi kedua + penutupan disintesis)
    expect(wrapper.find('[data-testid="detail-owner-badge"]').text()).toBe('Tugas Anda');
    expect(wrapper.text()).toContain('Riwayat Penanganan & Kontribusi (4)');

    const initialResItem = wrapper.find('[data-testid="history-item-synthetic-pre-reopen-blk-closed-s2-0"]');
    expect(initialResItem.exists()).toBe(true);
    expect(initialResItem.classes()).toContain('variant-resolution');
    expect(initialResItem.text()).toContain('Solusi Diberikan');
    expect(initialResItem.text()).toContain('Catatan Solusi:');
    expect(initialResItem.text()).toContain('Solusi awal telah diberikan oleh penanggung jawab sebelum tiket dikembalikan oleh pelapor.');

    const resItem = wrapper.find('[data-testid="history-item-sup-res-2"]');
    expect(resItem.classes()).toContain('variant-resolution');
    expect(resItem.text()).toContain('Solusi Diberikan');
    expect(resItem.text()).toContain('Catatan Solusi:');
    expect(resItem.text()).toContain('Permission role staging-reader');

    const closeItem = wrapper.find('[data-testid="history-item-synthetic-close-blk-closed-s2"]');
    expect(closeItem.classes()).toContain('variant-closed');
    expect(closeItem.text()).toContain('Dikonfirmasi & Ditutup Pelapor');
    expect(closeItem.text()).toContain('Status Konfirmasi:');

    // Klik tiket kedua (milik PIC lain dengan keputusan Risiko Diterima)
    await otherCard.trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="detail-owner-badge"]').exists()).toBe(false);
    expect(wrapper.find('.detail-actions').text()).not.toContain('Beri Bantuan');
    expect(wrapper.find('.detail-actions').text()).not.toContain('Selesaikan');
    expect(wrapper.find('.detail-actions').text()).not.toContain('Lanjut dengan Mitigasi');
    const riskItem = wrapper.find('[data-testid="history-item-synthetic-risk-blk-other-pic-risk"]');
    expect(riskItem.classes()).toContain('variant-risk');
    expect(riskItem.text()).toContain('Lanjut dengan Mitigasi');
    expect(riskItem.text()).toContain('Alasan Lanjut dengan Mitigasi:');
    expect(riskItem.text()).toContain('Menunggu approval kuartal depan');
    expect(riskItem.text()).toContain('Rencana Mitigasi:');
    expect(riskItem.text()).toContain('Gunakan fallback cache');

    // Klik tiket ACKNOWLEDGED yang masih menyimpan snapshot lama: .resolution-box & .accepted-risk-box tidak boleh tampil
    const staleAckCard = wrapper.find('[data-testid="ticket-card-blk-reopened-stale"]');
    await staleAckCard.trigger('click');
    await flushPromises();
    expect(wrapper.find('.resolution-box').exists()).toBe(false);
    expect(wrapper.find('.accepted-risk-box').exists()).toBe(false);

    vi.unstubAllGlobals();
  });

  it('enforces persona action permissions across Assigned PIC, Peer Viewer (including on OPEN), and Reporter (DEC-015)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [
            {
              id: 'blk-open-auth',
              description: '[Timeout Staging] Endpoint lambat merespons',
              type: 'INFRA',
              severity: 'HIGH',
              impact: 'MILESTONE',
              status: 'OPEN',
              raisedAt: '2026-11-16T02:00:00.000Z',
              targetResolutionAt: '2026-11-16T06:00:00.000Z',
              ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
              raisedBy: { id: 'u1', fullName: 'Alice Dev', email: 'alice@dutamedia.com' },
              assignedOwner: { id: 'u2', fullName: 'Bob Lead', email: 'bob@dutamedia.com' },
              supportContributions: [],
            },
            {
              id: 'blk-ack-auth',
              description: '[Vault 403] Token gagal otorisasi',
              type: 'APPROVAL',
              severity: 'CRITICAL',
              impact: 'PRODUCTION',
              status: 'ACKNOWLEDGED',
              raisedAt: '2026-11-16T01:00:00.000Z',
              targetResolutionAt: '2026-11-16T03:00:00.000Z',
              ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
              raisedBy: { id: 'u1', fullName: 'Alice Dev', email: 'alice@dutamedia.com' },
              assignedOwner: { id: 'u2', fullName: 'Bob Lead', email: 'bob@dutamedia.com' },
              supportContributions: [],
            },
          ],
        }),
      }),
    );

    const authStore = useAuthStore();

    // 1. Persona PIC yang ditunjuk (u2):
    // OPEN -> hanya Terima & Tangani; ACKNOWLEDGED -> Beri Bantuan, Terima Risiko, Selesaikan
    authStore.user = {
      id: 'u2',
      email: 'bob@dutamedia.com',
      fullName: 'Bob Lead',
      role: 'SUPERVISOR',
      status: 'ACTIVE',
    };
    const picWrapper = mount(BlockerQueueView, { global: { plugins: [router] } });
    await flushPromises();

    expect(picWrapper.find('.detail-actions').text()).toContain('Terima & Tangani');
    expect(picWrapper.find('.detail-actions').text()).not.toContain('Beri Bantuan');
    expect(picWrapper.find('.detail-actions').text()).not.toContain('Terima Risiko');
    expect(picWrapper.find('.detail-actions').text()).not.toContain('Selesaikan');
    expect(picWrapper.find('.no-support').text()).not.toContain('peer-support');
    expect(picWrapper.find('.no-support').text()).not.toContain('Klik "Beri Bantuan"');

    await picWrapper.find('[data-testid="ticket-card-blk-ack-auth"]').trigger('click');
    await flushPromises();
    expect(picWrapper.find('.detail-actions').text()).toContain('Beri Bantuan');
    expect(picWrapper.find('.detail-actions').text()).toContain('Lanjut dengan Mitigasi');
    expect(picWrapper.find('.detail-actions').text()).toContain('Selesaikan');
    expect(picWrapper.find('.no-support').text()).toContain('Klik "Beri Bantuan"');

    // 2. Persona Rekan / Pemantau Lain (u3, bukan PIC & bukan Pelapor):
    // Tidak boleh melihat Terima & Tangani, Terima Risiko, Selesaikan; BOLEH melihat Beri Bantuan baik di OPEN maupun ACKNOWLEDGED
    authStore.user = {
      id: 'u3',
      email: 'charlie@dutamedia.com',
      fullName: 'Charlie Head',
      role: 'HEAD',
      status: 'ACTIVE',
    };
    const peerWrapper = mount(BlockerQueueView, { global: { plugins: [router] } });
    await flushPromises();

    expect(peerWrapper.find('.detail-actions').text()).not.toContain('Terima & Tangani');
    expect(peerWrapper.find('.detail-actions').text()).toContain('Beri Bantuan');
    expect(peerWrapper.find('.detail-actions').text()).not.toContain('Terima Risiko');
    expect(peerWrapper.find('.detail-actions').text()).not.toContain('Selesaikan');

    // Modal Beri Bantuan bagi pihak non-PIC berjudul bersih tanpa "(Peer Support)" dan tanpa menyinggung tombol Selesaikan
    expect(peerWrapper.find('.no-support').text()).toContain('Klik "Beri Bantuan"');
    expect(peerWrapper.find('.no-support').text()).not.toContain('peer-support');
    const peerSupportBtn = peerWrapper.findAll('button').find((b) => b.text().includes('Beri Bantuan'));
    expect(peerSupportBtn).toBeDefined();
    await peerSupportBtn!.trigger('click');
    const peerModalText = peerWrapper.find('.modal-card').text();
    expect(peerModalText).toContain('Salurkan Kontribusi Bantuan');
    expect(peerModalText).not.toContain('Peer Support');
    expect(peerModalText).toContain('bantuan konkret lintas tim / rekan kerja');
    expect(peerModalText).not.toContain('gunakan tombol Selesaikan');
    await peerWrapper.find('.modal-card .btn-secondary').trigger('click');

    await peerWrapper.find('[data-testid="ticket-card-blk-ack-auth"]').trigger('click');
    await flushPromises();
    expect(peerWrapper.find('.detail-actions').text()).not.toContain('Terima & Tangani');
    expect(peerWrapper.find('.detail-actions').text()).toContain('Beri Bantuan');
    expect(peerWrapper.find('.detail-actions').text()).not.toContain('Terima Risiko');
    expect(peerWrapper.find('.detail-actions').text()).not.toContain('Selesaikan');

    // 3. Persona Pelapor (u1, jika memiliki akses ke /blockers):
    // Hanya melihat Edit Tiket & Hapus Tiket saat aktif, tidak pernah melihat Terima & Tangani, Beri Bantuan, Terima Risiko, atau Selesaikan
    authStore.user = {
      id: 'u1',
      email: 'alice@dutamedia.com',
      fullName: 'Alice Dev',
      role: 'PROJECT_MANAGER',
      status: 'ACTIVE',
    };
    const reporterWrapper = mount(BlockerQueueView, { global: { plugins: [router] } });
    await flushPromises();

    expect(reporterWrapper.find('.detail-actions').text()).not.toContain('Terima & Tangani');
    expect(reporterWrapper.find('.detail-actions').text()).not.toContain('Beri Bantuan');
    expect(reporterWrapper.find('.detail-actions').text()).not.toContain('Terima Risiko');
    expect(reporterWrapper.find('.detail-actions').text()).not.toContain('Selesaikan');
    expect(reporterWrapper.find('[data-testid="queue-edit-ticket"]').exists()).toBe(true);
    expect(reporterWrapper.find('[data-testid="queue-delete-ticket"]').exists()).toBe(true);

    vi.unstubAllGlobals();
  });

  it('removes rigid category type-pill from queue cards & detail header and displays full Kategori & multi-Dampak details', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [
            {
              id: 'blk-full-tax-1',
              description: '[Menunggu Review QA Delivery] Fitur navigasi siap diuji',
              type: 'CROSS_TEAM',
              waitingForFunction: 'Delivery',
              severity: 'HIGH',
              impact: 'TASK',
              impacts: ['TASK', 'PROJECT'],
              status: 'OPEN',
              raisedAt: '2026-11-18T08:00:00.000Z',
              targetResolutionAt: '2026-11-18T12:00:00.000Z',
              ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
              raisedBy: { id: 'u1', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
              assignedOwner: { id: 'u-dharma', fullName: 'Dharma Putra', email: 'head.delivery@dutamedia.com' },
              supportContributions: [],
            },
          ],
        }),
      }),
    );

    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    // Badge singkatan kaku .type-pill tidak lagi muncul di kartu kiri maupun header detail
    expect(wrapper.find('.ticket-card .type-pill').exists()).toBe(false);
    expect(wrapper.find('.detail-head .type-pill').exists()).toBe(false);

    // Bagian detail menampilkan kategori, divisi tunggu, dan multi-dampak lengkap
    const taxDetail = wrapper.find('[data-testid="detail-taxonomy-section"]');
    expect(taxDetail.exists()).toBe(true);
    expect(taxDetail.text()).toContain('Menunggu Tim / Rekan Lain');
    expect(taxDetail.text()).toContain('Divisi Delivery (Proyek, Produk & QA)');
    expect(taxDetail.text()).toContain('Tugas Pribadi');
    expect(taxDetail.text()).toContain('Jadwal Proyek Lintas Tim');

    vi.unstubAllGlobals();
  });

  it('displays persistent inline validation error directly inside Support & Resolve modals (Skenario 1 fix)', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'u-pic',
      email: 'head.eng@dutamedia.com',
      fullName: 'Arif Budiman',
      role: 'HEAD',
      function: 'Engineering',
    } as any;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [
            {
              id: 'blk-modal-err-1',
              description: '[Error 500 API] Transaksi gagal saat submit',
              type: 'APPROVAL',
              severity: 'HIGH',
              impact: 'MILESTONE',
              impacts: ['MILESTONE', 'TEAM'],
              status: 'ACKNOWLEDGED',
              raisedAt: '2026-11-18T08:00:00.000Z',
              targetResolutionAt: '2026-11-18T12:00:00.000Z',
              ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
              raisedBy: { id: 'u1', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
              assignedOwner: { id: 'u-pic', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
              supportContributions: [],
            },
          ],
        }),
      }),
    );

    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    // 1. Uji modal Beri Bantuan (< 5 karakter)
    const supportBtn = wrapper.findAll('button').find((b) => b.text().includes('Beri Bantuan'));
    await supportBtn!.trigger('click');
    await wrapper.find('#supportAction').setValue('Cek');
    const saveSupportBtn = wrapper.findAll('button').find((b) => b.text().includes('Simpan Kontribusi'));
    await saveSupportBtn!.trigger('click');
    expect(wrapper.find('[data-testid="modal-inline-error"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="modal-inline-error"]').text()).toContain('Tindakan bantuan minimal 5 karakter.');

    // Mengetik ulang menghapus error inline
    await wrapper.find('#supportAction').setValue('Perbaikan query transaksi');
    expect(wrapper.find('[data-testid="modal-inline-error"]').exists()).toBe(false);

    // Tutup modal bantuan, buka modal Selesaikan (< 10 karakter)
    const cancelBtn = wrapper.findAll('.modal-foot button').find((b) => b.text().includes('Batal'));
    await cancelBtn!.trigger('click');

    const resolveBtn = wrapper.findAll('button').find((b) => b.text().includes('Selesaikan'));
    await resolveBtn!.trigger('click');
    await wrapper.find('#resolutionNote').setValue('Sudah ok');
    const submitResolveBtn = wrapper.findAll('button').find((b) => b.text().includes('Kirim Solusi'));
    await submitResolveBtn!.trigger('click');
    expect(wrapper.find('[data-testid="modal-inline-error"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="modal-inline-error"]').text()).toContain('Catatan resolusi wajib diisi minimal 10 karakter.');

    vi.unstubAllGlobals();
  });

  it('synchronizes right detail panel when category typeFilter changes to empty or matching category (Audit #9)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [
            {
              id: 'blk-tech-1',
              description: '[Bug API] Error query laporan',
              type: 'TECHNICAL',
              severity: 'HIGH',
              impact: 'TASK',
              impacts: ['TASK'],
              status: 'OPEN',
              raisedAt: '2026-11-22T02:00:00.000Z',
              ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
              raisedBy: { id: 'u1', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
              assignedOwner: { id: 'u-lead', fullName: 'Bambang Pratama', email: 'lead.tech@dutamedia.com' },
              supportContributions: [],
            },
            {
              id: 'blk-net-2',
              description: '[WiFi Lantai 2] Koneksi putus-putus',
              type: 'NETWORK',
              severity: 'MEDIUM',
              impact: 'COMPANY_OPS',
              impacts: ['COMPANY_OPS'],
              status: 'OPEN',
              raisedAt: '2026-11-22T01:00:00.000Z',
              ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
              raisedBy: { id: 'u2', fullName: 'Siti Rahma', email: 'qa@dutamedia.com' },
              assignedOwner: { id: 'u-net', fullName: 'Raka Ops', email: 'network.infra@dutamedia.com' },
              supportContributions: [],
            },
          ],
        }),
      }),
    );

    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    // Awalnya tiket pertama (TECHNICAL) terpilih di panel kanan
    expect(wrapper.find('[data-testid="ticket-detail-panel"]').text()).toContain('Error query laporan');

    // Ganti filter kategori ke LEGAL (0 tiket cocok) -> panel kanan kosong, tidak memajang tiket TECHNICAL lagi
    await wrapper.find('[data-testid="type-filter-select"]').setValue('LEGAL');
    await flushPromises();
    expect(wrapper.find('[data-testid="detail-empty-state"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="ticket-detail-panel"]').text()).not.toContain('Error query laporan');

    // Ganti ke NETWORK -> otomatis memilih tiket pertama kategori NETWORK
    await wrapper.find('[data-testid="type-filter-select"]').setValue('NETWORK');
    await flushPromises();
    expect(wrapper.find('[data-testid="detail-empty-state"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="ticket-detail-panel"]').text()).toContain('Koneksi putus-putus');

    vi.unstubAllGlobals();
  });

  it('pre-selects the ticket matching route query ticketId when opened from Aging Radar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [
            {
              id: 'blk-newest',
              description: '[Bug API] Error terbaru',
              type: 'TECHNICAL',
              severity: 'HIGH',
              impact: 'TASK',
              impacts: ['TASK'],
              status: 'OPEN',
              raisedAt: '2026-11-22T02:00:00.000Z',
              ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
              raisedBy: { id: 'u1', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
              assignedOwner: { id: 'u-lead', fullName: 'Bambang Pratama', email: 'lead.tech@dutamedia.com' },
              supportContributions: [],
            },
            {
              id: 'blk-target',
              description: '[WiFi Lantai 2] Target tiket dari Aging Radar',
              type: 'NETWORK',
              severity: 'CRITICAL',
              impact: 'COMPANY_OPS',
              impacts: ['COMPANY_OPS'],
              status: 'OPEN',
              raisedAt: '2026-11-22T01:00:00.000Z',
              ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
              raisedBy: { id: 'u2', fullName: 'Siti Rahma', email: 'qa@dutamedia.com' },
              assignedOwner: { id: 'u-net', fullName: 'Raka Ops', email: 'network.infra@dutamedia.com' },
              supportContributions: [],
            },
          ],
        }),
      }),
    );

    await router.push('/blockers?ticketId=blk-target');
    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="ticket-detail-panel"]').text()).toContain(
      'Target tiket dari Aging Radar',
    );
    expect(wrapper.find('[data-testid="ticket-detail-panel"]').text()).not.toContain(
      'Error terbaru',
    );

    vi.unstubAllGlobals();
  });

  it('pre-selects project filter from ?projectCode= query param, filters queue by project/non-project, and supports resetting empty project filter', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [
            {
              id: 'blk-wp',
              description: '[WP-CORE CI] Runner OOM saat minify',
              type: 'INFRA',
              severity: 'CRITICAL',
              impact: 'MILESTONE',
              impacts: ['MILESTONE'],
              status: 'OPEN',
              raisedAt: '2026-11-29T01:00:00.000Z',
              ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
              projectCodeReference: 'WP-CORE',
              raisedBy: { id: 'u1', fullName: 'Aditya Nugroho', email: 'dev.frontend@dutamedia.com' },
              assignedOwner: { id: 'u-ops', fullName: 'Reza Mahendra', email: 'network.infra@dutamedia.com' },
              supportContributions: [],
            },
            {
              id: 'blk-portal',
              description: '[Portal Auth] Callback SSO lambat',
              type: 'TECHNICAL',
              severity: 'HIGH',
              impact: 'CLIENT',
              impacts: ['CLIENT'],
              status: 'OPEN',
              raisedAt: '2026-11-29T00:50:00.000Z',
              ownerNeededType: 'PROJECT_AUTHORITY',
              projectCodeReference: 'PRJ-PORTAL',
              raisedBy: { id: 'u2', fullName: 'Siti Rahma', email: 'dev.backend@dutamedia.com' },
              assignedOwner: { id: 'u-pm', fullName: 'Dimas Prakoso', email: 'pm@dutamedia.com' },
              supportContributions: [],
            },
            {
              id: 'blk-ops',
              description: '[AC Ruang Rapat] Suhu panas',
              type: 'OFFICE_FACILITY',
              severity: 'MEDIUM',
              impact: 'COMPANY_OPS',
              impacts: ['COMPANY_OPS'],
              status: 'OPEN',
              raisedAt: '2026-11-29T00:40:00.000Z',
              ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
              raisedBy: { id: 'u3', fullName: 'Nadia Kusuma', email: 'qa@dutamedia.com' },
              assignedOwner: { id: 'u-ga', fullName: 'Tim GA', email: 'ga@dutamedia.com' },
              supportContributions: [],
            },
          ],
        }),
      }),
    );

    await router.push('/blockers?projectCode=WP-CORE');
    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    const projectSelect = wrapper.find('[data-testid="project-filter-select"]');
    expect((projectSelect.element as HTMLSelectElement).value).toBe('WP-CORE');
    expect(wrapper.findAll('.ticket-card')).toHaveLength(1);
    expect(wrapper.find('[data-testid="ticket-list-panel"]').text()).toContain('WP-CORE CI');
    expect(wrapper.find('[data-testid="ticket-detail-panel"]').text()).toContain('WP-CORE CI');

    await projectSelect.setValue('PRJ-PORTAL');
    expect(wrapper.findAll('.ticket-card')).toHaveLength(1);
    expect(wrapper.find('[data-testid="ticket-list-panel"]').text()).toContain('Portal Auth');

    await projectSelect.setValue('NONE');
    expect(wrapper.findAll('.ticket-card')).toHaveLength(1);
    expect(wrapper.find('[data-testid="ticket-list-panel"]').text()).toContain('AC Ruang Rapat');

    await projectSelect.setValue('ALL');
    expect(wrapper.findAll('.ticket-card')).toHaveLength(3);

    // Navigating with unknown/empty project code keeps option selected and shows reset button
    await router.push('/blockers?projectCode=PRJ-EMPTY');
    await flushPromises();
    expect((projectSelect.element as HTMLSelectElement).value).toBe('PRJ-EMPTY');
    expect(wrapper.findAll('.ticket-card')).toHaveLength(0);
    const resetBtn = wrapper.find('[data-testid="reset-queue-filter-btn"]');
    expect(resetBtn.exists()).toBe(true);

    await resetBtn.trigger('click');
    expect((projectSelect.element as HTMLSelectElement).value).toBe('ALL');
    expect(wrapper.findAll('.ticket-card')).toHaveLength(3);

    vi.unstubAllGlobals();
  });

  it('displays SLA clock mode chips (Jam Kerja + Jeda Luar Jam Kantor / Darurat 24/7) and submits mode override via modal (Gelombang 3)', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'u-head',
      email: 'head.eng@dutamedia.com',
      fullName: 'Arif Budiman',
      role: 'HEAD',
      status: 'ACTIVE',
    } as any;

    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL, opts?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes('/sla-mode') && opts?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: { id: 'blk-sla-1', slaClockMode: 'EMERGENCY_24_7' },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [
            {
              id: 'blk-sla-1',
              description: '[Timeout Server Staging] Butuh pengecekan segera',
              type: 'INFRA',
              severity: 'CRITICAL',
              impact: 'PRODUCTION',
              impacts: ['PRODUCTION'],
              status: 'OPEN',
              slaClockMode: 'BUSINESS_HOURS',
              raisedAt: '2026-11-27T09:30:00.000Z',
              targetResolutionAt: '2026-11-30T03:30:00.000Z',
              ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
              slaMetrics: {
                slaClockMode: 'BUSINESS_HOURS',
                isOutsideOperatingHours: true,
                operatingHoursLabel: '09:00–17:00 WIB',
                isPaused: false,
                isBreached: false,
                isPauseOverdue: false,
                activeElapsedSeconds: 1800,
                activeElapsedHours: 1,
                totalPausedSeconds: 0,
                currentPauseSessionSeconds: 0,
                effectiveTargetResolutionAt: '2026-11-30T03:30:00.000Z',
              },
              raisedBy: { id: 'u1', fullName: 'Aditya', email: 'dev@dutamedia.com' },
              assignedOwner: { id: 'u-head', fullName: 'Arif Budiman', email: 'head.eng@dutamedia.com' },
              supportContributions: [],
            },
          ],
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    await router.push('/blockers');
    await router.isReady();
    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="sla-mode-badge-business"]').text()).toContain('09:00–17:00 WIB');
    expect(wrapper.find('[data-testid="sla-mode-offhours-badge"]').text()).toContain('Jeda Luar Jam Kantor');

    await wrapper.find('[data-testid="btn-change-sla-mode"]').trigger('click');
    expect(wrapper.find('[data-testid="sla-mode-modal"]').exists()).toBe(true);
    await wrapper.find('[data-testid="sla-mode-reason-input"]').setValue('Layanan produksi klien harus segera pulih malam ini juga.');
    await wrapper.find('[data-testid="confirm-sla-mode-change"]').trigger('click');
    await flushPromises();

    const modeCall = fetchMock.mock.calls.find(([u]) => String(u).includes('/blockers/blk-sla-1/sla-mode'));
    expect(modeCall).toBeTruthy();
    expect(JSON.parse(String(modeCall![1]?.body))).toEqual({
      slaClockMode: 'EMERGENCY_24_7',
      reason: 'Layanan produksi klien harus segera pulih malam ini juga.',
    });

    vi.unstubAllGlobals();
  });

  it('menampilkan tombol Alihkan PIC, modal pengalihan, dan banner persetujuan Terima/Tolak Pengalihan (#4)', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'u-ops',
      email: 'ops@dutamedia.com',
      fullName: 'Reza Ops',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
      hasAssignedBlockers: true,
    } as any;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = input instanceof Request ? input.url : String(input);
        if (url.includes('/v1/organization/users')) {
          return Promise.resolve({
            ok: true,
            headers: new Headers({ 'content-type': 'application/json' }),
            json: async () => ({
              success: true,
              data: [
                { id: 'u-target', fullName: 'Gilang Infra', jobTitle: 'Infra Engineer', employmentStatus: 'PERMANENT' },
              ],
            }),
          });
        }
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: [
              {
                id: 'blk-xfer-pending',
                description: '[VPN Kantor] Gagal tersambung dari luar',
                type: 'NETWORK',
                severity: 'HIGH',
                impact: 'COMPANY_OPS',
                impacts: ['COMPANY_OPS'],
                status: 'IN_PROGRESS',
                raisedAt: '2026-12-22T02:00:00.000Z',
                ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
                raisedBy: { id: 'u-rep', fullName: 'Siti', email: 'siti@dutamedia.com' },
                assignedOwner: { id: 'u-old', fullName: 'Arif', email: 'arif@dutamedia.com' },
                supportContributions: [],
                viewerCanInitiatePicTransfer: true,
                viewerCanDecidePicTransfer: true,
                pendingPicTransfer: {
                  requestId: 'sc-req-1',
                  requestedByUserId: 'u-old',
                  requestedByName: 'Arif',
                  targetUserId: 'u-ops',
                  targetUserName: 'Reza Ops',
                  reason: 'Konfigurasi VPN dikelola oleh tim Ops.',
                  requestedAt: '2026-12-22T03:00:00.000Z',
                },
              },
              {
                id: 'blk-xfer-open',
                description: '[Firewall Staging] Port 8443 belum terbuka',
                type: 'INFRA',
                severity: 'MEDIUM',
                impact: 'TEAM',
                impacts: ['TEAM'],
                status: 'IN_PROGRESS',
                raisedAt: '2026-12-22T01:30:00.000Z',
                ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
                raisedBy: { id: 'u-rep', fullName: 'Siti', email: 'siti@dutamedia.com' },
                assignedOwner: { id: 'u-ops', fullName: 'Reza Ops', email: 'ops@dutamedia.com' },
                supportContributions: [],
                viewerCanInitiatePicTransfer: true,
                viewerCanDecidePicTransfer: false,
                pendingPicTransfer: null,
              },
            ],
          }),
        });
      }),
    );

    await router.push('/blockers');
    await router.isReady();
    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    // Tiket pertama memiliki usulan pending -> banner tampil & tombol Alihkan PIC disembunyikan
    expect(wrapper.find('[data-testid="pending-pic-transfer-banner"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="btn-accept-pic-transfer"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="btn-reject-pic-transfer"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="btn-transfer-pic"]').exists()).toBe(false);

    // Pindah ke tiket kedua tanpa usulan pending -> tombol Alihkan PIC tampil & membuka modal
    const cards = wrapper.findAll('.ticket-card');
    await cards[1].trigger('click');
    await flushPromises();

    const transferBtn = wrapper.find('[data-testid="btn-transfer-pic"]');
    expect(transferBtn.exists()).toBe(true);
    await transferBtn.trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="transfer-pic-modal"]').exists()).toBe(true);

    vi.unstubAllGlobals();
  });

  it('displays Diminta Membantu badge, mine=invited filter option, Rekan Diundang Membantu section, and copy link / invite helpers actions (Butir 2.3)', async () => {
    const authStore = useAuthStore();
    authStore.user = {
      id: 'u-helper',
      fullName: 'Siti Rahma',
      email: 'siti@dutamedia.com',
      role: 'EMPLOYEE',
    } as any;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (String(url).includes('/blockers/helper-candidates')) {
          return Promise.resolve({
            ok: true,
            headers: new Headers({ 'content-type': 'application/json' }),
            json: async () => ({
              success: true,
              data: [
                { id: 'u-other', fullName: 'Reza Ops', email: 'reza@dutamedia.com', jobTitle: 'Infra', isOnApprovedLeaveToday: false },
              ],
            }),
          });
        }
        return Promise.resolve({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: [
              {
                id: 'blk-inv-1',
                description: '[Bug Cache] Redis key collision pada staging',
                type: 'TECHNICAL',
                severity: 'HIGH',
                impact: 'TASK',
                impacts: ['TASK'],
                status: 'OPEN',
                raisedAt: '2026-12-26T02:00:00.000Z',
                ownerNeededType: 'ORGANIZATIONAL_AUTHORITY',
                raisedBy: { id: 'u-rep', fullName: 'Aditya', email: 'aditya@dutamedia.com' },
                assignedOwner: { id: 'u-pic', fullName: 'Bambang', email: 'bambang@dutamedia.com' },
                invitedHelpers: [
                  { userId: 'u-helper', fullName: 'Siti Rahma', invitedByName: 'Aditya' },
                ],
                isViewerInvitedHelper: true,
                viewerCanInviteHelpers: true,
                supportContributions: [
                  {
                    id: 'sc-help-1',
                    entryType: 'HELP_INVITED',
                    supporter: { id: 'u-rep', fullName: 'Aditya', email: 'aditya@dutamedia.com' },
                    actionTaken: '[HELP_INVITED:u-helper:Siti Rahma] Diundang membantu oleh Aditya',
                    resultNote: 'Mohon bantu cek konfigurasi key Redis.',
                    createdAt: '2026-12-26T02:01:00.000Z',
                  },
                ],
              },
            ],
          }),
        });
      }),
    );

    await router.push('/blockers');
    await router.isReady();
    const wrapper = mount(BlockerQueueView, {
      global: { plugins: [router] },
    });
    await flushPromises();

    // Filter kepemilikan memuat opsi Diminta Membantu
    const mineOptions = wrapper
      .find('[data-testid="mine-filter-select"]')
      .findAll('option')
      .map((o) => o.text());
    expect(mineOptions).toContain('Diminta Membantu');

    // Badge Diminta Membantu muncul pada kartu kiri
    expect(wrapper.find('[data-testid="card-invited-helper-badge"]').text()).toContain('Diminta Membantu');

    // Panel detail menampilkan daftar rekan diundang, tombol Salin Tautan Tiket, dan tombol Undang Rekan Bantu (masing-masing tepat 1, tidak duplikat)
    expect(wrapper.find('[data-testid="detail-invited-helpers-section"]').text()).toContain('Siti Rahma');
    expect(wrapper.findAll('[data-testid="btn-copy-ticket-link"]')).toHaveLength(1);
    expect(wrapper.findAll('[data-testid="btn-invite-helpers"]')).toHaveLength(1);

    // Riwayat HELP_INVITED tidak menampilkan tombol konfirmasi bantuan pelapor
    expect(wrapper.find('[data-testid="support-response-panel-sc-help-1"]').exists()).toBe(false);

    // Klik Undang Rekan Bantu membuka modal
    await wrapper.find('[data-testid="btn-invite-helpers"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="queue-invite-helpers-modal"]').exists()).toBe(true);

    vi.unstubAllGlobals();
  });
});
