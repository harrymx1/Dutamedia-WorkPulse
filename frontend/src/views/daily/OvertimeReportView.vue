<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import TopBar from '../../components/TopBar.vue';
import ToastPopup from '../../components/ToastPopup.vue';
import AccessLink from '../../components/AccessLink.vue';
import BackToTopButton from '../../components/BackToTopButton.vue';
import EvidenceUploader from '../../components/EvidenceUploader.vue';
import EvidenceBeforeAfterCard from '../../components/EvidenceBeforeAfterCard.vue';
import DivisionWeightExamplesPanel from '../../components/DivisionWeightExamplesPanel.vue';
import AiWeightSuggestBox from '../../components/AiWeightSuggestBox.vue';
import { apiClient } from '../../api/client';
import { useAuthStore } from '../../stores/auth';
import { formatDateWib } from '../../utils/dateTime';
import { isInternStatus } from '../../utils/employmentStatus';
import {
  filterAndSortResolvingBlockers,
  formatResolvingBlockerOptionLabel,
} from '../../utils/blockerOptionLabels';
import type { WorkEvidenceItem } from '../../utils/evidenceUrl';
import {
  DEFAULT_POINT_SYSTEM_SUMMARY,
  WORK_WEIGHT_OPTIONS,
  getPriorityBonusPoints,
  getWorkWeightBasePoints,
  getWorkWeightBadgeClass,
  getWorkWeightLabel,
  type DivisionExamplesSummary,
  type PointSystemSummary,
  type TaskPriorityKey,
  type WorkWeightKey,
} from '../../utils/workWeight';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Moon,
  Pencil,
  Plus,
  Save,
  Trash2,
} from 'lucide-vue-next';

interface DateStatusItem {
  workDate: string;
  dayCategory: string;
  holidayName: string | null;
  isRegularWorkday: boolean;
  hasEodSubmitted: boolean;
  hasApprovedZeroCommitment: boolean;
  exemptionReason: string | null;
  isEligible: boolean;
  ineligibleReason: string | null;
  submittedCount: number;
}

interface ContinuableTask {
  reportType: 'CONTINUE_COMMITMENT' | 'CONTINUE_ADDITIONAL_WORK';
  sourceId: string;
  sequenceNo: number | null;
  taskText: string;
  outcome: string;
  weight: WorkWeightKey;
  priorityLevel: TaskPriorityKey;
  projectCode: string | null;
  linkedBlockerId: string | null;
}

interface SubmittedOvertimeReport {
  id: string;
  workDate: string;
  reportType: 'CONTINUE_COMMITMENT' | 'CONTINUE_ADDITIONAL_WORK' | 'NEW_OVERTIME_TASK';
  taskText: string;
  projectCode: string | null;
  linkedBlockerId: string | null;
  isOperationalIncident: boolean;
  isManagerAssigned?: boolean;
  assignedByUserId?: string | null;
  assignedByName?: string | null;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  outcome: 'COMPLETED' | 'ADDITIONAL_PROGRESS' | 'UNRESOLVED_ATTEMPT';
  continuation: 'CONTINUE' | 'DO_NOT_CONTINUE';
  overtimeNote: string;
  weight: WorkWeightKey;
  approvedWeight: WorkWeightKey | null;
  weightApprovalStatus: string;
  priorityLevel: TaskPriorityKey;
  overtimeApprovalStatus: string;
  noBeforeEvidenceDeclared: boolean;
  beforeEvidences: WorkEvidenceItem[];
  afterEvidences: WorkEvidenceItem[];
}

interface ProjectOption {
  projectCode: string;
  projectName: string;
}

interface SimpleManagerOption {
  id: string;
  fullName: string;
  jobTitle?: string | null;
  employmentStatus?: string | null;
}

interface ActiveBlockerOption {
  id: string;
  code: string;
  severity: string;
  status: string;
  description: string;
  projectCodeReference?: string | null;
  raisedByUserId?: string | null;
  assignedOwnerId?: string | null;
  isReporter?: boolean;
  isAssignedOwner?: boolean;
}

const authStore = useAuthStore();
const route = (() => {
  try {
    return useRoute();
  } catch {
    return null;
  }
})();
const loading = ref(true);
const loadFailed = ref(false);
const submitting = ref(false);
const deletingId = ref<string | null>(null);
const editingReportId = ref<string | null>(null);
const toastMessage = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

const selectedWorkDate = ref('');
const availableDates = ref<DateStatusItem[]>([]);
const selectedDateStatus = ref<DateStatusItem | null>(null);
const continuableTasks = ref<ContinuableTask[]>([]);
const submittedReports = ref<SubmittedOvertimeReport[]>([]);
const hasDailyOvertimeBonusClaimed = ref(false);
const showAddForm = ref(true);
const formPanelRef = ref<HTMLElement | null>(null);
const availableProjects = ref<ProjectOption[]>([]);
const availableManagers = ref<SimpleManagerOption[]>([]);
const activeBlockers = ref<ActiveBlockerOption[]>([]);
const selfHighPriorityUsed = ref(0);
const usedResolvingBlockerIds = ref<string[]>([]);
const divisionExamples = ref<DivisionExamplesSummary | null>(null);
const examplesPanelRef = ref<InstanceType<typeof DivisionWeightExamplesPanel> | null>(null);

const pointSystem = ref<
  PointSystemSummary & {
    overtimeReportWindowWorkdays?: number;
    overtimeNextWorkdayCutoff?: string;
  }
>({
  ...DEFAULT_POINT_SYSTEM_SUMMARY,
  overtimeReportWindowWorkdays: 1,
  overtimeNextWorkdayCutoff: '09:30',
});

// Form state
const mode = ref<'CONTINUE' | 'NEW'>('CONTINUE');
const selectedSourceKey = ref('');
const formTaskText = ref('');
const formIsOperationalIncident = ref(false);
const formIsManagerAssigned = ref(false);
const formAssignedByUserId = ref('');
const formProjectCode = ref('');
const formLinkedBlockerId = ref('');
const formWeight = ref<WorkWeightKey>('MEDIUM');
const formPriorityLevel = ref<TaskPriorityKey>('NORMAL');
const formStartTime = ref('17:30');
const formEndTime = ref('19:30');
const formOutcome = ref<'COMPLETED' | 'ADDITIONAL_PROGRESS' | 'UNRESOLVED_ATTEMPT'>('COMPLETED');
const formContinuation = ref<'CONTINUE' | 'DO_NOT_CONTINUE'>('CONTINUE');
const formOvertimeNote = ref('');
const formBeforeFiles = ref<WorkEvidenceItem[]>([]);
const formBeforeLinks = ref<string[]>([]);
const formNoBeforeEvidenceDeclared = ref(false);
const formAfterFiles = ref<WorkEvidenceItem[]>([]);
const formAfterLinks = ref<string[]>([]);

const selectedSourceTask = computed(() => {
  if (mode.value !== 'CONTINUE' || !selectedSourceKey.value) return null;
  return (
    continuableTasks.value.find(
      (t) => `${t.reportType}:${t.sourceId}` === selectedSourceKey.value,
    ) || null
  );
});

const durationLabel = computed(() => {
  if (!/^\d{2}:\d{2}$/.test(formStartTime.value) || !/^\d{2}:\d{2}$/.test(formEndTime.value)) {
    return '-';
  }
  const [sh, sm] = formStartTime.value.split(':').map(Number);
  const [eh, em] = formEndTime.value.split(':').map(Number);
  const startMin = sh * 60 + sm;
  let endMin = eh * 60 + em;
  const isOvernight = endMin <= startMin;
  if (isOvernight) endMin += 1440;
  const diff = endMin - startMin;
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  const text = hrs > 0 ? `${hrs} jam${mins > 0 ? ` ${mins} menit` : ''}` : `${mins} menit`;
  return isOvernight ? `${text} (lewat tengah malam)` : text;
});

function formatDurationMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h} jam ${m} menit`;
  if (h > 0) return `${h} jam`;
  return `${m} menit`;
}

function formatOutcomeLabel(outcome: string): string {
  switch (outcome) {
    case 'COMPLETED':
      return 'Tuntas Selesai Penuh';
    case 'ADDITIONAL_PROGRESS':
      return 'Ada Progres Tambahan';
    case 'UNRESOLVED_ATTEMPT':
      return 'Belum Tuntas (Ada Bukti Upaya)';
    case 'PARTIALLY_COMPLETED':
      return 'Selesai Sebagian';
    case 'NOT_COMPLETED':
      return 'Belum Selesai';
    default:
      return outcome;
  }
}

function formatReportTypeLabel(type: string): string {
  switch (type) {
    case 'CONTINUE_COMMITMENT':
      return 'Lanjutan Komitmen Pagi';
    case 'CONTINUE_ADDITIONAL_WORK':
      return 'Lanjutan Pekerjaan Tambahan';
    case 'NEW_OVERTIME_TASK':
      return 'Tugas Lembur Baru';
    default:
      return type;
  }
}

function canDeleteSubmittedReport(r: SubmittedOvertimeReport): boolean {
  const unreviewed = (s?: string | null) => !s || s === 'PENDING' || s === 'NOT_REQUIRED';
  return unreviewed(r.overtimeApprovalStatus) && unreviewed(r.weightApprovalStatus);
}

function canEditSubmittedReport(r: SubmittedOvertimeReport): boolean {
  return Boolean(selectedDateStatus.value?.isEligible) && canDeleteSubmittedReport(r);
}

const editingReport = computed(
  () => submittedReports.value.find((r) => r.id === editingReportId.value) || null,
);

function formatApprovalLabel(status?: string | null): string {
  switch (status) {
    case 'APPROVED':
      return 'Disetujui';
    case 'REVISED':
      return 'Direvisi & Disetujui';
    case 'REJECTED':
      return 'Ditolak';
    case 'PENDING':
      return 'Menunggu Pemeriksaan';
    default:
      return 'Tidak Perlu';
  }
}

function getApprovalClass(status?: string | null): string {
  switch (status) {
    case 'APPROVED':
    case 'REVISED':
      return 'badge-active';
    case 'REJECTED':
      return 'badge-danger';
    case 'PENDING':
      return 'badge-warning';
    default:
      return 'badge-neutral';
  }
}

function isCriticalBlockerId(blockerId?: string | null): boolean {
  if (!blockerId) return false;
  return activeBlockers.value.some((b) => b.id === blockerId && b.severity === 'CRITICAL');
}

const maxSelfHighPriority = computed(
  () => pointSystem.value.maxSelfHighPriorityPerDay || 2,
);

const effectiveSelfHighPriorityUsed = computed(() => {
  const editing = editingReport.value;
  if (
    editing &&
    editing.reportType === 'NEW_OVERTIME_TASK' &&
    editing.priorityLevel === 'HIGH' &&
    !editing.isOperationalIncident &&
    !editing.isManagerAssigned &&
    !isCriticalBlockerId(editing.linkedBlockerId)
  ) {
    return Math.max(0, selfHighPriorityUsed.value - 1);
  }
  return selfHighPriorityUsed.value;
});

const isSelfHighQuotaBlocked = computed(
  () =>
    !formIsOperationalIncident.value &&
    !formIsManagerAssigned.value &&
    !isCriticalBlockerId(formLinkedBlockerId.value) &&
    effectiveSelfHighPriorityUsed.value >= maxSelfHighPriority.value,
);

const resolvingBlockerOptions = computed(() => {
  const base = filterAndSortResolvingBlockers(activeBlockers.value, authStore.user?.id);
  const usedSet = new Set(usedResolvingBlockerIds.value);
  return base.map((blk) => ({
    ...blk,
    label: formatResolvingBlockerOptionLabel(blk, authStore.user?.id),
    disabled: blk.id !== formLinkedBlockerId.value && usedSet.has(blk.id),
  }));
});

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

function handleLinkedBlockerChange() {
  const blk = activeBlockers.value.find((b) => b.id === formLinkedBlockerId.value);
  if (!blk) return;
  if (blk.projectCodeReference && !formProjectCode.value) {
    formProjectCode.value = blk.projectCodeReference;
  }
}

function focusWeightExamples(weight: WorkWeightKey) {
  examplesPanelRef.value?.focusWeight(weight);
}

function toggleOperationalIncident() {
  formIsOperationalIncident.value = !formIsOperationalIncident.value;
  if (formIsOperationalIncident.value) {
    formPriorityLevel.value = 'HIGH';
  }
}

function toggleManagerAssigned() {
  formIsManagerAssigned.value = !formIsManagerAssigned.value;
  if (!formIsManagerAssigned.value) {
    formAssignedByUserId.value = '';
    if (formPriorityLevel.value === 'HIGH' && isSelfHighQuotaBlocked.value) {
      formPriorityLevel.value = 'NORMAL';
    }
  }
}

function resetForm() {
  editingReportId.value = null;
  formTaskText.value = '';
  formIsOperationalIncident.value = false;
  formIsManagerAssigned.value = false;
  formAssignedByUserId.value = '';
  formProjectCode.value = '';
  formLinkedBlockerId.value = '';
  formWeight.value = 'MEDIUM';
  formPriorityLevel.value = 'NORMAL';
  formStartTime.value = '17:30';
  formEndTime.value = '19:30';
  formOutcome.value = 'COMPLETED';
  formContinuation.value = 'CONTINUE';
  formOvertimeNote.value = '';
  formBeforeFiles.value = [];
  formBeforeLinks.value = [];
  formNoBeforeEvidenceDeclared.value = false;
  formAfterFiles.value = [];
  formAfterLinks.value = [];
  selectedSourceKey.value =
    continuableTasks.value.length > 0
      ? `${continuableTasks.value[0].reportType}:${continuableTasks.value[0].sourceId}`
      : '';
  mode.value = continuableTasks.value.length > 0 ? 'CONTINUE' : 'NEW';
}

function toggleAddFormPanel() {
  if (editingReportId.value) {
    cancelEditReport();
    return;
  }
  showAddForm.value = !showAddForm.value;
  if (showAddForm.value) {
    void nextTick(() => {
      formPanelRef.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    });
  }
}

function startEditReport(r: SubmittedOvertimeReport) {
  toastMessage.value = null;
  errorMessage.value = null;
  editingReportId.value = r.id;
  showAddForm.value = true;
  mode.value = r.reportType === 'NEW_OVERTIME_TASK' ? 'NEW' : 'CONTINUE';
  formTaskText.value = r.taskText || '';
  formIsOperationalIncident.value = Boolean(r.isOperationalIncident);
  formIsManagerAssigned.value = Boolean(r.isManagerAssigned);
  formAssignedByUserId.value = r.assignedByUserId || '';
  formProjectCode.value = r.projectCode || '';
  formLinkedBlockerId.value = r.linkedBlockerId || '';
  formWeight.value = r.weight || 'MEDIUM';
  formPriorityLevel.value = r.priorityLevel || 'NORMAL';
  formStartTime.value = r.startTime || '17:30';
  formEndTime.value = r.endTime || '19:30';
  formOutcome.value = r.outcome || 'COMPLETED';
  formContinuation.value = r.continuation || 'CONTINUE';
  formOvertimeNote.value = r.overtimeNote || '';
  formNoBeforeEvidenceDeclared.value = Boolean(r.noBeforeEvidenceDeclared);
  formBeforeFiles.value = (r.beforeEvidences || []).filter((e) => e.evidenceType === 'FILE');
  formBeforeLinks.value = (r.beforeEvidences || [])
    .filter((e) => e.evidenceType === 'LINK' && e.externalUrl)
    .map((e) => String(e.externalUrl));
  formAfterFiles.value = (r.afterEvidences || []).filter((e) => e.evidenceType === 'FILE');
  formAfterLinks.value = (r.afterEvidences || [])
    .filter((e) => e.evidenceType === 'LINK' && e.externalUrl)
    .map((e) => String(e.externalUrl));
  void nextTick(() => {
    formPanelRef.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  });
}

function cancelEditReport() {
  resetForm();
  showAddForm.value = submittedReports.value.length === 0;
}

async function loadContext(targetDate?: string) {
  loading.value = true;
  loadFailed.value = false;
  errorMessage.value = null;
  try {
    const qs = targetDate ? `?workDate=${encodeURIComponent(targetDate)}` : '';
    const res = await apiClient<any>(`/daily/overtime/context${qs}`);
    const data = res?.data || {};
    availableDates.value = Array.isArray(data.availableDates) ? data.availableDates : [];
    selectedWorkDate.value = data.selectedWorkDate || '';
    selectedDateStatus.value = data.selectedDateStatus || null;
    continuableTasks.value = Array.isArray(data.continuableTasks) ? data.continuableTasks : [];
    submittedReports.value = Array.isArray(data.submittedReports) ? data.submittedReports : [];
    hasDailyOvertimeBonusClaimed.value = Boolean(
      data.hasDailyOvertimeBonusClaimed ||
        submittedReports.value.some(
          (r) =>
            r.overtimeApprovalStatus === 'PENDING' ||
            r.overtimeApprovalStatus === 'APPROVED',
        ),
    );
    showAddForm.value = submittedReports.value.length === 0;
    availableProjects.value = Array.isArray(data.availableProjects) ? data.availableProjects : [];
    activeBlockers.value = Array.isArray(data.activeBlockers) ? data.activeBlockers : [];
    selfHighPriorityUsed.value = Number(data.selfHighPriorityUsed ?? 0);
    usedResolvingBlockerIds.value = Array.isArray(data.usedResolvingBlockerIds)
      ? data.usedResolvingBlockerIds
      : [];
    if (data.pointSystem) {
      pointSystem.value = {
        ...DEFAULT_POINT_SYSTEM_SUMMARY,
        ...data.pointSystem,
      };
    }
    resetForm();
  } catch (err: any) {
    loadFailed.value = true;
    selectedDateStatus.value = null;
    errorMessage.value = err?.message || 'Gagal memuat halaman Laporan Lembur.';
  } finally {
    loading.value = false;
  }
}

async function loadDivisionExamples() {
  try {
    const res = await apiClient<DivisionExamplesSummary>('/points/examples');
    if (res?.data) {
      divisionExamples.value = res.data;
    }
  } catch {
    // Opsional
  }
}

async function loadAvailableManagers() {
  try {
    const res = await apiClient<SimpleManagerOption[]>('/v1/organization/users');
    availableManagers.value = (res?.data || []).filter(
      (u) => u.id !== authStore.user?.id && !isInternStatus(u.employmentStatus),
    );
  } catch {
    availableManagers.value = [];
  }
}

async function selectDate(ds: string) {
  if (ds === selectedWorkDate.value) return;
  await loadContext(ds);
}

async function handleSubmit() {
  toastMessage.value = null;
  errorMessage.value = null;

  if (!selectedDateStatus.value?.isEligible) {
    errorMessage.value =
      selectedDateStatus.value?.ineligibleReason ||
      'Tanggal ini belum memenuhi syarat pengiriman Laporan Lembur.';
    return;
  }

  const isEditing = Boolean(editingReportId.value);

  if (!isEditing && mode.value === 'CONTINUE' && !selectedSourceTask.value) {
    errorMessage.value = 'Pilih tugas dari Evaluasi Sore yang dilanjutkan secara lembur.';
    return;
  }

  if (mode.value === 'NEW' && formTaskText.value.trim().length < 5) {
    errorMessage.value = 'Deskripsi tugas lembur baru wajib diisi minimal 5 karakter.';
    return;
  }

  if (mode.value === 'NEW' && formIsManagerAssigned.value && !formAssignedByUserId.value) {
    errorMessage.value = 'Pilih nama atasan, Lead, atau PM yang menugaskan pekerjaan lembur baru ini.';
    return;
  }

  if (formOvertimeNote.value.trim().length < 10) {
    errorMessage.value = 'Ringkasan hasil & keterangan lembur wajib diisi minimal 10 karakter.';
    return;
  }

  const totalAfter = formAfterFiles.value.length + formAfterLinks.value.length;
  if (totalAfter === 0) {
    errorMessage.value =
      'Lampirkan minimal 1 bukti pekerjaan lembur (berkas, gambar, atau tautan) pada tahap Sesudah.';
    return;
  }

  if (mode.value === 'NEW') {
    const totalBefore = formBeforeFiles.value.length + formBeforeLinks.value.length;
    if (totalBefore === 0 && !formNoBeforeEvidenceDeclared.value) {
      errorMessage.value =
        'Lampirkan minimal 1 bukti kondisi awal atau centang "Belum ada berkas/tautan awal".';
      return;
    }
  }

  submitting.value = true;
  try {
    const payload: Record<string, any> = {
      workDate: selectedWorkDate.value,
      startTime: formStartTime.value,
      endTime: formEndTime.value,
      outcome: formOutcome.value,
      continuation: formOutcome.value === 'COMPLETED' ? 'DO_NOT_CONTINUE' : formContinuation.value,
      overtimeNote: formOvertimeNote.value.trim(),
      afterEvidenceIds: formAfterFiles.value.map((f) => f.id),
      afterEvidenceLinks: formAfterLinks.value,
    };

    const isEditMode = Boolean(editingReportId.value);
    if (isEditMode) {
      if (mode.value === 'NEW') {
        payload.taskText = formTaskText.value.trim();
        payload.weight = formWeight.value;
        payload.priorityLevel = formIsOperationalIncident.value ? 'HIGH' : formPriorityLevel.value;
        payload.isOperationalIncident = formIsOperationalIncident.value;
        payload.isManagerAssigned = formIsManagerAssigned.value;
        payload.assignedByUserId =
          formIsManagerAssigned.value && formAssignedByUserId.value ? formAssignedByUserId.value : '';
        payload.projectCode = formProjectCode.value || '';
        payload.linkedBlockerId = formLinkedBlockerId.value || '';
        payload.noBeforeEvidenceDeclared = formNoBeforeEvidenceDeclared.value;
        payload.beforeEvidenceIds = formBeforeFiles.value.map((f) => f.id);
        payload.beforeEvidenceLinks = formBeforeLinks.value;
      }
      delete payload.workDate;

      const res = await apiClient<{ message?: string }>(
        `/daily/overtime/${editingReportId.value}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );

      toastMessage.value = res?.data?.message || 'Laporan Lembur berhasil diperbarui.';
      editingReportId.value = null;
      await loadContext(selectedWorkDate.value);
      try {
        window.scrollTo?.({ top: 0, behavior: 'smooth' });
      } catch {
        // Abaikan pada lingkungan tanpa implementasi scrollTo
      }
    } else {
      if (mode.value === 'CONTINUE' && selectedSourceTask.value) {
        payload.reportType = selectedSourceTask.value.reportType;
        if (selectedSourceTask.value.reportType === 'CONTINUE_COMMITMENT') {
          payload.sourceCommitmentId = selectedSourceTask.value.sourceId;
        } else {
          payload.sourceAdditionalWorkId = selectedSourceTask.value.sourceId;
        }
      } else {
        payload.reportType = 'NEW_OVERTIME_TASK';
        payload.taskText = formTaskText.value.trim();
        payload.weight = formWeight.value;
        payload.priorityLevel = formIsOperationalIncident.value ? 'HIGH' : formPriorityLevel.value;
        payload.isOperationalIncident = formIsOperationalIncident.value;
        payload.isManagerAssigned = formIsManagerAssigned.value;
        if (formIsManagerAssigned.value && formAssignedByUserId.value) {
          payload.assignedByUserId = formAssignedByUserId.value;
        }
        if (formProjectCode.value) payload.projectCode = formProjectCode.value;
        if (formLinkedBlockerId.value) payload.linkedBlockerId = formLinkedBlockerId.value;
        payload.noBeforeEvidenceDeclared = formNoBeforeEvidenceDeclared.value;
        payload.beforeEvidenceIds = formBeforeFiles.value.map((f) => f.id);
        payload.beforeEvidenceLinks = formBeforeLinks.value;
      }

      const res = await apiClient<{ message?: string }>('/daily/overtime', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      toastMessage.value =
        res?.data?.message || 'Laporan Lembur berhasil dikirim dan menunggu pemeriksaan atasan.';
      await loadContext(selectedWorkDate.value);
      try {
        window.scrollTo?.({ top: 0, behavior: 'smooth' });
      } catch {
        // Abaikan pada lingkungan tanpa implementasi scrollTo
      }
    }
  } catch (err: any) {
    errorMessage.value = err?.message || 'Gagal mengirim Laporan Lembur.';
  } finally {
    submitting.value = false;
  }
}

