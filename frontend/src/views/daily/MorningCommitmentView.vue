<script setup lang="ts">
import ToastPopup from '../../components/ToastPopup.vue';
import TopBar from '../../components/TopBar.vue';
import AccessLink from '../../components/AccessLink.vue';
import BackToTopButton from '../../components/BackToTopButton.vue';
import EvidenceUploader from '../../components/EvidenceUploader.vue';
import EvidenceBeforeAfterCard from '../../components/EvidenceBeforeAfterCard.vue';
import DivisionWeightExamplesPanel from '../../components/DivisionWeightExamplesPanel.vue';
import AiWeightSuggestBox from '../../components/AiWeightSuggestBox.vue';
import type { WorkEvidenceItem } from '../../utils/evidenceUrl';
import {
  DEFAULT_POINT_SYSTEM_SUMMARY,
  WORK_WEIGHT_OPTIONS,
  getPriorityBonusPoints,
  getWorkWeightBadgeClass,
  getWorkWeightBasePoints,
  getWorkWeightLabel,
  normalizePriorityLevel,
  normalizeWorkWeight,
  type DivisionExamplesSummary,
  type PointSystemSummary,
  type TaskPriorityKey,
  type WorkWeightKey,
} from '../../utils/workWeight';
import { useAuthStore } from '../../stores/auth';
import { getPromptHintForFunction, resolveUserFunction } from '../../config/prompts';
import {
  filterAndSortResolvingBlockers,
  formatBlockerShortTitle,
  formatHinderingBlockerOptionLabel,
  formatResolvingBlockerOptionLabel,
  sortHinderingBlockers,
} from '../../utils/blockerOptionLabels';
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { apiClient } from '../../api/client';
import { formatTimeWib, formatDateSpanWib, formatDateWib, formatWeekdayDateWib } from '../../utils/dateTime';
import {
  formatCarryOverBadgeLabel,
  formatCarryOverReminder,
  isRecurringCarryOver,
} from '../../utils/carryOver';
import {
  Clock,
  Lock,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Link as LinkIcon,
  ExternalLink,
  Copy,
  ChevronDown,
  ChevronUp,
  CalendarCheck,
  Check,
  Bookmark,
  Save,
} from 'lucide-vue-next';

interface CommitmentSlot {
  taskText: string;
  referenceLink: string;
  projectCode: string;
  resolvingBlockerId: string;
  linkedBlockerId: string;
  initialRisk: 'GREEN' | 'AMBER' | 'RED';
  knownBlockerNote: string;
  supportNeeded: string;
  weight: WorkWeightKey;
  priorityLevel: TaskPriorityKey;
  originCommitmentId?: string;
  originAdditionalWorkId?: string;
  originOvertimeReportId?: string;
  carryOverDaysCount: number;
  beforeFiles: WorkEvidenceItem[];
  beforeLinks: string[];
  beforeEvidences: WorkEvidenceItem[];
  afterEvidences: WorkEvidenceItem[];
  noBeforeEvidenceDeclared: boolean;
}

interface ProjectOption {
  projectCode: string;
  projectName: string;
}

interface ActiveBlockerOption {
  id: string;
  code: string;
  description: string;
  severity: string;
  projectCodeReference: string | null;
  status: string;
  raisedByUserId?: string | null;
  assignedOwnerId?: string | null;
  isReporter?: boolean;
  isAssignedOwner?: boolean;
}

interface CarryOverDraft {
  draftKey?: string;
  originType?: 'COMMITMENT' | 'ADDITIONAL_WORK' | 'OVERTIME_REPORT';
  originCommitmentId?: string | null;
  originAdditionalWorkId?: string | null;
  originOvertimeReportId?: string | null;
  taskText: string;
  referenceLink: string | null;
  projectCode?: string | null;
  resolvingBlockerId?: string | null;
  linkedBlockerId?: string | null;
  weight?: WorkWeightKey;
  priorityLevel?: TaskPriorityKey;
  carryOverDaysCount: number;
  suggestedRisk: 'GREEN' | 'AMBER' | 'RED';
  isAmberWarningAdvised: boolean;
  continuationReason?: string | null;
}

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

const route = useRoute();
const router = useRouter();

// State
const loading = ref(false);
const hasLoadedContext = ref(false);
const submitting = ref(false);
const workDate = ref('');
const currentTime = ref('');
const isMorningLocked = ref(false);
const isLate = ref(false);
const morningOnTimeCutoff = ref('09:00');
const morningLockCutoff = ref('09:30');
const morningSubmittedAt = ref<string | null>(null);
const dayCategory = ref<
  'REGULAR_WORKDAY' | 'WEEKEND' | 'HOLIDAY_EXPECTED_WORK' | 'HOLIDAY_OPTIONAL_WORK'
>('REGULAR_WORKDAY');
const holidayName = ref<string | null>(null);
const hasOptedInHolidayWork = ref(false);
const minCommitments = ref(1);
const maxCommitments = ref(3);
const activeLeave = ref<ActiveLeave | null>(null);
const activeExemption = ref<ActiveExemption | null>(null);
const previousWorkdayOvertimeReminder = ref<{
  eligible: boolean;
  workDate: string;
  cutoffTime: string;
  continuableCount: number;
} | null>(null);

const isZeroCommitment = ref(false);
const zeroCommitmentReason = ref('');
const zeroCommitmentReviewStatus = ref<
  'PENDING' | 'APPROVED' | 'REJECTED_REOPENED' | 'REJECTED_VIOLATION' | null
>(null);
const zeroCommitmentReviewNote = ref<string | null>(null);
const zeroCommitmentReviewedByName = ref<string | null>(null);
const isMorningReopenedActive = ref(false);
const morningReopenedUntil = ref<string | null>(null);

const isCopyForwardOpen = ref(false);
const availableCarryOvers = ref<CarryOverDraft[]>([]);
const selectedCarryOverIds = ref<string[]>([]);
const draftSavedAt = ref<string | null>(null);
const availableProjects = ref<ProjectOption[]>([]);
const activeBlockers = ref<ActiveBlockerOption[]>([]);
const pointSystem = ref<PointSystemSummary>({ ...DEFAULT_POINT_SYSTEM_SUMMARY });
const divisionExamples = ref<DivisionExamplesSummary | null>(null);
const activeExampleWeight = ref<WorkWeightKey>('MEDIUM');
const examplesPanelRef = ref<InstanceType<typeof DivisionWeightExamplesPanel> | null>(null);
const existingSelfHighAdditionalWorksCount = ref(0);
const existingOtherResolvingBlockerIds = ref<string[]>([]);

function createEmptySlot(): CommitmentSlot {
  return {
    taskText: '',
    referenceLink: '',
    projectCode: '',
    resolvingBlockerId: '',
    linkedBlockerId: '',
    initialRisk: 'GREEN',
    knownBlockerNote: '',
    supportNeeded: '',
    weight: 'MEDIUM',
    priorityLevel: 'NORMAL',
    carryOverDaysCount: 0,
    beforeFiles: [],
    beforeLinks: [],
    beforeEvidences: [],
    afterEvidences: [],
    noBeforeEvidenceDeclared: false,
  };
}

function ensureMinimumSlots() {
  while (commitmentSlots.value.length < minCommitments.value) {
    commitmentSlots.value.push(createEmptySlot());
  }
  if (commitmentSlots.value.length > maxCommitments.value) {
    commitmentSlots.value = commitmentSlots.value.slice(0, maxCommitments.value);
  }
}

const commitmentSlots = ref<CommitmentSlot[]>([createEmptySlot()]);

const commitmentRangeLabel = computed(() =>
  minCommitments.value === maxCommitments.value
    ? `${minCommitments.value}`
    : `${minCommitments.value} hingga ${maxCommitments.value}`,
);

const maxSelfHighPriority = computed(
  () => pointSystem.value.maxSelfHighPriorityPerDay || 2,
);

function isCriticalBlockerId(blockerId?: string | null): boolean {
  if (!blockerId) return false;
  return activeBlockers.value.some((b) => b.id === blockerId && b.severity === 'CRITICAL');
}

const selfHighPriorityUsed = computed(() => {
  const fromSlots = commitmentSlots.value.filter(
    (s) =>
      s.priorityLevel === 'HIGH' &&
      !isCriticalBlockerId(s.linkedBlockerId) &&
      !isCriticalBlockerId(s.resolvingBlockerId),
  ).length;
  return existingSelfHighAdditionalWorksCount.value + fromSlots;
});

function getResolvingBlockerOptions(slotIdx: number) {
  const base = filterAndSortResolvingBlockers(activeBlockers.value, authStore.user?.id);
  const currentId = commitmentSlots.value[slotIdx]?.resolvingBlockerId || '';
  const usedInOtherSlots = new Set(
    commitmentSlots.value
      .filter((_, i) => i !== slotIdx)
      .map((s) => s.resolvingBlockerId)
      .filter(Boolean),
  );
  return base.map((blk) => ({
    ...blk,
    label: formatResolvingBlockerOptionLabel(blk, authStore.user?.id),
    disabled:
      blk.id !== currentId &&
      (usedInOtherSlots.has(blk.id) || existingOtherResolvingBlockerIds.value.includes(blk.id)),
  }));
}

function getHinderingBlockerOptions(slotIdx: number) {
  const base = sortHinderingBlockers(activeBlockers.value, authStore.user?.id);
  const resolvingId = commitmentSlots.value[slotIdx]?.resolvingBlockerId || '';
  return base.map((blk) => ({
    ...blk,
    label: formatHinderingBlockerOptionLabel(blk, authStore.user?.id),
    disabled: Boolean(resolvingId && blk.id === resolvingId),
  }));
}

function focusWeightExamples(weight: WorkWeightKey) {
  activeExampleWeight.value = weight;
  examplesPanelRef.value?.focusWeight(weight);
}

const toastMessage = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

const hasSubmittedMorning = computed(() => {
  return (
    morningSubmittedAt.value !== null &&
    morningSubmittedAt.value !== '' &&
    !isMorningReopenedActive.value
  );
});
const isAutoExempted = computed(() => Boolean(activeLeave.value || activeExemption.value));
const showHolidayOptionalGate = computed(
  () =>
    dayCategory.value === 'HOLIDAY_OPTIONAL_WORK' &&
    !isAutoExempted.value &&
    !hasSubmittedMorning.value &&
    !isMorningReopenedActive.value &&
    !hasOptedInHolidayWork.value,
);
const isFormLocked = computed(() => isMorningLocked.value || hasSubmittedMorning.value || isAutoExempted.value);

const zeroCommitmentStatusMeta = computed(() => {
  switch (zeroCommitmentReviewStatus.value) {
    case 'APPROVED':
      return {
        badgeClass: 'badge-active',
        badgeText: 'Disetujui Atasan',
        headline: 'Pengajuan 0 Komitmen Anda telah disetujui atasan.',
        detail:
          'Anda tidak wajib mengirimkan Evaluasi Sore kosong hari ini, kecuali Anda mencatat Pekerjaan Tambahan di siang hari.',
      };
    case 'REJECTED_REOPENED':
      return {
        badgeClass: 'badge-warning',
        badgeText: 'Diminta Mengisi Komitmen Ulang',
        headline: 'Jendela pengisian ulang 60 menit telah berakhir.',
        detail:
          'Pengajuan 0 Komitmen Anda sebelumnya ditolak dan sempat dibuka ulang selama 60 menit. Hubungi atasan Anda jika perlu tindak lanjut.',
      };
    case 'REJECTED_VIOLATION':
      return {
        badgeClass: 'badge-danger',
        badgeText: 'Ditolak sebagai Pelanggaran',
        headline: 'Pengajuan 0 Komitmen Anda ditolak dan dicatat sebagai pelanggaran.',
        detail:
          'Catatan ketidakhadiran laporan pagi telah diteruskan ke Antrean Kepatuhan HRGA untuk tindak lanjut pembinaan.',
      };
    case 'PENDING':
    default:
      return {
        badgeClass: 'badge-warning',
        badgeText: 'Menunggu Pemeriksaan Atasan',
        headline: 'Pengajuan 0 Komitmen Anda sedang menunggu pemeriksaan atasan.',
        detail:
          'Atasan Anda telah menerima notifikasi untuk menyetujui, membuka ulang formulir komitmen (60 menit), atau mencatatnya sebagai pelanggaran. Jika siang hari muncul tugas mendadak, Anda tetap dapat mencatatnya di tab Pekerjaan Tambahan.',
      };
  }
});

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

function getProjectName(code?: string | null): string {
  if (!code) return 'Non-Proyek / Operasional Rutin';
  const prj = availableProjects.value.find((p) => p.projectCode === code);
  return prj ? `[${prj.projectCode}] ${prj.projectName}` : `[${code}]`;
}

function getBlockerCode(id?: string | null): string {
  if (!id) return '';
  const blk = activeBlockers.value.find((b) => b.id === id);
  return blk ? `${blk.code} — ${blk.description}` : `#BLK-${id.slice(0, 6).toUpperCase()}`;
}

// Format hari dan tanggal dinamis bahasa Indonesia untuk header konteks (IMP-027)
const formattedWorkDate = computed(() => {
  if (!workDate.value) return '';
  return formatWeekdayDateWib(workDate.value, workDate.value);
});

// Role-Based Output Prompt & Responsive Placeholder (PRD v1.6 FR-12 / AC-37)
const authStore = useAuthStore();
const isDesktopOrTablet = ref(typeof window !== 'undefined' ? window.innerWidth >= 768 : true);

const userFunction = computed(() => resolveUserFunction(authStore.user));
const promptHint = computed(() => getPromptHintForFunction(userFunction.value));

