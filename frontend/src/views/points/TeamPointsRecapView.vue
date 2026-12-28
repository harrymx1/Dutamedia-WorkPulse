<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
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
  isProjectScopedOnly?: boolean;
  scopedProjectCodes?: string[];
  projectTasksCount?: number;
  targetTierSummary: string;
  activeWorkdays: number;
  monthlyTargetPoints: number;
  isExempt: boolean;
  grossPositivePoints: number;
  totalPenaltyPoints: number;
  netPoints: number;
  achievementPercent: number | null;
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
  isProjectScopedOnly?: boolean;
  eligibleProjectCodes?: string[];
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
    projectScopedEmployeesCount?: number;
    categoryCounts: Record<string, number>;
    totalWeightDistribution: WeightDistribution;
  };
  availableDivisions: Array<{ value: string; label: string }>;
  ledProjects: Array<{ projectCode: string; projectName: string }>;
  adjustableEmployees?: AdjustableEmployeeOption[];
  capabilities: {
    isDirector?: boolean;
    canReviewDaily?: boolean;
    canViewAllDivisions: boolean;
    canManualAdjust: boolean;
    maxManualLimit: number | null;
    canProjectAdjust: boolean;
    maxProjectLimit: number;
    canHrgaReversal?: boolean;
    canClosePeriod: boolean;
    canClosePeriodNow?: boolean;
  };
  rows: TeamRecapRow[];
}

type WorkWeightCode = 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';

type PointAdjustmentMode =
  | 'TASK_WEIGHT_OR_CLAIM_REVISION'
  | 'TASK_QUALITY_ADJUSTMENT'
  | 'PERFORMANCE_SCALE_BONUS'
  | 'PROJECT_CONTRIBUTION'
  | 'BLOCKER_IMPACT_COMPENSATION'
  | 'REVERSAL_WRONG_ENTRY';

interface ApprovedTaskOption {
  entityType: 'commitments' | 'additional_works' | 'overtime_reports';
  entityId: string;
  workDate: string;
  title: string;
  outcome: string | null;
  currentWeight: WorkWeightCode;
  priorityLevel: string;
  hasTimeBonusClaim: boolean;
  timeBonusType: 'OVERTIME' | 'HOLIDAY' | null;
  timeBonusApprovalStatus: string | null;
  totalEarnedPointsForTask: number;
  evidencesCount: number;
}

interface HinderingBlockerOption {
  blockerId: string;
  blockerCode: string;
  title: string;
  severity: string;
  status: string;
  impactedTasksCount: number;
  alreadyCompensated: boolean;
}

interface ReversibleEntryOption {
  entryId: string;
  workDate: string;
  sourceType: string;
  pointsDelta: number;
  reasonCategory: string;
  reasonNote: string;
  projectCode: string | null;
  alreadyReversed: boolean;
}

interface AdjustmentContextResponse {
  targetUser: {
    userId: string;
    fullName: string;
    jobTitle: string;
    division: string;
    divisionLabel: string;
  };
  periodMonth: string;
  isPeriodClosed: boolean;
  currentOpenPeriodMonth: string;
  allowedModes: PointAdjustmentMode[];
  roleMaxSingleBonus: number | null;
  pmMaxSingleBonus: number | null;
  monthlyBonusBudget: {
    usedThisMonth: number;
    cap: number | null;
    remaining: number | null;
  };
  basePoints: Record<WorkWeightCode, number>;
  priorityBonusLowMedium: number;
  priorityBonusHighVeryHigh: number;
  overtimeBonusPoints: number;
  holidayWorkBonusPoints: number;
  approvedTasks: ApprovedTaskOption[];
  hinderingBlockers: HinderingBlockerOption[];
  reversibleEntries: ReversibleEntryOption[];
  ledProjects: Array<{ projectCode: string; projectName: string }>;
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

const WEIGHT_LABELS: Record<WorkWeightCode, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  VERY_HIGH: 'Very High',
};

const MODE_METADATA: Record<
  PointAdjustmentMode,
  { title: string; subtitle: string; badge: string }
> = {
  TASK_WEIGHT_OR_CLAIM_REVISION: {
    title: 'Revisi Bobot / Klaim Waktu Tugas',
    subtitle: 'Ubah bobot atau status lembur/tanggal merah pada tugas yang sudah disetujui; selisih poin dihitung otomatis.',
    badge: 'Otomatis',
  },
  TASK_QUALITY_ADJUSTMENT: {
    title: 'Penyesuaian Kualitas Hasil Tugas',
    subtitle: 'Tambah (+5/+10/+15) untuk hasil melampaui standar, atau kurangi (kelipatan -5) bila ada kerja ulang pada tugas tertentu.',
    badge: 'Terikat Tugas',
  },
  PERFORMANCE_SCALE_BONUS: {
    title: 'Apresiasi Performa (Skala Baku +)',
    subtitle: 'Penambahan poin kelipatan 5 untuk kontribusi nyata di luar bobot tugas harian. Terkunci positif (+).',
    badge: 'Skala Positif +',
  },
  PROJECT_CONTRIBUTION: {
    title: 'Apresiasi Kontribusi Proyek Aktif',
    subtitle: 'Penambahan poin kelipatan 5 untuk peran penting pada proyek aktif yang Anda pimpin. Terkunci positif (+).',
    badge: 'Proyek Aktif +',
  },
  BLOCKER_IMPACT_COMPENSATION: {
    title: 'Kompensasi Hambatan Blocker',
    subtitle: 'Tambahan poin kelipatan 5 bagi karyawan yang targetnya tertahan tiket Blocker di luar kendali (maks. 1x/tiket/bulan).',
    badge: 'Terikat Blocker +',
  },
  REVERSAL_WRONG_ENTRY: {
    title: 'Batalkan Catatan Poin yang Keliru',
    subtitle: 'Mengembalikan nilai 1:1 secara otomatis atas catatan poin atau pengurangan yang salah catat.',
    badge: 'Pengembalian 1:1',
  },
};

const SOURCE_TYPE_SHORT_LABELS: Record<string, string> = {
  OUTPUT_BASE: 'Hasil Kerja (Selesai)',
  OUTPUT_PARTIAL: 'Hasil Kerja (Sebagian)',
  PRIORITY_BONUS: 'Bonus Prioritas Tinggi',
  OVERTIME_BONUS: 'Tambahan Lembur',
  HOLIDAY_WORK_BONUS: 'Tambahan Tanggal Merah',
  BLOCKER_PIC: 'Penyelesaian Blocker',
  BLOCKER_FAST_BONUS: 'Bonus Cepat Tanggap Blocker',
  BLOCKER_SUPPORT: 'Beri Bantuan Rekan',
  DISCIPLINE_ONTIME: 'Disiplin Harian',
  PENALTY_NOSUB: 'Pengurangan Tidak Lapor',
  PENALTY_CARRYOVER: 'Pengurangan Tugas Berlanjut',
  PENALTY_SLA_BREACH: 'Pengurangan Blocker Terlambat',
  PENALTY_PAUSE_OVERDUE: 'Pengurangan Jeda Lewat Janji',
  PENALTY_INTEGRITY: 'Pengurangan Pelanggaran Integritas',
  MANUAL_ADJUSTMENT: 'Penyesuaian Poin Atasan',
  PROJECT_CONTRIBUTION: 'Kontribusi Proyek (PM)',
};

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
    isDirector: false,
    canReviewDaily: false,
    canViewAllDivisions: false,
    canManualAdjust: false,
    maxManualLimit: 30,
    canProjectAdjust: false,
    maxProjectLimit: 20,
    canHrgaReversal: false,
    canClosePeriod: false,
    canClosePeriodNow: false,
  },
  rows: [],
});

