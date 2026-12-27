<script setup lang="ts">
import ToastPopup from '../../components/ToastPopup.vue';
import TopBar from '../../components/TopBar.vue';
import AccessLink from '../../components/AccessLink.vue';
import EvidenceUploader from '../../components/EvidenceUploader.vue';
import EvidenceBeforeAfterCard from '../../components/EvidenceBeforeAfterCard.vue';
import type { WorkEvidenceItem } from '../../utils/evidenceUrl';
import {
  DEFAULT_POINT_SYSTEM_SUMMARY,
  getWorkWeightBadgeClass,
  getWorkWeightBasePoints,
  getWorkWeightLabel,
  normalizePriorityLevel,
  normalizeWorkWeight,
  type PointSystemSummary,
  type TaskPriorityKey,
  type WorkWeightKey,
} from '../../utils/workWeight';
import { useAuthStore } from '../../stores/auth';
import {
  formatHinderingBlockerOptionLabel,
  sortHinderingBlockers,
} from '../../utils/blockerOptionLabels';
import { ref, computed, onMounted, watch } from 'vue';
import { apiClient } from '../../api/client';
import { formatTimeWib, formatDateSpanWib, formatDateWib, formatWeekdayDateWib } from '../../utils/dateTime';
import { formatRiskCode } from '../../utils/riskLabels';
import {
  formatCarryOverBadgeLabel,
  formatCarryOverReminder,
  isRecurringCarryOver,
} from '../../utils/carryOver';
import {
  CheckCircle2,
  AlertCircle,
  Lock,
  AlertTriangle,
  CalendarCheck,
  Info,
  Save,
} from 'lucide-vue-next';

interface ActiveLeave {
  id: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
}

interface ActiveExemption {
  id: string;
  exemptionCategory: string;
  officialReferenceNumber?: string | null;
  startDate: string;
  endDate?: string | null;
  isPermanent?: boolean;
  reason: string;
}

interface ActiveBlockerSummary {
  id: string;
  code: string;
  description: string;
  severity: string;
  type?: string;
  status: string;
  raisedByUserId?: string | null;
  assignedOwnerId?: string | null;
  isReporter?: boolean;
  isAssignedOwner?: boolean;
}

interface CommitmentOutcomeItem {
  id: string;
  sequenceNo: number;
  taskText: string;
  initialRisk: string;
  resolvingBlockerId: string;
  hinderedByBlockerId: string;
  carryOverDaysCount: number;
  weight: WorkWeightKey;
  approvedWeight?: WorkWeightKey | null;
  weightApprovalStatus?: string;
  priorityLevel: TaskPriorityKey;
  isOvertimeClaim: boolean;
  overtimeNote: string;
  overtimeApprovalStatus?: string | null;
  isHolidayWorkClaim: boolean;
  holidayWorkNote: string;
  holidayApprovalStatus?: string | null;
  outcome: 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'NOT_COMPLETED' | 'CANCELLED';
  outcomeReason: string;
  continuation: 'CONTINUE' | 'DO_NOT_CONTINUE';
  continuationReason: string;
  beforeEvidences: WorkEvidenceItem[];
  afterEvidences: WorkEvidenceItem[];
  afterFiles: WorkEvidenceItem[];
  afterLinks: string[];
  noBeforeEvidenceDeclared: boolean;
}

interface AdditionalWorkOutcomeItem {
  id: string;
  taskText: string;
  reason: string;
  resolvingBlockerId: string;
  hinderedByBlockerId: string;
  weight: WorkWeightKey;
  approvedWeight?: WorkWeightKey | null;
  weightApprovalStatus?: string;
  priorityLevel: TaskPriorityKey;
  isOvertimeClaim: boolean;
  overtimeNote: string;
  overtimeWorkDate?: string | null;
  overtimeApprovalStatus?: string | null;
  isHolidayWorkClaim: boolean;
  holidayWorkNote: string;
  holidayApprovalStatus?: string | null;
  outcome: 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'NOT_COMPLETED' | 'CANCELLED';
  outcomeReason: string;
  continuation: 'CONTINUE' | 'DO_NOT_CONTINUE';
  continuationReason: string;
  beforeEvidences: WorkEvidenceItem[];
  afterEvidences: WorkEvidenceItem[];
  afterFiles: WorkEvidenceItem[];
  afterLinks: string[];
  noBeforeEvidenceDeclared: boolean;
}

// State
const authStore = useAuthStore();
const loading = ref(false);
const hasLoadedContext = ref(false);
const submitting = ref(false);
const workDate = ref('');
const currentTime = ref('');
const dayCategory = ref<
  'REGULAR_WORKDAY' | 'WEEKEND' | 'HOLIDAY_EXPECTED_WORK' | 'HOLIDAY_OPTIONAL_WORK'
>('REGULAR_WORKDAY');
const holidayName = ref<string | null>(null);
const pointSystem = ref<PointSystemSummary>({ ...DEFAULT_POINT_SYSTEM_SUMMARY });
const recordId = ref<string | null>(null);
const isMorningLocked = ref(false);
const morningTiming = ref<string | null>(null);
const isEodLocked = ref(false);
const isLate = ref(false);
const eodOnTimeCutoff = ref('17:00');
const eodLockCutoff = ref('21:00');
const eodSubmittedAt = ref<string | null>(null);
const activeLeave = ref<ActiveLeave | null>(null);
const activeExemption = ref<ActiveExemption | null>(null);
const myActiveBlockers = ref<ActiveBlockerSummary[]>([]);
const activeBlockers = ref<ActiveBlockerSummary[]>([]);

function isBlockerStillActive(blockerId?: string | null): boolean {
  if (!blockerId) return false;
  return activeBlockers.value.some((b) => b.id === blockerId);
}

function isUserAssignedOwnerOfBlocker(blockerId?: string | null): boolean {
  if (!blockerId) return false;
  const blk = activeBlockers.value.find((b) => b.id === blockerId);
  if (!blk) return false;
  if (typeof (blk as any).isAssignedOwner === 'boolean') {
    return Boolean((blk as any).isAssignedOwner);
  }
  return Boolean(authStore.user?.id && blk.assignedOwnerId === authStore.user.id);
}

function getHinderingBlockerOptionsForItem(resolvingBlockerId?: string | null) {
  const base = sortHinderingBlockers(activeBlockers.value, authStore.user?.id);
  return base.map((blk) => ({
    ...blk,
    label: formatHinderingBlockerOptionLabel(blk, authStore.user?.id),
    disabled: Boolean(resolvingBlockerId && blk.id === resolvingBlockerId),
  }));
}

function formatBlockerCodeBadge(blockerId?: string | null): string {
  if (!blockerId) return '';
  const blk = activeBlockers.value.find((b) => b.id === blockerId);
  return blk ? blk.code : `#BLK-${blockerId.slice(0, 6).toUpperCase()}`;
}

const hasSubmittedEod = computed(() => {
  return eodSubmittedAt.value !== null && eodSubmittedAt.value !== '';
});
const hasRecord = computed(() => Boolean(recordId.value));
const isAutoExempted = computed(() => Boolean(activeLeave.value || activeExemption.value));
const isMorningMissedPostCutoff = computed(
  () => (!hasRecord.value && isMorningLocked.value) || morningTiming.value === 'NO_SUBMISSION',
);
const isBlockedBeforeMorningCutoff = computed(
  () =>
    !hasRecord.value &&
    !isMorningLocked.value &&
    !isAutoExempted.value &&
    !isEodLocked.value &&
    !loading.value,
);
const isFormLocked = computed(() => isEodLocked.value || hasSubmittedEod.value || isAutoExempted.value);

function formatLeaveType(type?: string): string {
  switch (type) {
    case 'ANNUAL':
      return 'Cuti Tahunan';
    case 'SICK':
      return 'Cuti Sakit';
    case 'PERMIT':
      return 'Izin';
    case 'SPECIAL_LEAVE':
      return 'Cuti Khusus';
    case 'MATERNITY':
      return 'Cuti Melahirkan';
    case 'UNPAID':
      return 'Cuti di Luar Tanggungan';
    default:
      return type || 'Cuti Resmi';
  }
}

function formatLeaveDateRange(startStr?: string, endStr?: string | null): string {
  if (startStr && !endStr) {
    const sLabel = formatDateWib(startStr, '');
    return sLabel ? `Mulai ${sLabel} (Permanen)` : 'Permanen';
  }
  return formatDateSpanWib(startStr, endStr, '');
}

function formatTime(isoStr: string | null) {
  return formatTimeWib(isoStr, '');
}

function formatReason(reason: string): string {
  const map: Record<string, string> = {
    NEWLY_ASSIGNED: 'Penugasan Baru Atasan',
    OPERATIONAL_INCIDENT: 'Perbaikan Error / Bug Kritis',
    MISSED_IN_PLANNING: 'Terlewat Catat Pagi',
    MORNING_CUTOFF_MISSED: 'Komitmen Pagi Terlewat',
    PRIORITY_CHANGE: 'Pengalihan Prioritas',
    OTHER: 'Lainnya',
  };
  return map[reason] || reason;
}

function formatOutcomeLabel(outcome: CommitmentOutcomeItem['outcome'] | null | undefined): string {
  switch (outcome) {
    case 'COMPLETED':
      return 'Selesai Penuh';
    case 'PARTIALLY_COMPLETED':
      return 'Selesai Sebagian';
    case 'NOT_COMPLETED':
      return 'Belum Selesai';
    case 'CANCELLED':
      return 'Dibatalkan';
    default:
      return hasSubmittedEod.value ? 'Belum Dievaluasi' : 'Terkunci (Melewati Cut-Off)';
  }
}

function getOutcomeBadgeClass(outcome: CommitmentOutcomeItem['outcome'] | null | undefined): string {
  switch (outcome) {
    case 'COMPLETED':
      return 'badge-active';
    case 'PARTIALLY_COMPLETED':
      return 'badge-warning';
    case 'NOT_COMPLETED':
      return 'badge-danger';
    default:
      return 'badge-neutral';
  }
}

function getSummaryBorderClass(outcome: CommitmentOutcomeItem['outcome'] | null | undefined): string {
  switch (outcome) {
    case 'COMPLETED':
      return 'summary-card-green';
    case 'PARTIALLY_COMPLETED':
      return 'summary-card-amber';
    case 'NOT_COMPLETED':
      return 'summary-card-red';
    default:
      return 'summary-card-neutral';
  }
}

function canContinueIntoOvertime(reason?: string | null): boolean {
  return (
    dayCategory.value === 'REGULAR_WORKDAY' &&
    reason !== 'MISSED_IN_PLANNING' &&
    reason !== 'MORNING_CUTOFF_MISSED'
  );
}

function formatContinuationLabel(
  continuation: CommitmentOutcomeItem['continuation'] | null | undefined,
  reason?: string | null,
): string {
  switch (continuation) {
    case 'CONTINUE':
      return canContinueIntoOvertime(reason)
        ? 'Dilanjutkan (Besok / Lembur)'
        : 'Lanjutkan Besok (Tugas Berlanjut)';
    case 'DO_NOT_CONTINUE':
      return 'Tidak Dilanjutkan';
    default:
      return '-';
  }
}

function getFinalStatusInfo(status: 'GREEN' | 'AMBER' | 'RED' | null | undefined) {
  switch (status) {
    case 'GREEN':
      return {
        label: 'GREEN — Target Harian Tercapai / Terkendali',
        desc: 'Mayoritas target selesai tepat waktu tanpa hambatan berarti.',
        cardClass: 'summary-card-green',
        badgeClass: 'badge-active',
      };
    case 'AMBER':
      return {
        label: 'YELLOW — Terkendala Sebagian / Butuh Penyesuaian',
        desc: 'Ada target tertunda atau butuh waktu lanjutan.',
        cardClass: 'summary-card-amber',
        badgeClass: 'badge-warning',
      };
    case 'RED':
      return {
        label: 'RED — Hambatan Kritis / Gagal Target',
        desc: 'Terhambat blocker serius atau butuh eskalasi segera.',
        cardClass: 'summary-card-red',
        badgeClass: 'badge-danger',
      };
    default:
      return {
        label: 'Belum Ada Refleksi Akhir Hari',
        desc: 'Evaluasi akhir hari belum diserahkan sebelum batas waktu cut-off.',
        cardClass: 'summary-card-neutral',
        badgeClass: 'badge-neutral',
      };
  }
}

// Format hari dan tanggal dinamis bahasa Indonesia untuk header konteks (IMP-033)
const formattedWorkDate = computed(() => {
  if (!workDate.value) return '';
  return formatWeekdayDateWib(workDate.value, workDate.value);
});

const commitments = ref<CommitmentOutcomeItem[]>([]);
const additionalWorks = ref<AdditionalWorkOutcomeItem[]>([]);
const finalDailyStatus = ref<'GREEN' | 'AMBER' | 'RED'>('GREEN');
const dailyRiskExplanation = ref('');
const tomorrowPriority = ref('');
const showMismatchConfirm = ref(false);

const toastMessage = ref<string | null>(null);
const errorMessage = ref<string | null>(null);
const isSubmittedSuccess = ref(false);
const draftSavedAt = ref<string | null>(null);

function needsContinuation(outcome: CommitmentOutcomeItem['outcome']): boolean {
  return outcome === 'PARTIALLY_COMPLETED' || outcome === 'NOT_COMPLETED';
}

function hasPositiveProgressOutcome(outcome: CommitmentOutcomeItem['outcome']): boolean {
  return outcome === 'COMPLETED' || outcome === 'PARTIALLY_COMPLETED';
}

const MISSED_MORNING_REASONS = new Set([
  'MISSED_IN_PLANNING',
  'MORNING_CUTOFF_MISSED',
]);

function canShowTodayTimeClaimForAdditionalWork(w: AdditionalWorkOutcomeItem): boolean {
  if (MISSED_MORNING_REASONS.has(w.reason)) return false;
  if (w.overtimeWorkDate && workDate.value && String(w.overtimeWorkDate).split('T')[0] < workDate.value) {
    return false;
  }
  return dayCategory.value === 'HOLIDAY_OPTIONAL_WORK';
}

function canShowTodayTimeClaimForCommitment(): boolean {
  return dayCategory.value === 'HOLIDAY_OPTIONAL_WORK';
}

function toggleCommitmentHoliday(c: CommitmentOutcomeItem) {
  c.isHolidayWorkClaim = !c.isHolidayWorkClaim;
  if (c.isHolidayWorkClaim) c.isOvertimeClaim = false;
}

function toggleAwHoliday(w: AdditionalWorkOutcomeItem) {
  w.isHolidayWorkClaim = !w.isHolidayWorkClaim;
  if (w.isHolidayWorkClaim) w.isOvertimeClaim = false;
}