const commitmentPlaceholder = computed(() => {
  if (isDesktopOrTablet.value) {
    return `Deskripsikan deliverable utama yang dapat diverifikasi selesai hari ini. Misalnya: ${promptHint.value}`;
  }
  return 'Deskripsikan deliverable utama yang dapat diverifikasi selesai hari ini...';
});

const tomorrowPriority = ref<string | null>(null);

// Computed initial daily status (Blocker yang Dikerjakan TIDAK membuat status menjadi YELLOW)
const initialDailyStatus = computed(() => {
  if (isZeroCommitment.value) return 'NOT_APPLICABLE_NO_COMMITMENT';
  const hasRed = commitmentSlots.value.some((c) => c.initialRisk === 'RED');
  if (hasRed) return 'RED';
  const hasAmber = commitmentSlots.value.some(
    (c) =>
      c.initialRisk === 'AMBER' ||
      (c.initialRisk !== 'GREEN' && !!c.linkedBlockerId),
  );
  if (hasAmber) return 'AMBER';
  return 'GREEN';
});

async function loadTodayState() {
  loading.value = true;
  let pendingScrollTarget: { slotIdx: number; highlight: boolean } | null = null;
  try {
    const res = await apiClient<{
      workDate: string;
      currentTime: string;
      dayContext?: {
        dayCategory: 'REGULAR_WORKDAY' | 'WEEKEND' | 'HOLIDAY_EXPECTED_WORK' | 'HOLIDAY_OPTIONAL_WORK';
        holidayName: string | null;
        isOptionalWorkday: boolean;
      };
      cutoffTimings: {
        morningOnTimeCutoff: string;
        morningLockCutoff: string;
        isMorningLocked: boolean;
        isMorningReopenedActive?: boolean;
        morningReopenedUntil?: string | null;
      };
      commitmentLimits?: {
        min: number;
        max: number;
        division?: string | null;
        divisionLabel?: string | null;
      };
      pointSystem?: PointSystemSummary;
      divisionExamples?: DivisionExamplesSummary;
      record: any;
      availableCarryOvers: CarryOverDraft[];
      availableProjects?: ProjectOption[];
      activeBlockers?: ActiveBlockerOption[];
      activeLeave?: ActiveLeave | null;
      activeExemption?: ActiveExemption | null;
    }>('/daily/today');

    const data = res.data;
    activeLeave.value = (data as any).activeLeave || null;
    activeExemption.value = (data as any).activeExemption || null;
    workDate.value = data.workDate;
    currentTime.value = data.currentTime;
    dayCategory.value = data.dayContext?.dayCategory || 'REGULAR_WORKDAY';
    holidayName.value = data.dayContext?.holidayName || null;
    morningOnTimeCutoff.value = data.cutoffTimings.morningOnTimeCutoff;
    morningLockCutoff.value = data.cutoffTimings.morningLockCutoff;
    isMorningReopenedActive.value = Boolean(data.cutoffTimings.isMorningReopenedActive);
    morningReopenedUntil.value = data.cutoffTimings.morningReopenedUntil || null;
    isMorningLocked.value = data.cutoffTimings.isMorningLocked;
    isLate.value =
      isMorningReopenedActive.value ||
      (data.currentTime > data.cutoffTimings.morningOnTimeCutoff && !data.cutoffTimings.isMorningLocked);
    availableCarryOvers.value = data.availableCarryOvers || [];
    previousWorkdayOvertimeReminder.value =
      (data as any).previousWorkdayOvertimeReminder || null;
    tomorrowPriority.value = (data as any).tomorrowPriority || null;
    if (Array.isArray(data.availableProjects)) {
      availableProjects.value = data.availableProjects;
    }
    if (Array.isArray(data.activeBlockers)) {
      activeBlockers.value = data.activeBlockers;
    }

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
    divisionExamples.value = data.divisionExamples || null;

    if (data.commitmentLimits) {
      const parsedMin = Number(data.commitmentLimits.min);
      const parsedMax = Number(data.commitmentLimits.max);
      minCommitments.value =
        Number.isInteger(parsedMin) && parsedMin >= 1 && parsedMin <= 10 ? parsedMin : 1;
      maxCommitments.value =
        Number.isInteger(parsedMax) && parsedMax >= minCommitments.value && parsedMax <= 10
          ? parsedMax
          : Math.max(minCommitments.value, 3);
    } else {
      minCommitments.value = 1;
      maxCommitments.value = 3;
    }

    // Jika record sudah ada di DB
    if (data.record) {
      morningSubmittedAt.value = data.record.morningSubmittedAt
        ? new Date(data.record.morningSubmittedAt).toISOString()
        : null;
      zeroCommitmentReviewStatus.value = data.record.zeroCommitmentReviewStatus || null;
      zeroCommitmentReviewNote.value = data.record.zeroCommitmentReviewNote || null;
      zeroCommitmentReviewedByName.value = data.record.zeroCommitmentReviewedBy?.fullName || null;

      if (Array.isArray(data.record.additionalWorks)) {
        existingSelfHighAdditionalWorksCount.value = data.record.additionalWorks.filter(
          (aw: any) =>
            aw?.priorityLevel === 'HIGH' &&
            aw?.reason !== 'NEWLY_ASSIGNED' &&
            aw?.reason !== 'OPERATIONAL_INCIDENT' &&
            !isCriticalBlockerId(aw?.linkedBlockerId),
        ).length;
        existingOtherResolvingBlockerIds.value = data.record.additionalWorks
          .map((aw: any) => aw?.linkedBlockerId)
          .filter(Boolean);
      } else {
        existingSelfHighAdditionalWorksCount.value = 0;
        existingOtherResolvingBlockerIds.value = [];
      }

      if (isMorningReopenedActive.value) {
        isZeroCommitment.value = false;
        zeroCommitmentReason.value = '';
        commitmentSlots.value = Array.from({ length: minCommitments.value }, () => createEmptySlot());
      } else if (data.record.initialDailyStatus === 'NOT_APPLICABLE_NO_COMMITMENT') {
        isZeroCommitment.value = true;
        zeroCommitmentReason.value = data.record.zeroCommitmentReason || '';
      } else if (data.record.commitments && data.record.commitments.length > 0) {
        commitmentSlots.value = data.record.commitments.map((c: any) => ({
          taskText: c.taskText,
          referenceLink: c.referenceLink || '',
          projectCode: c.projectCode || '',
          resolvingBlockerId: c.resolvingBlockerId || '',
          linkedBlockerId: c.linkedBlockerId || '',
          initialRisk: c.initialRisk,
          knownBlockerNote: c.knownBlockerNote || '',
          supportNeeded: c.supportNeeded || '',
          weight: normalizeWorkWeight(c.approvedWeight || c.weight),
          priorityLevel: normalizePriorityLevel(c.priorityLevel),
          originCommitmentId: c.originCommitmentId || undefined,
          originAdditionalWorkId: c.originAdditionalWorkId || undefined,
          originOvertimeReportId: c.originOvertimeReportId || undefined,
          carryOverDaysCount: c.carryOverDaysCount || 0,
          beforeFiles: (c.beforeEvidences || []).filter((e: any) => e.evidenceType === 'FILE'),
          beforeLinks: (c.beforeEvidences || [])
            .filter((e: any) => e.evidenceType === 'LINK' && e.externalUrl)
            .map((e: any) => e.externalUrl),
          beforeEvidences: c.beforeEvidences || [],
          afterEvidences: c.afterEvidences || [],
          noBeforeEvidenceDeclared: Boolean(c.noBeforeEvidenceDeclared),
        }));
      }
      if (morningSubmittedAt.value) {
        hasOptedInHolidayWork.value = true;
      }
    } else {
      morningSubmittedAt.value = null;
      zeroCommitmentReviewStatus.value = null;
      zeroCommitmentReviewNote.value = null;
      zeroCommitmentReviewedByName.value = null;
      hasOptedInHolidayWork.value = false;
    }

    // Pemulihan atau pembersihan draf lokal sesuai status formulir
    if (hasSubmittedMorning.value || isMorningLocked.value || isAutoExempted.value) {
      clearLocalDraft(true);
    } else {
      restoreLocalDraft();
      if (isMorningReopenedActive.value) {
        isZeroCommitment.value = false;
      }
      ensureMinimumSlots();
      pendingScrollTarget = await applyReturnedLinkedBlocker();
    }
  } catch (err: any) {
    showToast(err.message || 'Gagal memuat status komitmen hari ini.', true);
  } finally {
    loading.value = false;
    hasLoadedContext.value = true;
  }

  if (pendingScrollTarget) {
    await scrollToCommitmentSlot(pendingScrollTarget.slotIdx, pendingScrollTarget.highlight);
  }
}

function addSlot() {
  if (commitmentSlots.value.length >= maxCommitments.value) {
    showToast(`Maksimal ${maxCommitments.value} komitmen terencana dalam satu hari.`, true);
    return;
  }
  commitmentSlots.value.push(createEmptySlot());
}

function removeSlot(index: number) {
  if (commitmentSlots.value.length <= minCommitments.value) {
    commitmentSlots.value[index] = createEmptySlot();
    showToast(
      minCommitments.value > 1
        ? `Slot komitmen dikosongkan (minimal ${minCommitments.value} komitmen untuk divisi Anda).`
        : 'Slot komitmen dikosongkan.',
    );
    return;
  }
  commitmentSlots.value.splice(index, 1);
}

function getCarryOverDraftKey(draft: CarryOverDraft): string {
  if (draft.draftKey) return draft.draftKey;
  if (draft.originOvertimeReportId) return `ot:${draft.originOvertimeReportId}`;
  if (draft.originAdditionalWorkId) return `aw:${draft.originAdditionalWorkId}`;
  return `cmt:${draft.originCommitmentId || ''}`;
}

function isSlotUntouched(slot: CommitmentSlot): boolean {
  return (
    !slot.taskText.trim() &&
    !slot.referenceLink.trim() &&
    !slot.projectCode &&
    !slot.resolvingBlockerId &&
    !slot.linkedBlockerId &&
    slot.initialRisk === 'GREEN' &&
    !slot.knownBlockerNote.trim() &&
    !slot.supportNeeded.trim()
  );
}

function isDraftApplied(draftOrKey: CarryOverDraft | string): boolean {
  const key = typeof draftOrKey === 'string' ? draftOrKey : getCarryOverDraftKey(draftOrKey);
  if (key.startsWith('ot:')) {
    const otId = key.slice(3);
    return commitmentSlots.value.some(
      (s) => s.originOvertimeReportId === otId && s.taskText.trim().length > 0,
    );
  }
  if (key.startsWith('aw:')) {
    const awId = key.slice(3);
    return commitmentSlots.value.some(
      (s) => s.originAdditionalWorkId === awId && s.taskText.trim().length > 0,
    );
  }
  const cmtId = key.startsWith('cmt:') ? key.slice(4) : key;
  return commitmentSlots.value.some(
    (s) => s.originCommitmentId === cmtId && s.taskText.trim().length > 0,
  );
}

function applyCarryOver(draft: CarryOverDraft, silent = false): boolean {
  const key = getCarryOverDraftKey(draft);
  if (isDraftApplied(key)) {
    if (!silent) {
      showToast('Draf tugas ini sudah disalin ke komitmen hari ini.', true);
    }
    return false;
  }

  // Cari slot komitmen pertama yang belum mendapat masukan apapun dari pengguna
  let targetIndex = commitmentSlots.value.findIndex(isSlotUntouched);
  if (targetIndex === -1 && commitmentSlots.value.length < maxCommitments.value) {
    addSlot();
    targetIndex = commitmentSlots.value.length - 1;
  }

  if (targetIndex !== -1) {
    const prefillBlockerNote =
      (draft.suggestedRisk === 'AMBER' || draft.suggestedRisk === 'RED') && draft.continuationReason
        ? draft.continuationReason
        : '';

    commitmentSlots.value[targetIndex] = {
      taskText: draft.taskText,
      referenceLink: draft.referenceLink || '',
      projectCode: draft.projectCode || '',
      resolvingBlockerId: draft.resolvingBlockerId || '',
      linkedBlockerId: draft.linkedBlockerId || '',
      initialRisk: draft.suggestedRisk,
      knownBlockerNote: prefillBlockerNote,
      supportNeeded: '',
      weight: normalizeWorkWeight(draft.weight),
      priorityLevel: normalizePriorityLevel(draft.priorityLevel),
      originCommitmentId: draft.originCommitmentId || undefined,
      originAdditionalWorkId: draft.originAdditionalWorkId || undefined,
      originOvertimeReportId: draft.originOvertimeReportId || undefined,
      carryOverDaysCount: draft.carryOverDaysCount,
      beforeFiles: [],
      beforeLinks: [],
      beforeEvidences: [],
      afterEvidences: [],
      noBeforeEvidenceDeclared: false,
    };
    selectedCarryOverIds.value = selectedCarryOverIds.value.filter(
      (id) => id !== key && id !== draft.originCommitmentId,
    );
    if (!silent) {
      showToast(`Draf tugas carry-over #${draft.carryOverDaysCount} diterapkan ke slot #${targetIndex + 1}.`);
    }
    return true;
  }

  if (!silent) {
    showToast(`Semua ${maxCommitments.value} slot telah terisi atau memiliki masukan. Hapus atau kosongkan salah satu slot terlebih dahulu.`, true);
  }
  return false;
}

