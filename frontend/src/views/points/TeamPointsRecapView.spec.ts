import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import TeamPointsRecapView from './TeamPointsRecapView.vue';

const apiClientMock = vi.fn();

vi.mock('../../api/client', () => ({
  apiClient: (...args: any[]) => apiClientMock(...args),
}));

describe('TeamPointsRecapView.vue (Fase 3.6 — Rekap Poin & Beban Kerja Tim)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    apiClientMock.mockReset();
  });

  it('merender tabel rekap alfabetis dengan komposisi bobot, menyimpan penyesuaian manual, dan menjalankan Tutup Buku Akhir Bulan', async () => {
    apiClientMock.mockImplementation(async (url: string, opts?: any) => {
      if (url.startsWith('/points/team-recap?')) {
        return {
          data: {
            periodMonth: '2026-12',
            isPeriodClosed: false,
            lockedAt: null,
            autoClosingDate: '2027-01-05',
            isTrialPeriod: true,
            pendingClosingBlocker: {
              pendingManagerCount: 0,
              pendingDirectorCount: 0,
              totalPending: 0,
            },
            summary: {
              totalEmployees: 2,
              categoryCounts: {
                'Sangat Baik': 1,
                Baik: 1,
                'Perlu Pembinaan': 0,
                'Di Bawah Standar': 0,
                Dikecualikan: 0,
              },
              totalWeightDistribution: { LOW: 4, MEDIUM: 8, HIGH: 5, VERY_HIGH: 2 },
            },
            availableDivisions: [{ value: 'Engineering', label: 'Engineering' }],
            ledProjects: [{ projectCode: 'PRJ-01', projectName: 'Portal Klien' }],
            capabilities: {
              canViewAllDivisions: true,
              canManualAdjust: true,
              maxManualLimit: null,
              canProjectAdjust: true,
              maxProjectLimit: 20,
              canClosePeriod: true,
              canClosePeriodNow: true,
            },
            rows: [
              {
                userId: 'emp-1',
                fullName: 'Adi Pratama',
                email: 'adi@dutamedia.com',
                jobTitle: 'Backend Developer',
                division: 'Engineering',
                divisionLabel: 'Engineering',
                targetTierSummary: 'Staf / Senior / Spesialis',
                activeWorkdays: 20,
                monthlyTargetPoints: 500,
                isExempt: false,
                grossPositivePoints: 540,
                totalPenaltyPoints: 5,
                netPoints: 535,
                achievementPercent: 107,
                performanceCategory: 'Baik',
                weightDistribution: { LOW: 2, MEDIUM: 4, HIGH: 3, VERY_HIGH: 1 },
                pendingReviewCount: 0,
                canAdjustThisUser: true,
              },
              {
                userId: 'emp-2',
                fullName: 'Budi Santoso',
                email: 'budi@dutamedia.com',
                jobTitle: 'Senior Developer',
                division: 'Engineering',
                divisionLabel: 'Engineering',
                targetTierSummary: 'Staf / Senior / Spesialis',
                activeWorkdays: 20,
                monthlyTargetPoints: 500,
                isExempt: false,
                grossPositivePoints: 580,
                totalPenaltyPoints: 0,
                netPoints: 580,
                achievementPercent: 116,
                performanceCategory: 'Sangat Baik',
                weightDistribution: { LOW: 2, MEDIUM: 4, HIGH: 2, VERY_HIGH: 1 },
                pendingReviewCount: 0,
                canAdjustThisUser: true,
              },
            ],
          },
        };
      }
      if (url === '/points/team-recap/adjustments' && opts?.method === 'POST') {
        return { data: { message: 'Penyesuaian poin berhasil dicatat permanen.' } };
      }
      if (url === '/points/team-recap/close-period' && opts?.method === 'POST') {
        return { data: { message: 'Tutup Buku Poin periode 2026-12 berhasil dikunci permanen.' } };
      }
      if (url.startsWith('/points/team-recap/export?')) {
        return {
          data: {
            filename: 'rekap-poin-tim-2026-12.csv',
            mimeType: 'text/csv;charset=utf-8',
            csvContent: 'Nama Karyawan,Divisi\r\nAdi Pratama,Engineering',
          },
        };
      }
      return { data: {} };
    });

    const wrapper = mount(TeamPointsRecapView, {
      global: {
        stubs: {
          TopBar: true,
          ToastPopup: true,
          AccessLink: true,
        },
      },
    });
    await flushPromises();

    // Banner Masa Uji Coba & tabel tampil tanpa peringkat adu skor
    expect(wrapper.find('[data-testid="trial-period-banner"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="team-recap-table"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Adi Pratama');
    expect(wrapper.text()).toContain('Budi Santoso');
    expect(wrapper.text()).not.toContain('Leaderboard');

    // Buka modal Penyesuaian Poin Manual, verifikasi petunjuk batas & simpan
    await wrapper.find('[data-testid="row-adjust-btn-emp-1"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="manual-adjust-modal"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="adj-limit-hint"]').text()).toContain('Direktur');
    await wrapper
      .find('#adj-note-textarea')
      .setValue('Inisiatif dokumentasi standar teknis untuk seluruh tim Engineering.');
    await wrapper.find('[data-testid="submit-manual-adjust-btn"]').trigger('click');
    await flushPromises();

    const adjCall = apiClientMock.mock.calls.find(
      (c) => c[0] === '/points/team-recap/adjustments',
    );
    expect(adjCall).toBeDefined();
    expect(JSON.parse(adjCall![1].body).targetUserId).toBe('emp-1');

    // Ganti filter ke bulan lampau (2025-11) -> tanggal kejadian bawaan modal otomatis hari terakhir bulan tsb (2025-11-30)
    await wrapper.find('[data-testid="recap-month-input"]').setValue('2025-11');
    await wrapper.find('[data-testid="recap-month-input"]').trigger('change');
    await flushPromises();
    await wrapper.find('[data-testid="row-adjust-btn-emp-1"]').trigger('click');
    await flushPromises();
    expect((wrapper.find('#adj-date-input').element as HTMLInputElement).value).toBe('2025-11-30');
    await wrapper.find('[data-testid="manual-adjust-modal"] .icon-close').trigger('click');
    await flushPromises();

    // Buka modal Tutup Buku Akhir Bulan & konfirmasi
    await wrapper.find('[data-testid="open-close-period-btn"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="close-period-modal"]').exists()).toBe(true);
    await wrapper.find('[data-testid="confirm-close-period-btn"]').trigger('click');
    await flushPromises();

    const closeCall = apiClientMock.mock.calls.find(
      (c) => c[0] === '/points/team-recap/close-period',
    );
    expect(closeCall).toBeDefined();
    expect(JSON.parse(closeCall![1].body).periodMonth).toBe('2026-12');
  });

  it('tetap menampilkan tombol + Penyesuaian Poin Manual saat filter pencarian/kategori menghasilkan 0 baris selama adjustableEmployees masih tersedia', async () => {
    apiClientMock.mockResolvedValue({
      data: {
        periodMonth: '2026-12',
        isPeriodClosed: false,
        lockedAt: null,
        isTrialPeriod: true,
        pendingClosingBlocker: { pendingManagerCount: 0, pendingDirectorCount: 0, totalPending: 0 },
        summary: {
          totalEmployees: 0,
          categoryCounts: {
            'Sangat Baik': 0,
            Baik: 0,
            'Perlu Pembinaan': 0,
            'Di Bawah Standar': 0,
            Dikecualikan: 0,
          },
          totalWeightDistribution: { LOW: 0, MEDIUM: 0, HIGH: 0, VERY_HIGH: 0 },
        },
        availableDivisions: [{ value: 'Engineering', label: 'Engineering' }],
        ledProjects: [],
        adjustableEmployees: [
          {
            userId: 'emp-1',
            fullName: 'Adi Pratama',
            jobTitle: 'Backend Developer',
            division: 'Engineering',
            divisionLabel: 'Engineering',
          },
        ],
        capabilities: {
          canViewAllDivisions: false,
          canManualAdjust: true,
          maxManualLimit: 30,
          canProjectAdjust: false,
          maxProjectLimit: 20,
          canClosePeriod: false,
          canClosePeriodNow: false,
        },
        rows: [],
      },
    });

    const wrapper = mount(TeamPointsRecapView, {
      global: { stubs: { TopBar: true, ToastPopup: true, AccessLink: true } },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="open-manual-adjust-btn"]').exists()).toBe(true);
    await wrapper.find('[data-testid="open-manual-adjust-btn"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('#adj-user-select').text()).toContain('Adi Pratama');
  });
});