const requiresRiskExplanation = computed(
  () => finalDailyStatus.value === 'AMBER' || finalDailyStatus.value === 'RED',
);

const statusSuggestion = computed<{ status: 'GREEN' | 'AMBER' | 'RED'; reason: string } | null>(() => {
  const items = [...commitments.value, ...additionalWorks.value];
  const unresolvedHinderedSeverities = items
    .filter((i) => i.outcome !== 'COMPLETED' && Boolean(i.hinderedByBlockerId))
    .map((i) => activeBlockers.value.find((b) => b.id === i.hinderedByBlockerId)?.severity)
    .filter(Boolean) as string[];
  const hasCriticalBlocker =
    myActiveBlockers.value.some((b) => b.severity === 'CRITICAL') ||
    unresolvedHinderedSeverities.includes('CRITICAL');
  const hasUnresolvedIncident = additionalWorks.value.some(
    (w) => w.reason === 'OPERATIONAL_INCIDENT' && w.outcome !== 'COMPLETED',
  );

  if (hasCriticalBlocker) {
    return {
      status: 'RED',
      reason: 'Terdapat blocker aktif dengan tingkat keparahan Kritis (Critical).',
    };
  }
  if (hasUnresolvedIncident) {
    return {
      status: 'RED',
      reason: 'Terdapat perbaikan error/insiden kritis hari ini yang belum selesai penuh.',
    };
  }

  if (items.length > 0) {
    const failedCount = items.filter(
      (i) => i.outcome === 'NOT_COMPLETED' || i.outcome === 'CANCELLED',
    ).length;
    if (failedCount / items.length >= 0.5) {
      return {
        status: 'RED',
        reason: 'Minimal 50% target pekerjaan hari ini berstatus Belum Selesai atau Dibatalkan.',
      };
    }
  }

  if (
    commitments.value.some(
      (c) =>
        c.carryOverDaysCount >= 2 &&
        (c.outcome === 'PARTIALLY_COMPLETED' || c.outcome === 'NOT_COMPLETED'),
    )
  ) {
    return {
      status: 'AMBER',
      reason: 'Terdapat komitmen berlanjut 2 hari berturut-turut atau lebih (Carry-Over #2+) yang belum selesai penuh.',
    };
  }

  if (
    myActiveBlockers.value.some((b) => b.severity === 'HIGH') ||
    unresolvedHinderedSeverities.includes('HIGH')
  ) {
    return {
      status: 'AMBER',
      reason: 'Terdapat blocker aktif dengan prioritas Tinggi (High).',
    };
  }

  if (
    items.some(
      (i) =>
        i.outcome === 'PARTIALLY_COMPLETED' ||
        i.outcome === 'NOT_COMPLETED' ||
        i.outcome === 'CANCELLED',
    )
  ) {
    return {
      status: 'AMBER',
      reason: 'Terdapat pekerjaan yang selesai sebagian, belum selesai, atau dibatalkan.',
    };
  }

  if (myActiveBlockers.value.length > 0) {
    return {
      status: 'AMBER',
      reason: 'Masih terdapat blocker aktif milik Anda yang sedang berjalan.',
    };
  }

  if (items.length > 0 && items.every((i) => i.outcome === 'COMPLETED')) {
    const hasResolvedRecurringCarryOver = commitments.value.some(
      (c) => c.carryOverDaysCount >= 2 && c.outcome === 'COMPLETED',
    );
    return {
      status: 'GREEN',
      reason: hasResolvedRecurringCarryOver
        ? 'Seluruh pekerjaan hari ini selesai penuh (termasuk penyelesaian tugas berlanjut) dan tidak ada blocker aktif.'
        : 'Seluruh pekerjaan hari ini selesai penuh dan tidak ada blocker aktif.',
    };
  }

  return null;
});

const STATUS_WEIGHT: Record<'GREEN' | 'AMBER' | 'RED', number> = {
  GREEN: 0,
  AMBER: 1,
  RED: 2,
};

const isStatusLighterThanSuggestion = computed(() => {
  if (!statusSuggestion.value) return false;
  return STATUS_WEIGHT[finalDailyStatus.value] < STATUS_WEIGHT[statusSuggestion.value.status];
});

watch([finalDailyStatus, () => statusSuggestion.value?.status], () => {
  showMismatchConfirm.value = false;
});

type EodOutcomeType = CommitmentOutcomeItem['outcome'];
type EodContinuationType = CommitmentOutcomeItem['continuation'];

const VALID_OUTCOMES: EodOutcomeType[] = [
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'NOT_COMPLETED',
  'CANCELLED',
];
const VALID_CONTINUATIONS: EodContinuationType[] = ['CONTINUE', 'DO_NOT_CONTINUE'];

function isValidOutcome(val: unknown): val is EodOutcomeType {
  return typeof val === 'string' && VALID_OUTCOMES.includes(val as EodOutcomeType);
}

function isValidContinuation(val: unknown): val is EodContinuationType {
  return typeof val === 'string' && VALID_CONTINUATIONS.includes(val as EodContinuationType);
}

function getDraftStorageKey(): string {
  const uid = authStore.user?.id || 'default';
  const dateKey = workDate.value || 'today';
  return `wp_eod_draft_${uid}_${dateKey}`;
}

function saveLocalDraft(silent = false) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const savedAtIso = new Date().toISOString();
  const commitmentsMap: Record<
    string,
    {
      outcome: EodOutcomeType;
      outcomeReason: string;
      continuation: EodContinuationType;
      continuationReason: string;
      isOvertimeClaim: boolean;
      overtimeNote: string;
      isHolidayWorkClaim: boolean;
      holidayWorkNote: string;
      hinderedByBlockerId: string;
    }
  > = {};
  for (const c of commitments.value) {
    commitmentsMap[c.id] = {
      outcome: c.outcome,
      outcomeReason: c.outcomeReason,
      continuation: c.continuation,
      continuationReason: c.continuationReason,
      isOvertimeClaim: c.isOvertimeClaim,
      overtimeNote: c.overtimeNote,
      isHolidayWorkClaim: c.isHolidayWorkClaim,
      holidayWorkNote: c.holidayWorkNote,
      hinderedByBlockerId: c.hinderedByBlockerId,
    };
  }

  const additionalWorksMap: Record<
    string,
    {
      outcome: EodOutcomeType;
      outcomeReason: string;
      continuation: EodContinuationType;
      continuationReason: string;
      isOvertimeClaim: boolean;
      overtimeNote: string;
      isHolidayWorkClaim: boolean;
      holidayWorkNote: string;
      hinderedByBlockerId: string;
    }
  > = {};
  for (const w of additionalWorks.value) {
    additionalWorksMap[w.id] = {
      outcome: w.outcome,
      outcomeReason: w.outcomeReason,
      continuation: w.continuation,
      continuationReason: w.continuationReason,
      isOvertimeClaim: w.isOvertimeClaim,
      overtimeNote: w.overtimeNote,
      isHolidayWorkClaim: w.isHolidayWorkClaim,
      holidayWorkNote: w.holidayWorkNote,
      hinderedByBlockerId: w.hinderedByBlockerId,
    };
  }

  const draftPayload = {
    commitments: commitmentsMap,
    additionalWorks: additionalWorksMap,
    finalDailyStatus: finalDailyStatus.value,
    dailyRiskExplanation: dailyRiskExplanation.value,
    tomorrowPriority: tomorrowPriority.value,
    savedAt: savedAtIso,
  };

  try {
    window.localStorage.setItem(getDraftStorageKey(), JSON.stringify(draftPayload));
    draftSavedAt.value = savedAtIso;
    if (!silent) {
      showToast('Draf Evaluasi EOD berhasil disimpan secara lokal.');
    }
  } catch {
    if (!silent) {
      showToast('Gagal menyimpan draf lokal pada peramban ini.', true);
    }
  }
}

function restoreLocalDraft() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const raw = window.localStorage.getItem(getDraftStorageKey());
    if (!raw) {
      draftSavedAt.value = null;
      return;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;

    if (parsed.commitments && typeof parsed.commitments === 'object') {
      commitments.value = commitments.value.map((c) => {
        const saved = parsed.commitments[c.id];
        if (!saved || typeof saved !== 'object') return c;
        return {
          ...c,
          outcome: isValidOutcome(saved.outcome) ? saved.outcome : c.outcome,
          outcomeReason: typeof saved.outcomeReason === 'string' ? saved.outcomeReason : c.outcomeReason,
          continuation: isValidContinuation(saved.continuation) ? saved.continuation : c.continuation,
          continuationReason:
            typeof saved.continuationReason === 'string'
              ? saved.continuationReason
              : c.continuationReason,
          isOvertimeClaim:
            typeof saved.isOvertimeClaim === 'boolean' ? saved.isOvertimeClaim : c.isOvertimeClaim,
          overtimeNote: typeof saved.overtimeNote === 'string' ? saved.overtimeNote : c.overtimeNote,
          isHolidayWorkClaim:
            typeof saved.isHolidayWorkClaim === 'boolean'
              ? saved.isHolidayWorkClaim
              : c.isHolidayWorkClaim,
          holidayWorkNote:
            typeof saved.holidayWorkNote === 'string' ? saved.holidayWorkNote : c.holidayWorkNote,
          hinderedByBlockerId:
            typeof saved.hinderedByBlockerId === 'string'
              ? saved.hinderedByBlockerId
              : c.hinderedByBlockerId,
        };
      });
    }

    if (parsed.additionalWorks && typeof parsed.additionalWorks === 'object') {
      additionalWorks.value = additionalWorks.value.map((w) => {
        const saved = parsed.additionalWorks[w.id];
        if (!saved || typeof saved !== 'object') return w;
        return {
          ...w,
          outcome: isValidOutcome(saved.outcome) ? saved.outcome : w.outcome,
          outcomeReason: typeof saved.outcomeReason === 'string' ? saved.outcomeReason : w.outcomeReason,
          continuation: isValidContinuation(saved.continuation) ? saved.continuation : w.continuation,
          continuationReason:
            typeof saved.continuationReason === 'string'
              ? saved.continuationReason
              : w.continuationReason,
          isOvertimeClaim:
            typeof saved.isOvertimeClaim === 'boolean' ? saved.isOvertimeClaim : w.isOvertimeClaim,
          overtimeNote: typeof saved.overtimeNote === 'string' ? saved.overtimeNote : w.overtimeNote,
          isHolidayWorkClaim:
            typeof saved.isHolidayWorkClaim === 'boolean'
              ? saved.isHolidayWorkClaim
              : w.isHolidayWorkClaim,
          holidayWorkNote:
            typeof saved.holidayWorkNote === 'string' ? saved.holidayWorkNote : w.holidayWorkNote,
          hinderedByBlockerId:
            typeof saved.hinderedByBlockerId === 'string'
              ? saved.hinderedByBlockerId
              : w.hinderedByBlockerId,
        };
      });
    }

    if (
      parsed.finalDailyStatus === 'GREEN' ||
      parsed.finalDailyStatus === 'AMBER' ||
      parsed.finalDailyStatus === 'RED'
    ) {
      finalDailyStatus.value = parsed.finalDailyStatus;
    }
    if (typeof parsed.dailyRiskExplanation === 'string') {
      dailyRiskExplanation.value = parsed.dailyRiskExplanation;
    }
    if (typeof parsed.tomorrowPriority === 'string') {
      tomorrowPriority.value = parsed.tomorrowPriority;
    }
    if (typeof parsed.savedAt === 'string') {
      draftSavedAt.value = parsed.savedAt;
    }
  } catch {
    // Abaikan draf rusak jika gagal diparsing
  }
}

function clearLocalDraft(silent = false) {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(getDraftStorageKey());
    } catch {
      // Abaikan kegagalan hapus storage
    }
  }
  draftSavedAt.value = null;
  if (!silent) {
    commitments.value = commitments.value.map((c) => ({
      ...c,
      outcome: 'COMPLETED',
      outcomeReason: '',
      continuation: 'DO_NOT_CONTINUE',
      continuationReason: '',
      isOvertimeClaim: false,
      overtimeNote: '',
      isHolidayWorkClaim: false,
      holidayWorkNote: '',
    }));
    additionalWorks.value = additionalWorks.value.map((w) => ({
      ...w,
      outcome: 'COMPLETED',
      outcomeReason: '',
      continuation: 'DO_NOT_CONTINUE',
      continuationReason: '',
    }));
    finalDailyStatus.value = 'GREEN';
    dailyRiskExplanation.value = '';
    tomorrowPriority.value = '';
    showMismatchConfirm.value = false;
    showToast('Draf lokal evaluasi EOD berhasil dihapus.');
  }
}