async function handleDelete(report: SubmittedOvertimeReport) {
  deletingId.value = report.id;
  toastMessage.value = null;
  errorMessage.value = null;
  try {
    await apiClient(`/daily/overtime/${report.id}`, { method: 'DELETE' });
    if (editingReportId.value === report.id) {
      editingReportId.value = null;
    }
    toastMessage.value = 'Laporan Lembur berhasil dihapus.';
    await loadContext(selectedWorkDate.value);
  } catch (err: any) {
    errorMessage.value = err?.message || 'Gagal menghapus Laporan Lembur.';
  } finally {
    deletingId.value = null;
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
  const queryWorkDate =
    typeof route?.query?.workDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.workDate.trim())
      ? route.query.workDate.trim()
      : undefined;
  void loadContext(queryWorkDate);
  void loadDivisionExamples();
  void loadAvailableManagers();
});
</script>

<template>
  <div class="daily-layout">
    <TopBar breadcrumb="Workspace / My Today / Laporan Lembur" />

    <!-- Daily Workflow Step Bar -->
    <nav class="workflow-bar" aria-label="Alur Akuntabilitas Harian">
      <div ref="stepItemsRef" class="step-items">
        <AccessLink to="/daily/morning" class="step-item">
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
        <AccessLink to="/daily/overtime" class="step-item active">
          <span class="step-num">4</span>
          <span>Laporan Lembur</span>
        </AccessLink>
      </div>

      <div class="workflow-actions">
        <AccessLink
          to="/raise-blockers"
          class="btn-report-blocker"
          title="Laporkan kendala kritis atau dependensi"
        >
          <AlertTriangle :size="15" />
          <span>Laporkan Blocker</span>
        </AccessLink>
      </div>
    </nav>

    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = null"
      @clear-error="errorMessage = null"
    />

    <main class="main-content">
      <div class="page-heading">
        <div>
          <h1>Laporan Lembur</h1>
          <p class="subtitle">
            Catat hasil pekerjaan di luar jam kerja normal (setelah 17:00 WIB) secara terpisah dari Evaluasi Sore. Boleh dikerjakan tanpa izin awal; tambahan <strong>+{{ pointSystem.overtimeBonusPoints }} poin</strong> masuk setelah diperiksa atasan.
          </p>
        </div>
      </div>

      <!-- Gagal memuat data -->
      <section v-if="loadFailed && !loading" class="panel" data-testid="overtime-error-panel">
        <div class="panel-body ineligible-body">
          <AlertTriangle :size="24" class="error-icon" />
          <div>
            <h3>Gagal Memuat Data Laporan Lembur</h3>
            <p>{{ errorMessage || 'Terjadi gangguan saat mengambil data dari server. Silakan coba muat ulang.' }}</p>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              data-testid="btn-retry-overtime"
              @click="loadContext(selectedWorkDate || undefined)"
            >
              Muat Ulang
            </button>
          </div>
        </div>
      </section>

      <template v-else>
      <!-- Pemilih Tanggal Lembur -->
      <section class="panel date-panel" data-testid="overtime-date-panel">
        <div class="panel-head panel-head-split">
          <div>
            <div class="kicker">Langkah 1</div>
            <h2>Pilih Tanggal Lembur</h2>
          </div>
          <span class="badge badge-info" data-testid="overtime-window-badge">
            <template v-if="(pointSystem.overtimeReportWindowWorkdays ?? 1) === 1">
              Batas kirim: Malam hari sama · Susulan maks. {{ pointSystem.overtimeNextWorkdayCutoff || '09:30' }} WIB besok
            </template>
            <template v-else>
              Batas kirim: Maks. {{ pointSystem.overtimeReportWindowWorkdays }} hari kerja berikutnya pukul {{ pointSystem.overtimeNextWorkdayCutoff || '09:30' }} WIB
            </template>
          </span>
        </div>
        <div class="panel-body">
          <div class="date-chips">
            <button
              v-for="d in availableDates"
              :key="d.workDate"
              type="button"
              class="date-chip"
              :class="{
                active: selectedWorkDate === d.workDate,
                eligible: d.isEligible,
                locked: !d.isEligible,
              }"
              :data-testid="`ot-date-${d.workDate}`"
              @click="selectDate(d.workDate)"
            >
              <span class="dc-date">{{ formatDateWib(d.workDate, d.workDate) }}</span>
              <span class="dc-meta">
                {{
                  d.isEligible
                    ? d.submittedCount > 0
                      ? `Siap diisi · ${d.submittedCount} terkirim`
                      : 'Siap diisi'
                    : d.isRegularWorkday
                      ? 'Belum siap'
                      : 'Bukan hari lembur'
                }}
              </span>
            </button>
          </div>
          <p class="hint-line">
            <Info :size="14" />
            <span>
              Laporan Lembur khusus <strong>Hari Kerja Normal (Senin–Jumat bukan Tanggal Merah)</strong>. Hari Sabtu/Minggu tidak termasuk lembur, dan Tanggal Merah memakai Klaim Kerja Tanggal Merah di Evaluasi Sore.
            </span>
          </p>
        </div>
      </section>

      <div v-if="loading" class="panel empty-state">
        <Clock :size="24" />
        <p>Memuat data Laporan Lembur...</p>
      </div>

      <!-- Status belum memenuhi syarat -->
      <section
        v-else-if="selectedDateStatus && !selectedDateStatus.isEligible"
        class="panel ineligible-panel"
        data-testid="overtime-ineligible-banner"
      >
        <div class="panel-body ineligible-body">
          <Moon :size="26" class="ineligible-icon" />
          <div>
            <h3>Laporan Lembur Belum Dapat Diisi untuk {{ formatDateWib(selectedDateStatus.workDate, selectedDateStatus.workDate) }}</h3>
            <p>{{ selectedDateStatus.ineligibleReason }}</p>
            <AccessLink
              v-if="selectedDateStatus.isRegularWorkday && !selectedDateStatus.exemptionReason"
              to="/daily/eod"
              class="btn btn-primary btn-sm"
            >
              Buka Evaluasi Sore
            </AccessLink>
          </div>
        </div>
      </section>

      <!-- Butir 2.7: Jika sudah ada >= 1 laporan terkirim pada tanggal terpilih, tampilkan Laporan Terkirim di atas -->
      <section
        v-if="!loading && submittedReports.length > 0"
        class="panel"
        data-testid="overtime-submitted-list"
      >
        <div class="panel-head panel-head-split">
          <div>
            <span class="kicker">Riwayat Tanggal Terpilih</span>
            <h2>Laporan Lembur Terkirim ({{ submittedReports.length }})</h2>
          </div>
          <button
            v-if="selectedDateStatus?.isEligible && (submittedReports.length < 5 || editingReportId)"
            type="button"
            class="btn btn-secondary btn-sm"
            data-testid="btn-toggle-add-overtime"
            @click="toggleAddFormPanel"
          >
            <Plus v-if="!showAddForm && !editingReportId" :size="15" />
            <span>
              {{
                editingReportId
                  ? 'Batal Edit'
                  : showAddForm
                    ? 'Tutup Formulir'
                    : 'Tambah Laporan Lembur Lain'
              }}
            </span>
          </button>
        </div>
        <div class="panel-body">
          <div class="report-list">
            <article
              v-for="r in submittedReports"
              :key="r.id"
              class="report-card"
              :class="{ 'is-editing': editingReportId === r.id }"
            >
              <div class="rc-top">
                <div class="rc-badges">
                  <span class="badge" :class="getWorkWeightBadgeClass(r.approvedWeight || r.weight)">
                    {{ getWorkWeightLabel(r.approvedWeight || r.weight) }}
                  </span>
                  <span class="badge" :class="r.outcome === 'COMPLETED' ? 'badge-active' : 'badge-warning'">
                    {{ formatOutcomeLabel(r.outcome) }}
                  </span>
                  <span
                    v-if="r.overtimeApprovalStatus === 'NOT_REQUIRED'"
                    class="badge badge-neutral"
                    data-testid="ot-submitted-bonus-covered"
                  >
                    Tambahan +{{ pointSystem.overtimeBonusPoints }} tercakup laporan lain hari ini
                  </span>
                  <span v-else class="badge" :class="getApprovalClass(r.overtimeApprovalStatus)">
                    Lembur: {{ formatApprovalLabel(r.overtimeApprovalStatus) }}
                  </span>
                </div>
                <div class="rc-actions">
                  <button
                    v-if="canEditSubmittedReport(r)"
                    type="button"
                    class="btn-edit"
                    :disabled="deletingId === r.id || submitting"
                    data-testid="btn-edit-overtime"
                    @click="startEditReport(r)"
                  >
                    <Pencil :size="13" />
                    <span>Edit</span>
                  </button>
                  <button
                    v-if="canDeleteSubmittedReport(r)"
                    type="button"
                    class="btn-del"
                    :disabled="deletingId === r.id || submitting"
                    data-testid="btn-delete-overtime"
                    @click="handleDelete(r)"
                  >
                    <Trash2 :size="13" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
              <h4>{{ r.taskText }}</h4>
              <div class="rc-meta">
                <span>{{ formatReportTypeLabel(r.reportType) }}</span>
                <span class="rc-meta-sep" aria-hidden="true">&middot;</span>
                <span class="rc-meta-time">
                  <Clock :size="12" />
                  <span>{{ r.startTime }}–{{ r.endTime }} WIB ({{ formatDurationMinutes(r.durationMinutes) }})</span>
                </span>
                <template v-if="r.priorityLevel === 'HIGH'">
                  <span class="rc-meta-sep" aria-hidden="true">&middot;</span>
                  <span class="rc-meta-priority">Prioritas Tinggi</span>
                </template>
                <template v-if="r.isManagerAssigned && r.assignedByName">
                  <span class="rc-meta-sep" aria-hidden="true">&middot;</span>
                  <span data-testid="ot-submitted-assigned-by">
                    Ditugaskan oleh: <strong>{{ r.assignedByName }}</strong>
                  </span>
                </template>
                <template v-if="r.projectCode">
                  <span class="rc-meta-sep" aria-hidden="true">&middot;</span>
                  <span>Proyek {{ r.projectCode }}</span>
                </template>
              </div>
              <p class="rc-note">{{ r.overtimeNote }}</p>
              <EvidenceBeforeAfterCard
                :before-evidences="r.beforeEvidences || []"
                :after-evidences="r.afterEvidences || []"
                :no-before-evidence-declared="Boolean(r.noBeforeEvidenceDeclared)"
                compact
              />
              <div
                v-if="r.outcome === 'COMPLETED' && r.linkedBlockerId && isBlockerStillActive(r.linkedBlockerId)"
                class="ot-blocker-reminder"
                data-testid="ot-resolving-blocker-reminder"
              >
                <span v-if="isUserAssignedOwnerOfBlocker(r.linkedBlockerId)">
                  Laporan lembur ditandai tuntas, namun tiket Blocker terkait masih terbuka. Kirim solusi resmi melalui tombol Selesaikan di Antrean Blocker agar Pelapor dapat menutup tiket.
                </span>
                <span v-else>
                  Laporan lembur ditandai tuntas, namun tiket Blocker terkait masih terbuka. Catat kontribusi Anda melalui tombol Beri Bantuan di Antrean Blocker atau beri tahu PIC tiket terkait.
                </span>
                <AccessLink :to="`/blockers?ticketId=${r.linkedBlockerId}`" class="link-inline">
                  Buka Tiket di Antrean Blocker &rarr;
                </AccessLink>
              </div>
            </article>
          </div>
        </div>
      </section>

      <!-- Formulir Laporan Lembur -->
      <section
        v-if="!loading && selectedDateStatus?.isEligible && (submittedReports.length === 0 || showAddForm || editingReportId)"
        ref="formPanelRef"
        class="panel"
        data-testid="overtime-form-panel"
      >
        <div class="panel-head panel-head-split">
          <div>
            <span class="kicker">{{ editingReportId ? 'Edit Laporan Lembur' : 'Langkah 2' }}</span>
            <h2>
              {{ editingReportId ? 'Ubah Laporan Lembur' : 'Isi Laporan Lembur' }} — {{ formatDateWib(selectedWorkDate, selectedWorkDate) }}
            </h2>
          </div>
          <button
            v-if="editingReportId"
            type="button"
            class="btn btn-secondary btn-sm"
            data-testid="btn-cancel-edit-overtime-top"
            @click="cancelEditReport"
          >
            Batal Edit
          </button>
        </div>

        <div class="panel-body">
          <div
            v-if="hasDailyOvertimeBonusClaimed && !editingReportId"
            class="ot-daily-bonus-info"
            data-testid="ot-daily-bonus-already-claimed-info"
          >
            <Info :size="15" />
            <span>
              Tambahan <strong>+{{ pointSystem.overtimeBonusPoints }} poin</strong> lembur untuk tanggal ini sudah diajukan pada laporan sebelumnya (maks. 1x per hari kerja). Laporan tambahan ini tetap menghitung poin dasar hasil kerja dan bonus prioritas tugas.
            </span>
          </div>
          <!-- Pilihan 2 Jenis Laporan Lembur (tersembunyi saat mode edit agar jenis tugas tidak berubah) -->
          <div v-if="!editingReportId" class="mode-grid" data-testid="overtime-mode-grid">
            <button
              type="button"
              class="mode-card"
              :class="{ active: mode === 'CONTINUE' }"
              :disabled="continuableTasks.length === 0"
              data-testid="ot-mode-continue"
              @click="mode = 'CONTINUE'"
            >
              <strong>Lanjutkan Tugas Hari Ini</strong>
              <span>
                {{
                  continuableTasks.length > 0
                    ? `${continuableTasks.length} tugas Selesai Sebagian / Belum Selesai tersedia`
                    : 'Tidak ada tugas yang belum selesai pada tanggal ini'
                }}
              </span>
            </button>
            <button
              type="button"
              class="mode-card"
              :class="{ active: mode === 'NEW' }"
              data-testid="ot-mode-new"
              @click="mode = 'NEW'"
            >
              <strong>Tugas Lembur Baru / Darurat</strong>
              <span>Pekerjaan mendadak di luar rencana pagi/siang (mis. gangguan server malam hari)</span>
            </button>
          </div>

          <form class="ot-form" @submit.prevent="handleSubmit">
            <!-- Jenis A: Lanjutkan Tugas -->
            <div v-if="mode === 'CONTINUE'" class="form-group">
              <template v-if="editingReport">
                <span class="form-label">Tugas yang Dilanjutkan</span>
                <div class="editing-source-box" data-testid="ot-editing-source-box">
                  <strong>{{ editingReport.taskText }}</strong>
                  <span>
                    {{ formatReportTypeLabel(editingReport.reportType) }} &middot; Bobot {{ getWorkWeightLabel(editingReport.weight) }}
                  </span>
                </div>
              </template>
              <template v-else>
                <label for="ot-source-select" class="form-label">Pilih Tugas dari Evaluasi Sore *</label>
                <select
                  id="ot-source-select"
                  v-model="selectedSourceKey"
                  class="input-control"
                  data-testid="ot-source-select"
                  required
                >
                  <option
                    v-for="t in continuableTasks"
                    :key="`${t.reportType}:${t.sourceId}`"
                    :value="`${t.reportType}:${t.sourceId}`"
                  >
                    [{{ t.reportType === 'CONTINUE_COMMITMENT' ? `Komitmen #${t.sequenceNo}` : 'Pekerjaan Tambahan' }} · {{ formatOutcomeLabel(t.outcome) }} · {{ getWorkWeightLabel(t.weight) }}] {{ t.taskText }}
                  </option>
                </select>
                <p v-if="selectedSourceTask" class="field-hint">
                  Bobot mengikuti tugas asal (<strong>{{ getWorkWeightLabel(selectedSourceTask.weight) }}</strong>). Bila dituntaskan saat lembur, sistem otomatis menghitung selisih poin dasarnya saja (tidak ganda).
                </p>
              </template>
            </div>

            <!-- Jenis B: Tugas Baru -->
            <template v-else>
              <div class="form-group">
                <label for="ot-task-text" class="form-label">Deskripsi Tugas Lembur Baru *</label>
                <textarea
                  id="ot-task-text"
                  v-model="formTaskText"
                  rows="2"
                  class="input-control"
                  placeholder="Jelaskan pekerjaan lembur yang dikerjakan di luar jam kantor..."
                  data-testid="ot-task-text"
                  required
                ></textarea>
              </div>

              <div class="form-group" data-testid="ot-special-context-group">
                <span class="form-label">Kondisi Khusus (Opsional)</span>
                <p class="field-hint">
                  Biarkan kosong jika lembur karena kebutuhan klien, tenggat proyek, atau inisiatif lainnya.
                </p>
                <div class="special-context-grid">
                  <label
                    class="special-context-card"
                    :class="{ selected: formIsManagerAssigned }"
                  >
                    <input
                      type="checkbox"
                      :checked="formIsManagerAssigned"
                      data-testid="ot-manager-assigned-checkbox"
                      @change="toggleManagerAssigned"
                    />
                    <span class="special-context-body">
                      <span class="special-context-title">Penugasan Baru dari Atasan</span>
                      <span class="special-context-desc">
                        Mencatat nama pemberi tugas &amp; tidak mengurangi batas harian pilihan sendiri.
                      </span>
                    </span>
                  </label>

                  <label
                    class="special-context-card incident"
                    :class="{ selected: formIsOperationalIncident }"
                  >
                    <input
                      type="checkbox"
                      :checked="formIsOperationalIncident"
                      data-testid="ot-incident-checkbox"
                      @change="toggleOperationalIncident"
                    />
                    <span class="special-context-body">
                      <span class="special-context-title">Perbaikan Error / Bug Kritis</span>
                      <span class="special-context-desc">
                        Otomatis Prioritas Tinggi &amp; tidak mengurangi batas harian pilihan sendiri.
                      </span>
                    </span>
                  </label>
                </div>
              </div>

              <div v-if="formIsManagerAssigned" class="form-group">
                <label for="ot-assigned-by-select" class="form-label">
                  Ditugaskan Oleh (Atasan Langsung / Lead / PM) *
                </label>
                <select
                  id="ot-assigned-by-select"
                  v-model="formAssignedByUserId"
                  class="input-control"
                  data-testid="ot-assigned-by-select"
                  required
                >
                  <option value="">-- Pilih Atasan Pemberi Tugas --</option>
                  <option
                    v-for="mgr in availableManagers"
                    :key="mgr.id"
                    :value="mgr.id"
                  >
                    {{ mgr.fullName }}{{ mgr.jobTitle ? ` · ${mgr.jobTitle}` : '' }}
                  </option>
                </select>
              </div>

              <div class="two-col">
                <div class="form-group">
                  <label for="ot-project" class="form-label">Proyek Terkait (Opsional)</label>
                  <select id="ot-project" v-model="formProjectCode" class="input-control">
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
                  <label for="select-overtime-blocker" class="form-label">Blocker yang Dikerjakan (Opsional)</label>
                  <select
                    id="select-overtime-blocker"
                    v-model="formLinkedBlockerId"
                    class="input-control"
                    data-testid="select-overtime-blocker"
                    @change="handleLinkedBlockerChange"
                  >
                    <option value="">-- Tidak Mengerjakan Blocker --</option>
                    <option
                      v-for="blk in resolvingBlockerOptions"
                      :key="blk.id"
                      :value="blk.id"
                      :disabled="blk.disabled"
                    >
                      {{ blk.label }}{{ blk.disabled ? ' (Sudah dipakai hari ini)' : '' }}
                    </option>
                    <option
                      v-if="formLinkedBlockerId && !activeBlockers.some((b) => b.id === formLinkedBlockerId)"
                      :value="formLinkedBlockerId"
                    >
                      Tiket Blocker Tertaut (#BLK-{{ formLinkedBlockerId.slice(0, 6).toUpperCase() }})
                    </option>
                  </select>
                </div>
              </div>
              <p class="field-hint" data-testid="ot-blocker-link-helper" style="margin-top: -6px;">
                Pilih Blocker di sini hanya jika perbaikan Blocker tersebut menjadi pekerjaan utama lembur Anda. Penanganan Blocker biasa dan Beri Bantuan cukup dilakukan di Antrean Blocker.
              </p>

              <div class="weight-priority-grid" data-testid="ot-weight-priority-grid">
                <div class="form-group">
                  <div class="label-with-link">
                    <label class="form-label">Ukuran Bobot Pekerjaan *</label>
                    <button
                      type="button"
                      class="btn-inline-examples"
                      data-testid="btn-open-ot-examples"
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
                      :data-testid="`ot-weight-${opt.value}`"
                    >
                      <input v-model="formWeight" type="radio" name="ot-weight" :value="opt.value" />
                      <span class="weight-opt-top">
                        <span class="weight-opt-label">{{ opt.label }}</span>
                        <span class="weight-opt-pts">+{{ getWorkWeightBasePoints(opt.value, pointSystem.basePoints) }}</span>
                      </span>
                      <span class="weight-opt-desc">{{ opt.shortDesc }}</span>
                    </label>
                  </div>
                  <DivisionWeightExamplesPanel
                    ref="examplesPanelRef"
                    class="inline-examples-bar"
                    :division-examples="divisionExamples"
                    :base-points="pointSystem.basePoints"
                    :active-weight="formWeight"
                    compact
                  />
                  <AiWeightSuggestBox
                    :enabled="Boolean(pointSystem.aiSuggestEnabled)"
                    :task-text="formTaskText"
                    :selected-weight="formWeight"
                    :project-code="formProjectCode || null"
                    :blocker-id="formLinkedBlockerId || null"
                    source-stage="OVERTIME_DRAFT"
                    is-overtime-mode
                    @apply="formWeight = $event"
                  />
                </div>

                <div class="form-group">
                  <div class="label-with-link">
                    <label class="form-label">Tingkat Prioritas *</label>
                    <span v-if="formIsOperationalIncident" class="priority-hint-inline">
                      Otomatis Prioritas Tinggi
                    </span>
                    <span v-else-if="formIsManagerAssigned" class="priority-hint-inline">
                      Penugasan Atasan (Tidak Mengurangi Batas Harian)
                    </span>
                    <span v-else class="priority-hint-inline">
                      Batas Pilihan Sendiri: {{ effectiveSelfHighPriorityUsed }}/{{ maxSelfHighPriority }}
                    </span>
                  </div>
                  <div class="priority-options">
                    <label
                      class="priority-option-card"
                      :class="{
                        selected: formPriorityLevel === 'NORMAL',
                        disabled: formIsOperationalIncident,
                      }"
                      data-testid="ot-priority-NORMAL"
                    >
                      <input
                        v-model="formPriorityLevel"
                        type="radio"
                        name="ot-priority"
                        value="NORMAL"
                        :disabled="formIsOperationalIncident"
                      />
                      <span class="priority-opt-title">Normal</span>
                      <span class="priority-opt-sub">Pekerjaan lembur reguler · Poin dasar</span>
                    </label>
                    <label
                      class="priority-option-card high"
                      :class="{
                        selected: formPriorityLevel === 'HIGH',
                        disabled: formPriorityLevel !== 'HIGH' && isSelfHighQuotaBlocked,
                      }"
                      data-testid="ot-priority-HIGH"
                    >
                      <input
                        v-model="formPriorityLevel"
                        type="radio"
                        name="ot-priority"
                        value="HIGH"
                        :disabled="formPriorityLevel !== 'HIGH' && isSelfHighQuotaBlocked"
                      />
                      <span class="priority-opt-title">Prioritas Tinggi</span>
                      <span class="priority-opt-sub">Pekerjaan mendesak · +{{ getPriorityBonusPoints(formWeight, 'HIGH', pointSystem) }} poin jika tuntas</span>
                    </label>
                  </div>
                </div>
              </div>

              <div class="form-group">
                <EvidenceUploader
                  stage="BEFORE"
                  :files="formBeforeFiles"
                  :links="formBeforeLinks"
                  :no-before-evidence-declared="formNoBeforeEvidenceDeclared"
                  :allow-no-before-declaration="true"
                  :required="true"
                  title="Bukti Kondisi Awal (Before) *"
                  hint="Lampirkan tangkapan layar kendala/tugas awal atau centang jika pekerjaan baru dari nol."
                  @update:files="formBeforeFiles = $event"
                  @update:links="formBeforeLinks = $event"
                  @update:no-before-evidence-declared="formNoBeforeEvidenceDeclared = $event"
                />
              </div>
            </template>

            <!-- Jam Mulai, Selesai, & Hasil Lembur -->
            <div class="three-col">
              <div class="form-group">
                <label for="ot-start-time" class="form-label">Jam Mulai Lembur *</label>
                <input
                  id="ot-start-time"
                  v-model="formStartTime"
                  type="time"
                  class="input-control"
                  data-testid="ot-start-time"
                  required
                />
              </div>
              <div class="form-group">
                <label for="ot-end-time" class="form-label">Jam Selesai Lembur *</label>
                <input
                  id="ot-end-time"
                  v-model="formEndTime"
                  type="time"
                  class="input-control"
                  data-testid="ot-end-time"
                  required
                />
              </div>
              <div class="form-group">
                <span class="form-label">Durasi Terhitung</span>
                <div class="duration-box" data-testid="ot-duration-box">{{ durationLabel }}</div>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Hasil Setelah Lembur *</label>
              <div class="outcome-grid">
                <label
                  class="outcome-card"
                  :class="{ selected: formOutcome === 'COMPLETED' }"
                  data-testid="ot-outcome-COMPLETED"
                >
                  <input v-model="formOutcome" type="radio" name="ot-outcome" value="COMPLETED" />
                  <strong>Tuntas Selesai Penuh</strong>
                  <span>
                    {{
                      mode === 'CONTINUE'
                        ? 'Pekerjaan beres saat lembur. Mendapat sisa poin bobot tugas + tambahan lembur, dan tidak masuk draf besok.'
                        : 'Pekerjaan beres penuh saat lembur. Mendapat poin bobot tugas penuh + tambahan lembur.'
                    }}
                  </span>
                </label>
                <label
                  class="outcome-card"
                  :class="{ selected: formOutcome === 'ADDITIONAL_PROGRESS' }"
                  data-testid="ot-outcome-ADDITIONAL_PROGRESS"
                >
                  <input v-model="formOutcome" type="radio" name="ot-outcome" value="ADDITIONAL_PROGRESS" />
                  <strong>Ada Progres Tambahan</strong>
                  <span>
                    {{
                      mode === 'CONTINUE'
                        ? 'Ada progres baru, tapi belum beres penuh. Bisa dilanjutkan besok dan tambahan lembur tetap diajukan ke atasan.'
                        : 'Baru selesai sebagian saat lembur. Mendapat poin sebagian + tambahan lembur (bisa dilanjutkan besok).'
                    }}
                  </span>
                </label>
                <label
                  class="outcome-card"
                  :class="{ selected: formOutcome === 'UNRESOLVED_ATTEMPT' }"
                  data-testid="ot-outcome-UNRESOLVED_ATTEMPT"
                >
                  <input v-model="formOutcome" type="radio" name="ot-outcome" value="UNRESOLVED_ATTEMPT" />
                  <strong>Belum Tuntas (Ada Bukti Upaya)</strong>
                  <span>Sudah diupayakan tapi belum ada hasil selesai (mis. terkendala atau masih buntu). Poin bobot 0, tambahan lembur tetap diperiksa atasan.</span>
                </label>
              </div>
            </div>

            <div v-if="mode === 'NEW' && formOutcome !== 'COMPLETED'" class="form-group">
              <label for="ot-continuation" class="form-label">Kelanjutan Hari Kerja Berikutnya</label>
              <select id="ot-continuation" v-model="formContinuation" class="input-control">
                <option value="CONTINUE">Lanjutkan Besok (masuk draf Komitmen Pagi)</option>
                <option value="DO_NOT_CONTINUE">Tidak Dilanjutkan Besok</option>
              </select>
            </div>

            <div class="form-group">
              <label for="ot-note" class="form-label">Ringkasan Hasil &amp; Keterangan Lembur * (min. 10 karakter)</label>
              <textarea
                id="ot-note"
                v-model="formOvertimeNote"
                rows="3"
                class="input-control"
                placeholder="Jelaskan progres atau hasil nyata selama jam lembur, serta keterangan tambahan bila perlu..."
                data-testid="ot-note"
                required
              ></textarea>
            </div>

            <div class="form-group">
              <EvidenceUploader
                stage="AFTER"
                :files="formAfterFiles"
                :links="formAfterLinks"
                :required="true"
                title="Bukti Hasil / Upaya Lembur (After) *"
                hint="Wajib minimal 1 berkas, gambar, atau tautan bukti untuk seluruh hasil lembur."
                @update:files="formAfterFiles = $event"
                @update:links="formAfterLinks = $event"
              />
            </div>

            <div class="form-actions">
              <button
                v-if="editingReportId"
                type="button"
                class="btn btn-secondary"
                :disabled="submitting"
                data-testid="btn-cancel-edit-overtime"
                @click="cancelEditReport"
              >
                Batal Edit
              </button>
              <button
                type="submit"
                class="btn btn-primary"
                :disabled="submitting"
                data-testid="btn-submit-overtime"
              >
                <Save v-if="editingReportId" :size="16" />
                <Plus v-else :size="16" />
                <span>
                  {{
                    submitting
                      ? editingReportId
                        ? 'Menyimpan...'
                        : 'Mengirim...'
                      : editingReportId
                        ? 'Simpan Perubahan'
                        : 'Kirim Laporan Lembur'
                  }}
                </span>
              </button>
            </div>
          </form>
        </div>
      </section>

      <!-- Daftar Laporan Lembur Terkirim (tampilan kosong ketika belum ada laporan terkirim) -->
      <section
        v-if="!loading && submittedReports.length === 0"
        class="panel"
        data-testid="overtime-submitted-list"
      >
        <div class="panel-head">
          <div>
            <span class="kicker">Riwayat Tanggal Terpilih</span>
            <h2>Laporan Lembur Terkirim (0)</h2>
          </div>
        </div>
        <div class="panel-body">
          <div class="empty-state">
            <CheckCircle2 :size="26" class="empty-icon" />
            <p>Belum ada Laporan Lembur yang dikirim untuk tanggal ini.</p>
          </div>
        </div>
      </section>
      </template>
    </main>

    <BackToTopButton />
  </div>
