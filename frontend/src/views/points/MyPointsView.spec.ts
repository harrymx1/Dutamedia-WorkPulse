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

  it('menampilkan pemberi/pemeriksa poin di setiap baris riwayat dan tidak menduplikasi badge Proyek yang sama', async () => {
    apiClientMock.mockResolvedValue({
      data: {
        periodMonth: '2026-12',
        isClosed: false,
        lockedAt: null,
        isTrialPeriod: true,
        disputeWindowWorkdays: 2,
        summary: {
          grossPositivePoints: 15,
          totalPenaltyPoints: 55,
          penaltyCount: 2,
          netPoints: -40,
          monthlyTargetPoints: 500,
          isExempt: false,
          achievementPercent: 0,
          performanceCategory: 'Di Bawah Standar',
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
          pendingManagerCount: 0,
          pendingManagerPotentialPoints: 0,
          pendingDirectorCount: 0,
        },
        breakdown: {
          dailyOutput: 10,
          overtimeAndHoliday: 0,
          blockerAndSupport: 0,
          discipline: 0,
          manualAndReversal: 5,
          penalties: -55,
        },
        transactions: [
          {
            id: 'tx-pm',
            workDate: '2026-12-28',
            periodMonth: '2026-12',
            sourceType: 'PROJECT_CONTRIBUTION',
            pointsDelta: 5,
            status: 'APPROVED',
            projectCode: 'WP-CORE',
            reasonCategory: 'PROJECT_DELIVERY_BONUS',
            reasonNote: 'Kontribusi konsisten menyelesaikan komponen utama pada proyek WP-CORE',
            objectContextLabel: 'Proyek WP-CORE',
            actorName: 'Bambang Pratama',
            approvedByName: 'Bambang Pratama',
            approvedAt: '2026-12-28T04:51:00.000Z',
            createdAt: '2026-12-28T04:51:00.000Z',
            canDispute: true,
            canEscalate: false,
            disputeWindowWorkdays: 2,
            existingDispute: null,
          },
          {
            id: 'tx-out',
            workDate: '2026-12-27',
            periodMonth: '2026-12',
            sourceType: 'OUTPUT_BASE',
            pointsDelta: 10,
            status: 'APPROVED',
            projectCode: 'WP-CORE',
            reasonCategory: 'DAILY_OUTPUT',
            reasonNote: 'Bobot tugas ditetapkan Medium (+10 poin).',
            objectContextLabel: 'Komitmen Pagi',
            actorName: 'Aditya Nugroho',
            approvedByName: 'Arif Budiman',
            approvedAt: '2026-12-27T13:03:00.000Z',
            createdAt: '2026-12-27T13:03:00.000Z',
            canDispute: true,
            canEscalate: false,
            disputeWindowWorkdays: 2,
            existingDispute: null,
          },
          {
            id: 'tx-dir50',
            workDate: '2026-12-24',
            periodMonth: '2026-12',
            sourceType: 'PENALTY_INTEGRITY',
            pointsDelta: -50,
            status: 'APPROVED',
            projectCode: 'WP-CORE',
            reasonCategory: 'HIDDEN_RISK_CRITICAL',
            reasonNote: 'Pengurangan berat -50 atas risiko kritis tidak dilaporkan.',
            objectContextLabel: null,
            actorName: 'Arif Budiman',
            approvedByName: 'Hendra Wijaya',
            approvedAt: '2026-12-28T05:00:00.000Z',
            createdAt: '2026-12-24T05:00:00.000Z',
            canDispute: false,
            canEscalate: false,
            disputeWindowWorkdays: 2,
            existingDispute: null,
          },
          {
            id: 'tx-auto',
            workDate: '2026-12-24',
            periodMonth: '2026-12',
            sourceType: 'PENALTY_CARRYOVER',
            pointsDelta: -5,
            status: 'APPROVED',
            projectCode: null,
            reasonCategory: 'CARRYOVER_WITHOUT_BLOCKER',
            reasonNote: 'Tugas berlanjut tanpa Blocker aktif.',
            objectContextLabel: 'Komitmen Pagi',
            actorName: null,
            approvedByName: null,
            approvedAt: '2026-12-24T17:15:00.000Z',
            createdAt: '2026-12-24T17:15:00.000Z',
            canDispute: true,
            canEscalate: false,
            disputeWindowWorkdays: 2,
            existingDispute: null,
          },
        ],
        myDisputes: [],
      },
    });

    const wrapper = mount(MyPointsView, {
      global: { stubs: { TopBar: true, ToastPopup: true } },
    });
    await flushPromises();

    // 1. PM bonus tampil "Diberikan oleh: Bambang Pratama" & badge Proyek WP-CORE tidak dobel
    const pmRow = wrapper.find('[data-testid="tx-row-tx-pm"]');
    expect(pmRow.find('[data-testid="tx-actor-tx-pm"]').text()).toContain('Diberikan oleh:');
    expect(pmRow.find('[data-testid="tx-actor-tx-pm"]').text()).toContain('Bambang Pratama');
    expect(pmRow.find('[data-testid="tx-object-context"]').exists()).toBe(false);

    // 2. Hasil kerja harian menampilkan nama atasan penyetuju (Arif Budiman), bukan nama karyawan sendiri
    const outActor = wrapper.find('[data-testid="tx-actor-tx-out"]').text();
    expect(outActor).toContain('Disetujui oleh:');
    expect(outActor).toContain('Arif Budiman');
    expect(outActor).not.toContain('Aditya Nugroho');

    // 3. Pengurangan -50 menampilkan pengusul dan penetap Direktur
    const dirActor = wrapper.find('[data-testid="tx-actor-tx-dir50"]').text();
    expect(dirActor).toContain('Diusulkan oleh:');
    expect(dirActor).toContain('Arif Budiman');
    expect(dirActor).toContain('Ditetapkan oleh:');
    expect(dirActor).toContain('Hendra Wijaya');

    // 4. Potongan otomatis menampilkan Dihitung otomatis oleh sistem
    expect(wrapper.find('[data-testid="tx-actor-tx-auto"]').text()).toContain(
      'Dihitung otomatis oleh sistem',
    );
  });

  it('menampilkan catatan Dibatalkan dengan angka abu-abu dicoret Tidak dihitung (0), menghilangkan teks dobel [Dibatalkan: ...], dan mengecualikannya dari filter Pengurangan (-)', async () => {
    apiClientMock.mockResolvedValue({
      data: {
        periodMonth: '2026-12',
        isClosed: false,
        lockedAt: null,
        isTrialPeriod: true,
        disputeWindowWorkdays: 2,
        summary: {
          grossPositivePoints: 148,
          totalPenaltyPoints: 0,
          penaltyCount: 0,
          netPoints: 148,
          monthlyTargetPoints: 550,
          isExempt: false,
          achievementPercent: 26.9,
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
          pendingDirectorCount: 0,
        },
        breakdown: {
          dailyOutput: 148,
          overtimeAndHoliday: 0,
          blockerAndSupport: 0,
          discipline: 0,
          manualAndReversal: 0,
          penalties: 0,
        },
        transactions: [
          {
            id: 'le-rev-disp',
            workDate: '2026-12-24',
            periodMonth: '2026-12',
            sourceType: 'PENALTY_CARRYOVER',
            pointsDelta: -5,
            status: 'REVERSED',
            projectCode: 'WP-CORE',
            reasonCategory: 'CARRYOVER_WITHOUT_BLOCKER',
            reasonNote:
              'Tugas berlanjut melampaui batas wajar [Dibatalkan: Klarifikasi diterima: Terverifikasi tertahan kendala jaringan resmi]',
            objectContextLabel: 'Komitmen Pagi',
            actorName: null,
            approvedByName: null,
            approvedAt: null,
            createdAt: '2026-12-26T09:27:00Z',
            canDispute: false,
            canEscalate: false,
            disputeWindowWorkdays: 2,
            existingDispute: {
              id: 'disp-acc-1',
              status: 'RESOLVED_ACCEPTED',
              disputeReason: 'Tertahan kendala WiFi lantai 2',
              reviewerNote: 'Terverifikasi tertahan kendala jaringan resmi',
              escalationReason: null,
              escalationResolutionNote: null,
              pointsAdjustmentDelta: 5,
            },
          },
          {
            id: 'le-rev-hrga',
            workDate: '2026-12-23',
            periodMonth: '2026-12',
            sourceType: 'PENALTY_NOSUB',
            pointsDelta: -10,
            status: 'REVERSED',
            projectCode: null,
            reasonCategory: 'NO_SUBMISSION_FULL_DAY',
            reasonNote: 'Tidak mengisi laporan harian [Dibatalkan: Bukti sakit diverifikasi HRGA]',
            objectContextLabel: null,
            actorName: null,
            approvedByName: null,
            approvedAt: null,
            createdAt: '2026-12-24T01:00:00Z',
            canDispute: false,
            canEscalate: false,
            disputeWindowWorkdays: 2,
            existingDispute: null,
          },
        ],
        myDisputes: [],
      },
    });

    const wrapper = mount(MyPointsView, {
      global: { stubs: { TopBar: true, ToastPopup: true } },
    });
    await flushPromises();

    // 1. Baris klarifikasi diterima: kelas is-reversed, delta is-void + Tidak dihitung (0), tanpa kurung [Dibatalkan:]
    const dispRow = wrapper.find('[data-testid="tx-row-le-rev-disp"]');
    expect(dispRow.classes()).toContain('is-reversed');
    expect(wrapper.find('[data-testid="tx-delta-le-rev-disp"]').classes()).toContain('is-void');
    expect(wrapper.find('[data-testid="tx-void-label-le-rev-disp"]').text()).toBe('Tidak dihitung (0)');
    expect(dispRow.text()).not.toContain('[Dibatalkan:');
    expect(wrapper.find('[data-testid="tx-reversal-reason-le-rev-disp"]').exists()).toBe(false);

    // 2. Baris pembatalan HRGA (tanpa klarifikasi): menampilkan Alasan pembatalan rapi tanpa kurung siku
    const hrgaRow = wrapper.find('[data-testid="tx-row-le-rev-hrga"]');
    expect(hrgaRow.text()).not.toContain('[Dibatalkan:');
    expect(wrapper.find('[data-testid="tx-reversal-reason-le-rev-hrga"]').text()).toContain(
      'Alasan pembatalan: Bukti sakit diverifikasi HRGA',
    );

    // 3. Filter Pengurangan (-) tidak menampilkan baris yang sudah Dibatalkan (0 baris)
    const negBtn = wrapper.findAll('.filter-pill').find((b) => b.text().includes('Pengurangan (-)'));
    expect(negBtn).toBeDefined();
    await negBtn!.trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.tx-row')).toHaveLength(0);
  });

  it('Fase 4: menampilkan badge Sah Otomatis — Sesuai Acuan dan alasan menunggu pemeriksaan atasan secara transparan', async () => {
    apiClientMock.mockResolvedValue({
      data: {
        periodMonth: '2026-12',
        isClosed: false,
        lockedAt: null,
        isTrialPeriod: true,
        disputeWindowWorkdays: 2,
        summary: {
          grossPositivePoints: 10,
          totalPenaltyPoints: 0,
          penaltyCount: 0,
          netPoints: 10,
          monthlyTargetPoints: 500,
          isExempt: false,
          achievementPercent: 2,
          performanceCategory: 'Di Bawah Standar',
        },
        targetDetails: {
          targetTierSummary: 'Staf / Senior / Spesialis',
          totalCalendarWorkdaysInMonth: 22,
          holidayCountInMonth: 1,
          leaveDaysCount: 0,
          exemptionDaysCount: 0,
          activeWorkdays: 21,
        },
        pendingApproval: {
          pendingManagerCount: 1,
          pendingManagerPotentialPoints: 30,
          pendingDirectorCount: 0,
        },
        breakdown: {
          dailyOutput: 10,
          overtimeAndHoliday: 0,
          blockerAndSupport: 0,
          discipline: 0,
          manualAndReversal: 0,
          penalties: 0,
        },
        transactions: [
          {
            id: 'le-auto-1',
            workDate: '2026-12-28',
            periodMonth: '2026-12',
            sourceType: 'OUTPUT_BASE',
            pointsDelta: 10,
            status: 'APPROVED',
            weightAutoApprovedByAi: true,
            aiStatusLabel: 'Sah Otomatis — Sesuai Acuan',
            aiPendingReasons: [],
            projectCode: null,
            reasonCategory: 'OUTPUT_COMPLETED',
            reasonNote: 'Hasil komitmen #1 (Medium — Selesai)',
            actorName: null,
            approvedByName: null,
            approvedAt: '2026-12-28T10:00:00Z',
            createdAt: '2026-12-28T10:00:00Z',
            canDispute: true,
            canEscalate: false,
            disputeWindowWorkdays: 2,
            existingDispute: null,
          },
          {
            id: 'le-pend-1',
            workDate: '2026-12-28',
            periodMonth: '2026-12',
            sourceType: 'OUTPUT_BASE',
            pointsDelta: 30,
            status: 'PENDING_MANAGER_REVIEW',
            weightAutoApprovedByAi: false,
            aiStatusLabel: 'Menunggu Pemeriksaan Atasan',
            aiPendingReasons: ['Bobot Very High wajib diperiksa atasan'],
            projectCode: null,
            reasonCategory: 'OUTPUT_COMPLETED',
            reasonNote: 'Hasil komitmen #2 (Very High — Selesai)',
            actorName: null,
            approvedByName: null,
            approvedAt: null,
            createdAt: '2026-12-28T10:00:00Z',
            canDispute: false,
            canEscalate: false,
            disputeWindowWorkdays: 2,
            existingDispute: null,
          },
        ],
        myDisputes: [],
      },
    });

    const wrapper = mount(MyPointsView, {
      global: { stubs: { TopBar: true, ToastPopup: true } },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="tx-ai-auto-badge"]').text()).toContain(
      'Sah Otomatis — Sesuai Acuan',
    );
    expect(wrapper.find('[data-testid="tx-ai-pending-reasons-le-pend-1"]').text()).toContain(
      'Bobot Very High wajib diperiksa atasan',
    );
  });
});
