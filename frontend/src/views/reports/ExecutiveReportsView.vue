<script setup lang="ts">
import ToastPopup from '../../components/ToastPopup.vue';
import TopBar from '../../components/TopBar.vue';
import { ref, computed, onMounted } from 'vue';
import { RouterLink } from 'vue-router';
import { apiClient } from '../../api/client';
import { EMPLOYMENT_STATUS_FILTER_OPTIONS } from '../../utils/employmentStatus';
import { formatDateRangeWib, getTodayIsoWib } from '../../utils/dateTime';
import {
  Download,
  Printer,
  Clock,
  TrendingUp,
  Info,
  Handshake,
  AlertTriangle,
  Layers,
  Gauge,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
} from 'lucide-vue-next';

type ReportTab = 'executive' | 'cross-team' | 'category' | 'workload';

interface SummaryData {
  totalEmployees: number;
  participationRate: number;
  onTimePercent: number;
  latePercent: number;
  noSubmissionPercent: number;
  openBlockersCount?: number;
  resolvedBlockersCount: number;
  avgBlockerMttrHours: number;
  excludedSlotsCount: number;
}

interface DepartmentItem {
  functionCode?: string;
  department: string;
  employmentStatus?: string;
  totalMembers: number;
  participationRate: number;
  onTimePercent: number;
  latePercent: number;
  noSubmissionPercent: number;
  openBlockersCount: number;
  resolvedBlockersCount?: number;
  mttrHours: number;
  excludedSlotsCount?: number;
}

interface PolicyTimingInfo {
  morningOnTimeCutoff: string;
  morningLockCutoff: string;
  eodOnTimeCutoff: string;
  eodLockCutoff: string;
}

interface DivisionOption {
  value: string;
  label: string;
}

interface PeriodRangeInfo {
  startDate: string;
  endDate: string;
  workingDaysCount: number;
}

interface ReportResponse {
  period: string;
  employmentStatusFilter?: string;
  scope?: 'COMPANY' | 'DIVISION';
  lockedFunction?: string | null;
  functionFilter?: string;
  availableFunctions?: DivisionOption[];
  periodRange?: PeriodRangeInfo;
  policyTiming?: PolicyTimingInfo;
  summary: SummaryData;
  departmentBreakdown: DepartmentItem[];
}

interface CrossTeamMatrixItem {
  helperFunction: string;
  helperDivision: string;
  assistedFunction: string;
  assistedDivision: string;
  totalHelps: number;
  resolvedHelps: number;
  partialHelps: number;
  isCrossDivision: boolean;
}

interface CrossTeamContributorItem {
  userId: string;
  fullName: string;
  jobTitle: string;
  functionCode: string;
  division: string;
  totalHelps: number;
  crossDivisionHelps: number;
  resolvedHelps: number;
  partialHelps: number;
}

interface CrossTeamLogItem {
  id: string;
  createdAt: string;
  blockerId: string;
  blockerTitle: string;
  blockerType: string;
  severity: string;
  blockerStatus: string;
  supporterUserId: string;
  supporterName: string;
  supporterDivision: string;
  requesterUserId: string;
  requesterName: string;
  requesterDivision: string;
  supportKind: 'CROSS_DIVISION' | 'PEER_SUPPORT';
  outcomeStatus: 'RESOLVED' | 'PARTIAL';
  actionTaken: string;
  resultNote: string;
}

interface CrossTeamSupportResponse {
  period: string;
  scope?: 'COMPANY' | 'DIVISION';
  lockedFunction?: string | null;
  functionFilter?: string;
  availableFunctions?: DivisionOption[];
  periodRange?: PeriodRangeInfo;
  summary: {
    totalSupportActions: number;
    crossDivisionActions: number;
    resolvedTicketsAssisted: number;
    activeHelpersCount: number;
    topHelperDivision: { division: string; count: number } | null;
    topAssistedDivision: { division: string; count: number } | null;
  };
  divisionMatrix: CrossTeamMatrixItem[];
  contributorSummary: CrossTeamContributorItem[];
  logs: CrossTeamLogItem[];
}

interface CategoryOptionItem {
  code: string;
  name: string;
  groupName: string;
}

interface CategoryBreakdownItem {
  categoryCode: string;
  categoryName: string;
  groupName: string;
  totalTickets: number;
  openCount: number;
  resolvedCount: number;
  slaBreachedCount: number;
  avgMttrHours: number;
  isRecurring: boolean;
  recurringDivisions: Array<{ division: string; count: number }>;
}

interface CategoryEscalationCaseItem {
  ticketId: string;
  description: string;
  categoryCode: string;
  categoryName: string;
  groupName: string;
  severity: string;
  status: string;
  isPaused: boolean;
  raisedByName: string;
  raisedByDivision: string;
  assignedOwnerName: string;
  assignedOwnerDivision: string;
  raisedAt: string;
  ageHours: number;
  isSlaBreached: boolean;
  autoEscalationLevel: number;
  recurrenceCount: number;
  escalationReasons: string[];
  recommendedAction: string;
  ticketUrl: string;
}

interface CategoryAnalysisResponse {
  period: string;
  scope?: 'COMPANY' | 'DIVISION';
  lockedFunction?: string | null;
  functionFilter?: string;
  categoryFilter?: string;
  availableFunctions?: DivisionOption[];
  availableCategories?: CategoryOptionItem[];
  periodRange?: PeriodRangeInfo;
  summary: {
    totalTickets: number;
    openTickets: number;
    resolvedTickets: number;
    slaBreachedTickets: number;
    recurringCategoriesCount: number;
    escalationCasesCount: number;
    avgMttrHours: number;
  };
  categoryBreakdown: CategoryBreakdownItem[];
  escalationCases: CategoryEscalationCaseItem[];
}

type WorkloadLevel = 'HIGH' | 'NORMAL' | 'LOW' | 'EXEMPT';

interface MemberWorkloadItem {
  userId: string;
  fullName: string;
  jobTitle: string;
  functionCode: string;
  division: string;
  employmentStatus: string;
  effectiveWorkingDays: number;
  totalCommitments: number;
  avgCommitmentsPerDay: number;
  additionalWorksCount: number;
  activeBlockerPicCount: number;
  carryOverCount: number;
  recurringCarryOverCount: number;
  carryOverRatioPercent: number;
  workloadIndex: number;
  workloadLevel: WorkloadLevel;
  workloadLabel: string;
  workloadReason: string;
}

interface DivisionWorkloadItem {
  functionCode: string;
  division: string;
  activeMembers: number;
  exemptMembers: number;
  totalCommitments: number;
  avgCommitmentsPerMemberPerDay: number;
  totalAdditionalWorks: number;
  activeBlockerPicCount: number;
  totalCarryOvers: number;
  recurringCarryOvers: number;
  carryOverRatioPercent: number;
  avgWorkloadIndex: number;
  workloadLevel: Exclude<WorkloadLevel, 'EXEMPT'>;
  workloadLabel: string;
  workloadExplanation: string;
  highLoadMembersCount: number;
  normalLoadMembersCount: number;
  lowLoadMembersCount: number;
  members: MemberWorkloadItem[];
}

interface WorkloadReportResponse {
  period: string;
  employmentStatusFilter?: string;
  scope?: 'COMPANY' | 'DIVISION';
  lockedFunction?: string | null;
  functionFilter?: string;
  availableFunctions?: DivisionOption[];
  periodRange?: PeriodRangeInfo;
  scoringNote?: string;
  summary: {
    totalOperationalMembers: number;
    activeMembers: number;
    exemptMembers: number;
    totalCommitments: number;
    avgCommitmentsPerMemberPerDay: number;
    totalAdditionalWorks: number;
    totalActiveBlockerPicCount: number;
    totalCarryOvers: number;
    highLoadDivisionsCount: number;
    normalLoadDivisionsCount: number;
    lowLoadDivisionsCount: number;
  };
  divisionWorkloads: DivisionWorkloadItem[];
}

const DEFAULT_PERIOD_BY_TAB: Record<ReportTab, string> = {
  executive: 'today',
  'cross-team': 'month',
  category: 'month',
  workload: 'week',
};

const activeTab = ref<ReportTab>('executive');
const loading = ref(false);
const exporting = ref(false);
const hasLoaded = ref(false);
const activePeriod = ref('today');
const periodTouchedByUser = ref(false);
const selectedEmploymentStatus = ref('ALL');
const selectedDivision = ref('ALL');
const selectedCategoryCode = ref('ALL');
const expandedWorkloadDivisions = ref<Record<string, boolean>>({});