</template>

<style scoped>
.daily-layout {
  min-height: 100vh;
  max-width: 100%;
  overflow-x: hidden;
  background-color: var(--color-canvas);
  color: var(--color-text-primary);
  display: flex;
  flex-direction: column;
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

.step-item:hover {
  color: var(--color-brand-primary);
  text-decoration: none;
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
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.step-item.active .step-num {
  background: var(--color-brand-primary);
  color: #fff;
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
  margin: 0 0 6px;
}

.subtitle {
  margin: 0;
  font-size: 14px;
  color: var(--color-text-secondary);
  line-height: 1.5;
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

.panel-head-split {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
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
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.panel-body {
  padding: 20px;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 9px 16px;
  font-size: 13px;
  font-weight: 600;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  cursor: pointer;
  text-decoration: none;
}

.btn-sm {
  padding: 7px 12px;
  font-size: 12.5px;
}

.btn-primary {
  background: var(--color-brand-primary);
  color: #fff;
}

.btn-primary:hover:not(:disabled) {
  background: var(--color-brand-hover);
  text-decoration: none;
}

.btn-secondary {
  background: var(--color-surface);
  color: var(--color-text-primary);
  border: 1px solid var(--color-border-strong);
}

.btn-secondary:hover:not(:disabled) {
  background: var(--color-surface-subtle);
  text-decoration: none;
}

.badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.badge-info {
  background: var(--color-timing-ontime-bg);
  color: var(--color-timing-ontime-fg);
  border: 1px solid var(--color-timing-ontime-border);
}

.badge-neutral {
  background: var(--color-status-neutral-bg);
  color: var(--color-status-neutral-fg);
  border: 1px solid var(--color-status-neutral-border);
}

.badge-active {
  background: var(--color-status-green-bg);
  color: var(--color-status-green-fg);
  border: 1px solid var(--color-status-green-border);
}

.badge-warning {
  background: var(--color-status-amber-bg);
  color: var(--color-status-amber-fg);
  border: 1px solid var(--color-status-amber-border);
}

.badge-danger {
  background: var(--color-status-red-bg);
  color: var(--color-status-red-fg);
  border: 1px solid var(--color-status-red-border);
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

.date-chips {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.date-chip {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-subtle);
  background: var(--color-surface);
  cursor: pointer;
  color: var(--color-text-primary);
  text-align: left;
  transition: border-color 0.15s, background 0.15s;
}

.date-chip:hover:not(.active) {
  background: var(--color-surface-subtle);
  border-color: var(--color-border-strong);
}

.date-chip.active {
  border-color: var(--color-brand-primary);
  background: var(--color-brand-tint);
}

.date-chip.active .dc-date {
  color: var(--color-brand-primary);
}

.dc-date {
  font-size: 13px;
  font-weight: 700;
}

.dc-meta {
  font-size: 11.5px;
  color: var(--color-text-secondary);
}

.hint-line {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  font-size: 12.5px;
  color: var(--color-text-secondary);
  line-height: 1.45;
}

.ineligible-body {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.ineligible-icon {
  color: var(--color-text-secondary);
  flex-shrink: 0;
  margin-top: 2px;
}

.error-icon {
  color: var(--color-status-red-fg);
  flex-shrink: 0;
  margin-top: 2px;
}

.ineligible-body h3 {
  margin: 0 0 6px;
  font-size: 15px;
  color: var(--color-text-primary);
}

.ineligible-body p {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--color-text-secondary);
  line-height: 1.5;
}

.mode-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 18px;
}

.mode-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 13px 15px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-subtle);
  background: var(--color-surface);
  cursor: pointer;
  text-align: left;
  color: var(--color-text-primary);
  transition: border-color 0.15s, background 0.15s;
}

.mode-card:hover:not(.active):not(:disabled) {
  background: var(--color-surface-subtle);
  border-color: var(--color-border-strong);
}

.mode-card.active {
  border-color: var(--color-brand-primary);
  background: var(--color-brand-tint);
}

.mode-card.active strong {
  color: var(--color-brand-primary);
}

.mode-card:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.mode-card span {
  font-size: 12px;
  color: var(--color-text-secondary);
  line-height: 1.4;
}

.ot-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-width: 0;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  width: 100%;
}

.form-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-primary);
  line-height: 1.35;
}

