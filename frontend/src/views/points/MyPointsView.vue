<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import TopBar from '../../components/TopBar.vue';
import ToastPopup from '../../components/ToastPopup.vue';
import { apiClient } from '../../api/client';
import {
  formatShortDateTimeWib,
  formatTimeWib,
  getTodayIsoWib,
} from '../../utils/dateTime';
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
  UserCheck,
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
  weightAutoApprovedByAi?: boolean;
  aiReviewTriggers?: string[];
  aiStatusLabel?: string | null;
  aiPendingReasons?: string[];
  projectCode: string | null;
  reasonCategory: string;
  reasonNote: string;
  objectContextLabel?: string | null;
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
  isTrialPeriod?: boolean;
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
    blockedTasksCount?: number;
    blockedWorkdaysCount?: number;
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

const REASON_CATEGORY_LABELS: Record<string, string> = {
  SPECIAL_CONTRIBUTION: 'Kontribusi Khusus / Inisiatif Tambahan',
  PROJECT_DELIVERY_BONUS: 'Kontribusi Penting Proyek',
  QUALITY_REWORK_CORRECTION: 'Koreksi Kualitas Hasil Kerja',
  BLOCKER_IMPACT_COMPENSATION: 'Kompensasi Hambatan Blocker di Luar Kendali',
  DATA_CORRECTION: 'Penyesuaian Koreksi Data Poin',
  OTHER_OFFICIAL_NOTE: 'Pertimbangan Resmi Pimpinan Lainnya',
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
  isTrialPeriod: false,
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
    blockedTasksCount: 0,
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

function formatLedgerTimestamp(workDate?: string | null, createdAt?: string | null): string {
  const workLabel = formatDateId(workDate);
  if (!workDate || !createdAt) return workLabel;
  const createdDate = new Date(createdAt);
  if (Number.isNaN(createdDate.getTime())) return workLabel;
  const createdIsoWib = getTodayIsoWib(createdDate);
  if (createdIsoWib === workDate) {
    return `${workLabel}, ${formatTimeWib(createdDate)}`;
  }
  return `${workLabel} · dicatat ${formatShortDateTimeWib(createdDate)}`;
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

interface ActorMetaPart {
  label: string;
  name?: string;
}

function shouldShowObjectContextLabel(tx: PointTransactionItem): boolean {
  const ctx = (tx.objectContextLabel || '').trim();
  if (!ctx) return false;
  if (tx.projectCode && ctx.toLowerCase() === `proyek ${tx.projectCode.trim().toLowerCase()}`) {
    return false;
  }
  return true;
}

function getLedgerActorParts(tx: PointTransactionItem): ActorMetaPart[] {
  const actor = (tx.actorName || '').trim();
  const approver = (tx.approvedByName || '').trim();

  if (tx.sourceType === 'PROJECT_CONTRIBUTION' || tx.sourceType === 'MANUAL_ADJUSTMENT') {
    if (actor && approver && actor !== approver) {
      return [
        { label: 'Diusulkan oleh:', name: actor },
        { label: 'Disetujui oleh:', name: approver },
      ];
    }
    const person = actor || approver;
    if (person) {
      return [{ label: tx.pointsDelta < 0 ? 'Ditetapkan oleh:' : 'Diberikan oleh:', name: person }];
    }
    return [{ label: 'Dihitung otomatis oleh sistem' }];
  }

  if (tx.sourceType === 'CORRECTION_REVERSAL') {
    if (actor && approver && actor !== approver) {
      return [
        { label: 'Dicatat oleh:', name: actor },
        { label: 'Disetujui oleh:', name: approver },
      ];
    }
    const person = actor || approver;
    return person ? [{ label: 'Dicatat oleh:', name: person }] : [{ label: 'Dihitung otomatis oleh sistem' }];
  }

  if (
    tx.sourceType === 'OUTPUT_BASE' ||
    tx.sourceType === 'OUTPUT_PARTIAL' ||
    tx.sourceType === 'PRIORITY_BONUS' ||
    tx.sourceType === 'OVERTIME_BONUS' ||
    tx.sourceType === 'HOLIDAY_WORK_BONUS'
  ) {
    if (tx.status === 'PENDING_MANAGER_REVIEW') {
      return [];
    }
    if (approver) {
      if (tx.status === 'REJECTED') {
        return [{ label: 'Ditolak oleh:', name: approver }];
      }
      if (tx.status === 'REVERSED') {
        return [{ label: 'Disesuaikan oleh:', name: approver }];
      }
      return [{ label: 'Disetujui oleh:', name: approver }];
    }
    return [{ label: 'Dihitung otomatis oleh sistem' }];
  }

  if (
    tx.sourceType === 'BLOCKER_PIC' ||
    tx.sourceType === 'BLOCKER_FAST_BONUS' ||
    tx.sourceType === 'BLOCKER_SUPPORT'
  ) {
    if (actor) {
      return [{ label: 'Dikonfirmasi oleh:', name: actor }];
    }
    return [{ label: 'Dihitung otomatis oleh sistem' }];
  }

  if (tx.sourceType.startsWith('PENALTY_')) {
    if (tx.status === 'PENDING_DIRECTOR_APPROVAL') {
      return actor
        ? [{ label: 'Diusulkan oleh:', name: actor }, { label: 'Menunggu keputusan Direktur' }]
        : [{ label: 'Menunggu keputusan Direktur' }];
    }
    if (actor && approver && actor !== approver) {
      return [
        { label: 'Diusulkan oleh:', name: actor },
        { label: 'Ditetapkan oleh:', name: approver },
      ];
    }
    const person = approver || actor;
    return person
      ? [{ label: 'Ditetapkan oleh:', name: person }]
      : [{ label: 'Dihitung otomatis oleh sistem' }];
  }

  if (approver) {
    return [{ label: 'Disetujui oleh:', name: approver }];
  }
  if (actor) {
    return [{ label: 'Dicatat oleh:', name: actor }];
  }
  return [{ label: 'Dihitung otomatis oleh sistem' }];
}

function hasHumanLedgerActor(tx: PointTransactionItem): boolean {
  return getLedgerActorParts(tx).some((p) => Boolean(p.name));
}

function parseReversedReasonNote(tx: PointTransactionItem): {
  baseNote: string;
  reversalReason: string | null;
} {
  const raw = String(tx.reasonNote || '').trim();
  const match = raw.match(/^(.*?)\s*\[Dibatalkan:\s*(.+?)\]\s*$/);
  if (!match) {
    return { baseNote: raw, reversalReason: null };
  }
  const baseNote = (match[1] || '').trim();
  const extracted = (match[2] || '').trim();
  const reviewerNote = (tx.existingDispute?.reviewerNote || '').trim();
  const isDuplicateDisputeNote =
    Boolean(tx.existingDispute) &&
    (tx.existingDispute?.status === 'RESOLVED_ACCEPTED' ||
      tx.existingDispute?.status === 'ESCALATION_ACCEPTED') &&
    (!extracted ||
      (reviewerNote && extracted.toLowerCase().includes(reviewerNote.toLowerCase())) ||
      extracted.toLowerCase().startsWith('klarifikasi diterima'));

  return {
    baseNote: baseNote || raw,
    reversalReason: isDuplicateDisputeNote ? null : extracted || null,
  };
}

function isVoidEntry(tx: PointTransactionItem): boolean {
  return tx.status === 'REVERSED' || tx.status === 'REJECTED';
}

const filteredTransactions = computed(() => {
  const list = report.value.transactions || [];
  if (txFilter.value === 'POSITIVE') {
    return list.filter((t) => t.status === 'APPROVED' && t.pointsDelta > 0);
  }
  if (txFilter.value === 'NEGATIVE') {
    return list.filter(
      (t) => (t.status === 'APPROVED' && t.pointsDelta < 0) || t.status === 'REJECTED',
    );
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
    <TopBar breadcrumb="Ruang Kerja / Rapor Poin Saya" />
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

      <!-- BANNER MASA UJI COBA 1 BULAN -->
      <section
        v-if="report.isTrialPeriod"
        class="trial-period-banner"
        data-testid="trial-period-banner"
      >
        <Clock :size="17" class="trial-icon" />
        <div>
          <div class="trial-title">Masa Uji Coba 1 Bulan Sedang Aktif</div>
          <div class="trial-desc">
            Seluruh angka poin ditampilkan untuk pembiasaan dan evaluasi bersama, belum mengikat penilaian resmi maupun sanksi.
          </div>
        </div>
      </section>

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

      <!-- KOTAK MENUNGGU PEMERIKSAAN ATASAN (khusus hasil kerja/klaim milik karyawan sendiri) -->
      <section
        v-if="report.pendingApproval.pendingManagerCount > 0"
        class="pending-banner"
        data-testid="pending-approval-banner"
      >
        <Clock :size="18" class="text-amber" />
        <div>
          <div class="pb-title">Menunggu Pemeriksaan Atasan</div>
          <div class="pb-desc">
            Terdapat <strong>{{ report.pendingApproval.pendingManagerCount }}</strong> catatan hasil kerja/klaim waktu dengan potensi
            <strong>+{{ report.pendingApproval.pendingManagerPotentialPoints }} poin</strong> yang sedang menunggu pemeriksaan atasan Anda. Poin akan otomatis masuk ke total skor setelah disetujui.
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
        <p
          v-if="(report.targetDetails.blockedTasksCount ?? 0) > 0"
          class="blocked-tasks-note"
          data-testid="my-points-blocked-tasks-note"
        >
          <template v-if="(report.targetDetails.blockedWorkdaysCount ?? 0) > 0">
            {{ report.targetDetails.blockedTasksCount }} tugas tertahan Blocker ({{ report.targetDetails.blockedWorkdaysCount }} hari kerja terdampak) bulan ini (bebas pengurangan keterlambatan selama tertahan Blocker aktif).
          </template>
          <template v-else>
            {{ report.targetDetails.blockedTasksCount }} tugas tertahan Blocker bulan ini (bebas pengurangan keterlambatan selama tertahan Blocker aktif).
          </template>
        </p>
      </section>

      <!-- RIWAYAT CATATAN POIN (+ / -) -->
      <section class="panel" data-testid="transactions-panel">
        <div class="panel-head">
          <div>
            <h2>Riwayat Catatan Poin ({{ filteredTransactions.length }})</h2>
            <p class="panel-sub">
              Semua catatan poin tersimpan permanen. Anda dapat mengajukan klarifikasi dalam batas {{ report.disputeWindowWorkdays }} hari kerja sejak catatan poin dibuat.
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
          <p>Belum ada catatan poin pada filter dan bulan ini.</p>
        </div>

        <div v-else class="tx-list">
          <article
            v-for="tx in filteredTransactions"
            :key="tx.id"
            class="tx-row"
            :class="{ 'is-reversed': tx.status === 'REVERSED' }"
            :data-testid="`tx-row-${tx.id}`"
          >
            <div class="tx-main">
              <div class="tx-kicker">
                <span class="tx-source">{{ SOURCE_LABELS[tx.sourceType] || tx.sourceType }}</span>
                <span
                  v-if="
                    (tx.sourceType === 'MANUAL_ADJUSTMENT' || tx.sourceType === 'PROJECT_CONTRIBUTION') &&
                    REASON_CATEGORY_LABELS[tx.reasonCategory]
                  "
                  class="pill neutral"
                  data-testid="tx-reason-category-pill"
                >
                  {{ REASON_CATEGORY_LABELS[tx.reasonCategory] }}
                </span>
                <span class="pill" :class="LEDGER_STATUS_LABELS[tx.status]?.cls || 'neutral'">
                  {{ LEDGER_STATUS_LABELS[tx.status]?.label || tx.status }}
                </span>
                <span
                  v-if="tx.weightAutoApprovedByAi"
                  class="pill green"
                  data-testid="tx-ai-auto-badge"
                >
                  Sah Otomatis — Sesuai Acuan
                </span>
                <span v-if="tx.projectCode" class="pill neutral">Proyek {{ tx.projectCode }}</span>
                <span
                  v-if="shouldShowObjectContextLabel(tx)"
                  class="pill neutral"
                  data-testid="tx-object-context"
                >
                  {{ tx.objectContextLabel }}
                </span>
                <span class="tx-date wp-datetime" data-testid="tx-timestamp">
                  {{ formatLedgerTimestamp(tx.workDate, tx.createdAt) }}
                </span>
              </div>
              <p class="tx-note">{{ parseReversedReasonNote(tx).baseNote }}</p>
              <p
                v-if="tx.status === 'PENDING_MANAGER_REVIEW' && tx.aiPendingReasons && tx.aiPendingReasons.length > 0"
                class="tx-ai-pending-reason"
                :data-testid="`tx-ai-pending-reasons-${tx.id}`"
              >
                <strong>Menunggu pemeriksaan atasan:</strong> {{ tx.aiPendingReasons.join(' · ') }}
              </p>
              <p
                v-if="parseReversedReasonNote(tx).reversalReason"
                class="tx-reversal-reason"
                :data-testid="`tx-reversal-reason-${tx.id}`"
              >
                <strong>Alasan pembatalan:</strong> {{ parseReversedReasonNote(tx).reversalReason }}
              </p>
              <div
                v-if="getLedgerActorParts(tx).length > 0"
                class="tx-actor-meta"
                :data-testid="`tx-actor-${tx.id}`"
              >
                <UserCheck v-if="hasHumanLedgerActor(tx)" :size="12" class="tx-actor-icon" />
                <span
                  v-for="(part, pIdx) in getLedgerActorParts(tx)"
                  :key="pIdx"
                  class="tx-actor-part"
                >
                  <span v-if="pIdx > 0" class="tx-actor-sep">·</span>
                  <span>{{ part.label }}</span>
                  <strong v-if="part.name" class="tx-actor-name">{{ part.name }}</strong>
                </span>
              </div>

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
                  isVoidEntry(tx)
                    ? 'is-void'
                    : tx.pointsDelta > 0
                      ? 'text-green'
                      : tx.pointsDelta < 0
                        ? 'text-red'
                        : 'text-muted'
                "
                :data-testid="`tx-delta-${tx.id}`"
              >
                {{ tx.pointsDelta > 0 ? `+${tx.pointsDelta}` : tx.pointsDelta }}
              </div>
              <span
                v-if="isVoidEntry(tx)"
                class="tx-void-label"
                :data-testid="`tx-void-label-${tx.id}`"
              >
                Tidak dihitung (0)
              </span>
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
  background: var(--color-canvas, #F7FAF9);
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
  color: var(--color-brand-primary, #00674D);
  margin-bottom: 4px;
}

.page-header h1 {
  margin: 0 0 6px;
  font-size: 24px;
  color: var(--color-text-primary, #0E211B);
}

.subtitle {
  margin: 0;
  font-size: 14px;
  color: var(--color-text-secondary, #5C6E68);
  max-width: 680px;
  line-height: 1.5;
}

.trial-period-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 16px;
  margin-bottom: 18px;
  border-radius: 12px;
  background: var(--color-brand-tint, #E6F4EE);
  border: 1px solid var(--color-border-strong, #A9C7BC);
}

.trial-icon {
  color: var(--color-brand-primary, #00674D);
  flex-shrink: 0;
  margin-top: 2px;
}

.trial-title {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--color-brand-primary, #00674D);
}

.trial-desc {
  font-size: 12.5px;
  color: var(--color-text-primary, #0E211B);
  margin-top: 2px;
  line-height: 1.45;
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
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  color: var(--color-text-secondary, #5C6E68);
}

.month-picker input {
  border: none;
  outline: none;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary, #0E211B);
  font-family: inherit;
  background: transparent;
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
  background: var(--color-brand-tint, #E6F4EE);
  color: var(--color-brand-primary, #00674D);
}
.period-badge.is-closed {
  background: var(--color-surface-muted, #F1F5F4);
  color: var(--color-text-secondary, #5C6E68);
}

.report-three-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 14px;
  margin-bottom: 18px;
}

.r-card {
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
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
  color: var(--color-text-secondary, #5C6E68);
}

.rc-number {
  font-size: 28px;
  font-weight: 700;
  color: var(--color-text-primary, #0E211B);
}

.rc-net-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.rc-target-text {
  font-size: 13px;
  color: var(--color-text-secondary, #5C6E68);
  font-weight: 600;
}

.rc-foot {
  margin-top: 8px;
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
  line-height: 1.45;
}

.progress-track {
  margin-top: 10px;
  height: 8px;
  border-radius: 999px;
  background: var(--color-border-subtle, #DCE7E2);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--color-brand-primary, #00674D);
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
  background: var(--color-status-green-bg, #DCFCE7);
  color: var(--color-status-green-fg, #166534);
}
.cat-good {
  background: var(--color-timing-ontime-bg, #E0F2FE);
  color: var(--color-timing-ontime-fg, #075985);
}
.cat-coaching {
  background: var(--color-status-amber-bg, #FEF3C7);
  color: var(--color-status-amber-fg, #92400E);
}
.cat-low {
  background: var(--color-status-red-bg, #FEE2E2);
  color: var(--color-status-red-fg, #991B1B);
}
.cat-exempt {
  background: var(--color-status-neutral-bg, #F1F5F9);
  color: var(--color-status-neutral-fg, #334155);
}

.pending-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 16px;
  margin-bottom: 18px;
  border-radius: 12px;
  background: var(--color-status-amber-bg, #FEF3C7);
  border: 1px solid var(--color-status-amber-border, #FCD34D);
}

.pb-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--color-status-amber-fg, #92400E);
}

.pb-desc {
  font-size: 13px;
  color: #78350F;
  margin-top: 2px;
}

.panel {
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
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
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
  background: var(--color-surface-subtle, #EFF5F2);
}

.panel-head h2 {
  margin: 0;
  font-size: 15.5px;
  color: var(--color-text-primary, #0E211B);
}

.panel-sub {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: var(--color-text-secondary, #5C6E68);
}

.tier-badge {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--color-brand-tint, #E6F4EE);
  color: var(--color-brand-primary, #00674D);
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
  background: var(--color-surface-muted, #F1F5F4);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ts-item.highlight {
  background: var(--color-brand-tint, #E6F4EE);
  border-color: var(--color-border-strong, #A9C7BC);
}

.ts-label {
  font-size: 11.5px;
  color: var(--color-text-secondary, #5C6E68);
}

.ts-item strong {
  font-size: 14.5px;
  color: var(--color-text-primary, #0E211B);
}

.filter-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.filter-pill {
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid var(--color-border-strong, #A9C7BC);
  background: var(--color-surface, #FFFFFF);
  color: var(--color-text-primary, #0E211B);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.filter-pill.active {
  background: var(--color-brand-primary, #00674D);
  border-color: var(--color-brand-primary, #00674D);
  color: #FFFFFF;
}

.empty-box {
  padding: 32px 20px;
  text-align: center;
  color: var(--color-text-secondary, #5C6E68);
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
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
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
  font-weight: 500;
  color: var(--color-text-secondary, #5C6E68);
}

.tx-source {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-brand-primary, #00674D);
}

.tx-note {
  margin: 0;
  font-size: 13.5px;
  color: var(--color-text-primary, #0E211B);
  line-height: 1.45;
}

.tx-actor-meta {
  margin-top: 6px;
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
  line-height: 1.4;
}

.tx-actor-icon {
  color: var(--color-brand-primary, #00674D);
  flex-shrink: 0;
}

.tx-actor-part {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.tx-actor-sep {
  margin-right: 2px;
  color: #94a3b8;
}

.tx-actor-name {
  font-weight: 600;
  color: #334155;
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
  color: var(--color-text-secondary, #5C6E68);
}

.tx-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  min-width: 110px;
}

.tx-row.is-reversed {
  background: #f8fafc;
}

.tx-row.is-reversed .tx-source {
  color: #64748b;
}

.tx-row.is-reversed .tx-note {
  color: #64748b;
}

.tx-reversal-reason {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: #475569;
  line-height: 1.45;
}

.tx-delta {
  font-size: 18px;
  font-weight: 700;
}

.tx-delta.is-void {
  color: #94a3b8;
  text-decoration: line-through;
}

.tx-void-label {
  font-size: 11px;
  font-weight: 600;
  color: #64748b;
  margin-top: -4px;
  white-space: nowrap;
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
  background: var(--color-status-green-bg, #DCFCE7);
  color: var(--color-status-green-fg, #166534);
}
.pill.amber {
  background: var(--color-status-amber-bg, #FEF3C7);
  color: var(--color-status-amber-fg, #92400E);
}
.pill.red {
  background: var(--color-status-red-bg, #FEE2E2);
  color: var(--color-status-red-fg, #991B1B);
}
.pill.neutral {
  background: var(--color-status-neutral-bg, #F1F5F9);
  color: var(--color-status-neutral-fg, #334155);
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
  background: var(--color-brand-primary, #00674D);
  color: #FFFFFF;
}
.btn-primary:hover:not(:disabled) {
  background: var(--color-brand-hover, #00523E);
}
.btn-secondary {
  background: var(--color-surface, #FFFFFF);
  color: var(--color-text-primary, #0E211B);
  border-color: var(--color-border-strong, #A9C7BC);
}
.btn-secondary:hover:not(:disabled) {
  background: var(--color-surface-subtle, #EFF5F2);
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.text-green {
  color: var(--color-status-green-fg, #166534);
}
.text-amber {
  color: var(--color-status-amber-fg, #92400E);
}
.text-red {
  color: var(--color-status-red-fg, #991B1B);
}
.text-muted {
  color: var(--color-text-secondary, #5C6E68);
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
  background: rgba(14, 33, 27, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 80;
}

.modal-card {
  width: 100%;
  max-width: 520px;
  background: var(--color-surface, #FFFFFF);
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.16);
}

.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 15px 18px;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
}

.modal-head h3 {
  margin: 0;
  font-size: 16px;
  color: var(--color-text-primary, #0E211B);
}

.icon-close {
  border: none;
  background: transparent;
  color: var(--color-text-secondary, #5C6E68);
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
  background: var(--color-surface-subtle, #EFF5F2);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  font-size: 13px;
  color: var(--color-text-primary, #0E211B);
}

.mp-sub {
  margin-top: 4px;
  color: var(--color-text-secondary, #5C6E68);
  font-size: 12.5px;
}

.form-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary, #0E211B);
}

.form-textarea,
.form-input {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  padding: 9px 11px;
  font-size: 13.5px;
  font-family: inherit;
  color: var(--color-text-primary, #0E211B);
  background: var(--color-surface, #FFFFFF);
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 18px;
  border-top: 1px solid var(--color-border-subtle, #DCE7E2);
  background: var(--color-surface-subtle, #EFF5F2);
}

.blocked-tasks-note {
  margin: 0;
  padding: 10px 18px 14px;
  border-top: 1px solid var(--color-border-subtle, #DCE7E2);
  background: var(--color-surface-subtle, #EFF5F2);
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--color-text-secondary, #5C6E68);
}

.tx-ai-pending-reason {
  margin: 4px 0 0;
  font-size: 12px;
  color: #92400e;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 6px;
  padding: 5px 8px;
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