const report = ref<ReportResponse>({
  period: 'today',
  scope: 'COMPANY',
  lockedFunction: null,
  functionFilter: 'ALL',
  availableFunctions: [],
  policyTiming: {
    morningOnTimeCutoff: '09:00',
    morningLockCutoff: '09:30',
    eodOnTimeCutoff: '17:00',
    eodLockCutoff: '21:00',
  },
  summary: {
    totalEmployees: 0,
    participationRate: 0,
    onTimePercent: 0,
    latePercent: 0,
    noSubmissionPercent: 0,
    openBlockersCount: 0,
    resolvedBlockersCount: 0,
    avgBlockerMttrHours: 0,
    excludedSlotsCount: 0,
  },
  departmentBreakdown: [],
});

const crossTeamReport = ref<CrossTeamSupportResponse>({
  period: 'month',
  scope: 'COMPANY',
  lockedFunction: null,
  functionFilter: 'ALL',
  availableFunctions: [],
  summary: {
    totalSupportActions: 0,
    crossDivisionActions: 0,
    resolvedTicketsAssisted: 0,
    activeHelpersCount: 0,
    topHelperDivision: null,
    topAssistedDivision: null,
  },
  divisionMatrix: [],
  contributorSummary: [],
  logs: [],
});

const categoryReport = ref<CategoryAnalysisResponse>({
  period: 'month',
  scope: 'COMPANY',
  lockedFunction: null,
  functionFilter: 'ALL',
  categoryFilter: 'ALL',
  availableFunctions: [],
  availableCategories: [],
  summary: {
    totalTickets: 0,
    openTickets: 0,
    resolvedTickets: 0,
    slaBreachedTickets: 0,
    recurringCategoriesCount: 0,
    escalationCasesCount: 0,
    avgMttrHours: 0,
  },
  categoryBreakdown: [],
  escalationCases: [],
});

const workloadReport = ref<WorkloadReportResponse>({
  period: 'week',
  scope: 'COMPANY',
  lockedFunction: null,
  functionFilter: 'ALL',
  availableFunctions: [],
  scoringNote: '',
  summary: {
    totalOperationalMembers: 0,
    activeMembers: 0,
    exemptMembers: 0,
    totalCommitments: 0,
    avgCommitmentsPerMemberPerDay: 0,
    totalAdditionalWorks: 0,
    totalActiveBlockerPicCount: 0,
    totalCarryOvers: 0,
    highLoadDivisionsCount: 0,
    normalLoadDivisionsCount: 0,
    lowLoadDivisionsCount: 0,
  },
  divisionWorkloads: [],
});

const toastMessage = ref('');
const errorMessage = ref('');

function showToast(msg: string, isError = false) {
  if (isError) {
    errorMessage.value = msg;
  } else {
    toastMessage.value = msg;
  }
}

function formatDepartmentLabel(fn?: string | null): string {
  switch (fn) {
    case 'OperationsInfrastructure':
      return 'Operations & Infrastructure';
    case 'RnD':
      return 'R&D & Technical Advisory';
    case 'Sales':
      return 'Sales';
    case 'HRGA':
      return 'HR & GA';
    default:
      return fn || '-';
  }
}

const currentMeta = computed(() => {
  if (activeTab.value === 'cross-team') return crossTeamReport.value;
  if (activeTab.value === 'category') return categoryReport.value;
  if (activeTab.value === 'workload') return workloadReport.value;
  return report.value;
});

const policyTiming = computed<PolicyTimingInfo>(() => ({
  morningOnTimeCutoff: report.value.policyTiming?.morningOnTimeCutoff || '09:00',
  morningLockCutoff: report.value.policyTiming?.morningLockCutoff || '09:30',
  eodOnTimeCutoff: report.value.policyTiming?.eodOnTimeCutoff || '17:00',
  eodLockCutoff: report.value.policyTiming?.eodLockCutoff || '21:00',
}));

const divisionOptions = computed<DivisionOption[]>(() => {
  const opts = currentMeta.value.availableFunctions || [];
  return opts.length > 0 ? opts : report.value.availableFunctions || [];
});

const groupedCategoryOptions = computed(() => {
  const groups = new Map<string, CategoryOptionItem[]>();
  for (const cat of categoryReport.value.availableCategories || []) {
    const list = groups.get(cat.groupName) || [];
    list.push(cat);
    groups.set(cat.groupName, list);
  }
  return Array.from(groups.entries()).map(([groupName, items]) => ({
    groupName,
    items,
  }));
});

const isDivisionLocked = computed(() => {
  if (currentMeta.value.scope !== 'DIVISION') return false;
  if (currentMeta.value.lockedFunction) return true;
  return divisionOptions.value.length <= 1;
});

const lockedFunctionLabel = computed(() => {
  if (currentMeta.value.lockedFunction) {
    return formatDepartmentLabel(currentMeta.value.lockedFunction);
  }
  return report.value.departmentBreakdown[0]?.department || 'Divisi Anda';
});

const scopeLabelText = computed(() => {
  if (isDivisionLocked.value) {
    return `Khusus Divisi ${lockedFunctionLabel.value}`;
  }
  if (selectedDivision.value !== 'ALL') {
    const matched = divisionOptions.value.find((d) => d.value === selectedDivision.value);
    return `Filter Divisi: ${matched?.label || formatDepartmentLabel(selectedDivision.value)}`;
  }
  if (currentMeta.value.scope === 'DIVISION' && divisionOptions.value.length > 1) {
    return `Divisi Binaan: ${divisionOptions.value.map((d) => d.label).join(' & ')}`;
  }
  return 'Seluruh Perusahaan';
});

const periodRangeText = computed(() => {
  const pr = currentMeta.value.periodRange;
  if (!hasLoaded.value || !pr?.startDate || !pr?.endDate) return '';
  const rangeStr = formatDateRangeWib(pr.startDate, pr.endDate);
  const days = pr.workingDaysCount ?? 0;
  return `${rangeStr} (${days} hari kerja)`;
});

const hasActiveFilters = computed(
  () =>
    activePeriod.value !== DEFAULT_PERIOD_BY_TAB[activeTab.value] ||
    ((activeTab.value === 'executive' || activeTab.value === 'workload') &&
      selectedEmploymentStatus.value !== 'ALL') ||
    (activeTab.value === 'category' && selectedCategoryCode.value !== 'ALL') ||
    (!isDivisionLocked.value && selectedDivision.value !== 'ALL'),
);

const canExportCurrentTab = computed(() => {
  if (loading.value || exporting.value) return false;
  if (activeTab.value === 'executive') return report.value.departmentBreakdown.length > 0;
  if (activeTab.value === 'cross-team') return crossTeamReport.value.logs.length > 0;
  if (activeTab.value === 'category') return categoryReport.value.categoryBreakdown.length > 0;
  return workloadReport.value.divisionWorkloads.length > 0;
});

function buildCommonQueryParams(): URLSearchParams {
  const query = new URLSearchParams({ period: activePeriod.value });
  if (!isDivisionLocked.value && selectedDivision.value !== 'ALL') {
    query.set('function', selectedDivision.value);
  }
  if (
    (activeTab.value === 'executive' || activeTab.value === 'workload') &&
    selectedEmploymentStatus.value !== 'ALL'
  ) {
    query.set('employmentStatus', selectedEmploymentStatus.value);
  }
  if (activeTab.value === 'category' && selectedCategoryCode.value !== 'ALL') {
    query.set('categoryCode', selectedCategoryCode.value);
  }
  return query;
}

async function loadExecutiveReport() {
  const query = buildCommonQueryParams();
  const res = await apiClient<ReportResponse>(`/v1/reports/executive?${query.toString()}`);
  const data = res?.data || res;
  if (data && data.summary) {
    report.value = {
      ...data,
      scope: data.scope || 'COMPANY',
      availableFunctions: data.availableFunctions || [],
      summary: {
        ...data.summary,
        resolvedBlockersCount: data.summary.resolvedBlockersCount ?? 0,
        excludedSlotsCount: data.summary.excludedSlotsCount ?? 0,
      },
    };
    if (data.scope === 'DIVISION' && (data.lockedFunction || (data.availableFunctions || []).length <= 1)) {
      selectedDivision.value = 'ALL';
    }
    hasLoaded.value = true;
  }
}

async function loadCrossTeamSupportReport() {
  const query = buildCommonQueryParams();
  const res = await apiClient<CrossTeamSupportResponse>(
    `/v1/reports/cross-team-support?${query.toString()}`,
  );
  const data = res?.data || res;
  if (data && data.summary) {
    crossTeamReport.value = {
      ...data,
      scope: data.scope || 'COMPANY',
      availableFunctions: data.availableFunctions || [],
      divisionMatrix: data.divisionMatrix || [],
      contributorSummary: data.contributorSummary || [],
      logs: data.logs || [],
    };
    if (data.scope === 'DIVISION' && (data.lockedFunction || (data.availableFunctions || []).length <= 1)) {
      selectedDivision.value = 'ALL';
    }
    hasLoaded.value = true;
  }
}

