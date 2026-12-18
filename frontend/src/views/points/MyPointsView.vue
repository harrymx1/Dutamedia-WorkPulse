<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import TopBar from '../../components/TopBar.vue';
import ToastPopup from '../../components/ToastPopup.vue';
import { apiClient } from '../../api/client';
import {
  AlertCircle,
  Award,
  CalendarDays,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquareWarning,
  RefreshCw,
  Send,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-vue-next';

interface ExistingDisputeBrief {
  id: string;
  status: string;
  disputeReason: string;
  reviewerNote: string | null;
  escalationReason: string | null;
  escalationResolutionNote: string | null;
  pointsAdjustmentDelta: number;
}

interface PointTransactionItem {
  id: string;
  workDate: string;
  periodMonth: string;
  sourceType: string;
  pointsDelta: number;
  status: string;
  projectCode: string | null;
  reasonCategory: string;
  reasonNote: string;
  actorName: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  createdAt: string;
  canDispute: boolean;
  canEscalate: boolean;
  disputeWindowWorkdays: number;
  existingDispute: ExistingDisputeBrief | null;
}

interface MyDisputeRow {
  id: string;
  ledgerEntryId: string | null;
  workDate: string;
  periodMonth: string;
  status: string;
  disputeReason: string;
  evidenceUrl: string | null;
  assignedReviewerName: string | null;
  reviewerNote: string | null;
  reviewedAt: string | null;
  escalatedToName: string | null;
  escalationReason: string | null;
  escalationResolutionNote: string | null;
  escalationResolvedByName: string | null;
  pointsAdjustmentDelta: number;
  createdAt: string;
  canEscalate: boolean;
}

interface MyPointReport {
  periodMonth: string;
  isClosed: boolean;
  lockedAt: string | null;
  disputeWindowWorkdays: number;
  summary: {
    grossPositivePoints: number;
    totalPenaltyPoints: number;
    penaltyCount: number;
    netPoints: number;
    monthlyTargetPoints: number;
    isExempt: boolean;
    achievementPercent: number;
    performanceCategory: string;
  };
  targetDetails: {
    targetTierSummary: string;
    totalCalendarWorkdaysInMonth: number;
    holidayCountInMonth: number;
    leaveDaysCount: number;
    exemptionDaysCount: number;
    activeWorkdays: number;
  };
  pendingApproval: {
    pendingManagerCount: number;
    pendingManagerPotentialPoints: number;
    pendingDirectorCount: number;
  };
  breakdown: {
    dailyOutput: number;
    overtimeAndHoliday: number;
    blockerAndSupport: number;
    discipline: number;
    manualAndReversal: number;
    penalties: number;
  };
  transactions: PointTransactionItem[];
  myDisputes: MyDisputeRow[];
}

const SOURCE_LABELS: Record<string, string> = {
  OUTPUT_BASE: 'Hasil Kerja Harian (Selesai)',
  OUTPUT_PARTIAL: 'Hasil Kerja Harian (Sebagian)',
  PRIORITY_BONUS: 'Bonus Prioritas Tinggi',
  OVERTIME_BONUS: 'Tambahan Lembur',
  HOLIDAY_WORK_BONUS: 'Tambahan Kerja Tanggal Merah',
  BLOCKER_PIC: 'Penyelesaian Blocker (PIC)',
  BLOCKER_FAST_BONUS: 'Bonus Cepat Tanggap Blocker',
  BLOCKER_SUPPORT: 'Beri Bantuan Rekan (Blocker)',
  DISCIPLINE_ONTIME: 'Disiplin Laporan Harian',
  PENALTY_NOSUB: 'Pengurangan Tidak Lapor',
  PENALTY_CARRYOVER: 'Pengurangan Carry-Over Tanpa Blocker',
  PENALTY_SLA_BREACH: 'Pengurangan Blocker Lewat Batas Waktu',
  PENALTY_PAUSE_OVERDUE: 'Pengurangan Jeda Internal Lewat Janji',
  PENALTY_INTEGRITY: 'Pengurangan Pelanggaran Integritas',
  MANUAL_ADJUSTMENT: 'Penyesuaian Manual Atasan',
  PROJECT_CONTRIBUTION: 'Penyesuaian Kontribusi Proyek (PM)',
  CORRECTION_REVERSAL: 'Penyesuaian / Pembalikan Poin',
};

const LEDGER_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  APPROVED: { label: 'Sah / Disetujui', cls: 'green' },
  PENDING_MANAGER_REVIEW: { label: 'Menunggu Persetujuan Atasan', cls: 'amber' },
  PENDING_DIRECTOR_APPROVAL: { label: 'Menunggu Keputusan Direktur', cls: 'amber' },
  REJECTED: { label: 'Ditolak', cls: 'red' },
  REVERSED: { label: 'Dibatalkan', cls: 'neutral' },
};