.input-control {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 9px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-subtle);
  background: var(--color-surface);
  color: var(--color-text-primary);
  font-size: 13px;
  font-family: inherit;
}

.input-control:focus {
  outline: none;
  border-color: var(--color-brand-primary);
}

.field-hint {
  margin: 0;
  font-size: 12px;
  color: var(--color-text-secondary);
  line-height: 1.4;
}

.two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.three-col {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.duration-box {
  padding: 9px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-subtle);
  background: var(--color-surface-subtle);
  color: var(--color-text-primary);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.5;
}

.special-context-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 2px;
}

.special-context-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-subtle);
  background: var(--color-surface);
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.special-context-card:hover:not(.selected) {
  border-color: var(--color-border-strong);
  background: var(--color-surface-subtle);
}

.special-context-card.incident:hover:not(.selected) {
  border-color: #fb923c;
  background: #fff7ed;
}

.special-context-card.selected {
  background: var(--color-brand-tint);
  border-color: var(--color-brand-primary);
}

.special-context-card.incident.selected {
  background: #fff7ed;
  border-color: #ea580c;
}

.special-context-card input[type='checkbox'] {
  margin-top: 2px;
  flex-shrink: 0;
  width: 15px;
  height: 15px;
  accent-color: var(--color-brand-primary);
  cursor: pointer;
}