async function loadTodayState() {
  loading.value = true;
  try {
    const res = await apiClient<{
      workDate: string;
      currentTime: string;
      dayContext?: {
        dayCategory: 'REGULAR_WORKDAY' | 'WEEKEND' | 'HOLIDAY_EXPECTED_WORK' | 'HOLIDAY_OPTIONAL_WORK';
        holidayName: string | null;
        isOptionalWorkday: boolean;
      };
      pointSystem?: PointSystemSummary;
      cutoffTimings: {
        isMorningLocked?: boolean;
        eodOnTimeCutoff: string;
        eodLockCutoff: string;
        isEodLocked: boolean;
      };
      record: any;
      activeLeave?: ActiveLeave | null;
      activeExemption?: ActiveExemption | null;
      myActiveBlockers?: ActiveBlockerSummary[];
      activeBlockers?: ActiveBlockerSummary[];
    }>('/daily/today');

    const data = res.data;
    activeLeave.value = (data as any).activeLeave || null;
    activeExemption.value = (data as any).activeExemption || null;
    workDate.value = data.workDate;
    currentTime.value = data.currentTime;
    dayCategory.value = data.dayContext?.dayCategory || 'REGULAR_WORKDAY';
    holidayName.value = data.dayContext?.holidayName || null;
    if (data.pointSystem) {
      pointSystem.value = {
        ...DEFAULT_POINT_SYSTEM_SUMMARY,
        ...data.pointSystem,
        basePoints: {
          ...DEFAULT_POINT_SYSTEM_SUMMARY.basePoints,
          ...(data.pointSystem.basePoints || {}),
        },
      };
    } else {
      pointSystem.value = { ...DEFAULT_POINT_SYSTEM_SUMMARY };
    }
    isMorningLocked.value = Boolean(data.cutoffTimings?.isMorningLocked);
    eodOnTimeCutoff.value = data.cutoffTimings.eodOnTimeCutoff;
    eodLockCutoff.value = data.cutoffTimings.eodLockCutoff;
    isEodLocked.value = data.cutoffTimings.isEodLocked;
    isLate.value = data.currentTime > data.cutoffTimings.eodOnTimeCutoff && !data.cutoffTimings.isEodLocked;
    myActiveBlockers.value = Array.isArray((data as any).myActiveBlockers)
      ? (data as any).myActiveBlockers
      : [];
    activeBlockers.value = Array.isArray((data as any).activeBlockers)
      ? (data as any).activeBlockers
      : [];
    showMismatchConfirm.value = false;

    if (data.record) {
      recordId.value = data.record.id || 'record';
      morningTiming.value = data.record.morningTiming || null;
      eodSubmittedAt.value = data.record.eodSubmittedAt
        ? new Date(data.record.eodSubmittedAt).toISOString()
        : null;

      if (data.record.commitments) {
        commitments.value = data.record.commitments.map((c: any) => ({
          id: c.id,
          sequenceNo: c.sequenceNo,
          taskText: c.taskText,
          initialRisk: c.initialRisk,
          resolvingBlockerId: c.resolvingBlockerId || '',
          hinderedByBlockerId: c.eodHinderedByBlockerId || c.linkedBlockerId || '',
          carryOverDaysCount: c.carryOverDaysCount || 0,
          weight: normalizeWorkWeight(c.weight),
          approvedWeight: c.approvedWeight || null,
          weightApprovalStatus: c.weightApprovalStatus || undefined,
          priorityLevel: normalizePriorityLevel(c.priorityLevel),
          isOvertimeClaim: Boolean(c.isOvertimeClaim),
          overtimeNote: c.overtimeNote || '',
          overtimeApprovalStatus: c.overtimeApprovalStatus || null,
          isHolidayWorkClaim: Boolean(c.isHolidayWorkClaim),
          holidayWorkNote: c.holidayWorkNote || '',
          holidayApprovalStatus: c.holidayApprovalStatus || null,
          outcome: c.outcome || 'COMPLETED',
          outcomeReason: c.outcomeReason || '',
          continuation: c.continuation || 'DO_NOT_CONTINUE',
          continuationReason: c.continuationReason || '',
          beforeEvidences: c.beforeEvidences || [],
          afterEvidences: c.afterEvidences || [],
          afterFiles: (c.afterEvidences || []).filter((e: any) => e.evidenceType === 'FILE'),
          afterLinks: (c.afterEvidences || [])
            .filter((e: any) => e.evidenceType === 'LINK' && e.externalUrl)
            .map((e: any) => e.externalUrl),
          noBeforeEvidenceDeclared: Boolean(c.noBeforeEvidenceDeclared),
        }));
      }

      if (data.record.additionalWorks) {
        additionalWorks.value = data.record.additionalWorks.map((w: any) => ({
          id: w.id,
          taskText: w.taskText,
          reason: w.reason,
          resolvingBlockerId: w.linkedBlockerId || '',
          hinderedByBlockerId: w.eodHinderedByBlockerId || '',
          weight: normalizeWorkWeight(w.weight),
          approvedWeight: w.approvedWeight || null,
          weightApprovalStatus: w.weightApprovalStatus || undefined,
          priorityLevel: normalizePriorityLevel(w.priorityLevel),
          isOvertimeClaim: Boolean(w.isOvertimeClaim),
          overtimeNote: w.overtimeNote || '',
          overtimeWorkDate: w.overtimeWorkDate || null,
          overtimeApprovalStatus: w.overtimeApprovalStatus || null,
          isHolidayWorkClaim: Boolean(w.isHolidayWorkClaim),
          holidayWorkNote: w.holidayWorkNote || '',
          holidayApprovalStatus: w.holidayApprovalStatus || null,
          outcome: w.outcome || 'COMPLETED',
          outcomeReason: w.outcomeReason || '',
          continuation: w.continuation || 'DO_NOT_CONTINUE',
          continuationReason: w.continuationReason || '',
          beforeEvidences: w.beforeEvidences || [],
          afterEvidences: w.afterEvidences || [],
          afterFiles: (w.afterEvidences || []).filter((e: any) => e.evidenceType === 'FILE'),
          afterLinks: (w.afterEvidences || [])
            .filter((e: any) => e.evidenceType === 'LINK' && e.externalUrl)
            .map((e: any) => e.externalUrl),
          noBeforeEvidenceDeclared: Boolean(w.noBeforeEvidenceDeclared),
        }));
      }

      if (data.record.finalDailyStatus && data.record.finalDailyStatus !== 'NOT_APPLICABLE_NO_COMMITMENT') {
        finalDailyStatus.value = data.record.finalDailyStatus;
      }
      dailyRiskExplanation.value = (data.record.orgContextSnapshot as any)?.dailyRiskExplanation || '';
      tomorrowPriority.value = (data.record.orgContextSnapshot as any)?.tomorrowPriority || '';
      isSubmittedSuccess.value = !!eodSubmittedAt.value;

      if (isFormLocked.value) {
        clearLocalDraft(true);
      } else {
        restoreLocalDraft();
      }
    } else {
      recordId.value = null;
      morningTiming.value = null;
      commitments.value = [];
      additionalWorks.value = [];
      dailyRiskExplanation.value = '';
      tomorrowPriority.value = '';
      eodSubmittedAt.value = null;
      isSubmittedSuccess.value = false;
      draftSavedAt.value = null;
    }
  } catch (err: any) {
    showToast(err.message || 'Gagal memuat evaluasi EOD.', true);
  } finally {
    loading.value = false;
    hasLoadedContext.value = true;
  }
}