const DISPUTE_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  OPEN: { label: 'Klarifikasi Menunggu Atasan', cls: 'amber' },
  ESCALATED: { label: 'Banding Menunggu N+2 / HRGA', cls: 'amber' },
  RESOLVED_ACCEPTED: { label: 'Klarifikasi Diterima', cls: 'green' },
  RESOLVED_REJECTED: { label: 'Klarifikasi Ditolak', cls: 'red' },
  ESCALATION_ACCEPTED: { label: 'Banding Diterima', cls: 'green' },
  ESCALATION_REJECTED: { label: 'Banding Ditolak', cls: 'neutral' },
};

function getCurrentMonthJakarta(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
  return parts.slice(0, 7);
}

const selectedMonth = ref<string>(getCurrentMonthJakarta());
const txFilter = ref<'ALL' | 'POSITIVE' | 'NEGATIVE' | 'PENDING'>('ALL');
const loading = ref(false);
const submitting = ref(false);

const report = ref<MyPointReport>({
  periodMonth: selectedMonth.value,
  isClosed: false,
  lockedAt: null,
  disputeWindowWorkdays: 2,
  summary: {
    grossPositivePoints: 0,
    totalPenaltyPoints: 0,
    penaltyCount: 0,
    netPoints: 0,
    monthlyTargetPoints: 0,
    isExempt: false,
    achievementPercent: 0,
    performanceCategory: 'Di Bawah Standar',
  },
  targetDetails: {
    targetTierSummary: '-',
    totalCalendarWorkdaysInMonth: 0,
    holidayCountInMonth: 0,
    leaveDaysCount: 0,
    exemptionDaysCount: 0,
    activeWorkdays: 0,
  },
  pendingApproval: {
    pendingManagerCount: 0,
    pendingManagerPotentialPoints: 0,
    pendingDirectorCount: 0,
  },
  breakdown: {
    dailyOutput: 0,
    overtimeAndHoliday: 0,
    blockerAndSupport: 0,
    discipline: 0,
    manualAndReversal: 0,
    penalties: 0,
  },
  transactions: [],
  myDisputes: [],
});

// Toast
const toastMessage = ref('');
const errorMessage = ref('');
let toastTimer: ReturnType<typeof setTimeout> | null = null;

function showToast(msg: string, isError = false) {
  if (isError) {
    errorMessage.value = msg;
    toastMessage.value = '';
  } else {
    toastMessage.value = msg;
    errorMessage.value = '';
  }
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastMessage.value = '';
    errorMessage.value = '';
  }, 4200);
}

// Modal Ajukan Klarifikasi (2 Hari Kerja)
const disputeModal = ref<{
  open: boolean;
  entry: PointTransactionItem | null;
  reason: string;
  evidenceUrl: string;
}>({
  open: false,
  entry: null,
  reason: '',
  evidenceUrl: '',
});

// Modal Ajukan Banding Lanjutan (N+2 / HRGA)
const escalateModal = ref<{
  open: boolean;
  disputeId: string | null;
  workDate: string;
  reviewerNote: string;
  reason: string;
}>({
  open: false,
  disputeId: null,
  workDate: '',
  reviewerNote: '',
  reason: '',
});

function formatDateId(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T12:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(d);
}

function getCategoryClass(category: string): string {
  switch (category) {
    case 'Sangat Baik':
      return 'cat-excellent';
    case 'Baik':
      return 'cat-good';
    case 'Perlu Pembinaan':
      return 'cat-coaching';
    case 'Dikecualikan':
      return 'cat-exempt';
    default:
      return 'cat-low';
  }
}

const filteredTransactions = computed(() => {
  const list = report.value.transactions || [];
  if (txFilter.value === 'POSITIVE') {
    return list.filter((t) => t.status === 'APPROVED' && t.pointsDelta > 0);
  }
  if (txFilter.value === 'NEGATIVE') {
    return list.filter((t) => t.pointsDelta < 0 || t.status === 'REJECTED');
  }
  if (txFilter.value === 'PENDING') {
    return list.filter(
      (t) =>
        t.status === 'PENDING_MANAGER_REVIEW' || t.status === 'PENDING_DIRECTOR_APPROVAL',
    );
  }
  return list;
});

