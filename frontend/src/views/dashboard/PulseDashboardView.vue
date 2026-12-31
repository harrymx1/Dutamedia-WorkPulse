<script setup lang="ts">
import { getActivePinia } from 'pinia';
import { useDivisionsStore, getRuntimeActiveDivisions, formatDynamicDivisionLabel } from '../../stores/divisions';
import ToastPopup from '../../components/ToastPopup.vue';
import TopBar from '../../components/TopBar.vue';
import AccessLink from '../../components/AccessLink.vue';
import EvidenceBeforeAfterCard from '../../components/EvidenceBeforeAfterCard.vue';
import type { WorkEvidenceItem } from '../../utils/evidenceUrl';
import { ref, computed, onMounted, watch } from 'vue';
import { useAuthStore } from '../../stores/auth';
import { apiClient } from '../../api/client';
import { formatTimeWib } from '../../utils/dateTime';
import { formatRiskCode } from '../../utils/riskLabels';
import {
  formatCarryOverBadgeLabel,
  isRecurringCarryOver,
} from '../../utils/carryOver';
import {
  EMPLOYMENT_STATUS_FILTER_OPTIONS,
  isInternStatus,
} from '../../utils/employmentStatus';
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Users,
  ArrowRight,
  HeartHandshake,
  ClipboardList,
  UserX,
  Repeat,
  Eye,
  X,
  ShieldAlert,
} from 'lucide-vue-next';

interface OutputSummary {
  totalCommitments: number;
  completedCount: number;
  partialCount: number;
  notCompletedCount: number;
  cancelledCount: number;
  pendingOutcomeCount: number;
  additionalWorksCount: number;
  additionalCompletedCount: number;
  evaluableCount: number;
  outputCompletionRatioPct: number;
  totalCarryOverCount: number;
  recurringCarryOverCount: number;
}

interface NotSubmittedMember {
  userId: string;
  fullName: string;
  jobTitle: string;
  function: string;
  employmentStatus: string;
  hasSubmittedMorning: boolean;
  hasSubmittedEod: boolean;
  missingStatus: 'BOTH' | 'MORNING_ONLY' | 'EOD_ONLY';
  missingLabel: string;
}

interface CarryOverPulseItem {
  id: string;
  userId: string;
  userName: string;
  jobTitle: string;
  function: string;
  workDate: string;
  taskText: string;
  projectCode: string | null;
  carryOverDaysCount: number;
  isRecurring: boolean;
  initialRisk: string;
  outcome: string | null;
  continuationReason: string | null;
  hasActiveBlocker: boolean;
  linkedBlockerId: string | null;
}

interface PulseWarningItem {
  id: string;
  type:
    | 'HIDDEN_RISK_SUSPECTED'
    | 'RECURRING_CARRY_OVER_NO_BLOCKER'
    | 'SLA_CRITICAL_OR_BREACHED'
    | 'MISSING_SUBMISSIONS';
  severity: 'CRITICAL' | 'WARNING';
  title: string;
  userName: string;
  function: string;
  description: string;
  recommendation: string;
  actionUrl: string;
  actionLabel: string;
}

interface MemberWorkItem {
  id: string;
  kind: 'COMMITMENT' | 'ADDITIONAL_WORK';
  workDate: string;
  sequenceNo?: number;
  taskText: string;
  projectCode?: string | null;
  reason?: string;
  initialRisk?: string;
  outcome?: string | null;
  outcomeReason?: string | null;
  continuation?: string | null;
  continuationReason?: string | null;
  supportNeeded?: string | null;
  isCarryOver?: boolean;
  carryOverDaysCount?: number;
  noBeforeEvidenceDeclared?: boolean;
  beforeEvidences?: WorkEvidenceItem[];
  afterEvidences?: WorkEvidenceItem[];
}

interface TeamMemberOutput {
  userId: string;
  fullName: string;
  jobTitle: string;
  function: string;
  employmentStatus: string;
  isExcusedToday: boolean;
  submittedMorningDays: number;
  submittedEodDays: number;
  latestMorningSubmitted: boolean;
  latestEodSubmitted: boolean;
  latestRiskStatus: string;
  totalCommitments: number;
  completedCount: number;
  partialCount: number;
  notCompletedCount: number;
  cancelledCount: number;
  pendingCount: number;
  additionalWorksCount: number;
  additionalCompletedCount: number;
  carryOverCount: number;
  recurringCarryOverCount: number;
  activeBlockersCount: number;
  completionRatioPct: number;
  items: MemberWorkItem[];
}

interface AttentionItem {
  id: string;
  userName: string;
  jobTitle: string;
  function: string;
  employmentStatus?: string;
  projectCode: string | null;
  level: 'RED' | 'AMBER';
  badgeLabel: string;
  description: string;
  supportNote: string;
  actionUrl: string;
  actionLabel: string;
}

interface ProjectOption {
  projectCode: string;
  projectName: string;
}

interface ZeroCommitmentReviewItem {
  recordId: string;
  userId: string;
  fullName: string;
  jobTitle: string;
  function: string;
  workDate: string;
  morningSubmittedAt: string | null;
  zeroCommitmentReason: string;
  reviewStatus: 'PENDING' | 'APPROVED' | 'REJECTED_REOPENED' | 'REJECTED_VIOLATION';
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  morningReopenedUntil: string | null;
  isReopenExpired: boolean;
  canReopenToday: boolean;
  canReview: boolean;
  additionalWorksCount: number;
}

interface DashboardMetrics {
  totalEmployees: number;
  exemptedOrLeaveCount?: number;
  submittedCount: number;
  noSubmissionCount: number;
  amberCommitmentsCount: number;
  redCommitmentsCount: number;
  unacknowledgedBlockersCount: number;
  completionRatePercent: number;
  isProjectLead?: boolean;
  callerFunction?: string | null;
  ledProjects?: ProjectOption[];
  availableProjects?: ProjectOption[];
  attentionItems?: AttentionItem[];
  outputSummary?: OutputSummary;
  notSubmittedList?: NotSubmittedMember[];
  carryOverList?: CarryOverPulseItem[];
  warnings?: PulseWarningItem[];
  teamOutputs?: TeamMemberOutput[];
  zeroCommitmentReviews?: ZeroCommitmentReviewItem[];
}

interface SupportFeedItem {
  id: string;
  supporterName: string;
  blockerTitle: string;
  actionTaken: string;
  resultNote: string;
  createdAt: string;
}

const auth = useAuthStore();

type ScopeType = 'team' | 'function' | 'management';

const isDynamicProjectLead = ref(false);

/**
 * Aturan Cakupan Pulse Dashboard CV CIPTA DUTA TEKNOLOGI (DUTAMEDIA):
 * - team (Tim Proyek): Hanya untuk Project Lead (siapapun yang memimpin proyek di ProjectAuthorityMapping, atau PROJECT_MANAGER / SUPERVISOR)
 * - function (Divisi Saya): Hanya untuk Kepala Divisi (HEAD)
 * - management (Seluruh Perusahaan): Hanya untuk CEO (CEO_MANAGEMENT), SYSTEM_ADMIN, HRGA — dilengkapi filter per Divisi
 */
const allowedScopes = computed<ScopeType[]>(() => {
  const role = auth.user?.role;
  if (!role) {
    return ['team', 'function', 'management'];
  }

  const scopes: ScopeType[] = [];

  const isLead =
    isDynamicProjectLead.value ||
    role === 'PROJECT_MANAGER' ||
    role === 'SUPERVISOR';

  if (isLead) {
    scopes.push('team');
  }

  if (role === 'HEAD') {
    scopes.push('function');
  }

  if (['CEO_MANAGEMENT', 'SYSTEM_ADMIN', 'HRGA'].includes(role)) {
    scopes.push('management');
  }

  return scopes.length > 0 ? scopes : ['team'];
});

function getDefaultScope(role?: string | null): ScopeType {
  if (role === 'HEAD') return 'function';
  if (role === 'CEO_MANAGEMENT' || role === 'SYSTEM_ADMIN' || role === 'HRGA') return 'management';
  return 'team';
}

const loading = ref(false);
const activeScope = ref<ScopeType>(getDefaultScope(auth.user?.role));
const selectedDivision = ref('ALL');
const selectedProject = ref('ALL');
const selectedEmploymentStatus = ref('ALL');
const selectedPeriod = ref('today');

const divisionsStore = getActivePinia() ? useDivisionsStore() : null;

const divisionOptions = computed(() => {
  const list = divisionsStore ? divisionsStore.activeDivisions : getRuntimeActiveDivisions();
  return [
    { value: 'ALL', label: 'Semua Divisi Perusahaan' },
    ...list
      .filter((d) => d.code !== 'Management')
      .map((d) => ({
        value: d.code,
        label: d.code === 'RnD' || d.name.toLowerCase().startsWith('divisi ') ? d.name : `Divisi ${d.name}`,
      })),
  ];
});

const divisionLabelMap = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {
    ENGINEERING: 'Divisi Engineering',
    DELIVERY: 'Divisi Delivery',
    OPERATIONS_INFRA: `Divisi ${formatDynamicDivisionLabel('OperationsInfrastructure')}`,
    RND_ADVISORY: 'R&D & Technical Advisory',
    COMMERCIAL: 'Divisi Sales',
    FINANCE: 'Divisi Finance',
    Management: 'Direksi & Manajemen',
  };
  const list = divisionsStore ? divisionsStore.divisions : getRuntimeActiveDivisions();
  for (const d of list) {
    if (d.code === 'Management') {
      map[d.code] = 'Direksi & Manajemen';
    } else if (d.code === 'RnD' || d.name.toLowerCase().startsWith('divisi ')) {
      map[d.code] = d.name;
    } else {
      map[d.code] = `Divisi ${d.name}`;
    }
  }
  return map;
});