function applySelectedCarryOvers() {
  if (selectedCarryOverIds.value.length === 0) return;
  let appliedCount = 0;
  let hitLimit = false;

  for (const id of [...selectedCarryOverIds.value]) {
    const draft = availableCarryOvers.value.find(
      (item) => getCarryOverDraftKey(item) === id || item.originCommitmentId === id,
    );
    if (!draft || isDraftApplied(draft)) continue;
    const ok = applyCarryOver(draft, true);
    if (ok) {
      appliedCount++;
    } else {
      hitLimit = true;
      break;
    }
  }

  if (appliedCount > 0 && hitLimit) {
    showToast(`${appliedCount} item berhasil disalin. Sisa item dilewati karena maksimal ${maxCommitments.value} slot komitmen penuh.`, true);
  } else if (appliedCount > 0) {
    showToast(`${appliedCount} draf tugas berlanjut diterapkan ke slot komitmen hari ini.`);
  } else if (hitLimit) {
    showToast(`Semua ${maxCommitments.value} slot telah terisi atau memiliki masukan. Hapus atau kosongkan salah satu slot terlebih dahulu.`, true);
  }
}

function getDraftStorageKey(): string {
  const uid = authStore.user?.id || 'default';
  const dateKey = workDate.value || 'today';
  return `wp_morning_draft_${uid}_${dateKey}`;
}

function saveLocalDraft(silent = false) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const savedAtIso = new Date().toISOString();
  const draftPayload = {
    isZeroCommitment: isZeroCommitment.value,
    zeroCommitmentReason: zeroCommitmentReason.value,
    commitmentSlots: commitmentSlots.value.map((s) => ({ ...s })),
    savedAt: savedAtIso,
  };
  try {
    window.localStorage.setItem(getDraftStorageKey(), JSON.stringify(draftPayload));
    draftSavedAt.value = savedAtIso;
    if (!silent) {
      showToast('Draf Morning Commitment berhasil disimpan secara lokal.');
    }
  } catch {
    if (!silent) {
      showToast('Gagal menyimpan draf lokal pada peramban ini.', true);
    }
  }
}

const slotCardElements = ref<Record<number, HTMLElement | null>>({});
const highlightedSlotIdx = ref<number | null>(null);
let highlightTimer: ReturnType<typeof setTimeout> | null = null;

function setSlotCardRef(idx: number, el: unknown) {
  slotCardElements.value[idx] = el instanceof HTMLElement ? el : null;
}

async function scrollToCommitmentSlot(slotIdx: number, highlight = false) {
  await nextTick();
  const slotEl = slotCardElements.value[slotIdx];
  if (slotEl && typeof slotEl.scrollIntoView === 'function') {
    slotEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  if (slotEl) {
    const selectEl = slotEl.querySelector(
      `[data-testid="hindered-blocker-select-${slotIdx}"]`,
    ) as HTMLElement | null;
    if (selectEl && typeof selectEl.focus === 'function') {
      selectEl.focus({ preventScroll: true });
    }
  }
  if (highlight) {
    highlightedSlotIdx.value = slotIdx;
    if (highlightTimer) clearTimeout(highlightTimer);
    highlightTimer = setTimeout(() => {
      highlightedSlotIdx.value = null;
      highlightTimer = null;
    }, 3500);
  }
}

function clampSlotIndex(raw: unknown): number {
  const parsedIdx = Number(raw ?? 0);
  if (Number.isFinite(parsedIdx) && parsedIdx >= 0 && parsedIdx < commitmentSlots.value.length) {
    return parsedIdx;
  }
  return 0;
}

async function applyReturnedLinkedBlocker(): Promise<{ slotIdx: number; highlight: boolean } | null> {
  const linkedBlockerId =
    typeof route?.query?.linkedBlockerId === 'string'
      ? route.query.linkedBlockerId.trim()
      : '';
  const returnSlotParam =
    typeof route?.query?.returnSlot === 'string' ? route.query.returnSlot.trim() : '';

  if (!linkedBlockerId && !returnSlotParam) return null;

  if (!linkedBlockerId) {
    const slotIdx = clampSlotIndex(returnSlotParam);
    isZeroCommitment.value = false;
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem('wp_morning_return_slot');
    }
    if (router && typeof router.replace === 'function') {
      await router.replace({ path: '/daily/morning' });
    }
    return { slotIdx, highlight: false };
  }

  const rawSlot =
    typeof route?.query?.slot === 'string'
      ? route.query.slot
      : (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('wp_morning_return_slot') : null);
  const slotIdx = clampSlotIndex(rawSlot);

  isZeroCommitment.value = false;
  const slot = commitmentSlots.value[slotIdx];
  if (slot) {
    slot.linkedBlockerId = linkedBlockerId;
    if (slot.initialRisk === 'GREEN') {
      slot.initialRisk = 'RED';
    }
    handleHinderedByBlockerChange(slotIdx);
    if (!slot.knownBlockerNote.trim()) {
      slot.knownBlockerNote = `Terkait tiket Blocker #BLK-${linkedBlockerId.slice(0, 6).toUpperCase()}`;
    }
  }

  saveLocalDraft(true);
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem('wp_morning_return_slot');
  }
  showToast(`Tiket Blocker baru berhasil ditautkan ke Komitmen #${slotIdx + 1}.`);
  if (router && typeof router.replace === 'function') {
    await router.replace({ path: '/daily/morning' });
  }
  return { slotIdx, highlight: true };
}

async function goToRaiseBlockerForSlot(slotIndex: number) {
  saveLocalDraft(true);
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem('wp_morning_return_slot', String(slotIndex));
  }
  const slot = commitmentSlots.value[slotIndex];
  const query: Record<string, string> = {
    returnTo: '/daily/morning',
    slot: String(slotIndex),
  };
  if (slot?.projectCode) {
    query.projectCode = slot.projectCode;
  }
  if (router && typeof router.push === 'function') {
    await router.push({ path: '/raise-blockers', query });
  }
}

function restoreLocalDraft() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const raw = window.localStorage.getItem(getDraftStorageKey());
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;

    if (typeof parsed.isZeroCommitment === 'boolean') {
      isZeroCommitment.value = parsed.isZeroCommitment;
    }
    if (typeof parsed.zeroCommitmentReason === 'string') {
      zeroCommitmentReason.value = parsed.zeroCommitmentReason;
    }
    if (Array.isArray(parsed.commitmentSlots) && parsed.commitmentSlots.length > 0) {
      commitmentSlots.value = parsed.commitmentSlots.slice(0, maxCommitments.value).map((s: any) => ({
        taskText: typeof s.taskText === 'string' ? s.taskText : '',
        referenceLink: typeof s.referenceLink === 'string' ? s.referenceLink : '',
        projectCode: typeof s.projectCode === 'string' ? s.projectCode : '',
        resolvingBlockerId: typeof s.resolvingBlockerId === 'string' ? s.resolvingBlockerId : '',
        linkedBlockerId: typeof s.linkedBlockerId === 'string' ? s.linkedBlockerId : '',
        initialRisk:
          s.initialRisk === 'AMBER' || s.initialRisk === 'RED' ? s.initialRisk : 'GREEN',
        knownBlockerNote: typeof s.knownBlockerNote === 'string' ? s.knownBlockerNote : '',
        supportNeeded: typeof s.supportNeeded === 'string' ? s.supportNeeded : '',
        originCommitmentId:
          typeof s.originCommitmentId === 'string' && s.originCommitmentId
            ? s.originCommitmentId
            : undefined,
        originAdditionalWorkId:
          typeof s.originAdditionalWorkId === 'string' && s.originAdditionalWorkId
            ? s.originAdditionalWorkId
            : undefined,
        originOvertimeReportId:
          typeof s.originOvertimeReportId === 'string' && s.originOvertimeReportId
            ? s.originOvertimeReportId
            : undefined,
        weight: normalizeWorkWeight(s.weight),
        priorityLevel: normalizePriorityLevel(s.priorityLevel),
        carryOverDaysCount:
          typeof s.carryOverDaysCount === 'number' ? s.carryOverDaysCount : 0,
        beforeFiles: Array.isArray(s.beforeFiles) ? s.beforeFiles : [],
        beforeLinks: Array.isArray(s.beforeLinks) ? s.beforeLinks : [],
        beforeEvidences: [],
        afterEvidences: [],
        noBeforeEvidenceDeclared: Boolean(s.noBeforeEvidenceDeclared),
      }));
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
    isZeroCommitment.value = false;
    zeroCommitmentReason.value = '';
    selectedCarryOverIds.value = [];
    commitmentSlots.value = Array.from({ length: minCommitments.value }, () => createEmptySlot());
    showToast('Draf lokal berhasil dihapus.');
  }
}

function handleResolvingBlockerChange(slotIndex: number) {
  const slot = commitmentSlots.value[slotIndex];
  if (!slot || !slot.resolvingBlockerId) return;
  const blocker = activeBlockers.value.find((b) => b.id === slot.resolvingBlockerId);
  if (blocker) {
    if (blocker.projectCodeReference && !slot.projectCode) {
      slot.projectCode = blocker.projectCodeReference;
    }
    if (!slot.taskText.trim()) {
      slot.taskText = `Menyelesaikan kendala ${blocker.code}: ${formatBlockerShortTitle(blocker.description)}`;
    }
  }
  if (slot.linkedBlockerId && slot.linkedBlockerId === slot.resolvingBlockerId) {
    slot.linkedBlockerId = '';
  }
}

function handleRiskChange(slotIndex: number, nextRisk: 'GREEN' | 'AMBER' | 'RED') {
  const slot = commitmentSlots.value[slotIndex];
  if (!slot) return;
  if (nextRisk === 'GREEN') {
    slot.linkedBlockerId = '';
  }
}

function handleHinderedByBlockerChange(slotIndex: number) {
  const slot = commitmentSlots.value[slotIndex];
  if (!slot || !slot.linkedBlockerId) return;
  if (slot.resolvingBlockerId && slot.linkedBlockerId === slot.resolvingBlockerId) {
    slot.linkedBlockerId = '';
    showToast('Tiket Blocker penyebab hambatan tidak boleh sama dengan Blocker yang sedang dikerjakan.', true);
    return;
  }
  const blocker = activeBlockers.value.find((b) => b.id === slot.linkedBlockerId);
  if (blocker) {
    if (
      (slot.initialRisk === 'AMBER' || slot.initialRisk === 'RED') &&
      !slot.knownBlockerNote.trim()
    ) {
      slot.knownBlockerNote = `Terkait kendala aktif ${blocker.code}: ${blocker.description}`;
    }
    if (blocker.projectCodeReference && !slot.projectCode) {
      slot.projectCode = blocker.projectCodeReference;
    }
  }
}