async function loadMyPoints() {
  loading.value = true;
  try {
    const res = await apiClient<MyPointReport>(
      `/points/me?periodMonth=${encodeURIComponent(selectedMonth.value)}`,
    );
    if (res?.data) {
      report.value = res.data;
    }
  } catch (err: any) {
    showToast(err?.message || 'Gagal memuat rapor poin bulanan Anda.', true);
  } finally {
    loading.value = false;
  }
}

function openDisputeModal(entry: PointTransactionItem) {
  disputeModal.value = {
    open: true,
    entry,
    reason: '',
    evidenceUrl: '',
  };
}

async function submitDispute() {
  const m = disputeModal.value;
  if (!m.entry) return;
  if (m.reason.trim().length < 10) {
    showToast('Alasan klarifikasi wajib diisi minimal 10 karakter.', true);
    return;
  }

  submitting.value = true;
  try {
    const res = await apiClient<{ message?: string }>('/points/me/disputes', {
      method: 'POST',
      body: JSON.stringify({
        ledgerEntryId: m.entry.id,
        disputeReason: m.reason.trim(),
        ...(m.evidenceUrl.trim() ? { evidenceUrl: m.evidenceUrl.trim() } : {}),
      }),
    });
    showToast(res?.data?.message || 'Pengajuan klarifikasi berhasil dikirim.');
    disputeModal.value.open = false;
    await loadMyPoints();
  } catch (err: any) {
    showToast(err?.message || 'Gagal mengirim pengajuan klarifikasi.', true);
  } finally {
    submitting.value = false;
  }
}

function openEscalateModal(params: {
  disputeId: string;
  workDate: string;
  reviewerNote?: string | null;
}) {
  escalateModal.value = {
    open: true,
    disputeId: params.disputeId,
    workDate: params.workDate,
    reviewerNote: params.reviewerNote || '-',
    reason: '',
  };
}

async function submitEscalate() {
  const m = escalateModal.value;
  if (!m.disputeId) return;
  if (m.reason.trim().length < 10) {
    showToast('Alasan banding lanjutan wajib diisi minimal 10 karakter.', true);
    return;
  }

  submitting.value = true;
  try {
    const res = await apiClient<{ message?: string }>(
      `/points/me/disputes/${m.disputeId}/escalate`,
      {
        method: 'POST',
        body: JSON.stringify({ escalationReason: m.reason.trim() }),
      },
    );
    showToast(res?.data?.message || 'Banding lanjutan berhasil diteruskan.');
    escalateModal.value.open = false;
    await loadMyPoints();
  } catch (err: any) {
    showToast(err?.message || 'Gagal mengajukan banding lanjutan.', true);
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadMyPoints();
});
</script>