async function submitEod(bypassMismatchConfirm = false) {
  errorMessage.value = null;

  // Validasi outcome, continuation, dan Wajib Cerdas Bukti Sesudah (Gelombang 2A)
  const itemsToValidate = [
    ...commitments.value.map((c) => ({
      label: `Komitmen #${c.sequenceNo}`,
      outcome: c.outcome,
      outcomeReason: c.outcomeReason,
      continuation: c.continuation,
      continuationReason: c.continuationReason,
      afterCount: c.afterFiles.length + c.afterLinks.length,
      isOvertimeClaim: c.isOvertimeClaim,
      overtimeNote: c.overtimeNote,
      isHolidayWorkClaim: c.isHolidayWorkClaim,
      holidayWorkNote: c.holidayWorkNote,
    })),
    ...additionalWorks.value.map((w) => ({
      label: `Pekerjaan Tambahan "${w.taskText.slice(0, 20)}..."`,
      outcome: w.outcome,
      outcomeReason: w.outcomeReason,
      continuation: w.continuation,
      continuationReason: w.continuationReason,
      afterCount: w.afterFiles.length + w.afterLinks.length,
      isOvertimeClaim: w.isOvertimeClaim,
      overtimeNote: w.overtimeNote,
      isHolidayWorkClaim: w.isHolidayWorkClaim,
      holidayWorkNote: w.holidayWorkNote,
    })),
  ];

  for (const item of itemsToValidate) {
    if (item.outcome === 'CANCELLED' && item.outcomeReason.trim().length === 0) {
      errorMessage.value = `${item.label}: Alasan pembatalan wajib diisi bila status Dibatalkan.`;
      return;
    }
    if (
      needsContinuation(item.outcome) &&
      item.continuation === 'DO_NOT_CONTINUE' &&
      item.continuationReason.trim().length === 0
    ) {
      errorMessage.value = `${item.label}: Alasan tidak dilanjutkan wajib diisi bila tugas dipilih Tidak Dilanjutkan.`;
      return;
    }
    if (
      (item.outcome === 'COMPLETED' || item.outcome === 'PARTIALLY_COMPLETED') &&
      item.afterCount === 0
    ) {
      errorMessage.value = `${item.label}: Wajib melampirkan minimal 1 bukti penyelesaian (file, gambar, atau tautan) pada tahap Sesudah untuk status Selesai / Sebagian.`;
      return;
    }
    if (hasPositiveProgressOutcome(item.outcome) && item.isHolidayWorkClaim && item.holidayWorkNote.trim().length < 5) {
      errorMessage.value = `${item.label}: Keterangan kerja tanggal merah wajib diisi minimal 5 karakter.`;
      return;
    }
  }

  if (requiresRiskExplanation.value && dailyRiskExplanation.value.trim().length < 10) {
    errorMessage.value =
      'Penjelasan risiko atau kendala hari ini wajib diisi minimal 10 karakter ketika status akhir hari YELLOW atau RED.';
    return;
  }

  if (!bypassMismatchConfirm && isStatusLighterThanSuggestion.value) {
    showMismatchConfirm.value = true;
    return;
  }

  submitting.value = true;
  showMismatchConfirm.value = false;
  try {
    const payload = {
      workDate: workDate.value,
      commitmentOutcomes: commitments.value.map((c) => {
        const allowClaim = hasPositiveProgressOutcome(c.outcome) && canShowTodayTimeClaimForCommitment();
        const isHol = allowClaim && dayCategory.value === 'HOLIDAY_OPTIONAL_WORK' && c.isHolidayWorkClaim;
        return {
          commitmentId: c.id,
          outcome: c.outcome,
          outcomeReason: c.outcome === 'CANCELLED' && c.outcomeReason.trim() ? c.outcomeReason.trim() : undefined,
          continuation: needsContinuation(c.outcome) ? c.continuation : undefined,
          continuationReason:
            needsContinuation(c.outcome) && c.continuationReason.trim()
              ? c.continuationReason.trim()
              : undefined,
          afterEvidenceIds:
            c.afterFiles.length > 0 ? c.afterFiles.map((f) => f.id) : undefined,
          afterEvidenceLinks: c.afterLinks.length > 0 ? c.afterLinks : undefined,
          isHolidayWorkClaim: isHol ? true : undefined,
          holidayWorkNote: isHol && c.holidayWorkNote.trim() ? c.holidayWorkNote.trim() : undefined,
          hinderedByBlockerId:
            c.outcome !== 'COMPLETED' ? c.hinderedByBlockerId.trim() || '' : undefined,
        };
      }),
      additionalWorkOutcomes: additionalWorks.value.map((w) => {
        const positive = hasPositiveProgressOutcome(w.outcome);
        const allowClaim = positive && !MISSED_MORNING_REASONS.has(w.reason);
        const isRetro = Boolean(
          w.overtimeWorkDate && workDate.value && String(w.overtimeWorkDate).split('T')[0] < workDate.value,
        );
        const isHol =
          allowClaim &&
          w.isHolidayWorkClaim &&
          (isRetro || dayCategory.value === 'HOLIDAY_OPTIONAL_WORK');
        return {
          additionalWorkId: w.id,
          outcome: w.outcome,
          outcomeReason: w.outcome === 'CANCELLED' && w.outcomeReason.trim() ? w.outcomeReason.trim() : undefined,
          continuation: needsContinuation(w.outcome) ? w.continuation : undefined,
          continuationReason:
            needsContinuation(w.outcome) && w.continuationReason.trim()
              ? w.continuationReason.trim()
              : undefined,
          afterEvidenceIds:
            w.afterFiles.length > 0 ? w.afterFiles.map((f) => f.id) : undefined,
          afterEvidenceLinks: w.afterLinks.length > 0 ? w.afterLinks : undefined,
          isHolidayWorkClaim: positive ? Boolean(isHol) : false,
          holidayWorkNote: isHol && w.holidayWorkNote.trim() ? w.holidayWorkNote.trim() : undefined,
          hinderedByBlockerId:
            w.outcome !== 'COMPLETED' ? w.hinderedByBlockerId.trim() || '' : undefined,
        };
      }),
      finalDailyStatus: finalDailyStatus.value, // DEC-003: Hak konfirmasi status GREEN dijamin bebas
      dailyRiskExplanation:
        requiresRiskExplanation.value && dailyRiskExplanation.value.trim()
          ? dailyRiskExplanation.value.trim()
          : undefined,
      tomorrowPriority: tomorrowPriority.value.trim() ? tomorrowPriority.value.trim() : undefined,
    };

    const res = await apiClient<{ eodSubmittedAt?: string }>('/daily/eod', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    clearLocalDraft(true);
    showToast('Evaluasi EOD Outcome berhasil dikirim dan dicatat.');
    eodSubmittedAt.value = res.data?.eodSubmittedAt
      ? new Date(res.data.eodSubmittedAt).toISOString()
      : new Date().toISOString();
    isSubmittedSuccess.value = true;
    await loadTodayState();
  } catch (err: any) {
    errorMessage.value = err.message || 'Gagal mengirim evaluasi EOD.';
  } finally {
    submitting.value = false;
  }
}


function showToast(msg: string, isError = false) {
  if (isError) {
    errorMessage.value = msg;
  } else {
    toastMessage.value = msg;
  }
}

onMounted(() => {
  loadTodayState();
});
</script>

<template>
  <div class="daily-layout">
    <!-- Topbar Navigation -->
    <TopBar breadcrumb="Workspace / My Today / EOD Outcome" />

    <!-- Daily Workflow Step Bar -->
    <nav class="workflow-bar" aria-label="Alur Akuntabilitas Harian">
      <div class="step-items">
        <AccessLink to="/daily/morning" class="step-item">
          <span class="step-num">1</span>
          <span>Morning Commitment</span>
        </AccessLink>
        <AccessLink to="/daily/additional-work" class="step-item">
          <span class="step-num">2</span>
          <span>Additional Work</span>
        </AccessLink>
        <AccessLink to="/daily/eod" class="step-item active">
          <span class="step-num">3</span>
          <span>EOD Outcome</span>
        </AccessLink>
        <AccessLink to="/daily/overtime" class="step-item">
          <span class="step-num">4</span>
          <span>Laporan Lembur</span>
        </AccessLink>
      </div>

      <div class="workflow-actions">
        <AccessLink
          to="/raise-blockers"
          class="btn-report-blocker"
          title="Laporkan kendala kritis atau dependensi"
          data-testid="report-blocker-btn"
        >
          <AlertTriangle :size="15" />
          <span>Laporkan Blocker</span>
        </AccessLink>
      </div>
    </nav>

    <!-- Toasts -->
    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = null"
      @clear-error="errorMessage = null"
    />

    <main class="main-content">
      <div class="page-heading">
        <div>
          <h1>EOD Outcome & Daily Reflection</h1>
          <p class="subtitle" data-testid="eod-subtitle">
            Evaluasi capaian nyata komitmen harian Anda di akhir jam kerja. Lakukan refleksi mandiri secara transparan dan tentukan tindak lanjut tugas secara akuntabel.
          </p>
        </div>
      </div>

      <!-- Konteks Waktu EOD Panel (IMP-033 Restrukturisasi & Pembersihan Metrik) -->
      <section class="panel context-panel">
        <div class="panel-head">
          <div>
            <div class="kicker">Konteks Waktu EOD</div>
            <h2>Batas Evaluasi Akhir Hari</h2>
          </div>
          <span class="badge badge-info" data-testid="context-date-badge">{{ formattedWorkDate || 'Hari Kerja Aktif' }}</span>
        </div>
        <div class="panel-body">
          <div class="context-grid">
            <div class="context-item" data-testid="context-item-ontime">
              <span class="context-label">Batas On-Time</span>
              <span class="context-value mono wp-datetime">{{ hasLoadedContext ? `${eodOnTimeCutoff} WIB` : 'Memuat...' }}</span>
            </div>
            <div class="context-item" data-testid="context-item-cutoff">
              <span class="context-label">Batas Cut-Off</span>
              <span class="context-value mono wp-datetime">{{ hasLoadedContext ? `${eodLockCutoff} WIB` : 'Memuat...' }}</span>
            </div>
            <div class="context-item" data-testid="context-item-time-status">
              <span class="context-label">Status Waktu</span>
              <div class="context-value">
                <span v-if="!hasLoadedContext" class="badge badge-neutral">Memuat...</span>
                <span v-else-if="activeLeave" class="badge badge-active">CUTI RESMI (TERCATAT)</span>
                <span v-else-if="activeExemption" class="badge badge-active">DISPENSASI RESMI</span>
                <span v-else-if="hasSubmittedEod" class="badge badge-active">SUBMITTED (Terkunci)</span>
                <span v-else-if="isEodLocked" class="badge badge-danger">LOCKED (Pasca {{ eodLockCutoff }} WIB)</span>
                <span v-else-if="isLate" class="badge badge-late">Lewat Batas Tepat Waktu</span>
                <span v-else class="badge badge-ontime">ON-TIME</span>
              </div>
            </div>
            <div class="context-item" data-testid="context-item-eval-count">
              <span class="context-label">Total Item Evaluasi</span>
              <span v-if="activeLeave" class="badge badge-neutral">CUTI (DIKECUALIKAN)</span>
              <span v-else-if="activeExemption" class="badge badge-neutral">DISPENSASI (DIKECUALIKAN)</span>
              <span v-else class="context-value mono">{{ commitments.length + additionalWorks.length }} Tugas</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Alert Banner jika sedang dalam masa cuti resmi (DEC-008 & DEC-018) -->
      <div v-if="activeLeave" class="alert-banner leave" role="status" data-testid="leave-active-banner">
        <CalendarCheck :size="20" class="text-green" />
        <div class="submitted-banner-content">
          <div class="submitted-banner-title">
            <strong>Masa Cuti Resmi ({{ formatLeaveType(activeLeave.leaveType) }}):</strong>
            <span class="wp-datetime"> {{ formatLeaveDateRange(activeLeave.startDate, activeLeave.endDate) }}</span>
          </div>
          <p class="submitted-banner-desc">
            Anda sedang dalam masa cuti resmi yang tercatat di sistem. Anda dibebaskan otomatis dari seluruh kewajiban pengisian komitmen pagi, tugas tambahan, dan evaluasi hasil sore hari ini.
          </p>
          <div v-if="activeLeave.reason" class="leave-banner-reason">
            Keterangan: {{ activeLeave.reason.replace(/\s*\(uji rekonsiliasi Superseded by Approved Leave\)/gi, '').trim() }}
          </div>
          <div class="submitted-banner-actions">
            <AccessLink to="/daily/history" class="btn btn-secondary btn-sm">
              Lihat Riwayat Cuti Saya
            </AccessLink>
          </div>
        </div>
      </div>

      <!-- Alert Banner jika sedang dalam masa dispensasi resmi (DEC-018) -->
      <div v-else-if="activeExemption" class="alert-banner leave" role="status" data-testid="exemption-active-banner">
        <CalendarCheck :size="20" class="text-green" />
        <div class="submitted-banner-content">
          <div class="submitted-banner-title">
            <strong>Masa Dispensasi Resmi ({{ activeExemption.exemptionCategory }}):</strong>
            <span class="wp-datetime"> {{ formatLeaveDateRange(activeExemption.startDate, activeExemption.endDate) }}</span>
          </div>
          <p class="submitted-banner-desc">
            Anda sedang dalam masa dispensasi resmi ({{ activeExemption.exemptionCategory }}). Pelaporan evaluasi sore (EOD) dinonaktifkan secara otomatis tanpa perlu memilih 0 komitmen.
          </p>
          <div v-if="activeExemption.reason" class="leave-banner-reason">
            <span v-if="activeExemption.officialReferenceNumber">No. Surat: <strong>{{ activeExemption.officialReferenceNumber }}</strong> · </span>
            Keterangan: {{ activeExemption.reason }}
          </div>
          <div class="submitted-banner-actions">
            <AccessLink to="/daily/history" class="btn btn-secondary btn-sm">
              Lihat Riwayat Dispensasi Saya
            </AccessLink>
          </div>
        </div>
      </div>

      <!-- Alert Banner jika EOD sudah disubmit (EOD Closed / Locked) -->
      <div v-else-if="hasSubmittedEod" class="alert-banner submitted" role="status">
        <CheckCircle2 :size="20" class="text-green" />
        <div class="submitted-banner-content">
          <div class="submitted-banner-title">
            <strong>Evaluasi EOD Telah Terkunci (EOD Closed):</strong>
            <span> Disubmit pada <span class="wp-datetime">{{ formatTime(eodSubmittedAt) }}</span>.</span>
          </div>
          <p class="submitted-banner-desc">
            Evaluasi capaian akhir hari telah dicatat secara resmi. Form evaluasi ini dikunci untuk menjaga integritas data akuntabilitas. Perubahan data EOD hanya dapat diajukan melalui mekanisme koreksi resmi.
          </p>
          <div class="submitted-banner-actions">
            <AccessLink to="/corrections/eod" class="btn btn-secondary btn-sm">
              Ajukan Koreksi EOD
            </AccessLink>
            <AccessLink
              v-if="dayCategory === 'REGULAR_WORKDAY'"
              to="/daily/overtime"
              class="btn btn-secondary btn-sm"
              data-testid="btn-eod-locked-open-overtime"
            >
              Ada lembur malam ini? Buka Laporan Lembur
            </AccessLink>
          </div>
        </div>
      </div>

      <!-- Alert jika terkunci -->
      <div v-else-if="isEodLocked" class="alert-banner locked" role="alert">
        <Lock :size="20" />
        <div class="submitted-banner-content">
          <div class="submitted-banner-title">
            <strong>Hari Kerja Telah Berakhir & Terkunci Permanen:</strong>
            <span>Batas kunci Evaluasi Sore ({{ eodLockCutoff }} WIB) telah terlewati.</span>
          </div>
          <p class="submitted-banner-desc">
            Evaluasi tidak dapat lagi disubmit secara reguler. Silakan hubungi atasan atau ajukan permohonan koreksi jika diperlukan.
          </p>
          <div class="submitted-banner-actions">
            <AccessLink to="/corrections/eod" class="btn btn-secondary btn-sm">
              Ajukan Koreksi EOD
            </AccessLink>
            <AccessLink
              v-if="dayCategory === 'REGULAR_WORKDAY'"
              to="/daily/overtime"
              class="btn btn-secondary btn-sm"
              data-testid="btn-eod-locked-open-overtime"
            >
              Ada lembur malam ini? Buka Laporan Lembur
            </AccessLink>
          </div>
        </div>
      </div>

      <!-- Status cuti/dispensasi sudah ditampilkan pada banner hijau di atas; tahan rantai v-else-if agar form/peringatan tidak muncul -->
      <template v-if="isAutoExempted" />

      <!-- Peringatan Pra Cut-Off Pagi jika belum mengisi Morning Commitment (Opsi A) -->
      <div
        v-else-if="isBlockedBeforeMorningCutoff"
        class="alert-box"
        role="alert"
        data-testid="eod-morning-required-alert"
      >
        <AlertCircle :size="20" />
        <div>
          <strong>Belum Mengisi Morning Commitment:</strong>
          Silakan kirimkan komitmen pagi terlebih dahulu sebelum mengisi evaluasi akhir hari.
          <AccessLink to="/daily/morning" class="alert-link">Buka Morning Commitment &rarr;</AccessLink>
        </div>
      </div>

      <template v-else>
      <!-- Informasi jika pagi terlewat pasca Cut-Off (Opsi A) -->
      <div
        v-if="!isFormLocked && isMorningMissedPostCutoff"
        class="alert-banner info"
        role="status"
        data-testid="eod-morning-missed-banner"
      >
        <Info :size="20" class="alert-icon-info" />
        <div class="submitted-banner-content">
          <div class="submitted-banner-title">
            <strong>Komitmen Pagi Hari Ini Terlewat:</strong>
            <span>Catatan pagi tetap tercatat tidak mengisi komitmen, namun Anda tetap dapat menyelesaikan Evaluasi Sore untuk pekerjaan tambahan dan refleksi harian.</span>
          </div>
        </div>
      </div>

      <!-- Daftar Komitmen Pagi untuk Dievaluasi -->
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="kicker">Komitmen Pagi</div>
            <h2>Evaluasi Capaian Komitmen ({{ commitments.length }})</h2>
          </div>
        </div>
        <div class="panel-body">
          <div v-if="commitments.length === 0" class="empty-hint">
            {{
              isMorningMissedPostCutoff
                ? 'Komitmen pagi hari ini terlewat dari batas waktu pengisian.'
                : 'Tidak ada komitmen terencana yang tercatat untuk pagi hari ini (0 Komitmen).'
            }}
          </div>
          <div v-else-if="!isFormLocked" class="eval-list">
            <div
              v-for="c in commitments"
              :key="c.id"
              class="eval-card"
              :class="{
                'recurring-carryover-card':
                  isRecurringCarryOver(c.carryOverDaysCount) &&
                  c.outcome !== 'COMPLETED' &&
                  c.outcome !== 'CANCELLED',
              }"
            >
              <div class="eval-header">
                <div class="eval-title-group">
                  <span class="eval-idx">#{{ c.sequenceNo }}</span>
                  <span class="eval-task">{{ c.taskText }}</span>
                </div>
                <div class="badges-row">
                  <span class="badge" :class="getWorkWeightBadgeClass(c.approvedWeight || c.weight)">
                    {{ getWorkWeightLabel(c.approvedWeight || c.weight) }} (+{{ getWorkWeightBasePoints(c.approvedWeight || c.weight, pointSystem.basePoints) }})
                  </span>
                  <span v-if="c.priorityLevel === 'HIGH'" class="badge badge-priority-high">
                    Prioritas Tinggi
                  </span>
                  <span class="badge" :class="c.initialRisk === 'GREEN' ? 'badge-active' : c.initialRisk === 'AMBER' ? 'badge-warning' : 'badge-danger'">
                    Pagi: {{ formatRiskCode(c.initialRisk) }}
                  </span>
                  <span
                    v-if="c.carryOverDaysCount > 0"
                    class="badge"
                    :class="isRecurringCarryOver(c.carryOverDaysCount) ? 'badge-carryover-recurring' : 'badge-warning'"
                    data-testid="carry-over-badge"
                  >
                    <AlertTriangle v-if="isRecurringCarryOver(c.carryOverDaysCount)" :size="12" />
                    {{ formatCarryOverBadgeLabel(c.carryOverDaysCount) }}
                  </span>
                </div>
              </div>
              <div
                v-if="
                  isRecurringCarryOver(c.carryOverDaysCount) &&
                  (c.outcome === 'PARTIALLY_COMPLETED' || c.outcome === 'NOT_COMPLETED')
                "
                class="carryover-recurring-alert"
                data-testid="carry-over-recurring-alert"
              >
                <AlertTriangle :size="14" />
                <span>{{ formatCarryOverReminder(c.carryOverDaysCount) }}</span>
              </div>
              <div
                v-else-if="isRecurringCarryOver(c.carryOverDaysCount) && c.outcome === 'COMPLETED'"
                class="carryover-recurring-resolved"
                data-testid="carry-over-resolved-note"
              >
                <CheckCircle2 :size="14" />
                <span>
                  Tugas berlanjut Hari ke-{{ c.carryOverDaysCount }} ini ditandai selesai hari ini — pastikan bukti hasil penyelesaian (After) sudah dilampirkan.
                </span>
              </div>

              <!-- Radio Outcome Selection -->
              <div class="form-group">
                <label class="form-label">Hasil Pencapaian Komitmen *</label>
                <div class="outcome-options">
                  <label class="outcome-label" :class="{ selected: c.outcome === 'COMPLETED' }">
                    <input type="radio" :name="`outcome-${c.id}`" value="COMPLETED" v-model="c.outcome" :disabled="isFormLocked" />
                    <span>Selesai</span>
                  </label>
                  <label class="outcome-label" :class="{ selected: c.outcome === 'PARTIALLY_COMPLETED' }">
                    <input type="radio" :name="`outcome-${c.id}`" value="PARTIALLY_COMPLETED" v-model="c.outcome" :disabled="isFormLocked" />
                    <span>Sebagian</span>
                  </label>
                  <label class="outcome-label" :class="{ selected: c.outcome === 'NOT_COMPLETED' }">
                    <input type="radio" :name="`outcome-${c.id}`" value="NOT_COMPLETED" v-model="c.outcome" :disabled="isFormLocked" />
                    <span>Belum Selesai</span>
                  </label>
                  <label class="outcome-label" :class="{ selected: c.outcome === 'CANCELLED' }">
                    <input type="radio" :name="`outcome-${c.id}`" value="CANCELLED" v-model="c.outcome" :disabled="isFormLocked" />
                    <span>Dibatalkan</span>
                  </label>
                </div>
              </div>

              <!-- Pengingat sadar-peran (PIC vs Rekan Penolong) saat Blocker yang Dikerjakan ditandai Selesai -->
              <div
                v-if="c.outcome === 'COMPLETED' && c.resolvingBlockerId && isBlockerStillActive(c.resolvingBlockerId)"
                class="eod-blocker-reminder"
                data-testid="eod-resolving-blocker-reminder"
              >
                <span v-if="isUserAssignedOwnerOfBlocker(c.resolvingBlockerId)">
                  Pengerjaan harian ditandai selesai, namun tiket Blocker terkait masih terbuka. Kirim solusi resmi melalui tombol Selesaikan di Antrean Blocker agar Pelapor dapat menutup tiket.
                </span>
                <span v-else>
                  Pengerjaan harian ditandai selesai, namun tiket Blocker terkait masih terbuka. Catat kontribusi Anda melalui tombol Beri Bantuan di Antrean Blocker atau beri tahu PIC tiket terkait.
                </span>
                <AccessLink :to="`/blockers?ticketId=${c.resolvingBlockerId}`" class="link-inline">
                  Buka Tiket di Antrean Blocker &rarr;
                </AccessLink>
              </div>

              <!-- If CANCELLED: Reason & optional hindering blocker -->
              <div v-if="c.outcome === 'CANCELLED'" class="conditional-box">
                <label class="form-label">Alasan Pembatalan Tugas *</label>
                <textarea
                  v-model="c.outcomeReason"
                  class="input-control"
                  rows="2"
                  placeholder="Jelaskan alasan mengapa komitmen ini dibatalkan hari ini..."
                  :disabled="isFormLocked"
                  required
                ></textarea>

                <div class="mt-2 form-group">
                  <label class="form-label">Tiket Blocker Penyebab Hambatan (Opsional)</label>
                  <select
                    v-model="c.hinderedByBlockerId"
                    class="input-control"
                    :disabled="isFormLocked"
                    :data-testid="`eod-cmt-hindered-blocker-${c.sequenceNo}`"
                  >
                    <option value="">-- Tidak Terhambat Tiket Blocker --</option>
                    <option
                      v-for="blk in getHinderingBlockerOptionsForItem(c.resolvingBlockerId)"
                      :key="blk.id"
                      :value="blk.id"
                      :disabled="blk.disabled"
                    >
                      {{ blk.label }}{{ blk.disabled ? ' (Blocker yang sedang dikerjakan)' : '' }}
                    </option>
                  </select>
                  <p class="eod-blocker-hint">
                    Pilih jika tugas ini belum tuntas atau dibatalkan karena tertahan tiket Blocker aktif (membebaskan pengurangan keterlambatan tugas berlanjut).
                  </p>
                </div>
              </div>

              <!-- If NOT COMPLETED or PARTIALLY: Continuation Decision (DEC-013) -->
              <div v-if="c.outcome === 'PARTIALLY_COMPLETED' || c.outcome === 'NOT_COMPLETED'" class="conditional-box">
                <label class="form-label">
                  {{ canContinueIntoOvertime() ? 'Keputusan Kelanjutan Tugas *' : 'Keputusan Kelanjutan Tugas Besok *' }}
                </label>
                <div class="continuation-options">
                  <label class="cont-label" :class="{ selected: c.continuation === 'CONTINUE' }">
                    <input type="radio" :name="`cont-${c.id}`" value="CONTINUE" v-model="c.continuation" :disabled="isFormLocked" />
                    <span>
                      {{
                        canContinueIntoOvertime()
                          ? 'Lanjutkan (Besok / Lembur Hari Ini)'
                          : 'Lanjutkan Besok (Tugas Berlanjut)'
                      }}
                    </span>
                  </label>
                  <label class="cont-label" :class="{ selected: c.continuation === 'DO_NOT_CONTINUE' }">
                    <input type="radio" :name="`cont-${c.id}`" value="DO_NOT_CONTINUE" v-model="c.continuation" :disabled="isFormLocked" />
                    <span>Tidak Dilanjutkan</span>
                  </label>
                </div>
                <p
                  v-if="canContinueIntoOvertime()"
                  class="eod-continuation-overtime-hint"
                  :data-testid="`eod-cmt-overtime-hint-${c.sequenceNo}`"
                >
                  Jika ingin meneruskan tugas ini lewat lembur setelah jam kantor, pilih <strong>Lanjutkan</strong> lalu laporkan hasilnya di tab <strong>Laporan Lembur</strong>. Jika tuntas saat lembur, tugas otomatis tidak dibawa ke esok pagi.
                </p>

                <div class="mt-2 continuation-reason-group">
                  <label class="form-label">
                    {{ c.continuation === 'DO_NOT_CONTINUE' ? 'Alasan Tidak Dilanjutkan *' : 'Catatan Kelanjutan (Opsional)' }}
                  </label>
                  <textarea
                    v-model="c.continuationReason"
                    class="input-control"
                    rows="2"
                    :placeholder="
                      c.continuation === 'DO_NOT_CONTINUE'
                        ? 'Jelaskan alasan mengapa tugas yang belum tuntas ini tidak dilanjutkan besok...'
                        : 'Opsional: catatan progres sisa atau rencana penuntasan untuk pengingat besok pagi...'
                    "
                    :disabled="isFormLocked"
                    :required="c.continuation === 'DO_NOT_CONTINUE'"
                  ></textarea>
                </div>

                <div class="mt-2 form-group">
                  <label class="form-label">Tiket Blocker Penyebab Hambatan (Opsional)</label>
                  <select
                    v-model="c.hinderedByBlockerId"
                    class="input-control"
                    :disabled="isFormLocked"
                    :data-testid="`eod-cmt-hindered-blocker-${c.sequenceNo}`"
                  >
                    <option value="">-- Tidak Terhambat Tiket Blocker --</option>
                    <option
                      v-for="blk in getHinderingBlockerOptionsForItem(c.resolvingBlockerId)"
                      :key="blk.id"
                      :value="blk.id"
                      :disabled="blk.disabled"
                    >
                      {{ blk.label }}{{ blk.disabled ? ' (Blocker yang sedang dikerjakan)' : '' }}
                    </option>
                  </select>
                  <p class="eod-blocker-hint">
                    Pilih jika tugas ini belum tuntas atau dibatalkan karena tertahan tiket Blocker aktif (membebaskan pengurangan keterlambatan tugas berlanjut).
                  </p>
                </div>
              </div>

              <!-- Klaim Kerja Tanggal Merah untuk Komitmen Pagi (Lembur hari kerja dipindah ke Laporan Lembur) -->
              <div
                v-if="hasPositiveProgressOutcome(c.outcome) && canShowTodayTimeClaimForCommitment()"
                class="eod-time-claim-box"
                :data-testid="`eod-commitment-time-claim-${c.id}`"
              >
                <label
                  v-if="dayCategory === 'HOLIDAY_OPTIONAL_WORK'"
                  class="eod-time-claim-check"
                  :data-testid="`eod-commitment-holiday-label-${c.id}`"
                >
                  <input
                    type="checkbox"
                    :checked="c.isHolidayWorkClaim"
                    :disabled="isFormLocked"
                    :data-testid="`eod-commitment-holiday-checkbox-${c.id}`"
                    @change="toggleCommitmentHoliday(c)"
                  />
                  <span>
                    <strong>Ajukan Klaim Kerja Tanggal Merah (+{{ pointSystem.holidayWorkBonusPoints }} poin)</strong> — Menunggu Persetujuan Atasan
                  </span>
                </label>

                <div v-if="c.isHolidayWorkClaim" class="eod-time-claim-note">
                  <input
                    v-model="c.holidayWorkNote"
                    type="text"
                    class="input-control"
                    placeholder="Keterangan kerja di tanggal merah (min. 5 karakter)..."
                    :disabled="isFormLocked"
                    :data-testid="`eod-commitment-holiday-note-${c.id}`"
                  />
                </div>
              </div>

              <!-- Bukti Sebelum (acuan) & Input Bukti Sesudah (Wajib Cerdas) -->
              <EvidenceBeforeAfterCard
                :before-evidences="c.beforeEvidences"
                :no-before-evidence-declared="c.noBeforeEvidenceDeclared"
                :show-after="false"
                compact
              />
              <div class="form-group mt-2">
                <EvidenceUploader
                  stage="AFTER"
                  v-model:files="c.afterFiles"
                  v-model:links="c.afterLinks"
                  :required="c.outcome === 'COMPLETED' || c.outcome === 'PARTIALLY_COMPLETED'"
                  :disabled="isFormLocked"
                />
              </div>
            </div>
          </div>

          <div v-else class="summary-list">
            <div
              v-for="c in commitments"
              :key="`summary-c-${c.id}`"
              class="eod-summary-card"
              :class="[
                getSummaryBorderClass(c.outcome),
                {
                  'recurring-carryover-card':
                    isRecurringCarryOver(c.carryOverDaysCount) &&
                    c.outcome !== 'COMPLETED' &&
                    c.outcome !== 'CANCELLED',
                },
              ]"
            >
              <div class="summary-card-top">
                <div class="eval-title-group">
                  <span class="eval-idx">Komitmen #{{ c.sequenceNo }}</span>
                  <span
                    v-if="c.carryOverDaysCount > 0"
                    class="badge"
                    :class="isRecurringCarryOver(c.carryOverDaysCount) ? 'badge-carryover-recurring' : 'badge-warning'"
                    data-testid="carry-over-badge"
                  >
                    <AlertTriangle v-if="isRecurringCarryOver(c.carryOverDaysCount)" :size="12" />
                    {{ formatCarryOverBadgeLabel(c.carryOverDaysCount) }}
                  </span>
                </div>
                <div class="badges-row">
                  <span class="badge" :class="getWorkWeightBadgeClass(c.approvedWeight || c.weight)">
                    {{ getWorkWeightLabel(c.approvedWeight || c.weight) }} (+{{ getWorkWeightBasePoints(c.approvedWeight || c.weight, pointSystem.basePoints) }})
                  </span>
                  <span v-if="c.priorityLevel === 'HIGH'" class="badge badge-priority-high">
                    Prioritas Tinggi
                  </span>
                  <span v-if="c.isOvertimeClaim" class="badge badge-time-claim">
                    Klaim Lembur (+{{ pointSystem.overtimeBonusPoints }})
                  </span>
                  <span v-if="c.isHolidayWorkClaim" class="badge badge-time-claim">
                    Klaim Tanggal Merah (+{{ pointSystem.holidayWorkBonusPoints }})
                  </span>
                  <span v-if="c.weightApprovalStatus === 'PENDING'" class="badge badge-warning">
                    Menunggu Persetujuan Atasan
                  </span>
                  <span class="badge badge-neutral">Pagi: {{ formatRiskCode(c.initialRisk) }}</span>
                  <span class="badge" :class="getOutcomeBadgeClass(c.outcome)">
                    {{ formatOutcomeLabel(c.outcome) }}
                  </span>
                </div>
              </div>
              <p class="summary-task-text">{{ c.taskText }}</p>
              <div
                v-if="c.resolvingBlockerId || (c.outcome !== 'COMPLETED' && c.hinderedByBlockerId)"
                class="summary-meta-grid"
              >
                <div v-if="c.resolvingBlockerId" class="summary-meta-row">
                  <span class="summary-meta-label">Blocker Dikerjakan:</span>
                  <span class="summary-meta-val">{{ formatBlockerCodeBadge(c.resolvingBlockerId) }}</span>
                </div>
                <div v-if="c.outcome !== 'COMPLETED' && c.hinderedByBlockerId" class="summary-meta-row">
                  <span class="summary-meta-label">Terhambat Blocker:</span>
                  <span class="summary-meta-val">{{ formatBlockerCodeBadge(c.hinderedByBlockerId) }}</span>
                </div>
              </div>
              <div
                v-if="c.outcome === 'PARTIALLY_COMPLETED' || c.outcome === 'NOT_COMPLETED' || c.outcome === 'CANCELLED'"
                class="summary-meta-grid"
              >
                <template v-if="c.outcome === 'PARTIALLY_COMPLETED' || c.outcome === 'NOT_COMPLETED'">
                  <div class="summary-meta-row">
                    <span class="summary-meta-label">Tindak Lanjut:</span>
                    <span class="summary-meta-val">{{ formatContinuationLabel(c.continuation) }}</span>
                  </div>
                  <div v-if="c.continuationReason" class="summary-meta-row">
                    <span class="summary-meta-label">{{ c.continuation === 'DO_NOT_CONTINUE' ? 'Alasan Tidak Dilanjutkan:' : 'Catatan Kelanjutan:' }}</span>
                    <span class="summary-meta-val">{{ c.continuationReason }}</span>
                  </div>
                </template>
                <div v-else-if="c.outcome === 'CANCELLED'" class="summary-meta-row">
                  <span class="summary-meta-label">Alasan Pembatalan:</span>
                  <span class="summary-meta-val">{{ c.outcomeReason || '-' }}</span>
                </div>
              </div>

              <div
                v-if="(c.isOvertimeClaim && c.overtimeNote) || (c.isHolidayWorkClaim && c.holidayWorkNote)"
                class="summary-meta-grid"
              >
                <div v-if="c.isOvertimeClaim && c.overtimeNote" class="summary-meta-row">
                  <span class="summary-meta-label">Keterangan Lembur:</span>
                  <span class="summary-meta-val">{{ c.overtimeNote }}</span>
                </div>
                <div v-if="c.isHolidayWorkClaim && c.holidayWorkNote" class="summary-meta-row">
                  <span class="summary-meta-label">Keterangan Tanggal Merah:</span>
                  <span class="summary-meta-val">{{ c.holidayWorkNote }}</span>
                </div>
              </div>

              <EvidenceBeforeAfterCard
                :before-evidences="c.beforeEvidences"
                :after-evidences="c.afterEvidences"
                :no-before-evidence-declared="c.noBeforeEvidenceDeclared"
                :show-after="true"
                compact
              />
            </div>
          </div>
        </div>
      </section>

      <!-- Evaluasi Pekerjaan Tambahan (Jika Ada) -->
      <section v-if="additionalWorks.length > 0" class="panel">
        <div class="panel-head">
          <div>
            <div class="kicker">Pekerjaan Tambahan</div>
            <h2>Evaluasi Pekerjaan Tambahan ({{ additionalWorks.length }})</h2>
          </div>
        </div>
        <div class="panel-body">
          <div v-if="!isFormLocked" class="eval-list">
            <div v-for="w in additionalWorks" :key="w.id" class="eval-card">
              <div class="eval-header">
                <span class="eval-task">{{ w.taskText }}</span>
                <div class="badges-row">
                  <span class="badge" :class="getWorkWeightBadgeClass(w.approvedWeight || w.weight)">
                    {{ getWorkWeightLabel(w.approvedWeight || w.weight) }} (+{{ getWorkWeightBasePoints(w.approvedWeight || w.weight, pointSystem.basePoints) }})
                  </span>
                  <span v-if="w.priorityLevel === 'HIGH'" class="badge badge-priority-high">
                    Prioritas Tinggi
                  </span>
                  <span class="badge badge-info">{{ formatReason(w.reason) }}</span>
                </div>
              </div>

              <div class="form-group">
                <label class="form-label">Hasil Pencapaian *</label>
                <div class="outcome-options">
                  <label class="outcome-label" :class="{ selected: w.outcome === 'COMPLETED' }">
                    <input type="radio" :name="`w-outcome-${w.id}`" value="COMPLETED" v-model="w.outcome" :disabled="isFormLocked" />
                    <span>Selesai</span>
                  </label>
                  <label class="outcome-label" :class="{ selected: w.outcome === 'PARTIALLY_COMPLETED' }">
                    <input type="radio" :name="`w-outcome-${w.id}`" value="PARTIALLY_COMPLETED" v-model="w.outcome" :disabled="isFormLocked" />
                    <span>Sebagian</span>
                  </label>
                  <label class="outcome-label" :class="{ selected: w.outcome === 'NOT_COMPLETED' }">
                    <input type="radio" :name="`w-outcome-${w.id}`" value="NOT_COMPLETED" v-model="w.outcome" :disabled="isFormLocked" />
                    <span>Belum Selesai</span>
                  </label>
                  <label class="outcome-label" :class="{ selected: w.outcome === 'CANCELLED' }">
                    <input type="radio" :name="`w-outcome-${w.id}`" value="CANCELLED" v-model="w.outcome" :disabled="isFormLocked" />
                    <span>Dibatalkan</span>
                  </label>
                </div>
              </div>

              <!-- Pengingat sadar-peran (PIC vs Rekan Penolong) saat Blocker yang Dikerjakan pada Pekerjaan Tambahan ditandai Selesai -->
              <div
                v-if="w.outcome === 'COMPLETED' && w.resolvingBlockerId && isBlockerStillActive(w.resolvingBlockerId)"
                class="eod-blocker-reminder"
                data-testid="eod-resolving-blocker-reminder"
              >
                <span v-if="isUserAssignedOwnerOfBlocker(w.resolvingBlockerId)">
                  Pengerjaan harian ditandai selesai, namun tiket Blocker terkait masih terbuka. Kirim solusi resmi melalui tombol Selesaikan di Antrean Blocker agar Pelapor dapat menutup tiket.
                </span>
                <span v-else>
                  Pengerjaan harian ditandai selesai, namun tiket Blocker terkait masih terbuka. Catat kontribusi Anda melalui tombol Beri Bantuan di Antrean Blocker atau beri tahu PIC tiket terkait.
                </span>
                <AccessLink :to="`/blockers?ticketId=${w.resolvingBlockerId}`" class="link-inline">
                  Buka Tiket di Antrean Blocker &rarr;
                </AccessLink>
              </div>

              <!-- If CANCELLED: Reason & optional hindering blocker -->
              <div v-if="w.outcome === 'CANCELLED'" class="conditional-box">
                <label class="form-label">Alasan Pembatalan Pekerjaan Tambahan *</label>
                <textarea
                  v-model="w.outcomeReason"
                  class="input-control"
                  rows="2"
                  placeholder="Jelaskan alasan mengapa pekerjaan tambahan ini dibatalkan hari ini..."
                  :disabled="isFormLocked"
                  required
                ></textarea>

                <div class="mt-2 form-group">
                  <label class="form-label">Tiket Blocker Penyebab Hambatan (Opsional)</label>
                  <select
                    v-model="w.hinderedByBlockerId"
                    class="input-control"
                    :disabled="isFormLocked"
                    :data-testid="`eod-aw-hindered-blocker-${w.id}`"
                  >
                    <option value="">-- Tidak Terhambat Tiket Blocker --</option>
                    <option
                      v-for="blk in getHinderingBlockerOptionsForItem(w.resolvingBlockerId)"
                      :key="blk.id"
                      :value="blk.id"
                      :disabled="blk.disabled"
                    >
                      {{ blk.label }}{{ blk.disabled ? ' (Blocker yang sedang dikerjakan)' : '' }}
                    </option>
                  </select>
                  <p class="eod-blocker-hint">
                    Pilih jika tugas ini belum tuntas atau dibatalkan karena tertahan tiket Blocker aktif (membebaskan pengurangan keterlambatan tugas berlanjut).
                  </p>
                </div>
              </div>

              <!-- If NOT COMPLETED or PARTIALLY: Continuation Decision -->
              <div v-if="w.outcome === 'PARTIALLY_COMPLETED' || w.outcome === 'NOT_COMPLETED'" class="conditional-box">
                <label class="form-label">
                  {{ canContinueIntoOvertime(w.reason) ? 'Keputusan Kelanjutan Tugas *' : 'Keputusan Kelanjutan Tugas Besok *' }}
                </label>
                <div class="continuation-options">
                  <label class="cont-label" :class="{ selected: w.continuation === 'CONTINUE' }">
                    <input type="radio" :name="`w-cont-${w.id}`" value="CONTINUE" v-model="w.continuation" :disabled="isFormLocked" />
                    <span>
                      {{
                        canContinueIntoOvertime(w.reason)
                          ? 'Lanjutkan (Besok / Lembur Hari Ini)'
                          : 'Lanjutkan Besok (Tugas Berlanjut)'
                      }}
                    </span>
                  </label>
                  <label class="cont-label" :class="{ selected: w.continuation === 'DO_NOT_CONTINUE' }">
                    <input type="radio" :name="`w-cont-${w.id}`" value="DO_NOT_CONTINUE" v-model="w.continuation" :disabled="isFormLocked" />
                    <span>Tidak Dilanjutkan</span>
                  </label>
                </div>
                <p
                  v-if="canContinueIntoOvertime(w.reason)"
                  class="eod-continuation-overtime-hint"
                  :data-testid="`eod-aw-overtime-hint-${w.id}`"
                >
                  Jika ingin meneruskan tugas ini lewat lembur setelah jam kantor, pilih <strong>Lanjutkan</strong> lalu laporkan hasilnya di tab <strong>Laporan Lembur</strong>. Jika tuntas saat lembur, tugas otomatis tidak dibawa ke esok pagi.
                </p>

                <div class="mt-2 continuation-reason-group">
                  <label class="form-label">
                    {{ w.continuation === 'DO_NOT_CONTINUE' ? 'Alasan Tidak Dilanjutkan *' : 'Catatan Kelanjutan (Opsional)' }}
                  </label>
                  <textarea
                    v-model="w.continuationReason"
                    class="input-control"
                    rows="2"
                    :placeholder="
                      w.continuation === 'DO_NOT_CONTINUE'
                        ? 'Jelaskan alasan mengapa pekerjaan tambahan yang belum tuntas ini tidak dilanjutkan besok...'
                        : 'Opsional: catatan progres sisa atau rencana penuntasan untuk pengingat besok pagi...'
                    "
                    :disabled="isFormLocked"
                    :required="w.continuation === 'DO_NOT_CONTINUE'"
                  ></textarea>
                </div>

                <div class="mt-2 form-group">
                  <label class="form-label">Tiket Blocker Penyebab Hambatan (Opsional)</label>
                  <select
                    v-model="w.hinderedByBlockerId"
                    class="input-control"
                    :disabled="isFormLocked"
                    :data-testid="`eod-aw-hindered-blocker-${w.id}`"
                  >
                    <option value="">-- Tidak Terhambat Tiket Blocker --</option>
                    <option
                      v-for="blk in getHinderingBlockerOptionsForItem(w.resolvingBlockerId)"
                      :key="blk.id"
                      :value="blk.id"
                      :disabled="blk.disabled"
                    >
                      {{ blk.label }}{{ blk.disabled ? ' (Blocker yang sedang dikerjakan)' : '' }}
                    </option>
                  </select>
                  <p class="eod-blocker-hint">
                    Pilih jika tugas ini belum tuntas atau dibatalkan karena tertahan tiket Blocker aktif (membebaskan pengurangan keterlambatan tugas berlanjut).
                  </p>
                </div>
              </div>

              <!-- Klaim Kerja Tanggal Merah untuk Pekerjaan Tambahan (Lembur hari kerja dipindah ke Laporan Lembur) -->
              <div
                v-if="hasPositiveProgressOutcome(w.outcome) && !MISSED_MORNING_REASONS.has(w.reason) && (canShowTodayTimeClaimForAdditionalWork(w) || w.isHolidayWorkClaim)"
                class="eod-time-claim-box"
                :data-testid="`eod-aw-time-claim-${w.id}`"
              >
                <div v-if="w.overtimeWorkDate && String(w.overtimeWorkDate).split('T')[0] < workDate" class="eod-retro-note">
                  Klaim susulan untuk tanggal pengerjaan <strong>{{ String(w.overtimeWorkDate).split('T')[0] }}</strong>:
                </div>
                <template v-if="canShowTodayTimeClaimForAdditionalWork(w)">
                  <label
                    v-if="dayCategory === 'HOLIDAY_OPTIONAL_WORK'"
                    class="eod-time-claim-check"
                  >
                    <input
                      type="checkbox"
                      :checked="w.isHolidayWorkClaim"
                      :disabled="isFormLocked"
                      :data-testid="`eod-aw-holiday-checkbox-${w.id}`"
                      @change="toggleAwHoliday(w)"
                    />
                    <span>
                      <strong>Ajukan Klaim Kerja Tanggal Merah (+{{ pointSystem.holidayWorkBonusPoints }} poin)</strong> — Menunggu Persetujuan Atasan
                    </span>
                  </label>
                </template>
                <div v-if="w.isHolidayWorkClaim" class="eod-time-claim-note">
                  <input
                    v-model="w.holidayWorkNote"
                    type="text"
                    class="input-control"
                    placeholder="Keterangan kerja di tanggal merah (min. 5 karakter)..."
                    :disabled="isFormLocked"
                  />
                </div>
              </div>

              <!-- Bukti Sebelum (acuan) & Input Bukti Sesudah Pekerjaan Tambahan (Wajib Cerdas) -->
              <EvidenceBeforeAfterCard
                :before-evidences="w.beforeEvidences"
                :no-before-evidence-declared="w.noBeforeEvidenceDeclared"
                :show-after="false"
                compact
              />
              <div class="form-group mt-2">
                <EvidenceUploader
                  stage="AFTER"
                  v-model:files="w.afterFiles"
                  v-model:links="w.afterLinks"
                  :required="w.outcome === 'COMPLETED' || w.outcome === 'PARTIALLY_COMPLETED'"
                  :disabled="isFormLocked"
                />
              </div>
            </div>
          </div>

          <div v-else class="summary-list">
            <div
              v-for="(w, idx) in additionalWorks"
              :key="`summary-w-${w.id}`"
              class="eod-summary-card"
              :class="getSummaryBorderClass(w.outcome)"
            >
              <div class="summary-card-top">
                <div class="eval-title-group">
                  <span class="eval-idx">Tambahan #{{ idx + 1 }}</span>
                  <span class="badge" :class="getWorkWeightBadgeClass(w.approvedWeight || w.weight)">
                    {{ getWorkWeightLabel(w.approvedWeight || w.weight) }} (+{{ getWorkWeightBasePoints(w.approvedWeight || w.weight, pointSystem.basePoints) }})
                  </span>
                  <span v-if="w.priorityLevel === 'HIGH'" class="badge badge-priority-high">
                    Prioritas Tinggi
                  </span>
                  <span v-if="w.isOvertimeClaim" class="badge badge-time-claim">
                    Klaim Lembur (+{{ pointSystem.overtimeBonusPoints }})
                  </span>
                  <span v-if="w.isHolidayWorkClaim" class="badge badge-time-claim">
                    Klaim Tanggal Merah (+{{ pointSystem.holidayWorkBonusPoints }})
                  </span>
                  <span v-if="w.weightApprovalStatus === 'PENDING'" class="badge badge-warning">
                    Menunggu Persetujuan Atasan
                  </span>
                  <span class="badge badge-info">{{ formatReason(w.reason) }}</span>
                </div>
                <span class="badge" :class="getOutcomeBadgeClass(w.outcome)">
                  {{ formatOutcomeLabel(w.outcome) }}
                </span>
              </div>
              <p class="summary-task-text">{{ w.taskText }}</p>
              <div
                v-if="w.resolvingBlockerId || (w.outcome !== 'COMPLETED' && w.hinderedByBlockerId)"
                class="summary-meta-grid"
              >
                <div v-if="w.resolvingBlockerId" class="summary-meta-row">
                  <span class="summary-meta-label">Blocker Dikerjakan:</span>
                  <span class="summary-meta-val">{{ formatBlockerCodeBadge(w.resolvingBlockerId) }}</span>
                </div>
                <div v-if="w.outcome !== 'COMPLETED' && w.hinderedByBlockerId" class="summary-meta-row">
                  <span class="summary-meta-label">Terhambat Blocker:</span>
                  <span class="summary-meta-val">{{ formatBlockerCodeBadge(w.hinderedByBlockerId) }}</span>
                </div>
              </div>
              <div
                v-if="w.outcome === 'PARTIALLY_COMPLETED' || w.outcome === 'NOT_COMPLETED' || w.outcome === 'CANCELLED'"
                class="summary-meta-grid"
              >
                <template v-if="w.outcome === 'PARTIALLY_COMPLETED' || w.outcome === 'NOT_COMPLETED'">
                  <div class="summary-meta-row">
                    <span class="summary-meta-label">Tindak Lanjut:</span>
                    <span class="summary-meta-val">{{ formatContinuationLabel(w.continuation, w.reason) }}</span>
                  </div>
                  <div v-if="w.continuationReason" class="summary-meta-row">
                    <span class="summary-meta-label">{{ w.continuation === 'DO_NOT_CONTINUE' ? 'Alasan Tidak Dilanjutkan:' : 'Catatan Kelanjutan:' }}</span>
                    <span class="summary-meta-val">{{ w.continuationReason }}</span>
                  </div>
                </template>
                <div v-else-if="w.outcome === 'CANCELLED'" class="summary-meta-row">
                  <span class="summary-meta-label">Alasan Pembatalan:</span>
                  <span class="summary-meta-val">{{ w.outcomeReason || '-' }}</span>
                </div>
              </div>

              <div
                v-if="(w.isOvertimeClaim && w.overtimeNote) || (w.isHolidayWorkClaim && w.holidayWorkNote)"
                class="summary-meta-grid"
              >
                <div v-if="w.isOvertimeClaim && w.overtimeNote" class="summary-meta-row">
                  <span class="summary-meta-label">Keterangan Lembur:</span>
                  <span class="summary-meta-val">{{ w.overtimeNote }}</span>
                </div>
                <div v-if="w.isHolidayWorkClaim && w.holidayWorkNote" class="summary-meta-row">
                  <span class="summary-meta-label">Keterangan Tanggal Merah:</span>
                  <span class="summary-meta-val">{{ w.holidayWorkNote }}</span>
                </div>
              </div>

              <EvidenceBeforeAfterCard
                :before-evidences="w.beforeEvidences"
                :after-evidences="w.afterEvidences"
                :no-before-evidence-declared="w.noBeforeEvidenceDeclared"
                :show-after="true"
                compact
              />
            </div>
          </div>
        </div>
      </section>

      <!-- Final Daily Self-Reflection Status (Hak Opsi GREEN Bebas & Humanis) -->
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="kicker">Refleksi Mandiri Akhir Hari</div>
            <h2>Status Refleksi Akhir Hari Ini (Final Daily Status)</h2>
          </div>
          <span class="badge badge-active">Penilaian Otonom Karyawan</span>
        </div>
        <div class="panel-body">
          <template v-if="!isFormLocked">
            <p class="reflection-desc">
              Bagaimana penilaian mandiri Anda terhadap pencapaian kerja secara keseluruhan hari ini? Anda memiliki hak penuh untuk menentukan status refleksi hari ini secara jujur dan transparan demi pembelajaran bersama tim.
            </p>

            <!-- Saran Status Sistem (FR-13, informasi non-pengunci) -->
            <div
              v-if="statusSuggestion"
              class="suggestion-box"
              :class="`suggestion-${statusSuggestion.status.toLowerCase()}`"
              data-testid="status-suggestion-box"
            >
              <div class="suggestion-header">
                <Info :size="16" />
                <span>Saran Status Sistem:</span>
                <span
                  class="badge"
                  :class="
                    statusSuggestion.status === 'GREEN'
                      ? 'badge-active'
                      : statusSuggestion.status === 'AMBER'
                        ? 'badge-warning'
                        : 'badge-danger'
                  "
                >
                  {{ formatRiskCode(statusSuggestion.status) }}
                </span>
              </div>
              <p class="suggestion-reason">
                {{ statusSuggestion.reason }}
                <span class="suggestion-note">Anda tetap bebas menentukan status refleksi akhir sesuai kondisi aktual.</span>
              </p>
            </div>

            <div class="status-selection-grid">
              <label class="status-select-card green" :class="{ selected: finalDailyStatus === 'GREEN' }">
                <input type="radio" value="GREEN" v-model="finalDailyStatus" :disabled="isFormLocked" />
                <div class="status-card-header">
                  <CheckCircle2 :size="20" class="text-green" />
                  <span class="status-name">GREEN</span>
                </div>
                <p class="status-summary">
                  Target hari ini tercapai memuaskan atau terkendali mandiri.
                </p>
              </label>

              <label class="status-select-card amber" :class="{ selected: finalDailyStatus === 'AMBER' }">
                <input type="radio" value="AMBER" v-model="finalDailyStatus" :disabled="isFormLocked" />
                <div class="status-card-header">
                  <AlertCircle :size="20" class="text-amber" />
                  <span class="status-name">YELLOW</span>
                </div>
                <p class="status-summary">
                  Terdapat kendala dependensi atau tugas berlanjut berulang yang perlu atensi tim.
                </p>
              </label>

              <label class="status-select-card red" :class="{ selected: finalDailyStatus === 'RED' }">
                <input type="radio" value="RED" v-model="finalDailyStatus" :disabled="isFormLocked" />
                <div class="status-card-header">
                  <AlertTriangle :size="20" class="text-red" />
                  <span class="status-name">RED</span>
                </div>
                <p class="status-summary">
                  Kendala kritis tidak terselesaikan dan membutuhkan intervensi langsung atasan.
                </p>
              </label>
            </div>

            <!-- Penjelasan Risiko / Kendala Hari Ini (Wajib jika AMBER atau RED, FR-10) -->
            <div
              v-if="requiresRiskExplanation"
              class="field-group risk-explanation-group"
              style="margin-top: 20px;"
              data-testid="daily-risk-explanation-group"
            >
              <label class="form-label" for="daily-risk-explanation">
                <span>Penjelasan Risiko / Kendala Hari Ini *</span>
                <span class="field-sub-inline" style="font-weight: normal; font-size: 12px; color: var(--color-text-secondary); margin-left: 6px;">
                  (Wajib minimal 10 karakter saat memilih YELLOW / RED)
                </span>
              </label>
              <textarea
                id="daily-risk-explanation"
                v-model="dailyRiskExplanation"
                class="input-control"
                rows="3"
                placeholder="Jelaskan faktor kendala, hambatan, atau risiko utama yang memengaruhi hasil kerja hari ini secara keseluruhan..."
                :disabled="isFormLocked"
                required
              ></textarea>
              <span class="field-sub" style="font-size: 12px; color: var(--color-text-secondary); margin-top: 4px; display: block;">
                Karakter terisi: {{ dailyRiskExplanation.trim().length }} / minimal 10 karakter. Catatan ini menjelaskan kondisi risiko tingkat harian dan terpisah dari catatan pagi per tugas.
              </span>
            </div>

            <!-- Field Tomorrow Priority (Opsional) -->
            <div class="field-group" style="margin-top: 20px;">
              <label class="form-label" for="tomorrow-priority-input">
                <span>Prioritas Esok Hari (Tomorrow Priority)</span>
                <span class="field-sub-inline" style="font-weight: normal; font-size: 12px; color: var(--color-text-secondary); margin-left: 6px;">(Opsional)</span>
              </label>
              <textarea
                id="tomorrow-priority-input"
                v-model="tomorrowPriority"
                class="input-control"
                rows="2"
                placeholder="Tuliskan catatan fokus atau prioritas yang perlu langsung ditangani pada awal hari kerja berikutnya..."
                :disabled="isFormLocked"
              ></textarea>
              <span class="field-sub" style="font-size: 12px; color: var(--color-text-secondary); margin-top: 4px; display: block;">
                Catatan ini akan otomatis muncul sebagai banner pengingat konteks di bagian atas formulir Morning Commitment esok hari. Bersifat murni referensi dan tidak menjadi komitmen otomatis.
              </span>
            </div>
          </template>

          <template v-else>
            <div
              class="final-status-summary-card"
              :class="getFinalStatusInfo(hasSubmittedEod ? finalDailyStatus : null).cardClass"
            >
              <div class="final-status-summary-header">
                <span class="final-status-summary-title">
                  {{ getFinalStatusInfo(hasSubmittedEod ? finalDailyStatus : null).label }}
                </span>
                <span
                  class="badge"
                  :class="getFinalStatusInfo(hasSubmittedEod ? finalDailyStatus : null).badgeClass"
                >
                  {{ hasSubmittedEod ? formatRiskCode(finalDailyStatus) : 'TERKUNCI' }}
                </span>
              </div>
              <p class="final-status-summary-desc">
                {{ getFinalStatusInfo(hasSubmittedEod ? finalDailyStatus : null).desc }}
              </p>
            </div>

            <div
              v-if="hasSubmittedEod && (finalDailyStatus === 'AMBER' || finalDailyStatus === 'RED' || dailyRiskExplanation.trim())"
              class="tomorrow-priority-readonly"
              data-testid="daily-risk-readonly"
            >
              <div class="tomorrow-priority-label">Penjelasan Risiko / Kendala Hari Ini</div>
              <p class="tomorrow-priority-value" :class="{ muted: !dailyRiskExplanation.trim() }">
                {{ dailyRiskExplanation.trim() || 'Tidak ada catatan penjelasan risiko yang tersimpan.' }}
              </p>
            </div>

            <div class="tomorrow-priority-readonly">
              <div class="tomorrow-priority-label">Prioritas Esok Hari (Tomorrow Priority)</div>
              <p class="tomorrow-priority-value" :class="{ muted: !tomorrowPriority.trim() }">
                {{ tomorrowPriority.trim() || 'Tidak ada catatan prioritas esok hari yang ditambahkan.' }}
              </p>
            </div>
          </template>
        </div>
      </section>

      <!-- Konfirmasi Inline Ketidaksesuaian Saran Status (FR-14, tetap menjamin hak pilih GREEN DEC-003) -->
      <div
        v-if="!isFormLocked && showMismatchConfirm && statusSuggestion"
        class="mismatch-confirm-box"
        role="alertdialog"
        aria-labelledby="mismatch-confirm-title"
        data-testid="status-mismatch-confirm"
      >
        <div class="mismatch-confirm-content">
          <AlertTriangle :size="20" class="text-amber" />
          <div>
            <h3 id="mismatch-confirm-title">Konfirmasi Pilihan Status Akhir Hari</h3>
            <p>
              Sistem menyarankan status <strong>{{ formatRiskCode(statusSuggestion.status) }}</strong> ({{ statusSuggestion.reason.replace(/\.$/, '') }}), sedangkan Anda memilih <strong>{{ formatRiskCode(finalDailyStatus) }}</strong>. Anda tetap dapat mengirim dengan status <strong>{{ formatRiskCode(finalDailyStatus) }}</strong> jika sudah yakin, atau sesuaikan ke saran sistem.
            </p>
          </div>
        </div>
        <div class="mismatch-actions">
          <button
            type="button"
            class="btn btn-secondary"
            data-testid="btn-apply-suggested-status"
            @click="finalDailyStatus = statusSuggestion.status; showMismatchConfirm = false"
          >
            Ubah ke Saran ({{ formatRiskCode(statusSuggestion.status) }})
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="submitting"
            data-testid="btn-confirm-keep-status"
            @click="submitEod(true)"
          >
            Tetap Kirim sebagai {{ formatRiskCode(finalDailyStatus) }}
          </button>
        </div>
      </div>

      <!-- Action Footer -->
      <div v-if="!isFormLocked" class="action-footer">
        <div class="footer-info">
          <span class="footer-info-text">
            Pastikan hasil evaluasi telah diverifikasi sebelum jam penguncian {{ eodLockCutoff }} WIB.
          </span>
          <div v-if="draftSavedAt" class="draft-status-row" data-testid="eod-draft-saved-status">
            <span class="badge badge-info">
              Draf tersimpan pukul {{ formatTime(draftSavedAt) }}
            </span>
            <button
              type="button"
              class="btn-link-reset"
              data-testid="btn-clear-eod-draft"
              @click="clearLocalDraft(false)"
            >
              Reset Draf
            </button>
          </div>
        </div>
        <div class="footer-btns">
          <button
            id="btn-save-eod-draft"
            data-testid="btn-save-eod-draft"
            type="button"
            class="btn btn-secondary"
            :disabled="submitting"
            @click="saveLocalDraft(false)"
          >
            <Save :size="15" />
            <span>Simpan Draf</span>
          </button>
          <button
            id="btn-submit-eod"
            data-testid="btn-submit-eod"
            type="button"
            class="btn btn-primary"
            :disabled="submitting"
            @click="submitEod(false)"
          >
            <span>{{ submitting ? 'Mengirim...' : 'Kirim Evaluasi EOD' }}</span>
          </button>
        </div>
      </div>

      <!-- Success Banner -->
      <div v-if="isSubmittedSuccess" class="post-submit-panel">
        <div class="post-submit-header">
          <CheckCircle2 :size="22" class="text-green" />
          <div>
            <h3>Evaluasi EOD Berhasil Disimpan</h3>
            <p>Hari kerja Anda telah ditutup secara resmi. Terima kasih atas dedikasi dan akuntabilitas Anda hari ini!</p>
          </div>
        </div>
        <div class="submitted-banner-actions">
          <AccessLink
            v-if="dayCategory === 'REGULAR_WORKDAY'"
            to="/daily/overtime"
            class="btn btn-secondary history-btn"
            data-testid="btn-eod-success-open-overtime"
          >
            <span>Ada lembur malam ini? Buka Laporan Lembur</span>
          </AccessLink>
          <AccessLink to="/daily/history" class="btn btn-secondary history-btn">
            <span>Lihat Ringkasan Riwayat Akuntabilitas &rarr;</span>
          </AccessLink>
        </div>
      </div>
      </template>
    </main>
  </div>