async function submitMorningCheckin() {
  errorMessage.value = null;

  if (isZeroCommitment.value) {
    if (zeroCommitmentReason.value.trim().length < 10) {
      errorMessage.value = 'Alasan tidak menetapkan komitmen wajib diisi minimal 10 karakter.';
      return;
    }
  } else {
    if (
      commitmentSlots.value.length < minCommitments.value ||
      commitmentSlots.value.length > maxCommitments.value
    ) {
      errorMessage.value =
        minCommitments.value === maxCommitments.value
          ? `Jumlah komitmen harus tepat ${minCommitments.value} tugas (atau pilih 0 Komitmen).`
          : `Jumlah komitmen harus ${minCommitments.value} hingga ${maxCommitments.value} tugas.`;
      return;
    }

    const usedResolving = new Set<string>();
    for (let i = 0; i < commitmentSlots.value.length; i++) {
      const slot = commitmentSlots.value[i];
      if (slot.taskText.trim().length < 3) {
        errorMessage.value = `Slot #${i + 1}: Deskripsi komitmen wajib diisi minimal 3 karakter.`;
        return;
      }
      if (slot.resolvingBlockerId.trim()) {
        if (usedResolving.has(slot.resolvingBlockerId.trim())) {
          errorMessage.value = `Slot #${i + 1}: Tiket Blocker yang sama tidak boleh dipilih sebagai Blocker yang Dikerjakan pada lebih dari 1 komitmen di hari yang sama.`;
          return;
        }
        usedResolving.add(slot.resolvingBlockerId.trim());
      }
      if (
        slot.initialRisk !== 'GREEN' &&
        slot.resolvingBlockerId.trim() &&
        slot.linkedBlockerId.trim() &&
        slot.resolvingBlockerId.trim() === slot.linkedBlockerId.trim()
      ) {
        errorMessage.value = `Slot #${i + 1}: Tiket Blocker penyebab hambatan tidak boleh sama dengan Blocker yang sedang dikerjakan.`;
        return;
      }
      if (slot.initialRisk === 'RED' && !slot.linkedBlockerId.trim()) {
        errorMessage.value = `Slot #${i + 1}: Komitmen berisiko RED wajib mengaitkan tiket Blocker penyebab hambatan. Pilih tiket pada kolom Tiket Blocker Penyebab Hambatan atau klik "+ Buat Tiket Blocker Sekarang".`;
        return;
      }
      if (
        (slot.initialRisk === 'AMBER' || slot.initialRisk === 'RED') &&
        slot.knownBlockerNote.trim().length === 0
      ) {
        errorMessage.value = `Slot #${i + 1}: Komitmen dengan risiko ${slot.initialRisk} wajib menyertakan uraian potensi kendala.`;
        return;
      }
      const hasBefore =
        slot.beforeFiles.length > 0 ||
        slot.beforeLinks.length > 0 ||
        slot.referenceLink.trim().length > 0;
      if (!hasBefore && !slot.noBeforeEvidenceDeclared) {
        errorMessage.value = `Slot #${i + 1}: Wajib melampirkan minimal 1 bukti kondisi awal (file, gambar, atau tautan) atau mencentang "Belum ada berkas/tautan awal".`;
        return;
      }
    }

    if (selfHighPriorityUsed.value > maxSelfHighPriority.value) {
      errorMessage.value = `Maksimal ${maxSelfHighPriority.value} tugas Prioritas Tinggi pilihan sendiri per hari telah terlewati (tugas terkait Blocker Critical dikecualikan).`;
      return;
    }
  }

  submitting.value = true;
  try {
    const payload = {
      workDate: workDate.value,
      commitments: isZeroCommitment.value
        ? []
        : commitmentSlots.value.map((s) => ({
            taskText: s.taskText.trim(),
            referenceLink: s.referenceLink.trim() ? s.referenceLink.trim() : undefined,
            beforeEvidenceIds:
              s.beforeFiles.length > 0 ? s.beforeFiles.map((f) => f.id) : undefined,
            beforeEvidenceLinks: s.beforeLinks.length > 0 ? s.beforeLinks : undefined,
            noBeforeEvidenceDeclared: s.noBeforeEvidenceDeclared || undefined,
            projectCode: s.projectCode.trim() ? s.projectCode.trim() : undefined,
            resolvingBlockerId: s.resolvingBlockerId.trim() ? s.resolvingBlockerId.trim() : undefined,
            linkedBlockerId:
              s.initialRisk !== 'GREEN' && s.linkedBlockerId.trim()
                ? s.linkedBlockerId.trim()
                : undefined,
            initialRisk: s.initialRisk,
            knownBlockerNote: s.knownBlockerNote.trim() ? s.knownBlockerNote.trim() : undefined,
            supportNeeded: s.supportNeeded.trim() ? s.supportNeeded.trim() : undefined,
            weight: s.weight,
            priorityLevel: s.priorityLevel,
            originCommitmentId: s.originCommitmentId || undefined,
            originAdditionalWorkId: s.originAdditionalWorkId || undefined,
            originOvertimeReportId: s.originOvertimeReportId || undefined,
          })),
      zeroCommitmentReason: isZeroCommitment.value ? zeroCommitmentReason.value.trim() : undefined,
    };

    const res = await apiClient<{ morningSubmittedAt?: string }>('/daily/morning', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    clearLocalDraft(true);
    showToast('Morning Commitment berhasil dikirim dan dicatat.');
    morningSubmittedAt.value = res.data?.morningSubmittedAt
      ? new Date(res.data.morningSubmittedAt).toISOString()
      : new Date().toISOString();
    await loadTodayState();
    try {
      window.scrollTo?.({ top: 0, behavior: 'smooth' });
    } catch {
      // Abaikan pada lingkungan tanpa implementasi scrollTo
    }
  } catch (err: any) {
    errorMessage.value = err.message || 'Gagal mengirim Morning Commitment.';
    // Jika backend melaporkan sudah disubmit (konflik multi-tab), sinkronkan state agar langsung ke mode terkunci
    if (
      err.code === 'BUSINESS_RULE_ALREADY_SUBMITTED' ||
      err.statusCode === 422 ||
      (err.message && err.message.includes('telah diserahkan dan terkunci'))
    ) {
      await loadTodayState();
    }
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

const stepItemsRef = ref<HTMLElement | null>(null);

function centerActiveStepTab() {
  const container = stepItemsRef.value;
  const activeEl = container?.querySelector('.step-item.active') as HTMLElement | null;
  if (container && activeEl && container.scrollWidth > container.clientWidth) {
    container.scrollLeft = Math.max(0, activeEl.offsetLeft - (container.clientWidth - activeEl.offsetWidth) / 2);
  }
}

onMounted(() => {
  centerActiveStepTab();
  if (typeof window !== 'undefined') {
    const updateViewport = () => {
      isDesktopOrTablet.value = window.innerWidth >= 768;
    };
    window.addEventListener('resize', updateViewport);
  }
  loadTodayState();
});

onUnmounted(() => {
  if (highlightTimer) {
    clearTimeout(highlightTimer);
    highlightTimer = null;
  }
});
</script>

<template>
  <div class="daily-layout">
    <!-- Topbar Navigation -->
    <TopBar breadcrumb="Workspace / My Today / Morning Commitment" />

    <!-- Daily Workflow Step Bar -->
    <nav class="workflow-bar" aria-label="Alur Akuntabilitas Harian">
      <div ref="stepItemsRef" class="step-items">
        <AccessLink to="/daily/morning" class="step-item active">
          <span class="step-num">1</span>
          <span>Morning Commitment</span>
        </AccessLink>
        <AccessLink to="/daily/additional-work" class="step-item">
          <span class="step-num">2</span>
          <span>Additional Work</span>
        </AccessLink>
        <AccessLink to="/daily/eod" class="step-item">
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
          <h1>Morning Commitment</h1>
          <p class="subtitle">
            Tetapkan {{ commitmentRangeLabel }} komitmen terukur yang akan Anda tuntaskan hari ini. Identifikasi risiko secara transparan agar tim dapat memberikan dukungan tepat waktu.
          </p>
        </div>
      </div>

      <!-- Konteks Hari Ini Panel (IMP-027 Restrukturisasi & Pembersihan Metrik) -->
      <section class="panel context-panel">
        <div class="panel-head">
          <div>
            <div class="kicker">Konteks Hari Ini</div>
            <h2>Jadwal & Batas Pengisian Hari Ini</h2>
          </div>
          <span class="badge badge-info" data-testid="context-date-badge">{{ formattedWorkDate || 'Hari Kerja Aktif' }}</span>
        </div>
        <div class="panel-body">
          <div class="context-grid">
            <div class="context-item" data-testid="context-item-ontime">
              <span class="context-label">Batas On-Time</span>
              <span class="context-value mono wp-datetime">{{ hasLoadedContext ? `${morningOnTimeCutoff} WIB` : 'Memuat...' }}</span>
            </div>
            <div class="context-item" data-testid="context-item-cutoff">
              <span class="context-label">Batas Cut-Off</span>
              <span class="context-value mono wp-datetime">{{ hasLoadedContext ? `${morningLockCutoff} WIB` : 'Memuat...' }}</span>
            </div>
            <div class="context-item" data-testid="context-item-time-status">
              <span class="context-label">Status Waktu</span>
              <div class="context-value">
                <span v-if="!hasLoadedContext" class="badge badge-neutral">Memuat...</span>
                <span v-else-if="activeLeave" class="badge badge-active">CUTI RESMI (TERCATAT)</span>
                <span v-else-if="activeExemption" class="badge badge-active">DISPENSASI RESMI ({{ activeExemption.exemptionCategory.toUpperCase() }})</span>
                <span v-else-if="hasSubmittedMorning" class="badge badge-active">SUBMITTED (Terkunci)</span>
                <span v-else-if="isMorningLocked" class="badge badge-danger">LOCKED (Pasca Cut-Off)</span>
                <span v-else-if="isLate" class="badge badge-late">Terlambat (LATE)</span>
                <span v-else class="badge badge-ontime">ON-TIME</span>
              </div>
            </div>
            <div class="context-item" data-testid="context-item-initial-status">
              <span class="context-label">Status Awal Hari</span>
              <div class="context-value">
                <span v-if="activeLeave" class="badge badge-neutral">CUTI (DIKECUALIKAN)</span>
                <span v-else-if="activeExemption" class="badge badge-neutral">DISPENSASI (DIKECUALIKAN)</span>
                <span v-else-if="initialDailyStatus === 'GREEN'" class="badge badge-active">GREEN — Terkendali</span>
                <span v-else-if="initialDailyStatus === 'AMBER'" class="badge badge-warning">YELLOW — Berisiko</span>
                <span v-else-if="initialDailyStatus === 'RED'" class="badge badge-danger">RED — Kritis</span>
                <span v-else class="badge badge-neutral">0 KOMITMEN</span>
              </div>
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
            Anda sedang dalam masa cuti resmi yang tercatat di sistem. Anda dibebaskan secara otomatis dari seluruh kewajiban pengisian komitmen pagi, tugas tambahan, dan evaluasi sore tanpa perlu memilih 0 komitmen.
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
            Anda sedang dalam masa dispensasi resmi ({{ activeExemption.exemptionCategory }}). Anda dibebaskan secara otomatis dari seluruh kewajiban pengisian komitmen pagi, tugas tambahan, dan evaluasi sore tanpa perlu membuka formulir atau memilih 0 komitmen.
          </p>
          <div v-if="activeExemption.reason" class="leave-banner-reason">
            <span v-if="activeExemption.officialReferenceNumber">No. Referensi: <strong>{{ activeExemption.officialReferenceNumber }}</strong> · </span>
            Keterangan: {{ activeExemption.reason }}
          </div>
          <div class="submitted-banner-actions">
            <AccessLink to="/daily/history" class="btn btn-secondary btn-sm">
              Lihat Riwayat Dispensasi Saya
            </AccessLink>
          </div>
        </div>
      </div>

      <!-- Alert Banner jika komitmen pagi telah disubmit (Baseline Locked) -->
      <div v-else-if="hasSubmittedMorning" class="alert-banner submitted" role="status">
        <CheckCircle2 :size="20" class="text-green" />
        <div class="submitted-banner-content">
          <div class="submitted-banner-title">
            <strong>Morning Commitment Telah Terkunci (Baseline Locked):</strong>
            <span> Disubmit pada <span class="wp-datetime">{{ formatTime(morningSubmittedAt) }}</span>.</span>
          </div>
          <p class="submitted-banner-desc">
            Komitmen harian telah dicatat secara resmi sebagai baseline kerja hari ini. Form ini dikunci untuk menjaga integritas data akuntabilitas. Perubahan komitmen hanya dapat diajukan melalui mekanisme koreksi resmi.
          </p>
          <div class="submitted-banner-actions">
            <AccessLink to="/corrections/morning" class="btn btn-secondary btn-sm">
              Ajukan Koreksi Komitmen
            </AccessLink>
          </div>
        </div>
      </div>

      <!-- Alert Banner jika 0 Komitmen ditolak & dibuka ulang selama 60 menit (Fase 1.4 / K-04) -->
      <div
        v-else-if="isMorningReopenedActive"
        class="alert-banner late"
        role="alert"
        data-testid="zero-reopened-banner"
      >
        <AlertTriangle :size="20" />
        <div>
          <strong>Diminta Mengisi Komitmen Ulang (Terbuka hingga {{ formatTime(morningReopenedUntil) }} WIB):</strong>
          Pengajuan 0 Komitmen Anda ditolak{{ zeroCommitmentReviewedByName ? ` oleh ${zeroCommitmentReviewedByName}` : ' oleh atasan' }}.
          <span v-if="zeroCommitmentReviewNote"> Catatan atasan: "{{ zeroCommitmentReviewNote }}".</span>
          Silakan isi komitmen kerja harian Anda sekarang. Pengiriman pada jendela ini akan tercatat dengan status <strong>Terlambat (LATE)</strong>.
        </div>
      </div>

      <!-- Alert Banner jika terkunci karena cut-off waktu -->
      <div v-else-if="isMorningLocked" class="alert-banner locked" role="alert">
        <Lock :size="20" />
        <div>
          <strong>Batas Cut-Off ({{ morningLockCutoff }} WIB) Telah Berakhir — Formulir Terkunci:</strong>
          Jendela pengisian Morning Commitment hari ini telah ditutup sesuai Kebijakan Sistem. Anda tetap dapat mencatat pekerjaan dadakan di halaman <em>Additional Work</em> dan menyelesaikan <em>EOD Outcome</em> sore hari.
        </div>
      </div>

      <!-- Alert Banner jika Late (IMP-028) -->
      <div v-else-if="isLate" class="alert-banner late" role="status" data-testid="late-alert-banner">
        <Clock :size="20" />
        <div>
          <strong>Pengisian Melewati Batas Waktu:</strong>
          Batas waktu On-Time ({{ morningOnTimeCutoff }} WIB) telah berakhir, namun Anda masih dapat mengirimkan komitmen sebelum sistem terkunci pada pukul {{ morningLockCutoff }} WIB. Komitmen Anda hari ini akan dicatat dengan status <strong>Terlambat (LATE)</strong>.
        </div>
      </div>

      <!-- Penanda Akhir Pekan (Sabtu/Minggu) & Tanggal Merah untuk Kelompok Diwajarkan Masuk (Fase 1.5 / R-04) -->
      <div
        v-if="!isAutoExempted && dayCategory === 'WEEKEND'"
        class="alert-banner holiday-info"
        role="status"
        data-testid="weekend-optional-banner"
      >
        <CalendarCheck :size="20" class="text-green" />
        <div>
          <strong>Akhir Pekan (Sabtu/Minggu):</strong>
          Tidak wajib lapor, namun formulir tetap terbuka hingga pukul <strong>{{ morningLockCutoff }} WIB</strong> jika Anda bekerja hari ini.
        </div>
      </div>
      <div
        v-else-if="!isAutoExempted && dayCategory === 'HOLIDAY_EXPECTED_WORK'"
        class="alert-banner holiday-info"
        role="status"
        data-testid="holiday-expected-banner"
      >
        <CalendarCheck :size="20" class="text-green" />
        <div>
          <strong>Tanggal Merah Resmi ({{ holidayName || 'Hari Libur Nasional' }}) — Kelompok Diwajarkan Masuk:</strong>
          Batas tepat waktu pagi hari ini pukul <strong>{{ morningOnTimeCutoff }} WIB</strong> (terkunci pukul <strong>{{ morningLockCutoff }} WIB</strong>). Jika hari ini Anda tidak bertugas, tidak ada pelanggaran otomatis.
        </div>
      </div>

      <!-- Status cuti/dispensasi sudah ditampilkan pada banner hijau di atas; tahan rantai v-else-if agar form/ringkasan tidak muncul -->
      <template v-if="isAutoExempted" />

      <!-- Kartu Pilihan Hari Libur Resmi untuk Karyawan Biasa (Fase 1.5 / R-04) -->
      <section
        v-else-if="showHolidayOptionalGate"
        class="panel holiday-optional-panel"
        data-testid="holiday-optional-card"
      >
        <div class="panel-head">
          <div>
            <div class="kicker">Hari Libur Resmi Perusahaan</div>
            <h2>Hari Ini Tanggal Merah Resmi ({{ holidayName || 'Hari Libur Nasional' }})</h2>
          </div>
          <span class="badge badge-active">Tidak Wajib Lapor</span>
        </div>
        <div class="panel-body holiday-optional-body">
          <p class="holiday-optional-desc">
            Anda tidak wajib mengisi laporan harian pada tanggal merah resmi ini dan tidak akan dicatat sebagai pelanggaran. Jika Anda tetap bekerja hari ini, silakan klik tombol di bawah untuk membuka formulir komitmen kerja (terbuka hingga pukul <strong>{{ morningLockCutoff }} WIB</strong>).
          </p>
          <button
            type="button"
            class="btn btn-primary"
            data-testid="btn-opt-in-holiday-work"
            @click="hasOptedInHolidayWork = true"
          >
            <CalendarCheck :size="16" />
            <span>Tetap Isi Komitmen Kerja di Hari Libur</span>
          </button>
        </div>
      </section>

      <!-- Mode 1: Komitmen Pagi Telah Terkunci (Baseline Locked / Read-Only Summary Mode) -->
      <template v-else-if="hasSubmittedMorning">
        <!-- 1A: Jika 0 Komitmen -->
        <section v-if="isZeroCommitment" class="panel zero-summary-panel" data-testid="zero-commitment-summary">
          <div class="panel-head">
            <div>
              <div class="kicker">Komitmen Harian Resmi</div>
              <h2>Status 0 Komitmen (Bebas Komitmen Kerja Hari Ini)</h2>
            </div>
            <span class="badge" :class="zeroCommitmentStatusMeta.badgeClass" data-testid="zero-review-status-badge">
              {{ zeroCommitmentStatusMeta.badgeText }}
            </span>
          </div>
          <div class="panel-body">
            <div class="zero-summary-card">
              <div class="zero-summary-badge-row">
                <span class="badge" :class="zeroCommitmentStatusMeta.badgeClass">
                  {{ zeroCommitmentStatusMeta.badgeText }}
                </span>
                <span v-if="zeroCommitmentReviewedByName" class="zero-reviewer-hint">
                  Diperiksa oleh {{ zeroCommitmentReviewedByName }}
                </span>
              </div>
              <p class="zero-status-headline">
                <strong>{{ zeroCommitmentStatusMeta.headline }}</strong> {{ zeroCommitmentStatusMeta.detail }}
              </p>
              <div class="zero-summary-label">Alasan Tidak Menetapkan Komitmen:</div>
              <div class="zero-summary-reason">
                "{{ zeroCommitmentReason }}"
              </div>
              <div v-if="zeroCommitmentReviewNote" class="zero-review-note-box" data-testid="zero-review-note-display">
                <strong>Catatan Atasan:</strong> "{{ zeroCommitmentReviewNote }}"
              </div>
              <div
                v-if="zeroCommitmentReviewStatus === 'APPROVED'"
                class="zero-summary-note"
                data-testid="zero-approved-note"
              >
                <CheckCircle2 :size="16" class="text-green" />
                <span>Telah disetujui secara resmi dan terbebas dari catatan Pelanggaran Pengisian (No Submission).</span>
              </div>
              <div
                v-else-if="!zeroCommitmentReviewStatus || zeroCommitmentReviewStatus === 'PENDING'"
                class="zero-summary-note"
                data-testid="zero-pending-note"
              >
                <Clock :size="16" />
                <span>Status bebas pelanggaran baru berlaku setelah pengajuan ini disetujui oleh atasan Anda.</span>
              </div>
            </div>
          </div>
        </section>

        <!-- 1B: Daftar Komitmen Resmi -->
        <section v-else class="panel summary-panel" data-testid="morning-summary-panel">
          <div class="panel-head">
            <div>
              <div class="kicker">Komitmen Pagi Resmi (Baseline Terkunci)</div>
              <h2>Daftar Target Komitmen Hari Ini ({{ commitmentSlots.length }} Tugas)</h2>
            </div>
            <div class="summary-head-badge">
              <CheckCircle2 :size="16" class="text-green" />
              <span class="badge badge-active">TERCATAT RESMI</span>
            </div>
          </div>

          <div class="panel-body summary-body">
            <!-- Context Hint: Tomorrow Priority dari EOD Kemarin (Non-Binding Context) -->
            <div
              v-if="tomorrowPriority && !isZeroCommitment"
              class="tomorrow-priority-hint"
              data-testid="tomorrow-priority-banner"
            >
              <div class="tomorrow-priority-hint-content">
                <span class="tomorrow-priority-hint-label">
                  <Bookmark :size="14" class="text-amber" />
                  <span>Prioritas Kemarin Sore:</span>
                </span>
                <span class="tomorrow-priority-hint-text">"{{ tomorrowPriority }}"</span>
              </div>
              <span class="badge badge-warning">Hanya Referensi</span>
            </div>

            <div
              v-for="(slot, idx) in commitmentSlots"
              :key="idx"
              class="summary-card"
              :class="{
                'summary-card-green': slot.initialRisk === 'GREEN',
                'summary-card-amber': slot.initialRisk === 'AMBER',
                'summary-card-red': slot.initialRisk === 'RED',
                'recurring-carryover-card': isRecurringCarryOver(slot.carryOverDaysCount),
              }"
              :data-testid="`summary-slot-${idx}`"
            >
              <div class="summary-card-top">
                <div class="summary-slot-badge">
                  <span class="slot-number">Komitmen #{{ idx + 1 }}</span>
                  <span
                    v-if="slot.carryOverDaysCount > 0"
                    class="badge"
                    :class="isRecurringCarryOver(slot.carryOverDaysCount) ? 'badge-carryover-recurring' : 'badge-warning'"
                    data-testid="carry-over-badge"
                  >
                    <AlertTriangle v-if="isRecurringCarryOver(slot.carryOverDaysCount)" :size="12" />
                    {{ formatCarryOverBadgeLabel(slot.carryOverDaysCount) }}
                  </span>
                </div>
                <div class="summary-risk-pill">
                  <span
                    class="badge"
                    :class="getWorkWeightBadgeClass(slot.weight)"
                    :data-testid="`summary-slot-weight-${idx}`"
                  >
                    {{ getWorkWeightLabel(slot.weight) }} (+{{ getWorkWeightBasePoints(slot.weight, pointSystem.basePoints) }})
                  </span>
                  <span
                    v-if="slot.priorityLevel === 'HIGH'"
                    class="badge badge-priority-high"
                    :data-testid="`summary-slot-priority-${idx}`"
                  >
                    Prioritas Tinggi
                  </span>
                  <span
                    v-else
                    class="badge badge-priority-normal"
                    :data-testid="`summary-slot-priority-${idx}`"
                  >
                    Prioritas Normal
                  </span>
                  <span v-if="slot.initialRisk === 'GREEN'" class="badge badge-active">GREEN — Terkendali</span>
                  <span v-else-if="slot.initialRisk === 'AMBER'" class="badge badge-warning">YELLOW — Berisiko</span>
                  <span v-else-if="slot.initialRisk === 'RED'" class="badge badge-danger">RED — Kritis</span>
                </div>
              </div>

              <div class="summary-task-text">
                {{ slot.taskText }}
              </div>

              <div class="summary-meta-grid">
                <div class="meta-field">
                  <span class="meta-label">Proyek:</span>
                  <span class="meta-pill project-pill">
                    {{ getProjectName(slot.projectCode) }}
                  </span>
                </div>

                <div
                  v-if="slot.referenceLink && !slot.beforeEvidences.some((e) => e.evidenceType === 'LINK' && e.externalUrl === slot.referenceLink)"
                  class="meta-field"
                >
                  <span class="meta-label">Tautan / PR / Tiket:</span>
                  <a
                    v-if="slot.referenceLink.startsWith('http')"
                    :href="slot.referenceLink"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="meta-link"
                    title="Buka tautan dokumen / PR"
                  >
                    <ExternalLink :size="11" />
                    <span class="truncate-link">{{ slot.referenceLink }}</span>
                  </a>
                  <span v-else class="meta-val text-link-inline">
                    <LinkIcon :size="11" />
                    <span>{{ slot.referenceLink }}</span>
                  </span>
                </div>

                <div v-if="slot.resolvingBlockerId" class="meta-field" :data-testid="`summary-resolving-blocker-${idx}`">
                  <span class="meta-label">Blocker Dikerjakan:</span>
                  <span class="meta-pill blocker-pill">
                    <AlertTriangle :size="11" />
                    <span>{{ getBlockerCode(slot.resolvingBlockerId) }}</span>
                  </span>
                </div>

                <div v-if="slot.linkedBlockerId" class="meta-field" :data-testid="`summary-hindered-blocker-${idx}`">
                  <span class="meta-label">Terhambat Blocker:</span>
                  <span class="meta-pill blocker-pill">
                    <AlertTriangle :size="11" />
                    <span>{{ getBlockerCode(slot.linkedBlockerId) }}</span>
                  </span>
                </div>
              </div>

              <!-- Callout jika AMBER / RED -->
              <div
                v-if="slot.initialRisk !== 'GREEN' && (slot.knownBlockerNote || slot.supportNeeded)"
                class="summary-callout"
              >
                <div v-if="slot.knownBlockerNote" class="callout-entry">
                  <span class="callout-tag">Potensi Hambatan:</span>
                  <span class="callout-desc">{{ slot.knownBlockerNote }}</span>
                </div>
                <div v-if="slot.supportNeeded" class="callout-entry">
                  <span class="callout-tag">Bantuan Dibutuhkan:</span>
                  <span class="callout-desc">{{ slot.supportNeeded }}</span>
                </div>
              </div>

              <EvidenceBeforeAfterCard
                :before-evidences="slot.beforeEvidences"
                :after-evidences="slot.afterEvidences"
                :no-before-evidence-declared="slot.noBeforeEvidenceDeclared"
                :show-after="slot.afterEvidences.length > 0"
                compact
              />
            </div>
          </div>
        </section>
      </template>

      <!-- Mode 2: Formulir Pengisian Komitmen Pagi (Sebelum Submit) -->
      <template v-else>
        <!-- Zero Commitment Option Box (IMP-029 & Fase 1.4) -->
        <div v-if="!isMorningReopenedActive" class="zero-box">
        <label class="zero-label">
          <input
            type="checkbox"
            v-model="isZeroCommitment"
            :disabled="isFormLocked"
            data-testid="zero-commitment-checkbox"
          />
          <span data-testid="zero-commitment-label">Hari ini tidak ada komitmen harian khusus (0 Komitmen)</span>
        </label>
        <div v-if="isZeroCommitment" class="zero-reason-box">
          <label for="zero-reason-input" class="form-label">
            Alasan Tidak Menetapkan Komitmen (Wajib Diisi) *
          </label>
          <textarea
            id="zero-reason-input"
            v-model="zeroCommitmentReason"
            class="input-control"
            rows="2"
            placeholder="Contoh: Mengikuti workshop arsitektur sistem seharian penuh bersama tim infra..."
            :disabled="isFormLocked"
            minlength="10"
            required
          ></textarea>
          <span class="field-sub" data-testid="zero-commitment-subtext">
            Pengajuan 0 Komitmen akan langsung dikirim ke atasan Anda untuk diperiksa (<strong>Menunggu Pemeriksaan Atasan</strong>). Jika disetujui, hari Anda dicatat resmi sebagai <strong>Bebas Komitmen (Disetujui)</strong> dan terbebas dari catatan Pelanggaran Pengisian (No Submission).
          </span>
        </div>
      </div>

      <!-- Butir 2.6: Pengingat pagi jika kemarin ada tugas berlanjut yang sah dilemburkan sebelum 09:30 WIB -->
      <div
        v-if="
          !isZeroCommitment &&
          !isFormLocked &&
          previousWorkdayOvertimeReminder?.eligible
        "
        class="alert-banner holiday-info morning-overtime-reminder"
        role="status"
        data-testid="morning-overtime-reminder-banner"
      >
        <Clock :size="18" class="text-green" />
        <div class="submitted-banner-content">
          <div class="submitted-banner-title">
            <strong>Pengingat Laporan Lembur Kemarin ({{ formatDateWib(previousWorkdayOvertimeReminder.workDate, previousWorkdayOvertimeReminder.workDate) }}):</strong>
          </div>
          <p class="submitted-banner-desc">
            Semalam melanjutkan salah satu tugas di bawah lewat lembur? Laporkan hasil lembur tanggal
            <strong>{{ formatDateWib(previousWorkdayOvertimeReminder.workDate, previousWorkdayOvertimeReminder.workDate) }}</strong>
            terlebih dahulu sebelum mengirim Morning Commitment (batas pukul
            <strong>{{ previousWorkdayOvertimeReminder.cutoffTime }} WIB</strong>) agar tugas yang sudah tuntas tidak ikut tersalin lagi.
          </p>
          <div class="submitted-banner-actions">
            <AccessLink
              :to="`/daily/overtime?workDate=${previousWorkdayOvertimeReminder.workDate}`"
              class="btn btn-secondary btn-sm"
              data-testid="btn-open-prev-overtime"
            >
              Isi Laporan Lembur Kemarin &rarr;
            </AccessLink>
          </div>
        </div>
      </div>

      <!-- Copy-Forward Section (FR-11, DEC-013) -->
      <section v-if="!isZeroCommitment && availableCarryOvers.length > 0" class="panel copy-forward-panel">
        <div class="panel-head clickable" @click="isCopyForwardOpen = !isCopyForwardOpen">
          <div>
            <h2>
              <Copy :size="14" class="copy-forward-inline-icon" />
              <span>Draf Tugas Berlanjut dari Kemarin</span>
            </h2>
          </div>
          <div class="head-right">
            <span class="badge badge-info">{{ availableCarryOvers.length }} Tersedia</span>
            <button type="button" class="btn btn-secondary icon-text-btn">
              <span>{{ isCopyForwardOpen ? 'Tutup' : 'Lihat Draf' }}</span>
              <ChevronUp v-if="isCopyForwardOpen" :size="15" />
              <ChevronDown v-else :size="15" />
            </button>
          </div>
        </div>

        <div v-if="isCopyForwardOpen" class="panel-body">
          <p class="copy-desc">
            Pilih tugas dari hari kerja sebelumnya untuk disalin ke slot komitmen hari ini:
          </p>
          <div class="carry-list">
            <div v-for="item in availableCarryOvers" :key="getCarryOverDraftKey(item)" class="carry-card">
              <label class="carry-check-wrap" :title="isDraftApplied(item) ? 'Sudah disalin ke slot hari ini' : 'Pilih item untuk disalin'">
                <input
                  v-model="selectedCarryOverIds"
                  type="checkbox"
                  class="carry-checkbox"
                  :value="getCarryOverDraftKey(item)"
                  :disabled="isFormLocked || isDraftApplied(item)"
                  data-testid="carry-over-checkbox"
                />
              </label>
              <div class="carry-main">
                <div class="carry-title">{{ item.taskText }}</div>
                <div class="carry-meta">
                  <span class="carry-meta-text">
                    <strong>Sumber:</strong>
                    {{
                      item.originType === 'OVERTIME_REPORT'
                        ? 'Laporan Lembur Kemarin'
                        : item.originType === 'ADDITIONAL_WORK'
                          ? 'Pekerjaan Tambahan Kemarin'
                          : 'Komitmen Pagi Kemarin'
                    }}
                  </span>
                  <span class="carry-meta-text"><strong>Keputusan EOD:</strong> Dilanjutkan</span>
                  <span v-if="item.weight" class="badge" :class="getWorkWeightBadgeClass(item.weight)">
                    {{ getWorkWeightLabel(item.weight) }} (+{{ getWorkWeightBasePoints(item.weight, pointSystem.basePoints) }})
                  </span>
                  <span v-if="item.priorityLevel === 'HIGH'" class="badge badge-priority-high">
                    Prioritas Tinggi
                  </span>
                  <span v-if="item.projectCode" class="carry-meta-text"><strong>Proyek:</strong> {{ item.projectCode }}</span>
                  <span
                    class="badge"
                    :class="isRecurringCarryOver(item.carryOverDaysCount) ? 'badge-carryover-recurring' : 'badge-warning'"
                    data-testid="carry-over-badge"
                  >
                    <AlertTriangle v-if="isRecurringCarryOver(item.carryOverDaysCount)" :size="12" />
                    {{ formatCarryOverBadgeLabel(item.carryOverDaysCount) }}
                  </span>
                  <span v-if="item.isAmberWarningAdvised || item.carryOverDaysCount >= 2" class="amber-advice">
                    Tugas berlanjut 2+ hari berturut-turut — Disarankan YELLOW (Waspada)
                  </span>
                </div>
                <div v-if="item.continuationReason" class="carry-note">
                  <span class="note-label">Catatan EOD Kemarin:</span>
                  <span class="note-val">"{{ item.continuationReason }}"</span>
                </div>
              </div>
              <button
                type="button"
                class="btn btn-secondary icon-text-btn"
                :disabled="isFormLocked || isDraftApplied(item)"
                @click="applyCarryOver(item)"
              >
                <Check v-if="isDraftApplied(item)" :size="14" />
                <Copy v-else :size="14" />
                <span>{{ isDraftApplied(item) ? 'Sudah Tersalin' : 'Salin ke Slot' }}</span>
              </button>
            </div>
          </div>
          <div class="carry-actions">
            <button
              type="button"
              class="btn btn-secondary icon-text-btn"
              data-testid="btn-apply-selected-carry-overs"
              :disabled="isFormLocked || selectedCarryOverIds.length === 0"
              @click="applySelectedCarryOvers"
            >
              <Copy :size="14" />
              <span>Gunakan Item Terpilih ke Slot Hari Ini</span>
            </button>
          </div>
        </div>
      </section>

      <!-- Panel Contoh Pekerjaan Divisi (Acuan Ukuran Bobot) -->
      <DivisionWeightExamplesPanel
        v-if="!isZeroCommitment && !isFormLocked"
        ref="examplesPanelRef"
        :division-examples="divisionExamples"
        :base-points="pointSystem.basePoints"
        :active-weight="activeExampleWeight"
        compact
      />

      <!-- Commitment Slots Form (Dinamis per Divisi) -->
      <section v-if="!isZeroCommitment" class="panel slots-panel">
        <div class="panel-head">
          <div>
            <div class="kicker">Slot Komitmen Harian</div>
            <h2>Daftar Komitmen Hari Ini ({{ commitmentSlots.length }}/{{ maxCommitments }})</h2>
          </div>
        </div>

        <div class="panel-body slots-body">
          <!-- Context Hint: Tomorrow Priority dari EOD Kemarin (Non-Binding Context) -->
          <div
            v-if="tomorrowPriority && !isZeroCommitment"
            class="tomorrow-priority-hint"
            data-testid="tomorrow-priority-banner"
          >
            <div class="tomorrow-priority-hint-content">
              <span class="tomorrow-priority-hint-label">
                <Bookmark :size="14" class="text-amber" />
                <span>Prioritas Kemarin Sore:</span>
              </span>
              <span class="tomorrow-priority-hint-text">"{{ tomorrowPriority }}"</span>
            </div>
            <span class="badge badge-warning">Hanya Referensi</span>
          </div>

          <div
            v-for="(slot, idx) in commitmentSlots"
            :key="idx"
            :id="`commitment-slot-${idx + 1}`"
            :ref="(el) => setSlotCardRef(idx, el)"
            class="slot-card"
            :class="{
              'amber-slot': slot.initialRisk === 'AMBER',
              'red-slot': slot.initialRisk === 'RED',
              'recurring-carryover-card': isRecurringCarryOver(slot.carryOverDaysCount),
              'slot-linked-highlight': highlightedSlotIdx === idx,
            }"
            :data-testid="`commitment-slot-card-${idx}`"
          >
            <div class="slot-header">
              <div class="slot-num-badge">
                <span>Komitmen #{{ idx + 1 }}</span>
                <span
                  v-if="slot.carryOverDaysCount > 0"
                  class="badge"
                  :class="isRecurringCarryOver(slot.carryOverDaysCount) ? 'badge-carryover-recurring' : 'badge-warning'"
                  data-testid="carry-over-badge"
                >
                  <AlertTriangle v-if="isRecurringCarryOver(slot.carryOverDaysCount)" :size="12" />
                  {{ formatCarryOverBadgeLabel(slot.carryOverDaysCount) }}
                </span>
              </div>
              <button
                v-if="commitmentSlots.length > minCommitments && !isFormLocked"
                type="button"
                class="remove-btn"
                title="Hapus slot"
                @click="removeSlot(idx)"
              >
                <Trash2 :size="16" />
              </button>
            </div>

            <div v-if="isRecurringCarryOver(slot.carryOverDaysCount)" class="carryover-recurring-alert" data-testid="carry-over-recurring-alert">
              <AlertTriangle :size="14" />
              <span>{{ formatCarryOverReminder(slot.carryOverDaysCount) }}</span>
            </div>

            <!-- Task text input -->
            <div class="form-group">
              <label class="form-label">Teks Komitmen Terukur *</label>
              <textarea
                v-model="slot.taskText"
                class="input-control"
                rows="2"
                :placeholder="commitmentPlaceholder"
                :disabled="isFormLocked"
                required
              ></textarea>
            </div>

            <!-- Proyek Terkait & Blocker yang Dikerjakan (2 Kolom Sejajar) -->
            <div class="form-row-meta" :data-testid="`morning-context-row-${idx}`">
              <div class="form-group">
                <label class="form-label">Proyek Terkait (Opsional)</label>
                <select
                  v-model="slot.projectCode"
                  class="input-control"
                  :disabled="isFormLocked"
                  :data-testid="`select-project-${idx}`"
                >
                  <option value="">-- Non-Proyek / Operasional Rutin --</option>
                  <option
                    v-for="prj in availableProjects"
                    :key="prj.projectCode"
                    :value="prj.projectCode"
                  >
                    [{{ prj.projectCode }}] {{ prj.projectName }}
                  </option>
                </select>
              </div>

              <div class="form-group">
                <label class="form-label">Blocker yang Dikerjakan (Opsional)</label>
                <select
                  v-model="slot.resolvingBlockerId"
                  class="input-control"
                  :disabled="isFormLocked"
                  :data-testid="`resolving-blocker-select-${idx}`"
                  @change="handleResolvingBlockerChange(idx)"
                >
                  <option value="">-- Tidak Mengerjakan Blocker --</option>
                  <option
                    v-for="blk in getResolvingBlockerOptions(idx)"
                    :key="blk.id"
                    :value="blk.id"
                    :disabled="blk.disabled"
                  >
                    {{ blk.label }}{{ blk.disabled ? ' (Sudah dipakai hari ini)' : '' }}
                  </option>
                  <option
                    v-if="slot.resolvingBlockerId && !activeBlockers.some((b) => b.id === slot.resolvingBlockerId)"
                    :value="slot.resolvingBlockerId"
                  >
                    Tiket Blocker Tertaut (#BLK-{{ slot.resolvingBlockerId.slice(0, 6).toUpperCase() }})
                  </option>
                </select>
              </div>
            </div>
            <p
              class="field-helper-text"
              :data-testid="`morning-blocker-link-helper-${idx}`"
              style="margin: -8px 0 2px; font-size: 12px; color: var(--color-text-secondary, #5B6B65); line-height: 1.4;"
            >
              Pilih Blocker di sini hanya jika perbaikan Blocker tersebut menjadi pekerjaan utama komitmen Anda. Penanganan Blocker biasa dan Beri Bantuan cukup dilakukan di Antrean Blocker.
            </p>

            <!-- Bukti Kondisi Sebelum (Gelombang 2A — Wajib Cerdas) -->
            <div class="form-group">
              <EvidenceUploader
                stage="BEFORE"
                v-model:files="slot.beforeFiles"
                v-model:links="slot.beforeLinks"
                v-model:no-before-evidence-declared="slot.noBeforeEvidenceDeclared"
                :legacy-reference-link="slot.referenceLink"
                :allow-no-before-declaration="true"
                :required="true"
                :disabled="isFormLocked"
              />
            </div>

            <!-- Ukuran Bobot & Tingkat Prioritas Pekerjaan (Fase 3.2) -->
            <div class="weight-priority-grid" :data-testid="`weight-priority-grid-${idx}`">
              <div class="form-group">
                <div class="label-with-link">
                  <label class="form-label">Ukuran Bobot Pekerjaan *</label>
                  <button
                    type="button"
                    class="btn-inline-examples"
                    :data-testid="`btn-open-examples-${idx}`"
                    @click="focusWeightExamples(slot.weight)"
                  >
                    Lihat Contoh Divisi
                  </button>
                </div>
                <div class="weight-options">
                  <label
                    v-for="opt in WORK_WEIGHT_OPTIONS"
                    :key="opt.value"
                    class="weight-option-card"
                    :class="{ selected: slot.weight === opt.value }"
                    :data-testid="`slot-${idx}-weight-${opt.value}`"
                  >
                    <input
                      type="radio"
                      :name="`weight-${idx}`"
                      :value="opt.value"
                      v-model="slot.weight"
                      :disabled="isFormLocked"
                    />
                    <span class="weight-opt-top">
                      <span class="weight-opt-label">{{ opt.label }}</span>
                      <span class="weight-opt-pts">+{{ getWorkWeightBasePoints(opt.value, pointSystem.basePoints) }}</span>
                    </span>
                    <span class="weight-opt-desc">{{ opt.shortDesc }}</span>
                  </label>
                </div>
                <AiWeightSuggestBox
                  :enabled="Boolean(pointSystem.aiSuggestEnabled)"
                  :task-text="slot.taskText"
                  :selected-weight="slot.weight"
                  :project-code="slot.projectCode || null"
                  :blocker-id="slot.resolvingBlockerId || slot.linkedBlockerId || null"
                  source-stage="MORNING_DRAFT"
                  :disabled="isFormLocked"
                  @apply="slot.weight = $event"
                />
              </div>

              <div class="form-group">
                <div class="label-with-link">
                  <label class="form-label">Tingkat Prioritas *</label>
                  <span class="priority-quota-hint" :data-testid="`priority-quota-hint-${idx}`">
                    Kuota Prioritas Tinggi Mandiri: {{ selfHighPriorityUsed }}/{{ maxSelfHighPriority }} hari ini
                  </span>
                </div>
                <div class="priority-options">
                  <label
                    class="priority-option-card"
                    :class="{ selected: slot.priorityLevel === 'NORMAL' }"
                    :data-testid="`slot-${idx}-priority-NORMAL`"
                  >
                    <input
                      type="radio"
                      :name="`priority-${idx}`"
                      value="NORMAL"
                      v-model="slot.priorityLevel"
                      :disabled="isFormLocked"
                    />
                    <span class="priority-opt-title">Normal</span>
                    <span class="priority-opt-sub">Pekerjaan harian reguler · Poin dasar</span>
                  </label>
                  <label
                    class="priority-option-card high"
                    :class="{
                      selected: slot.priorityLevel === 'HIGH',
                      disabled:
                        slot.priorityLevel !== 'HIGH' &&
                        !isCriticalBlockerId(slot.linkedBlockerId) &&
                        !isCriticalBlockerId(slot.resolvingBlockerId) &&
                        selfHighPriorityUsed >= maxSelfHighPriority,
                    }"
                    :data-testid="`slot-${idx}-priority-HIGH`"
                  >
                    <input
                      type="radio"
                      :name="`priority-${idx}`"
                      value="HIGH"
                      v-model="slot.priorityLevel"
                      :disabled="
                        isFormLocked ||
                        (slot.priorityLevel !== 'HIGH' &&
                          !isCriticalBlockerId(slot.linkedBlockerId) &&
                          !isCriticalBlockerId(slot.resolvingBlockerId) &&
                          selfHighPriorityUsed >= maxSelfHighPriority)
                      "
                    />
                    <span class="priority-opt-title">Prioritas Tinggi</span>
                    <span class="priority-opt-sub">Pekerjaan mendesak · +{{ getPriorityBonusPoints(slot.weight, 'HIGH', pointSystem) }} poin jika tuntas</span>
                  </label>
                </div>
              </div>
            </div>

            <!-- Initial Risk Selection -->
            <div class="form-group">
              <label class="form-label">Tingkat Risiko Tugas Hari Ini *</label>
              <div class="risk-options">
                <label
                  class="risk-card green"
                  :class="{ selected: slot.initialRisk === 'GREEN' }"
                >
                  <input
                    type="radio"
                    :name="`risk-${idx}`"
                    value="GREEN"
                    v-model="slot.initialRisk"
                    :disabled="isFormLocked"
                    @change="handleRiskChange(idx, 'GREEN')"
                  />
                  <div class="risk-title">GREEN</div>
                  <div class="risk-desc">Terkendali Mandiri (Tanpa hambatan eksternal)</div>
                </label>

                <label
                  class="risk-card amber"
                  :class="{ selected: slot.initialRisk === 'AMBER' }"
                >
                  <input
                    type="radio"
                    :name="`risk-${idx}`"
                    value="AMBER"
                    v-model="slot.initialRisk"
                    :disabled="isFormLocked"
                  />
                  <div class="risk-title">YELLOW</div>
                  <div class="risk-desc">Ada Dependensi / Potensi Hambatan</div>
                </label>

                <label
                  class="risk-card red"
                  :class="{ selected: slot.initialRisk === 'RED' }"
                >
                  <input
                    type="radio"
                    :name="`risk-${idx}`"
                    value="RED"
                    v-model="slot.initialRisk"
                    :disabled="isFormLocked"
                  />
                  <div class="risk-title">RED</div>
                  <div class="risk-desc">Kritis / Memerlukan Intervensi Atasan</div>
                </label>
              </div>
            </div>

            <!-- Known Blocker & Support Needed (Muncul jika AMBER / RED) -->
            <div v-if="slot.initialRisk === 'AMBER' || slot.initialRisk === 'RED'" class="blocker-inputs-box">
              <div class="form-group">
                <label class="form-label">
                  {{
                    slot.initialRisk === 'RED'
                      ? 'Tiket Blocker Penyebab Hambatan (Wajib untuk RED) *'
                      : 'Tiket Blocker Penyebab Hambatan (Opsional)'
                  }}
                </label>
                <select
                  v-model="slot.linkedBlockerId"
                  class="input-control"
                  :disabled="isFormLocked"
                  :required="slot.initialRisk === 'RED'"
                  :data-testid="`hindered-blocker-select-${idx}`"
                  @change="handleHinderedByBlockerChange(idx)"
                >
                  <option value="">
                    {{
                      slot.initialRisk === 'RED'
                        ? '-- Pilih Tiket Blocker Penyebab (Wajib) --'
                        : '-- Tidak Terkait Tiket Blocker Aktif --'
                    }}
                  </option>
                  <option
                    v-for="blk in getHinderingBlockerOptions(idx)"
                    :key="blk.id"
                    :value="blk.id"
                    :disabled="blk.disabled"
                  >
                    {{ blk.label }}{{ blk.disabled ? ' (Sedang dipilih sebagai Blocker yang Dikerjakan)' : '' }}
                  </option>
                  <option
                    v-if="slot.linkedBlockerId && !activeBlockers.some((b) => b.id === slot.linkedBlockerId)"
                    :value="slot.linkedBlockerId"
                  >
                    Tiket Blocker Tertaut (#BLK-{{ slot.linkedBlockerId.slice(0, 6).toUpperCase() }})
                  </option>
                </select>
              </div>

              <!-- Panduan & Tombol Pintas Cara A untuk RED (DEC-020) -->
              <div
                v-if="slot.initialRisk === 'RED' && !isFormLocked"
                class="blocker-cta-box red-cta"
                :data-testid="`red-blocker-cta-${idx}`"
                style="margin-top: 0;"
              >
                <div class="blocker-cta-text">
                  <AlertTriangle :size="15" />
                  <span>
                    {{
                      slot.linkedBlockerId
                        ? 'Tiket Blocker aktif sudah tertaut sebagai penyebab hambatan RED.'
                        : 'Status RED wajib dikaitkan ke tiket Blocker penyebab hambatan. Pilih tiket pada kolom di atas, atau buat tiket baru (draf tersimpan otomatis).'
                    }}
                  </span>
                </div>
                <button
                  v-if="!slot.linkedBlockerId"
                  type="button"
                  class="btn-create-blocker-shortcut"
                  :data-testid="`btn-create-blocker-for-slot-${idx}`"
                  @click="goToRaiseBlockerForSlot(idx)"
                >
                  + Buat Tiket Blocker Sekarang
                </button>
              </div>

              <!-- Panduan ringkas untuk AMBER (DEC-021) -->
              <div
                v-else-if="slot.initialRisk === 'AMBER' && !isFormLocked"
                class="blocker-cta-box amber-cta"
                :data-testid="`amber-blocker-hint-${idx}`"
                style="margin-top: 0;"
              >
                <span>
                  Opsional untuk <strong>YELLOW</strong>: biarkan tanpa tiket jika sekadar antisipasi dan pekerjaan masih bisa berjalan, atau pilih tiket penyebab hambatan pada kolom di atas.
                </span>
                <button
                  v-if="!slot.linkedBlockerId"
                  type="button"
                  class="btn-link-shortcut"
                  :data-testid="`btn-optional-blocker-for-slot-${idx}`"
                  @click="goToRaiseBlockerForSlot(idx)"
                >
                  + Buat Tiket Blocker Baru
                </button>
              </div>

              <div class="form-group">
                <label class="form-label">Uraian Resiko atau Potensi Kendala *</label>
                <textarea
                  v-model="slot.knownBlockerNote"
                  class="input-control"
                  rows="2"
                  placeholder="Jelaskan apa/siapa yang ditunggu atau dependensi apa yang berpotensi menghambat..."
                  :disabled="isFormLocked"
                  required
                ></textarea>
              </div>

              <div class="form-group">
                <label class="form-label">Tindakan / Bantuan yang Diharapkan (Opsional)</label>
                <input
                  v-model="slot.supportNeeded"
                  type="text"
                  class="input-control"
                  placeholder="Misal: Butuh Tech Lead bantu review PR sebelum jam 13:00"
                  :disabled="isFormLocked"
                />
              </div>
            </div>
          </div>

          <!-- Bottom Add Slot Action (Linear Downward Flow) -->
          <div v-if="!isFormLocked" class="slots-bottom-action">
            <button
              v-if="commitmentSlots.length < maxCommitments"
              type="button"
              class="btn-add-slot-bottom"
              @click="addSlot"
              data-testid="add-slot-btn"
            >
              <Plus :size="16" />
              <span>Tambah Slot Komitmen ({{ commitmentSlots.length }}/{{ maxCommitments }})</span>
            </button>
            <div v-else class="slots-max-hint">
              <CheckCircle2 :size="15" class="text-green" />
              <span>Batas maksimal {{ maxCommitments }} komitmen harian telah tercapai.</span>
            </div>
          </div>
        </div>
      </section>
        <!-- Action Footer -->
        <div v-if="!isFormLocked" class="action-footer">
          <div class="footer-info">
            <span class="footer-info-text">
              Pastikan seluruh komitmen telah diisi dengan akurat sebelum batas cut-off.
            </span>
            <div v-if="draftSavedAt" class="draft-status-row" data-testid="draft-saved-status">
              <span class="badge badge-info">
                Draf tersimpan pukul {{ formatTime(draftSavedAt) }}
              </span>
              <button
                type="button"
                class="btn-link-reset"
                data-testid="btn-clear-draft"
                @click="clearLocalDraft(false)"
              >
                Reset Draf
              </button>
            </div>
          </div>
          <div class="footer-btns">
            <button
              id="btn-save-draft"
              data-testid="btn-save-draft"
              type="button"
              class="btn btn-secondary"
              :disabled="submitting"
              @click="saveLocalDraft(false)"
            >
              <Save :size="15" />
              <span>Simpan Draf</span>
            </button>
            <button
              id="btn-submit-morning"
              data-testid="btn-submit-morning"
              type="button"
              class="btn btn-primary"
              :disabled="submitting"
              @click="submitMorningCheckin"
            >
              <span>{{ submitting ? 'Mengirim...' : 'Kirim Morning Commitment' }}</span>
            </button>
          </div>
        </div>
      </template>
    </main>

    <BackToTopButton />
  </div>
</template>

<style scoped>
.daily-layout {
  min-height: 100vh;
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

/* Workflow Step Bar */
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
  background: #FEF2F2;
  border: 1px solid #FCA5A5;
  color: #B91C1C;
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
  background: #DC2626;
  border-color: #DC2626;
  color: #FFFFFF;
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

/* Main Content */
.main-content {
  max-width: 960px;
  width: 100%;
  margin: 0 auto;
  padding: 28px 24px 64px;
  display: flex;
  flex-direction: column;
  gap: 22px;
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

/* Panels */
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

.panel-head.clickable {
  cursor: pointer;
}

.head-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.copy-forward-panel {
  border-radius: var(--radius-sm);
  overflow: hidden;
}

.copy-forward-panel .panel-head {
  padding: 8px 12px;
  gap: 10px;
  background: var(--color-surface-subtle);
  border-bottom: none;
  transition: background-color 0.15s ease;
}

.copy-forward-panel .panel-head:hover {
  background: var(--color-brand-tint);
}

.copy-forward-panel .panel-head h2 {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--color-text-primary);
}

.copy-forward-inline-icon {
  color: var(--color-brand-primary);
  flex-shrink: 0;
}

.copy-forward-panel .head-right {
  gap: 8px;
}

.copy-forward-panel .badge {
  padding: 2px 8px;
  font-size: 11px;
}

.copy-forward-panel .btn-secondary.icon-text-btn {
  padding: 4px 10px;
  font-size: 12px;
  height: auto;
}

.copy-forward-panel .panel-body {
  border-top: 1px solid var(--color-border-subtle);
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

/* Context Grid */
.context-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
}

.context-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  overflow-wrap: anywhere;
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

.context-sub {
  font-size: 11px;
  color: var(--color-text-secondary);
}

/* Alerts */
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

.alert-banner.leave {
  background: var(--color-status-green-bg);
  border: 1px solid var(--color-status-green-border);
  color: var(--color-status-green-fg);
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

/* Summary Cards (Mode Review / Pasca-Submit Resmi) */
.summary-panel,
.zero-summary-panel {
  margin-top: 16px;
}

.summary-head-badge {
  display: flex;
  align-items: center;
  gap: 8px;
}

.summary-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
}

.summary-card {
  background: var(--color-canvas);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.summary-card.summary-card-amber {
  border-left: 4px solid #f59e0b;
}

.summary-card.summary-card-red {
  border-left: 4px solid #ef4444;
}

.summary-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  line-height: 1.2;
}

.summary-slot-badge {
  display: flex;
  align-items: center;
  gap: 8px;
}

.slot-number {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-brand-primary);
}

.summary-risk-pill .badge {
  font-size: 11px;
  padding: 2px 8px;
  font-weight: 600;
}

.summary-task-text {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--color-text-primary);
  line-height: 1.45;
}

.summary-meta-grid {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-top: 8px;
  border-top: 1px dashed var(--color-border-subtle);
}

.meta-field {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  line-height: 1.35;
}

.meta-label {
  color: var(--color-text-secondary);
  font-weight: 600;
  white-space: nowrap;
  font-size: 11.5px;
  min-width: 125px;
  flex-shrink: 0;
}

.meta-val {
  color: var(--color-text-primary);
  font-size: 11.5px;
}

.meta-val.text-muted {
  color: var(--color-text-disabled);
  font-weight: 500;
}

.text-link-inline {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-text-primary);
  font-size: 11.5px;
}