const activeDivisionSelectOptions = computed(() => {
  if (activeScope.value === 'function' && (metrics.value as any).accessibleDivisions?.length > 1) {
    return [
      { value: 'ALL', label: 'Semua Divisi Binaan' },
      ...((metrics.value as any).accessibleDivisions || []),
    ];
  }
  return divisionOptions.value;
});

const showDivisionFilter = computed(
  () =>
    activeScope.value === 'management' ||
    (activeScope.value === 'function' && ((metrics.value as any).accessibleDivisions?.length || 0) > 1),
);

// Sinkronkan activeScope jika penugasan / role berubah
watch(
  () => auth.user?.role,
  (newRole) => {
    if (!allowedScopes.value.includes(activeScope.value)) {
      activeScope.value = getDefaultScope(newRole);
      loadDashboardData();
    }
  },
);

const metrics = ref<DashboardMetrics>({
  totalEmployees: 0,
  submittedCount: 0,
  noSubmissionCount: 0,
  amberCommitmentsCount: 0,
  redCommitmentsCount: 0,
  unacknowledgedBlockersCount: 0,
  completionRatePercent: 0,
  availableProjects: [],
  attentionItems: [],
  outputSummary: {
    totalCommitments: 0,
    completedCount: 0,
    partialCount: 0,
    notCompletedCount: 0,
    cancelledCount: 0,
    pendingOutcomeCount: 0,
    additionalWorksCount: 0,
    additionalCompletedCount: 0,
    evaluableCount: 0,
    outputCompletionRatioPct: 0,
    totalCarryOverCount: 0,
    recurringCarryOverCount: 0,
  },
  notSubmittedList: [],
  carryOverList: [],
  warnings: [],
  teamOutputs: [],
});

const activePulseTab = ref<'output' | 'missing' | 'carryover'>('output');
const selectedMemberOutput = ref<TeamMemberOutput | null>(null);
const pulsePanelEl = ref<HTMLElement | null>(null);

const projectFilterOptions = computed<ProjectOption[]>(() => {
  if (
    activeScope.value === 'team' &&
    metrics.value.ledProjects &&
    metrics.value.ledProjects.length > 0
  ) {
    return metrics.value.ledProjects;
  }
  return metrics.value.availableProjects || [];
});

const feedItems = ref<SupportFeedItem[]>([]);

// Toasts
const toastMessage = ref('');
const errorMessage = ref('');

function showToast(msg: string, isError = false) {
  if (isError) {
    errorMessage.value = msg;
  } else {
    toastMessage.value = msg;
  }
}

const periodLabel = computed(() => {
  if (selectedPeriod.value === 'yesterday') return 'Kemarin';
  if (selectedPeriod.value === 'week') return 'Pekan Ini';
  if (selectedPeriod.value === 'month') return '1 Bulan Terakhir';
  return 'Hari Ini';
});

const safeOutputSummary = computed<OutputSummary>(() => ({
  totalCommitments: metrics.value.outputSummary?.totalCommitments ?? 0,
  completedCount: metrics.value.outputSummary?.completedCount ?? 0,
  partialCount: metrics.value.outputSummary?.partialCount ?? 0,
  notCompletedCount: metrics.value.outputSummary?.notCompletedCount ?? 0,
  cancelledCount: metrics.value.outputSummary?.cancelledCount ?? 0,
  pendingOutcomeCount: metrics.value.outputSummary?.pendingOutcomeCount ?? 0,
  additionalWorksCount: metrics.value.outputSummary?.additionalWorksCount ?? 0,
  additionalCompletedCount: metrics.value.outputSummary?.additionalCompletedCount ?? 0,
  evaluableCount: metrics.value.outputSummary?.evaluableCount ?? 0,
  outputCompletionRatioPct: metrics.value.outputSummary?.outputCompletionRatioPct ?? 0,
  totalCarryOverCount: metrics.value.outputSummary?.totalCarryOverCount ?? 0,
  recurringCarryOverCount: metrics.value.outputSummary?.recurringCarryOverCount ?? 0,
}));

const pulseWarnings = computed(() => metrics.value.warnings || []);
const notSubmittedMembers = computed(() => metrics.value.notSubmittedList || []);
const carryOverItems = computed(() => metrics.value.carryOverList || []);
const teamOutputsList = computed(() => metrics.value.teamOutputs || []);

function formatOutcomeText(outcome?: string | null): string {
  switch (outcome) {
    case 'COMPLETED':
      return 'Selesai';
    case 'PARTIALLY_COMPLETED':
      return 'Sebagian';
    case 'NOT_COMPLETED':
      return 'Belum Selesai';
    case 'CANCELLED':
      return 'Dibatalkan';
    default:
      return 'Menunggu EOD';
  }
}

function getOutcomeClass(outcome?: string | null): string {
  switch (outcome) {
    case 'COMPLETED':
      return 'green';
    case 'PARTIALLY_COMPLETED':
      return 'amber';
    case 'NOT_COMPLETED':
      return 'red';
    default:
      return 'neutral';
  }
}

function formatTeamRiskLabel(status?: string | null): string {
  const s = String(status || '').toUpperCase();
  if (s === 'GREEN') return 'GREEN';
  if (s === 'AMBER' || s === 'YELLOW') return 'YELLOW';
  if (s === 'RED') return 'RED';
  if (s === 'NOT_APPLICABLE_NO_COMMITMENT') return '0 Komitmen';
  return 'Belum Ada';
}

function getTeamRiskClass(status?: string | null): string {
  const s = String(status || '').toUpperCase();
  if (s === 'GREEN') return 'green';
  if (s === 'AMBER' || s === 'YELLOW') return 'amber';
  if (s === 'RED') return 'red';
  return 'neutral';
}

