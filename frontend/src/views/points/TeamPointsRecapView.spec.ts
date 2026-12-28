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
      if (url.startsWith('/points/team-recap/adjustment-context?')) {
        return {
          data: {
            targetUser: {
              userId: 'emp-1',
              fullName: 'Adi Pratama',
              jobTitle: 'Backend Developer',
              division: 'Engineering',
              divisionLabel: 'Engineering',
            },
            periodMonth: '2026-12',
            isPeriodClosed: false,
            currentOpenPeriodMonth: '2026-12',
            allowedModes: [
              'TASK_WEIGHT_OR_CLAIM_REVISION',
              'TASK_QUALITY_ADJUSTMENT',
              'PERFORMANCE_SCALE_BONUS',
              'PROJECT_CONTRIBUTION',
              'BLOCKER_IMPACT_COMPENSATION',
              'REVERSAL_WRONG_ENTRY',
            ],
            roleMaxSingleBonus: null,
            pmMaxSingleBonus: null,
            monthlyBonusBudget: { usedThisMonth: 0, cap: null, remaining: null },
            basePoints: { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 },
            priorityBonusLowMedium: 5,
            priorityBonusHighVeryHigh: 10,
            overtimeBonusPoints: 5,
            holidayWorkBonusPoints: 5,
            approvedTasks: [
              {
                entityType: 'commitments',
                entityId: 'c-1',
                workDate: '2026-12-17',
                title: 'Integrasi modul pembayaran',
                outcome: 'COMPLETED',
                currentWeight: 'MEDIUM',
                priorityLevel: 'NORMAL',
                hasTimeBonusClaim: false,
                timeBonusType: null,
                timeBonusApprovalStatus: null,
                totalEarnedPointsForTask: 10,
                evidencesCount: 1,
              },
            ],
            hinderingBlockers: [
              {
                blockerId: 'blk-1',
                blockerCode: '#BLK-BLK001',
                title: 'Server Staging Mati',
                severity: 'HIGH',
                status: 'OPEN',
                impactedTasksCount: 2,
                alreadyCompensated: false,
              },
            ],
            reversibleEntries: [
              {
                entryId: 'le-nosub-1',
                workDate: '2026-12-16',
                sourceType: 'PENALTY_NOSUB',
                pointsDelta: -10,
                reasonCategory: 'NO_SUBMISSION_FULL_DAY',
                reasonNote: 'Tidak mengisi laporan seharian',
                projectCode: null,
                alreadyReversed: false,
              },
            ],
            ledProjects: [{ projectCode: 'PRJ-01', projectName: 'Portal Klien' }],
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

  it('Butir 2.12: menampilkan jumlah hari kerja terdampak saat blockedTasksCount=3 dan blockedWorkdaysCount=1', async () => {
    apiClientMock.mockResolvedValue({
      data: {
        periodMonth: '2026-12',
        isTrialPeriod: false,
        isPeriodClosed: false,
        availableDivisions: [{ value: 'Engineering', label: 'Engineering' }],
        availableProjects: [],
        adjustableUsers: [],
        summary: {
          totalEmployees: 1,
          exemptCount: 0,
          avgAchievementPercent: 50,
          totalPositivePoints: 250,
          totalPenaltyPoints: 0,
          categoryCounts: { 'Sangat Baik': 0, Baik: 0, 'Perlu Pembinaan': 0, 'Di Bawah Standar': 1 },
          totalWeightDistribution: { LOW: 1, MEDIUM: 2, HIGH: 1, VERY_HIGH: 0 },
        },
        pendingClosingBlocker: {
          totalPending: 0,
          pendingTasks: 0,
          pendingAlerts: 0,
          pendingDisputes: 0,
        },
        capabilities: {
          canExport: false,
          canManualAdjust: false,
          maxManualLimit: 0,
          canProjectAdjust: false,
          maxProjectLimit: 0,
          canClosePeriod: false,
          canClosePeriodNow: false,
        },
        rows: [
          {
            userId: 'u-blk-1',
            fullName: 'Aditya Nugroho',
            jobTitle: 'Frontend Developer',
            division: 'Engineering',
            divisionLabel: 'Engineering',
            activeWorkdays: 20,
            monthlyTargetPoints: 500,
            targetTierSummary: 'Staf (500)',
            grossPositivePoints: 250,
            totalPenaltyPoints: 0,
            netPoints: 250,
            achievementPercent: 50,
            performanceCategory: 'Di Bawah Standar',
            isExempt: false,
            weightDistribution: { LOW: 1, MEDIUM: 2, HIGH: 1, VERY_HIGH: 0 },
            pendingReviewCount: 0,
            blockedTasksCount: 3,
            blockedWorkdaysCount: 1,
            canAdjustThisUser: false,
          },
        ],
      },
    });

    const wrapper = mount(TeamPointsRecapView, {
      global: { stubs: { TopBar: true, ToastPopup: true, AccessLink: true } },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="recap-blocked-tasks-note"]').text()).toContain(
      '3 tugas tertahan Blocker (1 hari kerja terdampak) bulan ini',
    );
  });

  it('Butir 2.14: modal 4 langkah mendukung Pembatalan Catatan Poin 1:1 untuk HRGA dan Kompensasi Blocker untuk Head', async () => {
    apiClientMock.mockImplementation(async (url: string, opts?: any) => {
      if (url.startsWith('/points/team-recap?')) {
        return {
          data: {
            periodMonth: '2026-12',
            isPeriodClosed: false,
            lockedAt: null,
            isTrialPeriod: false,
            pendingClosingBlocker: { pendingManagerCount: 0, pendingDirectorCount: 0, totalPending: 0 },
            summary: {
              totalEmployees: 1,
              categoryCounts: { 'Sangat Baik': 0, Baik: 1, 'Perlu Pembinaan': 0, 'Di Bawah Standar': 0, Dikecualikan: 0 },
              totalWeightDistribution: { LOW: 0, MEDIUM: 2, HIGH: 1, VERY_HIGH: 0 },
            },
            availableDivisions: [{ value: 'Engineering', label: 'Engineering' }],
            ledProjects: [],
            capabilities: {
              canViewAllDivisions: true,
              canManualAdjust: false,
              maxManualLimit: 30,
              canProjectAdjust: false,
              maxProjectLimit: 20,
              canHrgaReversal: true,
              canClosePeriod: true,
              canClosePeriodNow: false,
            },
            rows: [
              {
                userId: 'emp-1',
                fullName: 'Adi Pratama',
                email: 'adi@dutamedia.com',
                jobTitle: 'Backend Developer',
                division: 'Engineering',
                divisionLabel: 'Engineering',
                targetTierSummary: 'Staf (500)',
                activeWorkdays: 20,
                monthlyTargetPoints: 500,
                isExempt: false,
                grossPositivePoints: 490,
                totalPenaltyPoints: 10,
                netPoints: 480,
                achievementPercent: 96,
                performanceCategory: 'Baik',
                weightDistribution: { LOW: 0, MEDIUM: 2, HIGH: 1, VERY_HIGH: 0 },
                pendingReviewCount: 0,
                canAdjustThisUser: true,
              },
            ],
          },
        };
      }
      if (url.startsWith('/points/team-recap/adjustment-context?')) {
        return {
          data: {
            targetUser: {
              userId: 'emp-1',
              fullName: 'Adi Pratama',
              jobTitle: 'Backend Developer',
              division: 'Engineering',
              divisionLabel: 'Engineering',
            },
            periodMonth: '2026-12',
            isPeriodClosed: false,
            currentOpenPeriodMonth: '2026-12',
            allowedModes: ['REVERSAL_WRONG_ENTRY'],
            roleMaxSingleBonus: 0,
            pmMaxSingleBonus: 0,
            monthlyBonusBudget: { usedThisMonth: 0, cap: 0, remaining: 0 },
            basePoints: { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 },
            priorityBonusLowMedium: 5,
            priorityBonusHighVeryHigh: 10,
            overtimeBonusPoints: 5,
            holidayWorkBonusPoints: 5,
            approvedTasks: [],
            hinderingBlockers: [],
            reversibleEntries: [
              {
                entryId: 'le-nosub-99',
                workDate: '2026-12-16',
                sourceType: 'PENALTY_NOSUB',
                pointsDelta: -10,
                reasonCategory: 'NO_SUBMISSION_FULL_DAY',
                reasonNote: 'Tidak mengisi laporan harian',
                projectCode: null,
                alreadyReversed: false,
              },
            ],
            ledProjects: [],
          },
        };
      }
      if (url === '/points/team-recap/adjustments' && opts?.method === 'POST') {
        return { data: { message: 'Catatan poin berhasil dibatalkan.' } };
      }
      return { data: {} };
    });

    const wrapper = mount(TeamPointsRecapView, {
      global: { stubs: { TopBar: true, ToastPopup: true, AccessLink: true } },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="row-adjust-btn-emp-1"]').text()).toBe('Sesuaikan Poin');
    await wrapper.find('[data-testid="row-adjust-btn-emp-1"]').trigger('click');
    await flushPromises();

    // HRGA hanya melihat mode REVERSAL_WRONG_ENTRY dan pratinjau otomatis +10
    expect(wrapper.find('[data-testid="adj-mode-REVERSAL_WRONG_ENTRY"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="adj-mode-PERFORMANCE_SCALE_BONUS"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="adj-auto-preview"]').text()).toContain('+10 poin');

    await wrapper
      .find('#adj-note-textarea')
      .setValue('Surat dokter resmi telah diverifikasi secara administratif oleh HRGA.');
    await wrapper.find('[data-testid="submit-manual-adjust-btn"]').trigger('click');
    await flushPromises();

    const adjCall = apiClientMock.mock.calls.find(
      (c) => c[0] === '/points/team-recap/adjustments',
    );
    expect(adjCall).toBeDefined();
    const sent = JSON.parse(adjCall![1].body);
    expect(sent.adjustmentMode).toBe('REVERSAL_WRONG_ENTRY');
    expect(sent.targetLedgerEntryId).toBe('le-nosub-99');
  });

  it('menyembunyikan tombol buntu pada banner tertunda bagi Head saat hanya tersisa usulan Direktur, dan mengarahkan Direktur langsung ke tab keputusan Direktur', async () => {
    const buildRecap = (isDirector: boolean) => ({
      periodMonth: '2026-12',
      isPeriodClosed: false,
      lockedAt: null,
      autoClosingDate: '2027-01-05',
      isTrialPeriod: true,
      pendingClosingBlocker: {
        pendingManagerCount: 0,
        pendingDirectorCount: 1,
        totalPending: 1,
      },
      summary: {
        totalEmployees: 1,
        categoryCounts: { 'Sangat Baik': 0, Baik: 1, 'Perlu Pembinaan': 0, 'Di Bawah Standar': 0, Dikecualikan: 0 },
        totalWeightDistribution: { LOW: 0, MEDIUM: 1, HIGH: 0, VERY_HIGH: 0 },
      },
      availableDivisions: [{ value: 'Engineering', label: 'Engineering' }],
      ledProjects: [],
      capabilities: {
        isDirector,
        canReviewDaily: true,
        canViewAllDivisions: isDirector,
        canManualAdjust: true,
        maxManualLimit: isDirector ? null : 30,
        canProjectAdjust: false,
        maxProjectLimit: 20,
        canClosePeriod: isDirector,
        canClosePeriodNow: false,
      },
      rows: [],
    });

    // 1. Head Divisi (bukan Direktur): tidak melihat tombol buntu Buka Pemeriksaan Poin Tim
    apiClientMock.mockResolvedValue({ data: buildRecap(false) });
    const headWrapper = mount(TeamPointsRecapView, {
      global: { stubs: { TopBar: true, ToastPopup: true, AccessLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
    });
    await flushPromises();
    expect(headWrapper.find('[data-testid="pending-closing-warning"]').text()).toContain(
      'Menunggu keputusan Direktur untuk 1 usulan pengurangan berat',
    );
    expect(headWrapper.find('[data-testid="pending-closing-action-link"]').exists()).toBe(false);

    // 2. Direktur: tombol langsung mengarah ke /points/reviews?tab=director
    apiClientMock.mockResolvedValue({ data: buildRecap(true) });
    const dirWrapper = mount(TeamPointsRecapView, {
      global: { stubs: { TopBar: true, ToastPopup: true, AccessLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
    });
    await flushPromises();
    const dirLink = dirWrapper.find('[data-testid="pending-closing-action-link"]');
    expect(dirLink.exists()).toBe(true);
    expect(dirLink.text()).toContain('Buka Keputusan Direktur');
    expect(dirLink.attributes('href')).toBe('/points/reviews?tab=director');
  });

  it('menampilkan baris khusus cakupan proyek PM tanpa target/persen/kategori rapor serta pesan kosong informatif saat belum ada kontributor proyek', async () => {
    // 1. PM dengan 1 kontributor proyek (Bambang melihat Aditya di WP-CORE)
    apiClientMock.mockResolvedValue({
      data: {
        periodMonth: '2026-12',
        isPeriodClosed: false,
        lockedAt: null,
        autoClosingDate: '2027-01-05',
        isTrialPeriod: true,
        pendingClosingBlocker: { pendingManagerCount: 0, pendingDirectorCount: 0, totalPending: 0 },
        summary: {
          totalEmployees: 1,
          projectScopedEmployeesCount: 1,
          categoryCounts: { 'Sangat Baik': 0, Baik: 0, 'Perlu Pembinaan': 0, 'Di Bawah Standar': 0, Dikecualikan: 0 },
          totalWeightDistribution: { LOW: 0, MEDIUM: 2, HIGH: 3, VERY_HIGH: 0 },
        },
        availableDivisions: [{ value: 'Engineering', label: 'Engineering' }],
        ledProjects: [{ projectCode: 'WP-CORE', projectName: 'WorkPulse Platform Core 2026' }],
        adjustableEmployees: [
          {
            userId: 'emp-adit',
            fullName: 'Aditya Nugroho',
            jobTitle: 'Frontend Developer',
            division: 'Engineering',
            divisionLabel: 'Engineering',
            isProjectScopedOnly: true,
            eligibleProjectCodes: ['WP-CORE'],
          },
        ],
        capabilities: {
          isDirector: false,
          canReviewDaily: false,
          canViewAllDivisions: false,
          canManualAdjust: false,
          maxManualLimit: 20,
          canProjectAdjust: true,
          maxProjectLimit: 20,
          canClosePeriod: false,
          canClosePeriodNow: false,
        },
        rows: [
          {
            userId: 'emp-adit',
            fullName: 'Aditya Nugroho',
            email: 'dev.frontend@dutamedia.com',
            jobTitle: 'Frontend Developer',
            division: 'Engineering',
            divisionLabel: 'Engineering',
            isProjectScopedOnly: true,
            scopedProjectCodes: ['WP-CORE'],
            projectTasksCount: 5,
            targetTierSummary: 'Hanya poin proyek WP-CORE',
            activeWorkdays: 0,
            monthlyTargetPoints: 0,
            isExempt: false,
            grossPositivePoints: 85,
            totalPenaltyPoints: 0,
            netPoints: 85,
            achievementPercent: null,
            performanceCategory: 'Cakupan Proyek',
            weightDistribution: { LOW: 0, MEDIUM: 2, HIGH: 3, VERY_HIGH: 0 },
            pendingReviewCount: 0,
            canAdjustThisUser: true,
          },
        ],
      },
    });

    const pmWrapper = mount(TeamPointsRecapView, {
      global: { stubs: { TopBar: true, ToastPopup: true, AccessLink: true } },
    });
    await flushPromises();

    const catCell = pmWrapper.find('[data-testid="project-scope-cat-emp-adit"]');
    expect(catCell.exists()).toBe(true);
    expect(catCell.text()).toContain('Proyek WP-CORE');
    expect(catCell.text()).toContain('5 tugas proyek');
    const headersText = pmWrapper.findAll('th').map((th) => th.text());
    expect(headersText).toContain('Proyek & Jumlah Tugas');
    expect(headersText).toContain('Poin Proyek (+)');
    expect(headersText).not.toContain('Target & Hari Aktif');
    expect(headersText).not.toContain('Pengurangan (-)');
    expect(headersText).not.toContain('Kategori Rapor');
    expect(pmWrapper.find('[data-testid="recap-row-emp-adit"]').text()).not.toContain('%');
    expect(pmWrapper.find('[data-testid="recap-summary-grid"]').text()).toContain(
      'Total Tugas & Poin Proyek',
    );
    expect(pmWrapper.find('[data-testid="recap-summary-grid"]').text()).toContain('+85 poin');

    // 2. PM tanpa kontributor proyek di bulan ini (Dimas di PRJ-PORTAL / PRJ-MOBILE)
    apiClientMock.mockResolvedValue({
      data: {
        periodMonth: '2026-12',
        isPeriodClosed: false,
        lockedAt: null,
        autoClosingDate: '2027-01-05',
        isTrialPeriod: true,
        pendingClosingBlocker: { pendingManagerCount: 0, pendingDirectorCount: 0, totalPending: 0 },
        summary: {
          totalEmployees: 0,
          projectScopedEmployeesCount: 0,
          categoryCounts: { 'Sangat Baik': 0, Baik: 0, 'Perlu Pembinaan': 0, 'Di Bawah Standar': 0, Dikecualikan: 0 },
          totalWeightDistribution: { LOW: 0, MEDIUM: 0, HIGH: 0, VERY_HIGH: 0 },
        },
        availableDivisions: [],
        ledProjects: [
          { projectCode: 'PRJ-PORTAL', projectName: 'Client Portal' },
          { projectCode: 'PRJ-MOBILE', projectName: 'SuperApp Mobile' },
        ],
        adjustableEmployees: [],
        capabilities: {
          isDirector: false,
          canReviewDaily: false,
          canViewAllDivisions: false,
          canManualAdjust: false,
          maxManualLimit: 20,
          canProjectAdjust: true,
          maxProjectLimit: 20,
          canClosePeriod: false,
          canClosePeriodNow: false,
        },
        rows: [],
      },
    });

    const emptyPmWrapper = mount(TeamPointsRecapView, {
      global: { stubs: { TopBar: true, ToastPopup: true, AccessLink: true } },
    });
    await flushPromises();

    expect(emptyPmWrapper.find('[data-testid="team-recap-empty-state"]').text()).toContain(
      'Belum ada anggota proyek yang memiliki tugas tercatat pada proyek yang Anda pimpin di bulan 2026-12',
    );
    expect(emptyPmWrapper.find('[data-testid="open-manual-adjust-btn"]').exists()).toBe(false);
  });
});