.meta-pill {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: var(--radius-sm, 4px);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.meta-pill.project-pill {
  background: var(--color-surface);
  color: var(--color-brand-primary);
  border: 1px solid var(--color-border-subtle);
}

.meta-pill.blocker-pill {
  background: #FEF3C7;
  color: #92400E;
  border: 1px solid #FCD34D;
}

.meta-link {
  font-size: 11.5px;
  color: var(--color-brand-primary);
  font-weight: 600;
  text-decoration: underline;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 480px;
}

.truncate-link {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.summary-callout {
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11.5px;
  margin-top: 2px;
}

.callout-entry {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.callout-tag {
  font-weight: 700;
  color: var(--color-text-secondary);
  min-width: 120px;
  font-size: 11.5px;
}

.callout-desc {
  color: var(--color-text-primary);
  line-height: 1.35;
}

.zero-summary-panel .panel-body {
  padding: 14px 16px;
}

.zero-summary-card {
  background: var(--color-canvas);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.zero-summary-badge-row {
  margin-bottom: 2px;
}

.zero-summary-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.zero-summary-reason {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
  font-style: italic;
  padding: 8px 12px;
  background: var(--color-surface-subtle);
  border-radius: var(--radius-sm, 4px);
  border-left: 3px solid var(--color-brand-primary);
}

.zero-summary-note {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--color-text-secondary);
  margin-top: 2px;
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

.alert-banner.late {
  background: var(--color-timing-late-bg);
  border: 1px solid var(--color-timing-late-border);
  color: var(--color-timing-late-fg);
}

/* Zero Commitment Box */
.zero-box {
  background: var(--color-surface);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-sm);
  padding: 16px 20px;
}

.zero-label {
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 600;
  font-size: 13px;
  color: var(--color-text-primary);
  cursor: pointer;
}

.zero-reason-box {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--color-border-subtle);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.zero-reason-box .field-sub {
  font-size: 12px;
  color: var(--color-text-secondary);
  line-height: 1.5;
}

.zero-reason-box .field-sub strong {
  color: var(--color-text-primary);
  font-weight: 600;
}

/* Copy forward panel */
.copy-desc {
  font-size: 13px;
  color: var(--color-text-secondary);
  margin-bottom: 12px;
}

.carry-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.carry-card {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 16px;
  background: var(--color-canvas);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
}

.carry-check-wrap {
  display: inline-flex;
  align-items: center;
  padding-top: 2px;
  cursor: pointer;
}

.carry-checkbox {
  width: 16px;
  height: 16px;
  cursor: pointer;
  accent-color: var(--color-brand-primary);
}

.carry-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
  margin-bottom: 6px;
}

.carry-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.carry-meta-text {
  font-size: 11.5px;
  color: var(--color-text-secondary);
}

.carry-meta-text strong {
  color: var(--color-text-primary);
}

.carry-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}

.amber-advice {
  font-size: 11px;
  color: var(--color-status-amber-fg);
  font-weight: 600;
}

.carry-main {
  flex: 1;
  margin-right: 16px;
}

.carry-note {
  margin-top: 8px;
  padding: 8px 12px;
  background: var(--color-surface-subtle, #f8fafc);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm, 6px);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.carry-note .note-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.carry-note .note-val {
  font-size: 12px;
  color: var(--color-text-primary);
  font-style: italic;
  line-height: 1.45;
}

/* Tomorrow Priority Context Hint */
.tomorrow-priority-hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  background: var(--color-surface-subtle, #f8fafc);
  border: 1px solid var(--color-border-subtle);
  border-left: 3px solid var(--color-status-amber, #d97706);
  border-radius: var(--radius-sm, 6px);
  margin-bottom: 2px;
}

.tomorrow-priority-hint-content {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  flex: 1;
}

.tomorrow-priority-hint-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.tomorrow-priority-hint-text {
  font-size: 13px;
  font-style: italic;
  color: var(--color-text-primary);
  line-height: 1.45;
}

/* Slots Form */
.slots-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.slots-bottom-action {
  margin-top: 4px;
  display: flex;
  justify-content: center;
}

.btn-add-slot-bottom {
  width: 100%;
  padding: 12px 18px;
  background: var(--color-surface);
  border: 1.5px dashed var(--color-brand-primary);
  border-radius: var(--radius-sm);
  color: var(--color-brand-primary);
  font-size: 13.5px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.btn-add-slot-bottom:hover {
  background: var(--color-brand-tint);
  border-style: solid;
}

.slots-max-hint {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--color-text-secondary);
  padding: 10px 16px;
  background: var(--color-surface-subtle);
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-subtle);
  width: 100%;
  justify-content: center;
}

.slot-card {
  background: var(--color-canvas);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  scroll-margin-top: 88px;
  transition: box-shadow 0.3s ease, border-color 0.3s ease;
}

.slot-card.slot-linked-highlight {
  border-color: #00674D;
  box-shadow: 0 0 0 4px rgba(0, 103, 77, 0.18);
}

.slot-card.amber-slot {
  border-left: 4px solid #f59e0b;
}

.slot-card.red-slot {
  border-left: 4px solid #ef4444;
}

.slot-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.slot-num-badge {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
  color: var(--color-brand-primary);
}

.remove-btn {
  background: transparent;
  border: none;
  color: #dc2626;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  border-radius: var(--radius-sm);
  transition: color 0.15s ease, opacity 0.15s ease;
}

.remove-btn:hover {
  color: #991b1b;
  opacity: 0.8;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  width: 100%;
  max-width: 100%;
}

.form-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-primary);
  white-space: normal;
  line-height: 1.35;
}