<template>
  <div class="page-wrap">
    <TopBar breadcrumb="Workspace / Rapor Poin Saya" />
    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = ''"
      @clear-error="errorMessage = ''"
    />

    <div class="page-content">
      <header class="page-header">
        <div>
          <span class="eyebrow">RAPOR PERFORMA PRIBADI</span>
          <h1>Rapor Poin Saya</h1>
          <p class="subtitle">
            Pantau perolehan poin kinerja harian, rincian pengurangan, target bulanan aktif sesuai hari kerja Anda, serta ajukan klarifikasi dalam batas {{ report.disputeWindowWorkdays }} hari kerja bila ada perbedaan catatan.
          </p>
        </div>

        <div class="header-controls">
          <div class="month-picker">
            <CalendarDays :size="15" />
            <input
              v-model="selectedMonth"
              type="month"
              aria-label="Pilih Bulan Periode"
              data-testid="month-picker-input"
              @change="loadMyPoints"
            />
          </div>
          <span
            class="period-badge"
            :class="report.isClosed ? 'is-closed' : 'is-open'"
            data-testid="period-status-badge"
          >
            <Lock v-if="report.isClosed" :size="13" />
            <Clock v-else :size="13" />
            <span>{{ report.isClosed ? 'Sudah Tutup Buku' : 'Periode Berjalan' }}</span>
          </span>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="loading"
            @click="loadMyPoints"
          >
            <RefreshCw :size="14" :class="{ spin: loading }" />
            <span>Muat Ulang</span>
          </button>
        </div>
      </header>

      <!-- 3 ANGKA UTAMA RAPOR INDIVIDU -->
      <section class="report-three-cards" data-testid="my-points-three-cards">
        <div class="r-card card-positive">
          <div class="rc-top">
            <span class="rc-label">Poin Kinerja (+)</span>
            <TrendingUp :size="18" class="text-green" />
          </div>
          <div class="rc-number text-green" data-testid="gross-positive-points">
            +{{ report.summary.grossPositivePoints }}
          </div>
          <div class="rc-foot">
            Hasil kerja +{{ report.breakdown.dailyOutput }} · Lembur/Libur +{{ report.breakdown.overtimeAndHoliday }} · Blocker +{{ report.breakdown.blockerAndSupport }} · Disiplin +{{ report.breakdown.discipline }}
          </div>
        </div>

        <div class="r-card card-penalty">
          <div class="rc-top">
            <span class="rc-label">Pengurangan (-)</span>
            <TrendingDown :size="18" class="text-red" />
          </div>
          <div
            class="rc-number"
            :class="report.summary.totalPenaltyPoints > 0 ? 'text-red' : ''"
            data-testid="total-penalty-points"
          >
            {{ report.summary.totalPenaltyPoints > 0 ? `-${report.summary.totalPenaltyPoints}` : '0' }}
          </div>
          <div class="rc-foot">
            {{
              report.summary.penaltyCount > 0
                ? `${report.summary.penaltyCount} catatan pengurangan bulan ini`
                : 'Tidak ada pengurangan poin bulan ini'
            }}
          </div>
        </div>

        <div class="r-card card-net">
          <div class="rc-top">
            <span class="rc-label">Skor Bersih &amp; % Target</span>
            <span
              class="category-pill"
              :class="getCategoryClass(report.summary.performanceCategory)"
              data-testid="performance-category-badge"
            >
              <Award :size="12" />
              <span>{{ report.summary.performanceCategory }}</span>
            </span>
          </div>
          <div class="rc-net-row">
            <strong class="rc-number" data-testid="net-points">{{ report.summary.netPoints }}</strong>
            <span v-if="!report.summary.isExempt" class="rc-target-text">
              / {{ report.summary.monthlyTargetPoints }} poin ({{ report.summary.achievementPercent }}%)
            </span>
            <span v-else class="rc-target-text">Dikecualikan dari target bulanan</span>
          </div>
          <div v-if="!report.summary.isExempt" class="progress-track">
            <div
              class="progress-fill"
              :style="{ width: `${Math.min(100, report.summary.achievementPercent)}%` }"
            ></div>
          </div>
        </div>
      </section>

      <!-- KOTAK MENUNGGU PERSETUJUAN ATASAN (Keputusan #6) -->
      <section
        v-if="
          report.pendingApproval.pendingManagerCount > 0 ||
          report.pendingApproval.pendingDirectorCount > 0
        "
        class="pending-banner"
        data-testid="pending-approval-banner"
      >
        <Clock :size="18" class="text-amber" />
        <div>
          <div class="pb-title">Menunggu Persetujuan Atasan</div>
          <div class="pb-desc">
            <template v-if="report.pendingApproval.pendingManagerCount > 0">
              Terdapat <strong>{{ report.pendingApproval.pendingManagerCount }}</strong> catatan hasil kerja/klaim waktu dengan potensi
              <strong>+{{ report.pendingApproval.pendingManagerPotentialPoints }} poin</strong> yang sedang menunggu pemeriksaan atasan Anda.
            </template>
            <template v-if="report.pendingApproval.pendingDirectorCount > 0">
              ({{ report.pendingApproval.pendingDirectorCount }} catatan menunggu keputusan Direktur.)
            </template>
          </div>
        </div>
      </section>

      <!-- TRANSPARANSI TARGET BULANAN DINAMIS -->
      <section class="panel target-panel" data-testid="target-transparency-panel">
        <div class="panel-head">
          <h2>Rincian Target Poin Bulan {{ report.periodMonth }}</h2>
          <span class="tier-badge">{{ report.targetDetails.targetTierSummary }}</span>
        </div>
        <div class="target-stats-grid">
          <div class="ts-item">
            <span class="ts-label">Hari Kerja Kalender</span>
            <strong>{{ report.targetDetails.totalCalendarWorkdaysInMonth }} hari</strong>
          </div>
          <div class="ts-item">
            <span class="ts-label">Hari Libur Kantor</span>
            <strong>-{{ report.targetDetails.holidayCountInMonth }} hari</strong>
          </div>
          <div class="ts-item">
            <span class="ts-label">Cuti Resmi</span>
            <strong>-{{ report.targetDetails.leaveDaysCount }} hari</strong>
          </div>
          <div class="ts-item">
            <span class="ts-label">Dispensasi Resmi</span>
            <strong>-{{ report.targetDetails.exemptionDaysCount }} hari</strong>
          </div>
          <div class="ts-item highlight">
            <span class="ts-label">Hari Kerja Aktif Anda</span>
            <strong>{{ report.targetDetails.activeWorkdays }} hari</strong>
          </div>
          <div class="ts-item highlight">
            <span class="ts-label">Target Aktif Bulan Ini</span>
            <strong>
              {{
                report.summary.isExempt
                  ? 'Dikecualikan'
                  : `${report.summary.monthlyTargetPoints} poin`
              }}
            </strong>
          </div>
        </div>
      </section>

      <!-- RIWAYAT TRANSAKSI POIN (+ / -) -->
      <section class="panel" data-testid="transactions-panel">
        <div class="panel-head">
          <div>
            <h2>Riwayat Transaksi Poin ({{ filteredTransactions.length }})</h2>
            <p class="panel-sub">
              Semua catatan poin tersimpan permanen. Anda dapat mengajukan klarifikasi dalam batas {{ report.disputeWindowWorkdays }} hari kerja sejak transaksi dicatat.
            </p>
          </div>
          <div class="filter-pills">
            <button
              type="button"
              class="filter-pill"
              :class="{ active: txFilter === 'ALL' }"
              @click="txFilter = 'ALL'"
            >
              Semua
            </button>
            <button
              type="button"
              class="filter-pill"
              :class="{ active: txFilter === 'POSITIVE' }"
              @click="txFilter = 'POSITIVE'"
            >
              Penambahan (+)
            </button>
            <button
              type="button"
              class="filter-pill"
              :class="{ active: txFilter === 'NEGATIVE' }"
              @click="txFilter = 'NEGATIVE'"
            >
              Pengurangan (-)
            </button>
            <button
              type="button"
              class="filter-pill"
              :class="{ active: txFilter === 'PENDING' }"
              @click="txFilter = 'PENDING'"
            >
              Menunggu
            </button>
          </div>
        </div>

        <div v-if="loading" class="empty-box">
          <Clock :size="22" />
          <p>Memuat riwayat poin Anda...</p>
        </div>

        <div v-else-if="filteredTransactions.length === 0" class="empty-box">
          <CheckCircle2 :size="24" class="text-green" />
          <p>Belum ada catatan transaksi poin pada filter dan bulan ini.</p>
        </div>

        <div v-else class="tx-list">
          <article
            v-for="tx in filteredTransactions"
            :key="tx.id"
            class="tx-row"
            :data-testid="`tx-row-${tx.id}`"
          >
            <div class="tx-main">
              <div class="tx-kicker">
                <span class="tx-date">{{ formatDateId(tx.workDate) }}</span>
                <span class="tx-source">{{ SOURCE_LABELS[tx.sourceType] || tx.sourceType }}</span>
                <span class="pill" :class="LEDGER_STATUS_LABELS[tx.status]?.cls || 'neutral'">
                  {{ LEDGER_STATUS_LABELS[tx.status]?.label || tx.status }}
                </span>
                <span v-if="tx.projectCode" class="pill neutral">Proyek {{ tx.projectCode }}</span>
              </div>
              <p class="tx-note">{{ tx.reasonNote }}</p>

              <!-- Info klarifikasi bila ada -->
              <div v-if="tx.existingDispute" class="tx-dispute-strip">
                <span
                  class="pill"
                  :class="DISPUTE_STATUS_LABELS[tx.existingDispute.status]?.cls || 'neutral'"
                >
                  {{ DISPUTE_STATUS_LABELS[tx.existingDispute.status]?.label || tx.existingDispute.status }}
                </span>
                <span v-if="tx.existingDispute.reviewerNote" class="tx-dispute-note">
                  Catatan peninjau: "{{ tx.existingDispute.reviewerNote }}"
                </span>
                <button
                  v-if="tx.canEscalate"
                  type="button"
                  class="btn btn-secondary btn-xs"
                  :data-testid="`escalate-btn-${tx.existingDispute.id}`"
                  @click="
                    openEscalateModal({
                      disputeId: tx.existingDispute.id,
                      workDate: tx.workDate,
                      reviewerNote: tx.existingDispute.reviewerNote,
                    })
                  "
                >
                  <AlertCircle :size="12" />
                  <span>Ajukan Banding (N+2 / HRGA)</span>
                </button>
              </div>
            </div>

            <div class="tx-right">
              <div
                class="tx-delta"
                :class="
                  tx.pointsDelta > 0
                    ? 'text-green'
                    : tx.pointsDelta < 0
                      ? 'text-red'
                      : 'text-muted'
                "
              >
                {{ tx.pointsDelta > 0 ? `+${tx.pointsDelta}` : tx.pointsDelta }}
              </div>
              <button
                v-if="tx.canDispute"
                type="button"
                class="btn btn-secondary btn-xs"
                :data-testid="`dispute-btn-${tx.id}`"
                @click="openDisputeModal(tx)"
              >
                <MessageSquareWarning :size="12" />
                <span>Ajukan Klarifikasi</span>
              </button>
            </div>
          </article>
        </div>
      </section>

      <!-- DAFTAR KLARIFIKASI & BANDING SAYA -->
      <section
        v-if="report.myDisputes.length > 0"
        class="panel"
        data-testid="my-disputes-panel"
      >
        <div class="panel-head">
          <h2>Status Klarifikasi &amp; Banding Saya ({{ report.myDisputes.length }})</h2>
        </div>
        <div class="tx-list">
          <article
            v-for="d in report.myDisputes"
            :key="d.id"
            class="dispute-item"
            :data-testid="`my-dispute-${d.id}`"
          >
            <div class="tx-kicker">
              <span class="tx-date">{{ formatDateId(d.workDate) }}</span>
              <span class="pill" :class="DISPUTE_STATUS_LABELS[d.status]?.cls || 'neutral'">
                {{ DISPUTE_STATUS_LABELS[d.status]?.label || d.status }}
              </span>
              <span v-if="d.pointsAdjustmentDelta !== 0" class="pill green">
                Penyesuaian: {{ d.pointsAdjustmentDelta > 0 ? `+${d.pointsAdjustmentDelta}` : d.pointsAdjustmentDelta }} Poin
              </span>
            </div>
            <p class="tx-note"><strong>Alasan Anda:</strong> {{ d.disputeReason }}</p>
            <p v-if="d.reviewerNote" class="tx-note">
              <strong>Tanggapan Peninjau ({{ d.assignedReviewerName || 'Atasan' }}):</strong>
              {{ d.reviewerNote }}
            </p>
            <p v-if="d.escalationReason" class="tx-note">
              <strong>Alasan Banding Lanjutan:</strong> {{ d.escalationReason }}
            </p>
            <p v-if="d.escalationResolutionNote" class="tx-note">
              <strong>Keputusan Banding ({{ d.escalationResolvedByName || 'Pimpinan/HRGA' }}):</strong>
              {{ d.escalationResolutionNote }}
            </p>
            <div v-if="d.canEscalate" class="dispute-actions">
              <button
                type="button"
                class="btn btn-secondary btn-xs"
                @click="
                  openEscalateModal({
                    disputeId: d.id,
                    workDate: d.workDate,
                    reviewerNote: d.reviewerNote,
                  })
                "
              >
                <AlertCircle :size="12" />
                <span>Ajukan Banding Lanjutan (N+2 / HRGA)</span>
              </button>
            </div>
          </article>
        </div>
      </section>
    </div>

    <!-- MODAL AJUKAN KLARIFIKASI (2 HARI KERJA) -->
    <div
      v-if="disputeModal.open"
      class="modal-backdrop"
      @click.self="disputeModal.open = false"
    >
      <div class="modal-card" role="dialog" aria-modal="true" data-testid="create-dispute-modal">
        <div class="modal-head">
          <h3>Ajukan Klarifikasi Poin (Batas {{ report.disputeWindowWorkdays }} Hari Kerja)</h3>
          <button type="button" class="icon-close" @click="disputeModal.open = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <div class="modal-preview">
            <strong>{{ SOURCE_LABELS[disputeModal.entry?.sourceType || ''] || disputeModal.entry?.sourceType }}</strong>
            ({{ formatDateId(disputeModal.entry?.workDate) }} ·
            {{ (disputeModal.entry?.pointsDelta ?? 0) > 0 ? `+${disputeModal.entry?.pointsDelta}` : disputeModal.entry?.pointsDelta }} Poin)
            <div class="mp-sub">{{ disputeModal.entry?.reasonNote }}</div>
          </div>

          <label class="form-label" for="dispute-reason-input">
            Penjelasan &amp; Alasan Klarifikasi (Wajib min. 10 karakter)
          </label>
          <textarea
            id="dispute-reason-input"
            v-model="disputeModal.reason"
            rows="3"
            class="form-textarea"
            placeholder="Jelaskan fakta pekerjaan atau kondisi sebenarnya agar atasan dapat memeriksa ulang..."
          ></textarea>

          <label class="form-label" for="dispute-evidence-input">
            Tautan Bukti Pendukung (Opsional — mis. tautan dokumen, tiket, atau tangkapan layar)
          </label>
          <input
            id="dispute-evidence-input"
            v-model="disputeModal.evidenceUrl"
            type="url"
            class="form-input"
            placeholder="https://..."
          />
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" @click="disputeModal.open = false">
            Batal
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="submitting"
            data-testid="submit-dispute-btn"
            @click="submitDispute"
          >
            <Send :size="14" />
            <span>Kirim Klarifikasi</span>
          </button>
        </div>
      </div>
    </div>

    <!-- MODAL AJUKAN BANDING LANJUTAN (N+2 / HRGA) -->
    <div
      v-if="escalateModal.open"
      class="modal-backdrop"
      @click.self="escalateModal.open = false"
    >
      <div class="modal-card" role="dialog" aria-modal="true" data-testid="escalate-dispute-modal">
        <div class="modal-head">
          <h3>Ajukan Banding Lanjutan ke N+2 / HRGA</h3>
          <button type="button" class="icon-close" @click="escalateModal.open = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <div class="modal-preview">
            <strong>Klarifikasi Tanggal {{ formatDateId(escalateModal.workDate) }}</strong>
            <div class="mp-sub">Catatan penolakan tahap pertama: "{{ escalateModal.reviewerNote }}"</div>
          </div>

          <label class="form-label" for="escalate-reason-input">
            Alasan Banding Lanjutan (Wajib min. 10 karakter)
          </label>
          <textarea
            id="escalate-reason-input"
            v-model="escalateModal.reason"
            rows="3"
            class="form-textarea"
            placeholder="Sampaikan alasan mengapa keputusan tahap pertama perlu ditinjau ulang oleh atasan lebih tinggi atau HRGA..."
          ></textarea>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" @click="escalateModal.open = false">
            Batal
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="submitting"
            data-testid="submit-escalate-btn"
            @click="submitEscalate"
          >
            <Send :size="14" />
            <span>Kirim Banding Lanjutan</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.page-wrap {
  min-height: 100vh;
  background: var(--bg-app, #f8faf9);
}

.page-content {
  max-width: 1120px;
  margin: 0 auto;
  padding: 24px 28px 48px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 20px;
}

.eyebrow {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #0f766e;
  margin-bottom: 4px;
}

.page-header h1 {
  margin: 0 0 6px;
  font-size: 24px;
  color: #111827;
}

.subtitle {
  margin: 0;
  font-size: 14px;
  color: #4b5563;
  max-width: 680px;
  line-height: 1.5;
}

.header-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.month-picker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  background: #ffffff;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  color: #374151;
}

.month-picker input {
  border: none;
  outline: none;
  font-size: 13px;
  font-weight: 600;
  color: #111827;
  font-family: inherit;
}

.period-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}