async function loadCategoryAnalysisReport() {
  const query = buildCommonQueryParams();
  const res = await apiClient<CategoryAnalysisResponse>(
    `/v1/reports/category-analysis?${query.toString()}`,
  );
  const data = res?.data || res;
  if (data && data.summary) {
    categoryReport.value = {
      ...data,
      scope: data.scope || 'COMPANY',
      availableFunctions: data.availableFunctions || [],
      availableCategories: data.availableCategories || [],
      categoryBreakdown: data.categoryBreakdown || [],
      escalationCases: data.escalationCases || [],
    };
    if (data.scope === 'DIVISION' && (data.lockedFunction || (data.availableFunctions || []).length <= 1)) {
      selectedDivision.value = 'ALL';
    }
    hasLoaded.value = true;
  }
}

async function loadWorkloadReport() {
  const query = buildCommonQueryParams();
  const res = await apiClient<WorkloadReportResponse>(
    `/v1/reports/workload?${query.toString()}`,
  );
  const data = res?.data || res;
  if (data && data.summary) {
    workloadReport.value = {
      ...data,
      scope: data.scope || 'COMPANY',
      availableFunctions: data.availableFunctions || [],
      divisionWorkloads: data.divisionWorkloads || [],
    };
    if (data.scope === 'DIVISION' && (data.lockedFunction || (data.availableFunctions || []).length <= 1)) {
      selectedDivision.value = 'ALL';
    }
    hasLoaded.value = true;
  }
}

async function loadReport() {
  loading.value = true;
  try {
    if (activeTab.value === 'cross-team') {
      await loadCrossTeamSupportReport();
    } else if (activeTab.value === 'category') {
      await loadCategoryAnalysisReport();
    } else if (activeTab.value === 'workload') {
      await loadWorkloadReport();
    } else {
      await loadExecutiveReport();
    }
  } catch (err: any) {
    showToast(err.message || 'Gagal memuat laporan eksekutif.', true);
  } finally {
    loading.value = false;
  }
}

function selectTab(tab: ReportTab) {
  if (activeTab.value === tab) return;
  activeTab.value = tab;
  if (!periodTouchedByUser.value) {
    activePeriod.value = DEFAULT_PERIOD_BY_TAB[tab];
  }
  loadReport();
}

function handlePeriodChange(p: string) {
  periodTouchedByUser.value = true;
  activePeriod.value = p;
  loadReport();
}

function resetFilters() {
  periodTouchedByUser.value = false;
  activePeriod.value = DEFAULT_PERIOD_BY_TAB[activeTab.value];
  selectedEmploymentStatus.value = 'ALL';
  selectedDivision.value = 'ALL';
  selectedCategoryCode.value = 'ALL';
  loadReport();
}

function filterByCategoryRow(code: string) {
  selectedCategoryCode.value = code;
  loadReport();
}

function toggleWorkloadMembers(functionCode: string) {
  expandedWorkloadDivisions.value = {
    ...expandedWorkloadDivisions.value,
    [functionCode]: !expandedWorkloadDivisions.value[functionCode],
  };
}

function formatSeverityLabel(sev: string): string {
  switch (sev) {
    case 'CRITICAL':
      return 'Kritis';
    case 'HIGH':
      return 'Tinggi';
    case 'MEDIUM':
      return 'Sedang';
    default:
      return 'Rendah';
  }
}

function formatStatusLabel(status: string): string {
  switch (status) {
    case 'OPEN':
      return 'Menunggu';
    case 'ACKNOWLEDGED':
      return 'Diterima PIC';
    case 'IN_PROGRESS':
      return 'Sedang Ditangani';
    case 'PAUSED':
      return 'Dijeda Sementara';
    case 'RESOLVED':
      return 'Menunggu Konfirmasi';
    case 'CLOSED':
      return 'Selesai';
    case 'ACCEPTED_RISK':
      return 'Risiko Diterima';
    default:
      return status;
  }
}

function formatWorkloadBadgeClass(level: WorkloadLevel): string {
  if (level === 'HIGH') return 'workload-high';
  if (level === 'LOW') return 'workload-low';
  if (level === 'EXEMPT') return 'workload-exempt';
  return 'workload-normal';
}

function handlePrint() {
  if (typeof window !== 'undefined' && typeof window.print === 'function') {
    window.print();
  }
}