.input-control {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 9px 12px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  font-size: 13px;
  background: #fff;
  color: var(--color-text-primary);
  text-overflow: ellipsis;
}

select.input-control {
  appearance: none;
  -webkit-appearance: none;
  -moz-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='15' height='15' viewBox='0 0 24 24' fill='none' stroke='%235C6E68' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
  background-size: 15px 15px;
  padding-right: 36px;
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
}

.input-control:focus {
  outline: none;
  border-color: var(--color-brand-primary);
}

.input-with-icon {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
  flex: 1;
}

.inner-icon {
  position: absolute;
  left: 10px;
  color: var(--color-text-secondary);
}

.input-control.with-icon {
  padding-left: 32px;
  width: 100%;
}

/* Risk radio cards */
.risk-options {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.risk-card {
  padding: 12px 14px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: #fff;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.risk-card input {
  display: none;
}

.risk-title {
  font-size: 13px;
  font-weight: 800;
}

.risk-desc {
  font-size: 11px;
  color: var(--color-text-secondary);
  line-height: 1.35;
}

.risk-card.green.selected {
  border-color: #22c55e;
  background: var(--color-status-green-bg);
}

.risk-card.green .risk-title {
  color: var(--color-status-green-fg);
}

.risk-card.amber.selected {
  border-color: #f59e0b;
  background: var(--color-status-amber-bg);
}

.risk-card.amber .risk-title {
  color: var(--color-status-amber-fg);
}

.risk-card.red.selected {
  border-color: #ef4444;
  background: var(--color-status-red-bg);
}

.risk-card.red .risk-title {
  color: var(--color-status-red-fg);
}

.blocker-inputs-box {
  background: #fff;
  border: 1px dashed var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* Footer */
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

@media (max-width: 768px) {
  .action-footer {
    flex-direction: column;
    align-items: stretch;
  }
  .footer-btns {
    justify-content: flex-end;
    flex-wrap: wrap;
  }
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

.icon-text-btn {
  height: 32px;
  padding: 4px 10px;
  font-size: 12px;
}

/* Badges */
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

.slots-panel {
  overflow: visible;
}

.form-row-meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
}

@media (max-width: 900px) {
  .form-row-meta {
    grid-template-columns: 1fr;
  }
}

.risk-card {
  min-width: 0;
}

@media (max-width: 768px) {
  .workflow-bar {
    padding: 8px 12px;
    flex-direction: row;
    align-items: center;
    gap: 0;
    min-width: 0;
    max-width: 100%;
  }

  .step-items {
    display: flex;
    flex-wrap: nowrap;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    gap: 6px;
    width: 100%;
    min-width: 0;
    max-width: 100%;
    padding-bottom: 1px;
  }

  .step-items::-webkit-scrollbar {
    display: none;
  }

  .step-item {
    flex: 0 0 auto;
    font-size: 12.5px;
    padding: 6px 11px;
    border-radius: 999px;
    border: 1px solid var(--color-border-subtle);
    background: var(--color-surface);
    white-space: nowrap;
  }

  .step-item.active {
    background: #EBF5F0;
    border-color: var(--color-brand-primary);
    color: var(--color-brand-primary);
  }

  .step-num {
    width: 18px;
    height: 18px;
    font-size: 10.5px;
  }

  .workflow-actions {
    display: none;
  }

  .main-content {
    padding: 20px 16px 48px;
    gap: 16px;
  }

  .panel {
    min-width: 0;
  }

  .panel-head {
    padding: 14px 16px;
    flex-wrap: wrap;
    gap: 8px;
  }

  .panel-body {
    padding: 16px;
  }

  .context-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .toast-popup {
    left: 16px;
    right: 16px;
    top: 16px;
  }
}

@media (max-width: 640px) {
  .slot-card {
    min-width: 0;
    padding: 14px;
  }

  .risk-options {
    grid-template-columns: 1fr;
  }

  .summary-body {
    padding: 12px;
  }

  .summary-card {
    padding: 12px 14px;
    min-width: 0;
  }

  .summary-card-top {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  .summary-slot-badge {
    flex-wrap: wrap;
  }

  .slot-number {
    white-space: nowrap;
  }

  .summary-risk-pill {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .meta-field {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }

  .meta-label {
    min-width: 0;
  }

  .meta-pill {
    max-width: 100%;
    overflow-wrap: anywhere;
  }

  .meta-link {
    max-width: 100%;
  }

  .callout-entry {
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }

  .callout-tag {
    min-width: 0;
  }
}

.blocker-cta-box {
  margin-top: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 12px;
  line-height: 1.45;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.blocker-cta-box.red-cta {
  background: #FEF2F2;
  border: 1px solid #FECACA;
  color: #991B1B;
}

.blocker-cta-box.amber-cta {
  background: #FFFBEB;
  border: 1px solid #FDE68A;
  color: #92400E;
}

.blocker-cta-text {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 260px;
}

.btn-create-blocker-shortcut {
  padding: 7px 12px;
  border-radius: 6px;
  border: none;
  background: #B91C1C;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.btn-create-blocker-shortcut:hover {
  background: #991B1B;
}

.btn-link-shortcut {
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid #F59E0B;
  background: #fff;
  color: #92400E;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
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

.zero-reviewer-hint {
  font-size: 12px;
  color: var(--color-text-secondary);
  margin-left: 8px;
}

.zero-status-headline {
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-text-secondary);
  margin: 8px 0 12px;
}

.zero-status-headline strong {
  color: var(--color-text-primary);
}

.zero-review-note-box {
  margin-top: 10px;
  padding: 9px 12px;
  border-radius: 6px;
  background: var(--color-surface-subtle);
  border: 1px solid var(--color-border-subtle);
  font-size: 12.5px;
  color: var(--color-text-primary);
}

.alert-banner.holiday-info {
  background: var(--color-brand-tint);
  border: 1px solid var(--color-brand-secondary);
  color: var(--color-brand-primary);
}

.holiday-optional-panel {
  border-color: var(--color-brand-secondary);
}

.holiday-optional-body {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
}

.holiday-optional-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--color-text-secondary);
}

.weight-priority-grid {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-top: 4px;
}

.label-with-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.label-with-link .form-label {
  margin-bottom: 0;
}

.btn-inline-examples {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid #b7dfd0;
  background: #f2faf6;
  color: var(--color-brand-primary);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  transition: background 0.15s, border-color 0.15s;
}

.btn-inline-examples:hover {
  background: #e6f4ee;
  border-color: var(--color-brand-primary);
}

.priority-quota-hint {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--color-surface-subtle);
  border: 1px solid var(--color-border-subtle);
  font-size: 11.5px;
  color: var(--color-text-secondary);
  font-weight: 600;
}

.weight-options {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.weight-option-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-start;
  gap: 5px;
  padding: 11px 14px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s, background 0.15s;
}

.weight-option-card:hover:not(.selected) {
  border-color: var(--color-border-strong);
  background: var(--color-surface-subtle);
}

.weight-option-card input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.weight-option-card.selected {
  background: #e6f4ee;
  border-color: var(--color-brand-primary);
}

.weight-opt-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.weight-opt-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.weight-opt-pts {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--color-surface-subtle);
  color: var(--color-brand-primary);
  white-space: nowrap;
}

.weight-option-card.selected .weight-opt-pts {
  background: var(--color-brand-primary);
  color: #fff;
}

.weight-opt-desc {
  font-size: 11px;
  color: var(--color-text-secondary);
  line-height: 1.35;
}

.priority-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.priority-option-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-start;
  gap: 4px;
  padding: 12px 14px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s, background 0.15s;
}

