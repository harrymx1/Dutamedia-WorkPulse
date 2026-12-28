import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PointReviewsView from './PointReviewsView.vue';

const apiClientMock = vi.fn();

vi.mock('../../api/client', () => ({
  apiClient: (...args: any[]) => apiClientMock(...args),
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {}, path: '/points/reviews' }),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

describe('PointReviewsView.vue (Fase 3.4 — Pemeriksaan Poin Tim)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    apiClientMock.mockReset();
  });

  it('menampilkan kartu harian karyawan dengan peringatan K-03C, penanda K-07, tombol terpisah K-02, dan modal revisi bobot dengan simpan ke contoh divisi', async () => {
    apiClientMock.mockImplementation(async (url: string, opts?: any) => {
      if (url === '/points/reviews/summary') {
        return {
          data: {
            pendingCardsCount: 1,
            pendingTasksCount: 1,
            openAlertsCount: 1,
            directorPendingCount: 0,
            openDisputesCount: 1,
            totalActionableCount: 3,
            capabilities: {
              canReviewDaily: true,
              canViewAlerts: true,
              canActionAlerts: true,
              canDecideDirectorQueue: false,
              canReviewDisputes: true,
            },
          },
        };
      }
      if (url.startsWith('/points/reviews/pending')) {
        return {
          data: {
            cards: [
              {
                dailyRecordId: 'rec-1',
                workDate: '2026-12-17',
                eodSubmittedAt: '2026-12-17T10:30:00.000Z',
                employee: {
                  userId: 'emp-1',
                  fullName: 'Budi Santoso',
                  email: 'budi@dutamedia.com',
                  jobTitle: 'Backend Developer',
                  division: 'Engineering',
                  divisionLabel: 'Engineering',
                },
                pendingWeightCount: 1,
                pendingTimeClaimCount: 1,
                totalPendingItems: 1,
                hasAnyRecurringOvertimeWarning: true,
                items: [
                  {
                    entityType: 'commitments',
                    entityId: 'c-1',
                    sequenceNo: 1,
                    taskText: 'Perbaiki integrasi webhook pembayaran',
                    reason: null,
                    assignedByName: null,
                    outcome: 'COMPLETED',
                    outcomeReason: 'Sudah rilis ke staging',
                    isCarryOver: true,
                    carryOverDaysCount: 1,
                    weight: 'HIGH',
                    approvedWeight: null,
                    weightApprovalStatus: 'PENDING',
                    weightReviewNote: null,
                    priorityLevel: 'HIGH',
                    isOvertimeClaim: true,
                    overtimeNote: 'Deploy malam hari',
                    overtimeWorkDate: '2026-12-17',
                    overtimeApprovalStatus: 'PENDING',
                    isHolidayWorkClaim: false,
                    holidayWorkNote: null,
                    holidayApprovalStatus: null,
                    timeBonusReviewNote: null,
                    hasRecurringOvertimeWarning: true,
                    recurringOvertimeCount: 1,
                    recurringOvertimeWarningText:
                      'Perhatian: Tugas berlanjut ini sudah mengajukan klaim lembur/tanggal merah 1x pada hari sebelumnya.',
                    linkedBlockerId: 'blk-1',
                    hasLinkedBlocker: true,
                    projectCode: 'PRJ-01',
                    estimatedPoints: { base: 20, priority: 10, timeBonus: 5 },
                    noBeforeEvidenceDeclared: false,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                ],
              },
            ],
          },
        };
      }
      if (url === '/points/reviews/tasks/commitments/c-1/decision' && opts?.method === 'POST') {
        return { data: { message: 'Revisi bobot tersimpan.', savedExampleId: 'ex-1' } };
      }
      return { data: {} };
    });

    const wrapper = mount(PointReviewsView, {
      global: {
        stubs: {
          TopBar: true,
          ToastPopup: true,
          EvidenceBeforeAfterCard: true,
        },
      },
    });
    await flushPromises();

    // Kartu harian tampil dengan peringatan K-03C, pill Blocker (tanpa banner panjang K-07), dan baris Perlu dicek
    expect(wrapper.find('[data-testid="daily-card-rec-1"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="k03c-recurring-warning"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="k07-blocker-info"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="review-blocker-pill"]').text()).toContain('Blocker Dikerjakan');
    expect(wrapper.find('[data-testid="blocker-points-adjusted-note"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="task-review-reasons-c-1"]').text()).toContain('Perlu dicek:');
    expect(wrapper.find('[data-testid="task-order-badge-c-1"]').text()).toContain('Pengajuan 1 dari 1');
    expect(wrapper.find('[data-testid="time-claim-box-c-1"]').exists()).toBe(true);
    // Tab Direktur tidak muncul untuk non-Direktur
    expect(wrapper.find('[data-testid="tab-director"]').exists()).toBe(false);

    // Buka modal revisi bobot, pilih Medium, centang simpan ke contoh divisi, kirim
    await wrapper.find('[data-testid="revise-weight-btn-c-1"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="revise-weight-modal"]').exists()).toBe(true);

    const textarea = wrapper.find('#revise-weight-note');
    await textarea.setValue('Cakupan pekerjaan setara Medium berdasarkan standar divisi');
    const checkbox = wrapper.find('.checkbox-row input[type="checkbox"]');
    await checkbox.setValue(true);

    await wrapper.find('[data-testid="confirm-revise-weight-btn"]').trigger('click');
    await flushPromises();

    const postCall = apiClientMock.mock.calls.find(
      (c) => c[0] === '/points/reviews/tasks/commitments/c-1/decision',
    );
    expect(postCall).toBeDefined();
    const sentBody = JSON.parse(postCall![1].body);
    expect(sentBody.weightDecision).toBe('REVISE');
    expect(sentBody.saveAsDivisionExample).toBe(true);
  });

  it('menampilkan tab Menunggu Keputusan Direktur khusus bagi Direktur dan mengirim keputusan final', async () => {
    apiClientMock.mockImplementation(async (url: string, opts?: any) => {
      if (url === '/points/reviews/summary') {
        return {
          data: {
            pendingCardsCount: 0,
            pendingTasksCount: 0,
            openAlertsCount: 0,
            directorPendingCount: 1,
            openDisputesCount: 0,
            totalActionableCount: 1,
            capabilities: {
              canReviewDaily: true,
              canViewAlerts: true,
              canActionAlerts: true,
              canDecideDirectorQueue: true,
              canReviewDisputes: true,
            },
          },
        };
      }
      if (url.startsWith('/points/reviews/pending')) {
        return { data: { cards: [] } };
      }
      if (url === '/points/reviews/director-queue') {
        return {
          data: {
            items: [
              {
                id: 'al-50',
                alertType: 'HIDDEN_RISK',
                status: 'PENDING_DIRECTOR_50',
                workDate: '2026-12-16',
                summaryTitle: 'Indikasi Risiko Disembunyikan pada proyek klien',
                detailPayload: {},
                proposedByName: 'Raka Pratama',
                proposedAt: '2026-12-17T08:00:00.000Z',
                headReviewNote: 'Tenggat klien terlewat karena risiko tidak dilaporkan.',
                subject: {
                  userId: 'emp-2',
                  fullName: 'Siti Rahma',
                  jobTitle: 'Backend Developer',
                  divisionLabel: 'Engineering',
                },
              },
            ],
          },
        };
      }
      if (url === '/points/reviews/alerts/al-50/director-decision' && opts?.method === 'POST') {
        return { data: { message: 'Keputusan Direktur berhasil disimpan.' } };
      }
      return { data: {} };
    });

    const wrapper = mount(PointReviewsView, {
      global: {
        stubs: {
          TopBar: true,
          ToastPopup: true,
          EvidenceBeforeAfterCard: true,
        },
      },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="tab-director"]').exists()).toBe(true);
    await wrapper.find('[data-testid="tab-director"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-testid="director-card-al-50"]').exists()).toBe(true);
    await wrapper.find('[data-testid="director-approve50-al-50"]').trigger('click');
    await flushPromises();

    await wrapper
      .find('#director-note-input')
      .setValue('Disetujui berdasarkan bukti kerugian tenggat proyek klien.');
    await wrapper.find('[data-testid="confirm-director-decision-btn"]').trigger('click');
    await flushPromises();

    const dirCall = apiClientMock.mock.calls.find(
      (c) => c[0] === '/points/reviews/alerts/al-50/director-decision',
    );
    expect(dirCall).toBeDefined();
    expect(JSON.parse(dirCall![1].body).decision).toBe('APPROVE_50');
  });

  it('menyembunyikan tab Pemeriksaan Harian bagi pengguna tanpa akses harian (seperti HRGA) dan langsung membuka tab Peringatan & Sorotan', async () => {
    apiClientMock.mockImplementation(async (url: string) => {
      if (url === '/points/reviews/summary') {
        return {
          data: {
            pendingCardsCount: 0,
            pendingTasksCount: 0,
            openAlertsCount: 2,
            directorPendingCount: 0,
            openDisputesCount: 1,
            totalActionableCount: 3,
            capabilities: {
              canReviewDaily: false,
              canViewAlerts: true,
              canActionAlerts: true,
              canDecideDirectorQueue: false,
              canReviewDisputes: true,
            },
          },
        };
      }
      if (url.startsWith('/points/reviews/alerts')) {
        return { data: { items: [] } };
      }
      return { data: {} };
    });

    const wrapper = mount(PointReviewsView, {
      global: {
        stubs: {
          TopBar: true,
          ToastPopup: true,
          EvidenceBeforeAfterCard: true,
        },
      },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="tab-daily"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="tab-alerts"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="tab-disputes"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="tab-alerts"]').classes()).toContain('active');
    expect(apiClientMock.mock.calls.some((c) => String(c[0]).startsWith('/points/reviews/alerts'))).toBe(true);
  });

  it('menampilkan info komitmen tergeser (#2), peringatan kuota & tombol Turunkan ke Normal (#3), serta badge Ditugaskan oleh (#7)', async () => {
    apiClientMock.mockImplementation(async (url: string, opts?: any) => {
      if (url === '/points/reviews/summary') {
        return {
          data: {
            pendingCardsCount: 1,
            pendingTasksCount: 1,
            openAlertsCount: 0,
            directorPendingCount: 0,
            openDisputesCount: 0,
            totalActionableCount: 1,
            capabilities: {
              canReviewDaily: true,
              canViewAlerts: true,
              canActionAlerts: true,
              canDecideDirectorQueue: false,
              canReviewDisputes: true,
            },
          },
        };
      }
      if (url.startsWith('/points/reviews/pending')) {
        return {
          data: {
            cards: [
              {
                dailyRecordId: 'rec-237',
                workDate: '2026-12-22',
                eodSubmittedAt: '2026-12-22T10:30:00.000Z',
                employee: {
                  userId: 'emp-1',
                  fullName: 'Budi Santoso',
                  email: 'budi@dutamedia.com',
                  jobTitle: 'Backend Developer',
                  division: 'Engineering',
                  divisionLabel: 'Engineering',
                },
                pendingWeightCount: 1,
                pendingTimeClaimCount: 0,
                totalPendingItems: 1,
                hasAnyRecurringOvertimeWarning: false,
                hasDisplacedCommitmentNotice: true,
                displacedCommitmentNoticeText:
                  'Komitmen pagi yang belum tuntas hari ini terlindungi otomatis karena ada tugas darurat / penugasan atasan berbukti.',
                items: [
                  {
                    entityType: 'additional_works',
                    entityId: 'aw-q3',
                    sequenceNo: null,
                    taskText: 'Penyesuaian cepat kebutuhan demo klien',
                    reason: 'PRIORITY_CHANGE',
                    assignedByName: 'Arif Budiman',
                    outcome: 'COMPLETED',
                    outcomeReason: 'Selesai tepat waktu',
                    isCarryOver: false,
                    carryOverDaysCount: 0,
                    weight: 'MEDIUM',
                    approvedWeight: null,
                    weightApprovalStatus: 'PENDING',
                    weightReviewNote: null,
                    priorityLevel: 'HIGH',
                    exceededSelfHighQuota: true,
                    highPriorityReason: 'Demo klien dipercepat sore ini',
                    priorityDowngradedToNormal: false,
                    isOvertimeClaim: false,
                    overtimeNote: null,
                    overtimeWorkDate: null,
                    overtimeApprovalStatus: null,
                    isHolidayWorkClaim: false,
                    holidayWorkNote: null,
                    holidayApprovalStatus: null,
                    timeBonusReviewNote: null,
                    hasRecurringOvertimeWarning: false,
                    recurringOvertimeCount: 0,
                    recurringOvertimeWarningText: null,
                    linkedBlockerId: null,
                    hasLinkedBlocker: false,
                    projectCode: 'PRJ-01',
                    estimatedPoints: { base: 10, priority: 5, timeBonus: 0 },
                    noBeforeEvidenceDeclared: true,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                ],
              },
            ],
          },
        };
      }
      if (url === '/points/reviews/tasks/additional_works/aw-q3/decision' && opts?.method === 'POST') {
        return { data: { message: 'Prioritas diturunkan ke Normal.' } };
      }
      return { data: {} };
    });

    const wrapper = mount(PointReviewsView, {
      global: {
        stubs: {
          TopBar: true,
          ToastPopup: true,
          EvidenceBeforeAfterCard: true,
        },
      },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="displaced-commitment-info"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="exceeded-high-quota-warning"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="review-assigned-by-pill"]').text()).toContain('Arif Budiman');

    await wrapper.find('[data-testid="downgrade-priority-btn-aw-q3"]').trigger('click');
    await flushPromises();

    const call = apiClientMock.mock.calls.find(
      (c) => c[0] === '/points/reviews/tasks/additional_works/aw-q3/decision',
    );
    expect(call).toBeDefined();
    expect(JSON.parse(call![1].body)).toEqual({ priorityDecision: 'DOWNGRADE_TO_NORMAL' });
  });

  it('Butir 2.11: menampilkan spanduk mode aktif, tata letak 2 kolom dengan pemilihan karyawan, Pengajuan 1 dari N, Perlu dicek, dan catatan penyesuaian poin Blocker hanya saat blockerPointsAlreadyEarned > 0', async () => {
    apiClientMock.mockImplementation(async (url: string) => {
      if (url === '/points/reviews/summary') {
        return {
          data: {
            pendingCardsCount: 2,
            pendingTasksCount: 2,
            openAlertsCount: 0,
            directorPendingCount: 0,
            openDisputesCount: 0,
            totalActionableCount: 2,
            capabilities: {
              canReviewDaily: true,
              canViewAlerts: true,
              canActionAlerts: true,
              canDecideDirectorQueue: false,
              canReviewDisputes: true,
            },
          },
        };
      }
      if (url.startsWith('/points/reviews/pending')) {
        return {
          data: {
            validationMode: 'MODE_2_AI',
            cards: [
              {
                dailyRecordId: 'rec-a',
                workDate: '2026-12-23',
                eodSubmittedAt: '2026-12-23T10:30:00.000Z',
                employee: {
                  userId: 'emp-a',
                  fullName: 'Aditya Nugroho',
                  email: 'aditya@dutamedia.com',
                  jobTitle: 'Frontend Developer',
                  division: 'Engineering',
                  divisionLabel: 'Engineering',
                },
                pendingWeightCount: 1,
                pendingTimeClaimCount: 0,
                totalPendingItems: 1,
                hasAnyRecurringOvertimeWarning: false,
                items: [
                  {
                    entityType: 'commitments',
                    entityId: 'c-a1',
                    sequenceNo: 1,
                    taskText: 'Perbaiki runner OOM pada pipeline CI',
                    reason: null,
                    assignedByName: null,
                    outcome: 'COMPLETED',
                    outcomeReason: 'Build lulus',
                    isCarryOver: false,
                    carryOverDaysCount: 0,
                    weight: 'VERY_HIGH',
                    approvedWeight: null,
                    weightApprovalStatus: 'PENDING',
                    weightReviewNote: null,
                    priorityLevel: 'NORMAL',
                    isOvertimeClaim: false,
                    overtimeNote: null,
                    overtimeWorkDate: null,
                    overtimeApprovalStatus: null,
                    isHolidayWorkClaim: false,
                    holidayWorkNote: null,
                    holidayApprovalStatus: null,
                    timeBonusReviewNote: null,
                    hasRecurringOvertimeWarning: false,
                    recurringOvertimeCount: 0,
                    recurringOvertimeWarningText: null,
                    linkedBlockerId: 'blk-oom999',
                    linkedBlockerCode: '#BLK-OOM999',
                    blockerPointsAlreadyEarned: 20,
                    hasLinkedBlocker: true,
                    reviewReasons: ['Bobot Very High wajib diperiksa atasan'],
                    projectCode: 'WP-CORE',
                    estimatedPoints: { base: 10, priority: 0, timeBonus: 0 },
                    noBeforeEvidenceDeclared: true,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                ],
              },
              {
                dailyRecordId: 'rec-b',
                workDate: '2026-12-23',
                eodSubmittedAt: '2026-12-23T10:40:00.000Z',
                employee: {
                  userId: 'emp-b',
                  fullName: 'Siti Rahma',
                  email: 'siti@dutamedia.com',
                  jobTitle: 'Backend Developer',
                  division: 'Engineering',
                  divisionLabel: 'Engineering',
                },
                pendingWeightCount: 1,
                pendingTimeClaimCount: 0,
                totalPendingItems: 1,
                hasAnyRecurringOvertimeWarning: false,
                items: [
                  {
                    entityType: 'commitments',
                    entityId: 'c-b1',
                    sequenceNo: 1,
                    taskText: 'Optimasi query laporan bulanan',
                    reason: null,
                    assignedByName: null,
                    outcome: 'COMPLETED',
                    outcomeReason: 'Respon 150ms',
                    isCarryOver: false,
                    carryOverDaysCount: 0,
                    weight: 'MEDIUM',
                    approvedWeight: null,
                    weightApprovalStatus: 'PENDING',
                    weightReviewNote: null,
                    priorityLevel: 'NORMAL',
                    isOvertimeClaim: false,
                    overtimeNote: null,
                    overtimeWorkDate: null,
                    overtimeApprovalStatus: null,
                    isHolidayWorkClaim: false,
                    holidayWorkNote: null,
                    holidayApprovalStatus: null,
                    timeBonusReviewNote: null,
                    hasRecurringOvertimeWarning: false,
                    recurringOvertimeCount: 0,
                    recurringOvertimeWarningText: null,
                    linkedBlockerId: null,
                    linkedBlockerCode: null,
                    blockerPointsAlreadyEarned: 0,
                    hasLinkedBlocker: false,
                    reviewReasons: ['Kesesuaian bobot harian (Mode Manual Atasan)'],
                    projectCode: 'WP-CORE',
                    estimatedPoints: { base: 10, priority: 0, timeBonus: 0 },
                    noBeforeEvidenceDeclared: true,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                ],
              },
            ],
          },
        };
      }
      return { data: {} };
    });

    const wrapper = mount(PointReviewsView, {
      global: {
        stubs: {
          TopBar: true,
          ToastPopup: true,
          EvidenceBeforeAfterCard: true,
        },
      },
    });
    await flushPromises();

    // Spanduk mode aktif & 2 item di kolom kiri
    expect(wrapper.find('[data-testid="review-validation-mode-banner"]').text()).toContain('Bantuan AI');
    expect(wrapper.find('[data-testid="daily-queue-item-rec-a"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="daily-queue-item-rec-b"]').exists()).toBe(true);

    // Secara default panel kanan menampilkan karyawan pertama (Aditya) dengan catatan penyesuaian poin Blocker
    expect(wrapper.find('[data-testid="daily-card-rec-a"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="daily-card-rec-b"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="blocker-points-adjusted-note"]').text()).toContain('+20 poin');
    expect(wrapper.find('[data-testid="task-review-reasons-c-a1"]').text()).toContain('Bobot Very High');

    // Klik karyawan kedua di kolom kiri -> panel kanan berganti ke Siti
    await wrapper.find('[data-testid="daily-queue-item-rec-b"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="daily-card-rec-b"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="daily-card-rec-a"]').exists()).toBe(false);
  });

  it('Butir 2.14: tombol Sudah Diperiksa (Bulan Ini) menampilkan tugas disetujui dan modal Revisi / Koreksi Poin Tugas', async () => {
    apiClientMock.mockImplementation(async (url: string, opts?: any) => {
      if (url === '/points/reviews/summary') {
        return {
          data: {
            pendingCardsCount: 0,
            pendingTasksCount: 0,
            openAlertsCount: 0,
            directorPendingCount: 0,
            openDisputesCount: 0,
            totalActionableCount: 0,
            capabilities: {
              canReviewDaily: true,
              canViewAlerts: true,
              canActionAlerts: true,
              canDecideDirectorQueue: false,
              canReviewDisputes: true,
            },
          },
        };
      }
      if (url.startsWith('/points/reviews/pending')) {
        return { data: { validationMode: 'MODE_1_MANUAL', cards: [] } };
      }
      if (url.startsWith('/points/reviews/reviewed')) {
        return {
          data: {
            periodMonth: '2026-12',
            cards: [
              {
                dailyRecordId: 'rec-done-1',
                workDate: '2026-12-17',
                employee: {
                  userId: 'emp-1',
                  fullName: 'Budi Santoso',
                  email: 'budi@dutamedia.com',
                  jobTitle: 'Backend Developer',
                  division: 'Engineering',
                  divisionLabel: 'Engineering',
                },
                totalReviewedItems: 1,
                items: [
                  {
                    entityType: 'commitments',
                    entityId: 'c-done-1',
                    workDate: '2026-12-17',
                    sequenceNo: 1,
                    taskText: 'Integrasi modul pembayaran',
                    reason: null,
                    assignedByName: null,
                    outcome: 'COMPLETED',
                    outcomeReason: 'Selesai di staging',
                    currentWeight: 'MEDIUM',
                    weight: 'MEDIUM',
                    approvedWeight: 'MEDIUM',
                    weightApprovalStatus: 'APPROVED',
                    weightReviewNote: null,
                    priorityLevel: 'NORMAL',
                    hasTimeBonusClaim: false,
                    isOvertimeClaim: false,
                    isHolidayWorkClaim: false,
                    overtimeApprovalStatus: null,
                    holidayApprovalStatus: null,
                    totalEarnedPointsForTask: 10,
                    projectCode: null,
                    noBeforeEvidenceDeclared: false,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                ],
              },
            ],
          },
        };
      }
      if (url === '/points/team-recap/adjustments' && opts?.method === 'POST') {
        return { data: { message: 'Revisi bobot tugas berhasil dicatat.' } };
      }
      return { data: {} };
    });

    const wrapper = mount(PointReviewsView, {
      global: { stubs: { TopBar: true, ToastPopup: true, EvidenceBeforeAfterCard: true } },
    });
    await flushPromises();

    await wrapper.find('[data-testid="daily-mode-reviewed-btn"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-testid="reviewed-task-c-done-1"]').exists()).toBe(true);
    await wrapper.find('[data-testid="post-review-adjust-btn-c-done-1"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="post-review-adjust-modal"]').exists()).toBe(true);

    await wrapper.find('#post-rev-weight').setValue('HIGH');
    await wrapper
      .find('#post-rev-note')
      .setValue('Setelah diperiksa lebih mendalam, cakupan integrasi setara bobot High.');
    await wrapper.find('[data-testid="confirm-post-review-adjust-btn"]').trigger('click');
    await flushPromises();

    const postCall = apiClientMock.mock.calls.find(
      (c) => c[0] === '/points/team-recap/adjustments',
    );
    expect(postCall).toBeDefined();
    const sent = JSON.parse(postCall![1].body);
    expect(sent.adjustmentMode).toBe('TASK_WEIGHT_OR_CLAIM_REVISION');
    expect(sent.revisedWeight).toBe('HIGH');
    expect(wrapper.text().toLowerCase()).not.toContain('transaksi');
  });

  it('mengelompokkan 1 karyawan dengan 2 tanggal menjadi 1 baris di kiri + pemilih tanggal di kanan dan menautkan Blocker ke tab baru', async () => {
    apiClientMock.mockImplementation(async (url: string) => {
      if (url === '/points/reviews/summary') {
        return {
          data: {
            pendingCardsCount: 2,
            pendingTasksCount: 2,
            openAlertsCount: 0,
            directorPendingCount: 0,
            openDisputesCount: 0,
            totalActionableCount: 2,
            capabilities: {
              canReviewDaily: true,
              canViewAlerts: true,
              canActionAlerts: true,
              canDecideDirectorQueue: false,
              canReviewDisputes: true,
            },
          },
        };
      }
      if (url.startsWith('/points/reviews/pending')) {
        return {
          data: {
            validationMode: 'MODE_1_MANUAL',
            cards: [
              {
                dailyRecordId: 'rec-24',
                workDate: '2026-12-24',
                employee: {
                  userId: 'u-aditya',
                  fullName: 'Aditya Nugroho',
                  jobTitle: 'Frontend Developer',
                  function: 'Engineering',
                  divisionLabel: 'Engineering',
                },
                pendingWeightCount: 1,
                pendingTimeClaimCount: 1,
                hasAnyRecurringOvertimeWarning: false,
                items: [
                  {
                    entityType: 'overtime_reports',
                    entityId: 'ot-24',
                    sequenceNo: null,
                    reportType: 'NEW_OVERTIME_TASK',
                    taskText: 'Rilis perbaikan antrean notifikasi',
                    reason: null,
                    assignedByName: 'Arif Budiman',
                    outcome: 'COMPLETED',
                    outcomeReason: null,
                    isCarryOver: false,
                    carryOverDaysCount: 0,
                    weight: 'HIGH',
                    approvedWeight: null,
                    weightApprovalStatus: 'PENDING',
                    weightReviewNote: null,
                    priorityLevel: 'HIGH',
                    isOvertimeClaim: true,
                    overtimeNote: 'Log produksi terverifikasi normal.',
                    overtimeWorkDate: '2026-12-24',
                    overtimeApprovalStatus: 'PENDING',
                    isHolidayWorkClaim: false,
                    holidayWorkNote: null,
                    holidayApprovalStatus: null,
                    timeBonusReviewNote: null,
                    hasRecurringOvertimeWarning: false,
                    recurringOvertimeCount: 0,
                    recurringOvertimeWarningText: null,
                    linkedBlockerId: '0714d523-63a5-42df-bd46-69cc7b247026',
                    linkedBlockerCode: '#BLK-0714D5',
                    blockerPointsAlreadyEarned: 20,
                    hasLinkedBlocker: true,
                    projectCode: 'WP-CORE',
                    estimatedPoints: { base: 0, priority: 10, timeBonus: 5 },
                    noBeforeEvidenceDeclared: true,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                ],
              },
              {
                dailyRecordId: 'rec-27',
                workDate: '2026-12-27',
                employee: {
                  userId: 'u-aditya',
                  fullName: 'Aditya Nugroho',
                  jobTitle: 'Frontend Developer',
                  function: 'Engineering',
                  divisionLabel: 'Engineering',
                },
                pendingWeightCount: 1,
                pendingTimeClaimCount: 0,
                hasAnyRecurringOvertimeWarning: false,
                items: [
                  {
                    entityType: 'additional_works',
                    entityId: 'aw-27',
                    sequenceNo: null,
                    taskText: 'Sesuaikan ekspor laporan klien',
                    reason: 'PRIORITY_CHANGE',
                    assignedByName: null,
                    outcome: 'COMPLETED',
                    outcomeReason: null,
                    isCarryOver: false,
                    carryOverDaysCount: 0,
                    weight: 'MEDIUM',
                    approvedWeight: null,
                    weightApprovalStatus: 'PENDING',
                    weightReviewNote: null,
                    priorityLevel: 'HIGH',
                    exceededSelfHighQuota: true,
                    highPriorityReason: 'Permintaan demo klien sore ini',
                    isOvertimeClaim: false,
                    overtimeNote: null,
                    overtimeWorkDate: null,
                    overtimeApprovalStatus: null,
                    isHolidayWorkClaim: false,
                    holidayWorkNote: null,
                    holidayApprovalStatus: null,
                    timeBonusReviewNote: null,
                    hasRecurringOvertimeWarning: false,
                    recurringOvertimeCount: 0,
                    recurringOvertimeWarningText: null,
                    linkedBlockerId: null,
                    linkedBlockerCode: null,
                    blockerPointsAlreadyEarned: 0,
                    hasLinkedBlocker: false,
                    projectCode: 'WP-CORE',
                    estimatedPoints: { base: 10, priority: 5, timeBonus: 0 },
                    noBeforeEvidenceDeclared: true,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                ],
              },
            ],
          },
        };
      }
      return { data: {} };
    });

    const wrapper = mount(PointReviewsView, {
      global: { stubs: { TopBar: true, ToastPopup: true, EvidenceBeforeAfterCard: true } },
    });
    await flushPromises();

    // Panel kiri hanya menampilkan 1 baris unik untuk Aditya (2 Hari)
    const queueItems = wrapper.findAll('.master-queue-item');
    expect(queueItems.length).toBe(1);
    expect(queueItems[0].text()).toContain('Aditya Nugroho');
    expect(queueItems[0].text()).toContain('2 Hari');
    expect(queueItems[0].text()).toContain('1 Klaim Lembur');
    expect(queueItems[0].text()).toContain('Perlu Perhatian');

    // Tautan Blocker terbuka di tab baru
    const blockerLink = wrapper.find('[data-testid="review-blocker-pill"]');
    expect(blockerLink.element.tagName).toBe('A');
    expect(blockerLink.attributes('target')).toBe('_blank');
    expect(blockerLink.attributes('href')).toBe('/blockers?ticketId=0714d523-63a5-42df-bd46-69cc7b247026');

    // Pemilih tanggal di panel kanan bisa berpindah ke 27 Des & menampilkan ringkasan Perlu Perhatian
    expect(wrapper.find('[data-testid="employee-date-switcher"]').exists()).toBe(true);
    await wrapper.find('[data-testid="date-switch-rec-27"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="daily-card-rec-27"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="detail-attention-summary"]').exists()).toBe(true);
  });

  it('menampilkan pop-up Ringkasan Hari Ini, Contoh Bobot Divisi, Detail & Perbandingan Lembur, serta konteks khusus (Blocker penghambat, pembanding Prioritas Tinggi, tanggal lembur sebelumnya, dan rincian irisan jam)', async () => {
    apiClientMock.mockImplementation(async (url: string) => {
      if (url === '/points/reviews/summary') {
        return {
          data: {
            pendingCardsCount: 1,
            pendingTasksCount: 3,
            openAlertsCount: 0,
            directorPendingCount: 0,
            openDisputesCount: 0,
            totalActionableCount: 1,
            capabilities: {
              canReviewDaily: true,
              canViewAlerts: true,
              canActionAlerts: true,
              canDecideDirectorQueue: false,
              canReviewDisputes: true,
            },
          },
        };
      }
      if (url.startsWith('/points/examples')) {
        return {
          data: {
            function: 'Engineering',
            divisionLabel: 'Engineering',
            basePoints: { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 },
            totalCount: 2,
            grouped: {
              LOW: [{ id: 'ex-1', exampleText: 'Perbaikan typo label UI', roleTitleScope: 'Frontend Developer' }],
              MEDIUM: [{ id: 'ex-2', exampleText: 'Tambah validasi formulir profil', roleTitleScope: 'Frontend Developer' }],
              HIGH: [],
              VERY_HIGH: [],
            },
            items: [],
          },
        };
      }
      if (url.startsWith('/points/reviews/pending')) {
        return {
          data: {
            cards: [
              {
                dailyRecordId: 'rec-full-ctx',
                workDate: '2026-12-24',
                eodSubmittedAt: '2026-12-24T10:15:00.000Z',
                employee: {
                  userId: 'u-aditya',
                  fullName: 'Aditya Nugroho',
                  email: 'aditya@dutamedia.com',
                  jobTitle: 'Frontend Developer',
                  division: 'Engineering',
                  divisionLabel: 'Engineering',
                },
                pendingWeightCount: 3,
                pendingTimeClaimCount: 1,
                totalPendingItems: 3,
                hasAnyRecurringOvertimeWarning: true,
                dailyOverview: {
                  morningSubmittedAt: '2026-12-24T01:45:00.000Z',
                  morningTiming: 'ON_TIME',
                  eodSubmittedAt: '2026-12-24T10:15:00.000Z',
                  eodTiming: 'ON_TIME',
                  initialDailyStatus: 'GREEN',
                  finalDailyStatus: 'AMBER',
                  overrideReason: 'Terhambat gangguan WiFi lantai 2',
                  zeroCommitmentReason: null,
                  commitments: [
                    {
                      id: 'c-1',
                      sequenceNo: 1,
                      taskText: 'Integrasi dashboard notifikasi',
                      outcome: 'PARTIALLY_COMPLETED',
                      outcomeReason: 'UI selesai',
                      continuation: 'CONTINUE',
                      continuationReason: 'Menunggu jaringan pulih',
                      weight: 'HIGH',
                      priorityLevel: 'HIGH',
                      weightApprovalStatus: 'PENDING',
                      isCarryOver: false,
                      carryOverDaysCount: 0,
                    },
                  ],
                  additionalWorks: [
                    {
                      id: 'aw-3',
                      taskText: 'Perbaiki ekspor CSV laporan',
                      reason: 'PRIORITY_CHANGE',
                      assignedByName: null,
                      outcome: 'COMPLETED',
                      outcomeReason: null,
                      continuation: null,
                      continuationReason: null,
                      weight: 'MEDIUM',
                      priorityLevel: 'HIGH',
                      weightApprovalStatus: 'PENDING',
                    },
                  ],
                  overtimeReports: [
                    {
                      id: 'ot-1',
                      reportType: 'CONTINUE_COMMITMENT',
                      taskText: 'Integrasi dashboard notifikasi',
                      startTime: '18:30',
                      endTime: '20:00',
                      durationMinutes: 90,
                      outcome: 'COMPLETED',
                      weight: 'HIGH',
                      priorityLevel: 'HIGH',
                      overtimeApprovalStatus: 'PENDING',
                      overtimeNote: 'Menyelesaikan pengujian realtime',
                    },
                    {
                      id: 'ot-2',
                      reportType: 'NEW_OVERTIME_TASK',
                      taskText: 'Rilis cepat perbaikan klien',
                      startTime: '19:30',
                      endTime: '19:45',
                      durationMinutes: 15,
                      outcome: 'COMPLETED',
                      weight: 'MEDIUM',
                      priorityLevel: 'NORMAL',
                      overtimeApprovalStatus: 'NOT_REQUIRED',
                      overtimeNote: 'Rilis paralel',
                    },
                  ],
                },
                items: [
                  {
                    entityType: 'commitments',
                    entityId: 'c-1',
                    sequenceNo: 1,
                    taskText: 'Integrasi dashboard notifikasi',
                    reason: null,
                    assignedByName: null,
                    outcome: 'PARTIALLY_COMPLETED',
                    outcomeReason: 'UI selesai',
                    continuation: 'CONTINUE',
                    continuationReason: 'Menunggu jaringan pulih',
                    knownBlockerNote: 'VPN pagi lambat',
                    supportNeeded: null,
                    isCarryOver: false,
                    carryOverDaysCount: 0,
                    weight: 'HIGH',
                    approvedWeight: null,
                    weightApprovalStatus: 'PENDING',
                    weightReviewNote: null,
                    priorityLevel: 'HIGH',
                    isOvertimeClaim: false,
                    overtimeNote: null,
                    overtimeWorkDate: null,
                    overtimeApprovalStatus: null,
                    isHolidayWorkClaim: false,
                    holidayWorkNote: null,
                    holidayApprovalStatus: null,
                    timeBonusReviewNote: null,
                    hasRecurringOvertimeWarning: false,
                    recurringOvertimeCount: 0,
                    priorOvertimeClaimDates: [],
                    recurringOvertimeWarningText: null,
                    linkedBlockerId: null,
                    linkedBlockerCode: null,
                    blockerPointsAlreadyEarned: 0,
                    hasLinkedBlocker: false,
                    hinderedByBlockerId: 'blk-wifi-01',
                    hinderedByBlockerCode: '#BLK-BLK-WI',
                    hinderedByBlockerTitle: 'WiFi Lantai 2 putus',
                    projectCode: 'WP-CORE',
                    estimatedPoints: { base: 6, priority: 0, timeBonus: 0 },
                    noBeforeEvidenceDeclared: false,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                  {
                    entityType: 'additional_works',
                    entityId: 'aw-3',
                    sequenceNo: null,
                    taskText: 'Perbaiki ekspor CSV laporan',
                    reason: 'PRIORITY_CHANGE',
                    assignedByName: null,
                    outcome: 'COMPLETED',
                    outcomeReason: null,
                    isCarryOver: false,
                    carryOverDaysCount: 0,
                    weight: 'MEDIUM',
                    approvedWeight: null,
                    weightApprovalStatus: 'PENDING',
                    weightReviewNote: null,
                    priorityLevel: 'HIGH',
                    exceededSelfHighQuota: true,
                    highPriorityReason: 'Diminta sebelum demo pagi',
                    sameDayHighPriorityTasks: [
                      {
                        entityType: 'commitments',
                        entityId: 'c-1',
                        label: 'Komitmen Pagi #1',
                        taskText: 'Integrasi dashboard notifikasi',
                        outcome: 'PARTIALLY_COMPLETED',
                        isManagerOrIncident: false,
                        assignedByName: null,
                      },
                    ],
                    isOvertimeClaim: false,
                    overtimeNote: null,
                    overtimeWorkDate: null,
                    overtimeApprovalStatus: null,
                    isHolidayWorkClaim: false,
                    holidayWorkNote: null,
                    holidayApprovalStatus: null,
                    timeBonusReviewNote: null,
                    hasRecurringOvertimeWarning: false,
                    recurringOvertimeCount: 0,
                    priorOvertimeClaimDates: [],
                    recurringOvertimeWarningText: null,
                    linkedBlockerId: null,
                    linkedBlockerCode: null,
                    blockerPointsAlreadyEarned: 0,
                    hasLinkedBlocker: false,
                    projectCode: 'WP-CORE',
                    estimatedPoints: { base: 10, priority: 5, timeBonus: 0 },
                    noBeforeEvidenceDeclared: true,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                  {
                    entityType: 'overtime_reports',
                    entityId: 'ot-1',
                    sequenceNo: null,
                    reportType: 'CONTINUE_COMMITMENT',
                    startTime: '18:30',
                    endTime: '20:00',
                    durationMinutes: 90,
                    taskText: 'Integrasi dashboard notifikasi',
                    reason: null,
                    assignedByName: null,
                    outcome: 'COMPLETED',
                    outcomeReason: null,
                    isCarryOver: false,
                    carryOverDaysCount: 0,
                    weight: 'HIGH',
                    approvedWeight: null,
                    weightApprovalStatus: 'PENDING',
                    weightReviewNote: null,
                    priorityLevel: 'HIGH',
                    isOvertimeClaim: true,
                    overtimeNote: 'Menyelesaikan pengujian realtime',
                    overtimeWorkDate: '2026-12-24',
                    overtimeApprovalStatus: 'PENDING',
                    isHolidayWorkClaim: false,
                    holidayWorkNote: null,
                    holidayApprovalStatus: null,
                    timeBonusReviewNote: null,
                    hasRecurringOvertimeWarning: true,
                    recurringOvertimeCount: 1,
                    priorOvertimeClaimDates: ['2026-12-23'],
                    recurringOvertimeWarningText:
                      'Perhatian: Tugas berlanjut ini sudah mengajukan klaim lembur/tanggal merah 1x pada hari sebelumnya.',
                    hasOverlappingOvertimeHours: true,
                    overlappingOvertimeNote:
                      'Jam lembur (18:30–20:00 WIB) beririsan dengan laporan lembur lain di tanggal yang sama (dikerjakan paralel/bergantian).',
                    overlappingOvertimePeers: [
                      {
                        entityId: 'ot-2',
                        taskText: 'Rilis cepat perbaikan klien',
                        startTime: '19:30',
                        endTime: '19:45',
                        durationMinutes: 15,
                        reportType: 'NEW_OVERTIME_TASK',
                      },
                    ],
                    sourceTaskContext: {
                      entityType: 'commitments',
                      label: 'Komitmen Pagi #1',
                      taskText: 'Integrasi dashboard notifikasi',
                      outcome: 'PARTIALLY_COMPLETED',
                      outcomeReason: 'UI selesai',
                      continuationReason: 'Menunggu jaringan pulih',
                      weight: 'HIGH',
                      priorityLevel: 'HIGH',
                      noBeforeEvidenceDeclared: false,
                      beforeEvidences: [],
                      afterEvidences: [],
                    },
                    linkedBlockerId: null,
                    linkedBlockerCode: null,
                    blockerPointsAlreadyEarned: 0,
                    hasLinkedBlocker: false,
                    projectCode: 'WP-CORE',
                    estimatedPoints: { base: 14, priority: 10, timeBonus: 5 },
                    noBeforeEvidenceDeclared: false,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                ],
              },
            ],
          },
        };
      }
      return { data: {} };
    });

    const wrapper = mount(PointReviewsView, {
      global: { stubs: { TopBar: true, ToastPopup: true, EvidenceBeforeAfterCard: true } },
    });
    await flushPromises();

    // 1. Konteks inline: Blocker penghambat, Alasan Lanjutan, pembanding Prioritas Tinggi, tanggal klaim sebelumnya, dan peer irisan jam
    const hinderedLink = wrapper.find('[data-testid="review-hindered-blocker-pill"]');
    expect(hinderedLink.exists()).toBe(true);
    expect(hinderedLink.attributes('target')).toBe('_blank');
    expect(wrapper.find('[data-testid="task-context-notes-c-1"]').text()).toContain('Menunggu jaringan pulih');
    expect(wrapper.find('[data-testid="same-day-high-priority-list"]').text()).toContain('Komitmen Pagi #1');
    expect(wrapper.find('[data-testid="k03c-recurring-warning"]').text()).toContain('23 Des 2026');
    expect(wrapper.find('[data-testid="overtime-overlap-info"]').text()).toContain('Rilis cepat perbaikan klien');

    // 2. Pop-up Ringkasan Hari Ini menampilkan YELLOW (bukan AMBER) dan seluruh daftar tugas
    await wrapper.find('[data-testid="open-daily-overview-btn"]').trigger('click');
    await flushPromises();
    const overviewModal = wrapper.find('[data-testid="daily-overview-modal"]');
    expect(overviewModal.exists()).toBe(true);
    expect(overviewModal.find('[data-testid="overview-daily-status-pill"]').text()).toContain('YELLOW');
    expect(overviewModal.text()).toContain('Terhambat gangguan WiFi lantai 2');
    expect(overviewModal.text()).toContain('Laporan Lembur Tanggal Ini (2)');

    // 3. Pop-up Detail Laporan Lembur menampilkan kotak perbandingan Evaluasi Sore & laporan lembur lain
    await wrapper.find('[data-testid="open-overtime-detail-btn-ot-1"]').trigger('click');
    await flushPromises();
    const otModal = wrapper.find('[data-testid="overtime-detail-modal"]');
    expect(otModal.exists()).toBe(true);
    expect(otModal.find('[data-testid="overtime-source-comparison-box"]').text()).toContain(
      'Kondisi Sebelum Lembur (Evaluasi Sore)',
    );
    expect(otModal.text()).toContain('Rilis cepat perbaikan klien');

    // 4. Pop-up Contoh Bobot Divisi bisa dibuka dari header (dan memanggil /points/examples?function=Engineering)
    await wrapper.find('[data-testid="open-division-examples-btn"]').trigger('click');
    await flushPromises();
    const exModal = wrapper.find('[data-testid="division-examples-modal"]');
    expect(exModal.exists()).toBe(true);
    expect(exModal.text()).toContain('Tambah validasi formulir profil');
    expect(apiClientMock).toHaveBeenCalledWith('/points/examples?function=Engineering');
  });

  it('menurunkan Prioritas Tinggi ke Normal secara halus di tempat tanpa menghapus layout 2 kolom dan menyorot kartu yang baru diperbarui', async () => {
    let downgraded = false;
    let resolvePendingRefresh: ((val: any) => void) | null = null;

    const buildPendingCard = () => ({
      dailyRecordId: 'rec-27',
      workDate: '2026-12-27',
      eodSubmittedAt: '2026-12-27T10:15:00.000Z',
      employee: {
        userId: 'u-aditya',
        fullName: 'Aditya Nugroho',
        email: 'aditya@dutamedia.com',
        jobTitle: 'Frontend Developer',
        division: 'Engineering',
        divisionLabel: 'Engineering',
      },
      pendingWeightCount: 1,
      pendingTimeClaimCount: 0,
      totalPendingItems: 1,
      hasAnyRecurringOvertimeWarning: false,
      items: [
        {
          entityType: 'additional_works',
          entityId: 'aw-quota-1',
          sequenceNo: null,
          taskText: 'Sesuaikan tampilan ekspor laporan untuk demo klien',
          reason: 'PRIORITY_CHANGE',
          assignedByName: null,
          outcome: 'COMPLETED',
          outcomeReason: null,
          isCarryOver: false,
          carryOverDaysCount: 0,
          weight: 'MEDIUM',
          approvedWeight: null,
          weightApprovalStatus: 'PENDING',
          weightReviewNote: null,
          priorityLevel: downgraded ? 'NORMAL' : 'HIGH',
          exceededSelfHighQuota: !downgraded,
          highPriorityReason: 'Demo klien sore ini',
          isOvertimeClaim: false,
          overtimeNote: null,
          overtimeWorkDate: null,
          overtimeApprovalStatus: null,
          isHolidayWorkClaim: false,
          holidayWorkNote: null,
          holidayApprovalStatus: null,
          timeBonusReviewNote: null,
          hasRecurringOvertimeWarning: false,
          recurringOvertimeCount: 0,
          recurringOvertimeWarningText: null,
          linkedBlockerId: null,
          linkedBlockerCode: null,
          blockerPointsAlreadyEarned: 0,
          hasLinkedBlocker: false,
          projectCode: 'WP-CORE',
          estimatedPoints: { base: 10, priority: downgraded ? 0 : 5, timeBonus: 0 },
          noBeforeEvidenceDeclared: true,
          beforeEvidences: [],
          afterEvidences: [],
        },
      ],
    });

    apiClientMock.mockImplementation(async (url: string, opts?: any) => {
      if (url === '/points/reviews/summary') {
        return {
          data: {
            pendingCardsCount: 1,
            pendingTasksCount: 1,
            openAlertsCount: 0,
            directorPendingCount: 0,
            openDisputesCount: 0,
            totalActionableCount: 1,
            capabilities: {
              canReviewDaily: true,
              canViewAlerts: true,
              canActionAlerts: true,
              canDecideDirectorQueue: false,
              canReviewDisputes: true,
            },
          },
        };
      }
      if (url === '/points/reviews/tasks/additional_works/aw-quota-1/decision' && opts?.method === 'POST') {
        downgraded = true;
        return { data: { message: 'Tingkat prioritas berhasil diturunkan menjadi Normal.' } };
      }
      if (url.startsWith('/points/reviews/pending')) {
        if (downgraded) {
          return new Promise((resolve) => {
            resolvePendingRefresh = resolve;
          });
        }
        return { data: { cards: [buildPendingCard()] } };
      }
      return { data: {} };
    });

    const wrapper = mount(PointReviewsView, {
      global: { stubs: { TopBar: true, ToastPopup: true, EvidenceBeforeAfterCard: true } },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="daily-split-layout"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="exceeded-high-quota-warning"]').exists()).toBe(true);

    // Klik Turunkan ke Normal -> saat refresh berjalan di belakang layar, layout 2 kolom TETAP tampil (tidak berkedip/hilang)
    await wrapper.find('[data-testid="downgrade-priority-btn-aw-quota-1"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="daily-split-layout"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="task-item-aw-quota-1"]').exists()).toBe(true);

    // Selesaikan respons refresh senyap
    resolvePendingRefresh!({ data: { cards: [buildPendingCard()] } });
    await flushPromises();

    // Kartu tetap di tempat, peringatan hilang, dan sorotan hijau sementara tampil
    expect(wrapper.find('[data-testid="daily-split-layout"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="exceeded-high-quota-warning"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="task-item-aw-quota-1"]').classes()).toContain('is-just-updated');
    expect(wrapper.find('[data-testid="task-just-updated-badge-aw-quota-1"]').text()).toContain(
      'Prioritas diturunkan ke Normal',
    );
  });

  it('menampilkan dasar pemicu, fakta detailPayload, dan pop-up Lihat Laporan Harian Terkait pada tab Peringatan & Sorotan', async () => {
    apiClientMock.mockImplementation(async (url: string) => {
      if (url === '/points/reviews/summary') {
        return {
          data: {
            pendingCardsCount: 0,
            pendingTasksCount: 0,
            openAlertsCount: 1,
            directorPendingCount: 0,
            openDisputesCount: 0,
            totalActionableCount: 1,
            capabilities: {
              canReviewDaily: true,
              canViewAlerts: true,
              canActionAlerts: true,
              canDecideDirectorQueue: false,
              canReviewDisputes: true,
            },
          },
        };
      }
      if (url.startsWith('/points/reviews/pending')) {
        return { data: { cards: [] } };
      }
      if (url.startsWith('/points/reviews/alerts')) {
        return {
          data: {
            alerts: [
              {
                id: 'al-bagas-1',
                alertType: 'HIDDEN_RISK',
                status: 'OPEN',
                workDate: '2026-12-24',
                periodMonth: '2026-12',
                summaryTitle: 'Indikasi Risiko Disembunyikan pada spesifikasi penagihan PRJ-PORTAL',
                detailPayload: {
                  note: 'Tugas berlanjut berulang dalam kondisi Aman lalu mendadak terkendala tanpa Blocker sejak awal.',
                },
                dailyOverview: {
                  morningSubmittedAt: '2026-12-24T01:30:00.000Z',
                  morningTiming: 'ON_TIME',
                  eodSubmittedAt: '2026-12-24T10:00:00.000Z',
                  eodTiming: 'ON_TIME',
                  initialDailyStatus: 'AMBER',
                  finalDailyStatus: 'AMBER',
                  overrideReason: null,
                  zeroCommitmentReason: null,
                  commitments: [
                    {
                      id: 'c-bagas-1',
                      sequenceNo: 1,
                      taskText: 'Finalisasi spesifikasi penagihan PRJ-PORTAL',
                      outcome: 'PARTIALLY_COMPLETED',
                      outcomeReason: null,
                      continuation: 'CONTINUE',
                      continuationReason: 'Masih menunggu tabel tarif pajak final dari Finance',
                      weight: 'MEDIUM',
                      priorityLevel: 'NORMAL',
                      weightApprovalStatus: 'APPROVED',
                      isCarryOver: true,
                      carryOverDaysCount: 1,
                    },
                  ],
                  additionalWorks: [],
                  overtimeReports: [],
                },
                reviewNote: null,
                reviewedAt: null,
                reviewedByName: null,
                directorDecisionNote: null,
                directorDecidedAt: null,
                directorDecidedByName: null,
                subject: {
                  userId: 'u-bagas',
                  fullName: 'Bagas Saputra',
                  jobTitle: 'Product Manager',
                  division: 'Delivery',
                  divisionLabel: 'Delivery',
                },
              },
            ],
          },
        };
      }
      return { data: {} };
    });

    const wrapper = mount(PointReviewsView, {
      global: { stubs: { TopBar: true, ToastPopup: true, EvidenceBeforeAfterCard: true } },
    });
    await flushPromises();

    await wrapper.find('[data-testid="tab-alerts"]').trigger('click');
    await flushPromises();

    const evidenceBox = wrapper.find('[data-testid="alert-evidence-al-bagas-1"]');
    expect(evidenceBox.exists()).toBe(true);
    expect(evidenceBox.text()).toContain('Mengapa peringatan ini muncul:');
    expect(evidenceBox.text()).toContain('Peringatan ini belum memotong poin');
    expect(evidenceBox.text()).toContain(
      'Tugas berlanjut berulang dalam kondisi Aman lalu mendadak terkendala tanpa Blocker sejak awal.',
    );

    await wrapper.find('[data-testid="alert-overview-btn-al-bagas-1"]').trigger('click');
    await flushPromises();
    const overviewModal = wrapper.find('[data-testid="daily-overview-modal"]');
    expect(overviewModal.exists()).toBe(true);
    expect(overviewModal.text()).toContain('Bagas Saputra');
    expect(overviewModal.text()).toContain('YELLOW (Waspada)');
    expect(overviewModal.text()).toContain('Masih menunggu tabel tarif pajak final dari Finance');
  });

  it('menampilkan pratinjau selisih poin otomatis (termasuk bonus prioritas tinggi) pada modal Revisi / Koreksi Poin Tugas', async () => {
    apiClientMock.mockImplementation(async (url: string) => {
      if (url === '/points/reviews/summary') {
        return {
          data: {
            pendingCardsCount: 0,
            pendingTasksCount: 0,
            openAlertsCount: 0,
            directorPendingCount: 0,
            openDisputesCount: 0,
            totalActionableCount: 0,
            capabilities: {
              canReviewDaily: true,
              canViewAlerts: true,
              canActionAlerts: true,
              canDecideDirectorQueue: false,
              canReviewDisputes: true,
            },
          },
        };
      }
      if (url.startsWith('/points/reviews/reviewed')) {
        return {
          data: {
            policyTimeBonus: { overtimeBonusPoints: 5, holidayWorkBonusPoints: 5 },
            policyPointScale: {
              basePoints: { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 },
              priorityBonusLowMedium: 5,
              priorityBonusHighVeryHigh: 10,
            },
            cards: [
              {
                dailyRecordId: 'rec-prev-1',
                workDate: '2026-12-27',
                employee: {
                  userId: 'u-aditya',
                  fullName: 'Aditya Nugroho',
                  jobTitle: 'Frontend Developer',
                  division: 'Engineering',
                  divisionLabel: 'Engineering',
                },
                totalReviewedItems: 1,
                items: [
                  {
                    entityType: 'additional_works',
                    entityId: 'aw-prev-1',
                    workDate: '2026-12-27',
                    sequenceNo: null,
                    taskText: 'Perbaiki galat tombol simpan di layar ponsel',
                    reason: 'NEWLY_ASSIGNED',
                    assignedByName: 'Arif Budiman',
                    outcome: 'COMPLETED',
                    outcomeReason: null,
                    currentWeight: 'MEDIUM',
                    weight: 'MEDIUM',
                    approvedWeight: 'MEDIUM',
                    weightApprovalStatus: 'APPROVED',
                    weightReviewNote: null,
                    priorityLevel: 'HIGH',
                    hasTimeBonusClaim: false,
                    isOvertimeClaim: false,
                    isHolidayWorkClaim: false,
                    overtimeApprovalStatus: null,
                    holidayApprovalStatus: null,
                    totalEarnedPointsForTask: 15,
                    projectCode: 'WP-CORE',
                    noBeforeEvidenceDeclared: false,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                ],
              },
            ],
          },
        };
      }
      return { data: {} };
    });

    const wrapper = mount(PointReviewsView, {
      global: { stubs: { TopBar: true, ToastPopup: true, EvidenceBeforeAfterCard: true } },
    });
    await flushPromises();

    await wrapper.find('[data-testid="daily-mode-reviewed-btn"]').trigger('click');
    await flushPromises();
    await wrapper.find('[data-testid="post-review-adjust-btn-aw-prev-1"]').trigger('click');
    await flushPromises();

    await wrapper.find('#post-rev-weight').setValue('HIGH');
    const previewBox = wrapper.find('[data-testid="post-adjust-auto-preview"]');
    expect(previewBox.exists()).toBe(true);
    expect(previewBox.text()).toContain('+15 poin');
    expect(previewBox.text()).toContain('poin dasar +10');
    expect(previewBox.text()).toContain('bonus prioritas tinggi +5');
    expect(wrapper.find('[data-testid="post-adjust-save-example"]').exists()).toBe(true);
  });

  it('Fase 4: menampilkan banner fallback AI, pembanding AI, dan kombinasi bobot Sah Otomatis AI + klaim tanggal merah menunggu', async () => {
    apiClientMock.mockImplementation(async (url: string) => {
      if (url.startsWith('/points/reviews/summary')) {
        return {
          data: {
            pendingCardsCount: 1,
            pendingTasksCount: 2,
            openAlertsCount: 0,
            directorPendingCount: 0,
            openDisputesCount: 0,
            totalActionableCount: 1,
            capabilities: {
              canReviewDaily: true,
              canViewAlerts: false,
              canActionAlerts: false,
              canDecideDirectorQueue: false,
              canReviewDisputes: false,
            },
          },
        };
      }
      if (url.startsWith('/points/reviews/pending')) {
        return {
          data: {
            validationMode: 'MODE_2_AI',
            aiFallbackActive: true,
            cards: [
              {
                dailyRecordId: 'rec-ai-1',
                workDate: '2026-12-28',
                eodSubmittedAt: '2026-12-28T10:00:00Z',
                employee: {
                  userId: 'u-1',
                  fullName: 'Aditya Nugroho',
                  email: 'adit@dutamedia.com',
                  jobTitle: 'Frontend Developer',
                  division: 'Engineering',
                  divisionLabel: 'Engineering',
                },
                pendingWeightCount: 1,
                pendingTimeClaimCount: 1,
                totalPendingItems: 2,
                hasAnyRecurringOvertimeWarning: false,
                items: [
                  {
                    entityType: 'commitments',
                    entityId: 'cmt-ai-diff',
                    sequenceNo: 1,
                    taskText: 'Perbaikan tampilan form profil',
                    reason: null,
                    assignedByName: null,
                    outcome: 'COMPLETED',
                    outcomeReason: 'Selesai',
                    isCarryOver: false,
                    carryOverDaysCount: 0,
                    weight: 'HIGH',
                    approvedWeight: null,
                    weightApprovalStatus: 'PENDING',
                    weightAutoApprovedByAi: false,
                    aiRecommendedWeight: 'MEDIUM',
                    aiConfidence: 88,
                    aiReason: 'Sesuai contoh perbaikan UI standar.',
                    aiReviewTriggers: ['AI_WEIGHT_MISMATCH'],
                    weightReviewNote: null,
                    priorityLevel: 'NORMAL',
                    isOvertimeClaim: false,
                    overtimeNote: null,
                    overtimeWorkDate: null,
                    overtimeApprovalStatus: null,
                    isHolidayWorkClaim: false,
                    holidayWorkNote: null,
                    holidayApprovalStatus: null,
                    timeBonusReviewNote: null,
                    hasRecurringOvertimeWarning: false,
                    recurringOvertimeCount: 0,
                    recurringOvertimeWarningText: null,
                    linkedBlockerId: null,
                    hasLinkedBlocker: false,
                    reviewReasons: ['Bobot pilihan karyawan berbeda dari saran pembanding AI'],
                    projectCode: null,
                    estimatedPoints: { base: 20, priority: 0, timeBonus: 0 },
                    noBeforeEvidenceDeclared: false,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                  {
                    entityType: 'commitments',
                    entityId: 'cmt-ai-hol',
                    sequenceNo: 2,
                    taskText: 'Siaga pemulihan layanan hari libur',
                    reason: null,
                    assignedByName: null,
                    outcome: 'COMPLETED',
                    outcomeReason: 'Aman',
                    isCarryOver: false,
                    carryOverDaysCount: 0,
                    weight: 'MEDIUM',
                    approvedWeight: 'MEDIUM',
                    weightApprovalStatus: 'APPROVED',
                    weightAutoApprovedByAi: true,
                    aiRecommendedWeight: 'MEDIUM',
                    aiConfidence: 91,
                    aiReason: 'Sesuai acuan.',
                    aiReviewTriggers: [],
                    weightReviewNote: null,
                    priorityLevel: 'NORMAL',
                    isOvertimeClaim: false,
                    overtimeNote: null,
                    overtimeWorkDate: null,
                    overtimeApprovalStatus: null,
                    isHolidayWorkClaim: true,
                    holidayWorkNote: 'Bekerja pada tanggal merah',
                    holidayApprovalStatus: 'PENDING',
                    timeBonusReviewNote: null,
                    hasRecurringOvertimeWarning: false,
                    recurringOvertimeCount: 0,
                    recurringOvertimeWarningText: null,
                    linkedBlockerId: null,
                    hasLinkedBlocker: false,
                    reviewReasons: ['Klaim Kerja Tanggal Merah (+5 poin)'],
                    projectCode: null,
                    estimatedPoints: { base: 10, priority: 0, timeBonus: 5 },
                    noBeforeEvidenceDeclared: false,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                ],
              },
            ],
          },
        };
      }
      return { data: {} };
    });

    const wrapper = mount(PointReviewsView, {
      global: { stubs: { TopBar: true, ToastPopup: true, EvidenceBeforeAfterCard: true } },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="review-ai-fallback-banner"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="ai-comparison-box"]').text()).toContain('Pembanding AI: Medium (88%)');
    expect(wrapper.find('[data-testid="weight-settled-badge-cmt-ai-hol"]').text()).toContain(
      'Sah Otomatis (Sesuai AI)',
    );
    expect(wrapper.find('[data-testid="approve-weight-btn-cmt-ai-hol"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="time-claim-box-cmt-ai-hol"]').exists()).toBe(true);
  });

  it('fallback reviewReasons untuk laporan lembur pada MODE_2_AI tidak menulis Mode Manual Atasan', async () => {
    apiClientMock.mockImplementation(async (url: string) => {
      if (url === '/points/reviews/summary') {
        return {
          data: {
            pendingCardsCount: 1,
            pendingTasksCount: 1,
            openAlertsCount: 0,
            directorPendingCount: 0,
            openDisputesCount: 0,
            totalActionableCount: 1,
            capabilities: {
              canReviewDaily: true,
              canViewAlerts: true,
              canActionAlerts: true,
              canDecideDirectorQueue: false,
              canReviewDisputes: true,
            },
          },
        };
      }
      if (url.startsWith('/points/reviews/pending')) {
        return {
          data: {
            validationMode: 'MODE_2_AI',
            aiFallbackActive: false,
            cards: [
              {
                dailyRecordId: 'rec-ot-fe',
                workDate: '2026-12-29',
                employee: {
                  userId: 'emp-1',
                  fullName: 'Aditya Nugroho',
                  jobTitle: 'Frontend Developer',
                  function: 'Engineering',
                },
                items: [
                  {
                    entityType: 'overtime_reports',
                    entityId: 'ot-fe-1',
                    sequenceNo: null,
                    taskText: 'Perbaikan error tombol unduh di ponsel',
                    reason: null,
                    assignedByName: null,
                    outcome: 'COMPLETED',
                    outcomeReason: 'Selesai',
                    isCarryOver: false,
                    carryOverDaysCount: 0,
                    weight: 'LOW',
                    approvedWeight: null,
                    weightApprovalStatus: 'PENDING',
                    weightAutoApprovedByAi: false,
                    aiRecommendedWeight: 'LOW',
                    aiConfidence: 95,
                    aiReason: 'Tugas ringan.',
                    aiReviewTriggers: [],
                    weightReviewNote: null,
                    priorityLevel: 'NORMAL',
                    isOvertimeClaim: true,
                    overtimeNote: 'Mendesak',
                    overtimeWorkDate: '2026-12-29',
                    overtimeApprovalStatus: 'PENDING',
                    isHolidayWorkClaim: false,
                    holidayWorkNote: null,
                    holidayApprovalStatus: null,
                    timeBonusReviewNote: null,
                    hasRecurringOvertimeWarning: false,
                    recurringOvertimeCount: 0,
                    recurringOvertimeWarningText: null,
                    linkedBlockerId: null,
                    hasLinkedBlocker: false,
                    reviewReasons: [],
                    projectCode: null,
                    estimatedPoints: { base: 5, priority: 0, timeBonus: 5 },
                    noBeforeEvidenceDeclared: true,
                    beforeEvidences: [],
                    afterEvidences: [],
                  },
                ],
              },
            ],
          },
        };
      }
      return { data: {} };
    });

    const wrapper = mount(PointReviewsView, {
      global: { stubs: { TopBar: true, ToastPopup: true, EvidenceBeforeAfterCard: true } },
    });
    await flushPromises();

    const reasonText = wrapper.find('[data-testid="task-review-reasons-ot-fe-1"]').text();
    expect(reasonText).toContain('Kesesuaian bobot laporan lembur (selalu diperiksa atasan)');
    expect(reasonText).not.toContain('Mode Manual Atasan');
  });
});