.period-badge.is-open {
  background: #ecfdf5;
  color: #065f46;
}
.period-badge.is-closed {
  background: #f3f4f6;
  color: #374151;
}

.report-three-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 14px;
  margin-bottom: 18px;
}

.r-card {
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 16px 18px;
}

.rc-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.rc-label {
  font-size: 13px;
  font-weight: 600;
  color: #4b5563;
}

.rc-number {
  font-size: 28px;
  font-weight: 700;
  color: #111827;
}

.rc-net-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.rc-target-text {
  font-size: 13px;
  color: #4b5563;
  font-weight: 600;
}

.rc-foot {
  margin-top: 8px;
  font-size: 12px;
  color: #6b7280;
  line-height: 1.45;
}

.progress-track {
  margin-top: 10px;
  height: 8px;
  border-radius: 999px;
  background: #e5e7eb;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: #0f766e;
  border-radius: 999px;
  transition: width 0.25s ease;
}

.category-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
}

.cat-excellent {
  background: #dcfce7;
  color: #166534;
}
.cat-good {
  background: #e0f2fe;
  color: #075985;
}
.cat-coaching {
  background: #fef3c7;
  color: #92400e;
}
.cat-low {
  background: #fee2e2;
  color: #991b1b;
}
.cat-exempt {
  background: #f3f4f6;
  color: #374151;
}

