<script setup lang="ts">
import ToastPopup from '../../components/ToastPopup.vue';
import TopBar from '../../components/TopBar.vue';
import AccessLink from '../../components/AccessLink.vue';
import EvidenceUploader from '../../components/EvidenceUploader.vue';
import EvidenceBeforeAfterCard from '../../components/EvidenceBeforeAfterCard.vue';
import DivisionWeightExamplesPanel from '../../components/DivisionWeightExamplesPanel.vue';
import type { WorkEvidenceItem } from '../../utils/evidenceUrl';
import { ref, computed, onMounted, watch } from 'vue';
import { apiClient } from '../../api/client';
import { getBlockerStatusLabel } from '../../utils/blockerStatus';
import { formatDateSpanWib, formatDateWib } from '../../utils/dateTime';
import { isInternStatus } from '../../utils/employmentStatus';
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
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Info,
  AlertCircle,
  AlertTriangle,
  Briefcase,
  ChevronDown,
  CalendarCheck,
  Lock,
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

interface AdditionalWorkItem {
  id: string;
  taskText: string;
  reason: string;
  projectCode?: string | null;
  linkedBlockerId?: string | null;
  referenceLink?: string | null;
  weight?: WorkWeightKey;
  approvedWeight?: WorkWeightKey | null;
  priorityLevel?: TaskPriorityKey;
  isOvertimeClaim?: boolean;
  overtimeNote?: string | null;
  overtimeWorkDate?: string | null;
  isHolidayWorkClaim?: boolean;
  holidayWorkNote?: string | null;
  noBeforeEvidenceDeclared?: boolean;
  beforeEvidences?: WorkEvidenceItem[];
  afterEvidences?: WorkEvidenceItem[];
  assignedByUser?: { id: string; fullName: string };
  createdAt: string;
}

interface SimpleUser {
  id: string;
  fullName: string;
  email: string;
  employmentStatus?: string;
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
}

// State
const loading = ref(false);
const submitting = ref(false);
const deleting = ref(false);
const recordId = ref<string | null>(null);
const workDate = ref('');
const dayCategory = ref<
  'REGULAR_WORKDAY' | 'WEEKEND' | 'HOLIDAY_EXPECTED_WORK' | 'HOLIDAY_OPTIONAL_WORK'
>('REGULAR_WORKDAY');
const holidayName = ref<string | null>(null);
const activeLeave = ref<ActiveLeave | null>(null);
const activeExemption = ref<ActiveExemption | null>(null);
const morningSubmittedAt = ref<string | null>(null);
const isMorningLocked = ref(false);
const morningLockCutoff = ref('09:30');
const eodSubmittedAt = ref<string | null>(null);
const isEodLocked = ref(false);
const eodLockCutoff = ref('21:00');
const additionalWorks = ref<AdditionalWorkItem[]>([]);
const morningCommitments = ref<any[]>([]);
const availableManagers = ref<SimpleUser[]>([]);
const availableProjects = ref<ProjectOption[]>([]);
const activeBlockers = ref<ActiveBlockerOption[]>([]);
const isBlockerPickerOpen = ref(false);
const editingWorkId = ref<string | null>(null);
const deletingWorkId = ref<string | null>(null);
const deleteReason = ref('');
const formSectionRef = ref<HTMLElement | null>(null);
const pointSystem = ref<PointSystemSummary>({ ...DEFAULT_POINT_SYSTEM_SUMMARY });
const divisionExamples = ref<DivisionExamplesSummary | null>(null);
const examplesPanelRef = ref<InstanceType<typeof DivisionWeightExamplesPanel> | null>(null);

const SELF_CREATED_REASONS = new Set([
  'MISSED_IN_PLANNING',
  'MORNING_CUTOFF_MISSED',
  'PRIORITY_CHANGE',
  'OTHER',
]);
const MISSED_MORNING_REASONS = new Set([
  'MISSED_IN_PLANNING',
  'MORNING_CUTOFF_MISSED',
]);

const selfCreatedAdditionalCount = computed(
  () =>
    additionalWorks.value.filter(
      (item) => SELF_CREATED_REASONS.has(item.reason) && item.id !== editingWorkId.value,
    ).length,
);
const isTotalMaxReached = computed(() => additionalWorks.value.length >= 10);
const isSelfMaxReached = computed(() => selfCreatedAdditionalCount.value >= 5);
const isMaxReached = computed(
  () => isTotalMaxReached.value || (SELF_CREATED_REASONS.has(formReason.value) && isSelfMaxReached.value),
);
const hasSubmittedEod = computed(() => eodSubmittedAt.value !== null && eodSubmittedAt.value !== '');
const isEodClosedOrLocked = computed(() => hasSubmittedEod.value || isEodLocked.value);
const isAutoExempted = computed(() => Boolean(activeLeave.value || activeExemption.value));
const isMorningMissedPostCutoff = computed(
  () => !isAutoExempted.value && isMorningLocked.value && !morningSubmittedAt.value,
);
const canShowForm = computed(
  () => !isAutoExempted.value && (Boolean(recordId.value) || isMorningMissedPostCutoff.value),
);
const isFormDisabled = computed(
  () => (!editingWorkId.value && isMaxReached.value) || isEodClosedOrLocked.value,
);
const isEntireFormLocked = computed(
  () => (!editingWorkId.value && isTotalMaxReached.value) || isEodClosedOrLocked.value,
);

const formTaskText = ref('');
const formReason = ref('NEWLY_ASSIGNED');
const formAssignedBy = ref('');
const formOtherReason = ref('');
const formProjectCode = ref('');
const formReferenceLink = ref('');
const formLinkedBlockerId = ref('');
const formWeight = ref<WorkWeightKey>('MEDIUM');
const formPriorityLevel = ref<TaskPriorityKey>('NORMAL');
const formTimeClaimType = ref<'NONE' | 'OVERTIME' | 'HOLIDAY_WORK'>('NONE');
const formTimeClaimNote = ref('');
const formOvertimeWorkDate = ref('');
const formBeforeFiles = ref<WorkEvidenceItem[]>([]);
const formBeforeLinks = ref<string[]>([]);
const formNoBeforeEvidenceDeclared = ref(false);

const isMissedMorningReasonSelected = computed(() =>
  MISSED_MORNING_REASONS.has(formReason.value),
);
const isOperationalIncidentSelected = computed(
  () => formReason.value === 'OPERATIONAL_INCIDENT',
);

function isCriticalBlockerId(blockerId?: string | null): boolean {
  if (!blockerId) return false;
  return activeBlockers.value.some((b) => b.id === blockerId && b.severity === 'CRITICAL');
}

const maxSelfHighPriority = computed(
  () => pointSystem.value.maxSelfHighPriorityPerDay || 2,
);

const existingSelfHighUsed = computed(() => {
  const fromMorning = morningCommitments.value.filter(
    (c) => c?.priorityLevel === 'HIGH' && !isCriticalBlockerId(c?.linkedBlockerId),
  ).length;
  const fromAw = additionalWorks.value.filter(
    (aw) =>
      aw.id !== editingWorkId.value &&
      aw.priorityLevel === 'HIGH' &&
      aw.reason !== 'NEWLY_ASSIGNED' &&
      aw.reason !== 'OPERATIONAL_INCIDENT' &&
      !isCriticalBlockerId(aw.linkedBlockerId),
  ).length;
  return fromMorning + fromAw;
});

const isSelfHighQuotaBlocked = computed(
  () =>
    !isOperationalIncidentSelected.value &&
    formReason.value !== 'NEWLY_ASSIGNED' &&
    !isCriticalBlockerId(formLinkedBlockerId.value) &&
    existingSelfHighUsed.value >= maxSelfHighPriority.value,
);

