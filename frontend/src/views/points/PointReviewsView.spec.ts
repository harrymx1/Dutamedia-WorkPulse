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

    // Kartu harian tampil dengan peringatan K-03C dan info K-07
    expect(wrapper.find('[data-testid="daily-card-rec-1"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="k03c-recurring-warning"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="k07-blocker-info"]').exists()).toBe(true);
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
});