.pending-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 16px;
  margin-bottom: 18px;
  border-radius: 12px;
  background: #fffbeb;
  border: 1px solid #fde68a;
}

.pb-title {
  font-size: 14px;
  font-weight: 700;
  color: #92400e;
}

.pb-desc {
  font-size: 13px;
  color: #78350f;
  margin-top: 2px;
}

.panel {
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  margin-bottom: 18px;
  overflow: hidden;
}

.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 14px 18px;
  border-bottom: 1px solid #e5e7eb;
  background: #f9fafb;
}

.panel-head h2 {
  margin: 0;
  font-size: 15.5px;
  color: #111827;
}

.panel-sub {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: #6b7280;
}

.tier-badge {
  padding: 4px 10px;
  border-radius: 999px;
  background: #ecfdf5;
  color: #065f46;
  font-size: 12px;
  font-weight: 700;
}

.target-stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  padding: 14px 18px;
}

.ts-item {
  padding: 10px 12px;
  border-radius: 8px;
  background: #f9fafb;
  border: 1px solid #f3f4f6;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ts-item.highlight {
  background: #ecfdf5;
  border-color: #a7f3d0;
}

.ts-label {
  font-size: 11.5px;
  color: #6b7280;
}

.ts-item strong {
  font-size: 14.5px;
  color: #111827;
}