const pendingBannerMeta = computed<{
  title: string;
  description: string;
  actionTo: string | null;
  actionLabel: string;
}>(() => {
  const blocker = recap.value.pendingClosingBlocker;
  const pendingMgr = Number(blocker?.pendingManagerCount || 0);
  const pendingDir = Number(blocker?.pendingDirectorCount || 0);
  const total = Number(blocker?.totalPending || 0);
  const period = recap.value.periodMonth;
  const isDirector = Boolean(recap.value.capabilities.isDirector);
  const canReviewDaily = Boolean(
    recap.value.capabilities.canReviewDaily ?? recap.value.capabilities.canManualAdjust,
  );

  if (pendingMgr === 0 && pendingDir > 0) {
    if (isDirector) {
      return {
        title: `Masih ada ${pendingDir} usulan pengurangan berat menunggu keputusan Direktur pada bulan ${period}`,
        description: `Seluruh pengajuan harian sudah selesai (0). Tutup Buku Akhir Bulan hanya dapat dikunci setelah usulan Direktur (${pendingDir}) selesai diputuskan.`,
        actionTo: '/points/reviews?tab=director',
        actionLabel: 'Buka Keputusan Direktur',
      };
    }
    return {
      title: `Menunggu keputusan Direktur untuk ${pendingDir} usulan pengurangan berat pada bulan ${period}`,
      description: `Seluruh pengajuan harian sudah selesai (0). Tutup Buku Akhir Bulan baru dapat dikunci setelah Direktur memutuskan usulan tersebut.`,
      actionTo: null,
      actionLabel: '',
    };
  }

  if (pendingMgr > 0 && pendingDir === 0) {
    return {
      title: `Masih ada ${pendingMgr} item pengajuan harian menunggu persetujuan pada bulan ${period}`,
      description: `Tutup Buku Akhir Bulan hanya dapat dikunci setelah seluruh pengajuan harian (${pendingMgr}) selesai diperiksa.`,
      actionTo: canReviewDaily ? '/points/reviews' : null,
      actionLabel: canReviewDaily ? 'Buka Pemeriksaan Poin Tim' : '',
    };
  }

  return {
    title: `Masih ada ${total} item poin menunggu persetujuan pada bulan ${period}`,
    description: `Tutup Buku Akhir Bulan hanya dapat dikunci setelah seluruh pengajuan harian (${pendingMgr}) dan usulan Direktur (${pendingDir}) selesai diputuskan.`,
    actionTo: canReviewDaily
      ? '/points/reviews'
      : isDirector
        ? '/points/reviews?tab=director'
        : null,
    actionLabel: canReviewDaily
      ? 'Buka Pemeriksaan Poin Tim'
      : isDirector
        ? 'Buka Keputusan Direktur'
        : '',
  };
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

// Modal Penyesuaian Poin Terikat Objek Nyata (4 Langkah — Butir 2.14)
const loadingAdjustContext = ref(false);
const adjustContext = ref<AdjustmentContextResponse | null>(null);

const adjustModal = ref<{
  open: boolean;
  targetUserId: string;
  adjustmentMode: PointAdjustmentMode;
  workDate: string;
  selectedTaskKey: string; // `${entityType}:${entityId}`
  revisedWeight: WorkWeightCode;
  timeBonusDecision: 'KEEP' | 'APPROVE' | 'REJECT';
  qualityDirection: 'ADD' | 'DEDUCT';
  pointsDelta: number;
  projectCode: string;
  blockerId: string;
  targetLedgerEntryId: string;
  reasonNote: string;
}>({
  open: false,
  targetUserId: '',
  adjustmentMode: 'PERFORMANCE_SCALE_BONUS',
  workDate: getTodayJakarta(),
  selectedTaskKey: '',
  revisedWeight: 'MEDIUM',
  timeBonusDecision: 'KEEP',
  qualityDirection: 'ADD',
  pointsDelta: 10,
  projectCode: '',
  blockerId: '',
  targetLedgerEntryId: '',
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
      recap.value.capabilities.canProjectAdjust ||
      Boolean(recap.value.capabilities.canHrgaReversal)) &&
    adjustableEmployees.value.length > 0,
);

const isPureProjectScopedRecap = computed(
  () =>
    recap.value.rows.length > 0 &&
    recap.value.rows.every((r) => Boolean(r.isProjectScopedOnly)),
);

const totalProjectTasksCount = computed(() =>
  recap.value.rows.reduce((sum, r) => sum + Number(r.projectTasksCount || 0), 0),
);

const totalProjectPointsSum = computed(() =>
  recap.value.rows.reduce((sum, r) => sum + Number(r.grossPositivePoints || 0), 0),
);

const isProjectManagerEmptyState = computed(
  () =>
    recap.value.rows.length === 0 &&
    !recap.value.capabilities.canViewAllDivisions &&
    recap.value.capabilities.canProjectAdjust &&
    (recap.value.ledProjects?.length || 0) > 0 &&
    !searchQuery.value.trim() &&
    selectedDivision.value === 'ALL' &&
    selectedCategory.value === 'ALL',
);

const selectedAdjustableEmployee = computed<AdjustableEmployeeOption | null>(() => {
  if (!adjustModal.value.targetUserId) return null;
  return (
    adjustableEmployees.value.find((e) => e.userId === adjustModal.value.targetUserId) || null
  );
});

const modalSelectableEmployees = computed<AdjustableEmployeeOption[]>(() => {
  if (
    adjustModal.value.adjustmentMode === 'PROJECT_CONTRIBUTION' &&
    !recap.value.capabilities.isDirector
  ) {
    const withProject = adjustableEmployees.value.filter(
      (e) => !Array.isArray(e.eligibleProjectCodes) || e.eligibleProjectCodes.length > 0,
    );
    if (withProject.length > 0) return withProject;
  }
  return adjustableEmployees.value;
});

const availableModesInModal = computed<PointAdjustmentMode[]>(() => {
  if (adjustContext.value && adjustContext.value.allowedModes.length > 0) {
    return adjustContext.value.allowedModes;
  }
  if (selectedAdjustableEmployee.value?.isProjectScopedOnly) {
    return ['PROJECT_CONTRIBUTION'];
  }
  const fallback: PointAdjustmentMode[] = [];
  if (recap.value.capabilities.canManualAdjust) {
    fallback.push(
      'TASK_WEIGHT_OR_CLAIM_REVISION',
      'TASK_QUALITY_ADJUSTMENT',
      'PERFORMANCE_SCALE_BONUS',
      'BLOCKER_IMPACT_COMPENSATION',
    );
    if (recap.value.capabilities.maxManualLimit === null) {
      fallback.push('REVERSAL_WRONG_ENTRY');
    }
  }
  if (recap.value.capabilities.canProjectAdjust) {
    fallback.push('PROJECT_CONTRIBUTION');
  }
  if (recap.value.capabilities.canHrgaReversal && !fallback.includes('REVERSAL_WRONG_ENTRY')) {
    fallback.push('REVERSAL_WRONG_ENTRY');
  }
  return fallback;
});

const selectedTaskOption = computed<ApprovedTaskOption | null>(() => {
  const list = adjustContext.value?.approvedTasks || [];
  if (!adjustModal.value.selectedTaskKey) return null;
  return (
    list.find((t) => `${t.entityType}:${t.entityId}` === adjustModal.value.selectedTaskKey) || null
  );
});

const selectedReversibleEntry = computed<ReversibleEntryOption | null>(() => {
  const list = adjustContext.value?.reversibleEntries || [];
  if (!adjustModal.value.targetLedgerEntryId) return null;
  return list.find((e) => e.entryId === adjustModal.value.targetLedgerEntryId) || null;
});

const effectiveLedProjects = computed(() => {
  if (adjustContext.value) {
    return adjustContext.value.ledProjects || [];
  }
  const empProjects = selectedAdjustableEmployee.value?.eligibleProjectCodes;
  if (Array.isArray(empProjects) && empProjects.length > 0 && !recap.value.capabilities.isDirector) {
    return (recap.value.ledProjects || []).filter((p) => empProjects.includes(p.projectCode));
  }
  return recap.value.ledProjects || [];
});

const activeSingleBonusLimit = computed<number | null>(() => {
  const mode = adjustModal.value.adjustmentMode;
  if (mode === 'PROJECT_CONTRIBUTION') {
    return adjustContext.value
      ? adjustContext.value.pmMaxSingleBonus
      : recap.value.capabilities.maxProjectLimit || 20;
  }
  return adjustContext.value
    ? adjustContext.value.roleMaxSingleBonus
    : recap.value.capabilities.maxManualLimit;
});

const positiveScaleOptions = computed<number[]>(() => {
  const limit = activeSingleBonusLimit.value;
  const maxChoice = limit === null ? 30 : Math.min(30, limit);
  const opts: number[] = [];
  for (let v = 5; v <= maxChoice; v += 5) {
    opts.push(v);
  }
  return opts;
});

const qualityScaleOptions = computed<number[]>(() => {
  if (adjustModal.value.qualityDirection === 'ADD') {
    return [5, 10, 15];
  }
  const maxDeduct = Math.floor((selectedTaskOption.value?.totalEarnedPointsForTask || 0) / 5) * 5;
  const opts: number[] = [];
  for (let v = 5; v <= Math.min(30, maxDeduct); v += 5) {
    opts.push(-v);
  }
  return opts;
});

const estimatedRevisionPreview = computed<{
  beforeLabel: string;
  afterLabel: string;
  delta: number;
} | null>(() => {
  const task = selectedTaskOption.value;
  if (!task || !adjustContext.value) return null;
  const baseMap = adjustContext.value.basePoints || { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 };
  const oldBase = Number(baseMap[task.currentWeight] || 10);
  const newBase = Number(baseMap[adjustModal.value.revisedWeight] || oldBase);
  let delta = newBase - oldBase;
  if (task.priorityLevel === 'HIGH' && task.outcome === 'COMPLETED') {
    const oldPrio =
      task.currentWeight === 'HIGH' || task.currentWeight === 'VERY_HIGH'
        ? adjustContext.value.priorityBonusHighVeryHigh
        : adjustContext.value.priorityBonusLowMedium;
    const newPrio =
      adjustModal.value.revisedWeight === 'HIGH' || adjustModal.value.revisedWeight === 'VERY_HIGH'
        ? adjustContext.value.priorityBonusHighVeryHigh
        : adjustContext.value.priorityBonusLowMedium;
    delta += newPrio - oldPrio;
  }
  if (task.hasTimeBonusClaim && adjustModal.value.timeBonusDecision !== 'KEEP') {
    const bonusPts =
      task.timeBonusType === 'HOLIDAY'
        ? adjustContext.value.holidayWorkBonusPoints
        : adjustContext.value.overtimeBonusPoints;
    const wasApproved = task.timeBonusApprovalStatus === 'APPROVED';
    if (adjustModal.value.timeBonusDecision === 'REJECT' && wasApproved) {
      delta -= bonusPts;
    } else if (adjustModal.value.timeBonusDecision === 'APPROVE' && !wasApproved) {
      delta += bonusPts;
    }
  }
  return {
    beforeLabel: `${WEIGHT_LABELS[task.currentWeight]} (total diterima: +${task.totalEarnedPointsForTask} poin)`,
    afterLabel: WEIGHT_LABELS[adjustModal.value.revisedWeight],
    delta,
  };
});

const isBonusModeBlockedByClosedPeriod = computed(() => {
  const mode = adjustModal.value.adjustmentMode;
  return (
    Boolean(adjustContext.value?.isPeriodClosed) &&
    (mode === 'PERFORMANCE_SCALE_BONUS' ||
      mode === 'PROJECT_CONTRIBUTION' ||
      mode === 'BLOCKER_IMPACT_COMPENSATION')
  );
});

const activeAdjustmentLimitHint = computed<string>(() => {
  const mode = adjustModal.value.adjustmentMode;
  if (mode === 'PROJECT_CONTRIBUTION') {
    const limit = activeSingleBonusLimit.value;
    if (limit === null) {
      return 'Wewenang Direktur: dapat menentukan skala kelipatan 5 tanpa batas tunggal.';
    }
    return `Apresiasi Proyek PM: batas maksimal +${limit} poin per pemberian (skala kelipatan 5).`;
  }
  const limit = activeSingleBonusLimit.value;
  if (limit === null || limit === undefined) {
    return 'Wewenang Direktur: lintas divisi, dapat memberikan skala kelipatan 5 melebihi +30 poin.';
  }
  return `Batas wewenang Anda: maks. +${limit} poin per pemberian (skala baku kelipatan 5).`;
});

function syncDefaultsFromContext(ctx: AdjustmentContextResponse | null) {
  if (!ctx) return;
  if (
    ctx.allowedModes.length > 0 &&
    !ctx.allowedModes.includes(adjustModal.value.adjustmentMode)
  ) {
    adjustModal.value.adjustmentMode = ctx.allowedModes.includes('PERFORMANCE_SCALE_BONUS')
      ? 'PERFORMANCE_SCALE_BONUS'
      : ctx.allowedModes[0];
  }
  const firstTask = ctx.approvedTasks[0];
  adjustModal.value.selectedTaskKey = firstTask
    ? `${firstTask.entityType}:${firstTask.entityId}`
    : '';
  if (firstTask) {
    adjustModal.value.revisedWeight = firstTask.currentWeight;
  }
  adjustModal.value.timeBonusDecision = 'KEEP';
  const firstAvailBlocker = ctx.hinderingBlockers.find((b) => !b.alreadyCompensated);
  adjustModal.value.blockerId = firstAvailBlocker?.blockerId || '';
  adjustModal.value.targetLedgerEntryId = ctx.reversibleEntries[0]?.entryId || '';
  if (ctx.ledProjects.length > 0) {
    const stillValid = ctx.ledProjects.some(
      (p) => p.projectCode === adjustModal.value.projectCode,
    );
    if (!stillValid) {
      adjustModal.value.projectCode = ctx.ledProjects[0].projectCode;
    }
  } else if (adjustModal.value.adjustmentMode === 'PROJECT_CONTRIBUTION') {
    adjustModal.value.projectCode = '';
  }
}

async function loadAdjustmentContext(userId: string) {
  if (!userId) {
    adjustContext.value = null;
    return;
  }
  loadingAdjustContext.value = true;
  try {
    const qs = new URLSearchParams({
      targetUserId: userId,
      periodMonth: selectedMonth.value,
    });
    const res = await apiClient<AdjustmentContextResponse>(
      `/points/team-recap/adjustment-context?${qs.toString()}`,
    );
    if (res?.data && Array.isArray(res.data.allowedModes)) {
      adjustContext.value = res.data;
      syncDefaultsFromContext(res.data);
    } else {
      adjustContext.value = null;
    }
  } catch (err: any) {
    adjustContext.value = null;
    showToast(err?.message || 'Gagal memuat daftar objek penyesuaian poin karyawan.', true);
  } finally {
    loadingAdjustContext.value = false;
  }
}

watch(
  () => adjustModal.value.targetUserId,
  (newUid) => {
    if (adjustModal.value.open && newUid) {
      void loadAdjustmentContext(newUid);
    }
  },
);

watch(
  () => adjustModal.value.selectedTaskKey,
  () => {
    if (selectedTaskOption.value) {
      adjustModal.value.revisedWeight = selectedTaskOption.value.currentWeight;
      adjustModal.value.timeBonusDecision = 'KEEP';
    }
  },
);

watch(
  () => adjustModal.value.qualityDirection,
  (dir) => {
    if (adjustModal.value.adjustmentMode === 'TASK_QUALITY_ADJUSTMENT') {
      adjustModal.value.pointsDelta = dir === 'ADD' ? 5 : -5;
    }
  },
);

function selectAdjustmentMode(mode: PointAdjustmentMode) {
  adjustModal.value.adjustmentMode = mode;
  if (mode === 'TASK_QUALITY_ADJUSTMENT') {
    adjustModal.value.qualityDirection = 'ADD';
    adjustModal.value.pointsDelta = 5;
  } else if (
    mode === 'PERFORMANCE_SCALE_BONUS' ||
    mode === 'PROJECT_CONTRIBUTION' ||
    mode === 'BLOCKER_IMPACT_COMPENSATION'
  ) {
    adjustModal.value.pointsDelta = 10;
  }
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

async function openAdjustmentModal(targetUserId?: string) {
  const uid = targetUserId || adjustableEmployees.value[0]?.userId || '';
  const targetEmp = adjustableEmployees.value.find((e) => e.userId === uid) || null;
  const defaultMode: PointAdjustmentMode = recap.value.capabilities.canHrgaReversal
    ? 'REVERSAL_WRONG_ENTRY'
    : targetEmp?.isProjectScopedOnly ||
        (!recap.value.capabilities.canManualAdjust && recap.value.capabilities.canProjectAdjust)
      ? 'PROJECT_CONTRIBUTION'
      : 'PERFORMANCE_SCALE_BONUS';

  const initialProjectCode =
    targetEmp?.eligibleProjectCodes && targetEmp.eligibleProjectCodes.length > 0
      ? targetEmp.eligibleProjectCodes[0]
      : recap.value.ledProjects[0]?.projectCode || '';

  adjustContext.value = null;
  adjustModal.value = {
    open: true,
    targetUserId: uid,
    adjustmentMode: defaultMode,
    workDate: getDefaultWorkDateForPeriod(selectedMonth.value),
    selectedTaskKey: '',
    revisedWeight: 'MEDIUM',
    timeBonusDecision: 'KEEP',
    qualityDirection: 'ADD',
    pointsDelta: 10,
    projectCode: initialProjectCode,
    blockerId: '',
    targetLedgerEntryId: '',
    reasonNote: '',
  };
  if (uid) {
    await loadAdjustmentContext(uid);
  }
}

async function submitManualAdjustment() {
  const m = adjustModal.value;
  if (!m.targetUserId) {
    showToast('Pilih karyawan terlebih dahulu.', true);
    return;
  }
  if (m.reasonNote.trim().length < 15) {
    showToast('Catatan alasan penyesuaian wajib diisi minimal 15 karakter.', true);
    return;
  }

  const payload: Record<string, any> = {
    targetUserId: m.targetUserId,
    adjustmentMode: m.adjustmentMode,
    workDate: m.workDate,
    reasonNote: m.reasonNote.trim(),
  };

  if (m.adjustmentMode === 'TASK_WEIGHT_OR_CLAIM_REVISION') {
    if (!selectedTaskOption.value) {
      showToast('Pilih 1 tugas nyata yang akan direvisi terlebih dahulu.', true);
      return;
    }
    const weightChanged = m.revisedWeight !== selectedTaskOption.value.currentWeight;
    const timeChanged =
      selectedTaskOption.value.hasTimeBonusClaim && m.timeBonusDecision !== 'KEEP';
    if (!weightChanged && !timeChanged) {
      showToast('Ubah bobot baru atau keputusan klaim waktu sebelum menyimpan revisi.', true);
      return;
    }
    payload.sourceEntityType = selectedTaskOption.value.entityType;
    payload.sourceEntityId = selectedTaskOption.value.entityId;
    payload.workDate = selectedTaskOption.value.workDate;
    if (weightChanged) payload.revisedWeight = m.revisedWeight;
    if (timeChanged) payload.timeBonusDecision = m.timeBonusDecision;
  } else if (m.adjustmentMode === 'TASK_QUALITY_ADJUSTMENT') {
    if (!selectedTaskOption.value) {
      showToast('Pilih 1 tugas nyata yang akan disesuaikan kualitasnya.', true);
      return;
    }
    if (!m.pointsDelta || m.pointsDelta === 0 || m.pointsDelta % 5 !== 0) {
      showToast('Pilih nilai skala penyesuaian kualitas (kelipatan 5, bukan 0).', true);
      return;
    }
    payload.sourceEntityType = selectedTaskOption.value.entityType;
    payload.sourceEntityId = selectedTaskOption.value.entityId;
    payload.workDate = selectedTaskOption.value.workDate;
    payload.pointsDelta = Number(m.pointsDelta);
  } else if (m.adjustmentMode === 'PERFORMANCE_SCALE_BONUS') {
    if (!m.pointsDelta || m.pointsDelta <= 0 || m.pointsDelta % 5 !== 0) {
      showToast('Pilih nilai skala penambahan poin (positif, kelipatan 5).', true);
      return;
    }
    payload.pointsDelta = Number(m.pointsDelta);
    if (m.projectCode.trim()) payload.projectCode = m.projectCode.trim();
  } else if (m.adjustmentMode === 'PROJECT_CONTRIBUTION') {
    if (!m.projectCode.trim()) {
      showToast('Pilih proyek aktif yang Anda pimpin terlebih dahulu.', true);
      return;
    }
    if (!m.pointsDelta || m.pointsDelta <= 0 || m.pointsDelta % 5 !== 0) {
      showToast('Pilih nilai skala apresiasi proyek (positif, kelipatan 5).', true);
      return;
    }
    payload.projectCode = m.projectCode.trim();
    payload.pointsDelta = Number(m.pointsDelta);
  } else if (m.adjustmentMode === 'BLOCKER_IMPACT_COMPENSATION') {
    if (!m.blockerId.trim()) {
      showToast('Pilih 1 tiket Blocker nyata yang menahan pekerjaan karyawan bulan ini.', true);
      return;
    }
    if (!m.pointsDelta || m.pointsDelta <= 0 || m.pointsDelta % 5 !== 0) {
      showToast('Pilih nilai skala kompensasi Blocker (positif, kelipatan 5).', true);
      return;
    }
    payload.blockerId = m.blockerId.trim();
    payload.pointsDelta = Number(m.pointsDelta);
  } else if (m.adjustmentMode === 'REVERSAL_WRONG_ENTRY') {
    if (!m.targetLedgerEntryId.trim()) {
      showToast('Pilih 1 catatan poin nyata yang akan dibatalkan.', true);
      return;
    }
    payload.targetLedgerEntryId = m.targetLedgerEntryId.trim();
  }

  submitting.value = true;
  try {
    const res = await apiClient<{ message?: string }>('/points/team-recap/adjustments', {
      method: 'POST',
      body: JSON.stringify(payload),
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
            <span>Sesuaikan Poin Karyawan</span>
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
          v-if="!isPureProjectScopedRecap && !isProjectManagerEmptyState"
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
              {{ pendingBannerMeta.title }}
            </div>
            <div class="cwb-desc">
              {{ pendingBannerMeta.description }}
            </div>
          </div>
        </div>
        <AccessLink
          v-if="pendingBannerMeta.actionTo"
          :to="pendingBannerMeta.actionTo"
          class="btn btn-secondary btn-sm"
          data-testid="pending-closing-action-link"
        >
          {{ pendingBannerMeta.actionLabel }}
        </AccessLink>
      </section>

      <!-- Ringkasan Kategori & Distribusi Beban Kerja (Non-Peringkat) -->
      <section v-if="isPureProjectScopedRecap" class="summary-grid" data-testid="recap-summary-grid">
        <div class="sum-card">
          <span class="sum-label">Kontributor Proyek</span>
          <strong class="sum-val">{{ recap.summary.totalEmployees }}</strong>
          <span class="sum-sub">Urut alfabetis divisi &amp; nama</span>
        </div>
        <div class="sum-card">
          <span class="sum-label">Total Tugas &amp; Poin Proyek</span>
          <strong class="sum-val text-green">+{{ totalProjectPointsSum }} poin</strong>
          <span class="sum-sub">
            Dari {{ totalProjectTasksCount }} tugas tercatat pada proyek Anda
          </span>
        </div>
        <div class="sum-card">
          <span class="sum-label">Komposisi Beban Tugas Proyek</span>
          <div class="weight-chips">
            <span class="wchip w-low">Low {{ recap.summary.totalWeightDistribution.LOW }}</span>
            <span class="wchip w-med">Medium {{ recap.summary.totalWeightDistribution.MEDIUM }}</span>
            <span class="wchip w-high">High {{ recap.summary.totalWeightDistribution.HIGH }}</span>
            <span class="wchip w-vh">Very High {{ recap.summary.totalWeightDistribution.VERY_HIGH }}</span>
          </div>
          <span class="sum-sub">Seluruh tugas proyek selesai &amp; sebagian</span>
        </div>
      </section>

      <section v-else class="summary-grid" data-testid="recap-summary-grid">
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

        <div v-else-if="recap.rows.length === 0" class="empty-box" data-testid="team-recap-empty-state">
          <CheckCircle2 :size="24" class="text-green" />
          <template v-if="isProjectManagerEmptyState">
            <p class="empty-title">
              Belum ada anggota proyek yang memiliki tugas tercatat pada proyek yang Anda pimpin di bulan {{ recap.periodMonth }}.
            </p>
            <p class="empty-sub">
              Karyawan akan otomatis tampil di daftar ini setelah mencatat Komitmen Pagi, Pekerjaan Tambahan, atau Laporan Lembur dengan kode proyek Anda ({{ recap.ledProjects.map((p) => p.projectCode).join(', ') }}).
            </p>
          </template>
          <p v-else>Tidak ada data karyawan yang sesuai dengan filter saat ini.</p>
        </div>

        <!-- Tabel 6 Kolom Bersih Khusus Tampilan PM Proyek -->
        <div v-else-if="isPureProjectScopedRecap" class="table-scroll">
          <table class="recap-table" data-testid="team-recap-table">
            <thead>
              <tr>
                <th>Karyawan &amp; Jabatan</th>
                <th>Divisi</th>
                <th>Proyek &amp; Jumlah Tugas</th>
                <th class="num">Poin Proyek (+)</th>
                <th>Komposisi Bobot (Low / Medium / High / Very High)</th>
                <th v-if="canOpenAnyAdjustment" class="no-print action-cell">Aksi</th>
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
                    <template v-if="(row.blockedWorkdaysCount ?? 0) > 0">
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
                  <div class="project-scope-cat-cell" :data-testid="`project-scope-cat-${row.userId}`">
                    <span class="cat-pill cat-project">
                      Proyek {{ (row.scopedProjectCodes || []).join(', ') }}
                    </span>
                    <span class="project-tasks-sub">
                      {{ row.projectTasksCount || 0 }} tugas proyek
                    </span>
                  </div>
                </td>
                <td class="num text-green fw-bold">+{{ row.grossPositivePoints }}</td>
                <td>
                  <div class="weight-chips">
                    <span class="wchip w-low" title="Low">{{ row.weightDistribution.LOW }}</span>
                    <span class="wchip w-med" title="Medium">{{ row.weightDistribution.MEDIUM }}</span>
                    <span class="wchip w-high" title="High">{{ row.weightDistribution.HIGH }}</span>
                    <span class="wchip w-vh" title="Very High">{{ row.weightDistribution.VERY_HIGH }}</span>
                  </div>
                </td>
                <td v-if="canOpenAnyAdjustment" class="no-print action-cell">
                  <button
                    v-if="row.canAdjustThisUser"
                    type="button"
                    class="btn btn-secondary btn-xs"
                    :data-testid="`row-adjust-btn-${row.userId}`"
                    @click="openAdjustmentModal(row.userId)"
                  >
                    Sesuaikan Poin
                  </button>
                  <span v-else class="text-muted">-</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Tabel Penuh untuk Atasan Struktural / HRGA / Direktur (atau Campuran) -->
        <div v-else class="table-scroll">
          <table class="recap-table" data-testid="team-recap-table">
            <thead>
              <tr>
                <th>Karyawan &amp; Jabatan</th>
                <th>Divisi</th>
                <th>Target &amp; Hari Aktif</th>
                <th class="num">Poin (+)</th>
                <th class="num">Pengurangan (-)</th>
                <th class="num">Skor Bersih (%)</th>
                <th>Kategori Rapor</th>
                <th>Komposisi Bobot (Low / Medium / High / Very High)</th>
                <th v-if="canOpenAnyAdjustment" class="no-print action-cell">Aksi</th>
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
                    <template v-if="(row.blockedWorkdaysCount ?? 0) > 0">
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
                  <span v-if="row.isProjectScopedOnly" class="text-muted">—</span>
                  <template v-else>
                    <div class="target-main">
                      {{ row.isExempt ? 'Dikecualikan' : `${row.monthlyTargetPoints} poin` }}
                    </div>
                    <div class="target-sub">
                      {{ row.activeWorkdays }} hari aktif · {{ row.targetTierSummary }}
                    </div>
                  </template>
                </td>
                <td class="num text-green fw-bold">+{{ row.grossPositivePoints }}</td>
                <td
                  class="num"
                  :class="
                    !row.isProjectScopedOnly && row.totalPenaltyPoints > 0
                      ? 'text-red fw-bold'
                      : 'text-muted'
                  "
                >
                  {{
                    row.isProjectScopedOnly
                      ? '—'
                      : row.totalPenaltyPoints > 0
                        ? `-${row.totalPenaltyPoints}`
                        : '0'
                  }}
                </td>
                <td class="num">
                  <div class="net-val">{{ row.netPoints }}</div>
                  <div class="pct-sub">
                    {{
                      row.isProjectScopedOnly
                        ? 'Poin proyek'
                        : row.isExempt
                          ? 'Dikecualikan'
                          : `${row.achievementPercent}%`
                    }}
                  </div>
                </td>
                <td>
                  <div v-if="row.isProjectScopedOnly" class="project-scope-cat-cell" :data-testid="`project-scope-cat-${row.userId}`">
                    <span class="cat-pill cat-project">
                      Hanya poin proyek {{ (row.scopedProjectCodes || []).join(', ') }}
                    </span>
                    <span class="project-tasks-sub">
                      {{ row.projectTasksCount || 0 }} tugas proyek
                    </span>
                  </div>
                  <span v-else class="cat-pill" :class="getCategoryClass(row.performanceCategory)">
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
                <td v-if="canOpenAnyAdjustment" class="no-print action-cell">
                  <button
                    v-if="row.canAdjustThisUser"
                    type="button"
                    class="btn btn-secondary btn-xs"
                    :data-testid="`row-adjust-btn-${row.userId}`"
                    @click="openAdjustmentModal(row.userId)"
                  >
                    Sesuaikan Poin
                  </button>
                  <span v-else class="text-muted">-</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- MODAL PENYESUAIAN POIN TERIKAT OBJEK NYATA (4 LANGKAH — BUTIR 2.14) -->
    <div
      v-if="adjustModal.open"
      class="modal-backdrop no-print"
      @click.self="adjustModal.open = false"
    >
      <div class="modal-card modal-card-wide" role="dialog" aria-modal="true" data-testid="manual-adjust-modal">
        <div class="modal-head">
          <div>
            <h3>Sesuaikan Poin Karyawan</h3>
            <p class="modal-sub">
              Setiap penyesuaian wajib terikat pada objek nyata (tugas, proyek aktif, tiket Blocker, atau catatan poin) dan tercatat permanen.
            </p>
          </div>
          <button type="button" class="icon-close" @click="adjustModal.open = false">
            <X :size="18" />
          </button>
        </div>

        <div class="modal-body modal-body-scroll">
          <!-- LANGKAH 1: KARYAWAN & TUJUAN PENYESUAIAN -->
          <div class="step-block">
            <div class="step-title">Langkah 1 — Pilih Karyawan &amp; Tujuan Penyesuaian</div>
            <label class="form-label" for="adj-user-select">Karyawan</label>
            <select id="adj-user-select" v-model="adjustModal.targetUserId" class="form-input">
              <option v-for="emp in modalSelectableEmployees" :key="emp.userId" :value="emp.userId">
                {{ emp.fullName }} ({{ emp.divisionLabel }} — {{ emp.jobTitle }}<template v-if="emp.isProjectScopedOnly && emp.eligibleProjectCodes?.length"> · Proyek: {{ emp.eligibleProjectCodes.join(', ') }}</template>)
              </option>
            </select>

            <div v-if="loadingAdjustContext" class="ctx-loading-note">
              Memuat daftar tugas, tiket Blocker, dan catatan poin bulan {{ selectedMonth }}...
            </div>

            <div class="mode-grid" data-testid="adj-mode-grid">
              <button
                v-for="mode in availableModesInModal"
                :key="mode"
                type="button"
                class="mode-option-card"
                :class="{ active: adjustModal.adjustmentMode === mode }"
                :data-testid="`adj-mode-${mode}`"
                @click="selectAdjustmentMode(mode)"
              >
                <div class="moc-top">
                  <strong>{{ MODE_METADATA[mode].title }}</strong>
                  <span class="moc-badge">{{ MODE_METADATA[mode].badge }}</span>
                </div>
                <span class="moc-sub">{{ MODE_METADATA[mode].subtitle }}</span>
              </button>
            </div>

            <div
              v-if="isBonusModeBlockedByClosedPeriod"
              class="close-blocker-box"
              data-testid="adj-closed-period-warning"
            >
              <AlertTriangle :size="16" />
              <span>
                Periode {{ selectedMonth }} sudah Tutup Buku. Penambahan poin skala performa, kontribusi proyek, atau kompensasi Blocker tidak dapat ditambahkan mundur ke bulan terkunci.
              </span>
            </div>
          </div>

          <!-- LANGKAH 2: PILIH OBJEK NYATA -->
          <div class="step-block">
            <div class="step-title">Langkah 2 — Pilih Objek Nyata yang Menjadi Dasar</div>

            <!-- 1A / 1B: PILIH TUGAS YANG SUDAH DISETUJUI -->
            <template
              v-if="
                adjustModal.adjustmentMode === 'TASK_WEIGHT_OR_CLAIM_REVISION' ||
                adjustModal.adjustmentMode === 'TASK_QUALITY_ADJUSTMENT'
              "
            >
              <label class="form-label" for="adj-task-select">
                Tugas yang Sudah Diperiksa pada Bulan {{ selectedMonth }}
              </label>
              <select
                v-if="(adjustContext?.approvedTasks?.length || 0) > 0"
                id="adj-task-select"
                v-model="adjustModal.selectedTaskKey"
                class="form-input"
                data-testid="adj-task-select"
              >
                <option
                  v-for="t in adjustContext?.approvedTasks || []"
                  :key="`${t.entityType}:${t.entityId}`"
                  :value="`${t.entityType}:${t.entityId}`"
                >
                  [{{ t.workDate }}] {{ t.title }} — {{ WEIGHT_LABELS[t.currentWeight] }} · Poin diterima: +{{ t.totalEarnedPointsForTask }}
                </option>
              </select>
              <p v-else class="field-hint">
                Belum ada tugas yang sudah selesai diperiksa pada bulan {{ selectedMonth }} untuk karyawan ini.
              </p>
            </template>

            <!-- 2A / 2B: PROYEK AKTIF & TANGGAL KEJADIAN -->
            <template
              v-else-if="
                adjustModal.adjustmentMode === 'PERFORMANCE_SCALE_BONUS' ||
                adjustModal.adjustmentMode === 'PROJECT_CONTRIBUTION'
              "
            >
              <div class="two-col">
                <div>
                  <label class="form-label" for="adj-project-select">
                    {{
                      adjustModal.adjustmentMode === 'PROJECT_CONTRIBUTION'
                        ? 'Proyek Aktif (Wajib)'
                        : 'Tautkan Proyek Aktif (Opsional)'
                    }}
                  </label>
                  <select
                    v-if="effectiveLedProjects.length > 0"
                    id="adj-project-select"
                    v-model="adjustModal.projectCode"
                    class="form-input"
                  >
                    <option
                      v-if="adjustModal.adjustmentMode === 'PERFORMANCE_SCALE_BONUS'"
                      value=""
                    >
                      (Tanpa proyek — evaluasi kinerja umum)
                    </option>
                    <option
                      v-for="p in effectiveLedProjects"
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
                <div>
                  <label class="form-label" for="adj-date-input">Tanggal Kejadian</label>
                  <input
                    id="adj-date-input"
                    v-model="adjustModal.workDate"
                    type="date"
                    :max="getTodayJakarta()"
                    class="form-input"
                  />
                </div>
              </div>
            </template>

            <!-- 3: PILIH TIKET BLOCKER PENGHAMBAT -->
            <template v-else-if="adjustModal.adjustmentMode === 'BLOCKER_IMPACT_COMPENSATION'">
              <div class="two-col">
                <div>
                  <label class="form-label" for="adj-blocker-select">
                    Tiket Blocker Penghambat Bulan {{ selectedMonth }}
                  </label>
                  <select
                    v-if="(adjustContext?.hinderingBlockers?.length || 0) > 0"
                    id="adj-blocker-select"
                    v-model="adjustModal.blockerId"
                    class="form-input"
                    data-testid="adj-blocker-select"
                  >
                    <option
                      v-for="b in adjustContext?.hinderingBlockers || []"
                      :key="b.blockerId"
                      :value="b.blockerId"
                      :disabled="b.alreadyCompensated"
                    >
                      {{ b.blockerCode }} — {{ b.title }} ({{ b.impactedTasksCount }} tugas terdampak){{ b.alreadyCompensated ? ' · Sudah dikompensasi bulan ini' : '' }}
                    </option>
                  </select>
                  <p v-else class="field-hint">
                    Tidak ada tiket Blocker penghambat yang tercatat pada tugas karyawan ini di bulan {{ selectedMonth }}.
                  </p>
                </div>
                <div>
                  <label class="form-label" for="adj-date-input">Tanggal Kejadian</label>
                  <input
                    id="adj-date-input"
                    v-model="adjustModal.workDate"
                    type="date"
                    :max="getTodayJakarta()"
                    class="form-input"
                  />
                </div>
              </div>
            </template>

            <!-- 4: PILIH CATATAN POIN YANG AKAN DIBATALKAN -->
            <template v-else-if="adjustModal.adjustmentMode === 'REVERSAL_WRONG_ENTRY'">
              <label class="form-label" for="adj-entry-select">
                Pilih Catatan Poin yang Keliru (Bulan {{ selectedMonth }})
              </label>
              <select
                v-if="(adjustContext?.reversibleEntries?.length || 0) > 0"
                id="adj-entry-select"
                v-model="adjustModal.targetLedgerEntryId"
                class="form-input"
                data-testid="adj-entry-select"
              >
                <option
                  v-for="e in adjustContext?.reversibleEntries || []"
                  :key="e.entryId"
                  :value="e.entryId"
                >
                  [{{ e.workDate }}] {{ e.pointsDelta > 0 ? `+${e.pointsDelta}` : e.pointsDelta }} poin — {{ SOURCE_TYPE_SHORT_LABELS[e.sourceType] || e.sourceType }} ({{ e.reasonNote.slice(0, 60) }})
                </option>
              </select>
              <p v-else class="field-hint">
                Tidak ada catatan poin yang dapat dibatalkan pada bulan {{ selectedMonth }}.
              </p>
            </template>
          </div>

          <!-- LANGKAH 3: TENTUKAN PERUBAHAN / SKALA NILAI BAKU -->
          <div class="step-block">
            <div class="step-title">Langkah 3 — Tentukan Perubahan / Skala Nilai</div>

            <!-- 1A: REVISI BOBOT / KLAIM WAKTU -->
            <template v-if="adjustModal.adjustmentMode === 'TASK_WEIGHT_OR_CLAIM_REVISION'">
              <div class="two-col">
                <div>
                  <label class="form-label" for="adj-revised-weight">Bobot Baru</label>
                  <select id="adj-revised-weight" v-model="adjustModal.revisedWeight" class="form-input">
                    <option value="LOW">Low (+{{ adjustContext?.basePoints?.LOW ?? 5 }} poin)</option>
                    <option value="MEDIUM">Medium (+{{ adjustContext?.basePoints?.MEDIUM ?? 10 }} poin)</option>
                    <option value="HIGH">High (+{{ adjustContext?.basePoints?.HIGH ?? 20 }} poin)</option>
                    <option value="VERY_HIGH">Very High (+{{ adjustContext?.basePoints?.VERY_HIGH ?? 30 }} poin)</option>
                  </select>
                </div>
                <div v-if="selectedTaskOption?.hasTimeBonusClaim">
                  <label class="form-label" for="adj-time-decision">
                    Status Klaim {{ selectedTaskOption.timeBonusType === 'HOLIDAY' ? 'Tanggal Merah' : 'Lembur' }}
                  </label>
                  <select id="adj-time-decision" v-model="adjustModal.timeBonusDecision" class="form-input">
                    <option value="KEEP">Pertahankan status saat ini</option>
                    <option value="APPROVE">Setujui klaim (+5 poin)</option>
                    <option value="REJECT">Tolak klaim (0 poin)</option>
                  </select>
                </div>
              </div>
              <div
                v-if="estimatedRevisionPreview"
                class="auto-preview-box"
                data-testid="adj-auto-preview"
              >
                <div>
                  Semula: <strong>{{ estimatedRevisionPreview.beforeLabel }}</strong> → Baru:
                  <strong>{{ estimatedRevisionPreview.afterLabel }}</strong>
                </div>
                <div>
                  Perkiraan selisih otomatis:
                  <strong :class="estimatedRevisionPreview.delta >= 0 ? 'text-green' : 'text-red'">
                    {{ estimatedRevisionPreview.delta >= 0 ? `+${estimatedRevisionPreview.delta}` : estimatedRevisionPreview.delta }} poin
                  </strong>
                  <span v-if="adjustContext?.isPeriodClosed"> (dicatat pada bulan berjalan karena bulan tugas sudah Tutup Buku)</span>
                </div>
              </div>
            </template>

            <!-- 1B: KUALITAS HASIL TUGAS -->
            <template v-else-if="adjustModal.adjustmentMode === 'TASK_QUALITY_ADJUSTMENT'">
              <div class="direction-toggle">
                <button
                  type="button"
                  class="dir-btn"
                  :class="{ active: adjustModal.qualityDirection === 'ADD' }"
                  @click="adjustModal.qualityDirection = 'ADD'"
                >
                  Tambah Kualitas Unggul (+5 s/d +15)
                </button>
                <button
                  type="button"
                  class="dir-btn danger"
                  :class="{ active: adjustModal.qualityDirection === 'DEDUCT' }"
                  @click="adjustModal.qualityDirection = 'DEDUCT'"
                >
                  Kurangi Kualitas / Kerja Ulang (maks. -{{ selectedTaskOption?.totalEarnedPointsForTask ?? 0 }} poin)
                </button>
              </div>
              <div v-if="qualityScaleOptions.length > 0" class="scale-pills">
                <button
                  v-for="val in qualityScaleOptions"
                  :key="val"
                  type="button"
                  class="scale-pill"
                  :class="{ active: adjustModal.pointsDelta === val }"
                  :data-testid="`adj-scale-btn-${val}`"
                  @click="adjustModal.pointsDelta = val"
                >
                  {{ val > 0 ? `+${val}` : val }} poin
                </button>
              </div>
              <p v-else class="field-hint">
                Tugas ini belum memiliki poin sah yang cukup untuk dikurangi (maks. potongan sebesar total poin yang diterima tugas).
              </p>
            </template>

            <!-- 2A / 2B / 3: SKALA BAKU TERKUNCI POSITIF (+) -->
            <template
              v-else-if="
                adjustModal.adjustmentMode === 'PERFORMANCE_SCALE_BONUS' ||
                adjustModal.adjustmentMode === 'PROJECT_CONTRIBUTION' ||
                adjustModal.adjustmentMode === 'BLOCKER_IMPACT_COMPENSATION'
              "
            >
              <div class="scale-pills">
                <button
                  v-for="val in positiveScaleOptions"
                  :key="val"
                  type="button"
                  class="scale-pill"
                  :class="{ active: adjustModal.pointsDelta === val }"
                  :data-testid="`adj-scale-btn-${val}`"
                  @click="adjustModal.pointsDelta = val"
                >
                  +{{ val }} poin
                </button>
              </div>
              <div v-if="activeSingleBonusLimit === null" class="director-custom-row">
                <label class="form-label" for="adj-delta-input">
                  Nilai Khusus Direktur (kelipatan 5, positif +)
                </label>
                <input
                  id="adj-delta-input"
                  v-model.number="adjustModal.pointsDelta"
                  type="number"
                  step="5"
                  min="5"
                  class="form-input"
                />
              </div>
              <p class="field-hint" data-testid="adj-limit-hint">
                {{ activeAdjustmentLimitHint }}
              </p>
              <div
                v-if="adjustContext?.monthlyBonusBudget"
                class="budget-strip"
                data-testid="adj-budget-banner"
              >
                <template v-if="adjustContext.monthlyBonusBudget.cap !== null">
                  Kuota penambahan bulanan Anda untuk karyawan ini: terpakai
                  <strong>+{{ adjustContext.monthlyBonusBudget.usedThisMonth }}</strong> dari
                  <strong>+{{ adjustContext.monthlyBonusBudget.cap }} poin</strong> (sisa
                  <strong>+{{ adjustContext.monthlyBonusBudget.remaining }} poin</strong>).
                </template>
                <template v-else>
                  Wewenang Direktur: tanpa batas akumulasi bulanan.
                </template>
              </div>
            </template>

            <!-- 4: PRATINJAU PEMBALIKAN OTOMATIS 1:1 -->
            <template v-else-if="adjustModal.adjustmentMode === 'REVERSAL_WRONG_ENTRY'">
              <div
                v-if="selectedReversibleEntry"
                class="auto-preview-box"
                data-testid="adj-auto-preview"
              >
                <div>
                  Catatan asal:
                  <strong>{{ selectedReversibleEntry.pointsDelta > 0 ? `+${selectedReversibleEntry.pointsDelta}` : selectedReversibleEntry.pointsDelta }} poin</strong>
                  ({{ SOURCE_TYPE_SHORT_LABELS[selectedReversibleEntry.sourceType] || selectedReversibleEntry.sourceType }})
                </div>
                <div>
                  Nilai pengembalian otomatis (1:1):
                  <strong :class="-selectedReversibleEntry.pointsDelta >= 0 ? 'text-green' : 'text-red'">
                    {{ -selectedReversibleEntry.pointsDelta > 0 ? `+${-selectedReversibleEntry.pointsDelta}` : -selectedReversibleEntry.pointsDelta }} poin
                  </strong>
                  <span v-if="adjustContext?.isPeriodClosed"> (dicatat pada bulan berjalan pasca-Tutup Buku)</span>
                </div>
              </div>
              <p v-else class="field-hint">
                Pilih catatan poin pada Langkah 2 untuk melihat nilai pengembalian otomatis.
              </p>
            </template>
          </div>

          <!-- LANGKAH 4: CATATAN ALASAN PERMANEN -->
          <div class="step-block">
            <div class="step-title">Langkah 4 — Catatan Alasan Permanen</div>
            <label class="form-label" for="adj-note-textarea">
              Penjelasan Konkret (Wajib min. 15 karakter)
            </label>
            <textarea
              id="adj-note-textarea"
              v-model="adjustModal.reasonNote"
              rows="3"
              class="form-textarea"
              placeholder="Jelaskan secara konkret alasan penyesuaian poin ini. Karyawan akan menerima notifikasi otomatis beserta hak klarifikasi 2 hari kerja."
            ></textarea>
          </div>
        </div>

        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" @click="adjustModal.open = false">
            Batal
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="submitting || loadingAdjustContext || isBonusModeBlockedByClosedPeriod"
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

.empty-title {
  margin: 8px 0 4px;
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary, #0E211B);
}

.empty-sub {
  margin: 0 auto;
  max-width: 560px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--color-text-secondary, #5C6E68);
}

.project-scope-cat-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
}

.cat-project {
  background: var(--color-brand-tint, #E6F4EE);
  color: var(--color-brand-primary, #00674D);
}

.project-tasks-sub {
  font-size: 11.5px;
  color: var(--color-text-secondary, #5C6E68);
}

.action-cell {
  width: 1%;
  white-space: nowrap;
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
  white-space: nowrap;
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

.modal-card-wide {
  max-width: 680px;
}

.modal-sub {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
  line-height: 1.4;
}

.modal-body-scroll {
  max-height: 74vh;
  overflow-y: auto;
  gap: 14px;
}

.step-block {
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 10px;
  padding: 12px 14px;
  background: var(--color-canvas, #F7FAF9);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.step-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-brand-primary, #00674D);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.ctx-loading-note {
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
}

.mode-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
}

.mode-option-card {
  text-align: left;
  padding: 10px 11px;
  border-radius: 9px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  background: var(--color-surface, #FFFFFF);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.mode-option-card:hover {
  border-color: var(--color-brand-primary, #00674D);
}

.mode-option-card.active {
  border-color: var(--color-brand-primary, #00674D);
  background: var(--color-brand-tint, #E6F4EE);
}

.moc-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--color-text-primary, #0E211B);
}

.moc-badge {
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 999px;
  background: var(--color-surface-subtle, #EFF5F2);
  color: var(--color-brand-primary, #00674D);
  white-space: nowrap;
}

.moc-sub {
  font-size: 11.5px;
  color: var(--color-text-secondary, #5C6E68);
  line-height: 1.35;
}

.scale-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.scale-pill {
  padding: 7px 13px;
  border-radius: 8px;
  border: 1px solid var(--color-border-strong, #A9C7BC);
  background: var(--color-surface, #FFFFFF);
  color: var(--color-text-primary, #0E211B);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.scale-pill.active {
  background: var(--color-brand-primary, #00674D);
  border-color: var(--color-brand-primary, #00674D);
  color: #FFFFFF;
}

.direction-toggle {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.dir-btn {
  flex: 1;
  min-width: 190px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  background: var(--color-surface, #FFFFFF);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--color-text-primary, #0E211B);
  cursor: pointer;
}

.dir-btn.active {
  border-color: var(--color-brand-primary, #00674D);
  background: var(--color-brand-tint, #E6F4EE);
  color: var(--color-brand-primary, #00674D);
}

.dir-btn.danger.active {
  border-color: var(--color-status-red-border, #FCA5A5);
  background: var(--color-status-red-bg, #FEE2E2);
  color: var(--color-status-red-fg, #991B1B);
}

.auto-preview-box {
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-strong, #A9C7BC);
  font-size: 12.5px;
  color: var(--color-text-primary, #0E211B);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.budget-strip {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
}

.director-custom-row {
  margin-top: 4px;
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
  .two-col,
  .mode-grid {
    grid-template-columns: 1fr;
  }
}
</style>