function jumpToPulseTab(tab: 'output' | 'missing' | 'carryover') {
  activePulseTab.value = tab;
  if (pulsePanelEl.value && typeof pulsePanelEl.value.scrollIntoView === 'function') {
    pulsePanelEl.value.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

async function loadDashboardData() {
  loading.value = true;
  try {
    const query = new URLSearchParams({
      scope: activeScope.value,
      period: selectedPeriod.value,
    });
    if (
      (activeScope.value === 'management' || activeScope.value === 'function') &&
      selectedDivision.value !== 'ALL'
    ) {
      query.set('function', selectedDivision.value);
    }
    if (
      (activeScope.value === 'team' || activeScope.value === 'management') &&
      selectedProject.value !== 'ALL'
    ) {
      query.set('projectCode', selectedProject.value);
    }
    if (selectedEmploymentStatus.value !== 'ALL') {
      query.set('employmentStatus', selectedEmploymentStatus.value);
    }

    const [metricRes, feedRes] = await Promise.all([
      apiClient<any>(`/dashboard/metrics?${query.toString()}`),
      apiClient<SupportFeedItem[]>(`/dashboard/feed?${query.toString()}`),
    ]);
    if (metricRes?.data) {
      const d = metricRes.data;
      const totalEmp = d.totalEmployees ?? 0;
      const submitted = d.submittedCount ?? d.checkedInCount ?? 0;
      const noSub = d.noSubmissionCount ?? Math.max(0, totalEmp - submitted);
      const amber = d.amberCommitmentsCount ?? d.commitments?.amberCount ?? 0;
      const red = d.redCommitmentsCount ?? d.commitments?.redCount ?? 0;
      const unack = d.unacknowledgedBlockersCount ?? d.blockers?.totalOpen ?? 0;
      const rate = d.completionRatePercent ?? d.participationRate ?? 0;

      if (typeof d.isProjectLead === 'boolean') {
        isDynamicProjectLead.value = d.isProjectLead;
      }

      metrics.value = {
        ...d,
        totalEmployees: totalEmp,
        submittedCount: submitted,
        noSubmissionCount: noSub,
        amberCommitmentsCount: amber,
        redCommitmentsCount: red,
        unacknowledgedBlockersCount: unack,
        completionRatePercent: rate,
        availableProjects: Array.isArray(d.availableProjects) ? d.availableProjects : [],
        attentionItems: Array.isArray(d.attentionItems) ? d.attentionItems : [],
        outputSummary: d.outputSummary || metrics.value.outputSummary,
        notSubmittedList: Array.isArray(d.notSubmittedList) ? d.notSubmittedList : [],
        carryOverList: Array.isArray(d.carryOverList) ? d.carryOverList : [],
        warnings: Array.isArray(d.warnings) ? d.warnings : [],
        teamOutputs: Array.isArray(d.teamOutputs) ? d.teamOutputs : [],
        zeroCommitmentReviews: Array.isArray(d.zeroCommitmentReviews) ? d.zeroCommitmentReviews : [],
      };
    }

    const feedData = feedRes?.data || feedRes;
    if (Array.isArray(feedData)) feedItems.value = feedData;
  } catch (err: any) {
    showToast(err.message || 'Gagal memuat metrik dashboard.', true);
  } finally {
    loading.value = false;
  }
}

function handleScopeChange(scope: 'team' | 'function' | 'management') {
  activeScope.value = scope;
  if (scope === 'function') {
    selectedProject.value = 'ALL';
    selectedDivision.value = 'ALL';
  } else if (scope === 'team') {
    selectedDivision.value = 'ALL';
  }
  loadDashboardData();
}

const scopeTitle = computed(() => 'Dasbor WorkPulse');

const scopeBadgeLabel = computed(() => {
  if (activeScope.value === 'team') {
    if (selectedProject.value !== 'ALL') {
      return `Proyek ${selectedProject.value}`;
    }
    if (metrics.value.ledProjects && metrics.value.ledProjects.length > 0) {
      return `Proyek: ${metrics.value.ledProjects.map((p) => p.projectCode).join(', ')}`;
    }
    return 'Tim Proyek Aktif';
  }
  if (activeScope.value === 'function') {
    if (selectedDivision.value !== 'ALL') {
      return divisionLabelMap.value[selectedDivision.value] || `Divisi ${selectedDivision.value}`;
    }
    if (((metrics.value as any).accessibleDivisions?.length || 0) > 1) {
      return ((metrics.value as any).accessibleDivisions || []).map((d: any) => d.label).join(' & ');
    }
    const fn =
      metrics.value.callerFunction ||
      auth.user?.function ||
      divisionsStore?.defaultDivisionCode ||
      getRuntimeActiveDivisions()[0]?.code ||
      '';
    return divisionLabelMap.value[fn] || formatDynamicDivisionLabel(fn) || `Divisi ${fn}`;
  }
  if (selectedDivision.value !== 'ALL') {
    return divisionLabelMap.value[selectedDivision.value] || `Divisi ${selectedDivision.value}`;
  }
  return 'CV CIPTA DUTA TEKNOLOGI';
});

const scopeSubtitle = computed(() => {
  if (activeScope.value === 'team') {
    return 'Ringkasan status kerja, komitmen harian, dan kendala anggota pada proyek yang Anda pimpin.';
  }
  if (activeScope.value === 'function') {
    return 'Tinjauan operasional seluruh anggota di divisi Anda, kepatuhan komitmen harian, serta eskalasi hambatan kerja.';
  }
  return 'Laporan eksekutif kesehatan organisasi menyeluruh lintas divisi, tingkat kepatuhan harian, dan radar risiko proyek.';
});

function formatRelativeTime(dateStr: string) {
  return formatTimeWib(dateStr);
}

const zeroReviewNotes = ref<Record<string, string>>({});
const zeroReviewSubmittingId = ref<string | null>(null);

interface PointReviewSummaryBanner {
  pendingCardsCount: number;
  pendingTasksCount: number;
  openAlertsCount: number;
  directorPendingCount: number;
  openDisputesCount: number;
  totalActionableCount: number;
}

const pointReviewSummary = ref<PointReviewSummaryBanner>({
  pendingCardsCount: 0,
  pendingTasksCount: 0,
  openAlertsCount: 0,
  directorPendingCount: 0,
  openDisputesCount: 0,
  totalActionableCount: 0,
});

const pointReviewBannerMeta = computed<{
  title: string;
  detailText: string;
  actionTo: string;
  actionLabel: string;
}>(() => {
  const s = pointReviewSummary.value;
  const parts: string[] = [];
  if (s.pendingCardsCount > 0) {
    parts.push(`${s.pendingCardsCount} kartu harian (${s.pendingTasksCount} tugas)`);
  }
  if (s.openAlertsCount > 0) {
    parts.push(`${s.openAlertsCount} peringatan & sorotan`);
  }
  if (s.directorPendingCount > 0) {
    parts.push(`${s.directorPendingCount} usulan pengurangan -50 poin menunggu keputusan Direktur`);
  }
  if (s.openDisputesCount > 0) {
    parts.push(`${s.openDisputesCount} klarifikasi/banding`);
  }

  let title = `${s.totalActionableCount} Pengajuan Poin Menunggu Pemeriksaan Anda`;
  let actionTo = '/points/reviews';
  let actionLabel = 'Buka Pemeriksaan Poin Tim';
  if (s.pendingCardsCount === 0) {
    if (s.directorPendingCount > 0 && s.openAlertsCount === 0 && s.openDisputesCount === 0) {
      title = `${s.directorPendingCount} Usulan Pengurangan Berat Menunggu Keputusan Anda`;
      actionTo = '/points/reviews?tab=director';
      actionLabel = 'Buka Keputusan Direktur';
    } else if (s.openAlertsCount > 0 && s.directorPendingCount === 0 && s.openDisputesCount === 0) {
      title = `${s.openAlertsCount} Peringatan & Sorotan Poin Menunggu Tindak Lanjut`;
      actionTo = '/points/reviews?tab=alerts';
      actionLabel = 'Buka Peringatan & Sorotan';
    } else if (s.openDisputesCount > 0 && s.openAlertsCount === 0 && s.directorPendingCount === 0) {
      title = `${s.openDisputesCount} Klarifikasi Poin Menunggu Pemeriksaan Anda`;
      actionTo = '/points/reviews?tab=disputes';
      actionLabel = 'Buka Klarifikasi & Banding';
    } else if (s.directorPendingCount > 0) {
      actionTo = '/points/reviews?tab=director';
    } else if (s.openAlertsCount > 0) {
      actionTo = '/points/reviews?tab=alerts';
    } else if (s.openDisputesCount > 0) {
      actionTo = '/points/reviews?tab=disputes';
    }
  }

  return {
    title,
    detailText: parts.join(' · '),
    actionTo,
    actionLabel,
  };
});

async function loadPointReviewSummary() {
  try {
    const res = await apiClient<PointReviewSummaryBanner>('/points/reviews/summary');
    if (res?.data && typeof res.data.totalActionableCount === 'number') {
      pointReviewSummary.value = res.data;
    }
  } catch {
    // Abaikan bila pengguna bukan peninjau poin atau endpoint belum aktif
  }
}

const zeroCommitmentReviewsList = computed<ZeroCommitmentReviewItem[]>(() => {
  return metrics.value.zeroCommitmentReviews || [];
});

const pendingZeroCommitmentCount = computed(() =>
  zeroCommitmentReviewsList.value.filter(
    (item) =>
      item.reviewStatus === 'PENDING' ||
      (item.reviewStatus === 'REJECTED_REOPENED' && item.isReopenExpired),
  ).length,
);

function getZeroReviewBadge(item: ZeroCommitmentReviewItem): { label: string; cls: string } {
  if (item.reviewStatus === 'APPROVED') {
    return { label: 'Disetujui Atasan', cls: 'green' };
  }
  if (item.reviewStatus === 'REJECTED_VIOLATION') {
    return { label: 'Ditolak sebagai Pelanggaran', cls: 'red' };
  }
  if (item.reviewStatus === 'REJECTED_REOPENED') {
    return item.isReopenExpired
      ? { label: 'Jendela 60 Menit Berakhir', cls: 'red' }
      : {
          label: `Diminta Isi Ulang (s.d. ${item.morningReopenedUntil ? formatTimeWib(item.morningReopenedUntil) : '—'})`,
          cls: 'amber',
        };
  }
  return { label: 'Menunggu Pemeriksaan', cls: 'amber' };
}

function canActOnZeroReview(item: ZeroCommitmentReviewItem): boolean {
  if (!item.canReview) return false;
  if (item.reviewStatus === 'PENDING') return true;
  if (item.reviewStatus === 'REJECTED_REOPENED' && item.isReopenExpired) return true;
  return false;
}

async function handleReviewZeroCommitment(
  item: ZeroCommitmentReviewItem,
  decision: 'APPROVE' | 'REJECT_AND_REOPEN' | 'REJECT_AS_VIOLATION',
) {
  const note = (zeroReviewNotes.value[item.recordId] || '').trim();
  if ((decision === 'REJECT_AND_REOPEN' || decision === 'REJECT_AS_VIOLATION') && note.length < 5) {
    showToast('Catatan atau alasan penolakan wajib diisi minimal 5 karakter.', true);
    return;
  }

  zeroReviewSubmittingId.value = item.recordId;
  try {
    const res = await apiClient<{ message?: string }>(
      `/daily/records/${item.recordId}/review-zero-commitment`,
      {
        method: 'POST',
        body: JSON.stringify({
          decision,
          note: note || undefined,
        }),
      },
    );
    showToast(res.data?.message || 'Keputusan pemeriksaan 0 Komitmen berhasil disimpan.');
    zeroReviewNotes.value[item.recordId] = '';
    await loadDashboardData();
  } catch (err: any) {
    showToast(err.message || 'Gagal menyimpan keputusan pemeriksaan 0 Komitmen.', true);
  } finally {
    zeroReviewSubmittingId.value = null;
  }
}

onMounted(() => {
  loadDashboardData();
  void loadPointReviewSummary();
});
</script>

<template>
  <div class="dashboard-layout">
    <!-- Topbar -->
    <TopBar breadcrumb="Manajemen / Dasbor WorkPulse" />

    <!-- Toasts -->
    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = ''"
      @clear-error="errorMessage = ''"
    />

    <main class="main-content">
      <!-- Page Heading -->
      <div class="page-heading">
        <div>
          <h1>{{ scopeTitle }}</h1>
          <p class="subtitle">{{ scopeSubtitle }}</p>
        </div>
        <div class="scope-pill-box">
          <div class="scope-icon-wrap">
            <Users :size="16" />
          </div>
          <div>
            <div class="scope-label">Lingkup Unit</div>
            <strong class="scope-name" data-testid="active-scope-badge">{{ scopeBadgeLabel }}</strong>
          </div>
        </div>
      </div>

      <!-- Scope Switcher & Filter Bar -->
      <div class="scope-bar">
        <div v-if="allowedScopes.length > 1" class="scope-tabs" role="tablist">
          <button
            v-if="allowedScopes.includes('team')"
            type="button"
            class="scope-tab"
            :class="{ active: activeScope === 'team' }"
            data-testid="scope-tab-team"
            @click="handleScopeChange('team')"
          >
            <span>Tim (Proyek)</span>
            <span class="badge">Project Lead</span>
          </button>
          <button
            v-if="allowedScopes.includes('function')"
            type="button"
            class="scope-tab"
            :class="{ active: activeScope === 'function' }"
            data-testid="scope-tab-function"
            @click="handleScopeChange('function')"
          >
            <span>Divisi Saya</span>
            <span class="badge">Head Divisi</span>
          </button>
          <button
            v-if="allowedScopes.includes('management')"
            type="button"
            class="scope-tab"
            :class="{ active: activeScope === 'management' }"
            data-testid="scope-tab-management"
            @click="handleScopeChange('management')"
          >
            <span>Seluruh Perusahaan</span>
            <span class="badge">CEO / Direksi</span>
          </button>
        </div>

        <div class="filter-tools">
          <!-- Filter Divisi pada cakupan Seluruh Perusahaan (CEO) atau Kepala Divisi dengan divisi binaan Reviewer Sementara -->
          <select
            v-if="showDivisionFilter"
            v-model="selectedDivision"
            class="filter-select"
            data-testid="filter-division-select"
            @change="loadDashboardData"
          >
            <option v-for="div in activeDivisionSelectOptions" :key="div.value" :value="div.value">
              {{ div.label }}
            </option>
          </select>

          <!-- Filter Proyek khusus pada cakupan Tim (Proyek) dan Seluruh Perusahaan (CEO) -->
          <select
            v-if="activeScope === 'team' || activeScope === 'management'"
            v-model="selectedProject"
            class="filter-select"
            data-testid="filter-project-select"
            @change="loadDashboardData"
          >
            <option value="ALL">
              {{ activeScope === 'team' ? 'Semua Proyek Saya' : 'Semua Proyek & Inisiatif' }}
            </option>
            <option
              v-for="prj in projectFilterOptions"
              :key="prj.projectCode"
              :value="prj.projectCode"
            >
              [{{ prj.projectCode }}] {{ prj.projectName }}
            </option>
          </select>

          <!-- Filter Status Karyawan (Paket #1: Tetap / Kontrak / Intern) -->
          <select
            v-model="selectedEmploymentStatus"
            class="filter-select"
            data-testid="filter-employment-status-select"
            aria-label="Filter Status Karyawan"
            @change="loadDashboardData"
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
            v-model="selectedPeriod"
            class="filter-select"
            data-testid="filter-period-select"
            aria-label="Filter Periode Waktu"
            @change="loadDashboardData"
          >
            <option value="today">Hari Ini</option>
            <option value="yesterday">Kemarin</option>
            <option value="week">Pekan Ini (7 Hari)</option>
            <option value="month">1 Bulan Terakhir (30 Hari)</option>
          </select>
        </div>
      </div>

      <!-- 4 Exception-First Metric Cards -->
      <div class="metrics-grid">
        <!-- 1. Belum Mengisi Komitmen -->
        <div class="metric-card">
          <div class="metric-header">
            <span class="metric-label">Belum Mengisi Komitmen</span>
            <span class="pill neutral">Perlu Diingatkan</span>
          </div>
          <div class="metric-val-wrap">
            <span class="metric-val">{{ metrics.noSubmissionCount }}</span>
            <span class="metric-unit">Orang</span>
          </div>
          <div class="metric-footer">
            <span data-testid="participation-summary">
              Partisipasi: {{ metrics.submittedCount }}/{{ metrics.totalEmployees }} ({{ metrics.completionRatePercent }}%)<template v-if="(metrics.exemptedOrLeaveCount ?? 0) > 0"> · {{ metrics.exemptedOrLeaveCount }} Cuti/Dispensasi</template>
            </span>
          </div>
        </div>

        <!-- 2. Komitmen Status Yellow -->
        <div class="metric-card caution">
          <div class="metric-header">
            <span class="metric-label">Komitmen Waspada (Yellow)</span>
            <span class="pill amber">Perlu Pantauan</span>
          </div>
          <div class="metric-val-wrap">
            <span class="metric-val text-amber">{{ metrics.amberCommitmentsCount }}</span>
            <span class="metric-unit">Tugas</span>
          </div>
          <div class="metric-footer">
            <span>Tugas berisiko terhambat</span>
          </div>
        </div>

        <!-- 3. Komitmen Status Merah -->
        <div class="metric-card alert">
          <div class="metric-header">
            <span class="metric-label">Komitmen Kritis (Merah)</span>
            <span class="pill red">Kritis</span>
          </div>
          <div class="metric-val-wrap">
            <span class="metric-val text-red">{{ metrics.redCommitmentsCount }}</span>
            <span class="metric-unit">Tugas Macet</span>
          </div>
          <div class="metric-footer">
            <span>Membutuhkan intervensi segera</span>
          </div>
        </div>

        <!-- 4. Blocker Belum Direspon -->
        <div class="metric-card blocker">
          <div class="metric-header">
            <span class="metric-label">Blocker Belum Direspon</span>
            <span class="pill red">Perlu Segera Ditanggapi</span>
          </div>
          <div class="metric-val-wrap">
            <span class="metric-val text-red">{{ metrics.unacknowledgedBlockersCount }}</span>
            <span class="metric-unit">Blocker</span>
          </div>
          <div class="metric-footer">
            <AccessLink to="/blockers" class="link-footer">
              <span>Buka Antrean Blocker</span>
              <ArrowRight :size="13" />
            </AccessLink>
          </div>
        </div>
      </div>

      <!-- Kotak Pengingat Ringkas Pemeriksaan Poin Tim (Keputusan #2 Fase 3) -->
      <section
        v-if="pointReviewSummary.totalActionableCount > 0"
        class="point-review-reminder-banner"
        data-testid="point-review-reminder-banner"
      >
        <div class="prrb-left">
          <Clock :size="18" class="prrb-icon" />
          <div>
            <div class="prrb-title" data-testid="point-review-reminder-title">
              {{ pointReviewBannerMeta.title }}
            </div>
            <div class="prrb-meta" data-testid="point-review-reminder-meta">
              {{ pointReviewBannerMeta.detailText }}
            </div>
          </div>
        </div>
        <AccessLink
          :to="pointReviewBannerMeta.actionTo"
          class="btn btn-primary btn-sm"
          data-testid="point-review-reminder-link"
        >
          <span>{{ pointReviewBannerMeta.actionLabel }}</span>
          <ArrowRight :size="14" />
        </AccessLink>
      </section>

      <!-- Strip Rasio Penyelesaian Output & Ringkasan Operasional (Gelombang 2A) -->
      <section class="output-summary-strip" data-testid="output-summary-strip">
        <div class="os-card os-card-ratio">
          <div class="os-top">
            <span class="os-label">Rasio Penyelesaian Output Tim ({{ periodLabel }})</span>
            <strong class="os-ratio-val" data-testid="output-completion-ratio">
              {{ safeOutputSummary.outputCompletionRatioPct }}%
            </strong>
          </div>
          <div class="os-progress-track">
            <div
              class="os-progress-fill"
              :style="{ width: `${Math.min(100, safeOutputSummary.outputCompletionRatioPct)}%` }"
            ></div>
          </div>
          <div class="os-breakdown">
            <span><strong>{{ safeOutputSummary.completedCount }}</strong> Selesai</span>
            <span><strong>{{ safeOutputSummary.partialCount }}</strong> Sebagian</span>
            <span><strong>{{ safeOutputSummary.notCompletedCount }}</strong> Belum Selesai</span>
            <span v-if="safeOutputSummary.cancelledCount > 0">
              <strong>{{ safeOutputSummary.cancelledCount }}</strong> Dibatalkan
            </span>
            <span>
              <strong>{{ safeOutputSummary.additionalWorksCount }}</strong> Tugas Tambahan
            </span>
          </div>
        </div>

        <button
          type="button"
          class="os-card os-card-btn"
          @click="jumpToPulseTab('carryover')"
        >
          <span class="os-label">Carry-Over Berulang (≥ 2 Hari)</span>
          <div class="os-metric-row">
            <strong
              class="os-big-num"
              :class="safeOutputSummary.recurringCarryOverCount > 0 ? 'text-amber' : ''"
            >
              {{ safeOutputSummary.recurringCarryOverCount }}
            </strong>
            <span class="os-unit">dari {{ safeOutputSummary.totalCarryOverCount }} carry-over</span>
          </div>
          <span class="os-link-hint">Lihat daftar &rarr;</span>
        </button>

        <button
          type="button"
          class="os-card os-card-btn"
          @click="jumpToPulseTab('missing')"
        >
          <span class="os-label">Peringatan Otomatis (Warnings)</span>
          <div class="os-metric-row">
            <strong class="os-big-num" :class="pulseWarnings.length > 0 ? 'text-red' : ''">
              {{ pulseWarnings.length }}
            </strong>
            <span class="os-unit">peringatan aktif</span>
          </div>
          <span class="os-link-hint">Cek detail bawah &rarr;</span>
        </button>
      </section>

      <!-- Panel Warning Otomatis (termasuk Deteksi Indikasi Risiko Disembunyikan — Pres #2 #11 non-poin) -->
      <section
        v-if="pulseWarnings.length > 0"
        class="panel warnings-panel"
        data-testid="pulse-warnings-panel"
      >
        <div class="panel-head warnings-head">
          <div class="warnings-title-row">
            <ShieldAlert :size="18" class="text-red" />
            <div>
              <h2>Peringatan Otomatis &amp; Risiko Keterbukaan ({{ pulseWarnings.length }})</h2>
              <p class="panel-subtitle">
                Menyoroti indikasi kendala yang disembunyikan, carry-over berulang tanpa blocker, blocker kritis, serta laporan belum diisi.
              </p>
            </div>
          </div>
        </div>
        <div class="panel-body warnings-list">
          <div
            v-for="w in pulseWarnings"
            :key="w.id"
            class="warning-item"
            :class="w.severity === 'CRITICAL' ? 'is-critical' : 'is-warn'"
          >
            <div class="warn-badge-col">
              <span class="pill" :class="w.severity === 'CRITICAL' ? 'red' : 'amber'">
                {{ w.severity === 'CRITICAL' ? 'KRITIS' : 'PERINGATAN' }}
              </span>
            </div>
            <div class="warn-body">
              <div class="warn-title">{{ w.title }}</div>
              <div class="warn-meta">
                <strong>{{ w.userName }}</strong> · {{ divisionLabelMap[w.function] || w.function }}
              </div>
              <p class="warn-desc">{{ w.description }}</p>
              <div class="warn-rec">Rekomendasi: {{ w.recommendation }}</div>
            </div>
            <div class="warn-action">
              <button
                v-if="w.actionUrl === '#not-submitted'"
                type="button"
                class="btn btn-secondary btn-sm"
                @click="jumpToPulseTab('missing')"
              >
                {{ w.actionLabel }}
              </button>
              <AccessLink v-else :to="w.actionUrl" class="btn btn-secondary btn-sm">
                {{ w.actionLabel }}
              </AccessLink>
            </div>
          </div>
        </div>
      </section>

      <!-- Panel Pemeriksaan Pengajuan 0 Komitmen (Fase 1.4 / R-01, K-04, K-06) -->
      <section
        v-if="zeroCommitmentReviewsList.length > 0"
        class="panel zero-review-panel"
        data-testid="zero-commitment-review-panel"
      >
        <div class="panel-head zero-review-head">
          <div class="warnings-title-row">
            <ClipboardList :size="18" class="text-amber" />
            <div>
              <h2>
                Pemeriksaan Pengajuan 0 Komitmen
                <span v-if="pendingZeroCommitmentCount > 0">
                  ({{ pendingZeroCommitmentCount }} Menunggu)
                </span>
              </h2>
              <p class="panel-subtitle">
                Setiap pengajuan 0 Komitmen wajib diperiksa atasan: setujui, buka ulang pengisian 60 menit (hari sama), atau catat sebagai pelanggaran.
              </p>
            </div>
          </div>
        </div>
        <div class="panel-body zero-review-list">
          <div
            v-for="item in zeroCommitmentReviewsList"
            :key="item.recordId"
            class="zero-review-card"
            :data-testid="`zero-review-card-${item.recordId}`"
          >
            <div class="zero-review-top">
              <div>
                <div class="zero-review-name">
                  <strong>{{ item.fullName }}</strong>
                  <span class="zero-review-role">
                    {{ item.jobTitle }} · {{ divisionLabelMap[item.function] || item.function }}
                  </span>
                </div>
                <div class="zero-review-meta">
                  Tanggal: <strong>{{ item.workDate }}</strong>
                  <span v-if="item.morningSubmittedAt"> · Dikirim pukul {{ formatTimeWib(item.morningSubmittedAt) }}</span>
                  <span v-if="item.additionalWorksCount > 0">
                    · Memiliki {{ item.additionalWorksCount }} Pekerjaan Tambahan
                  </span>
                </div>
              </div>
              <span class="pill" :class="getZeroReviewBadge(item).cls">
                {{ getZeroReviewBadge(item).label }}
              </span>
            </div>

            <div class="zero-review-reason-box">
              <span class="zero-review-label">Alasan Karyawan:</span>
              <span>"{{ item.zeroCommitmentReason }}"</span>
            </div>

            <div v-if="item.reviewNote && !canActOnZeroReview(item)" class="zero-review-decided-note">
              <strong>Catatan Pemeriksa{{ item.reviewedByName ? ` (${item.reviewedByName})` : '' }}:</strong>
              "{{ item.reviewNote }}"
            </div>

            <div v-if="canActOnZeroReview(item)" class="zero-review-actions-wrap">
              <input
                v-model="zeroReviewNotes[item.recordId]"
                type="text"
                class="zero-review-note-input"
                maxlength="500"
                :placeholder="
                  item.reviewStatus === 'PENDING'
                    ? 'Catatan pemeriksaan (opsional untuk Setujui, wajib min. 5 karakter untuk Tolak)...'
                    : 'Catatan alasan pencatatan pelanggaran (wajib min. 5 karakter)...'
                "
                :data-testid="`zero-review-note-${item.recordId}`"
                :disabled="zeroReviewSubmittingId === item.recordId"
              />
              <div class="zero-review-btns">
                <button
                  v-if="item.reviewStatus === 'PENDING'"
                  type="button"
                  class="btn btn-zero-approve"
                  :disabled="zeroReviewSubmittingId === item.recordId"
                  :data-testid="`btn-zero-approve-${item.recordId}`"
                  @click="handleReviewZeroCommitment(item, 'APPROVE')"
                >
                  <CheckCircle2 :size="14" />
                  <span>Setujui</span>
                </button>
                <button
                  v-if="item.reviewStatus === 'PENDING' && item.canReopenToday"
                  type="button"
                  class="btn btn-zero-reopen"
                  :disabled="zeroReviewSubmittingId === item.recordId"
                  :data-testid="`btn-zero-reopen-${item.recordId}`"
                  @click="handleReviewZeroCommitment(item, 'REJECT_AND_REOPEN')"
                >
                  <Clock :size="14" />
                  <span>Tolak &amp; Minta Isi Komitmen Sekarang</span>
                </button>
                <button
                  type="button"
                  class="btn btn-zero-violation"
                  :disabled="zeroReviewSubmittingId === item.recordId"
                  :data-testid="`btn-zero-violation-${item.recordId}`"
                  @click="handleReviewZeroCommitment(item, 'REJECT_AS_VIOLATION')"
                >
                  <AlertCircle :size="14" />
                  <span>Tolak sebagai Pelanggaran</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Panel Utama Daily Team Pulse: Output Tim Lengkap · Belum Submit · Carry-Over -->
      <section ref="pulsePanelEl" class="panel team-pulse-panel" data-testid="team-output-pulse-panel">
        <div class="panel-head team-pulse-head">
          <div>
            <h2>Daily Team Pulse — Rincian Output &amp; Kepatuhan Tim ({{ periodLabel }})</h2>
            <p class="panel-subtitle">
              Pantau siapa yang belum melapor, daftar tugas carry-over, rasio penyelesaian, dan bukti hasil kerja per anggota.
            </p>
          </div>
          <div class="pulse-subtabs" role="tablist">
            <button
              type="button"
              class="subtab-btn"
              :class="{ active: activePulseTab === 'output' }"
              data-testid="pulse-subtab-output"
              @click="activePulseTab = 'output'"
            >
              <ClipboardList :size="14" /> Output Tim Lengkap ({{ teamOutputsList.length }})
            </button>
            <button
              type="button"
              class="subtab-btn"
              :class="{ active: activePulseTab === 'missing' }"
              data-testid="pulse-subtab-missing"
              @click="activePulseTab = 'missing'"
            >
              <UserX :size="14" /> Belum Submit ({{ notSubmittedMembers.length }})
            </button>
            <button
              type="button"
              class="subtab-btn"
              :class="{ active: activePulseTab === 'carryover' }"
              data-testid="pulse-subtab-carryover"
              @click="activePulseTab = 'carryover'"
            >
              <Repeat :size="14" /> Carry-Over ({{ carryOverItems.length }})
            </button>
          </div>
        </div>

        <div class="panel-body">
          <!-- Tab 1: Output Tim Lengkap -->
          <div v-if="activePulseTab === 'output'">
            <div v-if="teamOutputsList.length === 0" class="empty-feed">
              <ClipboardList :size="30" class="empty-icon" />
              <p>Belum ada data output anggota tim pada lingkup dan periode {{ periodLabel.toLowerCase() }}.</p>
            </div>
            <div v-else class="table-scroll-wrap">
              <table class="pulse-table">
                <thead>
                  <tr>
                    <th>Anggota Tim</th>
                    <th>Submit ({{ periodLabel }})</th>
                    <th>Komitmen</th>
                    <th>Rasio Selesai</th>
                    <th>Tambahan</th>
                    <th>Carry-Over</th>
                    <th>Status Risiko</th>
                    <th>Rincian Output</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="m in teamOutputsList" :key="m.userId">
                    <td>
                      <div class="member-cell">
                        <strong>{{ m.fullName }}</strong>
                        <span class="member-sub">
                          {{ m.jobTitle }} · {{ divisionLabelMap[m.function] || m.function }}
                        </span>
                        <div class="member-flags">
                          <span v-if="isInternStatus(m.employmentStatus)" class="badge-intern">Intern</span>
                          <span v-if="m.isExcusedToday" class="pill neutral">Cuti / Dispensasi</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div class="submit-cell">
                        <span class="pill" :class="m.latestMorningSubmitted ? 'green' : 'neutral'">
                          Pagi: {{ m.submittedMorningDays }} hr
                        </span>
                        <span class="pill" :class="m.latestEodSubmitted ? 'green' : 'neutral'">
                          Sore: {{ m.submittedEodDays }} hr
                        </span>
                      </div>
                    </td>
                    <td>
                      <div class="comm-counts">
                        <strong>{{ m.completedCount }}</strong>/{{ m.totalCommitments }} selesai
                        <div v-if="m.partialCount > 0 || m.notCompletedCount > 0" class="member-sub">
                          {{ m.partialCount }} sebagian · {{ m.notCompletedCount }} belum
                        </div>
                      </div>
                    </td>
                    <td>
                      <div class="ratio-cell">
                        <strong>{{ m.completionRatioPct }}%</strong>
                        <div class="mini-bar">
                          <div
                            class="mini-bar-fill"
                            :style="{ width: `${Math.min(100, m.completionRatioPct)}%` }"
                          ></div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span>{{ m.additionalCompletedCount }}/{{ m.additionalWorksCount }}</span>
                    </td>
                    <td>
                      <span
                        v-if="m.recurringCarryOverCount > 0"
                        class="badge-carryover-recurring"
                      >
                        <AlertTriangle :size="12" /> {{ m.recurringCarryOverCount }} Berulang
                      </span>
                      <span v-else-if="m.carryOverCount > 0" class="pill amber">
                        {{ m.carryOverCount }} tugas
                      </span>
                      <span v-else class="member-sub">0</span>
                    </td>
                    <td>
                      <span class="pill" :class="getTeamRiskClass(m.latestRiskStatus)">
                        {{ formatTeamRiskLabel(m.latestRiskStatus) }}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        :data-testid="`btn-view-member-output-${m.userId}`"
                        @click="selectedMemberOutput = m"
                      >
                        <Eye :size="13" /> Detail Output ({{ m.items.length }})
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Tab 2: Daftar Siapa Belum Submit -->
          <div v-else-if="activePulseTab === 'missing'">
            <div v-if="notSubmittedMembers.length === 0" class="empty-feed" data-testid="empty-not-submitted">
              <CheckCircle2 :size="30" class="empty-icon" />
              <p>Seluruh karyawan wajib lapor pada lingkup ini sudah melengkapi laporan hari ini (yang sedang cuti/dispensasi resmi otomatis dikecualikan).</p>
            </div>
            <div v-else class="simple-cards-grid">
              <article
                v-for="n in notSubmittedMembers"
                :key="n.userId"
                class="missing-card"
              >
                <div class="missing-top">
                  <div>
                    <strong>{{ n.fullName }}</strong>
                    <div class="member-sub">{{ n.jobTitle }} · {{ divisionLabelMap[n.function] || n.function }}</div>
                  </div>
                  <span
                    class="pill"
                    :class="n.missingStatus === 'BOTH' ? 'red' : 'amber'"
                  >
                    {{ n.missingLabel }}
                  </span>
                </div>
              </article>
            </div>
          </div>

          <!-- Tab 3: Daftar Carry-Over & Sorotan Berulang -->
          <div v-else>
            <div v-if="carryOverItems.length === 0" class="empty-feed" data-testid="empty-carry-over-list">
              <CheckCircle2 :size="30" class="empty-icon" />
              <p>Tidak ada tugas carry-over pada periode {{ periodLabel.toLowerCase() }}.</p>
            </div>
            <div v-else class="carryover-pulse-list">
              <article
                v-for="co in carryOverItems"
                :key="co.id"
                class="co-pulse-card"
                :class="{
                  'is-recurring':
                    co.isRecurring &&
                    co.outcome !== 'COMPLETED' &&
                    co.outcome !== 'CANCELLED',
                }"
              >
                <div class="co-pulse-top">
                  <div class="co-badges">
                    <span
                      class="pill"
                      :class="co.isRecurring ? 'badge-carryover-recurring' : 'amber'"
                    >
                      <AlertTriangle v-if="co.isRecurring" :size="12" />
                      {{ formatCarryOverBadgeLabel(co.carryOverDaysCount) }}
                    </span>
                    <span
                      v-if="co.outcome === 'COMPLETED'"
                      class="pill green"
                      data-testid="co-resolved-pill"
                    >
                      Selesai Hari Ini
                    </span>
                    <span
                      v-else-if="co.outcome === 'CANCELLED'"
                      class="pill neutral"
                    >
                      Dibatalkan
                    </span>
                    <span
                      v-else-if="!co.hasActiveBlocker && co.isRecurring"
                      class="pill red"
                    >
                      Tanpa Blocker Sah
                    </span>
                    <span v-else-if="co.hasActiveBlocker" class="pill green">
                      Tertahan Blocker Aktif
                    </span>
                    <span v-if="co.projectCode" class="pill neutral">{{ co.projectCode }}</span>
                  </div>
                  <span class="member-sub">{{ co.workDate }}</span>
                </div>
                <div class="co-task">{{ co.taskText }}</div>
                <div class="co-meta">
                  <strong>{{ co.userName }}</strong> · {{ co.jobTitle }} ({{ divisionLabelMap[co.function] || co.function }})
                  <template v-if="co.continuationReason"> — <em>"{{ co.continuationReason }}"</em></template>
                </div>
                <div v-if="co.linkedBlockerId" class="co-actions">
                  <AccessLink :to="`/blockers?ticketId=${co.linkedBlockerId}`" class="btn btn-secondary btn-sm">
                    Lihat Tiket Blocker
                  </AccessLink>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>

      <!-- 2-Column Action & Feed Layout -->
      <div class="content-grid">
        <!-- Kolom Kiri: Action Needed (Dinamis dari Data Nyata) -->
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Personil Butuh Bantuan {{ periodLabel }}</h2>
              <p class="panel-subtitle">Daftar anggota yang mengalami kendala teknis atau komitmen yang memerlukan eskalasi.</p>
            </div>
          </div>
          <div class="panel-body">
            <div
              v-if="!metrics.attentionItems || metrics.attentionItems.length === 0"
              class="empty-feed"
              data-testid="empty-attention-items"
            >
              <CheckCircle2 :size="32" class="empty-icon" />
              <p>Seluruh personel dalam lingkup ini berjalan terkendali pada periode {{ periodLabel.toLowerCase() }} (Tidak ada kendala aktif atau komitmen Kuning/Merah).</p>
            </div>
            <div v-else class="action-items-list">
              <div
                v-for="item in metrics.attentionItems"
                :key="item.id"
                class="action-item"
                :class="item.level === 'RED' ? 'alert' : 'warn'"
              >
                <div class="item-icon-wrap" :class="item.level === 'RED' ? 'red' : 'amber'">
                  <AlertCircle v-if="item.level === 'RED'" :size="18" />
                  <Clock v-else :size="18" />
                </div>
                <div class="item-info">
                  <div class="item-title" style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                    <span>{{ item.userName }} · {{ item.jobTitle }}</span>
                    <span v-if="isInternStatus(item.employmentStatus)" class="badge-intern">Intern</span>
                  </div>
                  <div class="item-desc">{{ item.description }}</div>
                  <div class="item-meta">
                    <span class="pill" :class="item.level === 'RED' ? 'red' : 'amber'">
                      {{ item.badgeLabel }}
                    </span>
                    <span v-if="item.projectCode" class="pill neutral">
                      Proyek: {{ item.projectCode }}
                    </span>
                    <span>{{ item.supportNote }}</span>
                  </div>
                </div>
                <AccessLink :to="item.actionUrl" class="btn btn-secondary btn-sm">
                  {{ item.actionLabel }}
                </AccessLink>
              </div>
            </div>
          </div>
        </section>

        <!-- Kolom Kanan: Riwayat Bantuan Tim -->
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Riwayat Bantuan Tim</h2>
              <p class="panel-subtitle">Catatan bantuan nyata dari rekan atau pimpinan dalam menyelesaikan kendala bersama.</p>
            </div>
          </div>
          <div class="panel-body">
            <div v-if="feedItems.length === 0" class="empty-feed">
              <HeartHandshake :size="32" class="empty-icon" />
              <p>Belum ada kontribusi bantuan yang dicatat pada periode {{ periodLabel.toLowerCase() }}.</p>
            </div>

            <div v-else class="feed-list">
              <div v-for="item in feedItems" :key="item.id" class="feed-item">
                <div class="feed-icon-wrap">
                  <HeartHandshake :size="16" />
                </div>
                <div class="feed-content">
                  <div class="feed-header">
                    <strong>{{ item.supporterName }}</strong>
                    <span class="feed-time wp-datetime">{{ formatRelativeTime(item.createdAt) }}</span>
                  </div>
                  <div class="feed-blocker-title">Membantu: {{ item.blockerTitle }}</div>
                  <p class="feed-action">{{ item.actionTaken }}</p>
                  <div class="feed-result">Hasil: {{ item.resultNote }}</div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>

    <!-- Modal Rincian Output & Bukti Before-After Anggota Tim -->
    <div
      v-if="selectedMemberOutput"
      class="member-modal-backdrop"
      data-testid="member-output-modal"
      @click.self="selectedMemberOutput = null"
    >
      <div class="member-modal-card">
        <div class="member-modal-head">
          <div>
            <h3>Output Kerja: {{ selectedMemberOutput.fullName }}</h3>
            <p class="panel-subtitle">
              {{ selectedMemberOutput.jobTitle }} · {{ divisionLabelMap[selectedMemberOutput.function] || selectedMemberOutput.function }} · Rasio Selesai: <strong>{{ selectedMemberOutput.completionRatioPct }}%</strong>
            </p>
          </div>
          <button
            type="button"
            class="btn-close-modal"
            aria-label="Tutup rincian output"
            @click="selectedMemberOutput = null"
          >
            <X :size="18" />
          </button>
        </div>

        <div class="member-modal-body">
          <div v-if="selectedMemberOutput.items.length === 0" class="empty-feed">
            <ClipboardList :size="28" class="empty-icon" />
            <p>Anggota ini belum mencatat komitmen atau tugas tambahan pada periode {{ periodLabel.toLowerCase() }}.</p>
          </div>

          <div v-else class="member-items-stack">
            <article
              v-for="item in selectedMemberOutput.items"
              :key="item.id"
              class="member-work-card"
              :class="{
                'is-recurring':
                  isRecurringCarryOver(item.carryOverDaysCount) &&
                  item.outcome !== 'COMPLETED' &&
                  item.outcome !== 'CANCELLED',
              }"
            >
              <div class="mw-top">
                <div class="mw-badges">
                  <span class="pill neutral">
                    {{ item.kind === 'ADDITIONAL_WORK' ? 'Tugas Tambahan' : `Komitmen #${item.sequenceNo || 1}` }}
                  </span>
                  <span v-if="item.initialRisk" class="pill" :class="getTeamRiskClass(item.initialRisk)">
                    {{ formatRiskCode(item.initialRisk) }}
                  </span>
                  <span class="pill" :class="getOutcomeClass(item.outcome)">
                    {{ formatOutcomeText(item.outcome) }}
                  </span>
                  <span
                    v-if="(item.carryOverDaysCount ?? 0) > 0"
                    class="pill"
                    :class="isRecurringCarryOver(item.carryOverDaysCount) ? 'badge-carryover-recurring' : 'amber'"
                  >
                    <AlertTriangle v-if="isRecurringCarryOver(item.carryOverDaysCount)" :size="12" />
                    {{ formatCarryOverBadgeLabel(item.carryOverDaysCount) }}
                  </span>
                  <span v-if="item.projectCode" class="pill neutral">{{ item.projectCode }}</span>
                </div>
                <span class="member-sub">{{ item.workDate }}</span>
              </div>

              <p class="mw-task">{{ item.taskText }}</p>

              <p v-if="item.continuationReason" class="mw-note">
                <strong>Catatan Lanjutan:</strong> {{ item.continuationReason }}
              </p>
              <p v-else-if="item.outcomeReason" class="mw-note">
                <strong>Keterangan:</strong> {{ item.outcomeReason }}
              </p>

              <EvidenceBeforeAfterCard
                :before-evidences="item.beforeEvidences || []"
                :after-evidences="item.afterEvidences || []"
                :no-before-evidence-declared="Boolean(item.noBeforeEvidenceDeclared)"
                :show-after="true"
                compact
              />
            </article>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dashboard-layout {
  min-height: 100vh;
  max-width: 100%;
  overflow-x: clip;
  box-sizing: border-box;
  background: var(--color-canvas, #F7FAF9);
  color: var(--color-text-primary, #0E211B);
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 24px;
  background: #FFFFFF;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-badge {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--color-brand-primary, #00674D);
  color: #FFFFFF;
  font-weight: 800;
  display: grid;
  place-items: center;
}

.brand-title {
  font-weight: 800;
  font-size: 16px;
}

.breadcrumb {
  font-size: 13.5px;
  color: var(--color-text-secondary, #5C6E68);
  margin-left: 8px;
}

.btn-topbar {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border: 1px solid var(--color-border-strong, #A9C7BC);
  border-radius: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary, #0E211B);
  text-decoration: none;
  margin-left: 8px;
}

.main-content {
  max-width: 1200px;
  width: 100%;
  box-sizing: border-box;
  margin: 0 auto;
  padding: 24px 20px 48px;
}

.page-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}

.eyebrow {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-brand-primary, #00674D);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

h1 {
  font-size: 24px;
  font-weight: 800;
  margin: 4px 0 6px;
}

.subtitle {
  font-size: 14px;
  color: var(--color-text-secondary, #5C6E68);
  max-width: 860px;
  margin: 0;
}

.scope-pill-box {
  display: flex;
  align-items: center;
  gap: 10px;
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  padding: 8px 14px;
  max-width: 100%;
  box-sizing: border-box;
}

.scope-icon-wrap {
  width: 32px;
  height: 32px;
  border-radius: 6px;
  background: #E6F4EE;
  color: #00674D;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.scope-label {
  font-size: 11px;
  color: var(--color-text-secondary, #5C6E68);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.scope-name {
  font-size: 13px;
}

.scope-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 10px;
  padding: 10px 14px;
  margin-bottom: 22px;
  flex-wrap: wrap;
  gap: 12px;
  max-width: 100%;
  box-sizing: border-box;
}

.scope-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.scope-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--color-text-secondary, #5C6E68);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.scope-tab.active {
  background: #E6F4EE;
  color: #00674D;
  border-color: #86EFAC;
}

.scope-tab .badge {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 999px;
  background: #DCE7E2;
}

.scope-tab.active .badge {
  background: #00674D;
  color: #FFFFFF;
}

.filter-tools {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
  max-width: 100%;
}

.filter-select {
  appearance: none;
  -webkit-appearance: none;
  -moz-appearance: none;
  padding: 6px 34px 6px 12px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 6px;
  font-size: 12.5px;
  max-width: 100%;
  box-sizing: border-box;
  overflow: hidden;
  text-overflow: ellipsis;
  background-color: #FFFFFF;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%235C6E68' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
  background-size: 14px 14px;
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}

@media (max-width: 1180px) {
  .metrics-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .metric-header .pill {
    white-space: nowrap;
    flex-shrink: 0;
  }
}

.metric-card {
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 120px;
  min-width: 0;
  box-sizing: border-box;
}

.metric-card.caution {
  border-left: 4px solid #D97706;
}

.metric-card.alert {
  border-left: 4px solid #DC2626;
}

.metric-card.blocker {
  border-left: 4px solid #EA580C;
}

.metric-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.metric-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-secondary, #5C6E68);
}

.metric-val-wrap {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 10px 0 6px;
}

.metric-val {
  font-size: 28px;
  font-weight: 800;
  line-height: 1;
}

.metric-unit {
  font-size: 12.5px;
  color: var(--color-text-secondary, #5C6E68);
}

.text-amber { color: #D97706; }
.text-red { color: #DC2626; }

.metric-footer {
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
}

.link-footer {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #00674D;
  font-weight: 700;
  text-decoration: none;
}

.content-grid {
  display: grid;
  grid-template-columns: 1.2fr 0.8fr;
  gap: 20px;
}

@media (max-width: 1180px) {
  .content-grid {
    grid-template-columns: 1fr;
  }
}

.panel {
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  overflow: hidden;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}

.panel-head {
  padding: 16px 20px;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
}

.panel-head h2 {
  font-size: 15.5px;
  font-weight: 800;
}

.panel-subtitle {
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
  margin-top: 2px;
}

.panel-body {
  padding: 16px 20px;
}

.action-items-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.action-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px;
  border-radius: 8px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  background: #F8FAF9;
}

.action-item.alert {
  border-left: 3.5px solid #DC2626;
}

.action-item.warn {
  border-left: 3.5px solid #D97706;
}

.item-icon-wrap {
  width: 32px;
  height: 32px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.item-icon-wrap.red { background: #FEE2E2; color: #991B1B; }
.item-icon-wrap.amber { background: #FEF3C7; color: #92400E; }

.item-info {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.item-title {
  font-size: 13.5px;
  font-weight: 750;
}

.item-desc {
  font-size: 12.5px;
  color: #3F524A;
  margin: 3px 0;
}

.item-meta {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--color-text-secondary, #5C6E68);
}

.feed-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.feed-item {
  display: flex;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1px solid #EBF1EE;
}

.feed-item:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.feed-icon-wrap {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #E6F4EE;
  color: #00674D;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.feed-content {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 12.5px;
}

.feed-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 2px;
}

.feed-time {
  font-size: 11.5px;
  color: var(--color-text-secondary, #5C6E68);
}

.feed-blocker-title {
  font-weight: 600;
  color: #00674D;
  margin-bottom: 3px;
}

.feed-action {
  margin: 0;
  color: var(--color-text-primary, #0E211B);
}

.feed-result {
  font-size: 11.5px;
  color: #5C6E68;
  margin-top: 2px;
  font-style: italic;
}

.empty-feed {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 32px 16px;
  color: var(--color-text-secondary, #5C6E68);
  font-size: 12.5px;
  gap: 8px;
  text-align: center;
}

.empty-icon {
  color: #A9C7BC;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}

.pill.red { background: #FEE2E2; color: #991B1B; border: 1px solid #FCA5A5; }
.pill.amber { background: #FEF3C7; color: #92400E; border: 1px solid #FCD34D; }
.pill.green { background: #DCFCE7; color: #166534; border: 1px solid #86EFAC; }
.pill.neutral { background: #F1F5F9; color: #334155; border: 1px solid #CBD5E1; }

.badge-carryover-recurring {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  background: #FFEDD5;
  color: #9A3412;
  border: 1px solid #FDBA74;
  font-weight: 700;
}

/* Gelombang 2A: Output Summary Strip, Warnings, Team Pulse Table, & Modal */
.output-summary-strip {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr;
  gap: 14px;
  margin-bottom: 18px;
}

@media (max-width: 900px) {
  .output-summary-strip {
    grid-template-columns: 1fr;
  }
}

.os-card {
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  text-align: left;
}

.os-card-btn {
  cursor: pointer;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.os-card-btn:hover {
  border-color: var(--color-brand-primary, #00674D);
  box-shadow: 0 3px 10px rgba(0, 103, 77, 0.08);
}

.os-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.os-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-secondary, #5C6E68);
}

.os-ratio-val {
  font-size: 18px;
  color: #00674D;
}

.os-progress-track {
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background: #EFF5F2;
  overflow: hidden;
}

.os-progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #00674D, #12915F);
  border-radius: 999px;
  transition: width 0.25s ease;
}

.os-breakdown {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 11.5px;
  color: #475569;
}

.os-metric-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.os-big-num {
  font-size: 22px;
  line-height: 1.1;
  color: #0E211B;
}

.os-unit {
  font-size: 11.5px;
  color: #5C6E68;
}

.os-link-hint {
  font-size: 11.5px;
  font-weight: 600;
  color: #00674D;
}

.warnings-panel {
  margin-bottom: 18px;
  border-color: #FECACA;
}

.warnings-head {
  background: #FEF2F2;
  border-bottom-color: #FECACA;
}

.warnings-title-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.warnings-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.warning-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 14px;
  border-radius: 9px;
  border: 1px solid #E2E8F0;
  background: #FFFFFF;
}

.warning-item.is-critical {
  background: #FFFDFD;
  border-color: #FECACA;
  border-left: 4px solid #DC2626;
}

.warning-item.is-warn {
  background: #FFFBEB;
  border-color: #FDE68A;
  border-left: 4px solid #D97706;
}

.warn-body {
  flex: 1;
  min-width: 0;
}

.warn-title {
  font-size: 13px;
  font-weight: 700;
  color: #0E211B;
}

.warn-meta {
  font-size: 11.5px;
  color: #475569;
  margin: 2px 0 4px;
}

.warn-desc {
  margin: 0 0 4px;
  font-size: 12.2px;
  color: #1E293B;
}

.warn-rec {
  font-size: 11.5px;
  color: #5C6E68;
  font-style: italic;
}

.team-pulse-panel {
  margin-bottom: 18px;
}

.team-pulse-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.pulse-subtabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.subtab-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  background: #F8FBFA;
  color: #334155;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.subtab-btn.active {
  background: #00674D;
  border-color: #00674D;
  color: #FFFFFF;
}

.table-scroll-wrap {
  width: 100%;
  overflow-x: auto;
}

.pulse-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.2px;
}

.pulse-table th {
  text-align: left;
  padding: 9px 10px;
  background: #EFF5F2;
  color: #0E211B;
  font-weight: 700;
  font-size: 11.5px;
  border-bottom: 1px solid #DCE7E2;
  white-space: nowrap;
}

.pulse-table td {
  padding: 10px;
  border-bottom: 1px solid #EDF3F0;
  vertical-align: middle;
}

.member-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.member-sub {
  font-size: 11.2px;
  color: #5C6E68;
}

.member-flags,
.submit-cell {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 2px;
}

.ratio-cell {
  min-width: 90px;
}

.mini-bar {
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: #E2E8F0;
  margin-top: 3px;
  overflow: hidden;
}

.mini-bar-fill {
  height: 100%;
  background: #00674D;
}

.simple-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 10px;
}

.missing-card {
  padding: 11px 13px;
  border: 1px solid #E2E8F0;
  border-radius: 9px;
  background: #F8FAFC;
}

.missing-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.carryover-pulse-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.co-pulse-card {
  padding: 12px 14px;
  border: 1px solid #E2E8F0;
  border-radius: 9px;
  background: #FFFFFF;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.co-pulse-card.is-recurring {
  border-left: 4px solid #EA580C;
  background: #FFFDF9;
}

.co-pulse-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.co-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.co-task {
  font-size: 13px;
  font-weight: 700;
  color: #0E211B;
}

.co-meta {
  font-size: 12px;
  color: #475569;
}

.co-actions {
  margin-top: 4px;
}

.member-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(14, 33, 27, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 1200;
}

.member-modal-card {
  background: #FFFFFF;
  border-radius: 14px;
  width: 100%;
  max-width: 740px;
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.25);
}

.member-modal-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 16px 20px;
  border-bottom: 1px solid #DCE7E2;
  background: #F7FAF9;
}

.member-modal-head h3 {
  margin: 0 0 3px;
  font-size: 16px;
  color: #0E211B;
}

.btn-close-modal {
  border: none;
  background: transparent;
  cursor: pointer;
  color: #5C6E68;
  padding: 4px;
}

.member-modal-body {
  padding: 18px 20px;
  overflow-y: auto;
}

.member-items-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.member-work-card {
  border: 1px solid #DCE7E2;
  border-radius: 10px;
  padding: 12px 14px;
  background: #FFFFFF;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.member-work-card.is-recurring {
  border-left: 4px solid #EA580C;
}

.mw-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.mw-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.mw-task {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #0E211B;
}

.mw-note {
  margin: 0;
  font-size: 12px;
  color: #475569;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  border: 1px solid var(--color-border-strong, #A9C7BC);
  background: #FFFFFF;
  text-decoration: none;
  color: inherit;
}

.btn-sm {
  padding: 4px 10px;
  font-size: 11.5px;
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

@media (max-width: 768px) {
  .main-content {
    padding: 18px 14px 48px;
  }

  .scope-bar {
    flex-direction: column;
    align-items: stretch;
  }

  .filter-tools {
    width: 100%;
    flex-direction: column;
    align-items: stretch;
  }

  .filter-select {
    width: 100%;
  }

  .action-item {
    flex-wrap: wrap;
  }

  .action-item .btn {
    width: 100%;
    justify-content: center;
  }

  .toast-popup {
    left: 16px;
    right: 16px;
    top: 16px;
  }
}

@media (max-width: 480px) {
  h1 {
    font-size: 20px;
  }

  .metrics-grid {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .metric-card {
    min-height: 0;
    padding: 14px 16px;
  }

  .panel-head,
  .panel-body {
    padding: 14px;
  }
}

.zero-review-panel {
  margin-bottom: 18px;
  border-color: var(--color-status-amber-border);
}

.zero-review-head {
  background: #FFFBEB;
}

.zero-review-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.zero-review-card {
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 14px 16px;
  background: var(--color-surface);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.zero-review-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  flex-wrap: wrap;
}

.zero-review-name {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 14px;
  color: var(--color-text-primary);
}

.zero-review-role {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.zero-review-meta {
  font-size: 12px;
  color: var(--color-text-secondary);
  margin-top: 2px;
}

.zero-review-reason-box {
  background: var(--color-surface-subtle);
  border-left: 3px solid var(--color-status-amber-border);
  padding: 8px 12px;
  border-radius: 4px;
  font-size: 13px;
  color: var(--color-text-primary);
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.zero-review-label {
  font-weight: 700;
  color: var(--color-text-secondary);
}

.zero-review-decided-note {
  font-size: 12.5px;
  color: var(--color-text-secondary);
}

.zero-review-actions-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 4px;
}

.zero-review-note-input {
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  font-size: 13px;
  background: var(--color-surface);
  color: var(--color-text-primary);
}

.zero-review-btns {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.btn-zero-approve {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 6px;
  border: 1px solid var(--color-status-green-border);
  background: var(--color-status-green-bg);
  color: var(--color-status-green-fg);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-zero-reopen {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 6px;
  border: 1px solid var(--color-status-amber-border);
  background: var(--color-status-amber-bg);
  color: var(--color-status-amber-fg);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-zero-violation {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 6px;
  border: 1px solid var(--color-status-red-border);
  background: var(--color-status-red-bg);
  color: var(--color-status-red-fg);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-zero-approve:disabled,
.btn-zero-reopen:disabled,
.btn-zero-violation:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.point-review-reminder-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 14px 18px;
  margin-bottom: 18px;
  border-radius: 12px;
  background: var(--color-status-amber-bg, #FEF3C7);
  border: 1px solid var(--color-status-amber-border, #FCD34D);
}

.prrb-left {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.prrb-icon {
  color: #b45309;
  flex-shrink: 0;
  margin-top: 2px;
}

.prrb-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--color-status-amber-fg, #92400E);
}

.prrb-meta {
  font-size: 12.5px;
  color: #78350f;
  margin-top: 2px;
}
</style>