.priority-option-card:hover:not(.selected):not(.disabled) {
  border-color: var(--color-border-strong);
  background: var(--color-surface-subtle);
}

.priority-option-card.high:hover:not(.selected):not(.disabled) {
  border-color: #fb923c;
  background: #fff7ed;
}

.priority-option-card.high:hover:not(.selected):not(.disabled) .priority-opt-title {
  color: #c2410c;
}

.priority-option-card input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.priority-option-card.selected {
  background: #e6f4ee;
  border-color: var(--color-brand-primary);
}

.priority-option-card.selected .priority-opt-title {
  color: var(--color-brand-primary);
}

.priority-option-card.high.selected {
  background: #fff7ed;
  border-color: #ea580c;
}

.priority-option-card.high.selected .priority-opt-title {
  color: #c2410c;
}

.priority-option-card.disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.priority-opt-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.priority-opt-sub {
  font-size: 11px;
  color: var(--color-text-secondary);
  line-height: 1.35;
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

.badge-priority-normal {
  background: var(--color-surface-subtle);
  color: var(--color-text-secondary);
  border: 1px solid var(--color-border-subtle);
}

@media (max-width: 768px) {
  .weight-options {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 520px) {
  .priority-options {
    grid-template-columns: 1fr;
  }
}

</style>
