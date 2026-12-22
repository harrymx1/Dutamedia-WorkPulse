<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import TopBar from '../../components/TopBar.vue';
import ToastPopup from '../../components/ToastPopup.vue';
import AccessLink from '../../components/AccessLink.vue';
import { apiClient } from '../../api/client';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  PlusCircle,
  Printer,
  RefreshCw,
  Search,
  X,
} from 'lucide-vue-next';

interface WeightDistribution {
  LOW: number;
  MEDIUM: number;
  HIGH: number;
  VERY_HIGH: number;
}

interface TeamRecapRow {
  userId: string;
  fullName: string;
  email: string;
  jobTitle: string;
  division: string;
  divisionLabel: string;
  targetTierSummary: string;
  activeWorkdays: number;
  monthlyTargetPoints: number;
  isExempt: boolean;
  grossPositivePoints: number;
  totalPenaltyPoints: number;
  netPoints: number;
  achievementPercent: number;
  performanceCategory: string;
  weightDistribution: WeightDistribution;
  blockedTasksCount?: number;
  blockedWorkdaysCount?: number;
  pendingReviewCount: number;
  canAdjustThisUser: boolean;
}

interface AdjustableEmployeeOption {
  userId: string;
  fullName: string;
  jobTitle: string;
  division: string;
  divisionLabel: string;
}

interface TeamRecapResponse {
  periodMonth: string;
  isPeriodClosed: boolean;
  lockedAt: string | null;
  autoClosingDate?: string | null;
  isTrialPeriod?: boolean;
  pendingClosingBlocker: {
    pendingManagerCount: number;
    pendingDirectorCount: number;
    totalPending: number;
  };
  summary: {
    totalEmployees: number;
    categoryCounts: Record<string, number>;
    totalWeightDistribution: WeightDistribution;
  };
  availableDivisions: Array<{ value: string; label: string }>;
  ledProjects: Array<{ projectCode: string; projectName: string }>;
  adjustableEmployees?: AdjustableEmployeeOption[];
  capabilities: {
    canViewAllDivisions: boolean;
    canManualAdjust: boolean;
    maxManualLimit: number | null;
    canProjectAdjust: boolean;
    maxProjectLimit: number;
    canClosePeriod: boolean;
    canClosePeriodNow?: boolean;
  };
  rows: TeamRecapRow[];
}

function getCurrentMonthJakarta(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
  return parts.slice(0, 7);
}