.filter-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.filter-pill {
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid #d1d5db;
  background: #ffffff;
  color: #374151;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.filter-pill.active {
  background: #0f766e;
  border-color: #0f766e;
  color: #ffffff;
}

.empty-box {
  padding: 32px 20px;
  text-align: center;
  color: #4b5563;
  font-size: 13.5px;
}

.tx-list {
  display: flex;
  flex-direction: column;
}

.tx-row,
.dispute-item {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  padding: 14px 18px;
  border-bottom: 1px solid #f3f4f6;
}

.dispute-item {
  flex-direction: column;
  gap: 6px;
}

.tx-row:last-child,
.dispute-item:last-child {
  border-bottom: none;
}

.tx-main {
  flex: 1;
}

.tx-kicker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 5px;
}

.tx-date {
  font-size: 12px;
  font-weight: 700;
  color: #374151;
}

.tx-source {
  font-size: 12px;
  font-weight: 700;
  color: #0f766e;
}

.tx-note {
  margin: 0;
  font-size: 13.5px;
  color: #374151;
  line-height: 1.45;
}

.tx-dispute-strip {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.tx-dispute-note {
  font-size: 12px;
  color: #4b5563;
}

.tx-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  min-width: 110px;
}

.tx-delta {
  font-size: 18px;
  font-weight: 700;
}