.special-context-card.incident input[type='checkbox'] {
  accent-color: #ea580c;
}

.special-context-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.special-context-title {
  font-size: 13px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--color-text-primary);
}

.special-context-card.selected .special-context-title {
  color: var(--color-brand-primary);
}

.special-context-card.incident.selected .special-context-title,
.special-context-card.incident:hover:not(.selected) .special-context-title {
  color: #c2410c;
}

.special-context-desc {
  font-size: 12px;
  line-height: 1.4;
  color: var(--color-text-secondary);
}

@media (max-width: 768px) {
  .special-context-grid {
    grid-template-columns: 1fr;
  }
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
  margin-bottom: 4px;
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
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface-subtle);
  color: var(--color-brand-primary);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.btn-inline-examples:hover {
  background: var(--color-brand-tint);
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

.inline-examples-bar {
  margin-top: 8px;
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

.priority-option-card.high:hover:not(.selected):not(.disabled) {
  border-color: #fb923c;
  background: #fff7ed;
}

.priority-option-card.high:hover:not(.selected):not(.disabled) .priority-opt-title {
  color: #c2410c;
}

.weight-option-card input,
.priority-option-card input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.weight-option-card.selected {
  background: var(--color-brand-tint);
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
  background: var(--color-brand-tint);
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

.weight-opt-desc,
.priority-opt-sub {
  font-size: 11px;
  color: var(--color-text-secondary);
  line-height: 1.35;
}

.outcome-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.outcome-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-subtle);
  background: var(--color-surface);
  cursor: pointer;
  font-size: 13px;
  color: var(--color-text-primary);
  transition: border-color 0.15s, background 0.15s;
}

.outcome-card input[type='radio'] {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.outcome-card:hover:not(.selected) {
  background: var(--color-surface-subtle);
  border-color: var(--color-border-strong);
}

.outcome-card.selected {
  border-color: var(--color-brand-primary);
  background: var(--color-brand-tint);
}

.outcome-card.selected strong {
  color: var(--color-brand-primary);
}

.outcome-card span {
  font-size: 11.5px;
  color: var(--color-text-secondary);
  line-height: 1.35;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  flex-wrap: wrap;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 28px;
  text-align: center;
  color: var(--color-text-secondary);
  font-size: 13px;
}

.report-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.report-card {
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 14px 16px;
  background: var(--color-surface);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.report-card.is-editing {
  border-color: var(--color-brand-primary);
  box-shadow: 0 0 0 2px rgba(15, 107, 80, 0.12);
}

.rc-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: nowrap;
  gap: 12px;
}

.rc-badges {
  display: flex;
  flex: 1;
  min-width: 0;
  gap: 6px;
  flex-wrap: wrap;
  align-items: center;
}

.rc-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.report-card h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.rc-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  font-size: 12px;
  color: var(--color-text-secondary);
  line-height: 1.4;
}

.rc-meta-sep {
  color: var(--color-border-strong);
}

.rc-meta-time {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-text-primary);
  font-weight: 600;
}