</template>

<style scoped>
.daily-layout {
  min-height: 100vh;
  max-width: 100%;
  overflow-x: hidden;
  background-color: var(--color-canvas);
  display: flex;
  flex-direction: column;
}

.topbar {
  height: 56px;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-badge {
  background: var(--color-brand-primary);
  color: #fff;
  font-weight: 800;
  font-size: 13px;
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  justify-content: center;
}

.brand-title {
  font-weight: 700;
  font-size: 15px;
  color: var(--color-text-primary);
}

.breadcrumb {
  font-size: 13px;
  color: var(--color-text-secondary);
}

.topbar-right {
  display: flex;
  gap: 14px;
}

.nav-btn {
  font-size: 13px;
  color: var(--color-text-secondary);
  text-decoration: none;
  font-weight: 600;
  padding: 6px 12px;
  border-radius: var(--radius-sm);
}

.nav-btn:hover {
  background: var(--color-surface-subtle);
  color: var(--color-brand-primary);
}

.workflow-bar {
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
}

.step-items {
  display: flex;
  gap: 32px;
}

.workflow-actions {
  display: flex;
  align-items: center;
}

.btn-report-blocker {
  height: 34px;
  padding: 0 12px;
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  color: var(--color-text-primary);
  font-weight: 600;
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  text-decoration: none;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
  white-space: nowrap;
}

.btn-report-blocker:hover {
  background: var(--color-surface-subtle);
  border-color: var(--color-brand-primary);
  color: var(--color-brand-primary);
  text-decoration: none;
}

.step-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary);
  text-decoration: none;
  border-bottom: 2px solid transparent;
}