async function handleExport() {
  if (!canExportCurrentTab.value) return;
  exporting.value = true;
  try {
    showToast('Menyiapkan dan mengunduh berkas laporan CSV...');
    const baseUrl = import.meta.env.VITE_API_BASE_URL || '/api';
    const query = buildCommonQueryParams();

    let exportPath = '/v1/reports/export';
    if (activeTab.value === 'cross-team') exportPath = '/v1/reports/cross-team-support/export';
    else if (activeTab.value === 'category') exportPath = '/v1/reports/category-analysis/export';
    else if (activeTab.value === 'workload') exportPath = '/v1/reports/workload/export';

    const exportUrl = `${baseUrl}${exportPath}?${query.toString()}`;
    const res = await fetch(exportUrl, {
      credentials: 'include',
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      throw new Error(errJson?.error?.message || errJson?.message || 'Gagal mengunduh berkas laporan CSV.');
    }
    const blob =
      typeof res.blob === 'function'
        ? await res.blob()
        : new Blob([await res.text()], { type: 'text/csv; charset=utf-8' });
    const disposition = res.headers?.get?.('content-disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    const wibToday = getTodayIsoWib();
    const empSuffix =
      selectedEmploymentStatus.value !== 'ALL'
        ? `-${selectedEmploymentStatus.value.toLowerCase()}`
        : '';
    const divSuffix =
      !isDivisionLocked.value && selectedDivision.value !== 'ALL'
        ? `-${selectedDivision.value.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
        : '';
    const fallbackName = `workpulse-report-${activePeriod.value}${divSuffix}${empSuffix}-${wibToday}.csv`;

    if (typeof window !== 'undefined' && typeof window.URL?.createObjectURL === 'function') {
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', match?.[1] || fallbackName);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
    }
    showToast('Berkas laporan CSV berhasil diunduh.');
  } catch (err: any) {
    showToast(err.message || 'Gagal mengekspor laporan.', true);
  } finally {
    exporting.value = false;
  }
}

onMounted(() => {
  loadReport();
});
</script>

<template>
  <div class="reports-layout">
    <TopBar breadcrumb="Management / Laporan Eksekutif" />

    <!-- Toasts -->
    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = ''"
      @clear-error="errorMessage = ''"
    />

    <main class="main-content">
      <!-- Page Header + Actions -->
      <div class="page-heading">
        <div class="page-heading-info">
          <div class="eyebrow-row">
            <span class="eyebrow">Laporan &amp; Analitik Organisasi</span>
            <span
              class="scope-badge"
              :class="isDivisionLocked ? 'division' : 'company'"
              data-testid="reports-scope-badge"
            >
              {{ scopeLabelText }}
            </span>
          </div>
          <h1>Laporan Eksekutif</h1>
          <p class="subtitle">
            Ringkasan tren kepatuhan harian, bantuan lintas tim, analisis kategori kendala, serta peta beban kerja antar unit kerja tanpa pemeringkatan individu.
          </p>
          <p v-if="periodRangeText" class="period-range-line" data-testid="reports-period-range">
            Rentang data: <strong>{{ periodRangeText }}</strong>
          </p>
        </div>

        <div class="header-actions">
          <button
            type="button"
            class="btn btn-secondary"
            data-testid="btn-export-csv"
            :disabled="!canExportCurrentTab"
            @click="handleExport"
          >
            <Download :size="15" />
            <span>{{ exporting ? 'Menyiapkan CSV...' : 'Unduh Laporan (CSV)' }}</span>
          </button>
          <button
            type="button"
            class="btn btn-primary"
            data-testid="btn-print-report"
            :disabled="!canExportCurrentTab"
            @click="handlePrint"
          >
            <Printer :size="15" />
            <span>Cetak / PDF</span>
          </button>
        </div>
      </div>

      <!-- 4 Tab Navigasi Laporan Manajemen -->
      <div class="report-tabs" role="tablist" aria-label="Kategori Laporan Manajemen">
        <button
          type="button"
          role="tab"
          class="report-tab-btn"
          :class="{ active: activeTab === 'executive' }"
          :aria-selected="activeTab === 'executive'"
          data-testid="report-tab-executive"
          @click="selectTab('executive')"
        >
          <TrendingUp :size="15" />
          <span>Kepatuhan &amp; Kendala Unit Kerja</span>
        </button>
        <button
          type="button"
          role="tab"
          class="report-tab-btn"
          :class="{ active: activeTab === 'cross-team' }"
          :aria-selected="activeTab === 'cross-team'"
          data-testid="report-tab-cross-team"
          @click="selectTab('cross-team')"
        >
          <Handshake :size="15" />
          <span>Bantuan Lintas Tim</span>
        </button>
        <button
          type="button"
          role="tab"
          class="report-tab-btn"
          :class="{ active: activeTab === 'category' }"
          :aria-selected="activeTab === 'category'"
          data-testid="report-tab-category"
          @click="selectTab('category')"
        >
          <Layers :size="15" />
          <span>Kategori &amp; Eskalasi</span>
        </button>
        <button
          type="button"
          role="tab"
          class="report-tab-btn"
          :class="{ active: activeTab === 'workload' }"
          :aria-selected="activeTab === 'workload'"
          data-testid="report-tab-workload"
          @click="selectTab('workload')"
        >
          <Gauge :size="15" />
          <span>Beban Kerja Tim</span>
        </button>
      </div>

      <!-- Filter Bar: Periode, Divisi, Kategori / Status Karyawan, Reset -->
      <div class="filter-bar">
        <div class="filter-row">
          <div class="time-presets" role="group" aria-label="Pilih Periode Waktu">
            <button
              type="button"
              class="preset-btn"
              :class="{ active: activePeriod === 'today' }"
              @click="handlePeriodChange('today')"
            >
              Hari Ini
            </button>
            <button
              type="button"
              class="preset-btn"
              :class="{ active: activePeriod === 'week' }"
              @click="handlePeriodChange('week')"
            >
              Pekan Ini
            </button>
            <button
              type="button"
              class="preset-btn"
              :class="{ active: activePeriod === 'month' }"
              @click="handlePeriodChange('month')"
            >
              Bulan Ini
            </button>
            <button
              type="button"
              class="preset-btn"
              :class="{ active: activePeriod === 'quarter' }"
              @click="handlePeriodChange('quarter')"
            >
              Kuartal Ini
            </button>
          </div>

          <div class="filter-controls">
            <select
              v-if="!isDivisionLocked && divisionOptions.length > 0"
              v-model="selectedDivision"
              class="emp-filter-select"
              data-testid="reports-division-filter"
              aria-label="Filter Divisi"
              @change="loadReport"
            >
              <option value="ALL">
                {{ currentMeta.scope === 'DIVISION' ? 'Semua Divisi Binaan' : 'Semua Divisi' }}
              </option>
              <option
                v-for="div in divisionOptions"
                :key="div.value"
                :value="div.value"
              >
                {{ div.label }}
              </option>
            </select>
            <span
              v-else-if="isDivisionLocked"
              class="division-lock-chip"
              data-testid="reports-division-locked"
            >
              Divisi: {{ lockedFunctionLabel }}
            </span>

            <select
              v-if="activeTab === 'executive' || activeTab === 'workload'"
              v-model="selectedEmploymentStatus"
              class="emp-filter-select"
              data-testid="reports-employment-status-filter"
              aria-label="Filter Status Karyawan"
              @change="loadReport"
            >
              <option
                v-for="opt in EMPLOYMENT_STATUS_FILTER_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </option>
            </select>

            <select
              v-if="activeTab === 'category'"
              v-model="selectedCategoryCode"
              class="emp-filter-select"
              data-testid="reports-category-filter"
              aria-label="Filter Kategori Kendala"
              @change="loadReport"
            >
              <option value="ALL">Semua Kategori Kendala</option>
              <optgroup
                v-for="grp in groupedCategoryOptions"
                :key="grp.groupName"
                :label="grp.groupName"
              >
                <option
                  v-for="cat in grp.items"
                  :key="cat.code"
                  :value="cat.code"
                >
                  {{ cat.name }}
                </option>
              </optgroup>
            </select>

            <button
              v-if="hasActiveFilters"
              type="button"
              class="btn btn-reset"
              data-testid="reports-reset-filters"
              @click="resetFilters"
            >
              Tampilkan Semua
            </button>
          </div>
        </div>
      </div>

      <!-- TAB 1: Kepatuhan & Kendala Unit Kerja (Eksisting) -->
      <template v-if="activeTab === 'executive'">
        <!-- 5 Summary Metrics Cards -->
        <div class="metrics-row">
          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Partisipasi Harian</span>
              <TrendingUp :size="16" class="text-brand" />
            </div>
            <div class="summary-num text-brand">
              {{ hasLoaded ? `${report.summary.participationRate}%` : '—' }}
            </div>
            <div class="summary-foot">
              <template v-if="hasLoaded">
                {{ report.summary.totalEmployees }} personil
                <template v-if="report.summary.excludedSlotsCount > 0">
                  · {{ report.summary.excludedSlotsCount }} cuti/dispensasi dikecualikan
                </template>
              </template>
              <template v-else>Memuat data kepatuhan...</template>
            </div>
          </div>

          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Tepat Waktu</span>
            </div>
            <div class="summary-num timing-ontime-text">
              {{ hasLoaded ? `${report.summary.onTimePercent}%` : '—' }}
            </div>
            <div class="summary-pill-wrap">
              <span class="pill timing-ontime" data-testid="cutoff-badge-ontime">
                ≤ {{ policyTiming.morningOnTimeCutoff }} WIB
              </span>
              <span class="summary-foot">Sebelum batas tepat waktu</span>
            </div>
          </div>

          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Terlambat Sah</span>
            </div>
            <div class="summary-num timing-late-text">
              {{ hasLoaded ? `${report.summary.latePercent}%` : '—' }}
            </div>
            <div class="summary-pill-wrap">
              <span class="pill timing-late" data-testid="cutoff-badge-late">
                {{ policyTiming.morningOnTimeCutoff }}–{{ policyTiming.morningLockCutoff }} WIB
              </span>
              <span class="summary-foot">Lewat jam tepat waktu</span>
            </div>
          </div>

          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Belum Mengisi</span>
            </div>
            <div class="summary-num timing-nosub-text">
              {{ hasLoaded ? `${report.summary.noSubmissionPercent}%` : '—' }}
            </div>
            <div class="summary-pill-wrap">
              <span class="pill timing-nosub" data-testid="cutoff-badge-nosub">
                Lewat {{ policyTiming.morningLockCutoff }} WIB
              </span>
              <span class="summary-foot">Di luar cuti &amp; dispensasi sah</span>
            </div>
          </div>

          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Rata-rata Selesai Kendala</span>
              <Clock :size="16" class="text-muted-icon" />
            </div>
            <div class="summary-num" data-testid="metric-mttr">
              {{
                hasLoaded && report.summary.resolvedBlockersCount > 0
                  ? `${report.summary.avgBlockerMttrHours} Jam`
                  : '—'
              }}
            </div>
            <div class="summary-foot">
              <template v-if="hasLoaded">
                {{
                  report.summary.resolvedBlockersCount > 0
                    ? `Dari ${report.summary.resolvedBlockersCount} kendala selesai`
                    : 'Belum ada kendala selesai'
                }}
              </template>
              <template v-else>Memuat data kendala...</template>
            </div>
          </div>
        </div>

        <div class="guardrail-callout">
          <Info :size="20" class="guardrail-icon" />
          <div>
            <strong>Prinsip Non-Hukuman (Non-Punitive):</strong> Laporan ini dirancang untuk perbaikan berkelanjutan alur kerja dan identifikasi hambatan tim, bukan sebagai alat pemeringkatan personil secara individual. Gunakan data di bawah ini untuk merancang dukungan dan pembagian beban kerja lintas fungsi.
          </div>
        </div>

        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Rekapitulasi Kepatuhan &amp; Kendala per Unit Kerja</h2>
              <p class="panel-subtitle">
                Agregasi partisipasi, ketepatan waktu, dan kendala aktif pada masing-masing divisi.
              </p>
            </div>
            <span class="pill neutral unit-count-pill" data-testid="unit-count-badge">
              {{ report.departmentBreakdown.length }} Unit Kerja
            </span>
          </div>

          <p class="mobile-scroll-hint">Geser tabel ke samping untuk melihat seluruh kolom.</p>

          <div v-if="loading" class="empty-state">
            <Clock :size="24" class="spin" />
            <p>Memuat rekapitulasi laporan...</p>
          </div>

          <div v-else class="table-wrap">
            <table class="report-table">
              <thead>
                <tr>
                  <th scope="col">Departemen / Unit Kerja</th>
                  <th scope="col" class="text-center">Status Karyawan</th>
                  <th scope="col" class="text-center">Personil</th>
                  <th scope="col" class="text-center">Partisipasi</th>
                  <th scope="col" class="text-center">Tepat Waktu</th>
                  <th scope="col" class="text-center">Terlambat</th>
                  <th scope="col" class="text-center">Belum Mengisi</th>
                  <th scope="col" class="text-center">Kendala Aktif</th>
                  <th scope="col" class="text-center">Rata-rata Selesai</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="report.departmentBreakdown.length === 0">
                  <td colspan="9" class="empty-table-cell">
                    <p>Belum ada data karyawan untuk penyaring yang dipilih.</p>
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm-reset"
                      data-testid="empty-reset-filters"
                      @click="resetFilters"
                    >
                      Tampilkan Semua
                    </button>
                  </td>
                </tr>
                <tr v-for="dept in report.departmentBreakdown" :key="dept.department">
                  <td>
                    <strong>{{ dept.department }}</strong>
                  </td>
                  <td class="text-center">
                    <span
                      :class="dept.employmentStatus === 'Intern' ? 'badge-intern' : dept.employmentStatus === 'Kontrak' ? 'badge-contract' : dept.employmentStatus === 'Masa Percobaan' ? 'badge-probation' : 'pill neutral'"
                    >
                      {{ dept.employmentStatus || 'Semua Status' }}
                    </span>
                  </td>
                  <td class="text-center">{{ dept.totalMembers }} Orang</td>
                  <td class="text-center">
                    <span class="bold">{{ dept.participationRate }}%</span>
                  </td>
                  <td class="text-center">
                    <span class="badge ontime">{{ dept.onTimePercent }}%</span>
                  </td>
                  <td class="text-center">
                    <span class="badge late">{{ dept.latePercent }}%</span>
                  </td>
                  <td class="text-center">
                    <span class="badge nosub">{{ dept.noSubmissionPercent }}%</span>
                  </td>
                  <td class="text-center">
                    <span :class="{ 'text-red bold': dept.openBlockersCount > 0 }">{{ dept.openBlockersCount }}</span>
                  </td>
                  <td class="text-center">
                    {{ (dept.resolvedBlockersCount ?? 0) > 0 ? `${dept.mttrHours} Jam` : '—' }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>

      <!-- TAB 2: Laporan Bantuan Lintas Tim -->
      <template v-else-if="activeTab === 'cross-team'">
        <div class="metrics-row metrics-row-4">
          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Total Aksi Bantuan</span>
              <Handshake :size="16" class="text-brand" />
            </div>
            <div class="summary-num text-brand" data-testid="cross-team-total-helps">
              {{ crossTeamReport.summary.totalSupportActions }}
            </div>
            <div class="summary-foot">
              {{ crossTeamReport.summary.activeHelpersCount }} penolong aktif tercatat
            </div>
          </div>

          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Bantuan Lintas Divisi</span>
            </div>
            <div class="summary-num timing-ontime-text" data-testid="cross-team-cross-div">
              {{ crossTeamReport.summary.crossDivisionActions }}
            </div>
            <div class="summary-foot">Kontribusi ke divisi berbeda</div>
          </div>

          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Tiket Tuntas Dibantu</span>
            </div>
            <div class="summary-num" data-testid="cross-team-resolved">
              {{ crossTeamReport.summary.resolvedTicketsAssisted }}
            </div>
            <div class="summary-foot">Kendala selesai dengan bantuan tim</div>
          </div>

          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Divisi Paling Aktif</span>
            </div>
            <div class="summary-num-sm text-brand">
              {{ crossTeamReport.summary.topHelperDivision?.division || 'Belum ada' }}
            </div>
            <div class="summary-foot">
              <template v-if="crossTeamReport.summary.topAssistedDivision">
                Terbanyak dibantu: {{ crossTeamReport.summary.topAssistedDivision.division }}
                ({{ crossTeamReport.summary.topAssistedDivision.count }}x)
              </template>
              <template v-else>Belum ada aktivitas bantuan</template>
            </div>
          </div>
        </div>

        <div v-if="loading" class="panel empty-state">
          <Clock :size="24" class="spin" />
          <p>Memuat laporan bantuan lintas tim...</p>
        </div>

        <template v-else>
          <div class="two-col-panels">
            <!-- Matriks Antar Divisi -->
            <section class="panel">
              <div class="panel-head">
                <div>
                  <h2>Matriks Bantuan Antar Divisi</h2>
                  <p class="panel-subtitle">Aliran bantuan dari divisi penolong ke divisi terbantu.</p>
                </div>
                <span class="pill neutral">{{ crossTeamReport.divisionMatrix.length }} Jalur</span>
              </div>
              <div class="table-wrap">
                <table class="report-table">
                  <thead>
                    <tr>
                      <th scope="col">Divisi Penolong</th>
                      <th scope="col">Divisi Terbantu</th>
                      <th scope="col" class="text-center">Jumlah</th>
                      <th scope="col" class="text-center">Tuntas / Sebagian</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-if="crossTeamReport.divisionMatrix.length === 0">
                      <td colspan="4" class="empty-table-cell">
                        Belum ada catatan bantuan lintas tim pada periode ini.
                      </td>
                    </tr>
                    <tr
                      v-for="row in crossTeamReport.divisionMatrix"
                      :key="`${row.helperFunction}-${row.assistedFunction}`"
                    >
                      <td>
                        <strong>{{ row.helperDivision }}</strong>
                      </td>
                      <td>
                        {{ row.assistedDivision }}
                        <span
                          v-if="row.isCrossDivision"
                          class="pill timing-ontime ml-xs"
                        >
                          Lintas Divisi
                        </span>
                      </td>
                      <td class="text-center bold">{{ row.totalHelps }}x</td>
                      <td class="text-center">
                        <span class="badge ontime">{{ row.resolvedHelps }} Tuntas</span>
                        <span v-if="row.partialHelps > 0" class="badge late ml-xs">
                          {{ row.partialHelps }} Proses
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <!-- Rekap Penolong -->
            <section class="panel">
              <div class="panel-head">
                <div>
                  <h2>Rekap Karyawan Penolong</h2>
                  <p class="panel-subtitle">Personil yang ikut menuntaskan kendala rekan kerja.</p>
                </div>
                <span class="pill neutral">{{ crossTeamReport.contributorSummary.length }} Orang</span>
              </div>
              <div class="table-wrap">
                <table class="report-table">
                  <thead>
                    <tr>
                      <th scope="col">Karyawan</th>
                      <th scope="col">Divisi</th>
                      <th scope="col" class="text-center">Total</th>
                      <th scope="col" class="text-center">Tuntas</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-if="crossTeamReport.contributorSummary.length === 0">
                      <td colspan="4" class="empty-table-cell">
                        Belum ada kontributor bantuan pada periode ini.
                      </td>
                    </tr>
                    <tr v-for="person in crossTeamReport.contributorSummary" :key="person.userId">
                      <td>
                        <div class="cell-stack">
                          <strong>{{ person.fullName }}</strong>
                          <span v-if="person.jobTitle" class="sub-text">{{ person.jobTitle }}</span>
                        </div>
                      </td>
                      <td>{{ person.division }}</td>
                      <td class="text-center bold">
                        {{ person.totalHelps }}x
                        <span v-if="person.crossDivisionHelps > 0" class="sub-text">
                          ({{ person.crossDivisionHelps }} lintas)
                        </span>
                      </td>
                      <td class="text-center">
                        <span class="badge ontime">{{ person.resolvedHelps }}</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <!-- Log Rinci Bantuan -->
          <section class="panel mt-panel">
            <div class="panel-head">
              <div>
                <h2>Log Rinci Kontribusi Bantuan</h2>
                <p class="panel-subtitle">
                  Riwayat lengkap bantuan rekan (di luar catatan status otomatis sistem).
                </p>
              </div>
              <span class="pill neutral">{{ crossTeamReport.logs.length }} Catatan</span>
            </div>
            <div class="table-wrap">
              <table class="report-table">
                <thead>
                  <tr>
                    <th scope="col">Tanggal</th>
                    <th scope="col">Penolong</th>
                    <th scope="col">Terbantu (Pelapor)</th>
                    <th scope="col">Kendala &amp; Tindakan</th>
                    <th scope="col" class="text-center">Status</th>
                    <th scope="col" class="text-center">Tiket</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-if="crossTeamReport.logs.length === 0">
                    <td colspan="6" class="empty-table-cell">
                      <p>Belum ada log bantuan lintas tim untuk periode dan filter ini.</p>
                    </td>
                  </tr>
                  <tr v-for="log in crossTeamReport.logs" :key="log.id">
                    <td class="nowrap">{{ log.createdAt.slice(0, 10) }}</td>
                    <td>
                      <div class="cell-stack">
                        <strong>{{ log.supporterName }}</strong>
                        <span class="sub-text">{{ log.supporterDivision }}</span>
                      </div>
                    </td>
                    <td>
                      <div class="cell-stack">
                        <strong>{{ log.requesterName }}</strong>
                        <span class="sub-text">{{ log.requesterDivision }}</span>
                      </div>
                    </td>
                    <td>
                      <div class="cell-stack">
                        <strong>{{ log.blockerTitle }}</strong>
                        <span class="sub-text">Tindakan: {{ log.actionTaken }}</span>
                        <span v-if="log.resultNote" class="sub-text">Hasil: {{ log.resultNote }}</span>
                      </div>
                    </td>
                    <td class="text-center">
                      <span
                        class="badge"
                        :class="log.outcomeStatus === 'RESOLVED' ? 'ontime' : 'late'"
                      >
                        {{ log.outcomeStatus === 'RESOLVED' ? 'Tuntas Ditutup' : 'Membantu Sebagian' }}
                      </span>
                    </td>
                    <td class="text-center">
                      <RouterLink :to="`/blockers?ticketId=${log.blockerId}`" class="ticket-link">
                        Lihat <ArrowUpRight :size="13" />
                      </RouterLink>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </template>
      </template>

      <!-- TAB 3: Analisis Kategori & Eskalasi Kasus Berulang -->
      <template v-else-if="activeTab === 'category'">
        <div class="metrics-row metrics-row-4">
          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Total Kendala</span>
              <Layers :size="16" class="text-brand" />
            </div>
            <div class="summary-num text-brand" data-testid="category-total-tickets">
              {{ categoryReport.summary.totalTickets }}
            </div>
            <div class="summary-foot">
              {{ categoryReport.summary.openTickets }} masih terbuka · {{ categoryReport.summary.resolvedTickets }} selesai
            </div>
          </div>

          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Lewat Batas SLA</span>
              <AlertTriangle :size="16" class="text-red" />
            </div>
            <div class="summary-num text-red" data-testid="category-sla-breached">
              {{ categoryReport.summary.slaBreachedTickets }}
            </div>
            <div class="summary-foot">Tiket melewati target SLA</div>
          </div>

          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Kategori Berulang</span>
            </div>
            <div class="summary-num timing-late-text" data-testid="category-recurring-count">
              {{ categoryReport.summary.recurringCategoriesCount }}
            </div>
            <div class="summary-foot">
              {{ categoryReport.summary.escalationCasesCount }} kasus perlu perhatian / eskalasi
            </div>
          </div>

          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Rata-rata Selesai</span>
              <Clock :size="16" class="text-muted-icon" />
            </div>
            <div class="summary-num">
              {{ categoryReport.summary.resolvedTickets > 0 ? `${categoryReport.summary.avgMttrHours} Jam` : '—' }}
            </div>
            <div class="summary-foot">Dari kendala selesai pada kategori terpilih</div>
          </div>
        </div>

        <div v-if="loading" class="panel empty-state">
          <Clock :size="24" class="spin" />
          <p>Memuat analisis kategori dan kasus eskalasi...</p>
        </div>

        <template v-else>
          <!-- Daftar Kasus Berulang & Belum Tuntas (Siap Eskalasi) -->
          <section class="panel escalation-panel" data-testid="category-escalation-panel">
            <div class="panel-head">
              <div>
                <h2>Daftar Kasus Berulang &amp; Belum Tuntas (Siap Eskalasi)</h2>
                <p class="panel-subtitle">
                  Kendala yang muncul berulang kali (&ge; 2 kasus di divisi sama), melewati SLA, atau terbuka lebih dari 24 jam.
                </p>
              </div>
              <span
                class="pill"
                :class="categoryReport.escalationCases.length > 0 ? 'timing-late' : 'neutral'"
              >
                {{ categoryReport.escalationCases.length }} Kasus
              </span>
            </div>

            <div v-if="categoryReport.escalationCases.length === 0" class="empty-table-cell">
              Tidak ada kasus eskalasi atau pola berulang yang perlu ditindaklanjuti pada periode ini.
            </div>

            <div v-else class="escalation-list">
              <div
                v-for="item in categoryReport.escalationCases"
                :key="item.ticketId"
                class="escalation-card"
                :data-testid="`escalation-case-${item.ticketId}`"
              >
                <div class="escalation-card-top">
                  <div class="escalation-badges">
                    <span class="pill neutral">{{ item.categoryName }}</span>
                    <span
                      class="badge"
                      :class="item.severity === 'CRITICAL' || item.severity === 'HIGH' ? 'severity-high' : 'late'"
                    >
                      {{ formatSeverityLabel(item.severity) }}
                    </span>
                    <span v-if="item.isSlaBreached" class="badge severity-high">
                      Lewat SLA
                    </span>
                    <span class="badge nosub">{{ formatStatusLabel(item.status) }}</span>
                  </div>
                  <RouterLink :to="item.ticketUrl" class="ticket-link">
                    Tinjau Tiket <ArrowUpRight :size="14" />
                  </RouterLink>
                </div>

                <h3 class="escalation-title">{{ item.description }}</h3>

                <div class="escalation-meta">
                  <span>Pelapor: <strong>{{ item.raisedByName }}</strong> ({{ item.raisedByDivision }})</span>
                  <span>PIC: <strong>{{ item.assignedOwnerName }}</strong> ({{ item.assignedOwnerDivision }})</span>
                  <span>Durasi: <strong>{{ item.ageHours }} Jam</strong></span>
                </div>

                <div class="escalation-reasons">
                  <span
                    v-for="reason in item.escalationReasons"
                    :key="reason"
                    class="reason-chip"
                  >
                    {{ reason }}
                  </span>
                </div>

                <p class="escalation-recommendation">
                  <strong>Rekomendasi:</strong> {{ item.recommendedAction }}
                </p>
              </div>
            </div>
          </section>

          <!-- Tabel Ringkasan per Kategori -->
          <section class="panel mt-panel">
            <div class="panel-head">
              <div>
                <h2>Ringkasan per Kategori Kendala</h2>
                <p class="panel-subtitle">Klik "Saring" untuk memfokuskan analisis pada satu kategori tertentu.</p>
              </div>
              <span class="pill neutral">{{ categoryReport.categoryBreakdown.length }} Kategori Aktif</span>
            </div>
            <div class="table-wrap">
              <table class="report-table">
                <thead>
                  <tr>
                    <th scope="col">Kategori Kendala</th>
                    <th scope="col" class="text-center">Total</th>
                    <th scope="col" class="text-center">Terbuka</th>
                    <th scope="col" class="text-center">Selesai</th>
                    <th scope="col" class="text-center">Lewat SLA</th>
                    <th scope="col" class="text-center">MTTR</th>
                    <th scope="col">Pola Berulang</th>
                    <th scope="col" class="text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-if="categoryReport.categoryBreakdown.length === 0">
                    <td colspan="8" class="empty-table-cell">
                      Belum ada tiket kendala untuk filter kategori dan periode ini.
                    </td>
                  </tr>
                  <tr
                    v-for="cat in categoryReport.categoryBreakdown"
                    :key="cat.categoryCode"
                  >
                    <td>
                      <div class="cell-stack">
                        <strong>{{ cat.categoryName }}</strong>
                        <span class="sub-text">{{ cat.groupName }}</span>
                      </div>
                    </td>
                    <td class="text-center bold">{{ cat.totalTickets }}</td>
                    <td class="text-center">
                      <span :class="{ 'text-red bold': cat.openCount > 0 }">{{ cat.openCount }}</span>
                    </td>
                    <td class="text-center">{{ cat.resolvedCount }}</td>
                    <td class="text-center">
                      <span :class="{ 'text-red bold': cat.slaBreachedCount > 0 }">
                        {{ cat.slaBreachedCount }}
                      </span>
                    </td>
                    <td class="text-center">
                      {{ cat.resolvedCount > 0 ? `${cat.avgMttrHours} Jam` : '—' }}
                    </td>
                    <td>
                      <template v-if="cat.recurringDivisions.length > 0">
                        <span
                          v-for="rd in cat.recurringDivisions"
                          :key="rd.division"
                          class="badge late mr-xs"
                        >
                          {{ rd.division }} ({{ rd.count }}x)
                        </span>
                      </template>
                      <span v-else class="sub-text">
                        {{ cat.isRecurring ? 'Lintas divisi (≥ 2x)' : 'Tidak berulang' }}
                      </span>
                    </td>
                    <td class="text-center">
                      <button
                        type="button"
                        class="btn-inline-filter"
                        @click="filterByCategoryRow(cat.categoryCode)"
                      >
                        {{ selectedCategoryCode === cat.categoryCode ? 'Dipilih' : 'Saring' }}
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </template>
      </template>

      <!-- TAB 4: Pemetaan Beban Kerja Tim -->
      <template v-else-if="activeTab === 'workload'">
        <div class="metrics-row metrics-row-4">
          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Anggota Aktif</span>
              <Gauge :size="16" class="text-brand" />
            </div>
            <div class="summary-num text-brand" data-testid="workload-active-members">
              {{ workloadReport.summary.activeMembers }}
            </div>
            <div class="summary-foot">
              {{ workloadReport.summary.exemptMembers }} cuti/dispensasi dikecualikan
            </div>
          </div>

          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Rata-rata Komitmen / Hari</span>
            </div>
            <div class="summary-num" data-testid="workload-avg-commitments">
              {{ workloadReport.summary.avgCommitmentsPerMemberPerDay }}
            </div>
            <div class="summary-foot">
              Total {{ workloadReport.summary.totalCommitments }} komitmen + {{ workloadReport.summary.totalAdditionalWorks }} tambahan
            </div>
          </div>

          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Blocker PIC Aktif</span>
            </div>
            <div class="summary-num timing-late-text">
              {{ workloadReport.summary.totalActiveBlockerPicCount }}
            </div>
            <div class="summary-foot">
              Total {{ workloadReport.summary.totalCarryOvers }} carry-over tercatat
            </div>
          </div>

          <div class="summary-card">
            <div class="summary-card-top">
              <span class="summary-label">Sebaran Beban Divisi</span>
            </div>
            <div class="workload-dist-row">
              <span class="badge workload-high">{{ workloadReport.summary.highLoadDivisionsCount }} Padat</span>
              <span class="badge workload-normal">{{ workloadReport.summary.normalLoadDivisionsCount }} Normal</span>
              <span class="badge workload-low">{{ workloadReport.summary.lowLoadDivisionsCount }} Longgar</span>
            </div>
            <div class="summary-foot">Untuk menyeimbangkan alokasi tim</div>
          </div>
        </div>

        <div class="guardrail-callout">
          <Info :size="20" class="guardrail-icon" />
          <div>
            <strong>Transparansi Perhitungan Beban Kerja:</strong>
            {{
              workloadReport.scoringNote ||
                'Indeks beban kerja dihitung objektif dari komitmen harian aktif, tugas tambahan, tanggungan tiket blocker sebagai PIC, dan carry-over berulang (hari cuti/dispensasi resmi dikecualikan).'
            }}
          </div>
        </div>

        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Pemetaan Beban Kerja per Divisi &amp; Anggota</h2>
              <p class="panel-subtitle">
                Klik baris divisi atau tombol "Rincian" di kolom paling kanan untuk melihat daftar anggota yang overload atau siap membantu tim lain.
              </p>
            </div>
            <span class="pill neutral">{{ workloadReport.divisionWorkloads.length }} Divisi</span>
          </div>

          <div v-if="loading" class="empty-state">
            <Clock :size="24" class="spin" />
            <p>Menghitung peta beban kerja tim...</p>
          </div>

          <div v-else class="table-wrap">
            <table class="report-table">
              <thead>
                <tr>
                  <th scope="col">Divisi / Unit Kerja</th>
                  <th scope="col" class="text-center">Anggota Aktif</th>
                  <th scope="col" class="text-center">Komitmen / Hari</th>
                  <th scope="col" class="text-center">Tugas Tambahan</th>
                  <th scope="col" class="text-center">Blocker PIC</th>
                  <th scope="col" class="text-center">Carry-Over</th>
                  <th scope="col">Kategori Beban</th>
                  <th scope="col" class="text-center">Detail</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="workloadReport.divisionWorkloads.length === 0">
                  <td colspan="8" class="empty-table-cell">
                    Belum ada data beban kerja untuk filter yang dipilih.
                  </td>
                </tr>
                <template
                  v-for="div in workloadReport.divisionWorkloads"
                  :key="div.functionCode"
                >
                  <tr
                    class="workload-div-row"
                    @click="toggleWorkloadMembers(div.functionCode)"
                  >
                    <td>
                      <div class="cell-stack">
                        <strong>{{ div.division }}</strong>
                        <span class="sub-text">{{ div.workloadExplanation }}</span>
                      </div>
                    </td>
                    <td class="text-center">
                      {{ div.activeMembers }} aktif
                      <span v-if="div.exemptMembers > 0" class="sub-text block">
                        ({{ div.exemptMembers }} cuti)
                      </span>
                    </td>
                    <td class="text-center bold">
                      {{ div.avgCommitmentsPerMemberPerDay }}
                    </td>
                    <td class="text-center">{{ div.totalAdditionalWorks }}</td>
                    <td class="text-center">{{ div.activeBlockerPicCount }}</td>
                    <td class="text-center">
                      {{ div.totalCarryOvers }} ({{ div.carryOverRatioPercent }}%)
                    </td>
                    <td>
                      <span
                        class="badge"
                        :class="formatWorkloadBadgeClass(div.workloadLevel)"
                        :data-testid="`workload-badge-${div.functionCode}`"
                      >
                        {{ div.workloadLabel }}
                      </span>
                    </td>
                    <td class="text-center">
                      <button
                        type="button"
                        class="btn-inline-filter"
                        :data-testid="`btn-toggle-workload-members-${div.functionCode}`"
                        @click.stop="toggleWorkloadMembers(div.functionCode)"
                      >
                        <span>Rincian ({{ div.members.length }})</span>
                        <ChevronUp v-if="expandedWorkloadDivisions[div.functionCode]" :size="14" />
                        <ChevronDown v-else :size="14" />
                      </button>
                    </td>
                  </tr>

                  <!-- Expandable Member Breakdown -->
                  <tr
                    v-if="expandedWorkloadDivisions[div.functionCode]"
                    class="member-expand-row"
                  >
                    <td colspan="8" class="member-expand-cell">
                      <div class="member-subtable-wrap">
                        <table class="member-subtable">
                          <thead>
                            <tr>
                              <th>Nama Anggota</th>
                              <th class="text-center">Hari Aktif</th>
                              <th class="text-center">Komitmen/Hari</th>
                              <th class="text-center">Tambahan</th>
                              <th class="text-center">PIC Blocker</th>
                              <th class="text-center">Carry-Over</th>
                              <th>Status &amp; Alasan</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr v-for="m in div.members" :key="m.userId">
                              <td>
                                <div class="cell-stack">
                                  <strong>{{ m.fullName }}</strong>
                                  <span v-if="m.jobTitle" class="sub-text">{{ m.jobTitle }}</span>
                                </div>
                              </td>
                              <td class="text-center">{{ m.effectiveWorkingDays }}</td>
                              <td class="text-center bold">{{ m.avgCommitmentsPerDay }}</td>
                              <td class="text-center">{{ m.additionalWorksCount }}</td>
                              <td class="text-center">{{ m.activeBlockerPicCount }}</td>
                              <td class="text-center">
                                {{ m.carryOverCount }} ({{ m.carryOverRatioPercent }}%)
                              </td>
                              <td>
                                <div class="cell-stack">
                                  <span
                                    class="badge self-start"
                                    :class="formatWorkloadBadgeClass(m.workloadLevel)"
                                  >
                                    {{ m.workloadLabel }}
                                  </span>
                                  <span class="sub-text">{{ m.workloadReason }}</span>
                                </div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>

<style scoped>
.reports-layout {
  min-height: 100vh;
  min-width: 0;
  background: var(--color-canvas, #F7FAF9);
  color: var(--color-text-primary, #0E211B);
}

.main-content {
  max-width: 1200px;
  margin: 0 auto;
  padding: 24px 20px 48px;
}

.page-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 20px;
}

.page-heading-info {
  min-width: 0;
}

.eyebrow-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.eyebrow {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-brand-primary, #00674D);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.scope-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.scope-badge.company {
  background: #E8F5E9;
  color: #00674D;
  border: 1px solid #A7F3D0;
}

.scope-badge.division {
  background: #E0F2FE;
  color: #075985;
  border: 1px solid #7DD3FC;
}

h1 {
  font-size: 24px;
  font-weight: 800;
  margin: 4px 0 6px;
}

.subtitle {
  font-size: 14px;
  color: var(--color-text-secondary, #5C6E68);
  max-width: 740px;
}

.period-range-line {
  font-size: 12.5px;
  color: var(--color-text-secondary, #5C6E68);
  margin-top: 6px;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.filter-bar {
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 10px;
  padding: 10px 14px;
  margin-bottom: 22px;
}

.filter-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.filter-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.time-presets {
  display: inline-flex;
  background: #F1F5F9;
  padding: 3px;
  border-radius: 6px;
  gap: 2px;
  flex-wrap: wrap;
}

.preset-btn {
  border: none;
  background: transparent;
  color: var(--color-text-secondary, #5C6E68);
  font-size: 12px;
  font-weight: 700;
  padding: 5px 12px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s ease;
}

.preset-btn.active {
  background: #FFFFFF;
  color: var(--color-brand-primary, #00674D);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
}

.emp-filter-select {
  padding: 6px 12px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  background-color: #FFFFFF;
  color: var(--color-text-primary, #0E211B);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.division-lock-chip {
  display: inline-flex;
  align-items: center;
  padding: 6px 12px;
  border-radius: 8px;
  background: #E0F2FE;
  border: 1px solid #7DD3FC;
  color: #075985;
  font-size: 12.5px;
  font-weight: 700;
  white-space: nowrap;
}

.metrics-row {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 22px;
}

.summary-card {
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  padding: 15px 14px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
}

.summary-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.summary-label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--color-text-secondary, #5C6E68);
  letter-spacing: 0.04em;
}

.summary-num {
  font-size: 24px;
  font-weight: 800;
  line-height: 1.2;
}

.summary-pill-wrap {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.summary-foot {
  font-size: 11.5px;
  color: var(--color-text-secondary, #5C6E68);
  line-height: 1.35;
}

.text-brand { color: var(--color-brand-primary, #00674D); }
.text-muted-icon { color: var(--color-text-secondary, #5C6E68); flex-shrink: 0; }
.text-red { color: #991B1B; }
.bold { font-weight: 700; }

/* Canonical Timing Tokens DS v1.5.0 */
.timing-ontime-text { color: #075985; }
.timing-late-text { color: #9A3412; }
.timing-nosub-text { color: #334155; }

.guardrail-callout {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px 18px;
  border-radius: 8px;
  background: #F8FAF9;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-left: 4px solid var(--color-brand-primary, #00674D);
  color: var(--color-text-secondary, #5C6E68);
  font-size: 13px;
  line-height: 1.5;
  margin-bottom: 24px;
}

.guardrail-callout strong {
  color: var(--color-text-primary, #0E211B);
}

.guardrail-icon {
  color: var(--color-brand-primary, #00674D);
  flex-shrink: 0;
  margin-top: 1px;
}

.panel {
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  overflow: hidden;
  min-width: 0;
}

.panel-head {
  padding: 16px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
}

.panel-head h2 {
  font-size: 16px;
  font-weight: 800;
}

.panel-subtitle {
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
  margin-top: 2px;
}

.unit-count-pill {
  white-space: nowrap;
  flex-shrink: 0;
}

.mobile-scroll-hint {
  display: none;
  margin: 0;
  padding: 8px 16px;
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
  background: #F8FAF9;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
}

.table-wrap {
  overflow-x: auto;
}

.report-table {
  width: 100%;
  border-collapse: collapse;
}

.report-table th {
  text-align: left;
  padding: 10px 14px;
  font-size: 11.5px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-text-secondary, #5C6E68);
  background: #F8FAF9;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
  white-space: nowrap;
}

.report-table td {
  padding: 13px 14px;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
  font-size: 13px;
}

.text-center {
  text-align: center;
}

.empty-table-cell {
  text-align: center;
  padding: 28px 16px !important;
  color: var(--color-text-secondary, #5C6E68);
}

.empty-table-cell p {
  margin: 0 0 12px;
}

.badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.badge.ontime {
  background: #E0F2FE;
  color: #075985;
  border: 1px solid #7DD3FC;
}

.badge.late {
  background: #FFEDD5;
  color: #9A3412;
  border: 1px solid #FDBA74;
}

.badge.nosub {
  background: #F1F5F9;
  color: #334155;
  border: 1px solid #CBD5E1;
}

.pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.pill.timing-ontime {
  background: #E0F2FE;
  color: #075985;
  border: 1px solid #7DD3FC;
}

.pill.timing-late {
  background: #FFEDD5;
  color: #9A3412;
  border: 1px solid #FDBA74;
}

.pill.timing-nosub {
  background: #F1F5F9;
  color: #334155;
  border: 1px solid #CBD5E1;
}

.pill.neutral {
  background: #F1F5F9;
  color: #334155;
  border: 1px solid #CBD5E1;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  border: 1px solid transparent;
  white-space: nowrap;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-primary {
  background: var(--color-brand-primary, #00674D);
  border-color: var(--color-brand-primary, #00674D);
  color: #FFFFFF;
}

.btn-primary:hover:not(:disabled) {
  background: #00523D;
  border-color: #00523D;
}

.btn-secondary {
  background: #FFFFFF;
  border-color: var(--color-border-strong, #A9C7BC);
  color: var(--color-text-primary, #0E211B);
}

.btn-secondary:hover:not(:disabled) {
  background: #F1F5F9;
}

.btn-reset {
  background: #F1F5F9;
  border-color: #CBD5E1;
  color: #0E211B;
  padding: 6px 12px;
  font-size: 12.5px;
}

.btn-sm-reset {
  padding: 6px 14px;
  font-size: 12.5px;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px 24px;
  color: var(--color-text-secondary, #5C6E68);
  gap: 12px;
}

.toast-popup {
  position: fixed;
  top: 20px;
  right: 20px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 18px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  z-index: 1000;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.toast-popup.success {
  background: #DCFCE7;
  border: 1px solid #86EFAC;
  color: #166534;
}

.toast-popup.error {
  background: #FEE2E2;
  border: 1px solid #FCA5A5;
  color: #991B1B;
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@media (max-width: 1024px) {
  .metrics-row {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .page-heading {
    flex-direction: column;
    align-items: stretch;
  }

  .mobile-scroll-hint {
    display: block;
  }
}

@media (max-width: 640px) {
  .main-content {
    padding: 16px 14px 40px;
  }

  .header-actions {
    width: 100%;
    flex-wrap: wrap;
  }

  .header-actions .btn {
    flex: 1 1 auto;
  }

  .filter-controls {
    width: 100%;
    flex-direction: column;
    align-items: stretch;
  }

  .emp-filter-select,
  .division-lock-chip,
  .btn-reset {
    width: 100%;
  }

  .metrics-row {
    grid-template-columns: 1fr;
  }

  .panel-head {
    flex-direction: column;
    align-items: flex-start;
  }
}

@media print {
  .header-actions,
  .report-tabs,
  .filter-bar,
  .toast-popup,
  .mobile-scroll-hint {
    display: none !important;
  }

  .main-content {
    max-width: 100%;
    padding: 0;
  }
}

.report-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.report-tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 14px;
  border-radius: 9px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  background: #FFFFFF;
  color: var(--color-text-secondary, #5C6E68);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.15s ease;
}

.report-tab-btn:hover {
  border-color: #93B8AA;
  color: var(--color-text-primary, #0E211B);
}

.report-tab-btn.active {
  background: var(--color-brand-primary, #00674D);
  border-color: var(--color-brand-primary, #00674D);
  color: #FFFFFF;
}

.metrics-row-4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.summary-num-sm {
  font-size: 17px;
  font-weight: 800;
  line-height: 1.3;
}

.two-col-panels {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.mt-panel {
  margin-top: 20px;
}

.cell-stack {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sub-text {
  font-size: 11.5px;
  color: var(--color-text-secondary, #5C6E68);
  font-weight: 400;
}

.sub-text.block {
  display: block;
}

.nowrap {
  white-space: nowrap;
}

.ml-xs {
  margin-left: 6px;
}

.mr-xs {
  margin-right: 6px;
}

.self-start {
  align-self: flex-start;
}

.ticket-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--color-brand-primary, #00674D);
  font-weight: 700;
  font-size: 12.5px;
  text-decoration: none;
  white-space: nowrap;
}

.ticket-link:hover {
  text-decoration: underline;
}

.btn-inline-filter {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid #CBD5E1;
  background: #F8FAFC;
  color: #0E211B;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.btn-inline-filter:hover {
  background: #E2E8F0;
}

.escalation-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px;
}

.escalation-card {
  border: 1px solid #FED7AA;
  background: #FFFBEB;
  border-radius: 10px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.escalation-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.escalation-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.escalation-title {
  margin: 0;
  font-size: 14px;
  font-weight: 800;
  color: var(--color-text-primary, #0E211B);
}

.escalation-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 12.5px;
  color: var(--color-text-secondary, #5C6E68);
}

.escalation-reasons {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.reason-chip {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 6px;
  background: #FEE2E2;
  color: #991B1B;
  font-size: 11.5px;
  font-weight: 700;
}

.escalation-recommendation {
  margin: 0;
  font-size: 12.5px;
  color: #334155;
}

.badge.severity-high {
  background: #FEE2E2;
  color: #991B1B;
  border: 1px solid #FCA5A5;
}

.workload-dist-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.badge.workload-high {
  background: #FEE2E2;
  color: #991B1B;
  border: 1px solid #FCA5A5;
}

.badge.workload-normal {
  background: #E0F2FE;
  color: #075985;
  border: 1px solid #7DD3FC;
}

.badge.workload-low {
  background: #DCFCE7;
  color: #166534;
  border: 1px solid #86EFAC;
}

.badge.workload-exempt {
  background: #F1F5F9;
  color: #475569;
  border: 1px solid #CBD5E1;
}

.workload-div-row {
  cursor: pointer;
}

.workload-div-row:hover td {
  background: #F4F9F7;
}

.member-expand-cell {
  background: #F8FAF9;
  padding: 12px 16px !important;
}

.member-subtable-wrap {
  overflow-x: auto;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  background: #FFFFFF;
}

.member-subtable {
  width: 100%;
  border-collapse: collapse;
}

.member-subtable th {
  text-align: left;
  padding: 8px 12px;
  font-size: 11px;
  text-transform: uppercase;
  color: var(--color-text-secondary, #5C6E68);
  background: #F1F5F9;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
  white-space: nowrap;
}

.member-subtable td {
  padding: 9px 12px;
  font-size: 12.5px;
  border-bottom: 1px solid #E2E8F0;
}

@media (max-width: 900px) {
  .two-col-panels {
    grid-template-columns: 1fr;
  }

  .metrics-row-4 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .metrics-row-4 {
    grid-template-columns: 1fr;
  }

  .report-tab-btn {
    width: 100%;
    justify-content: flex-start;
  }
}
</style>
