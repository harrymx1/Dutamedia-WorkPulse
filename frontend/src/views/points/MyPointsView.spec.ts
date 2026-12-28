import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import MyPointsView from './MyPointsView.vue';

const apiClientMock = vi.fn();

vi.mock('../../api/client', () => ({
  apiClient: (...args: any[]) => apiClientMock(...args),
}));

describe('MyPointsView.vue (Fase 3.5 — Rapor Poin Saya)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    apiClientMock.mockReset();
  });

  it('merender 3 kartu rapor, kotak Menunggu Persetujuan Atasan, transparansi target, dan mengirim klarifikasi serta banding lanjutan', async () => {
    apiClientMock.mockImplementation(async (url: string, opts?: any) => {
      if (url.startsWith('/points/me?')) {
        return {
          data: {
            periodMonth: '2026-12',
            isClosed: false,
            lockedAt: null,
            isTrialPeriod: true,
            disputeWindowWorkdays: 2,
            summary: {
              grossPositivePoints: 538,
              totalPenaltyPoints: 10,
              penaltyCount: 1,
              netPoints: 528,
              monthlyTargetPoints: 500,
              isExempt: false,
              achievementPercent: 105.6,
              performanceCategory: 'Baik',
            },
            targetDetails: {
              targetTierSummary: 'Staf / Senior / Spesialis',
              totalCalendarWorkdaysInMonth: 22,
              holidayCountInMonth: 2,
              leaveDaysCount: 0,
              exemptionDaysCount: 0,
              activeWorkdays: 20,
            },
            pendingApproval: {
              pendingManagerCount: 2,
              pendingManagerPotentialPoints: 25,
              pendingDirectorCount: 0,
            },
            breakdown: {
              dailyOutput: 450,
              overtimeAndHoliday: 20,
              blockerAndSupport: 30,
              discipline: 38,
              manualAndReversal: 0,
              penalties: -10,
            },
            transactions: [
              {
                id: 'le-pen-1',
                workDate: '2026-12-16',
                periodMonth: '2026-12',
                sourceType: 'PENALTY_NOSUB',
                pointsDelta: -10,
                status: 'APPROVED',
                projectCode: null,
                reasonCategory: 'NO_SUBMISSION_FULL_DAY',
                reasonNote: 'Tidak mengisi laporan seharian.',
                objectContextLabel: 'Pengurangan Kepatuhan Harian',
                actorName: null,
                approvedByName: null,
                approvedAt: '2026-12-17T00:15:00+07:00',
                createdAt: '2026-12-17T00:15:00+07:00',
                canDispute: true,
                canEscalate: false,
                disputeWindowWorkdays: 2,
                existingDispute: null,
              },
              {
                id: 'le-pen-2',
                workDate: '2026-12-15',
                periodMonth: '2026-12',
                sourceType: 'PENALTY_CARRYOVER',
                pointsDelta: -5,
                status: 'APPROVED',
                projectCode: null,
                reasonCategory: 'CARRYOVER_WITHOUT_BLOCKER',
                reasonNote: 'Carry-over tanpa blocker.',
                actorName: null,
                approvedByName: null,
                approvedAt: '2026-12-15T10:00:00Z',
                createdAt: '2026-12-15T10:00:00Z',
                canDispute: false,
                canEscalate: true,
                disputeWindowWorkdays: 2,
                existingDispute: {
                  id: 'disp-rej-1',
                  status: 'RESOLVED_REJECTED',
                  disputeReason: 'Terkendala server staging',
                  reviewerNote: 'Tidak ada tiket blocker dibuat',
                  escalationReason: null,
                  escalationResolutionNote: null,
                  pointsAdjustmentDelta: 0,
                },
              },
            ],
            myDisputes: [
              {
                id: 'disp-rej-1',
                ledgerEntryId: 'le-pen-2',
                workDate: '2026-12-15',
                periodMonth: '2026-12',
                status: 'RESOLVED_REJECTED',
                disputeReason: 'Terkendala server staging',
                evidenceUrl: null,
                assignedReviewerName: 'Raka Pratama',
                reviewerNote: 'Tidak ada tiket blocker dibuat',
                reviewedAt: '2026-12-16T08:00:00Z',
                escalatedToName: null,
                escalationReason: null,
                escalationResolutionNote: null,
                escalationResolvedByName: null,
                pointsAdjustmentDelta: 0,
                createdAt: '2026-12-16T07:00:00Z',
                canEscalate: true,
              },
            ],
          },
        };
      }
      if (url === '/points/me/disputes' && opts?.method === 'POST') {
        return { data: { message: 'Pengajuan klarifikasi berhasil dikirim.' } };
      }
      if (url === '/points/me/disputes/disp-rej-1/escalate' && opts?.method === 'POST') {
        return { data: { message: 'Banding lanjutan berhasil diteruskan.' } };
      }
      return { data: {} };
    });

    const wrapper = mount(MyPointsView, {
      global: {
        stubs: {
          TopBar: true,
          ToastPopup: true,
        },
      },
    });
    await flushPromises();

    // Verifikasi 3 kartu angka utama, banner Masa Uji Coba, & kotak Menunggu Persetujuan Atasan
    expect(wrapper.find('[data-testid="trial-period-banner"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="trial-period-banner"]').text()).toContain('Masa Uji Coba 1 Bulan Sedang Aktif');
    expect(wrapper.find('[data-testid="gross-positive-points"]').text()).toBe('+538');
    expect(wrapper.find('[data-testid="total-penalty-points"]').text()).toBe('-10');
    expect(wrapper.find('[data-testid="net-points"]').text()).toBe('528');
    expect(wrapper.find('[data-testid="performance-category-badge"]').text()).toContain('Baik');
    expect(wrapper.find('[data-testid="pending-approval-banner"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="tx-object-context"]').text()).toContain('Pengurangan Kepatuhan Harian');
    expect(wrapper.text()).toContain('Riwayat Catatan Poin');
    expect(wrapper.text().toLowerCase()).not.toContain('transaksi');

    // Ajukan klarifikasi atas le-pen-1
    await wrapper.find('[data-testid="dispute-btn-le-pen-1"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="create-dispute-modal"]').exists()).toBe(true);
    await wrapper
      .find('#dispute-reason-input')
      .setValue('Saya sedang dinas lapangan seharian di kantor klien bersama tim.');
    await wrapper.find('[data-testid="submit-dispute-btn"]').trigger('click');
    await flushPromises();

    const disputeCall = apiClientMock.mock.calls.find((c) => c[0] === '/points/me/disputes');
    expect(disputeCall).toBeDefined();
    expect(JSON.parse(disputeCall![1].body).ledgerEntryId).toBe('le-pen-1');

    // Ajukan banding lanjutan atas disp-rej-1
    await wrapper.find('[data-testid="escalate-btn-disp-rej-1"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="escalate-dispute-modal"]').exists()).toBe(true);
    await wrapper
      .find('#escalate-reason-input')
      .setValue('Mohon ditinjau ulang oleh Head dan HRGA beserta bukti log gangguan.');
    await wrapper.find('[data-testid="submit-escalate-btn"]').trigger('click');
    await flushPromises();

    const escCall = apiClientMock.mock.calls.find(
      (c) => c[0] === '/points/me/disputes/disp-rej-1/escalate',
    );
    expect(escCall).toBeDefined();
  });

  it('Butir 2.12: menampilkan catatan tugas tertahan Blocker beserta jumlah hari kerja terdampak saat blockedTasksCount=3 dan blockedWorkdaysCount=1 tanpa inline style mepet', async () => {
    apiClientMock.mockResolvedValue({
      data: {
        periodMonth: '2026-12',
        isTrialPeriod: false,
        isPeriodClosed: false,
        disputeWindowWorkdays: 2,
        employee: { fullName: 'Aditya', jobTitle: 'Frontend Developer', divisionLabel: 'Engineering' },
        summary: {
          grossPositivePoints: 100,
          totalPenaltyPoints: 0,
          netPoints: 100,
          monthlyTargetPoints: 500,
          achievementPercent: 20,
          performanceCategory: 'Di Bawah Standar',
          isExempt: false,
          pendingReviewCount: 0,
        },
        breakdown: {
          dailyOutput: 100,
          blockerResolution: 0,
          disciplineAndBonus: 0,
          manualAdjustmentPositive: 0,
          penalties: 0,
        },
        pendingSummary: {
          pendingTaskCount: 0,
          pendingEstimatedPoints: 0,
        },
        pendingApproval: {
          pendingManagerCount: 0,
          pendingManagerEstimatedPoints: 0,
          pendingDirectorCount: 0,
        },
        targetDetails: {
          baseWorkdays: 20,
          holidayDays: 0,
          leaveDays: 0,
          exemptionDays: 0,
          activeWorkdays: 20,
          blockedTasksCount: 3,
          blockedWorkdaysCount: 1,
        },
        transactions: [],
        myDisputes: [],
      },
    });

    const wrapper = mount(MyPointsView, {
      global: { stubs: { TopBar: true, ToastPopup: true } },
    });
    await flushPromises();

    const note = wrapper.find('[data-testid="my-points-blocked-tasks-note"]');
    expect(note.exists()).toBe(true);
    expect(note.attributes('style')).toBeUndefined();
    expect(note.text()).toContain(
      '3 tugas tertahan Blocker (1 hari kerja terdampak) bulan ini (bebas pengurangan keterlambatan selama tertahan Blocker aktif).',
    );
    expect(wrapper.find('[data-testid="pending-approval-banner"]').exists()).toBe(false);
  });

  it('tidak menampilkan kotak kuning Menunggu Pemeriksaan Atasan bila pendingManagerCount = 0 walaupun pendingDirectorCount > 0', async () => {
    apiClientMock.mockResolvedValue({
      data: {
        periodMonth: '2026-12',
        isClosed: false,
        lockedAt: null,
        isTrialPeriod: true,
        disputeWindowWorkdays: 2,
        summary: {
          grossPositivePoints: 148,
          totalPenaltyPoints: 5,
          penaltyCount: 1,
          netPoints: 143,
          monthlyTargetPoints: 550,
          isExempt: false,
          achievementPercent: 26,
          performanceCategory: 'Di Bawah Standar',
        },
        targetDetails: {
          targetTierSummary: 'Staf / Senior / Spesialis',
          totalCalendarWorkdaysInMonth: 23,
          holidayCountInMonth: 1,
          leaveDaysCount: 0,
          exemptionDaysCount: 0,
          activeWorkdays: 22,
        },
        pendingApproval: {
          pendingManagerCount: 0,
          pendingManagerPotentialPoints: 0,
          pendingDirectorCount: 1,
        },
        breakdown: {
          dailyOutput: 148,
          overtimeAndHoliday: 0,
          blockerAndSupport: 0,
          discipline: 0,
          manualAndReversal: 0,
          penalties: -5,
        },
        transactions: [],
        myDisputes: [],
      },
    });

    const wrapper = mount(MyPointsView, {
      global: { stubs: { TopBar: true, ToastPopup: true } },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="pending-approval-banner"]').exists()).toBe(false);
  });
});