.step-item.active {
  color: var(--color-brand-primary);
  border-bottom-color: var(--color-brand-primary);
}

.step-num {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--color-surface-subtle);
  color: var(--color-text-secondary);
  font-size: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.step-item.active .step-num {
  background: var(--color-brand-primary);
  color: #fff;
}

.main-content {
  max-width: 960px;
  width: 100%;
  margin: 0 auto;
  padding: 28px 24px 64px;
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.page-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}

.page-heading h1 {
  font-size: 24px;
  font-weight: 800;
  color: var(--color-text-primary);
  margin-bottom: 6px;
}

.subtitle {
  font-size: 14px;
  color: var(--color-text-secondary);
  line-height: 1.5;
}

.blocker-cta {
  color: var(--color-status-amber-fg);
  border-color: var(--color-status-amber-border);
  background: var(--color-status-amber-bg);
  flex-shrink: 0;
}

.panel {
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.panel-head {
  padding: 16px 20px;
  border-bottom: 1px solid var(--color-border-subtle);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.kicker {
  font-size: 11px;
  font-weight: 700;
  color: var(--color-brand-primary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-bottom: 4px;
}

.panel-head h2 {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.panel-body {
  padding: 20px;
}

.context-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
}

.context-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.context-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.context-value {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.context-value.mono {
  font-family: var(--font-mono);
}

.alert-banner {
  padding: 14px 18px;
  border-radius: var(--radius-sm);
  display: flex;
  gap: 12px;
  align-items: flex-start;
  font-size: 13px;
  line-height: 1.5;
}

.alert-banner.submitted {
  background: var(--color-status-green-bg);
  border: 1px solid var(--color-status-green-border);
  color: var(--color-status-green-fg);
}

.submitted-banner-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

.submitted-banner-title {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.submitted-banner-desc {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.4;
}

.submitted-banner-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 8px;
}

.btn-sm {
  padding: 5px 12px;
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  text-decoration: none;
  width: fit-content;
}

.alert-banner.locked {
  background: var(--color-status-neutral-bg);
  border: 1px solid var(--color-status-neutral-border);
  color: var(--color-status-neutral-fg);
}

.eval-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.eval-card {
  background: var(--color-canvas);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.eval-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.eval-title-group {
  display: flex;
  align-items: center;
  gap: 10px;
}

.eval-idx {
  font-weight: 800;
  font-size: 14px;
  color: var(--color-brand-primary);
}

.eval-task {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary);
}

.badges-row {
  display: flex;
  gap: 8px;
}

.outcome-options {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}

.outcome-label {
  padding: 10px 12px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: #fff;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.outcome-label input {
  display: none;
}

.outcome-label.selected {
  border-color: var(--color-brand-primary);
  background: var(--color-brand-tint);
  color: var(--color-brand-primary);
}

.conditional-box {
  background: #fff;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-sm);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.continuation-options {
  display: flex;
  gap: 12px;
}

.cont-label {
  padding: 8px 12px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
}

.cont-label input {
  display: none;
}

.cont-label.selected {
  border-color: #f59e0b;
  background: #fef3c7;
  color: #92400e;
}

.mt-2 {
  margin-top: 8px;
}

.continuation-reason-group {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

/* Status Reflection Cards */
.reflection-desc {
  font-size: 13px;
  color: var(--color-text-secondary);
  margin-bottom: 16px;
}

.status-selection-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

.status-select-card {
  padding: 18px 20px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: #fff;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: all 0.15s ease;
}

.status-select-card input {
  display: none;
}

.status-card-header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.status-name {
  font-size: 16px;
  font-weight: 800;
}

.status-summary {
  font-size: 12px;
  color: var(--color-text-secondary);
  line-height: 1.45;
}

.status-select-card.green.selected {
  border-color: #22c55e;
  background: var(--color-status-green-bg);
  box-shadow: 0 4px 12px rgba(34, 197, 94, 0.15);
}

.status-select-card.green .status-name {
  color: var(--color-status-green-fg);
}

.status-select-card.amber.selected {
  border-color: #f59e0b;
  background: var(--color-status-amber-bg);
  box-shadow: 0 4px 12px rgba(245, 158, 11, 0.15);
}

.status-select-card.amber .status-name {
  color: var(--color-status-amber-fg);
}

.status-select-card.red.selected {
  border-color: #ef4444;
  background: var(--color-status-red-bg);
  box-shadow: 0 4px 12px rgba(239, 68, 68, 0.15);
}

.status-select-card.red .status-name {
  color: var(--color-status-red-fg);
}

.action-footer {
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  padding: 16px 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.footer-info {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: var(--color-text-secondary);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.footer-info-text {
  line-height: 1.4;
}

.draft-status-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.btn-link-reset {
  background: none;
  border: none;
  padding: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-status-red-fg);
  cursor: pointer;
  text-decoration: underline;
}

.btn-link-reset:hover {
  opacity: 0.8;
}

.footer-btns {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 16px;
  font-size: 13px;
  font-weight: 600;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  cursor: pointer;
}

.btn-primary {
  background: var(--color-brand-primary);
  color: #fff;
}

.btn-primary:hover {
  background: var(--color-brand-hover);
}

.btn-secondary {
  background: #fff;
  border-color: var(--color-border-subtle);
  color: var(--color-text-primary);
}

.btn-secondary:hover {
  background: var(--color-surface-subtle);
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-label {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-primary);
}

.input-control {
  width: 100%;
  box-sizing: border-box;
  font-family: inherit;
  padding: 9px 12px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  font-size: 13px;
  background: #fff;
  color: var(--color-text-primary);
}

textarea.input-control {
  resize: vertical;
  min-height: 64px;
  line-height: 1.5;
}

.input-control:focus {
  outline: none;
  border-color: var(--color-brand-primary);
}

.badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
}

.badge-info {
  background: #e0f2fe;
  color: #0369a1;
}

.badge-ontime {
  background: var(--color-timing-ontime-bg);
  color: var(--color-timing-ontime-fg);
  border: 1px solid var(--color-timing-ontime-border);
}

.badge-late {
  background: var(--color-timing-late-bg);
  color: var(--color-timing-late-fg);
  border: 1px solid var(--color-timing-late-border);
}

.badge-active {
  background: var(--color-status-green-bg);
  color: var(--color-status-green-fg);
}

.badge-warning {
  background: var(--color-status-amber-bg);
  color: var(--color-status-amber-fg);
}

.badge-danger {
  background: var(--color-status-red-bg);
  color: var(--color-status-red-fg);
}

.badge-neutral {
  background: var(--color-status-neutral-bg);
  color: var(--color-status-neutral-fg);
}

.text-green { color: #166534; }
.text-amber { color: #92400e; }
.text-red { color: #991b1b; }

.post-submit-panel {
  background: var(--color-surface);
  border: 1px solid var(--color-status-green-border);
  border-radius: var(--radius-md);
  padding: 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.post-submit-panel .btn {
  white-space: nowrap;
  flex-shrink: 0;
}

.post-submit-header {
  display: flex;
  gap: 12px;
  align-items: center;
}

.post-submit-header h3 {
  font-size: 16px;
  font-weight: 700;
  color: var(--color-brand-primary);
}

.post-submit-header p {
  font-size: 13px;
  color: var(--color-text-secondary);
}

.toast-popup {
  position: fixed;
  top: 24px;
  right: 24px;
  padding: 12px 18px;
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  font-weight: 600;
  z-index: 1000;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.toast-popup.success {
  background: var(--color-status-green-bg);
  color: var(--color-status-green-fg);
  border: 1px solid var(--color-status-green-border);
}

.toast-popup.error {
  background: var(--color-status-red-bg);
  color: var(--color-status-red-fg);
  border: 1px solid var(--color-status-red-border);
}

/* Read-Only Summary Cards (IMP-045) */
.summary-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.eod-summary-card {
  border: 1px solid var(--color-border);
  border-left-width: 4px;
  border-radius: var(--radius-md);
  padding: 14px 16px;
  background: var(--color-surface);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.summary-card-green {
  border-left-color: var(--color-status-green-fg);
}

.summary-card-amber {
  border-left-color: var(--color-status-amber-fg);
}

.summary-card-red {
  border-left-color: var(--color-status-red-fg);
}

.summary-card-neutral {
  border-left-color: var(--color-border-strong, var(--color-border));
}

.summary-card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.summary-task-text {
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  color: var(--color-text-primary);
  line-height: 1.45;
}

.summary-meta-grid {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 8px;
  border-top: 1px dashed var(--color-border);
  font-size: 13px;
}

.summary-meta-row {
  display: flex;
  gap: 8px;
  align-items: baseline;
  flex-wrap: wrap;
}

.summary-meta-label {
  color: var(--color-text-secondary);
  font-weight: 500;
  min-width: 125px;
}

.summary-meta-val {
  color: var(--color-text-primary);
}

.final-status-summary-card {
  border: 1px solid var(--color-border);
  border-left-width: 4px;
  border-radius: var(--radius-md);
  padding: 16px;
  background: var(--color-surface-subtle);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.final-status-summary-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.final-status-summary-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary);
}

.final-status-summary-desc {
  margin: 0;
  font-size: 13px;
  color: var(--color-text-secondary);
  line-height: 1.45;
}

.tomorrow-priority-readonly {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tomorrow-priority-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.tomorrow-priority-value {
  margin: 0;
  font-size: 13px;
  color: var(--color-text-primary);
  line-height: 1.5;
  white-space: pre-wrap;
}

.tomorrow-priority-value.muted {
  color: var(--color-text-secondary);
  font-style: italic;
}

.alert-banner.leave {
  background: var(--color-status-green-bg, #E6F4EE);
  border: 1px solid var(--color-status-green-border, #A7F3D0);
  color: var(--color-status-green-fg, #065F46);
}

.leave-banner-reason {
  font-size: 12px;
  color: var(--color-text-secondary);
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 6px 10px;
  margin-top: 4px;
}

.leave-notice-box {
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-top: 8px;
}

.leave-notice-content {
  display: flex;
  gap: 16px;
  align-items: flex-start;
}

.leave-notice-text h3 {
  margin: 0 0 6px;
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.leave-notice-text p {
  margin: 0 0 10px;
  font-size: 13px;
  color: var(--color-text-secondary);
  line-height: 1.5;
}

.leave-notice-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 12px;
  color: var(--color-text-secondary);
  background: var(--color-surface-subtle);
  padding: 8px 12px;
  border-radius: var(--radius-sm);
}

.leave-notice-actions {
  display: flex;
  gap: 10px;
}

.alert-box {
  background: var(--color-status-amber-bg);
  border: 1px solid var(--color-status-amber-border);
  border-radius: var(--radius-sm);
  padding: 16px 20px;
  display: flex;
  gap: 14px;
  align-items: center;
  color: var(--color-status-amber-fg);
  font-size: 13px;
}

.alert-link {
  margin-left: 8px;
  font-weight: 700;
  color: inherit;
  text-decoration: underline;
}

.alert-banner.info {
  background: var(--color-timing-ontime-bg);
  border: 1px solid var(--color-timing-ontime-border);
  color: var(--color-timing-ontime-fg);
}

.alert-icon-info {
  flex-shrink: 0;
  margin-top: 2px;
}

.suggestion-box {
  border-radius: var(--radius-sm);
  padding: 12px 16px;
  margin-bottom: 16px;
  border: 1px solid var(--color-border-subtle);
  background: var(--color-surface-subtle);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.suggestion-box.suggestion-red {
  background: var(--color-status-red-bg);
  border-color: var(--color-status-red-border);
  color: var(--color-status-red-fg);
}

.suggestion-box.suggestion-amber {
  background: var(--color-status-amber-bg);
  border-color: var(--color-status-amber-border);
  color: var(--color-status-amber-fg);
}

.suggestion-box.suggestion-green {
  background: var(--color-status-green-bg);
  border-color: var(--color-status-green-border);
  color: var(--color-status-green-fg);
}

.suggestion-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
}

.suggestion-reason {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--color-text-primary);
}

.suggestion-note {
  margin-left: 6px;
  color: var(--color-text-secondary);
}

.risk-explanation-group {
  background: var(--color-canvas);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 14px 16px;
}

.mismatch-confirm-box {
  background: var(--color-status-amber-bg);
  border: 1px solid var(--color-status-amber-border);
  border-radius: var(--radius-md);
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.mismatch-confirm-content {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.mismatch-confirm-content h3 {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 700;
  color: var(--color-status-amber-fg);
}

.mismatch-confirm-content p {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-text-primary);
}

.mismatch-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  flex-wrap: wrap;
}

@media (max-width: 768px) {
  .workflow-bar {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    padding: 10px 16px;
  }

  .step-items {
    gap: 10px 16px;
    flex-wrap: wrap;
  }

  .step-item {
    padding: 6px 0;
    font-size: 12.5px;
  }

  .workflow-actions {
    justify-content: flex-start;
  }

  .main-content {
    padding: 20px 16px 48px;
  }

  .panel {
    min-width: 0;
    max-width: 100%;
  }

  .panel-head {
    flex-wrap: wrap;
    gap: 8px;
    padding: 14px 16px;
  }

  .panel-body {
    padding: 16px;
  }

  .context-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .context-item {
    min-width: 0;
  }

  .eval-header {
    flex-wrap: wrap;
    gap: 8px;
  }

  .outcome-options {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .continuation-options {
    flex-wrap: wrap;
  }

  .status-selection-grid {
    grid-template-columns: 1fr;
  }

  .action-footer,
  .post-submit-panel {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
  }

  .footer-btns {
    justify-content: flex-end;
    flex-wrap: wrap;
  }

  .post-submit-panel .btn {
    white-space: normal;
    justify-content: center;
    text-align: center;
  }

  .mismatch-actions {
    flex-direction: column;
    align-items: stretch;
  }

  .toast-popup {
    left: 16px;
    right: 16px;
    top: 16px;
  }
}
.badge-carryover-recurring {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #FFEDD5;
  color: #9A3412;
  border: 1px solid #FDBA74;
  font-weight: 700;
}

.recurring-carryover-card {
  border-left: 4px solid #EA580C !important;
  box-shadow: 0 2px 10px rgba(234, 88, 12, 0.08);
}

.carryover-recurring-alert {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 11px;
  border-radius: 8px;
  background: #FFF7ED;
  border: 1px solid #FDBA74;
  color: #9A3412;
  font-size: 0.78rem;
  font-weight: 600;
  margin-bottom: 10px;
}

.carryover-recurring-resolved {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 11px;
  border-radius: 8px;
  background: #ECFDF5;
  border: 1px solid #A7F3D0;
  color: #065F46;
  font-size: 0.78rem;
  font-weight: 600;
  margin-bottom: 10px;
}

.eod-time-claim-box {
  background: #f8fafc;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 10px;
}

.eod-time-claim-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--color-text-primary);
  cursor: pointer;
}

.eod-retro-note {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.badge-weight-low {
  background: #f1f5f9;
  color: #334155;
  border: 1px solid #cbd5e1;
}

.badge-weight-medium {
  background: #eff6ff;
  color: #1d4ed8;
  border: 1px solid #bfdbfe;
}

.badge-weight-high {
  background: #fef3c7;
  color: #b45309;
  border: 1px solid #fcd34d;
}

.badge-weight-very-high {
  background: #fce7f3;
  color: #be185d;
  border: 1px solid #f9a8d4;
}

.badge-priority-high {
  background: #ffedd5;
  color: #c2410c;
  border: 1px solid #fdba74;
}

.badge-time-claim {
  background: #ede9fe;
  color: #5b21b6;
  border: 1px solid #c4b5fd;
}

.eod-blocker-hint {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--color-text-secondary);
  line-height: 1.4;
}

.eod-blocker-reminder {
  margin-top: 8px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--color-surface-subtle);
  border: 1px solid var(--color-border-strong);
  font-size: 12.5px;
  color: var(--color-text-primary);
  line-height: 1.45;
}

.eod-blocker-reminder .link-inline {
  color: var(--color-brand-primary);
  font-weight: 700;
  margin-left: 4px;
}

.eod-continuation-overtime-hint {
  margin: 8px 0 0;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: #f5f3ff;
  border: 1px solid #ddd6fe;
  font-size: 12px;
  color: #4c1d95;
  line-height: 1.45;
}

</style>