.rc-meta-priority {
  color: #c2410c;
  font-weight: 600;
}

.editing-source-box {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-subtle);
  background: var(--color-surface-subtle);
  font-size: 13px;
  color: var(--color-text-primary);
}

.editing-source-box span {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.rc-note {
  margin: 0;
  font-size: 13px;
  color: var(--color-text-secondary);
  line-height: 1.45;
}

.ot-blocker-reminder {
  margin-top: 8px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: var(--color-surface-subtle);
  border: 1px solid var(--color-border-strong);
  font-size: 12.5px;
  color: var(--color-text-primary);
}

.ot-blocker-reminder .link-inline {
  color: var(--color-brand-primary);
  font-weight: 700;
  margin-left: 4px;
}

.btn-edit {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface);
  color: var(--color-text-primary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.btn-edit:hover:not(:disabled) {
  background: var(--color-brand-tint);
  border-color: var(--color-brand-primary);
  color: var(--color-brand-primary);
}

.btn-del {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid var(--color-status-red-border);
  background: var(--color-status-red-bg);
  color: var(--color-status-red-fg);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

@media (max-width: 900px) {
  .weight-options {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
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

  .panel-head {
    padding: 14px 16px;
  }

  .panel-body {
    padding: 16px;
  }

  .mode-grid,
  .two-col,
  .three-col,
  .outcome-grid {
    grid-template-columns: 1fr;
  }
}

.ot-daily-bonus-info {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  margin-bottom: 16px;
  border-radius: var(--radius-sm);
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: #1e40af;
  font-size: 12.5px;
  line-height: 1.45;
}

@media (max-width: 640px) {
  .rc-top {
    flex-wrap: wrap;
  }

  .weight-options,
  .priority-options {
    grid-template-columns: 1fr;
  }
}
</style>