function getTodayJakarta(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getDefaultWorkDateForPeriod(periodMonth: string): string {
  if (periodMonth === getCurrentMonthJakarta()) {
    return getTodayJakarta();
  }
  const match = /^(\d{4})-(\d{2})$/.exec((periodMonth || '').trim());
  if (!match) return getTodayJakarta();
  const year = Number(match[1]);
  const month = Number(match[2]);
  const lastDay = new Date(Date.UTC(year, month, 0));
  return lastDay.toISOString().slice(0, 10);
}

const REASON_CATEGORY_OPTIONS = [
  { value: 'SPECIAL_CONTRIBUTION', label: 'Kontribusi Khusus / Inisiatif Tambahan' },
  { value: 'PROJECT_DELIVERY_BONUS', label: 'Kontribusi Penting Proyek' },
  { value: 'QUALITY_REWORK_CORRECTION', label: 'Koreksi Kualitas Hasil Kerja' },
  { value: 'BLOCKER_IMPACT_COMPENSATION', label: 'Kompensasi Hambatan Blocker di Luar Kendali' },
  { value: 'DATA_CORRECTION', label: 'Penyesuaian Koreksi Data Poin' },
  { value: 'OTHER_OFFICIAL_NOTE', label: 'Pertimbangan Resmi Pimpinan Lainnya' },
];

const selectedMonth = ref(getCurrentMonthJakarta());
const selectedDivision = ref('ALL');
const selectedCategory = ref('ALL');
const searchQuery = ref('');
const loading = ref(false);
const exportingCsv = ref(false);
const submitting = ref(false);

const recap = ref<TeamRecapResponse>({
  periodMonth: selectedMonth.value,
  isPeriodClosed: false,
  lockedAt: null,
  autoClosingDate: null,
  isTrialPeriod: false,
  pendingClosingBlocker: {
    pendingManagerCount: 0,
    pendingDirectorCount: 0,
    totalPending: 0,
  },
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
  availableDivisions: [],
  ledProjects: [],
  capabilities: {
    canViewAllDivisions: false,
    canManualAdjust: false,
    maxManualLimit: 30,
    canProjectAdjust: false,
    maxProjectLimit: 20,
    canClosePeriod: false,
    canClosePeriodNow: false,
  },
  rows: [],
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

// Modal Penyesuaian Poin Manual / Kontribusi Proyek
const adjustModal = ref<{
  open: boolean;
  targetUserId: string;
  workDate: string;
  adjustmentType: 'MANUAL_ADJUSTMENT' | 'PROJECT_CONTRIBUTION';
  pointsDelta: number;
  projectCode: string;
  reasonCategory: string;
  reasonNote: string;
}>({
  open: false,
  targetUserId: '',
  workDate: getTodayJakarta(),
  adjustmentType: 'MANUAL_ADJUSTMENT',
  pointsDelta: 10,
  projectCode: '',
  reasonCategory: 'SPECIAL_CONTRIBUTION',
  reasonNote: '',
});

// Modal Konfirmasi Tutup Buku Akhir Bulan
const closeModalOpen = ref(false);

const adjustableEmployees = computed<AdjustableEmployeeOption[]>(() => {
  if (Array.isArray(recap.value.adjustableEmployees)) {
    return recap.value.adjustableEmployees;
  }
  return recap.value.rows
    .filter((r) => r.canAdjustThisUser)
    .map((r) => ({
      userId: r.userId,
      fullName: r.fullName,
      jobTitle: r.jobTitle,
      division: r.division,
      divisionLabel: r.divisionLabel,
    }));
});

const canOpenAnyAdjustment = computed(
  () =>
    (recap.value.capabilities.canManualAdjust ||
      recap.value.capabilities.canProjectAdjust) &&
    adjustableEmployees.value.length > 0,
);

const activeAdjustmentLimit = computed<number | null>(() => {
  if (adjustModal.value.adjustmentType === 'PROJECT_CONTRIBUTION') {
    return recap.value.capabilities.maxProjectLimit || 20;
  }
  return recap.value.capabilities.maxManualLimit;
});

const activeAdjustmentLimitHint = computed<string>(() => {
  if (adjustModal.value.adjustmentType === 'PROJECT_CONTRIBUTION') {
    const limit = recap.value.capabilities.maxProjectLimit || 20;
    return `Kontribusi Proyek PM: batas wewenang maks. ±${limit} poin per penyesuaian.`;
  }
  const limit = recap.value.capabilities.maxManualLimit;
  if (limit === null || limit === undefined) {
    return 'Wewenang Direktur: lintas divisi, dapat memberikan penyesuaian melebihi ±30 poin.';
  }
  return `Batas wewenang Anda: maks. ±${limit} poin per penyesuaian (bukan 0).`;
});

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

function buildFilterQuery(): string {
  const qs = new URLSearchParams({ periodMonth: selectedMonth.value });
  if (selectedDivision.value !== 'ALL') qs.set('division', selectedDivision.value);
  if (selectedCategory.value !== 'ALL') qs.set('category', selectedCategory.value);
  if (searchQuery.value.trim()) qs.set('search', searchQuery.value.trim());
  return qs.toString();
}

async function loadTeamRecap() {
  loading.value = true;
  try {
    const res = await apiClient<TeamRecapResponse>(
      `/points/team-recap?${buildFilterQuery()}`,
    );
    if (res?.data) {
      recap.value = res.data;
    }
  } catch (err: any) {
    showToast(err?.message || 'Gagal memuat Rekap Poin & Beban Kerja Tim.', true);
  } finally {
    loading.value = false;
  }
}

function openAdjustmentModal(targetUserId?: string) {
  const defaultType: 'MANUAL_ADJUSTMENT' | 'PROJECT_CONTRIBUTION' =
    !recap.value.capabilities.canManualAdjust &&
    recap.value.capabilities.canProjectAdjust
      ? 'PROJECT_CONTRIBUTION'
      : 'MANUAL_ADJUSTMENT';

  adjustModal.value = {
    open: true,
    targetUserId: targetUserId || adjustableEmployees.value[0]?.userId || '',
    workDate: getDefaultWorkDateForPeriod(selectedMonth.value),
    adjustmentType: defaultType,
    pointsDelta: 10,
    projectCode: recap.value.ledProjects[0]?.projectCode || '',
    reasonCategory:
      defaultType === 'PROJECT_CONTRIBUTION'
        ? 'PROJECT_DELIVERY_BONUS'
        : 'SPECIAL_CONTRIBUTION',
    reasonNote: '',
  };
}

async function submitManualAdjustment() {
  const m = adjustModal.value;
  if (!m.targetUserId) {
    showToast('Pilih karyawan terlebih dahulu.', true);
    return;
  }
  if (!m.pointsDelta || m.pointsDelta === 0) {
    showToast('Nilai penyesuaian poin tidak boleh 0.', true);
    return;
  }
  if (m.reasonNote.trim().length < 15) {
    showToast('Catatan alasan penyesuaian wajib diisi minimal 15 karakter.', true);
    return;
  }
  if (m.adjustmentType === 'PROJECT_CONTRIBUTION' && !m.projectCode.trim()) {
    showToast('Pilih kode proyek aktif untuk Penyesuaian Kontribusi Proyek.', true);
    return;
  }

  submitting.value = true;
  try {
    const res = await apiClient<{ message?: string }>('/points/team-recap/adjustments', {
      method: 'POST',
      body: JSON.stringify({
        targetUserId: m.targetUserId,
        workDate: m.workDate,
        adjustmentType: m.adjustmentType,
        pointsDelta: Number(m.pointsDelta),
        reasonCategory: m.reasonCategory,
        reasonNote: m.reasonNote.trim(),
        ...(m.adjustmentType === 'PROJECT_CONTRIBUTION'
          ? { projectCode: m.projectCode.trim() }
          : {}),
      }),
    });
    showToast(res?.data?.message || 'Penyesuaian poin berhasil dicatat permanen.');
    adjustModal.value.open = false;
    await loadTeamRecap();
  } catch (err: any) {
    showToast(err?.message || 'Gagal mencatat penyesuaian poin.', true);
  } finally {
    submitting.value = false;
  }
}

async function handleClosePeriod() {
  submitting.value = true;
  try {
    const res = await apiClient<{ message?: string }>('/points/team-recap/close-period', {
      method: 'POST',
      body: JSON.stringify({ periodMonth: recap.value.periodMonth }),
    });
    showToast(res?.data?.message || 'Tutup Buku Akhir Bulan berhasil dikunci permanen.');
    closeModalOpen.value = false;
    await loadTeamRecap();
  } catch (err: any) {
    showToast(err?.message || 'Gagal mengunci Tutup Buku Akhir Bulan.', true);
  } finally {
    submitting.value = false;
  }
}

async function handleExportCsv() {
  exportingCsv.value = true;
  try {
    const res = await apiClient<{
      filename: string;
      mimeType: string;
      csvContent: string;
    }>(`/points/team-recap/export?${buildFilterQuery()}`);
    if (res?.data?.csvContent) {
      const blob = new Blob([res.data.csvContent], {
        type: res.data.mimeType || 'text/csv;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = res.data.filename || `rekap-poin-tim-${recap.value.periodMonth}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast('Berkas CSV rekap poin tim berhasil diunduh.');
    }
  } catch (err: any) {
    showToast(err?.message || 'Gagal mengekspor berkas CSV.', true);
  } finally {
    exportingCsv.value = false;
  }
}

function handlePrintPdf() {
  if (typeof window !== 'undefined' && typeof window.print === 'function') {
    window.print();
  }
}

onMounted(() => {
  void loadTeamRecap();
});
</script>

<template>
  <div class="page-wrap">
    <TopBar breadcrumb="Management / Rekap Poin Tim" class="no-print" />
    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = ''"
      @clear-error="errorMessage = ''"
    />

    <div class="page-content">
      <header class="page-header">
        <div>
          <span class="eyebrow">PEMBINAAN &amp; DISTRIBUSI BEBAN KERJA TIM</span>
          <h1>Rekap Poin &amp; Beban Kerja Tim</h1>
          <p class="subtitle">
            Ringkasan capaian target bulanan dan komposisi ukuran tugas (Low, Medium, High, Very High) yang diurutkan alfabetis berdasarkan divisi dan nama karyawan untuk pembinaan tim — tanpa peringkat adu skor.
          </p>
        </div>

        <div class="header-actions no-print">
          <button
            v-if="canOpenAnyAdjustment"
            type="button"
            class="btn btn-primary btn-sm"
            data-testid="open-manual-adjust-btn"
            @click="openAdjustmentModal()"
          >
            <PlusCircle :size="15" />
            <span>+ Penyesuaian Poin Manual</span>
          </button>
          <button
            v-if="recap.capabilities.canClosePeriodNow && !recap.isPeriodClosed"
            type="button"
            class="btn btn-secondary btn-sm"
            data-testid="open-close-period-btn"
            @click="closeModalOpen = true"
          >
            <Lock :size="14" />
            <span>Tutup Buku Akhir Bulan</span>
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="exportingCsv"
            data-testid="export-csv-btn"
            @click="handleExportCsv"
          >
            <Download :size="14" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-testid="export-pdf-btn"
            @click="handlePrintPdf"
          >
            <Printer :size="14" />
            <span>Ekspor PDF</span>
          </button>
        </div>
      </header>

      <!-- Banner Masa Uji Coba 1 Bulan -->
      <section
        v-if="recap.isTrialPeriod"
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

      <!-- Filter Bar -->
      <section class="filter-bar no-print">
        <div class="month-picker">
          <CalendarDays :size="15" />
          <input
            v-model="selectedMonth"
            type="month"
            aria-label="Filter Bulan"
            data-testid="recap-month-input"
            @change="loadTeamRecap"
          />
        </div>

        <select
          v-if="recap.availableDivisions.length > 1"
          v-model="selectedDivision"
          class="filter-select"
          aria-label="Filter Divisi"
          @change="loadTeamRecap"
        >
          <option value="ALL">Semua Divisi</option>
          <option
            v-for="div in recap.availableDivisions"
            :key="div.value"
            :value="div.value"
          >
            {{ div.label }}
          </option>
        </select>

        <select
          v-model="selectedCategory"
          class="filter-select"
          aria-label="Filter Kategori Rapor"
          @change="loadTeamRecap"
        >
          <option value="ALL">Semua Kategori Rapor</option>
          <option value="Sangat Baik">Sangat Baik (≥ 110%)</option>
          <option value="Baik">Baik (95–109%)</option>
          <option value="Perlu Pembinaan">Perlu Pembinaan (75–94%)</option>
          <option value="Di Bawah Standar">Di Bawah Standar (&lt; 75%)</option>
          <option value="Dikecualikan">Dikecualikan</option>
        </select>

        <div class="search-box">
          <Search :size="14" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Cari nama atau jabatan..."
            @keyup.enter="loadTeamRecap"
          />
        </div>

        <button
          type="button"
          class="btn btn-secondary btn-sm"
          :disabled="loading"
          @click="loadTeamRecap"
        >
          <RefreshCw :size="14" :class="{ spin: loading }" />
          <span>Muat Ulang</span>
        </button>

        <span
          class="period-badge"
          :class="recap.isPeriodClosed ? 'is-closed' : 'is-open'"
          data-testid="recap-period-status"
        >
          <Lock v-if="recap.isPeriodClosed" :size="13" />
          <Clock v-else :size="13" />
          <span>{{
            recap.isPeriodClosed
              ? 'Sudah Tutup Buku'
              : recap.autoClosingDate
                ? `Periode Berjalan · Dikunci otomatis ${recap.autoClosingDate}`
                : 'Periode Berjalan'
          }}</span>
        </span>
      </section>

      <!-- Peringatan K-06: Item tertunda menahan Tutup Buku -->
      <section
        v-if="!recap.isPeriodClosed && recap.pendingClosingBlocker.totalPending > 0"
        class="closing-warn-banner no-print"
        data-testid="pending-closing-warning"
      >
        <div class="cwb-left">
          <AlertTriangle :size="18" class="text-amber" />
          <div>
            <div class="cwb-title">
              Masih ada {{ recap.pendingClosingBlocker.totalPending }} item poin menunggu persetujuan pada bulan {{ recap.periodMonth }}
            </div>
            <div class="cwb-desc">
              Tutup Buku Akhir Bulan hanya dapat dikunci setelah seluruh pengajuan harian ({{ recap.pendingClosingBlocker.pendingManagerCount }}) dan usulan Direktur ({{ recap.pendingClosingBlocker.pendingDirectorCount }}) selesai diputuskan.
            </div>
          </div>
        </div>
        <AccessLink to="/points/reviews" class="btn btn-secondary btn-sm">
          Buka Pemeriksaan Poin Tim
        </AccessLink>
      </section>

      <!-- Ringkasan Kategori & Distribusi Beban Kerja (Non-Peringkat) -->
      <section class="summary-grid" data-testid="recap-summary-grid">
        <div class="sum-card">
          <span class="sum-label">Total Karyawan</span>
          <strong class="sum-val">{{ recap.summary.totalEmployees }}</strong>
          <span class="sum-sub">Urut alfabetis divisi &amp; nama</span>
        </div>
        <div class="sum-card">
          <span class="sum-label">Sangat Baik / Baik</span>
          <strong class="sum-val text-green">
            {{ (recap.summary.categoryCounts['Sangat Baik'] || 0) + (recap.summary.categoryCounts['Baik'] || 0) }}
          </strong>
          <span class="sum-sub">
            {{ recap.summary.categoryCounts['Sangat Baik'] || 0 }} Sangat Baik ·
            {{ recap.summary.categoryCounts['Baik'] || 0 }} Baik
          </span>
        </div>
        <div class="sum-card">
          <span class="sum-label">Perlu Pembinaan / Di Bawah Standar</span>
          <strong class="sum-val text-amber">
            {{ (recap.summary.categoryCounts['Perlu Pembinaan'] || 0) + (recap.summary.categoryCounts['Di Bawah Standar'] || 0) }}
          </strong>
          <span class="sum-sub">
            {{ recap.summary.categoryCounts['Perlu Pembinaan'] || 0 }} Pembinaan ·
            {{ recap.summary.categoryCounts['Di Bawah Standar'] || 0 }} Di Bawah Standar
          </span>
        </div>
        <div class="sum-card">
          <span class="sum-label">Komposisi Beban Tugas Tim</span>
          <div class="weight-chips">
            <span class="wchip w-low">Low {{ recap.summary.totalWeightDistribution.LOW }}</span>
            <span class="wchip w-med">Medium {{ recap.summary.totalWeightDistribution.MEDIUM }}</span>
            <span class="wchip w-high">High {{ recap.summary.totalWeightDistribution.HIGH }}</span>
            <span class="wchip w-vh">Very High {{ recap.summary.totalWeightDistribution.VERY_HIGH }}</span>
          </div>
          <span class="sum-sub">Seluruh tugas selesai &amp; sebagian</span>
        </div>
      </section>

      <!-- Tabel Rekap Poin & Beban Kerja Tim -->
      <section class="table-panel" data-testid="team-recap-table-panel">
        <div v-if="loading" class="empty-box">
          <Clock :size="22" />
          <p>Memuat rekap poin dan beban kerja tim...</p>
        </div>

        <div v-else-if="recap.rows.length === 0" class="empty-box">
          <CheckCircle2 :size="24" class="text-green" />
          <p>Tidak ada data karyawan yang sesuai dengan filter saat ini.</p>
        </div>

        <div v-else class="table-scroll">
          <table class="recap-table" data-testid="team-recap-table">
            <thead>
              <tr>
                <th>Karyawan &amp; Jabatan</th>
                <th>Divisi</th>
                <th>Target &amp; Hari Aktif</th>
                <th class="num">Poin (+)</th>
                <th class="num">Pengurangan (-)</th>
                <th class="num">Skor Bersih &amp; %</th>
                <th>Kategori Rapor</th>
                <th>Komposisi Bobot (Low / Medium / High / Very High)</th>
                <th v-if="canOpenAnyAdjustment" class="no-print">Aksi</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in recap.rows"
                :key="row.userId"
                :data-testid="`recap-row-${row.userId}`"
              >
                <td>
                  <div class="emp-name">{{ row.fullName }}</div>
                  <div class="emp-job">{{ row.jobTitle }}</div>
                  <div v-if="(row.blockedTasksCount ?? 0) > 0" class="pending-mini" data-testid="recap-blocked-tasks-note">
                    <template v-if="(row.blockedWorkdaysCount ?? 0) > (row.blockedTasksCount ?? 0)">
                      {{ row.blockedTasksCount }} tugas tertahan Blocker ({{ row.blockedWorkdaysCount }} hari kerja terdampak) bulan ini
                    </template>
                    <template v-else>
                      {{ row.blockedTasksCount }} tugas tertahan Blocker bulan ini
                    </template>
                  </div>
                  <div v-if="row.pendingReviewCount > 0" class="pending-mini">
                    {{ row.pendingReviewCount }} item menunggu pemeriksaan
                  </div>
                </td>
                <td>
                  <span class="div-label">{{ row.divisionLabel }}</span>
                </td>
                <td>
                  <div class="target-main">
                    {{ row.isExempt ? 'Dikecualikan' : `${row.monthlyTargetPoints} poin` }}
                  </div>
                  <div class="target-sub">
                    {{ row.activeWorkdays }} hari aktif · {{ row.targetTierSummary }}
                  </div>
                </td>
                <td class="num text-green fw-bold">+{{ row.grossPositivePoints }}</td>
                <td class="num" :class="row.totalPenaltyPoints > 0 ? 'text-red fw-bold' : 'text-muted'">
                  {{ row.totalPenaltyPoints > 0 ? `-${row.totalPenaltyPoints}` : '0' }}
                </td>
                <td class="num">
                  <div class="net-val">{{ row.netPoints }}</div>
                  <div class="pct-sub">
                    {{ row.isExempt ? 'Dikecualikan' : `${row.achievementPercent}%` }}
                  </div>
                </td>
                <td>
                  <span class="cat-pill" :class="getCategoryClass(row.performanceCategory)">
                    {{ row.performanceCategory }}
                  </span>
                </td>
                <td>
                  <div class="weight-chips">
                    <span class="wchip w-low" title="Low">{{ row.weightDistribution.LOW }}</span>
                    <span class="wchip w-med" title="Medium">{{ row.weightDistribution.MEDIUM }}</span>
                    <span class="wchip w-high" title="High">{{ row.weightDistribution.HIGH }}</span>
                    <span class="wchip w-vh" title="Very High">{{ row.weightDistribution.VERY_HIGH }}</span>
                  </div>
                </td>
                <td v-if="canOpenAnyAdjustment" class="no-print">
                  <button
                    v-if="row.canAdjustThisUser"
                    type="button"
                    class="btn btn-secondary btn-xs"
                    :data-testid="`row-adjust-btn-${row.userId}`"
                    @click="openAdjustmentModal(row.userId)"
                  >
                    + Penyesuaian
                  </button>
                  <span v-else class="text-muted">-</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- MODAL PENYESUAIAN POIN MANUAL / KONTRIBUSI PROYEK -->
    <div
      v-if="adjustModal.open"
      class="modal-backdrop no-print"
      @click.self="adjustModal.open = false"
    >
      <div class="modal-card" role="dialog" aria-modal="true" data-testid="manual-adjust-modal">
        <div class="modal-head">
          <h3>Penyesuaian Poin Manual</h3>
          <button type="button" class="icon-close" @click="adjustModal.open = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <label class="form-label" for="adj-user-select">Karyawan</label>
          <select id="adj-user-select" v-model="adjustModal.targetUserId" class="form-input">
            <option v-for="emp in adjustableEmployees" :key="emp.userId" :value="emp.userId">
              {{ emp.fullName }} ({{ emp.divisionLabel }} — {{ emp.jobTitle }})
            </option>
          </select>

          <div class="two-col">
            <div>
              <label class="form-label" for="adj-type-select">Jenis Penyesuaian</label>
              <select id="adj-type-select" v-model="adjustModal.adjustmentType" class="form-input">
                <option
                  v-if="recap.capabilities.canManualAdjust"
                  value="MANUAL_ADJUSTMENT"
                >
                  Penyesuaian Atasan ({{ recap.capabilities.maxManualLimit ? `maks. ±${recap.capabilities.maxManualLimit}` : 'Direktur' }})
                </option>
                <option
                  v-if="recap.capabilities.canProjectAdjust"
                  value="PROJECT_CONTRIBUTION"
                >
                  Kontribusi Proyek PM (maks. ±{{ recap.capabilities.maxProjectLimit }})
                </option>
              </select>
            </div>
            <div>
              <label class="form-label" for="adj-date-input">Tanggal Kejadian</label>
              <input
                id="adj-date-input"
                v-model="adjustModal.workDate"
                type="date"
                class="form-input"
              />
            </div>
          </div>

          <div v-if="adjustModal.adjustmentType === 'PROJECT_CONTRIBUTION'">
            <label class="form-label" for="adj-project-select">Proyek Aktif</label>
            <select
              v-if="recap.ledProjects.length > 0"
              id="adj-project-select"
              v-model="adjustModal.projectCode"
              class="form-input"
            >
              <option
                v-for="p in recap.ledProjects"
                :key="p.projectCode"
                :value="p.projectCode"
              >
                {{ p.projectCode }} — {{ p.projectName }}
              </option>
            </select>
            <input
              v-else
              id="adj-project-select"
              v-model="adjustModal.projectCode"
              type="text"
              class="form-input"
              placeholder="Masukkan kode proyek (mis. PRJ-01)"
            />
          </div>

          <div class="two-col">
            <div>
              <label class="form-label" for="adj-delta-input">Nilai Poin (+ atau -)</label>
              <input
                id="adj-delta-input"
                v-model.number="adjustModal.pointsDelta"
                type="number"
                class="form-input"
                :min="activeAdjustmentLimit ? -activeAdjustmentLimit : undefined"
                :max="activeAdjustmentLimit ? activeAdjustmentLimit : undefined"
                placeholder="Contoh: 15 atau -10"
              />
              <p class="field-hint" data-testid="adj-limit-hint">
                {{ activeAdjustmentLimitHint }}
              </p>
            </div>
            <div>
              <label class="form-label" for="adj-cat-select">Kategori Alasan</label>
              <select id="adj-cat-select" v-model="adjustModal.reasonCategory" class="form-input">
                <option
                  v-for="opt in REASON_CATEGORY_OPTIONS"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </option>
              </select>
            </div>
          </div>

          <label class="form-label" for="adj-note-textarea">
            Catatan Alasan Permanen (Wajib min. 15 karakter)
          </label>
          <textarea
            id="adj-note-textarea"
            v-model="adjustModal.reasonNote"
            rows="3"
            class="form-textarea"
            placeholder="Jelaskan secara konkret kontribusi atau alasan penyesuaian poin ini. Karyawan akan menerima notifikasi otomatis beserta hak klarifikasi 2 hari kerja."
          ></textarea>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" @click="adjustModal.open = false">
            Batal
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="submitting"
            data-testid="submit-manual-adjust-btn"
            @click="submitManualAdjustment"
          >
            Simpan Penyesuaian Poin
          </button>
        </div>
      </div>
    </div>

    <!-- MODAL KONFIRMASI TUTUP BUKU AKHIR BULAN -->
    <div
      v-if="closeModalOpen"
      class="modal-backdrop no-print"
      @click.self="closeModalOpen = false"
    >
      <div class="modal-card" role="dialog" aria-modal="true" data-testid="close-period-modal">
        <div class="modal-head">
          <h3>Konfirmasi Tutup Buku Bulan {{ recap.periodMonth }}</h3>
          <button type="button" class="icon-close" @click="closeModalOpen = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-desc">
            Setelah Tutup Buku dikunci permanen, seluruh angka rapor bulan <strong>{{ recap.periodMonth }}</strong> tidak akan berubah lagi. Setiap penyesuaian atau pembatalan susulan otomatis dicatat pada bulan berjalan.
          </p>
          <div
            v-if="recap.pendingClosingBlocker.totalPending > 0"
            class="close-blocker-box"
          >
            <AlertTriangle :size="16" />
            <span>
              Tutup Buku belum dapat dijalankan karena masih ada
              <strong>{{ recap.pendingClosingBlocker.totalPending }} item poin tertunda</strong>
              di halaman Pemeriksaan Poin Tim.
            </span>
          </div>
          <div v-else class="close-ready-box">
            <CheckCircle2 :size="16" />
            <span>
              Seluruh pengajuan bulan {{ recap.periodMonth }} sudah tuntas (0 item tertunda). Siap dikunci permanen.
            </span>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" @click="closeModalOpen = false">
            Batal
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="submitting || recap.pendingClosingBlocker.totalPending > 0"
            data-testid="confirm-close-period-btn"
            @click="handleClosePeriod"
          >
            <Lock :size="14" />
            <span>Kunci Tutup Buku Sekarang</span>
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
  max-width: 1240px;
  margin: 0 auto;
  padding: 24px 28px 48px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 18px;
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
  font-size: 13.5px;
  color: var(--color-text-secondary, #5C6E68);
  max-width: 700px;
  line-height: 1.5;
}

.trial-period-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 16px;
  margin-bottom: 16px;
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

.header-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 16px;
}

.month-picker,
.search-box {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  padding: 6px 10px;
  color: var(--color-text-secondary, #5C6E68);
}

.month-picker input,
.search-box input {
  border: none;
  outline: none;
  font-size: 13px;
  color: var(--color-text-primary, #0E211B);
  font-family: inherit;
  background: transparent;
}

.filter-select {
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  background: var(--color-surface, #FFFFFF);
  font-size: 13px;
  color: var(--color-text-primary, #0E211B);
}

.period-badge {
  margin-left: auto;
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

.closing-warn-banner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 16px;
  margin-bottom: 16px;
  border-radius: 10px;
  background: var(--color-status-amber-bg, #FEF3C7);
  border: 1px solid var(--color-status-amber-border, #FCD34D);
}

.cwb-left {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.cwb-title {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--color-status-amber-fg, #92400E);
}

.cwb-desc {
  font-size: 12.5px;
  color: #78350F;
  margin-top: 2px;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.sum-card {
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sum-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary, #5C6E68);
}

.sum-val {
  font-size: 24px;
  color: var(--color-text-primary, #0E211B);
}

.sum-sub {
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
}

.table-panel {
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  overflow: hidden;
}

.table-scroll {
  overflow-x: auto;
}

.recap-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.recap-table th {
  text-align: left;
  padding: 11px 12px;
  background: var(--color-surface-subtle, #EFF5F2);
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
  font-size: 11.5px;
  font-weight: 700;
  color: var(--color-text-secondary, #5C6E68);
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.recap-table td {
  padding: 12px;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
  vertical-align: middle;
}

.recap-table th.num,
.recap-table td.num {
  text-align: right;
  white-space: nowrap;
}

.emp-name {
  font-weight: 700;
  color: var(--color-text-primary, #0E211B);
}

.emp-job {
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
}

.pending-mini {
  font-size: 11px;
  color: var(--color-status-amber-fg, #92400E);
  font-weight: 600;
  margin-top: 2px;
}

.div-label {
  font-weight: 600;
  color: var(--color-text-primary, #0E211B);
}

.target-main {
  font-weight: 700;
  color: var(--color-text-primary, #0E211B);
}

.target-sub {
  font-size: 11.5px;
  color: var(--color-text-secondary, #5C6E68);
}

.net-val {
  font-weight: 700;
  font-size: 14.5px;
  color: var(--color-text-primary, #0E211B);
}

.pct-sub {
  font-size: 11.5px;
  color: var(--color-text-secondary, #5C6E68);
}

.cat-pill {
  display: inline-flex;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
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

.weight-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.wchip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  padding: 2px 6px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 700;
}

.w-low {
  background: var(--color-timing-ontime-bg, #E0F2FE);
  color: var(--color-timing-ontime-fg, #075985);
}
.w-med {
  background: var(--color-brand-tint, #E6F4EE);
  color: var(--color-brand-primary, #00674D);
}
.w-high {
  background: var(--color-status-amber-bg, #FEF3C7);
  color: var(--color-status-amber-fg, #92400E);
}
.w-vh {
  background: var(--color-status-red-bg, #FEE2E2);
  color: var(--color-status-red-fg, #991B1B);
}

.empty-box {
  padding: 36px 20px;
  text-align: center;
  color: var(--color-text-secondary, #5C6E68);
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13px;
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

.fw-bold {
  font-weight: 700;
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
  max-width: 540px;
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

.two-col {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.form-label {
  display: block;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--color-text-primary, #0E211B);
  margin-bottom: 4px;
}

.form-input,
.form-textarea {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 13.5px;
  font-family: inherit;
  color: var(--color-text-primary, #0E211B);
  background: var(--color-surface, #FFFFFF);
}

.field-hint {
  margin: 5px 0 0;
  font-size: 11.5px;
  color: var(--color-text-secondary, #5C6E68);
  line-height: 1.4;
}

.modal-desc {
  margin: 0;
  font-size: 13.5px;
  color: var(--color-text-primary, #0E211B);
  line-height: 1.5;
}

.close-blocker-box {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--color-status-amber-bg, #FEF3C7);
  color: var(--color-status-amber-fg, #92400E);
  font-size: 13px;
}

.close-ready-box {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--color-status-green-bg, #DCFCE7);
  color: var(--color-status-green-fg, #166534);
  font-size: 13px;
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 18px;
  border-top: 1px solid var(--color-border-subtle, #DCE7E2);
  background: var(--color-surface-subtle, #EFF5F2);
}

@media print {
  .no-print {
    display: none !important;
  }
  .page-wrap {
    background: #FFFFFF;
  }
  .page-content {
    max-width: 100%;
    padding: 0;
  }
  .table-panel {
    border: none;
  }
}

@media (max-width: 640px) {
  .page-content {
    padding: 16px 14px 36px;
  }
  .two-col {
    grid-template-columns: 1fr;
  }
}
</style>