const minOvertimeWorkDate = computed(() => {
  if (!workDate.value) return '';
  const d = new Date(`${workDate.value}T12:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setUTCDate(d.getUTCDate() - 14);
  return d.toISOString().split('T')[0];
});

const isRetroactiveWorkDate = computed(
  () => Boolean(formOvertimeWorkDate.value && workDate.value && formOvertimeWorkDate.value < workDate.value),
);

const isSelectedOvertimeDateWeekend = computed(() => {
  const target = formOvertimeWorkDate.value || workDate.value;
  if (!target) return false;
  const d = new Date(`${target}T12:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return false;
  const day = d.getUTCDay();
  return day === 0 || day === 6;
});

watch(formReason, (nextReason) => {
  if (nextReason === 'OPERATIONAL_INCIDENT') {
    formPriorityLevel.value = 'HIGH';
  } else if (MISSED_MORNING_REASONS.has(nextReason)) {
    formPriorityLevel.value = 'NORMAL';
    formTimeClaimType.value = 'NONE';
    formTimeClaimNote.value = '';
    formOvertimeWorkDate.value = workDate.value || '';
  }
});

watch(formOvertimeWorkDate, () => {
  if (isSelectedOvertimeDateWeekend.value) {
    formTimeClaimType.value = 'NONE';
  } else if (!isRetroactiveWorkDate.value) {
    if (dayCategory.value === 'HOLIDAY_EXPECTED_WORK' || dayCategory.value === 'WEEKEND') {
      formTimeClaimType.value = 'NONE';
    } else if (dayCategory.value === 'REGULAR_WORKDAY' && formTimeClaimType.value === 'HOLIDAY_WORK') {
      formTimeClaimType.value = 'NONE';
    } else if (dayCategory.value === 'HOLIDAY_OPTIONAL_WORK' && formTimeClaimType.value === 'OVERTIME') {
      formTimeClaimType.value = 'NONE';
    }
  }
});

function focusWeightExamples(weight: WorkWeightKey) {
  examplesPanelRef.value?.focusWeight(weight);
}

function toggleSingleTimeClaim(kind: 'OVERTIME' | 'HOLIDAY_WORK') {
  formTimeClaimType.value = formTimeClaimType.value === kind ? 'NONE' : kind;
}

function getLinkedBlockerLabel(id?: string | null): string {
  if (!id) return '';
  const blk = activeBlockers.value.find((b) => b.id === id);
  return blk ? `${blk.code} (${blk.severity}) — ${blk.description}` : `#BLK-${id.slice(0, 6).toUpperCase()}`;
}

function unlinkBlocker() {
  formLinkedBlockerId.value = '';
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

const toastMessage = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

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

async function loadTodayState() {
  loading.value = true;
  try {
    const res = await apiClient<{
      workDate: string;
      dayContext?: {
        dayCategory: 'REGULAR_WORKDAY' | 'WEEKEND' | 'HOLIDAY_EXPECTED_WORK' | 'HOLIDAY_OPTIONAL_WORK';
        holidayName: string | null;
        isOptionalWorkday: boolean;
      };
      pointSystem?: PointSystemSummary;
      divisionExamples?: DivisionExamplesSummary;
      cutoffTimings?: {
        morningLockCutoff?: string;
        isMorningLocked?: boolean;
        eodLockCutoff?: string;
        isEodLocked?: boolean;
      };
      record: any;
      availableProjects?: ProjectOption[];
      activeBlockers?: ActiveBlockerOption[];
      activeLeave?: ActiveLeave | null;
      activeExemption?: ActiveExemption | null;
    }>('/daily/today');

    workDate.value = res.data.workDate;
    dayCategory.value = res.data.dayContext?.dayCategory || 'REGULAR_WORKDAY';
    holidayName.value = res.data.dayContext?.holidayName || null;
    if (res.data.pointSystem) {
      pointSystem.value = {
        ...DEFAULT_POINT_SYSTEM_SUMMARY,
        ...res.data.pointSystem,
        basePoints: {
          ...DEFAULT_POINT_SYSTEM_SUMMARY.basePoints,
          ...(res.data.pointSystem.basePoints || {}),
        },
      };
    } else {
      pointSystem.value = { ...DEFAULT_POINT_SYSTEM_SUMMARY };
    }
    divisionExamples.value = res.data.divisionExamples || null;
    if (!editingWorkId.value && !formOvertimeWorkDate.value) {
      formOvertimeWorkDate.value = res.data.workDate || '';
    }
    activeLeave.value = (res.data as any).activeLeave || null;
    activeExemption.value = (res.data as any).activeExemption || null;
    isMorningLocked.value = Boolean(res.data.cutoffTimings?.isMorningLocked);
    morningLockCutoff.value = res.data.cutoffTimings?.morningLockCutoff || '09:30';
    isEodLocked.value = Boolean(res.data.cutoffTimings?.isEodLocked);
    eodLockCutoff.value = res.data.cutoffTimings?.eodLockCutoff || '21:00';
    if (Array.isArray(res.data.availableProjects)) {
      availableProjects.value = res.data.availableProjects;
    }
    if (Array.isArray(res.data.activeBlockers)) {
      activeBlockers.value = res.data.activeBlockers;
    }
    if (res.data.record) {
      recordId.value = res.data.record.id;
      additionalWorks.value = res.data.record.additionalWorks || [];
      morningCommitments.value = res.data.record.commitments || [];
      morningSubmittedAt.value = res.data.record.morningSubmittedAt
        ? new Date(res.data.record.morningSubmittedAt).toISOString()
        : null;
      eodSubmittedAt.value = res.data.record.eodSubmittedAt
        ? new Date(res.data.record.eodSubmittedAt).toISOString()
        : null;
      if (res.data.record.eodCutoffLockedAt) {
        isEodLocked.value = true;
      }
    } else {
      recordId.value = null;
      additionalWorks.value = [];
      morningCommitments.value = [];
      morningSubmittedAt.value = null;
      eodSubmittedAt.value = null;
    }

    if (!editingWorkId.value) {
      formReason.value = isMorningMissedPostCutoff.value
        ? 'MORNING_CUTOFF_MISSED'
        : 'NEWLY_ASSIGNED';
    }

    // Load available managers for NEWLY_ASSIGNED (kecualikan karyawan Intern)
    const usersRes = await apiClient<SimpleUser[]>('/v1/organization/users');
    availableManagers.value = (usersRes.data || []).filter(
      (u) => !isInternStatus(u.employmentStatus),
    );
  } catch (err: any) {
    showToast(err.message || 'Gagal memuat pekerjaan tambahan.', true);
  } finally {
    loading.value = false;
  }
}

function selectBlockerItem(blocker: ActiveBlockerOption) {
  formLinkedBlockerId.value = blocker.id;
  formReferenceLink.value = `[${blocker.code}] ${blocker.description}`;
  if (blocker.projectCodeReference && !formProjectCode.value) {
    formProjectCode.value = blocker.projectCodeReference;
  }
  if (!formTaskText.value.trim()) {
    formTaskText.value = `Menyelesaikan kendala ${blocker.code}: ${blocker.description}`;
  }
  isBlockerPickerOpen.value = false;
}

function resetForm() {
  editingWorkId.value = null;
  formTaskText.value = '';
  formReason.value = isMorningMissedPostCutoff.value
    ? 'MORNING_CUTOFF_MISSED'
    : 'NEWLY_ASSIGNED';
  formAssignedBy.value = '';
  formOtherReason.value = '';
  formProjectCode.value = '';
  formReferenceLink.value = '';
  formLinkedBlockerId.value = '';
  formWeight.value = 'MEDIUM';
  formPriorityLevel.value = 'NORMAL';
  formTimeClaimType.value = 'NONE';
  formTimeClaimNote.value = '';
  formOvertimeWorkDate.value = workDate.value || '';
  formBeforeFiles.value = [];
  formBeforeLinks.value = [];
  formNoBeforeEvidenceDeclared.value = false;
  isBlockerPickerOpen.value = false;
}

function startEdit(item: AdditionalWorkItem) {
  if (isEodClosedOrLocked.value) return;
  deletingWorkId.value = null;
  deleteReason.value = '';
  editingWorkId.value = item.id;

  if (item.reason === 'OTHER') {
    const match = item.taskText.match(/^(.*?)\s*\(Alasan:\s*(.+)\)$/);
    if (match) {
      formTaskText.value = match[1].trim();
      formOtherReason.value = match[2].trim();
    } else {
      formTaskText.value = item.taskText;
      formOtherReason.value = '';
    }
  } else {
    formTaskText.value = item.taskText;
    formOtherReason.value = '';
  }

  formReason.value = item.reason;
  formAssignedBy.value = item.assignedByUser?.id || '';
  formProjectCode.value = item.projectCode || '';
  formReferenceLink.value = item.referenceLink || '';
  formLinkedBlockerId.value = item.linkedBlockerId || '';
  formWeight.value = normalizeWorkWeight(item.approvedWeight || item.weight);
  formPriorityLevel.value =
    item.reason === 'OPERATIONAL_INCIDENT'
      ? 'HIGH'
      : normalizePriorityLevel(item.priorityLevel);
  if (item.isHolidayWorkClaim) {
    formTimeClaimType.value = 'HOLIDAY_WORK';
    formTimeClaimNote.value = item.holidayWorkNote || '';
  } else if (item.isOvertimeClaim) {
    formTimeClaimType.value = 'OVERTIME';
    formTimeClaimNote.value = item.overtimeNote || '';
  } else {
    formTimeClaimType.value = 'NONE';
    formTimeClaimNote.value = '';
  }
  formOvertimeWorkDate.value = item.overtimeWorkDate
    ? String(item.overtimeWorkDate).split('T')[0]
    : workDate.value || '';
  formBeforeFiles.value = (item.beforeEvidences || []).filter((e) => e.evidenceType === 'FILE');
  formBeforeLinks.value = (item.beforeEvidences || [])
    .filter((e) => e.evidenceType === 'LINK' && e.externalUrl && e.externalUrl !== item.referenceLink)
    .map((e) => e.externalUrl as string);
  formNoBeforeEvidenceDeclared.value = Boolean(item.noBeforeEvidenceDeclared);
  isBlockerPickerOpen.value = false;

  if (formSectionRef.value && typeof formSectionRef.value.scrollIntoView === 'function') {
    formSectionRef.value.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function cancelEdit() {
  resetForm();
}

function openDeleteConfirm(workId: string) {
  if (isEodClosedOrLocked.value) return;
  deletingWorkId.value = workId;
  deleteReason.value = '';
}

function cancelDeleteConfirm() {
  deletingWorkId.value = null;
  deleteReason.value = '';
}

async function confirmDeleteWork(item: AdditionalWorkItem) {
  if (isEodClosedOrLocked.value) return;
  const cleanReason = deleteReason.value.trim();
  if (cleanReason.length < 5) {
    showToast('Alasan penghapusan pekerjaan tambahan minimal 5 karakter.', true);
    return;
  }

  deleting.value = true;
  try {
    await apiClient(`/daily/additional-work/${item.id}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason: cleanReason }),
    });
    if (editingWorkId.value === item.id) {
      resetForm();
    }
    cancelDeleteConfirm();
    showToast('Pekerjaan tambahan berhasil dihapus dan dicatat ke riwayat audit.');
    await loadTodayState();
  } catch (err: any) {
    showToast(err.message || 'Gagal menghapus pekerjaan tambahan.', true);
  } finally {
    deleting.value = false;
  }
}

async function addAdditionalWork() {
  errorMessage.value = null;
  if (!recordId.value && !isMorningMissedPostCutoff.value) {
    showToast('Silakan isi Morning Commitment hari ini terlebih dahulu sebelum mencatat pekerjaan tambahan.', true);
    return;
  }

  if (isEodClosedOrLocked.value) {
    showToast(
      hasSubmittedEod.value
        ? 'Evaluasi Sore (EOD) hari ini sudah dikirim dan ditutup sehingga pekerjaan tambahan baru tidak dapat ditambahkan.'
        : `Batas waktu EOD hari ini (${eodLockCutoff.value} WIB) telah berakhir sehingga pekerjaan tambahan baru tidak dapat ditambahkan.`,
      true,
    );
    return;
  }

  if (!editingWorkId.value && isTotalMaxReached.value) {
    showToast('Batas maksimal total 10 pekerjaan tambahan per hari kerja telah terpenuhi.', true);
    return;
  }

  if (!editingWorkId.value && SELF_CREATED_REASONS.has(formReason.value) && isSelfMaxReached.value) {
    showToast('Maksimum 5 tugas tambahan buatan sendiri per hari kerja telah terpenuhi. Untuk penugasan dari atasan atau perbaikan error kritis, pilih alasan yang sesuai.', true);
    return;
  }

  if (formTaskText.value.trim().length < 5) {
    showToast('Deskripsi pekerjaan tambahan minimal 5 karakter.', true);
    return;
  }

  if (formReason.value === 'NEWLY_ASSIGNED' && !formAssignedBy.value) {
    showToast('Pekerjaan dengan alasan Penugasan Baru wajib memilih atasan yang menugaskan.', true);
    return;
  }

  if (formReason.value === 'OTHER' && formOtherReason.value.trim().length < 3) {
    showToast('Keterangan alasan lainnya wajib diisi minimal 3 karakter untuk menjelaskan konteks pekerjaan.', true);
    return;
  }

  if (!isMissedMorningReasonSelected.value && formTimeClaimType.value !== 'NONE') {
    if (formTimeClaimNote.value.trim().length < 5) {
      showToast(
        formTimeClaimType.value === 'HOLIDAY_WORK'
          ? 'Keterangan kerja tanggal merah wajib diisi minimal 5 karakter.'
          : 'Keterangan lembur wajib diisi minimal 5 karakter.',
        true,
      );
      return;
    }
  }

  const hasBefore =
    formBeforeFiles.value.length > 0 ||
    formBeforeLinks.value.length > 0 ||
    formReferenceLink.value.trim().length > 0;
  if (!hasBefore && !formNoBeforeEvidenceDeclared.value) {
    showToast(
      'Wajib melampirkan minimal 1 bukti kondisi awal (file, gambar, atau tautan) atau mencentang "Belum ada berkas/tautan awal".',
      true,
    );
    return;
  }

  const finalTaskText = formReason.value === 'OTHER'
    ? `${formTaskText.value.trim()} (Alasan: ${formOtherReason.value.trim()})`
    : formTaskText.value.trim();

  const effectivePriority: TaskPriorityKey = isOperationalIncidentSelected.value
    ? 'HIGH'
    : isMissedMorningReasonSelected.value
      ? 'NORMAL'
      : formPriorityLevel.value;

  const isOvertimeClaim = !isMissedMorningReasonSelected.value && formTimeClaimType.value === 'OVERTIME';
  const isHolidayWorkClaim =
    !isMissedMorningReasonSelected.value && formTimeClaimType.value === 'HOLIDAY_WORK';
  const cleanTimeNote = formTimeClaimNote.value.trim();
  const hasRetroDate =
    (isOvertimeClaim || isHolidayWorkClaim) &&
    formOvertimeWorkDate.value &&
    workDate.value &&
    formOvertimeWorkDate.value !== workDate.value;

  const payload = {
    taskText: finalTaskText,
    reason: formReason.value,
    assignedByUserId: formReason.value === 'NEWLY_ASSIGNED' ? formAssignedBy.value : undefined,
    projectCode: formProjectCode.value.trim() ? formProjectCode.value.trim() : undefined,
    referenceLink: formReferenceLink.value.trim() ? formReferenceLink.value.trim() : undefined,
    beforeEvidenceIds:
      formBeforeFiles.value.length > 0 ? formBeforeFiles.value.map((f) => f.id) : [],
    beforeEvidenceLinks: formBeforeLinks.value.length > 0 ? formBeforeLinks.value : [],
    noBeforeEvidenceDeclared: formNoBeforeEvidenceDeclared.value || undefined,
    linkedBlockerId: formLinkedBlockerId.value.trim() ? formLinkedBlockerId.value.trim() : undefined,
    weight: formWeight.value,
    priorityLevel: effectivePriority,
    isOvertimeClaim,
    overtimeNote: isOvertimeClaim && cleanTimeNote ? cleanTimeNote : undefined,
    overtimeWorkDate: hasRetroDate ? formOvertimeWorkDate.value : undefined,
    isHolidayWorkClaim,
    holidayWorkNote: isHolidayWorkClaim && cleanTimeNote ? cleanTimeNote : undefined,
  };

  submitting.value = true;
  try {
    if (editingWorkId.value) {
      await apiClient(`/daily/additional-work/${editingWorkId.value}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      showToast('Pekerjaan tambahan berhasil diperbarui.');
    } else if (recordId.value) {
      await apiClient(`/daily/records/${recordId.value}/additional-work`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast('Pekerjaan tambahan berhasil dicatat.');
    } else {
      await apiClient('/daily/additional-work', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast('Pekerjaan tambahan berhasil dicatat.');
    }

    resetForm();
    await loadTodayState();
  } catch (err: any) {
    showToast(err.message || 'Gagal menyimpan pekerjaan tambahan.', true);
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
    <TopBar breadcrumb="Workspace / My Today / Additional Work" />

    <!-- Daily Workflow Step Bar -->
    <nav class="workflow-bar" aria-label="Alur Akuntabilitas Harian">
      <div class="step-items">
        <AccessLink to="/daily/morning" class="step-item">
          <span class="step-num">1</span>
          <span>Morning Commitment</span>
        </AccessLink>
        <AccessLink to="/daily/additional-work" class="step-item active">
          <span class="step-num">2</span>
          <span>Additional Work</span>
        </AccessLink>
        <AccessLink to="/daily/eod" class="step-item">
          <span class="step-num">3</span>
          <span>EOD Outcome</span>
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
          <h1>Additional Work (Pekerjaan Tambahan)</h1>
          <p class="subtitle" data-testid="additional-work-subtitle">
            Catat pekerjaan dadakan, penugasan baru dari atasan, atau insiden operasional yang muncul di siang hari secara transparan tanpa mengubah baseline komitmen pagi.
          </p>
        </div>
      </div>

      <!-- Alert Banner & Notice Box jika sedang dalam masa cuti resmi disetujui (DEC-008) -->
      <template v-if="activeLeave">
        <div class="alert-banner leave" role="status" data-testid="leave-active-banner">
          <CalendarCheck :size="20" class="text-green" />
          <div class="submitted-banner-content">
            <div class="submitted-banner-title">
              <strong>Masa Cuti Resmi Disetujui ({{ formatLeaveType(activeLeave.leaveType) }}):</strong>
              <span class="wp-datetime"> {{ formatLeaveDateRange(activeLeave.startDate, activeLeave.endDate) }}</span>
            </div>
            <p class="submitted-banner-desc">
              Anda sedang dalam masa cuti yang telah disetujui. Sesuai kebijakan perusahaan, Anda dibebaskan dari seluruh kewajiban pengisian komitmen pagi, tugas tambahan, dan evaluasi hasil sore hari ini.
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
      </template>

      <!-- Alert Banner & Notice Box jika sedang dalam masa dispensasi resmi (DEC-018) -->
      <template v-else-if="activeExemption">
        <div class="alert-banner leave" role="status" data-testid="exemption-active-banner">
          <CalendarCheck :size="20" class="text-green" />
          <div class="submitted-banner-content">
            <div class="submitted-banner-title">
              <strong>Masa Dispensasi Resmi ({{ activeExemption.exemptionCategory }}):</strong>
              <span class="wp-datetime"> {{ formatLeaveDateRange(activeExemption.startDate, activeExemption.endDate) }}</span>
            </div>
            <p class="submitted-banner-desc">
              Anda sedang dalam masa dispensasi resmi ({{ activeExemption.exemptionCategory }}). Anda dibebaskan otomatis dari kewajiban pengisian pekerjaan tambahan hari ini.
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
      </template>

      <!-- Warning jika belum Morning Check-in sebelum batas pagi -->
      <div v-else-if="!recordId && !isMorningLocked && !loading" class="alert-box" role="alert">
        <AlertCircle :size="20" />
        <div>
          <strong>Belum Mengisi Morning Commitment:</strong>
          Silakan kirimkan komitmen pagi terlebih dahulu sebelum menambahkan pekerjaan tambahan siang hari.
          <AccessLink to="/daily/morning" class="alert-link">Buka Morning Commitment &rarr;</AccessLink>
        </div>
      </div>

      <!-- Panel Contoh Pekerjaan Divisi (Acuan Ukuran Bobot) -->
      <DivisionWeightExamplesPanel
        v-if="canShowForm && !isEodClosedOrLocked"
        ref="examplesPanelRef"
        :division-examples="divisionExamples"
        :base-points="pointSystem.basePoints"
        :active-weight="formWeight"
      />

      <!-- Form Tambah / Edit Additional Work -->
      <section v-if="canShowForm" ref="formSectionRef" class="panel">
        <div class="panel-head">
          <div>
            <div class="kicker">{{ editingWorkId ? 'Edit Pekerjaan Tambahan' : 'Input Pekerjaan Tambahan' }}</div>
            <h2>{{ editingWorkId ? 'Ubah Rincian Pekerjaan Tambahan' : 'Formulir Pencatatan Pekerjaan Tambahan' }}</h2>
          </div>
        </div>
        <div class="panel-body">
          <div v-if="isEodClosedOrLocked" class="alert-banner locked" role="status" data-testid="eod-locked-banner">
            <Lock :size="18" class="alert-icon" />
            <div class="locked-banner-content">
              <strong>
                {{
                  hasSubmittedEod
                    ? 'Evaluasi Sore (EOD) Hari Ini Telah Ditutup — Formulir Terkunci'
                    : `Batas Waktu EOD (${eodLockCutoff} WIB) Telah Berakhir — Formulir Terkunci`
                }}
              </strong>
              <p class="locked-banner-desc">
                Evaluasi Sore (EOD) hari ini telah ditutup/terkunci sehingga pekerjaan tambahan baru tidak dapat ditambahkan pada tanggal ini. Jika ada pekerjaan lembur mendadak setelah Evaluasi Sore (EOD) ditutup, silakan catat pada hari kerja berikutnya. Untuk kendala darurat yang butuh bantuan segera, Anda tetap dapat menggunakan menu
                <AccessLink to="/raise-blockers" class="alert-link-inline">Lapor Blocker</AccessLink>
                kapan saja.
              </p>
            </div>
          </div>

          <div v-else-if="!editingWorkId && (isTotalMaxReached || isSelfMaxReached)" class="alert-banner warning" data-testid="max-limit-banner">
            <AlertTriangle :size="18" class="alert-icon" />
            <span v-if="isTotalMaxReached">
              Batas maksimal total 10 tugas tambahan per hari telah tercapai. Anda tidak dapat menambahkan tugas baru lagi hari ini.
            </span>
            <span v-else>
              Batas 5 tugas tambahan buatan sendiri telah tercapai ({{ selfCreatedAdditionalCount }}/5). Untuk Penugasan Baru dari Atasan atau Perbaikan Error / Bug Kritis tetap dapat ditambahkan hingga total 10 tugas ({{ additionalWorks.length }}/10).
            </span>
          </div>

          <div v-if="!isEodClosedOrLocked && isMorningMissedPostCutoff" class="alert-banner info" role="status" data-testid="morning-missed-info-banner">
            <Info :size="18" class="alert-icon info" />
            <div class="locked-banner-content">
              <strong>Pengisian Komitmen Pagi Melewati Batas Waktu ({{ morningLockCutoff }} WIB)</strong>
              <p class="locked-banner-desc">
                Status pengisian pagi hari ini tetap tercatat jujur sebagai <strong>Tidak Mengisi Pagi (No Submission)</strong>, namun Anda tetap dapat mencatat pekerjaan yang dikerjakan hari ini dan mengisi <em>Evaluasi Sore (EOD Outcome)</em> sebelum batas malam ditutup.
              </p>
            </div>
          </div>

          <form @submit.prevent="addAdditionalWork" class="form-container">
            <div class="form-group">
              <label for="input-task-text" class="form-label">Deskripsi Pekerjaan Tambahan *</label>
              <textarea
                id="input-task-text"
                v-model="formTaskText"
                class="input-control"
                rows="2"
                placeholder="Deskripsikan pekerjaan tambahan atau tugas baru yang dikerjakan..."
                :disabled="isFormDisabled"
                required
              ></textarea>
            </div>

            <div class="form-row" :class="{ 'single-col': formReason !== 'NEWLY_ASSIGNED' && formReason !== 'OTHER' }" data-testid="form-row-reason">
              <div class="form-group">
                <label for="select-reason" class="form-label">Alasan Pekerjaan Tambahan *</label>
                <select id="select-reason" v-model="formReason" class="input-control" :disabled="isEntireFormLocked" required data-testid="select-reason">
                  <option
                    v-if="isMorningMissedPostCutoff || formReason === 'MORNING_CUTOFF_MISSED'"
                    value="MORNING_CUTOFF_MISSED"
                  >
                    Komitmen Pagi Terlewat
                  </option>
                  <option value="NEWLY_ASSIGNED">Penugasan Baru dari Atasan</option>
                  <option value="OPERATIONAL_INCIDENT">Perbaikan Error / Bug Kritis</option>
                  <option value="MISSED_IN_PLANNING">Tugas Terlewat Dicatat Pagi</option>
                  <option value="PRIORITY_CHANGE">Pengalihan Prioritas Kerja</option>
                  <option value="OTHER">Lainnya</option>
                </select>
              </div>

              <div v-if="formReason === 'NEWLY_ASSIGNED'" class="form-group" data-testid="assigned-by-group">
                <label for="select-assigned-by" class="form-label">Ditugaskan Oleh (Atasan Langsung/Lead) *</label>
                <select id="select-assigned-by" v-model="formAssignedBy" class="input-control" :disabled="isFormDisabled" required data-testid="select-assigned-by">
                  <option value="" disabled>-- Pilih Atasan Penugas --</option>
                  <option v-for="user in availableManagers" :key="user.id" :value="user.id">
                    {{ user.fullName }} ({{ user.email }})
                  </option>
                </select>
              </div>

              <div v-if="formReason === 'OTHER'" class="form-group" data-testid="other-reason-group">
                <label for="input-other-reason" class="form-label">Keterangan Alasan Lainnya *</label>
                <input
                  id="input-other-reason"
                  v-model="formOtherReason"
                  type="text"
                  class="input-control"
                  placeholder="Jelaskan alasan khusus pekerjaan ini..."
                  :disabled="isFormDisabled"
                  required
                  data-testid="input-other-reason"
                />
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="select-project" class="form-label">Proyek Terkait (Opsional)</label>
                <select
                  id="select-project"
                  v-model="formProjectCode"
                  class="input-control"
                  :disabled="isFormDisabled"
                  data-testid="select-additional-project"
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
                <label for="input-ref-link" class="form-label">Tautan Referensi / Tiket Tugas (Opsional)</label>
                <div class="input-picker-group">
                  <input
                    id="input-ref-link"
                    v-model="formReferenceLink"
                    type="text"
                    class="input-control picker-input-flex"
                    placeholder="https://... atau pilih blocker"
                    :disabled="isFormDisabled"
                  />
                  <div class="picker-dropdown-wrap">
                    <button
                      type="button"
                      class="btn-picker-trigger"
                      data-testid="select-additional-blocker"
                      title="Pilih tiket blocker aktif yang sedang ditangani"
                      :disabled="isFormDisabled"
                      @click="isBlockerPickerOpen = !isBlockerPickerOpen"
                    >
                      <span>Pilih Blocker Aktif</span>
                      <ChevronDown :size="13" />
                    </button>
                    <div
                      v-if="isBlockerPickerOpen"
                      class="picker-dropdown-menu show"
                    >
                      <div class="picker-menu-header">
                        <span>Blocker Aktif ({{ activeBlockers.length }})</span>
                        <span class="picker-menu-sub">Klik untuk menautkan</span>
                      </div>
                      <div v-if="activeBlockers.length === 0" class="picker-empty">
                        Tidak ada tiket blocker aktif saat ini.
                      </div>
                      <button
                        v-for="blk in activeBlockers"
                        :key="blk.id"
                        type="button"
                        class="picker-menu-item"
                        @click="selectBlockerItem(blk)"
                      >
                        <div class="picker-item-top">
                          <span class="picker-item-code">{{ blk.code }}</span>
                          <span
                            class="badge-mini"
                            :class="blk.status === 'OPEN' ? 'open' : blk.status === 'ACKNOWLEDGED' ? 'ack' : 'in-prog'"
                          >
                            {{ blk.severity }} · {{ getBlockerStatusLabel(blk.status) }}
                          </span>
                        </div>
                        <div class="picker-item-title">{{ blk.description }}</div>
                      </button>
                    </div>
                  </div>
                </div>
                <div v-if="formLinkedBlockerId" class="linked-blocker-chip" data-testid="aw-linked-blocker-chip">
                  <span>Blocker Tertaut: <strong>{{ getLinkedBlockerLabel(formLinkedBlockerId) }}</strong></span>
                  <button
                    type="button"
                    class="btn-unlink-blocker"
                    :disabled="isFormDisabled"
                    data-testid="btn-unlink-aw-blocker"
                    @click="unlinkBlocker"
                  >
                    Lepas Tautan
                  </button>
                </div>
              </div>
            </div>

            <!-- Ukuran Bobot & Tingkat Prioritas Pekerjaan (Fase 3.2) -->
            <div class="weight-priority-grid" data-testid="aw-weight-priority-grid">
              <div class="form-group">
                <div class="label-with-link">
                  <label class="form-label">Ukuran Bobot Pekerjaan *</label>
                  <button
                    type="button"
                    class="btn-inline-examples"
                    data-testid="btn-open-aw-examples"
                    @click="focusWeightExamples(formWeight)"
                  >
                    Lihat Contoh Divisi
                  </button>
                </div>
                <div class="weight-options">
                  <label
                    v-for="opt in WORK_WEIGHT_OPTIONS"
                    :key="opt.value"
                    class="weight-option-card"
                    :class="{ selected: formWeight === opt.value }"
                    :data-testid="`aw-weight-${opt.value}`"
                  >
                    <input
                      type="radio"
                      name="aw-weight"
                      :value="opt.value"
                      v-model="formWeight"
                      :disabled="isFormDisabled"
                    />
                    <span class="weight-opt-top">
                      <span class="weight-opt-label">{{ opt.label }}</span>
                      <span class="weight-opt-pts">+{{ getWorkWeightBasePoints(opt.value, pointSystem.basePoints) }}</span>
                    </span>
                    <span class="weight-opt-desc">{{ opt.shortDesc }}</span>
                  </label>
                </div>
              </div>

              <div class="form-group">
                <div class="label-with-link">
                  <label class="form-label">Tingkat Prioritas *</label>
                  <span v-if="isOperationalIncidentSelected" class="priority-hint-inline">
                    Otomatis Prioritas Tinggi
                  </span>
                  <span v-else-if="isMissedMorningReasonSelected" class="priority-hint-inline">
                    Terkunci Normal
                  </span>
                  <span v-else class="priority-hint-inline">
                    Kuota Mandiri: {{ existingSelfHighUsed }}/{{ maxSelfHighPriority }}
                  </span>
                </div>
                <div class="priority-options">
                  <label
                    class="priority-option-card"
                    :class="{
                      selected: formPriorityLevel === 'NORMAL',
                      disabled: isOperationalIncidentSelected,
                    }"
                    data-testid="aw-priority-NORMAL"
                  >
                    <input
                      type="radio"
                      name="aw-priority"
                      value="NORMAL"
                      v-model="formPriorityLevel"
                      :disabled="isFormDisabled || isOperationalIncidentSelected"
                    />
                    <span class="priority-opt-title">Normal</span>
                    <span class="priority-opt-sub">Pekerjaan harian reguler · Poin dasar</span>
                  </label>
                  <label
                    class="priority-option-card high"
                    :class="{
                      selected: formPriorityLevel === 'HIGH',
                      disabled:
                        isMissedMorningReasonSelected ||
                        (formPriorityLevel !== 'HIGH' && isSelfHighQuotaBlocked),
                    }"
                    data-testid="aw-priority-HIGH"
                  >
                    <input
                      type="radio"
                      name="aw-priority"
                      value="HIGH"
                      v-model="formPriorityLevel"
                      :disabled="
                        isFormDisabled ||
                        isMissedMorningReasonSelected ||
                        (formPriorityLevel !== 'HIGH' && isSelfHighQuotaBlocked)
                      "
                    />
                    <span class="priority-opt-title">Prioritas Tinggi</span>
                    <span class="priority-opt-sub">Pekerjaan mendesak · +{{ getPriorityBonusPoints(formWeight, 'HIGH', pointSystem) }} poin jika tuntas</span>
                  </label>
                </div>
              </div>
            </div>

            <!-- Klaim Lembur / Kerja Tanggal Merah (Saling Eksklusif, K-02 & K-09) -->
            <div v-if="!isMissedMorningReasonSelected" class="time-claim-box" data-testid="aw-time-claim-box">
              <div class="time-claim-head">
                <div>
                  <label class="form-label">Klaim Tambahan Waktu (Opsional — Menunggu Persetujuan Atasan)</label>
                  <p class="time-claim-desc">
                    Hanya diisi jika pekerjaan ini dikerjakan di luar jam kerja reguler (Lembur) atau pada Tanggal Merah resmi.
                  </p>
                </div>
                <div class="work-date-field">
                  <label for="input-overtime-work-date" class="work-date-label">Tanggal Aktual Pengerjaan</label>
                  <input
                    id="input-overtime-work-date"
                    v-model="formOvertimeWorkDate"
                    type="date"
                    class="input-control work-date-input"
                    :min="minOvertimeWorkDate || undefined"
                    :max="workDate || undefined"
                    :disabled="isFormDisabled"
                    data-testid="input-overtime-work-date"
                  />
                </div>
              </div>

              <div v-if="isSelectedOvertimeDateWeekend" class="time-claim-info" data-testid="aw-weekend-no-claim-info">
                Hari Sabtu dan Minggu bukan hari tambahan poin lembur maupun tanggal merah; pekerjaan tetap mendapat poin dasar penuh.
              </div>

              <div
                v-else-if="!isRetroactiveWorkDate && dayCategory === 'HOLIDAY_EXPECTED_WORK'"
                class="time-claim-info"
                data-testid="aw-expected-holiday-no-claim-info"
              >
                Kelompok Anda terdaftar sebagai kelompok yang diwajarkan masuk pada Tanggal Merah ini ({{ holidayName || 'Hari Libur' }}), sehingga mendapat poin dasar penuh tanpa tambahan Klaim Kerja Tanggal Merah.
              </div>

              <div v-else-if="!isRetroactiveWorkDate && dayCategory === 'REGULAR_WORKDAY'" class="time-claim-controls">
                <label class="time-claim-checkbox-row" data-testid="aw-claim-overtime-label">
                  <input
                    type="checkbox"
                    :checked="formTimeClaimType === 'OVERTIME'"
                    :disabled="isFormDisabled"
                    data-testid="aw-claim-overtime-checkbox"
                    @change="toggleSingleTimeClaim('OVERTIME')"
                  />
                  <span>
                    <strong>Ajukan Klaim Lembur (+{{ pointSystem.overtimeBonusPoints }} poin)</strong> — dikerjakan di luar jam kantor (09:00–17:00 WIB)
                  </span>
                </label>
              </div>

              <div v-else-if="!isRetroactiveWorkDate && dayCategory === 'HOLIDAY_OPTIONAL_WORK'" class="time-claim-controls">
                <label class="time-claim-checkbox-row" data-testid="aw-claim-holiday-label">
                  <input
                    type="checkbox"
                    :checked="formTimeClaimType === 'HOLIDAY_WORK'"
                    :disabled="isFormDisabled"
                    data-testid="aw-claim-holiday-checkbox"
                    @change="toggleSingleTimeClaim('HOLIDAY_WORK')"
                  />
                  <span>
                    <strong>Ajukan Klaim Kerja Tanggal Merah (+{{ pointSystem.holidayWorkBonusPoints }} poin)</strong> — {{ holidayName || 'Hari Libur Resmi' }}
                  </span>
                </label>
              </div>

              <div v-else class="time-claim-controls" data-testid="aw-retroactive-claim-options">
                <p class="time-claim-retro-hint">
                  Pencatatan susulan untuk pengerjaan pada <strong>{{ formOvertimeWorkDate }}</strong> (misalnya lembur atau tugas setelah formulir ditutup pukul {{ eodLockCutoff }} WIB):
                </p>
                <div class="time-claim-radio-row">
                  <label class="time-claim-radio">
                    <input type="radio" value="NONE" v-model="formTimeClaimType" :disabled="isFormDisabled" />
                    <span>Tanpa Klaim Tambahan Waktu</span>
                  </label>
                  <label class="time-claim-radio">
                    <input
                      type="radio"
                      value="OVERTIME"
                      v-model="formTimeClaimType"
                      :disabled="isFormDisabled"
                      data-testid="aw-retro-overtime-radio"
                    />
                    <span>Klaim Lembur (+{{ pointSystem.overtimeBonusPoints }})</span>
                  </label>
                  <label class="time-claim-radio">
                    <input
                      type="radio"
                      value="HOLIDAY_WORK"
                      v-model="formTimeClaimType"
                      :disabled="isFormDisabled"
                      data-testid="aw-retro-holiday-radio"
                    />
                    <span>Klaim Kerja Tanggal Merah (+{{ pointSystem.holidayWorkBonusPoints }})</span>
                  </label>
                </div>
              </div>

              <div v-if="formTimeClaimType !== 'NONE'" class="form-group time-claim-note-group">
                <label for="input-time-claim-note" class="form-label">
                  {{ formTimeClaimType === 'HOLIDAY_WORK' ? 'Keterangan Kerja Tanggal Merah *' : 'Keterangan Jam & Ringkasan Lembur *' }}
                </label>
                <input
                  id="input-time-claim-note"
                  v-model="formTimeClaimNote"
                  type="text"
                  class="input-control"
                  placeholder="Contoh: Mengerjakan perbaikan pukul 19:30–21:15 WIB..."
                  :disabled="isFormDisabled"
                  data-testid="input-time-claim-note"
                />
              </div>
            </div>

            <!-- Bukti Kondisi Sebelum Pekerjaan Tambahan (Gelombang 2A — Wajib Cerdas) -->
            <div class="form-group">
              <EvidenceUploader
                stage="BEFORE"
                v-model:files="formBeforeFiles"
                v-model:links="formBeforeLinks"
                v-model:no-before-evidence-declared="formNoBeforeEvidenceDeclared"
                :legacy-reference-link="formReferenceLink"
                :allow-no-before-declaration="true"
                :required="true"
                :disabled="isFormDisabled"
              />
            </div>

            <div class="form-actions">
              <button
                v-if="editingWorkId"
                type="button"
                class="btn btn-secondary"
                :disabled="submitting"
                data-testid="btn-cancel-edit-aw"
                @click="cancelEdit"
              >
                <X :size="15" />
                <span>Batal Edit</span>
              </button>
              <button type="submit" class="btn btn-primary" :disabled="submitting || isFormDisabled" data-testid="btn-add-additional-work">
                <Pencil v-if="editingWorkId" :size="15" />
                <Plus v-else :size="16" />
                <span>{{
                  submitting
                    ? 'Menyimpan...'
                    : editingWorkId
                      ? 'Simpan Perubahan'
                      : isEodClosedOrLocked
                        ? 'Terkunci Pasca-EOD'
                        : isTotalMaxReached
                          ? 'Batas 10 Tugas Tercapai'
                          : isMaxReached
                            ? 'Batas 5 Tugas Buatan Sendiri Tercapai'
                            : 'Tambahkan Pekerjaan'
                }}</span>
              </button>
            </div>
          </form>
        </div>
      </section>

      <!-- Daftar Pekerjaan Tambahan Hari Ini -->
      <section v-if="!isAutoExempted" class="panel">
        <div class="panel-head">
          <div>
            <div class="kicker">Daftar Hari Ini</div>
            <h2>Pekerjaan Tambahan yang Tercatat ({{ additionalWorks.length }})</h2>
          </div>
        </div>
        <div class="panel-body">
          <div v-if="additionalWorks.length === 0" class="empty-state">
            <Briefcase :size="32" class="empty-icon" />
            <p>Belum ada pekerjaan tambahan yang dicatat untuk hari ini.</p>
          </div>
          <div v-else class="works-list">
            <div v-for="(item, idx) in additionalWorks" :key="item.id" class="work-card">
              <div class="work-main">
                <div class="work-header-row">
                  <div class="work-header">
                    <span class="work-idx">#{{ idx + 1 }}</span>
                    <span class="badge badge-info">{{ formatReason(item.reason) }}</span>
                    <span class="badge" :class="getWorkWeightBadgeClass(item.approvedWeight || item.weight)">
                      {{ getWorkWeightLabel(item.approvedWeight || item.weight) }} (+{{ getWorkWeightBasePoints(item.approvedWeight || item.weight, pointSystem.basePoints) }})
                    </span>
                    <span v-if="item.priorityLevel === 'HIGH'" class="badge badge-priority-high">
                      Prioritas Tinggi
                    </span>
                    <span v-if="item.isOvertimeClaim" class="badge badge-time-claim">
                      Klaim Lembur (+{{ pointSystem.overtimeBonusPoints }})
                    </span>
                    <span v-if="item.isHolidayWorkClaim" class="badge badge-time-claim">
                      Klaim Kerja Tanggal Merah (+{{ pointSystem.holidayWorkBonusPoints }})
                    </span>
                    <span v-if="item.linkedBlockerId" class="badge badge-blocker-link">
                      Blocker: #BLK-{{ item.linkedBlockerId.slice(0, 6).toUpperCase() }}
                    </span>
                    <span v-if="item.projectCode" class="badge badge-info" style="background: #E6F4EE; color: #00674D;">
                      Proyek: {{ item.projectCode }}
                    </span>
                    <span v-if="item.assignedByUser" class="assigned-by">
                      Ditugaskan oleh: <strong>{{ item.assignedByUser.fullName }}</strong>
                    </span>
                  </div>
                  <div v-if="!isEodClosedOrLocked" class="work-actions">
                    <button
                      type="button"
                      class="btn-work-action"
                      data-testid="btn-edit-aw"
                      title="Ubah rincian pekerjaan tambahan ini"
                      @click="startEdit(item)"
                    >
                      <Pencil :size="13" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      class="btn-work-action danger"
                      data-testid="btn-delete-aw"
                      title="Hapus pekerjaan tambahan ini (wajib menyertakan alasan)"
                      @click="openDeleteConfirm(item.id)"
                    >
                      <Trash2 :size="13" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
                <div class="work-title">{{ item.taskText }}</div>
                <div v-if="item.referenceLink" class="work-ref-line">
                  Referensi: {{ item.referenceLink }}
                </div>

                <EvidenceBeforeAfterCard
                  :before-evidences="item.beforeEvidences || []"
                  :after-evidences="item.afterEvidences || []"
                  :no-before-evidence-declared="Boolean(item.noBeforeEvidenceDeclared)"
                  :show-after="(item.afterEvidences || []).length > 0"
                  compact
                />

                <!-- Panel Konfirmasi Hapus Terkontrol (Wajib Alasan + Audit Log) -->
                <div
                  v-if="deletingWorkId === item.id && !isEodClosedOrLocked"
                  class="delete-confirm-box"
                  data-testid="delete-confirm-box"
                >
                  <div class="delete-confirm-title">
                    Hapus Pekerjaan Tambahan #{{ idx + 1 }}?
                  </div>
                  <p class="delete-confirm-desc">
                    Tindakan penghapusan ini dicatat permanen ke riwayat audit sistem.
                    <span v-if="item.reason === 'NEWLY_ASSIGNED' && item.assignedByUser">
                      Notifikasi penghapusan beserta alasan akan otomatis dikirim kepada
                      <strong>{{ item.assignedByUser.fullName }}</strong>.
                    </span>
                  </p>
                  <div class="delete-confirm-row">
                    <input
                      v-model="deleteReason"
                      type="text"
                      class="input-control delete-reason-input"
                      placeholder="Tuliskan alasan penghapusan (min. 5 karakter)..."
                      data-testid="input-delete-aw-reason"
                    />
                    <div class="delete-confirm-btns">
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        :disabled="deleting"
                        @click="cancelDeleteConfirm"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        class="btn btn-danger btn-sm"
                        :disabled="deleting"
                        data-testid="btn-confirm-delete-aw"
                        @click="confirmDeleteWork(item)"
                      >
                        {{ deleting ? 'Menghapus...' : 'Konfirmasi Hapus' }}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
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

.alert-box {
  background: var(--color-status-amber-bg);
  border: 1px solid var(--color-status-amber-border);
  color: var(--color-status-amber-fg);
  padding: 14px 18px;
  border-radius: var(--radius-sm);
  display: flex;
  gap: 12px;
  align-items: flex-start;
  font-size: 13px;
}

.alert-banner {
  padding: 12px 16px;
  border-radius: var(--radius-sm, 6px);
  display: flex;
  gap: 12px;
  align-items: center;
  font-size: 13.5px;
  line-height: 1.5;
  margin-bottom: 16px;
}

.alert-banner.warning {
  background: var(--color-status-amber-bg, #fffbeb);
  border: 1px solid var(--color-status-amber-border, #fcd34d);
  color: var(--color-status-amber-fg, #92400e);
}

.alert-banner.info {
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: #1e40af;
}

.alert-banner .alert-icon {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--color-status-amber-fg, #b45309);
}

.alert-banner .alert-icon.info {
  color: #1d4ed8;
}

.alert-link {
  font-weight: 700;
  color: var(--color-brand-primary);
  margin-left: 6px;
}

.panel {
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  overflow: visible;
}

.panel-head {
  padding: 16px 20px;
  border-bottom: 1px solid var(--color-border-subtle);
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

.form-container {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
}

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
}

.form-row.single-col {
  grid-template-columns: 1fr;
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

@media (max-width: 768px) {
  .form-row {
    grid-template-columns: 1fr;
  }
}

.input-control:focus {
  outline: none;
  border-color: var(--color-brand-primary);
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  flex-wrap: wrap;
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
  background: var(--color-surface);
  color: var(--color-text-primary);
  border: 1px solid var(--color-border-strong);
}

.btn-secondary:hover:not(:disabled) {
  background: var(--color-surface-subtle);
}

.btn-danger {
  background: var(--color-status-red-fg, #b91c1c);
  color: #fff;
}

.btn-danger:hover:not(:disabled) {
  background: #991b1b;
}

.btn-sm {
  padding: 7px 12px;
  font-size: 12px;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 32px 0;
  color: var(--color-text-secondary);
  font-size: 13px;
  gap: 8px;
}

.empty-icon {
  color: var(--color-border-strong);
}

.works-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.work-card {
  padding: 14px 18px;
  background: var(--color-canvas);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
}

.work-header-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.work-header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  min-width: 0;
}

.work-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.btn-work-action {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface);
  color: var(--color-text-primary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.btn-work-action:hover {
  background: var(--color-surface-subtle);
  border-color: var(--color-brand-primary);
  color: var(--color-brand-primary);
}

.btn-work-action.danger {
  color: var(--color-status-red-fg, #b91c1c);
  border-color: var(--color-status-red-border, #fecaca);
}

.btn-work-action.danger:hover {
  background: var(--color-status-red-bg, #fef2f2);
  border-color: var(--color-status-red-fg, #b91c1c);
}

.work-idx {
  font-weight: 800;
  font-size: 13px;
  color: var(--color-brand-primary);
}

.assigned-by {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.work-title {
  font-size: 14px;
  color: var(--color-text-primary);
  font-weight: 500;
  overflow-wrap: anywhere;
}

.work-ref-line {
  font-size: 12px;
  color: var(--color-text-secondary);
  margin-top: 4px;
  overflow-wrap: anywhere;
}

.delete-confirm-box {
  margin-top: 12px;
  padding: 12px 14px;
  background: var(--color-status-red-bg, #fef2f2);
  border: 1px solid var(--color-status-red-border, #fecaca);
  border-radius: var(--radius-sm);
}

.delete-confirm-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-status-red-fg, #991b1b);
  margin-bottom: 4px;
}

.delete-confirm-desc {
  margin: 0 0 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--color-text-primary);
}

.delete-confirm-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}

.delete-reason-input {
  flex: 1 1 200px;
  min-width: 0;
}

.delete-confirm-btns {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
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

.input-picker-group {
  display: flex;
  align-items: stretch;
  gap: 8px;
  position: relative;
  width: 100%;
  max-width: 100%;
  min-width: 0;
}

.picker-input-flex {
  flex: 1;
  min-width: 0;
}

.picker-dropdown-wrap {
  position: relative;
  flex-shrink: 0;
}

.btn-picker-trigger {
  height: 100%;
  min-height: 38px;
  padding: 0 12px;
  background: var(--color-surface-subtle, #f1f5f9);
  border: 1px solid var(--color-border-strong, #cbd5e1);
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 700;
  color: var(--color-brand-primary);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s ease-in-out;
}

.btn-picker-trigger:hover:not(:disabled) {
  background: #e6f4ee;
  border-color: var(--color-brand-primary);
}

.picker-dropdown-menu {
  display: none;
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  width: 340px;
  max-width: 90vw;
  max-height: 280px;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--color-surface, #ffffff);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  box-shadow: 0 10px 28px rgba(14, 33, 27, 0.14);
  z-index: 100;
  padding: 6px;
}

.picker-dropdown-menu.show {
  display: block;
}

.picker-menu-header {
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-text-secondary);
  padding: 8px 10px 6px;
  border-bottom: 1px solid var(--color-border-subtle);
  margin-bottom: 4px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.picker-menu-sub {
  font-size: 11px;
  font-weight: 600;
  text-transform: none;
  color: var(--color-text-secondary);
}

.picker-empty {
  padding: 12px 10px;
  font-size: 12px;
  color: var(--color-text-secondary);
  text-align: center;
}

.picker-menu-item {
  width: 100%;
  text-align: left;
  background: none;
  border: 0;
  padding: 9px 10px;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.12s;
  display: block;
}

.picker-menu-item:hover {
  background: var(--color-surface-subtle, #f8fafc);
}

.picker-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 3px;
}

.picker-item-code {
  font-size: 12px;
  font-weight: 800;
  color: var(--color-status-amber-fg);
  font-family: var(--font-mono);
}

.picker-item-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--color-text-primary);
  line-height: 1.35;
  white-space: normal;
  word-break: break-word;
}

.badge-mini {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 4px;
  display: inline-block;
}

.badge-mini.open {
  background: var(--color-status-red-bg);
  color: var(--color-status-red-fg);
}

.badge-mini.ack {
  background: var(--color-status-amber-bg);
  color: var(--color-status-amber-fg);
}

.badge-mini.in-prog {
  background: var(--color-status-green-bg);
  color: var(--color-status-green-fg);
}

.alert-banner.leave {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  margin-bottom: 16px;
  background: var(--color-status-green-bg, #E6F4EE);
  border: 1px solid var(--color-status-green-border, #A7F3D0);
  color: var(--color-status-green-fg, #065F46);
}

.alert-banner.locked {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  margin-bottom: 16px;
  background: var(--color-status-amber-bg, #FEF3C7);
  border: 1px solid var(--color-status-amber-border, #FDE68A);
  color: var(--color-status-amber-fg, #92400E);
}

.locked-banner-content {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
}

.locked-banner-desc {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
}

.alert-link-inline {
  font-weight: 700;
  color: inherit;
  text-decoration: underline;
}

.text-green {
  color: var(--color-status-green-fg, #065F46);
  flex-shrink: 0;
}

.submitted-banner-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

.submitted-banner-title {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13.5px;
}

.submitted-banner-desc {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
}

.submitted-banner-actions {
  margin-top: 4px;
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

@media (max-width: 768px) {
  .workflow-bar {
    padding: 12px 16px;
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }

  .step-items {
    flex-wrap: wrap;
    gap: 6px 8px;
  }

  .step-item {
    font-size: 12px;
    padding: 4px 8px;
    white-space: nowrap;
  }

  .workflow-actions {
    width: 100%;
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 8px;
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

  .form-row {
    grid-template-columns: 1fr;
  }

  .leave-notice-content {
    flex-direction: column;
    gap: 12px;
  }

  .leave-notice-actions {
    flex-wrap: wrap;
  }

  .toast-popup {
    left: 16px;
    right: 16px;
    top: 16px;
  }
}

@media (max-width: 640px) {
  .input-picker-group {
    flex-direction: column;
    align-items: stretch;
  }

  .input-picker-group input,
  .input-picker-group .input-control {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }

  .btn-picker-trigger {
    width: 100%;
    justify-content: center;
  }

  .picker-dropdown-menu {
    left: 0;
    right: 0;
    width: 100%;
    max-width: 100%;
    box-sizing: border-box;
  }
}

.linked-blocker-chip {
  margin-top: 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  background: #fef3c7;
  border: 1px solid #fcd34d;
  font-size: 12px;
  color: #92400e;
}

.btn-unlink-blocker {
  background: none;
  border: none;
  color: #b45309;
  font-size: 11.5px;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
  flex-shrink: 0;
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

.priority-hint-inline {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--color-surface-subtle);
  border: 1px solid var(--color-border-subtle);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--color-text-secondary);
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

.weight-option-card input,
.priority-option-card input {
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

.priority-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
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

.weight-opt-label,
.priority-opt-title {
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

.priority-opt-sub {
  font-size: 11px;
  color: var(--color-text-secondary);
  line-height: 1.35;
}

.time-claim-box {
  background: #f8fafc;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.time-claim-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.time-claim-desc {
  font-size: 12px;
  color: var(--color-text-secondary);
  margin: 2px 0 0;
}

.work-date-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.work-date-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.work-date-input {
  padding: 5px 8px;
  font-size: 12.5px;
}

.time-claim-info {
  font-size: 12px;
  color: var(--color-text-secondary);
  background: var(--color-surface);
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-subtle);
}

.time-claim-checkbox-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--color-text-primary);
  cursor: pointer;
}

.time-claim-retro-hint {
  font-size: 12px;
  color: var(--color-text-secondary);
  margin: 0 0 6px;
}

.time-claim-radio-row {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
}

.time-claim-radio {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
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

.badge-blocker-link {
  background: #fee2e2;
  color: #b91c1c;
  border: 1px solid #fca5a5;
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