.dispute-actions {
  margin-top: 4px;
}

.pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
}

.pill.green {
  background: #dcfce7;
  color: #166534;
}
.pill.amber {
  background: #fef3c7;
  color: #92400e;
}
.pill.red {
  background: #fee2e2;
  color: #991b1b;
}
.pill.neutral {
  background: #f3f4f6;
  color: #374151;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
}

.btn-sm {
  padding: 6px 11px;
  font-size: 12.5px;
}

.btn-xs {
  padding: 4px 9px;
  font-size: 12px;
}

.btn-primary {
  background: #0f766e;
  color: #ffffff;
}
.btn-secondary {
  background: #ffffff;
  color: #374151;
  border-color: #d1d5db;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.text-green {
  color: #15803d;
}
.text-amber {
  color: #b45309;
}
.text-red {
  color: #b91c1c;
}
.text-muted {
  color: #6b7280;
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(17, 24, 39, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 80;
}

.modal-card {
  width: 100%;
  max-width: 520px;
  background: #ffffff;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.16);
}

.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 15px 18px;
  border-bottom: 1px solid #e5e7eb;
}

.modal-head h3 {
  margin: 0;
  font-size: 16px;
  color: #111827;
}

.icon-close {
  border: none;
  background: transparent;
  color: #6b7280;
  cursor: pointer;
}

.modal-body {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.modal-preview {
  padding: 10px 12px;
  border-radius: 8px;
  background: #f9fafb;
  border: 1px solid #e5e7eb;
  font-size: 13px;
  color: #111827;
}

.mp-sub {
  margin-top: 4px;
  color: #4b5563;
  font-size: 12.5px;
}

.form-label {
  font-size: 13px;
  font-weight: 600;
  color: #374151;
}

.form-textarea,
.form-input {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  padding: 9px 11px;
  font-size: 13.5px;
  font-family: inherit;
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 18px;
  border-top: 1px solid #e5e7eb;
  background: #f9fafb;
}

@media (max-width: 640px) {
  .page-content {
    padding: 16px 14px 36px;
  }
  .tx-row {
    flex-direction: column;
  }
  .tx-right {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    width: 100%;
  }
}
</style>
