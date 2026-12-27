<script setup lang="ts">
import ToastPopup from '../../components/ToastPopup.vue';
import TopBar from '../../components/TopBar.vue';
import AccessLink from '../../components/AccessLink.vue';
import BlockerDependencyPanel, {
  type DependencyEdgeItem,
} from '../../components/BlockerDependencyPanel.vue';
import BlockerPauseModal from '../../components/BlockerPauseModal.vue';
import { ref, computed, onMounted, nextTick, watch } from 'vue';
import { useRoute } from 'vue-router';
import { apiClient } from '../../api/client';
import { useAuthStore } from '../../stores/auth';
import { formatTimeWib, formatDateTimeWib, formatSmartHistoryTimeWib } from '../../utils/dateTime';
import {
  BLOCKER_DELETE_REASON_OPTIONS,
  BLOCKER_SEVERITY_OPTIONS,
  BLOCKER_STATUS_FILTER_OPTIONS,
  WAITING_FOR_FUNCTION_OPTIONS,
  buildBlockerTicketHistory,
  composeBlockerDescription,
  formatPauseDurationLabel,
  getBlockerPauseCategoryLabel,
  getBlockerStatusLabel,
  getBlockerTypeInfo,
  getTicketImpactsList,
  getWaitingForFunctionLabel,
  isActiveBlockerStatus,
  isHandlingBlockerStatus,
  isSensitiveBlockerType,
  parseBlockerTextParts,
  sortBlockersByNewest,
  toggleImpactSelection,
  type BlockerDeleteReasonCategory,
  type BlockerHistoryEntryType,
  type BlockerTicketStatus,
} from '../../utils/blockerStatus';
import { useBlockerTaxonomy } from '../../composables/useBlockerTaxonomy';
import {
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Clock,
  Plus,
  Check,
  User,
  HeartHandshake,
  CheckSquare,
  ShieldAlert,
  RotateCcw,
  ChevronRight,
  ArrowUp,
  Pencil,
  Trash2,
  PauseCircle,
  PlayCircle,
  UserCog,
  UserPlus,
  Link2,
  X,
} from 'lucide-vue-next';
import { isInternStatus } from '../../utils/employmentStatus';

export type { BlockerTicketStatus };

interface BlockerSlaMetrics {
  slaClockMode?: 'BUSINESS_HOURS' | 'EMERGENCY_24_7';
  isOutsideOperatingHours?: boolean;
  nextOperatingWindowStart?: string | null;
  operatingHoursLabel?: string;
  isPaused: boolean;
  isBreached: boolean;
  isPauseOverdue: boolean;
  activeElapsedSeconds: number;
  activeElapsedHours: number;
  totalPausedSeconds: number;
  currentPauseSessionSeconds: number;
  effectiveTargetResolutionAt: string | null;
}

interface BlockerPauseLogItem {
  id: string;
  category: string;
  reason: string;
  externalPartyName?: string | null;
  expectedResumeAt?: string | null;
  pausedAt: string;
  resumedAt?: string | null;
  pausedDurationSeconds?: number | null;
  autoResumedByBlockerId?: string | null;
  pausedBy?: { id: string; fullName: string; email?: string } | null;
  resumedBy?: { id: string; fullName: string; email?: string } | null;
}

interface BlockerTicketItem {
  id: string;
  description: string;
  type: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  impact: string;
  impacts?: string[];
  waitingForFunction?: string | null;
  status: BlockerTicketStatus;
  raisedAt: string;
  acknowledgedAt?: string;
  resolvedAt?: string;
  closedAt?: string;
  targetResolutionAt?: string;
  slaClockMode?: 'BUSINESS_HOURS' | 'EMERGENCY_24_7';
  slaClockModeNote?: string | null;
  autoEscalationLevel?: number;
  lastEscalatedAt?: string | null;
  ownerNeededType: string;
  projectCodeReference?: string;
  linkedCommitmentId?: string | null;
  assignedOwnerId?: string | null;
  resolutionNote?: string;
  riskAcceptanceJustification?: string;
  riskMitigationPlan?: string;
  isPaused?: boolean;
  pausedAt?: string | null;
  pauseCategory?: string | null;
  pauseReason?: string | null;
  pauseExternalParty?: string | null;
  pauseExpectedResumeAt?: string | null;
  totalPausedSeconds?: number;
  dependencies?: DependencyEdgeItem[];
  dependents?: DependencyEdgeItem[];
  pauseLogs?: BlockerPauseLogItem[];
  slaMetrics?: BlockerSlaMetrics;
  pendingPicTransfer?: {
    requestId: string;
    targetUserId: string;
    targetUserName: string;
    fromPicUserId: string;
    requestedByUserId: string | null;
    requestedByName: string;
    reason: string;
    createdAt: string;
  } | null;
  invitedHelpers?: Array<{
    userId: string;
    fullName: string;
    invitedByName: string;
    invitedAt?: string | null;
    note?: string | null;
  }>;
  isViewerInvitedHelper?: boolean;
  viewerCanInviteHelpers?: boolean;
  viewerCanInitiatePicTransfer?: boolean;
  viewerCanDecidePicTransfer?: boolean;
  raisedBy: { id: string; fullName: string; email: string };
  assignedOwner?: { id: string; fullName: string; email: string };
  supportContributions?: Array<{
    id: string;
    entryType?: BlockerHistoryEntryType;
    supporter: { id: string; fullName: string; email: string };
    actionTaken: string;
    resultNote: string;
    createdAt: string;
  }>;
}

const authStore = useAuthStore();
const route = (() => {
  try {
    return useRoute();
  } catch {
    return null;
  }
})();
const hasAppliedRouteTicket = ref(false);

// State
const loading = ref(false);
const blockers = ref<BlockerTicketItem[]>([]);
const selectedTicket = ref<BlockerTicketItem | null>(null);
const toolbarRef = ref<HTMLElement | null>(null);
const listSectionRef = ref<HTMLElement | null>(null);
const detailSectionRef = ref<HTMLElement | null>(null);

// Menyesuaikan breakpoint CSS `.queue-split` saat beralih ke tampilan bertumpuk 1 kolom
const STACKED_QUEUE_MEDIA_QUERY = '(max-width: 1024px)';

// Filters
function readProjectFilterFromRoute(): string {
  const raw = typeof route?.query?.projectCode === 'string' ? route.query.projectCode.trim() : '';
  return raw ? raw.toUpperCase() : 'ALL';
}
const statusFilter = ref<string>('ALL');
const mineFilter = ref<string>('ALL');
const typeFilter = ref<string>('ALL');
const projectFilter = ref<string>(readProjectFilterFromRoute());

watch(
  () => route?.query?.projectCode,
  (nextCode) => {
    const normalized = typeof nextCode === 'string' ? nextCode.trim().toUpperCase() : '';
    projectFilter.value = normalized || 'ALL';
  },
);

// Modals
const isSupportModalOpen = ref(false);
const supportAction = ref('');
const supportResult = ref('');
const submittingSupport = ref(false);

const isResolveModalOpen = ref(false);
const resolutionNote = ref('');
const submittingResolve = ref(false);

const isAcceptRiskModalOpen = ref(false);
const riskJustification = ref('');
const riskMitigation = ref('');
const submittingAcceptRisk = ref(false);

const isPauseModalOpen = ref(false);
const resumingTicket = ref(false);

const isReopenModalOpen = ref(false);
const reopenReason = ref('');
const submittingReopen = ref(false);

const isQueueEditModalOpen = ref(false);
const queueEditTitle = ref('');
const queueEditType = ref('TECHNICAL');
const queueEditImpacts = ref<string[]>([]);
const queueEditWaitingForFunction = ref('');
const queueEditSeverity = ref<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'>('HIGH');
const queueEditSlaClockMode = ref<'BUSINESS_HOURS' | 'EMERGENCY_24_7'>('BUSINESS_HOURS');
const queueEditDescription = ref('');
const queueEditExpectedHelp = ref('');
const queueEditLinkedCommitmentId = ref('');
const queueEditOwnerNeededType = ref<'ORGANIZATIONAL_AUTHORITY' | 'PROJECT_AUTHORITY'>(
  'ORGANIZATIONAL_AUTHORITY',
);
const queueEditProjectCode = ref('');
const queueEditAssignedOwnerId = ref('');
const queueEditSuggestedOwner = ref<{ id: string; fullName: string; jobTitle?: string | null } | null>(
  null,
);
const queueEditCommitments = ref<Array<{ id: string; title: string }>>([]);
const queueEditProjects = ref<Array<{ code: string; name: string }>>([]);
const submittingQueueEdit = ref(false);

const canEditQueueRouting = computed(
  () => selectedTicket.value?.status === 'OPEN',
);

const queueEditSelectableOwners = computed(() => {
  const currentUserId = authStore.user?.id;
  return transferCandidates.value
    .filter(
      (u) =>
        u.id !== currentUserId &&
        u.role !== 'SYSTEM_ADMIN' &&
        !u.email?.includes('admin@') &&
        !u.email?.includes('calon.karyawan@'),
    )
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
});

const isQueueDeleteModalOpen = ref(false);
const queueDeleteReasonCategory = ref<BlockerDeleteReasonCategory | ''>('');
const queueDeleteReason = ref('');
const submittingQueueDelete = ref(false);

const isSlaModeModalOpen = ref(false);
const targetSlaClockMode = ref<'BUSINESS_HOURS' | 'EMERGENCY_24_7'>('BUSINESS_HOURS');
const slaModeChangeReason = ref('');
const submittingSlaModeChange = ref(false);

// Modal Alihkan PIC (Perbaikan #4)
interface TransferCandidateUser {
  id: string;
  fullName: string;
  email: string;
  jobTitle?: string | null;
  role?: string | null;
  function?: string | null;
  employmentStatus?: string | null;
  directManagerId?: string | null;
}
const isTransferPicModalOpen = ref(false);
const transferCandidates = ref<TransferCandidateUser[]>([]);
const transferTargetUserId = ref('');
const transferReason = ref('');
const submittingTransferPic = ref(false);
const loadingTransferCandidates = ref(false);

const isRejectTransferModalOpen = ref(false);
const rejectTransferNote = ref('');
const submittingTransferDecision = ref(false);

// Modal Undang Rekan Membantu (Butir 2.3)
interface HelperCandidateItem {
  id: string;
  fullName: string;
  email: string;
  jobTitle?: string | null;
  role?: string | null;
  function?: string | null;
  isOnApprovedLeaveToday?: boolean;
}
const MAX_INVITED_HELPERS = 3;
const isInviteHelpersModalOpen = ref(false);
const helperCandidates = ref<HelperCandidateItem[]>([]);
const loadingHelperCandidates = ref(false);
const inviteHelperSearch = ref('');
const selectedInviteHelperIds = ref<string[]>([]);
const inviteHelperNote = ref('');
const submittingInviteHelpers = ref(false);

const remainingInviteSlots = computed(() => {
  const existing = selectedTicket.value?.invitedHelpers?.length || 0;
  return Math.max(0, MAX_INVITED_HELPERS - existing);
});

const eligibleInviteHelperCandidates = computed(() => {
  const t = selectedTicket.value;
  if (!t) return [];
  const existingIds = new Set<string>((t.invitedHelpers || []).map((h) => h.userId));
  const q = inviteHelperSearch.value.trim().toLowerCase();
  return helperCandidates.value.filter((u) => {
    if (u.id === t.raisedBy?.id) return false;
    if (u.id === t.assignedOwner?.id) return false;
    if (existingIds.has(u.id)) return false;
    if (!q) return true;
    const hay = `${u.fullName} ${u.jobTitle || ''} ${u.function || ''} ${u.email || ''}`.toLowerCase();
    return hay.includes(q);
  });
});

async function openInviteHelpersModal() {
  if (!selectedTicket.value) return;
  modalError.value = null;
  inviteHelperSearch.value = '';
  selectedInviteHelperIds.value = [];
  inviteHelperNote.value = '';
  isInviteHelpersModalOpen.value = true;
  if (helperCandidates.value.length === 0) {
    loadingHelperCandidates.value = true;
    try {
      const res = await apiClient<HelperCandidateItem[]>('/blockers/helper-candidates');
      helperCandidates.value = Array.isArray(res.data) ? res.data : [];
    } catch {
      helperCandidates.value = [];
    } finally {
      loadingHelperCandidates.value = false;
    }
  }
}

function toggleQueueInviteHelper(userId: string) {
  if (selectedInviteHelperIds.value.includes(userId)) {
    selectedInviteHelperIds.value = selectedInviteHelperIds.value.filter((id) => id !== userId);
    return;
  }
  if (selectedInviteHelperIds.value.length >= remainingInviteSlots.value) return;
  selectedInviteHelperIds.value = [...selectedInviteHelperIds.value, userId];
}

async function submitQueueInviteHelpers() {
  if (!selectedTicket.value) return;
  modalError.value = null;
  if (selectedInviteHelperIds.value.length === 0) {
    setModalValidationError('Pilih minimal 1 rekan kerja untuk diundang membantu.');
    return;
  }
  submittingInviteHelpers.value = true;
  try {
    const res = await apiClient<{ message?: string }>(
      `/blockers/${selectedTicket.value.id}/invite-helpers`,
      {
        method: 'POST',
        body: JSON.stringify({
          helperUserIds: [...selectedInviteHelperIds.value],
          ...(inviteHelperNote.value.trim() ? { note: inviteHelperNote.value.trim() } : {}),
        }),
      },
    );
    isInviteHelpersModalOpen.value = false;
    await loadBlockers();
    showToast(res?.data?.message || 'Undangan bantuan berhasil dikirim kepada rekan terpilih.');
  } catch (err: any) {
    setModalValidationError(err?.message || 'Gagal mengirim undangan bantuan.');
  } finally {
    submittingInviteHelpers.value = false;
  }
}

async function copySelectedTicketLink(ticketId: string) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const url = `${origin}/blockers?ticketId=${ticketId}`;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
    }
    showToast('Tautan tiket berhasil disalin.');
  } catch {
    showToast(`Tautan tiket: ${url}`);
  }
}

const eligibleTransferCandidates = computed(() => {
  const t = selectedTicket.value;
  if (!t) return [];
  return transferCandidates.value.filter(
    (u) =>
      u.id !== t.raisedBy?.id &&
      u.id !== t.assignedOwner?.id &&
      !isInternStatus(u.employmentStatus),
  );
});

const selectedTransferTargetIsSubordinate = computed(() => {
  const targetId = transferTargetUserId.value;
  const actorId = authStore.user?.id;
  if (!targetId || !actorId) return false;
  if (authStore.user?.role === 'CEO_MANAGEMENT') return true;
  const mapById = new Map(transferCandidates.value.map((u) => [u.id, u]));
  let cursor = mapById.get(targetId);
  const visited = new Set<string>([targetId]);
  while (cursor?.directManagerId) {
    if (cursor.directManagerId === actorId) return true;
    if (visited.has(cursor.directManagerId)) break;
    visited.add(cursor.directManagerId);
    cursor = mapById.get(cursor.directManagerId);
  }
  const target = mapById.get(targetId);
  if (
    authStore.user?.role === 'HEAD' &&
    authStore.user?.function &&
    target?.function === authStore.user.function &&
    target?.role !== 'HEAD' &&
    target?.role !== 'CEO_MANAGEMENT'
  ) {
    return true;
  }
  return false;
});

const submittingClose = ref(false);
const isCloseConfirmModalOpen = ref(false);
const acknowledging = ref(false);
const respondingSupportId = ref<string | null>(null);
const rejectingSupportId = ref<string | null>(null);
const supportResponseMode = ref<'ACCEPT_AS_SUPPORT' | 'REJECT_SUPPORT'>('REJECT_SUPPORT');
const supportRejectReasonMap = ref<Record<string, string>>({});

// Toast & Feedback
const toastMessage = ref<string | null>(null);
const errorMessage = ref<string | null>(null);
const modalError = ref<string | null>(null);

watch(
  [
    supportAction,
    supportResult,
    resolutionNote,
    riskJustification,
    riskMitigation,
    reopenReason,
    queueEditTitle,
    queueEditType,
    queueEditWaitingForFunction,
    queueEditImpacts,
    queueEditDescription,
    queueEditLinkedCommitmentId,
    queueEditOwnerNeededType,
    queueEditProjectCode,
    queueEditAssignedOwnerId,
    queueDeleteReasonCategory,
    queueDeleteReason,
  ],
  () => {
    if (modalError.value) modalError.value = null;
  },
);

async function loadQueueEditRoutingPreview() {
  if (!isQueueEditModalOpen.value || selectedTicket.value?.status !== 'OPEN') {
    queueEditSuggestedOwner.value = null;
    return;
  }
  if (queueEditOwnerNeededType.value === 'PROJECT_AUTHORITY' && !queueEditProjectCode.value.trim()) {
    queueEditSuggestedOwner.value = null;
    return;
  }
  try {
    const params = new URLSearchParams();
    if (queueEditType.value) params.set('type', queueEditType.value);
    params.set('ownerNeededType', queueEditOwnerNeededType.value);
    if (queueEditOwnerNeededType.value === 'PROJECT_AUTHORITY' && queueEditProjectCode.value.trim()) {
      params.set('projectCode', queueEditProjectCode.value.trim());
    }
    if (queueEditType.value === 'CROSS_TEAM' && queueEditWaitingForFunction.value) {
      params.set('waitingForFunction', queueEditWaitingForFunction.value);
    }
    const res = await apiClient<any>(`/blockers/routing-preview?${params.toString()}`);
    queueEditSuggestedOwner.value = res.data?.suggestedOwner || null;
  } catch {
    queueEditSuggestedOwner.value = null;
  }
}

watch(
  [
    isQueueEditModalOpen,
    queueEditType,
    queueEditOwnerNeededType,
    queueEditProjectCode,
    queueEditWaitingForFunction,
  ],
  () => {
    if (isQueueEditModalOpen.value && selectedTicket.value?.status === 'OPEN') {
      loadQueueEditRoutingPreview();
    } else {
      queueEditSuggestedOwner.value = null;
    }
  },
);

function setModalValidationError(msg: string) {
  modalError.value = msg;
  showToast(msg, true);
}


function showToast(msg: string, isError = false) {
  if (isError) {
    errorMessage.value = msg;
  } else {
    toastMessage.value = msg;
  }
}

async function scrollLeftCardIntoView(ticketId?: string) {
  if (!ticketId || typeof document === 'undefined') return;
  await nextTick();
  const cardEl = document.querySelector(
    `[data-testid="ticket-card-${ticketId}"]`,
  ) as HTMLElement | null;
  if (!cardEl) return;

  // 1. Gulir KHUSUS wadah daftar panel kiri agar kartu terpilih muncul tanpa menarik seluruh halaman melewati header panel kanan
  const listEl = listSectionRef.value;
  if (listEl && typeof listEl.scrollTo === 'function') {
    const cardRect = cardEl.getBoundingClientRect();
    const listRect = listEl.getBoundingClientRect();
    const targetTop =
      listEl.scrollTop +
      (cardRect.top - listRect.top) -
      Math.max(0, (listEl.clientHeight - cardEl.clientHeight) / 2);
    listEl.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
  }

  // 2. Posisikan halaman luar tepat pada filter bar di atas 2-panel agar header panel kanan (Tiket #... & tombol aksi) selalu utuh terlihat
  const toolbarEl = toolbarRef.value;
  if (toolbarEl && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    const topPos = toolbarEl.getBoundingClientRect().top + window.scrollY - 68;
    window.scrollTo({ top: Math.max(0, topPos), behavior: 'smooth' });
  }
}

async function loadBlockers() {
  loading.value = true;
  let autoScrollTicketId = '';
  try {
    let url = '/blockers?';
    if (statusFilter.value !== 'ALL') url += `status=${statusFilter.value}&`;
    if (mineFilter.value !== 'ALL') url += `mine=${mineFilter.value}&`;

    const res = await apiClient<BlockerTicketItem[]>(url);
    if (res.data) {
      blockers.value = sortBlockersByNewest(res.data);
      const visible = filteredBlockers.value;
      if (visible.length === 0) {
        selectedTicket.value = null;
      } else if (!selectedTicket.value) {
        const queryTicketId =
          typeof route?.query?.ticketId === 'string' ? route.query.ticketId : '';
        if (queryTicketId && !hasAppliedRouteTicket.value) {
          hasAppliedRouteTicket.value = true;
          const matched = visible.find((b) => b.id === queryTicketId);
          selectedTicket.value = matched || visible[0];
          if (matched) {
            autoScrollTicketId = matched.id;
          }
        } else {
          selectedTicket.value = visible[0];
        }
      } else {
        // Refresh selected ticket in place atau sinkronkan ke tiket pertama jika tiket terpilih kena filter
        const updated = visible.find((b) => b.id === selectedTicket.value?.id);
        selectedTicket.value = updated || visible[0] || null;
      }
    }
  } catch (err: any) {
    showToast(err.message || 'Gagal memuat antrean tiket kendala.', true);
  } finally {
    loading.value = false;
    if (autoScrollTicketId) {
      void scrollLeftCardIntoView(autoScrollTicketId);
    }
  }
}

// Metrics & Lifecycle Helpers
const isActiveTicket = isActiveBlockerStatus;
const isHandlingTicket = isHandlingBlockerStatus;

const isSelectedTicketReporter = computed(() =>
  Boolean(
    selectedTicket.value &&
      authStore.user?.id &&
      selectedTicket.value.raisedBy?.id === authStore.user.id,
  ),
);

const isSelectedTicketAssignedOwner = computed(() =>
  Boolean(
    selectedTicket.value &&
      !isSelectedTicketReporter.value &&
      (!authStore.user?.id ||
        !selectedTicket.value.assignedOwner?.id ||
        selectedTicket.value.assignedOwner.id === authStore.user.id),
  ),
);

const isSelectedTicketPeerViewer = computed(() =>
  Boolean(
    selectedTicket.value &&
      authStore.user?.id &&
      !isSelectedTicketReporter.value &&
      selectedTicket.value.assignedOwner?.id &&
      selectedTicket.value.assignedOwner.id !== authStore.user.id,
  ),
);

const canProvideSupportOnSelectedTicket = computed(() => {
  if (!selectedTicket.value || isSelectedTicketReporter.value) return false;
  if (isSelectedTicketPeerViewer.value) {
    return isActiveTicket(selectedTicket.value.status);
  }
  return isHandlingTicket(selectedTicket.value.status);
});

const canPauseOrResumeSelectedTicket = computed(() => {
  if (!selectedTicket.value) return false;
  if (isSelectedTicketAssignedOwner.value) return true;
  const role = authStore.user?.role;
  return Boolean(
    role === 'CEO_MANAGEMENT' ||
      role === 'HEAD' ||
      role === 'CEO' ||
      role === 'DIRECTOR' ||
      role === 'HEAD_OF_FUNCTION' ||
      role === 'HRGA' ||
      role === 'SYSTEM_ADMIN' ||
      authStore.user?.hasSubordinates,
  );
});

const canManageDependencies = computed(() => {
  if (!selectedTicket.value || !isActiveTicket(selectedTicket.value.status)) return false;
  return Boolean(isSelectedTicketReporter.value || canPauseOrResumeSelectedTicket.value);
});

const canChangeSlaModeSelectedTicket = computed(() => {
  if (!selectedTicket.value || !isActiveTicket(selectedTicket.value.status)) return false;
  if (isSelectedTicketAssignedOwner.value) return true;
  const role = String(authStore.user?.role || '');
  return (
    role === 'CEO_MANAGEMENT' ||
    role === 'SYSTEM_ADMIN' ||
    role === 'HEAD' ||
    role === 'PROJECT_MANAGER' ||
    role === 'CEO' ||
    role === 'DIRECTOR' ||
    role === 'HEAD_OF_FUNCTION'
  );
});

function openSlaModeModal() {
  if (!selectedTicket.value) return;
  modalError.value = null;
  const cur =
    selectedTicket.value.slaClockMode === 'EMERGENCY_24_7'
      ? 'EMERGENCY_24_7'
      : 'BUSINESS_HOURS';
  targetSlaClockMode.value = cur === 'EMERGENCY_24_7' ? 'BUSINESS_HOURS' : 'EMERGENCY_24_7';
  slaModeChangeReason.value = '';
  isSlaModeModalOpen.value = true;
}

async function submitSlaModeChange() {
  if (!selectedTicket.value) return;
  modalError.value = null;
  const reason = slaModeChangeReason.value.trim();
  if (reason.length < 10) {
    modalError.value = 'Alasan perubahan mode waktu wajib diisi minimal 10 karakter.';
    return;
  }
  submittingSlaModeChange.value = true;
  try {
    await apiClient(`/blockers/${selectedTicket.value.id}/sla-mode`, {
      method: 'POST',
      body: JSON.stringify({
        slaClockMode: targetSlaClockMode.value,
        reason,
      }),
    });
    isSlaModeModalOpen.value = false;
    await loadBlockers();
    showToast(
      `Mode waktu SLA diubah menjadi ${
        targetSlaClockMode.value === 'EMERGENCY_24_7'
          ? 'Darurat 24/7 (Non-Stop)'
          : 'Jam Kerja Kantor'
      } dan tenggat telah dihitung ulang.`,
    );
  } catch (err: any) {
    modalError.value = err?.message || 'Gagal mengubah mode waktu SLA.';
  } finally {
    submittingSlaModeChange.value = false;
  }
}

const activeBlockingPrerequisites = computed(() => {
  const deps = selectedTicket.value?.dependencies || [];
  return deps.filter(
    (d) =>
      d.relationType === 'BLOCKS' &&
      d.dependsOnBlocker &&
      !['RESOLVED', 'CLOSED', 'ACCEPTED_RISK'].includes(d.dependsOnBlocker.status),
  );
});

function parseTicketContent(rawDescription?: string): {
  title: string;
  body: string;
  expectedHelp: string | null;
} {
  const raw = (rawDescription || '').trim();
  if (!raw) {
    return { title: '-', body: '', expectedHelp: null };
  }
  return parseBlockerTextParts(raw);
}

const parsedSelectedTicket = computed(() =>
  parseTicketContent(selectedTicket.value?.description),
);

function formatAuthorityLabel(ownerNeededType?: string): string {
  if (ownerNeededType === 'PROJECT_AUTHORITY') return 'Kewenangan Proyek';
  if (ownerNeededType === 'ORGANIZATIONAL_AUTHORITY') {
    return 'Struktural Organisasi (Atasan Langsung / Divisi)';
  }
  return ownerNeededType || '-';
}

const criticalCount = computed(
  () => blockers.value.filter((b) => b.severity === 'CRITICAL' && isActiveTicket(b.status)).length,
);
const pendingAckCount = computed(() => blockers.value.filter((b) => b.status === 'OPEN').length);
const totalActiveCount = computed(
  () => blockers.value.filter((b) => isActiveTicket(b.status)).length,
);

const projectFilterOptions = computed<string[]>(() => {
  const codes = new Set<string>();
  for (const b of blockers.value) {
    const code = (b.projectCodeReference || '').trim().toUpperCase();
    if (code) codes.add(code);
  }
  if (projectFilter.value !== 'ALL' && projectFilter.value !== 'NONE') {
    codes.add(projectFilter.value);
  }
  return Array.from(codes).sort((a, b) => a.localeCompare(b));
});

const filteredBlockers = computed(() => {
  return sortBlockersByNewest(
    blockers.value.filter((b) => {
      if (typeFilter.value !== 'ALL' && b.type !== typeFilter.value) return false;
      if (projectFilter.value === 'NONE') {
        if (b.projectCodeReference && b.projectCodeReference.trim().length > 0) return false;
      } else if (projectFilter.value !== 'ALL') {
        if ((b.projectCodeReference || '').trim().toUpperCase() !== projectFilter.value) {
          return false;
        }
      }
      return true;
    }),
  );
});

watch(filteredBlockers, (visibleList) => {
  if (visibleList.length === 0) {
    selectedTicket.value = null;
    return;
  }
  if (!selectedTicket.value || !visibleList.some((b) => b.id === selectedTicket.value?.id)) {
    selectedTicket.value = visibleList[0];
  }
});

const selectedTicketHistory = computed(() =>
  selectedTicket.value ? buildBlockerTicketHistory(selectedTicket.value) : [],
);

const hasSelectedTicketTimelineResolution = computed(() =>
  selectedTicketHistory.value.some(
    (entry) =>
      entry.entryType === 'PIC_RESOLUTION' ||
      (entry.entryType === 'PEER_SUPPORT' && entry.supportStatus === 'RESOLVED_CLOSED'),
  ),
);

const hasSelectedTicketTimelineAcceptedRisk = computed(() =>
  selectedTicketHistory.value.some((entry) => entry.entryType === 'PIC_ACCEPTED_RISK'),
);

function isAssignedToMe(ticket: BlockerTicketItem): boolean {
  return Boolean(
    authStore.user?.id &&
      ticket.assignedOwner?.id &&
      ticket.assignedOwner.id === authStore.user.id,
  );
}

async function selectTicket(ticket: BlockerTicketItem, forceScrollDetail = false) {
  selectedTicket.value = ticket;
  const shouldScroll =
    forceScrollDetail ||
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(STACKED_QUEUE_MEDIA_QUERY).matches);
  if (shouldScroll) {
    await nextTick();
    detailSectionRef.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }
}

function scrollBackToTicketList() {
  listSectionRef.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
}

// Terima & Tangani Action
async function handleAcknowledge(ticketId: string) {
  acknowledging.value = true;
  try {
    await apiClient(`/blockers/${ticketId}/acknowledge`, { method: 'POST' });
    await loadBlockers();
    showToast(`Tiket kendala berhasil diterima dan berstatus ${getBlockerStatusLabel('ACKNOWLEDGED')}.`);
  } catch (err: any) {
    showToast(err.message || 'Gagal menerima dan menangani tiket.', true);
  } finally {
    acknowledging.value = false;
  }
}

// Support Contribution Action
function openSupportModal() {
  modalError.value = null;
  supportAction.value = '';
  supportResult.value = '';
  isSupportModalOpen.value = true;
}

async function submitSupportContribution() {
  if (!selectedTicket.value) return;
  if (supportAction.value.trim().length < 5) {
    setModalValidationError('Tindakan bantuan minimal 5 karakter.');
    return;
  }
  if (supportResult.value.trim().length < 5) {
    setModalValidationError('Hasil / progres bantuan minimal 5 karakter.');
    return;
  }

  submittingSupport.value = true;
  try {
    await apiClient(`/blockers/${selectedTicket.value.id}/support`, {
      method: 'POST',
      body: JSON.stringify({
        actionTaken: supportAction.value.trim(),
        resultNote: supportResult.value.trim(),
      }),
    });
    modalError.value = null;
    isSupportModalOpen.value = false;
    await loadBlockers();
    showToast('Kontribusi bantuan berhasil dicatat.');
  } catch (err: any) {
    setModalValidationError(err.message || 'Gagal menambahkan bantuan.');
  } finally {
    submittingSupport.value = false;
  }
}

// Resolve Action
function openResolveModal() {
  modalError.value = null;
  resolutionNote.value = '';
  isResolveModalOpen.value = true;
}

async function submitResolve() {
  if (!selectedTicket.value) return;
  if (resolutionNote.value.trim().length < 10) {
    setModalValidationError('Catatan resolusi wajib diisi minimal 10 karakter.');
    return;
  }

  submittingResolve.value = true;
  try {
    await apiClient(`/blockers/${selectedTicket.value.id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({
        resolutionNote: resolutionNote.value.trim(),
      }),
    });
    modalError.value = null;
    isResolveModalOpen.value = false;
    await loadBlockers();
    showToast(`Solusi berhasil dicatat. Tiket berstatus ${getBlockerStatusLabel('RESOLVED')} dan menunggu konfirmasi pelapor.`);
  } catch (err: any) {
    setModalValidationError(err.message || 'Gagal menyelesaikan tiket.');
  } finally {
    submittingResolve.value = false;
  }
}

// Accept Risk Action
function openAcceptRiskModal() {
  modalError.value = null;
  riskJustification.value = '';
  riskMitigation.value = '';
  isAcceptRiskModalOpen.value = true;
}

async function submitAcceptRisk() {
  if (!selectedTicket.value) return;
  if (riskJustification.value.trim().length < 10) {
    setModalValidationError('Justifikasi penerimaan risiko wajib diisi minimal 10 karakter.');
    return;
  }
  if (riskMitigation.value.trim().length < 10) {
    setModalValidationError('Rencana mitigasi risiko wajib diisi minimal 10 karakter.');
    return;
  }

  submittingAcceptRisk.value = true;
  try {
    await apiClient(`/blockers/${selectedTicket.value.id}/accept-risk`, {
      method: 'POST',
      body: JSON.stringify({
        riskAcceptanceJustification: riskJustification.value.trim(),
        riskMitigationPlan: riskMitigation.value.trim(),
      }),
    });
    modalError.value = null;
    isAcceptRiskModalOpen.value = false;
    await loadBlockers();
    showToast(`Keputusan ${getBlockerStatusLabel('ACCEPTED_RISK')} dicatat dan menunggu konfirmasi pelapor.`);
  } catch (err: any) {
    setModalValidationError(err.message || 'Gagal menyimpan keputusan Lanjut dengan Mitigasi.');
  } finally {
    submittingAcceptRisk.value = false;
  }
}

// Close & Reopen Actions (Reporter Confirmation)
function openCloseConfirmModal() {
  isCloseConfirmModalOpen.value = true;
}

function closeCloseConfirmModal() {
  if (submittingClose.value) return;
  isCloseConfirmModalOpen.value = false;
}

async function handleCloseTicket(ticketId: string) {
  submittingClose.value = true;
  try {
    await apiClient(`/blockers/${ticketId}/close`, { method: 'POST' });
    isCloseConfirmModalOpen.value = false;
    await loadBlockers();
    showToast(`Tiket kendala telah dikonfirmasi dan berstatus ${getBlockerStatusLabel('CLOSED')}.`);
  } catch (err: any) {
    showToast(err.message || 'Gagal menutup tiket kendala.', true);
  } finally {
    submittingClose.value = false;
  }
}

function openReopenModal() {
  modalError.value = null;
  reopenReason.value = '';
  isReopenModalOpen.value = true;
}

async function submitReopen() {
  if (!selectedTicket.value) return;
  if (reopenReason.value.trim().length < 10) {
    setModalValidationError('Alasan pengembalian tiket wajib diisi minimal 10 karakter.');
    return;
  }

  submittingReopen.value = true;
  try {
    await apiClient(`/blockers/${selectedTicket.value.id}/reopen`, {
      method: 'POST',
      body: JSON.stringify({
        reopenReason: reopenReason.value.trim(),
      }),
    });
    modalError.value = null;
    isReopenModalOpen.value = false;
    await loadBlockers();
    showToast(`Tiket dikembalikan ke penanggung jawab dengan status ${getBlockerStatusLabel('ACKNOWLEDGED')}.`);
  } catch (err: any) {
    setModalValidationError(err.message || 'Gagal mengembalikan tiket.');
  } finally {
    submittingReopen.value = false;
  }
}

function openSupportAcceptForm(supportId: string) {
  rejectingSupportId.value = supportId;
  supportResponseMode.value = 'ACCEPT_AS_SUPPORT';
  supportRejectReasonMap.value[supportId] = '';
}

function openSupportRejectForm(supportId: string) {
  rejectingSupportId.value = supportId;
  supportResponseMode.value = 'REJECT_SUPPORT';
  supportRejectReasonMap.value[supportId] = '';
}

function cancelSupportRejectForm() {
  rejectingSupportId.value = null;
}

async function handleSupportDecision(
  ticketId: string,
  supportId: string,
  decision: 'RESOLVE_AND_CLOSE' | 'ACCEPT_AS_SUPPORT' | 'REJECT_SUPPORT',
) {
  const reason = (supportRejectReasonMap.value[supportId] || '').trim();
  if (decision !== 'RESOLVE_AND_CLOSE' && reason.length < 10) {
    showToast(
      decision === 'ACCEPT_AS_SUPPORT'
        ? 'Catatan progres dan sisa kendala yang masih terjadi wajib diisi minimal 10 karakter.'
        : 'Penjelasan kendala yang masih terjadi wajib diisi minimal 10 karakter.',
      true,
    );
    return;
  }

  respondingSupportId.value = supportId;
  try {
    await apiClient(`/blockers/${ticketId}/support/${supportId}/respond`, {
      method: 'POST',
      body: JSON.stringify({
        decision,
        ...(decision !== 'RESOLVE_AND_CLOSE' ? { reason } : {}),
      }),
    });
    if (rejectingSupportId.value === supportId) {
      rejectingSupportId.value = null;
    }
    await loadBlockers();
    if (decision === 'RESOLVE_AND_CLOSE') {
      showToast(`Bantuan dikonfirmasi menyelesaikan kendala. Tiket berstatus ${getBlockerStatusLabel('CLOSED')}.`);
    } else if (decision === 'ACCEPT_AS_SUPPORT') {
      showToast('Bantuan diterima (membantu sebagian). Tiket tetap dilanjutkan penanggung jawab.');
    } else {
      showToast('Catatan bahwa kendala masih berlanjut telah disimpan dan diberitahukan ke penanggung jawab.');
    }
  } catch (err: any) {
    showToast(err.message || 'Gagal merespons kontribusi bantuan.', true);
  } finally {
    respondingSupportId.value = null;
  }
}

function toggleQueueEditImpact(code: string) {
  queueEditImpacts.value = toggleImpactSelection(queueEditImpacts.value, code, 3);
}

async function openQueueEditModal() {
  if (!selectedTicket.value) return;
  modalError.value = null;
  const parsed = parseTicketContent(selectedTicket.value.description);
  queueEditTitle.value = parsed.title === '-' ? '' : parsed.title;
  queueEditType.value = selectedTicket.value.type || 'TECHNICAL';
  const parsedImpacts = getTicketImpactsList(selectedTicket.value).map((i) => i.value);
  queueEditImpacts.value = parsedImpacts.length > 0 ? parsedImpacts.slice(0, 3) : ['TASK'];
  queueEditWaitingForFunction.value = selectedTicket.value.waitingForFunction || '';
  queueEditSeverity.value = selectedTicket.value.severity || 'HIGH';
  queueEditSlaClockMode.value =
    selectedTicket.value.severity === 'CRITICAL' &&
    selectedTicket.value.slaClockMode === 'EMERGENCY_24_7'
      ? 'EMERGENCY_24_7'
      : 'BUSINESS_HOURS';
  queueEditDescription.value = parsed.body || (parsed.title === '-' ? '' : parsed.title);
  queueEditExpectedHelp.value = parsed.expectedHelp || '';
  queueEditLinkedCommitmentId.value = selectedTicket.value.linkedCommitmentId || '';
  queueEditOwnerNeededType.value =
    selectedTicket.value.ownerNeededType === 'PROJECT_AUTHORITY'
      ? 'PROJECT_AUTHORITY'
      : 'ORGANIZATIONAL_AUTHORITY';
  queueEditProjectCode.value = selectedTicket.value.projectCodeReference || '';
  queueEditAssignedOwnerId.value = selectedTicket.value.assignedOwnerId || selectedTicket.value.assignedOwner?.id || '';
  isQueueEditModalOpen.value = true;

  // Muat daftar komitmen hari ini, proyek aktif, dan calon PIC bila belum tersedia
  try {
    const todayRes = await apiClient<{ record?: { commitments?: Array<{ id: string; title: string }> } }>('/daily/today');
    if (Array.isArray(todayRes.data?.record?.commitments)) {
      queueEditCommitments.value = todayRes.data.record.commitments;
    }
  } catch {
    // Abaikan jika gagal memuat komitmen hari ini
  }
  if (queueEditProjects.value.length === 0) {
    try {
      const projRes = await apiClient<{ data?: Array<{ projectCode?: string; projectName?: string }> } | Array<{ projectCode?: string; projectName?: string }>>('/v1/organization/project-authorities');
      const rawList = Array.isArray(projRes.data)
        ? projRes.data
        : Array.isArray((projRes.data as any)?.data)
          ? (projRes.data as any).data
          : [];
      const seen = new Set<string>();
      const list: Array<{ code: string; name: string }> = [];
      for (const pa of rawList) {
        if (pa?.projectCode && !seen.has(pa.projectCode)) {
          seen.add(pa.projectCode);
          list.push({ code: pa.projectCode, name: pa.projectName || pa.projectCode });
        }
      }
      queueEditProjects.value = list;
    } catch {
      // Abaikan jika gagal memuat daftar proyek
    }
  }
  if (transferCandidates.value.length === 0) {
    try {
      const usersRes = await apiClient<TransferCandidateUser[]>('/v1/organization/users');
      if (Array.isArray(usersRes.data)) {
        transferCandidates.value = usersRes.data;
      }
    } catch {
      // Abaikan jika gagal memuat daftar pengguna
    }
  }
  await loadQueueEditRoutingPreview();
}

async function submitQueueEdit() {
  if (!selectedTicket.value) return;
  if (queueEditTitle.value.trim().length < 10) {
    setModalValidationError('Judul kendala wajib diisi minimal 10 karakter.');
    return;
  }
  if (queueEditImpacts.value.length < 1 || queueEditImpacts.value.length > 3) {
    setModalValidationError('Pilih minimal 1 dan maksimal 3 dampak kendala.');
    return;
  }
  const effectiveAuthority = canEditQueueRouting.value
    ? queueEditOwnerNeededType.value
    : selectedTicket.value.ownerNeededType;
  if (
    canEditQueueRouting.value &&
    queueEditOwnerNeededType.value === 'PROJECT_AUTHORITY' &&
    !queueEditProjectCode.value.trim()
  ) {
    setModalValidationError('Untuk Jalur Kewenangan Proyek, wajib memilih Proyek Terdaftar.');
    return;
  }
  if (
    queueEditType.value === 'CROSS_TEAM' &&
    effectiveAuthority !== 'PROJECT_AUTHORITY' &&
    !queueEditWaitingForFunction.value
  ) {
    setModalValidationError('Silakan pilih divisi yang sedang ditunggu untuk kategori Menunggu Tim / Rekan Lain.');
    return;
  }
  if (queueEditDescription.value.trim().length < 20) {
    setModalValidationError('Deskripsi kendala wajib diisi minimal 20 karakter.');
    return;
  }

  submittingQueueEdit.value = true;
  try {
    await apiClient(`/blockers/${selectedTicket.value.id}/update`, {
      method: 'POST',
      body: JSON.stringify({
        type: queueEditType.value,
        severity: queueEditSeverity.value,
        ...(queueEditSeverity.value === 'CRITICAL' ? { slaClockMode: queueEditSlaClockMode.value } : {}),
        impact: queueEditImpacts.value[0],
        impacts: [...queueEditImpacts.value],
        ...(queueEditType.value === 'CROSS_TEAM' && queueEditWaitingForFunction.value
          ? { waitingForFunction: queueEditWaitingForFunction.value }
          : {}),
        linkedCommitmentId: queueEditLinkedCommitmentId.value || null,
        ...(canEditQueueRouting.value
          ? {
              ownerNeededType: queueEditOwnerNeededType.value,
              projectCodeReference:
                queueEditOwnerNeededType.value === 'PROJECT_AUTHORITY'
                  ? queueEditProjectCode.value.trim()
                  : null,
              assignedOwnerId: queueEditAssignedOwnerId.value || null,
            }
          : {}),
        description: composeBlockerDescription(
          queueEditTitle.value,
          queueEditDescription.value,
          queueEditExpectedHelp.value,
        ),
      }),
    });
    modalError.value = null;
    isQueueEditModalOpen.value = false;
    await loadBlockers();
    showToast('Perubahan tiket disimpan dan dinotifikasikan ke PIC, Lead, serta Head terkait.');
  } catch (err: any) {
    setModalValidationError(err.message || 'Gagal memperbarui tiket kendala.');
  } finally {
    submittingQueueEdit.value = false;
  }
}

function openQueueDeleteModal() {
  if (!selectedTicket.value) return;
  modalError.value = null;
  queueDeleteReasonCategory.value = '';
  queueDeleteReason.value = '';
  isQueueDeleteModalOpen.value = true;
}

async function submitQueueDelete() {
  if (!selectedTicket.value) return;
  if (!queueDeleteReasonCategory.value) {
    setModalValidationError('Kategori alasan penghapusan wajib dipilih.');
    return;
  }
  const trimmedReason = queueDeleteReason.value.trim();
  if (queueDeleteReasonCategory.value === 'OTHER' && trimmedReason.length < 10) {
    setModalValidationError(
      'Detail alasan penghapusan wajib diisi minimal 10 karakter untuk kategori Alasan Lainnya.',
    );
    return;
  }

  submittingQueueDelete.value = true;
  try {
    await apiClient(`/blockers/${selectedTicket.value.id}/delete`, {
      method: 'POST',
      body: JSON.stringify({
        reasonCategory: queueDeleteReasonCategory.value,
        ...(queueDeleteReasonCategory.value === 'OTHER' ? { reason: trimmedReason } : {}),
      }),
    });
    modalError.value = null;
    isQueueDeleteModalOpen.value = false;
    selectedTicket.value = null;
    await loadBlockers();
    showToast('Tiket kendala dihapus dan pemberitahuan dikirim ke PIC, Lead, serta Head terkait.');
  } catch (err: any) {
    setModalValidationError(err.message || 'Gagal menghapus tiket kendala.');
  } finally {
    submittingQueueDelete.value = false;
  }
}

function formatRelativeTime(dateStr: string) {
  return formatTimeWib(dateStr);
}

function isSlaBreached(targetStr?: string) {
  if (!targetStr) return false;
  return new Date() > new Date(targetStr);
}

function isTicketSlaBreached(ticket: BlockerTicketItem): boolean {
  if (!isActiveTicket(ticket.status) || ticket.status === 'PAUSED' || ticket.isPaused) {
    return false;
  }
  if (ticket.slaMetrics) return ticket.slaMetrics.isBreached;
  return isSlaBreached(ticket.targetResolutionAt);
}

async function handlePausedSuccess() {
  isPauseModalOpen.value = false;
  await loadBlockers();
  showToast('Tiket kendala dijeda sementara dan jam SLA dibekukan.');
}

async function handleResumeTicket() {
  if (!selectedTicket.value || resumingTicket.value) return;
  resumingTicket.value = true;
  try {
    await apiClient(`/blockers/${selectedTicket.value.id}/resume`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    await loadBlockers();
    showToast('Penanganan kendala dilanjutkan dan batas waktu SLA otomatis disesuaikan.');
  } catch (err: any) {
    showToast(err.message || 'Gagal melanjutkan penanganan kendala.', true);
  } finally {
    resumingTicket.value = false;
  }
}

async function openTransferPicModal() {
  if (!selectedTicket.value) return;
  modalError.value = null;
  transferTargetUserId.value = '';
  transferReason.value = '';
  isTransferPicModalOpen.value = true;
  if (transferCandidates.value.length === 0) {
    loadingTransferCandidates.value = true;
    try {
      const res = await apiClient<TransferCandidateUser[]>('/v1/organization/users');
      transferCandidates.value = res.data || [];
    } catch (err: any) {
      setModalValidationError(err?.message || 'Gagal memuat daftar kandidat PIC.');
    } finally {
      loadingTransferCandidates.value = false;
    }
  }
}

async function submitTransferPic() {
  if (!selectedTicket.value) return;
  modalError.value = null;
  if (!transferTargetUserId.value) {
    setModalValidationError('Pilih calon PIC baru terlebih dahulu.');
    return;
  }
  if (transferReason.value.trim().length < 10) {
    setModalValidationError('Alasan pengalihan PIC wajib diisi minimal 10 karakter.');
    return;
  }
  submittingTransferPic.value = true;
  try {
    const res = await apiClient<{ message?: string }>(
      `/blockers/${selectedTicket.value.id}/transfer-pic`,
      {
        method: 'POST',
        body: JSON.stringify({
          targetUserId: transferTargetUserId.value,
          reason: transferReason.value.trim(),
        }),
      },
    );
    isTransferPicModalOpen.value = false;
    await loadBlockers();
    showToast(res?.data?.message || 'Permintaan pengalihan PIC berhasil diproses.');
  } catch (err: any) {
    setModalValidationError(err?.message || 'Gagal memproses pengalihan PIC.');
  } finally {
    submittingTransferPic.value = false;
  }
}

async function handleAcceptPicTransfer() {
  if (!selectedTicket.value?.pendingPicTransfer) return;
  submittingTransferDecision.value = true;
  try {
    const res = await apiClient<{ message?: string }>(
      `/blockers/${selectedTicket.value.id}/transfer-pic/${selectedTicket.value.pendingPicTransfer.requestId}/respond`,
      {
        method: 'POST',
        body: JSON.stringify({ decision: 'ACCEPT' }),
      },
    );
    await loadBlockers();
    showToast(res?.data?.message || 'Pengalihan PIC berhasil disetujui.');
  } catch (err: any) {
    showToast(err?.message || 'Gagal menyetujui pengalihan PIC.', true);
  } finally {
    submittingTransferDecision.value = false;
  }
}

function openRejectPicTransferModal() {
  modalError.value = null;
  rejectTransferNote.value = '';
  isRejectTransferModalOpen.value = true;
}

async function submitRejectPicTransfer() {
  if (!selectedTicket.value?.pendingPicTransfer) return;
  modalError.value = null;
  if (rejectTransferNote.value.trim().length < 10) {
    setModalValidationError('Alasan penolakan pengalihan PIC wajib diisi minimal 10 karakter.');
    return;
  }
  submittingTransferDecision.value = true;
  try {
    const res = await apiClient<{ message?: string }>(
      `/blockers/${selectedTicket.value.id}/transfer-pic/${selectedTicket.value.pendingPicTransfer.requestId}/respond`,
      {
        method: 'POST',
        body: JSON.stringify({
          decision: 'REJECT',
          note: rejectTransferNote.value.trim(),
        }),
      },
    );
    isRejectTransferModalOpen.value = false;
    await loadBlockers();
    showToast(res?.data?.message || 'Usulan pengalihan PIC ditolak.');
  } catch (err: any) {
    setModalValidationError(err?.message || 'Gagal menolak pengalihan PIC.');
  } finally {
    submittingTransferDecision.value = false;
  }
}

async function selectTicketById(ticketId: string) {
  const existing = filteredBlockers.value.find((b) => b.id === ticketId);
  if (existing) {
    await selectTicket(existing, true);
    void scrollLeftCardIntoView(existing.id);
    showToast(`Menampilkan detail tiket: "${parseTicketContent(existing.description).title}"`);
    return;
  }
  const inAll = blockers.value.find((b) => b.id === ticketId);
  if (inAll) {
    typeFilter.value = 'ALL';
    projectFilter.value = 'ALL';
    await nextTick();
    await selectTicket(inAll, true);
    void scrollLeftCardIntoView(inAll.id);
    showToast(`Menampilkan detail tiket: "${parseTicketContent(inAll.description).title}"`);
    return;
  }
  statusFilter.value = 'ALL';
  mineFilter.value = 'ALL';
  typeFilter.value = 'ALL';
  projectFilter.value = 'ALL';
  await loadBlockers();
  const afterReload = blockers.value.find((b) => b.id === ticketId);
  if (afterReload) {
    await selectTicket(afterReload, true);
    void scrollLeftCardIntoView(afterReload.id);
    showToast(`Menampilkan detail tiket: "${parseTicketContent(afterReload.description).title}"`);
  } else {
    showToast('Tiket terkait berada di luar cakupan antrean Anda saat ini.');
  }
}

const {
  blockerTypeGroups: BLOCKER_TYPE_GROUPS,
  blockerImpactOptions: BLOCKER_IMPACT_OPTIONS,
  loadBlockerTaxonomy,
} = useBlockerTaxonomy();

onMounted(() => {
  void loadBlockerTaxonomy();
  loadBlockers();
});
</script>

<template>
  <div class="queue-layout">
    <!-- Topbar Navigation -->
    <TopBar breadcrumb="Management / Antrean Eskalasi Blocker" />

    <!-- Toasts -->
    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = null"
      @clear-error="errorMessage = null"
    />

    <main class="main-content">
      <!-- Page Heading & Metric Summary Cards -->
      <div class="page-heading">
        <div>
          <span class="eyebrow">Manajemen Kendala, Eskalasi &amp; Dukungan Lintas Fungsi</span>
          <h1>Antrean Eskalasi Blocker</h1>
          <p class="subtitle">
            Pantau seluruh kendala aktif, terima dan tangani tiket masuk, salurkan bantuan tim, serta catat solusi atau keputusan risiko sebelum melewati batas waktu penanganan.
          </p>
        </div>
      </div>

      <!-- Top 3 Exception Metric Cards -->
      <div class="metrics-grid">
        <div class="metric-card alert-rose">
          <div class="metric-top">
            <span class="metric-label">Kritis Belum Selesai</span>
            <ShieldAlert :size="20" class="metric-icon" />
          </div>
          <div class="metric-value">{{ criticalCount }}</div>
          <div class="metric-sub">Tiket skala Critical aktif membutuhkan mitigasi darurat</div>
        </div>

        <div class="metric-card alert-amber">
          <div class="metric-top">
            <span class="metric-label">Menunggu Respons</span>
            <Clock :size="20" class="metric-icon" />
          </div>
          <div class="metric-value">{{ pendingAckCount }}</div>
          <div class="metric-sub">Tiket berstatus Menunggu Respons belum ditindaklanjuti oleh PIC terkait</div>
        </div>

        <div class="metric-card alert-blue">
          <div class="metric-top">
            <span class="metric-label">Total Kendala Aktif</span>
            <AlertTriangle :size="20" class="metric-icon" />
          </div>
          <div class="metric-value">{{ totalActiveCount }}</div>
          <div class="metric-sub">Tiket aktif yang masih berjalan (Menunggu Respons &amp; Sedang Ditangani)</div>
        </div>
      </div>

      <!-- Filter Toolbar -->
      <div ref="toolbarRef" class="toolbar">
        <div class="filter-group">
          <label for="status-filter">Status:</label>
          <select id="status-filter" v-model="statusFilter" data-testid="status-filter-select" @change="loadBlockers">
            <option value="ALL">Semua Status</option>
            <option
              v-for="statusOpt in BLOCKER_STATUS_FILTER_OPTIONS"
              :key="statusOpt.value"
              :value="statusOpt.value"
            >
              {{ statusOpt.label }}
            </option>
          </select>
        </div>

        <div class="filter-group">
          <label for="mine-filter">Kepemilikan:</label>
          <select id="mine-filter" v-model="mineFilter" data-testid="mine-filter-select" @change="loadBlockers">
            <option value="ALL">Semua Tiket</option>
            <option value="assigned">Ditugaskan ke Saya</option>
            <option value="raised">Dilaporkan oleh Saya</option>
            <option value="invited">Diminta Membantu</option>
          </select>
        </div>

        <div class="filter-group">
          <label for="type-filter">Kategori:</label>
          <select id="type-filter" v-model="typeFilter" data-testid="type-filter-select">
            <option value="ALL">Semua Kategori</option>
            <optgroup
              v-for="group in BLOCKER_TYPE_GROUPS"
              :key="group.groupLabel"
              :label="group.groupLabel"
            >
              <option v-for="opt in group.options" :key="opt.value" :value="opt.value">
                {{ opt.name }}
              </option>
            </optgroup>
          </select>
        </div>

        <div class="filter-group">
          <label for="project-filter">Proyek:</label>
          <select id="project-filter" v-model="projectFilter" data-testid="project-filter-select">
            <option value="ALL">Semua Proyek</option>
            <option v-for="code in projectFilterOptions" :key="code" :value="code">
              {{ code }}
            </option>
            <option value="NONE">Non-Proyek / Operasional</option>
          </select>
        </div>

        <div class="toolbar-spacer"></div>

        <AccessLink to="/raise-blockers" class="btn-create">
          <Plus :size="16" />
          <span>Laporkan Blocker Baru</span>
        </AccessLink>
      </div>

      <!-- Main Queue 2-Column Split -->
      <div class="queue-split">
        <!-- Kolom Kiri: Daftar Tiket -->
        <div ref="listSectionRef" class="ticket-list-col" data-testid="ticket-list-panel">
          <div v-if="loading" class="empty-state">
            <span>Memuat antrean kendala...</span>
          </div>
          <div v-else-if="filteredBlockers.length === 0" class="empty-state">
            <CheckCircle2 :size="32" class="empty-icon" />
            <p>Tidak ada tiket kendala yang cocok dengan filter saat ini.</p>
            <button
              v-if="projectFilter !== 'ALL' || typeFilter !== 'ALL'"
              type="button"
              class="btn-reset-queue-filter"
              data-testid="reset-queue-filter-btn"
              @click="projectFilter = 'ALL'; typeFilter = 'ALL'"
            >
              Tampilkan Semua Tiket
            </button>
          </div>

          <div
            v-for="ticket in filteredBlockers"
            :key="ticket.id"
            class="ticket-card"
            :class="{
              selected: selectedTicket?.id === ticket.id,
              'sla-breached': isTicketSlaBreached(ticket),
              'is-paused-card': ticket.status === 'PAUSED'
            }"
            :data-testid="`ticket-card-${ticket.id}`"
            @click="selectTicket(ticket)"
          >
            <!-- Baris 1: Severity, Kategori, Status & Batas Waktu Indicator -->
            <div class="ticket-row-1">
              <div class="badge-cluster">
                <span class="sev-badge" :class="ticket.severity.toLowerCase()">{{ ticket.severity }}</span>
                <span v-if="ticket.projectCodeReference" class="proj-pill">{{ ticket.projectCodeReference }}</span>
                <span
                  v-if="ticket.isViewerInvitedHelper && isActiveTicket(ticket.status)"
                  class="invited-helper-badge"
                  data-testid="card-invited-helper-badge"
                >
                  Diminta Membantu
                </span>
              </div>
              <div class="status-wrap">
                <span
                  v-if="ticket.status === 'PAUSED' && ticket.slaMetrics?.isPauseOverdue"
                  class="sla-pause-overdue-badge"
                >
                  ESTIMASI JEDA LEWAT
                </span>
                <span
                  v-else-if="isTicketSlaBreached(ticket)"
                  class="sla-breach-badge"
                >
                  LEWAT BATAS WAKTU
                </span>
                <span class="status-badge" :class="ticket.status.toLowerCase()">
                  {{ getBlockerStatusLabel(ticket.status) }}
                </span>
              </div>
            </div>

            <!-- Baris 2: Judul & Ringkasan Kendala -->
            <div class="ticket-row-2">
              <div class="ticket-list-title">{{ parseTicketContent(ticket.description).title }}</div>
              <p v-if="parseTicketContent(ticket.description).body" class="ticket-desc">
                {{ parseTicketContent(ticket.description).body }}
              </p>
            </div>

            <!-- Baris 3: Pelapor, PIC & Support Counter -->
            <div class="ticket-row-3">
              <div class="ticket-meta">
                <span class="meta-item"><User :size="13" /> {{ ticket.raisedBy.fullName }}</span>
                <span class="meta-sep">·</span>
                <span class="meta-time wp-datetime">{{ formatRelativeTime(ticket.raisedAt) }}</span>
              </div>
              <div class="ticket-side-info">
                <span
                  v-if="ticket.assignedOwner"
                  class="owner-badge"
                  :class="{ 'is-mine': isAssignedToMe(ticket) }"
                  data-testid="card-owner-badge"
                >
                  {{ isAssignedToMe(ticket) ? 'Tugas Anda' : `PIC: ${ticket.assignedOwner.fullName}` }}
                </span>
                <ChevronRight :size="16" class="arrow-icon" />
              </div>
            </div>
          </div>
        </div>

        <!-- Kolom Kanan: Detail & Aksi Tiket Terpilih -->
        <div ref="detailSectionRef" class="ticket-detail-col" data-testid="ticket-detail-panel">
          <div v-if="!selectedTicket" class="detail-empty" data-testid="detail-empty-state">
            <p>
              {{
                filteredBlockers.length === 0
                  ? 'Tidak ada tiket kendala yang cocok dengan penyaring yang dipilih.'
                  : 'Pilih tiket kendala di kolom sebelah kiri untuk melihat detail dan tindakan.'
              }}
            </p>
          </div>

          <div v-else class="detail-card">
            <!-- Navigasi Balik ke Daftar (Khusus Tablet / Smartphone) -->
            <div class="detail-mobile-nav">
              <button
                type="button"
                class="btn-back-to-list"
                data-testid="btn-back-to-list"
                @click="scrollBackToTicketList"
              >
                <ArrowUp :size="14" />
                <span>Kembali ke Daftar</span>
              </button>
            </div>

            <!-- Header Detail -->
            <div class="detail-head">
              <div>
                <span class="ticket-id">Tiket #{{ selectedTicket.id.substring(0, 8) }}</span>
                <div class="detail-badges">
                  <span class="sev-badge" :class="selectedTicket.severity.toLowerCase()">{{ selectedTicket.severity }}</span>
                  <span v-if="selectedTicket.projectCodeReference" class="proj-pill">{{ selectedTicket.projectCodeReference }}</span>
                  <span class="status-badge" :class="selectedTicket.status.toLowerCase()">
                    {{ getBlockerStatusLabel(selectedTicket.status) }}
                  </span>
                </div>
              </div>

              <!-- Action Buttons -->
              <div class="detail-actions">
                <button
                  v-if="selectedTicket.status === 'OPEN' && isSelectedTicketAssignedOwner"
                  type="button"
                  class="btn-action ack"
                  :disabled="acknowledging"
                  @click="handleAcknowledge(selectedTicket.id)"
                >
                  <CheckSquare :size="15" />
                  <span>{{ acknowledging ? 'Memproses...' : 'Terima & Tangani' }}</span>
                </button>

                <button
                  v-if="canProvideSupportOnSelectedTicket"
                  type="button"
                  class="btn-action support"
                  @click="openSupportModal"
                >
                  <HeartHandshake :size="15" />
                  <span>Beri Bantuan</span>
                </button>

                <button
                  v-if="isHandlingTicket(selectedTicket.status) && isSelectedTicketAssignedOwner"
                  type="button"
                  class="btn-action accept-risk"
                  @click="openAcceptRiskModal"
                >
                  <ShieldAlert :size="15" />
                  <span>Lanjut dengan Mitigasi</span>
                </button>

                <button
                  v-if="isHandlingTicket(selectedTicket.status) && isSelectedTicketAssignedOwner"
                  type="button"
                  class="btn-action resolve"
                  @click="openResolveModal"
                >
                  <Check :size="15" />
                  <span>Selesaikan</span>
                </button>

                <button
                  v-if="
                    (selectedTicket.status === 'OPEN' ||
                      selectedTicket.status === 'ACKNOWLEDGED' ||
                      selectedTicket.status === 'IN_PROGRESS') &&
                    canPauseOrResumeSelectedTicket
                  "
                  type="button"
                  class="btn-action pause"
                  data-testid="btn-pause-ticket"
                  @click="isPauseModalOpen = true"
                >
                  <PauseCircle :size="15" />
                  <span>Jeda Tiket</span>
                </button>

                <button
                  v-if="selectedTicket.status === 'PAUSED' && canPauseOrResumeSelectedTicket"
                  type="button"
                  class="btn-action resume"
                  data-testid="btn-resume-ticket"
                  :disabled="resumingTicket"
                  @click="handleResumeTicket"
                >
                  <PlayCircle :size="15" />
                  <span>{{ resumingTicket ? 'Melanjutkan...' : 'Lanjutkan Penanganan' }}</span>
                </button>

                <button
                  v-if="canChangeSlaModeSelectedTicket"
                  type="button"
                  class="btn-action sla-mode"
                  data-testid="btn-change-sla-mode"
                  @click="openSlaModeModal"
                >
                  <Clock :size="15" />
                  <span>Ubah Mode Waktu</span>
                </button>

                <button
                  v-if="
                    selectedTicket.viewerCanInitiatePicTransfer &&
                    !selectedTicket.pendingPicTransfer
                  "
                  type="button"
                  class="btn-action edit"
                  data-testid="btn-transfer-pic"
                  @click="openTransferPicModal"
                >
                  <UserCog :size="15" />
                  <span>Alihkan PIC</span>
                </button>

                <button
                  v-if="selectedTicket.viewerCanInviteHelpers"
                  type="button"
                  class="btn-action invite-helper"
                  data-testid="btn-invite-helpers"
                  @click="openInviteHelpersModal"
                >
                  <UserPlus :size="15" />
                  <span>Undang Rekan Bantu ({{ selectedTicket.invitedHelpers?.length || 0 }}/3)</span>
                </button>

                <button
                  type="button"
                  class="btn-action copy-link"
                  data-testid="btn-copy-ticket-link"
                  @click="copySelectedTicketLink(selectedTicket.id)"
                >
                  <Link2 :size="15" />
                  <span>Salin Tautan Tiket</span>
                </button>

                <button
                  v-if="
                    isSelectedTicketReporter &&
                    isActiveTicket(selectedTicket.status)
                  "
                  type="button"
                  class="btn-action edit"
                  data-testid="queue-edit-ticket"
                  @click="openQueueEditModal"
                >
                  <Pencil :size="15" />
                  <span>Edit Tiket</span>
                </button>

                <button
                  v-if="
                    isSelectedTicketReporter &&
                    isActiveTicket(selectedTicket.status)
                  "
                  type="button"
                  class="btn-action delete"
                  data-testid="queue-delete-ticket"
                  @click="openQueueDeleteModal"
                >
                  <Trash2 :size="15" />
                  <span>Hapus Tiket</span>
                </button>

                <button
                  v-if="
                    (selectedTicket.status === 'RESOLVED' ||
                      selectedTicket.status === 'ACCEPTED_RISK') &&
                    isSelectedTicketReporter
                  "
                  type="button"
                  class="btn-action reopen"
                  @click="openReopenModal"
                >
                  <RotateCcw :size="15" />
                  <span>Kembalikan Tiket</span>
                </button>

                <button
                  v-if="
                    (selectedTicket.status === 'RESOLVED' ||
                      selectedTicket.status === 'ACCEPTED_RISK') &&
                    isSelectedTicketReporter
                  "
                  type="button"
                  class="btn-action close"
                  data-testid="queue-close-ticket-btn"
                  :disabled="submittingClose"
                  @click="openCloseConfirmModal()"
                >
                  <CheckCircle2 :size="15" />
                  <span>{{ submittingClose ? 'Menutup...' : 'Tutup Tiket' }}</span>
                </button>
              </div>
            </div>

            <!-- Body Detail -->
            <div class="detail-body">
              <div
                v-if="selectedTicket.pendingPicTransfer"
                class="pending-pic-transfer-banner"
                data-testid="pending-pic-transfer-banner"
              >
                <div class="pic-transfer-banner-copy">
                  <div class="pic-transfer-banner-title">
                    Menunggu Persetujuan Pengalihan PIC ke {{ selectedTicket.pendingPicTransfer.targetUserName }}
                  </div>
                  <div class="pic-transfer-meta-list">
                    <div class="pic-transfer-meta-row">
                      <span class="pic-transfer-meta-label">Diajukan oleh:</span>
                      <span class="pic-transfer-meta-value">{{ selectedTicket.pendingPicTransfer.requestedByName }}</span>
                    </div>
                    <div class="pic-transfer-meta-row">
                      <span class="pic-transfer-meta-label">Alasan:</span>
                      <span class="pic-transfer-meta-value">"{{ selectedTicket.pendingPicTransfer.reason }}"</span>
                    </div>
                  </div>
                  <p class="pic-transfer-banner-note">
                    Selama belum disetujui, PIC saat ini (<strong>{{ selectedTicket.assignedOwner?.fullName || '-' }}</strong>) tetap bertanggung jawab penuh atas tiket dan batas waktunya.
                  </p>
                </div>
                <div
                  v-if="selectedTicket.viewerCanDecidePicTransfer"
                  class="pic-transfer-banner-actions"
                >
                  <button
                    type="button"
                    class="btn-action resolve"
                    :disabled="submittingTransferDecision"
                    data-testid="btn-accept-pic-transfer"
                    @click="handleAcceptPicTransfer"
                  >
                    <Check :size="14" />
                    <span>{{ submittingTransferDecision ? 'Memproses...' : 'Terima Pengalihan' }}</span>
                  </button>
                  <button
                    type="button"
                    class="btn-action delete"
                    :disabled="submittingTransferDecision"
                    data-testid="btn-reject-pic-transfer"
                    @click="openRejectPicTransferModal"
                  >
                    <X :size="14" />
                    <span>Tolak Pengalihan</span>
                  </button>
                </div>
              </div>

              <div class="info-block">
                <label>Fakta &amp; Deskripsi Kendala</label>
                <div class="desc-content">
                  <div class="parsed-title">{{ parsedSelectedTicket.title }}</div>
                  <p v-if="parsedSelectedTicket.body" class="parsed-body">{{ parsedSelectedTicket.body }}</p>
                  <div v-if="parsedSelectedTicket.expectedHelp" class="parsed-expectation">
                    <span class="exp-label">Ekspektasi Bantuan / Tindakan:</span>
                    <span>{{ parsedSelectedTicket.expectedHelp }}</span>
                  </div>
                </div>
              </div>

              <div class="info-grid-2" data-testid="detail-taxonomy-section">
                <div class="info-block">
                  <label>Kategori Kendala</label>
                  <div class="taxonomy-detail-box">
                    <strong class="taxonomy-detail-title">{{ getBlockerTypeInfo(selectedTicket.type).name }}</strong>
                    <p v-if="getBlockerTypeInfo(selectedTicket.type).examples" class="taxonomy-detail-desc">
                      {{ getBlockerTypeInfo(selectedTicket.type).examples }}
                    </p>
                    <p v-if="selectedTicket.waitingForFunction" class="taxonomy-waiting-div">
                      Divisi yang Ditunggu: <strong>{{ getWaitingForFunctionLabel(selectedTicket.waitingForFunction) }}</strong>
                    </p>
                  </div>
                </div>

                <div class="info-block">
                  <label>Dampak Kendala</label>
                  <div class="taxonomy-detail-box">
                    <ul class="taxonomy-detail-impact-list">
                      <li v-for="imp in getTicketImpactsList(selectedTicket)" :key="imp.value">
                        <strong>{{ imp.name }}</strong>
                        <span v-if="imp.meaning"> — {{ imp.meaning }}</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              <div class="info-grid-2">
                <div class="info-block">
                  <label>Pelapor</label>
                  <div class="user-item">
                    <User :size="16" />
                    <div>
                      <strong>{{ selectedTicket.raisedBy.fullName }}</strong>
                      <small>{{ selectedTicket.raisedBy.email }}</small>
                    </div>
                  </div>
                </div>

                <div class="info-block">
                  <label>Penanggung Jawab Awal (PIC)</label>
                  <div class="user-item">
                    <User :size="16" />
                    <div>
                      <div class="pic-name-row">
                        <strong>{{ selectedTicket.assignedOwner ? selectedTicket.assignedOwner.fullName : 'Otomatis Sistem' }}</strong>
                        <span
                          v-if="isAssignedToMe(selectedTicket)"
                          class="owner-badge is-mine"
                          data-testid="detail-owner-badge"
                        >
                          Tugas Anda
                        </span>
                      </div>
                      <small>{{ selectedTicket.assignedOwner ? selectedTicket.assignedOwner.email : 'Sesuai Pemetaan Otoritas' }}</small>
                    </div>
                  </div>
                </div>
              </div>

              <div class="info-grid-2">
                <div class="info-block">
                  <label>Konteks Kewenangan</label>
                  <div class="authority-stack">
                    <strong class="authority-primary">{{ formatAuthorityLabel(selectedTicket.ownerNeededType) }}</strong>
                    <span v-if="selectedTicket.projectCodeReference" class="authority-proj-tag">
                      Proyek: {{ selectedTicket.projectCodeReference }}
                    </span>
                  </div>
                </div>

                <div class="info-block">
                  <label>Target Batas Penanganan</label>
                  <div class="context-val-stack">
                    <div class="context-val">
                      <Clock :size="14" />
                      <span
                        :class="{
                          'wp-datetime': Boolean(
                            selectedTicket.slaMetrics?.effectiveTargetResolutionAt ||
                              selectedTicket.targetResolutionAt,
                          ),
                        }"
                      >
                        {{
                          selectedTicket.slaMetrics?.effectiveTargetResolutionAt ||
                          selectedTicket.targetResolutionAt
                            ? formatDateTimeWib(
                                selectedTicket.slaMetrics?.effectiveTargetResolutionAt ||
                                  selectedTicket.targetResolutionAt!,
                              )
                            : 'Tidak ditentukan'
                        }}
                      </span>
                    </div>
                    <small v-if="selectedTicket.slaMetrics" class="sla-inline-meta" data-testid="sla-inline-meta">
                      Waktu aktif: <strong>{{ selectedTicket.slaMetrics.activeElapsedHours }} jam</strong>
                      <template
                        v-if="
                          selectedTicket.slaMetrics.totalPausedSeconds > 0 ||
                          selectedTicket.status === 'PAUSED'
                        "
                      >
                        · Total jeda:
                        <strong>{{ formatPauseDurationLabel(selectedTicket.slaMetrics.totalPausedSeconds) }}</strong>
                        <span class="sla-adjusted-note">(batas waktu disesuaikan)</span>
                      </template>
                    </small>
                    <div class="sla-mode-badges-row">
                      <span
                        v-if="
                          (selectedTicket.slaMetrics?.slaClockMode || selectedTicket.slaClockMode) ===
                          'EMERGENCY_24_7'
                        "
                        class="sla-mode-chip emergency"
                        data-testid="sla-mode-badge-emergency"
                      >
                        Darurat 24/7 (Non-Stop)
                      </span>
                      <span
                        v-else
                        class="sla-mode-chip business"
                        data-testid="sla-mode-badge-business"
                      >
                        Jam Kerja ({{ selectedTicket.slaMetrics?.operatingHoursLabel || '09:00–17:00 WIB' }})
                      </span>
                      <span
                        v-if="selectedTicket.slaMetrics?.isOutsideOperatingHours && !selectedTicket.slaMetrics?.isPaused"
                        class="sla-mode-chip offhours"
                        data-testid="sla-mode-offhours-badge"
                      >
                        Jeda Luar Jam Kantor
                      </span>
                      <span
                        v-if="(selectedTicket.autoEscalationLevel || 0) > 0"
                        class="sla-mode-chip escalated"
                      >
                        Eskalasi Otomatis Lv. {{ selectedTicket.autoEscalationLevel }}
                      </span>
                    </div>
                    <small v-if="selectedTicket.slaClockModeNote" class="sla-mode-note">
                      Catatan penyesuaian mode: {{ selectedTicket.slaClockModeNote }}
                    </small>
                  </div>
                </div>
              </div>

              <!-- Rekan Diundang Membantu (khusus Non-Sensitif) -->
              <div
                v-if="
                  !isSensitiveBlockerType(selectedTicket.type) &&
                  (selectedTicket.invitedHelpers?.length || 0) > 0
                "
                class="info-block invited-helpers-detail-block"
                data-testid="detail-invited-helpers-section"
              >
                <label>Rekan Diundang Membantu ({{ selectedTicket.invitedHelpers?.length || 0 }}/3)</label>
                <div class="invited-helpers-pills">
                  <span
                    v-for="helper in selectedTicket.invitedHelpers"
                    :key="helper.userId"
                    class="invited-helper-chip"
                  >
                    <strong>{{ helper.fullName }}</strong>
                    <small v-if="helper.invitedByName"> · diundang {{ helper.invitedByName }}</small>
                  </span>
                </div>
              </div>

              <!-- Banner Status Dijeda Sementara (Kompak 1 Baris, rincian lengkap di Riwayat) -->
              <div
                v-if="selectedTicket.status === 'PAUSED'"
                class="paused-banner"
                data-testid="paused-ticket-banner"
              >
                <div class="paused-banner-head">
                  <div class="paused-banner-title">
                    <PauseCircle :size="16" />
                    <span>
                      <strong>Dijeda Sementara</strong>
                      <template v-if="selectedTicket.pauseCategory">
                        ({{ getBlockerPauseCategoryLabel(selectedTicket.pauseCategory) }})
                      </template>
                      <template v-if="selectedTicket.pauseExpectedResumeAt">
                        · Estimasi lanjut:
                        <strong class="wp-datetime">{{ formatDateTimeWib(selectedTicket.pauseExpectedResumeAt) }}</strong>
                      </template>
                    </span>
                    <span v-if="selectedTicket.slaMetrics?.isPauseOverdue" class="overdue-inline-pill">
                      Melewati Estimasi
                    </span>
                  </div>
                  <span class="paused-cat-chip">Jam SLA Dibekukan</span>
                </div>
              </div>

              <!-- Panel Keterkaitan & Dependensi Antar-Blocker (Pilar 3A) -->
              <BlockerDependencyPanel
                :key="selectedTicket.id"
                :ticket-id="selectedTicket.id"
                :ticket-title="parsedSelectedTicket.title"
                :dependencies="selectedTicket.dependencies || []"
                :dependents="selectedTicket.dependents || []"
                :can-manage="canManageDependencies"
                @updated="loadBlockers"
                @select-ticket="selectTicketById"
              />

              <!-- Banner Menunggu Konfirmasi Pelapor / Ditutup Final -->
              <div
                v-if="
                  selectedTicket.status === 'RESOLVED' ||
                  selectedTicket.status === 'ACCEPTED_RISK'
                "
                class="awaiting-confirm-banner"
              >
                <Clock :size="16" />
                <span>
                  Menunggu verifikasi dan konfirmasi penutupan dari pelapor ({{ selectedTicket.raisedBy.fullName }}).
                </span>
              </div>

              <div v-if="selectedTicket.status === 'CLOSED'" class="closed-banner">
                <CheckCircle2 :size="16" />
                <span>
                  Tiket telah dikonfirmasi selesai dan ditutup permanen oleh pelapor
                  <template v-if="selectedTicket.closedAt">
                    (<span class="wp-datetime">{{ formatDateTimeWib(selectedTicket.closedAt) }}</span>)
                  </template>.
                </span>
              </div>

              <!-- Fallback Hasil Resolusi (hanya jika data lama belum memiliki entri di Riwayat) -->
              <div
                v-if="
                  !hasSelectedTicketTimelineResolution &&
                  selectedTicket.resolutionNote &&
                  (selectedTicket.status === 'RESOLVED' || selectedTicket.status === 'CLOSED')
                "
                class="resolution-box"
              >
                <div class="res-head">
                  <CheckCircle2 :size="18" />
                  <strong>Catatan Solusi / Penyelesaian</strong>
                </div>
                <p>{{ selectedTicket.resolutionNote }}</p>
              </div>

              <!-- Fallback Keputusan Risiko Diterima (hanya jika data lama belum memiliki entri di Riwayat) -->
              <div
                v-if="
                  !hasSelectedTicketTimelineAcceptedRisk &&
                  (selectedTicket.riskAcceptanceJustification ||
                    selectedTicket.riskMitigationPlan) &&
                  (selectedTicket.status === 'ACCEPTED_RISK' || selectedTicket.status === 'CLOSED')
                "
                class="accepted-risk-box"
              >
                <div class="risk-head">
                  <ShieldAlert :size="18" />
                  <strong>Keputusan {{ getBlockerStatusLabel('ACCEPTED_RISK') }}</strong>
                </div>
                <div v-if="selectedTicket.riskAcceptanceJustification" class="risk-field">
                  <span class="risk-field-label">Alasan Lanjut dengan Mitigasi:</span>
                  <p>{{ selectedTicket.riskAcceptanceJustification }}</p>
                </div>
                <div v-if="selectedTicket.riskMitigationPlan" class="risk-field">
                  <span class="risk-field-label">Rencana Mitigasi / Solusi Sementara:</span>
                  <p>{{ selectedTicket.riskMitigationPlan }}</p>
                </div>
              </div>

              <!-- Ticket Activity & Support Contributions Feed -->
              <div class="support-section">
                <div class="sec-head">
                  <Clock :size="18" />
                  <h3>Riwayat Penanganan &amp; Kontribusi ({{ selectedTicketHistory.length }})</h3>
                </div>

                <div v-if="selectedTicketHistory.length === 0" class="no-support">
                  Belum ada riwayat penanganan atau kontribusi bantuan tercatat untuk tiket ini.
                  <template v-if="canProvideSupportOnSelectedTicket">
                    Klik "Beri Bantuan" untuk menyalurkan kontribusi bantuan.
                  </template>
                </div>

                <div v-else class="support-list">
                  <div
                    v-for="entry in selectedTicketHistory"
                    :key="entry.id"
                    class="support-item"
                    :class="`variant-${entry.variant}`"
                    :data-testid="`history-item-${entry.id}`"
                  >
                    <div class="sup-meta">
                      <div class="sup-actor-group">
                        <strong>{{ entry.actorName }}</strong>
                        <span class="sup-type-badge" :class="`variant-${entry.variant}`">
                          {{ entry.badgeLabel }}
                        </span>
                      </div>
                      <span class="sup-time wp-datetime">{{ formatSmartHistoryTimeWib(entry.createdAt) }}</span>
                    </div>
                    <div v-if="entry.primaryLabel" class="sup-action">
                      <strong>{{ entry.primaryLabel }}:</strong> {{ entry.primaryText }}
                    </div>
                    <div v-if="entry.detailLines && entry.detailLines.length > 0" class="sup-detail-lines">
                      <div
                        v-for="(line, idx) in entry.detailLines"
                        :key="idx"
                        class="sup-detail-line"
                      >
                        <strong v-if="line.label">{{ line.label }}:</strong>
                        <span>{{ line.value }}</span>
                      </div>
                    </div>
                    <div v-else class="sup-result">
                      <strong>{{ entry.secondaryLabel }}:</strong> {{ entry.secondaryText }}
                    </div>
                    <div
                      v-if="entry.reporterFeedback"
                      class="sup-feedback"
                      :class="{ 'is-progress': entry.supportStatus === 'ACCEPTED_PROGRESS' }"
                    >
                      <strong>{{ entry.reporterFeedbackLabel || 'Catatan / Kendala yang Masih Terjadi' }}:</strong> {{ entry.reporterFeedback }}
                    </div>
                    <div
                      v-if="
                        isSelectedTicketReporter &&
                        entry.entryType === 'PEER_SUPPORT' &&
                        entry.supportStatus === 'PENDING' &&
                        selectedTicket.status !== 'CLOSED'
                      "
                      class="sup-response-panel"
                      :data-testid="`support-response-panel-${entry.id}`"
                    >
                      <span class="sup-response-prompt">Tanggapan Pelapor terhadap bantuan ini:</span>
                      <div v-if="rejectingSupportId !== entry.id" class="sup-response-actions">
                        <button
                          type="button"
                          class="btn-sup-resolve"
                          :disabled="respondingSupportId === entry.id"
                          @click="handleSupportDecision(selectedTicket.id, entry.id, 'RESOLVE_AND_CLOSE')"
                        >
                          Tutup Tiket
                        </button>
                        <button
                          type="button"
                          class="btn-sup-accept"
                          :disabled="respondingSupportId === entry.id"
                          :data-testid="`queue-support-accept-progress-${entry.id}`"
                          @click="openSupportAcceptForm(entry.id)"
                        >
                          Terima Bantuan (Membantu Sebagian)
                        </button>
                        <button
                          type="button"
                          class="btn-sup-reject"
                          :disabled="respondingSupportId === entry.id"
                          :data-testid="`queue-support-reject-open-${entry.id}`"
                          @click="openSupportRejectForm(entry.id)"
                        >
                          Kembalikan Tiket
                        </button>
                      </div>
                      <div v-else class="inline-sup-reject-form">
                        <textarea
                          v-model="supportRejectReasonMap[entry.id]"
                          rows="2"
                          :placeholder="
                            supportResponseMode === 'ACCEPT_AS_SUPPORT'
                              ? 'Jelaskan bagian yang sudah terbantu dan sisa kendala yang masih perlu dituntaskan (min. 10 karakter)...'
                              : 'Jelaskan kendala yang masih terjadi setelah bantuan ini dicoba (min. 10 karakter)...'
                          "
                        ></textarea>
                        <div class="sup-response-actions">
                          <button
                            v-if="supportResponseMode === 'ACCEPT_AS_SUPPORT'"
                            type="button"
                            class="btn-sup-accept-submit"
                            :disabled="respondingSupportId === entry.id"
                            :data-testid="`queue-support-accept-submit-${entry.id}`"
                            @click="handleSupportDecision(selectedTicket.id, entry.id, 'ACCEPT_AS_SUPPORT')"
                          >
                            {{ respondingSupportId === entry.id ? 'Mengirim...' : 'Kirim Catatan Membantu Sebagian' }}
                          </button>
                          <button
                            v-else
                            type="button"
                            class="btn-sup-reject-submit"
                            :disabled="respondingSupportId === entry.id"
                            :data-testid="`queue-support-reject-submit-${entry.id}`"
                            @click="handleSupportDecision(selectedTicket.id, entry.id, 'REJECT_SUPPORT')"
                          >
                            {{ respondingSupportId === entry.id ? 'Mengirim...' : 'Kirim Catatan Kendala' }}
                          </button>
                          <button
                            type="button"
                            class="btn-sup-cancel"
                            @click="cancelSupportRejectForm"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>

    <!-- Modal Support Contribution -->
    <div v-if="isSupportModalOpen" class="modal-backdrop" @click.self="isSupportModalOpen = false">
      <div class="modal-card">
        <div class="modal-head">
          <h3>
            {{
              isSelectedTicketAssignedOwner
                ? 'Catat Bantuan / Progres Penanganan Bertahap'
                : 'Salurkan Kontribusi Bantuan'
            }}
          </h3>
          <button type="button" class="btn-close" aria-label="Tutup" @click="isSupportModalOpen = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p v-if="isSelectedTicketAssignedOwner" class="modal-hint">
            Gunakan fitur ini untuk mencatat <strong>tindakan bantuan bertahap atau solusi percobaan sementara</strong> tanpa mengklaim kendala sudah selesai sepenuhnya (status tiket tetap <strong>Sedang Ditangani</strong>). Apabila akar kendala utama sudah teratasi 100%, gunakan tombol <strong>Selesaikan</strong>.
          </p>
          <p v-else class="modal-hint">
            Catat <strong>bantuan konkret lintas tim / rekan kerja</strong> untuk membantu mengurai kendala ini. Pelapor akan menerima notifikasi untuk meninjau bantuan Anda dan dapat langsung menutup tiket apabila kendalanya sudah teratasi.
          </p>
          <div class="form-group">
            <label for="supportAction">Aksi Bantuan yang Diberikan <span class="req">*</span></label>
            <input
              id="supportAction"
              v-model="supportAction"
              type="text"
              placeholder="Contoh: Mengirimkan kredensial staging baru via secret manager..."
            />
          </div>
          <div class="form-group">
            <label for="supportResult">Hasil / Progres yang Dicapai <span class="req">*</span></label>
            <textarea
              id="supportResult"
              v-model="supportResult"
              rows="3"
              placeholder="Contoh: Koneksi API sandbox telah terverifikasi normal kembali..."
            ></textarea>
          </div>
          <div v-if="modalError" class="modal-inline-error" role="alert" data-testid="modal-inline-error">
            <AlertCircle :size="15" />
            <span>{{ modalError }}</span>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn-secondary" @click="isSupportModalOpen = false">Batal</button>
          <button
            type="button"
            class="btn-primary"
            :disabled="submittingSupport"
            @click="submitSupportContribution"
          >
            {{ submittingSupport ? 'Menyimpan...' : 'Simpan Kontribusi' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Resolve Blocker -->
    <div v-if="isResolveModalOpen" class="modal-backdrop" @click.self="isResolveModalOpen = false">
      <div class="modal-card">
        <div class="modal-head">
          <h3>Selesaikan Kendala</h3>
          <button type="button" class="btn-close" aria-label="Tutup" @click="isResolveModalOpen = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-hint">
            Gunakan fitur ini apabila akar kendala utama <strong>sudah teratasi sepenuhnya (100% tuntas)</strong>. Status tiket akan beralih ke <strong>Solusi Diberikan</strong> dan menunggu konfirmasi penutupan dari Pelapor (jika baru berupa progres sebagian atau percobaan sementara, gunakan tombol <strong>Beri Bantuan</strong>).
          </p>
          <div class="form-group">
            <div class="label-row">
              <label for="resolutionNote">Catatan Resolusi / Tindakan Perbaikan <span class="req">*</span></label>
              <span class="char-count" :class="{ ok: resolutionNote.trim().length >= 10 }">
                {{ resolutionNote.trim().length }} / 10 karakter min
              </span>
            </div>
            <textarea
              id="resolutionNote"
              v-model="resolutionNote"
              rows="4"
              minlength="10"
              placeholder="Jelaskan langkah konkret penyelesaian masalah ini (min. 10 karakter)..."
            ></textarea>
          </div>
          <div v-if="modalError" class="modal-inline-error" role="alert" data-testid="modal-inline-error">
            <AlertCircle :size="15" />
            <span>{{ modalError }}</span>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn-secondary" @click="isResolveModalOpen = false">Batal</button>
          <button
            type="button"
            class="btn-primary"
            :disabled="submittingResolve"
            @click="submitResolve"
          >
            {{ submittingResolve ? 'Menyimpan...' : 'Kirim Solusi' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Accept Risk -->
    <div v-if="isAcceptRiskModalOpen" class="modal-backdrop" @click.self="isAcceptRiskModalOpen = false">
      <div class="modal-card">
        <div class="modal-head">
          <h3>Tetapkan {{ getBlockerStatusLabel('ACCEPTED_RISK') }}</h3>
          <button type="button" class="btn-close" aria-label="Tutup" @click="isAcceptRiskModalOpen = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-hint">
            Gunakan opsi ini apabila kendala belum dapat dihilangkan dalam waktu dekat (misalnya ketergantungan pihak ketiga/biaya) dan pekerjaan harus tetap berjalan dengan solusi sementara.
          </p>
          <div class="form-group">
            <div class="label-row">
              <label for="riskJustification">Alasan Lanjut dengan Mitigasi <span class="req">*</span></label>
              <span class="char-count" :class="{ ok: riskJustification.trim().length >= 10 }">
                {{ riskJustification.trim().length }} / 10 min
              </span>
            </div>
            <textarea
              id="riskJustification"
              v-model="riskJustification"
              rows="3"
              placeholder="Jelaskan alasan mengapa kendala belum dapat dihilangkan sekarang dan pekerjaan perlu tetap berjalan (min. 10 karakter)..."
            ></textarea>
          </div>
          <div class="form-group">
            <div class="label-row">
              <label for="riskMitigation">Rencana Mitigasi / Solusi Sementara <span class="req">*</span></label>
              <span class="char-count" :class="{ ok: riskMitigation.trim().length >= 10 }">
                {{ riskMitigation.trim().length }} / 10 min
              </span>
            </div>
            <textarea
              id="riskMitigation"
              v-model="riskMitigation"
              rows="3"
              placeholder="Jelaskan langkah pengaman atau solusi sementara bagi pelapor (min. 10 karakter)..."
            ></textarea>
          </div>
          <div v-if="modalError" class="modal-inline-error" role="alert" data-testid="modal-inline-error">
            <AlertCircle :size="15" />
            <span>{{ modalError }}</span>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn-secondary" @click="isAcceptRiskModalOpen = false">Batal</button>
          <button
            type="button"
            class="btn-primary"
            :disabled="submittingAcceptRisk"
            @click="submitAcceptRisk"
          >
            {{ submittingAcceptRisk ? 'Menyimpan...' : 'Simpan & Lanjut dengan Mitigasi' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Reopen Blocker -->
    <div v-if="isReopenModalOpen" class="modal-backdrop" @click.self="isReopenModalOpen = false">
      <div class="modal-card">
        <div class="modal-head">
          <h3>Kembalikan Tiket Kendala</h3>
          <button type="button" class="btn-close" aria-label="Tutup" @click="isReopenModalOpen = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-hint">
            Tiket akan dikembalikan ke status {{ getBlockerStatusLabel('ACKNOWLEDGED') }} agar penanggung jawab menindaklanjuti ulang kendala Anda.
          </p>
          <div class="form-group">
            <div class="label-row">
              <label for="reopenReason">Alasan Solusi / Mitigasi Belum Memadai <span class="req">*</span></label>
              <span class="char-count" :class="{ ok: reopenReason.trim().length >= 10 }">
                {{ reopenReason.trim().length }} / 10 min
              </span>
            </div>
            <textarea
              id="reopenReason"
              v-model="reopenReason"
              rows="3"
              placeholder="Jelaskan bagian yang masih terhambat (min. 10 karakter)..."
            ></textarea>
          </div>
          <div v-if="modalError" class="modal-inline-error" role="alert" data-testid="modal-inline-error">
            <AlertCircle :size="15" />
            <span>{{ modalError }}</span>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn-secondary" @click="isReopenModalOpen = false">Batal</button>
          <button
            type="button"
            class="btn-primary"
            :disabled="submittingReopen"
            @click="submitReopen"
          >
            {{ submittingReopen ? 'Mengembalikan...' : 'Kembalikan ke PIC' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Edit Tiket Aktif (DEC-016) -->
    <div
      v-if="isQueueEditModalOpen && selectedTicket"
      class="modal-backdrop"
      data-testid="queue-edit-blocker-modal"
      @click.self="isQueueEditModalOpen = false"
    >
      <div class="modal-card modal-card-wide">
        <div class="modal-head">
          <h3>Edit Tiket Kendala #{{ selectedTicket.id.substring(0, 8) }}</h3>
          <button type="button" class="btn-close" aria-label="Tutup" @click="isQueueEditModalOpen = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-hint">
            Perubahan tiket akan tercatat di audit trail dan dikirim sebagai notifikasi ke PIC, Lead, serta Head terkait.
          </p>
          <div class="form-group">
            <div class="label-row">
              <label for="queueEditTitle">Judul Kendala <span class="req">*</span></label>
              <span class="char-count" :class="{ ok: queueEditTitle.trim().length >= 10 }">
                {{ queueEditTitle.trim().length }} / 10 min
              </span>
            </div>
            <input id="queueEditTitle" v-model="queueEditTitle" type="text" maxlength="140" />
          </div>
          <div class="form-group">
            <label for="queueEditType">Kategori Kendala <span class="req">*</span></label>
            <select id="queueEditType" v-model="queueEditType">
              <optgroup
                v-for="group in BLOCKER_TYPE_GROUPS"
                :key="group.groupLabel"
                :label="group.groupLabel"
              >
                <option v-for="opt in group.options" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
              </optgroup>
            </select>
          </div>
          <div
            v-if="
              queueEditType === 'CROSS_TEAM' &&
              (canEditQueueRouting ? queueEditOwnerNeededType : selectedTicket.ownerNeededType) !==
                'PROJECT_AUTHORITY'
            "
            class="form-group"
          >
            <label for="queueEditWaitingForFunction">Divisi yang Sedang Ditunggu <span class="req">*</span></label>
            <select id="queueEditWaitingForFunction" v-model="queueEditWaitingForFunction">
              <option value="" disabled>-- Pilih Divisi yang Sedang Ditunggu --</option>
              <option
                v-for="fnOpt in WAITING_FOR_FUNCTION_OPTIONS"
                :key="fnOpt.value"
                :value="fnOpt.value"
              >
                {{ fnOpt.label }}
              </option>
            </select>
          </div>
          <div class="form-group">
            <div class="label-row">
              <label>Dampak Kendala (Pilih 1–3 Dampak) <span class="req">*</span></label>
              <span
                class="char-count"
                :class="{ ok: queueEditImpacts.length >= 1 && queueEditImpacts.length <= 3 }"
              >
                {{ queueEditImpacts.length }} / 3 dipilih
              </span>
            </div>
            <p class="impact-hint-text">Pilih 1 sampai maksimal 3 dampak yang paling terasa.</p>
            <p
              v-if="queueEditImpacts.length === 0"
              class="impact-error-text"
              role="alert"
              data-testid="queue-edit-impact-min-warning"
            >
              Minimal pilih 1 dampak kendala.
            </p>
            <div class="impact-checkbox-grid compact">
              <label
                v-for="opt in BLOCKER_IMPACT_OPTIONS"
                :key="opt.value"
                class="impact-checkbox-card"
                :class="{
                  selected: queueEditImpacts.includes(opt.value),
                  disabled: !queueEditImpacts.includes(opt.value) && queueEditImpacts.length >= 3,
                }"
              >
                <input
                  type="checkbox"
                  :value="opt.value"
                  :checked="queueEditImpacts.includes(opt.value)"
                  :disabled="!queueEditImpacts.includes(opt.value) && queueEditImpacts.length >= 3"
                  :data-testid="`queue-edit-impact-checkbox-${opt.value}`"
                  @change="toggleQueueEditImpact(opt.value)"
                />
                <div class="impact-checkbox-copy">
                  <span class="impact-name">{{ opt.name }}</span>
                  <span class="impact-meaning">{{ opt.meaning }}</span>
                </div>
              </label>
            </div>
          </div>
          <div class="form-group">
            <label for="queueEditSeverity">Tingkat Keparahan <span class="req">*</span></label>
            <select id="queueEditSeverity" v-model="queueEditSeverity">
              <option v-for="opt in BLOCKER_SEVERITY_OPTIONS" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>
          </div>
          <div v-if="queueEditSeverity === 'CRITICAL'" class="form-group">
            <label class="queue-sla-toggle-label">
              <input
                type="checkbox"
                :checked="queueEditSlaClockMode === 'EMERGENCY_24_7'"
                @change="
                  queueEditSlaClockMode = ($event.target as HTMLInputElement).checked
                    ? 'EMERGENCY_24_7'
                    : 'BUSINESS_HOURS'
                "
              />
              <span>Aktifkan Mode Darurat 24/7 (batas waktu berjalan di luar jam kerja)</span>
            </label>
          </div>
          <div class="form-group">
            <div class="label-row">
              <label for="queueEditDesc">Deskripsi Kendala <span class="req">*</span></label>
              <span class="char-count" :class="{ ok: queueEditDescription.trim().length >= 20 }">
                {{ queueEditDescription.trim().length }} / 20 min
              </span>
            </div>
            <textarea id="queueEditDesc" v-model="queueEditDescription" rows="4"></textarea>
          </div>
          <div class="form-group">
            <label for="queueEditExpected">Bantuan Konkret yang Diharapkan</label>
            <input id="queueEditExpected" v-model="queueEditExpectedHelp" type="text" maxlength="200" />
          </div>
          <div class="form-group">
            <label for="queueEditLinkedCommitment">Tautkan ke Komitmen / Tugas Hari Ini <span class="opt">(opsional)</span></label>
            <select
              id="queueEditLinkedCommitment"
              v-model="queueEditLinkedCommitmentId"
              data-testid="queue-edit-linked-commitment-select"
            >
              <option value="">— Tidak tertaut ke komitmen tertentu —</option>
              <option
                v-if="
                  queueEditLinkedCommitmentId &&
                  !queueEditCommitments.some((c) => c.id === queueEditLinkedCommitmentId)
                "
                :value="queueEditLinkedCommitmentId"
              >
                Komitmen tertaut saat ini (#{{ queueEditLinkedCommitmentId.slice(0, 8) }})
              </option>
              <option v-for="c in queueEditCommitments" :key="c.id" :value="c.id">
                {{ c.title }}
              </option>
            </select>
          </div>
          <div class="queue-edit-routing-section" data-testid="queue-edit-routing-section">
            <template v-if="canEditQueueRouting">
              <div class="form-group">
                <label for="queueEditOwnerNeededType">Jalur Kewenangan <span class="req">*</span></label>
                <select
                  id="queueEditOwnerNeededType"
                  v-model="queueEditOwnerNeededType"
                  data-testid="queue-edit-authority-select"
                  @change="
                    if (queueEditOwnerNeededType === 'ORGANIZATIONAL_AUTHORITY') {
                      queueEditProjectCode = '';
                    }
                    queueEditAssignedOwnerId = '';
                  "
                >
                  <option value="ORGANIZATIONAL_AUTHORITY">
                    Organizational Authority (Struktural)
                  </option>
                  <option value="PROJECT_AUTHORITY">
                    Project Authority (Kewenangan Proyek)
                  </option>
                </select>
              </div>
              <div v-if="queueEditOwnerNeededType === 'PROJECT_AUTHORITY'" class="form-group">
                <label for="queueEditProjectCode">Pilih Proyek Terdaftar <span class="req">*</span></label>
                <select
                  id="queueEditProjectCode"
                  v-model="queueEditProjectCode"
                  data-testid="queue-edit-project-select"
                  @change="queueEditAssignedOwnerId = ''"
                >
                  <option value="">-- Pilih Proyek Terdaftar --</option>
                  <option v-for="p in queueEditProjects" :key="p.code" :value="p.code">
                    {{ p.code }} — {{ p.name }}
                  </option>
                </select>
              </div>
              <div class="form-group">
                <label for="queueEditAssignedOwner">Penanggung Jawab Awal (PIC) <span class="opt">(opsional)</span></label>
                <select
                  id="queueEditAssignedOwner"
                  v-model="queueEditAssignedOwnerId"
                  data-testid="queue-edit-owner-select"
                  :disabled="queueEditOwnerNeededType === 'PROJECT_AUTHORITY' && !queueEditProjectCode"
                >
                  <option
                    v-if="queueEditOwnerNeededType === 'ORGANIZATIONAL_AUTHORITY' || queueEditProjectCode"
                    value=""
                  >
                    — Ditentukan Otomatis{{ queueEditSuggestedOwner?.fullName ? `: ${queueEditSuggestedOwner.fullName}${queueEditSuggestedOwner.jobTitle ? ` (${queueEditSuggestedOwner.jobTitle})` : ''}` : ' oleh Sistem' }} —
                  </option>
                  <option v-else value="">
                    — Pilih Proyek Terdaftar terlebih dahulu —
                  </option>
                  <option v-for="u in queueEditSelectableOwners" :key="u.id" :value="u.id">
                    {{ u.fullName }}{{ u.jobTitle ? ` — ${u.jobTitle}` : '' }}
                  </option>
                </select>
                <p class="queue-edit-routing-hint">
                  Dapat diubah selama tiket masih berstatus <strong>Menunggu Respons</strong>. Jika dipilih otomatis, sistem menyesuaikan PIC dengan kategori dan jalur kewenangan terbaru.
                </p>
              </div>
            </template>
            <p v-else class="queue-edit-routing-locked-note" data-testid="queue-edit-routing-locked-note">
              Jalur kewenangan ({{
                selectedTicket.ownerNeededType === 'PROJECT_AUTHORITY'
                  ? `Proyek ${selectedTicket.projectCodeReference || '-'}`
                  : 'Struktural'
              }}) dan Penanggung Jawab (<strong>{{ selectedTicket.assignedOwner?.fullName || 'PIC' }}</strong>) dikunci karena tiket sudah mulai ditangani. Jika PIC perlu dipindahkan, silakan koordinasikan dengan PIC saat ini atau atasan terkait untuk memindahkannya melalui fitur <strong>Alihkan PIC</strong>.
            </p>
          </div>
          <div v-if="modalError" class="modal-inline-error" role="alert" data-testid="modal-inline-error">
            <AlertCircle :size="15" />
            <span>{{ modalError }}</span>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn-secondary" @click="isQueueEditModalOpen = false">Batal</button>
          <button
            type="button"
            class="btn-primary"
            :disabled="submittingQueueEdit"
            data-testid="confirm-queue-edit-blocker"
            @click="submitQueueEdit"
          >
            {{ submittingQueueEdit ? 'Menyimpan...' : 'Simpan Perubahan' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Hapus Tiket Aktif (DEC-016) -->
    <div
      v-if="isQueueDeleteModalOpen && selectedTicket"
      class="modal-backdrop"
      data-testid="queue-delete-blocker-modal"
      @click.self="isQueueDeleteModalOpen = false"
    >
      <div class="modal-card">
        <div class="modal-head">
          <h3>Hapus Tiket Kendala #{{ selectedTicket.id.substring(0, 8) }}</h3>
          <button type="button" class="btn-close" aria-label="Tutup" @click="isQueueDeleteModalOpen = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-hint">
            Anda akan menghapus tiket <strong>"{{ parsedSelectedTicket.title }}"</strong>. Pilih kategori alasan di bawah; pemberitahuan akan dikirim ke PIC, Lead, serta Head terkait.
          </p>
          <div class="form-group">
            <label>Kategori Alasan Penghapusan <span class="req">*</span></label>
            <div class="reason-radio-grid">
              <label
                v-for="opt in BLOCKER_DELETE_REASON_OPTIONS"
                :key="opt.value"
                class="reason-radio-card"
                :class="{ selected: queueDeleteReasonCategory === opt.value }"
              >
                <input
                  v-model="queueDeleteReasonCategory"
                  type="radio"
                  name="queueDeleteReasonCategory"
                  :value="opt.value"
                />
                <div>
                  <div class="reason-title">{{ opt.label }}</div>
                  <div class="reason-desc">{{ opt.description }}</div>
                </div>
              </label>
            </div>
          </div>
          <div v-if="queueDeleteReasonCategory === 'OTHER'" class="form-group">
            <div class="label-row">
              <label for="queueDeleteReason">Detail / Keterangan Alasan Penghapusan <span class="req">*</span></label>
              <span class="char-count" :class="{ ok: queueDeleteReason.trim().length >= 10 }">
                {{ queueDeleteReason.trim().length }} / 10 min
              </span>
            </div>
            <textarea
              id="queueDeleteReason"
              v-model="queueDeleteReason"
              rows="3"
              placeholder="Tuliskan penjelasan spesifik mengapa tiket ini dihapus (min. 10 karakter)..."
            ></textarea>
          </div>
          <div v-if="modalError" class="modal-inline-error" role="alert" data-testid="modal-inline-error">
            <AlertCircle :size="15" />
            <span>{{ modalError }}</span>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn-secondary" @click="isQueueDeleteModalOpen = false">Batal</button>
          <button
            type="button"
            class="btn-danger-solid"
            :disabled="submittingQueueDelete"
            data-testid="confirm-queue-delete-blocker"
            @click="submitQueueDelete"
          >
            {{ submittingQueueDelete ? 'Menghapus...' : 'Konfirmasi Hapus Tiket' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Konfirmasi Penutupan Tiket Blocker -->
    <div
      v-if="isCloseConfirmModalOpen && selectedTicket"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      data-testid="queue-close-blocker-confirm-modal"
      @click.self="closeCloseConfirmModal"
    >
      <div class="modal-card modal-card-sm">
        <div class="modal-head">
          <h3>Konfirmasi Penutupan Tiket #{{ selectedTicket.id.substring(0, 8) }}</h3>
          <button
            type="button"
            class="btn-close"
            aria-label="Tutup"
            :disabled="submittingClose"
            @click="closeCloseConfirmModal"
          >
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-hint">
            Anda akan menandai kendala <strong>"{{ parsedSelectedTicket.title }}"</strong> sebagai selesai. Dengan mengonfirmasi penutupan ini, Anda menyatakan bahwa solusi atau arahan mitigasi sudah berjalan sesuai harapan.
          </p>
          <div class="close-confirm-note">
            <AlertTriangle :size="16" />
            <span>
              Status tiket akan berubah menjadi <strong>Selesai Ditutup</strong> secara permanen dan tidak dapat dibuka kembali maupun diubah.
            </span>
          </div>
        </div>
        <div class="modal-foot">
          <button
            type="button"
            class="btn-secondary"
            data-testid="cancel-queue-close-blocker"
            :disabled="submittingClose"
            @click="closeCloseConfirmModal"
          >
            Batal
          </button>
          <button
            type="button"
            class="btn-primary"
            data-testid="confirm-queue-close-blocker-submit"
            :disabled="submittingClose"
            @click="handleCloseTicket(selectedTicket.id)"
          >
            {{ submittingClose ? 'Menutup Tiket...' : 'Ya, Tutup Tiket Permanen' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Jeda Tiket Sementara (Pilar 3B) -->
    <BlockerPauseModal
      v-if="selectedTicket"
      :open="isPauseModalOpen"
      :ticket-id="selectedTicket.id"
      :ticket-title="parsedSelectedTicket.title"
      :has-active-blocking-prerequisite="activeBlockingPrerequisites.length > 0"
      @close="isPauseModalOpen = false"
      @paused="handlePausedSuccess"
    />

    <!-- Modal Alihkan PIC Tiket (Perbaikan #4) -->
    <div
      v-if="isTransferPicModalOpen && selectedTicket"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      data-testid="transfer-pic-modal"
      @click.self="isTransferPicModalOpen = false"
    >
      <div class="modal-card modal-card-sm">
        <div class="modal-head">
          <h3>Alihkan Penanggung Jawab (PIC) Tiket</h3>
          <button
            type="button"
            class="btn-close"
            @click="isTransferPicModalOpen = false"
          >
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-desc">
            Tiket: <strong>"{{ parsedSelectedTicket.title }}"</strong>.
            Pengalihan tidak diperbolehkan ke pelapor tiket sendiri, karyawan magang, atau pengguna yang sedang cuti resmi.
          </p>
          <div class="form-group">
            <label for="transferPicTargetSelect">Calon PIC Baru <span class="req">*</span></label>
            <select
              id="transferPicTargetSelect"
              v-model="transferTargetUserId"
              :disabled="loadingTransferCandidates || submittingTransferPic"
              data-testid="transfer-pic-target-select"
            >
              <option value="">
                {{ loadingTransferCandidates ? 'Memuat daftar pengguna...' : '-- Pilih Calon PIC Baru --' }}
              </option>
              <option
                v-for="cand in eligibleTransferCandidates"
                :key="cand.id"
                :value="cand.id"
              >
                {{ cand.fullName }}{{ cand.jobTitle ? ` — ${cand.jobTitle}` : '' }}
              </option>
            </select>
          </div>
          <div
            v-if="transferTargetUserId"
            class="transfer-mode-hint"
            :class="selectedTransferTargetIsSubordinate ? 'direct' : 'approval'"
            data-testid="transfer-pic-mode-hint"
          >
            <template v-if="selectedTransferTargetIsSubordinate">
              <strong>Langsung Berlaku:</strong> Calon PIC berada dalam garis bawahan Anda sehingga tanggung jawab tiket langsung berpindah setelah disimpan.
            </template>
            <template v-else>
              <strong>Menunggu Persetujuan:</strong> Calon PIC bukan bawahan Anda. Usulan akan menunggu persetujuan calon PIC / atasannya, dan PIC lama tetap bertanggung jawab hingga disetujui.
            </template>
          </div>
          <div class="form-group">
            <div class="label-row">
              <label for="transferPicReason">Alasan Pengalihan PIC <span class="req">*</span></label>
              <span class="char-count" :class="{ ok: transferReason.trim().length >= 10 }">
                {{ transferReason.trim().length }} / 10 min
              </span>
            </div>
            <textarea
              id="transferPicReason"
              v-model="transferReason"
              rows="3"
              placeholder="Jelaskan alasan pengalihan tanggung jawab tiket ini (minimal 10 karakter)..."
              data-testid="transfer-pic-reason-input"
            ></textarea>
          </div>
          <div v-if="modalError" class="modal-inline-error" role="alert" data-testid="modal-inline-error">
            <AlertCircle :size="15" />
            <span>{{ modalError }}</span>
          </div>
        </div>
        <div class="modal-foot">
          <button
            type="button"
            class="btn-secondary"
            :disabled="submittingTransferPic"
            @click="isTransferPicModalOpen = false"
          >
            Batal
          </button>
          <button
            type="button"
            class="btn-primary"
            :disabled="submittingTransferPic"
            data-testid="submit-transfer-pic-btn"
            @click="submitTransferPic"
          >
            {{ submittingTransferPic ? 'Memproses...' : 'Kirim Pengalihan PIC' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Tolak Pengalihan PIC -->
    <div
      v-if="isRejectTransferModalOpen && selectedTicket?.pendingPicTransfer"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      data-testid="reject-pic-transfer-modal"
      @click.self="isRejectTransferModalOpen = false"
    >
      <div class="modal-card modal-card-sm">
        <div class="modal-head">
          <h3>Tolak Usulan Pengalihan PIC</h3>
          <button
            type="button"
            class="btn-close"
            @click="isRejectTransferModalOpen = false"
          >
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-desc">
            Jika ditolak, tiket tetap berada dalam tanggung jawab <strong>{{ selectedTicket.assignedOwner?.fullName || '-' }}</strong>.
          </p>
          <div class="form-group">
            <div class="label-row">
              <label for="rejectPicTransferNote">Alasan Penolakan <span class="req">*</span></label>
              <span class="char-count" :class="{ ok: rejectTransferNote.trim().length >= 10 }">
                {{ rejectTransferNote.trim().length }} / 10 min
              </span>
            </div>
            <textarea
              id="rejectPicTransferNote"
              v-model="rejectTransferNote"
              rows="3"
              placeholder="Jelaskan alasan mengapa pengalihan PIC belum dapat diterima (min. 10 karakter)..."
              data-testid="reject-pic-transfer-note-input"
            ></textarea>
          </div>
          <div v-if="modalError" class="modal-inline-error" role="alert" data-testid="modal-inline-error">
            <AlertCircle :size="15" />
            <span>{{ modalError }}</span>
          </div>
        </div>
        <div class="modal-foot">
          <button
            type="button"
            class="btn-secondary"
            :disabled="submittingTransferDecision"
            @click="isRejectTransferModalOpen = false"
          >
            Batal
          </button>
          <button
            type="button"
            class="btn-primary"
            :disabled="submittingTransferDecision"
            data-testid="confirm-reject-pic-transfer-btn"
            @click="submitRejectPicTransfer"
          >
            {{ submittingTransferDecision ? 'Menyimpan...' : 'Tolak Pengalihan' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Undang Rekan Membantu -->
    <div
      v-if="isInviteHelpersModalOpen && selectedTicket"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      data-testid="queue-invite-helpers-modal"
      @click.self="isInviteHelpersModalOpen = false"
    >
      <div class="modal-card">
        <div class="modal-head">
          <h3>Undang Rekan Membantu — #{{ selectedTicket.id.substring(0, 8) }}</h3>
          <button
            type="button"
            class="btn-close"
            aria-label="Tutup"
            @click="isInviteHelpersModalOpen = false"
          >
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-hint">
            Pilih maksimal <strong>{{ remainingInviteSlots }}</strong> rekan lagi (total maks. 3 rekan per tiket). Rekan yang dipilih akan menerima notifikasi permintaan bantuan sukarela dan bukan menjadi PIC utama.
          </p>
          <div class="form-group">
            <label for="queueInviteHelperSearch">Cari Rekan Kerja</label>
            <input
              id="queueInviteHelperSearch"
              v-model="inviteHelperSearch"
              type="text"
              placeholder="Ketik nama atau divisi rekan..."
              @keydown.enter.prevent
            />
          </div>
          <div v-if="loadingHelperCandidates" class="helper-empty-note">
            Memuat daftar rekan kerja aktif...
          </div>
          <div v-else class="helper-checklist" data-testid="queue-invite-helpers-checklist">
            <label
              v-for="cand in eligibleInviteHelperCandidates"
              :key="cand.id"
              class="helper-check-item"
              :class="{
                selected: selectedInviteHelperIds.includes(cand.id),
                disabled:
                  Boolean(cand.isOnApprovedLeaveToday) ||
                  (!selectedInviteHelperIds.includes(cand.id) &&
                    selectedInviteHelperIds.length >= remainingInviteSlots),
              }"
            >
              <input
                type="checkbox"
                :checked="selectedInviteHelperIds.includes(cand.id)"
                :disabled="
                  Boolean(cand.isOnApprovedLeaveToday) ||
                  (!selectedInviteHelperIds.includes(cand.id) &&
                    selectedInviteHelperIds.length >= remainingInviteSlots)
                "
                :data-testid="`queue-invite-helper-check-${cand.id}`"
                @change="toggleQueueInviteHelper(cand.id)"
              />
              <div>
                <strong>{{ cand.fullName }}</strong>
                <small>
                  {{ cand.jobTitle || cand.role || 'Karyawan' }}
                  <template v-if="cand.isOnApprovedLeaveToday"> · Sedang Cuti Resmi</template>
                </small>
              </div>
            </label>
            <p v-if="eligibleInviteHelperCandidates.length === 0" class="helper-empty-note">
              Tidak ada rekan lain yang tersedia untuk diundang.
            </p>
          </div>
          <div class="form-group" style="margin-top: 12px;">
            <label for="queueInviteHelperNote">Catatan Singkat Permintaan Bantuan (opsional)</label>
            <textarea
              id="queueInviteHelperNote"
              v-model="inviteHelperNote"
              rows="2"
              maxlength="500"
              placeholder="Contoh: Tolong bantu cek konfigurasi query di modul pembayaran..."
            ></textarea>
          </div>
          <div v-if="modalError" class="modal-inline-error" role="alert" data-testid="modal-inline-error">
            <AlertCircle :size="15" />
            <span>{{ modalError }}</span>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn-secondary" @click="isInviteHelpersModalOpen = false">Batal</button>
          <button
            type="button"
            class="btn-primary"
            :disabled="submittingInviteHelpers || selectedInviteHelperIds.length === 0"
            data-testid="submit-queue-invite-helpers-btn"
            @click="submitQueueInviteHelpers"
          >
            {{ submittingInviteHelpers ? 'Mengirim Undangan...' : `Kirim Undangan (${selectedInviteHelperIds.length})` }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Ubah Mode Waktu SLA (Jam Kerja <-> Darurat 24/7) -->
    <div
      v-if="isSlaModeModalOpen && selectedTicket"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      data-testid="sla-mode-modal"
      @click.self="isSlaModeModalOpen = false"
    >
      <div class="modal-card modal-card-sm">
        <div class="modal-head">
          <h3>Ubah Mode Waktu SLA</h3>
          <button
            type="button"
            class="btn-close"
            aria-label="Tutup"
            :disabled="submittingSlaModeChange"
            @click="isSlaModeModalOpen = false"
          >
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-hint">
            Sesuaikan apakah perhitungan target SLA tiket <strong>"{{ parsedSelectedTicket.title }}"</strong> menggunakan <strong>Mode Jam Kerja (09:00–17:00 WIB &amp; hari kerja)</strong> atau <strong>Darurat 24/7 (Non-Stop)</strong>. Sisa tenggat akan dihitung ulang otomatis.
          </p>
          <div class="form-group">
            <label for="slaModeSelect">Mode Waktu Baru</label>
            <select
              id="slaModeSelect"
              v-model="targetSlaClockMode"
              data-testid="sla-mode-select"
            >
              <option value="BUSINESS_HOURS">Jam Kerja Kantor (09:00–17:00 WIB, melompati malam &amp; hari libur)</option>
              <option value="EMERGENCY_24_7">Darurat 24/7 (Berjalan terus-menerus tanpa jeda jam kantor)</option>
            </select>
          </div>
          <div class="form-group">
            <div class="label-row">
              <label for="slaModeReason">Alasan Perubahan Mode <span class="req">*</span></label>
              <span class="char-count" :class="{ ok: slaModeChangeReason.trim().length >= 10 }">
                {{ slaModeChangeReason.trim().length }} / 10 min
              </span>
            </div>
            <textarea
              id="slaModeReason"
              v-model="slaModeChangeReason"
              data-testid="sla-mode-reason-input"
              rows="3"
              placeholder="Jelaskan alasan operasional perubahan mode SLA (minimal 10 karakter)..."
            ></textarea>
          </div>
          <div v-if="modalError" class="modal-inline-error" role="alert" data-testid="modal-inline-error">
            <AlertCircle :size="15" />
            <span>{{ modalError }}</span>
          </div>
        </div>
        <div class="modal-foot">
          <button
            type="button"
            class="btn-secondary"
            :disabled="submittingSlaModeChange"
            @click="isSlaModeModalOpen = false"
          >
            Batal
          </button>
          <button
            type="button"
            class="btn-primary"
            data-testid="confirm-sla-mode-change"
            :disabled="submittingSlaModeChange"
            @click="submitSlaModeChange"
          >
            {{ submittingSlaModeChange ? 'Menyimpan...' : 'Simpan Mode Waktu' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.queue-layout {
  min-height: 100vh;
  max-width: 100%;
  overflow-x: clip;
  box-sizing: border-box;
  background: var(--color-canvas, #F7FAF9);
  color: var(--color-text-primary, #0E211B);
  font-family: var(--font-sans, "Plus Jakarta Sans", system-ui, sans-serif);
}

.topbar {
  height: 56px;
  background: #fff;
  border-bottom: 1px solid #DCE7E2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  position: sticky;
  top: 0;
  z-index: 30;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-badge {
  background: #00674D;
  color: #fff;
  font-weight: 800;
  font-size: 13px;
  padding: 4px 8px;
  border-radius: 6px;
}

.brand-title {
  font-weight: 800;
  font-size: 15px;
}

.breadcrumb {
  font-size: 13px;
  color: #5C6E68;
  border-left: 1px solid #DCE7E2;
  padding-left: 12px;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.btn-topbar {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid #DCE7E2;
  background: #fff;
  font-size: 12.5px;
  font-weight: 600;
  color: #5C6E68;
  text-decoration: none;
}

.btn-topbar-primary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 6px;
  background: #00674D;
  color: #fff;
  font-size: 12.5px;
  font-weight: 700;
  text-decoration: none;
}

.main-content {
  max-width: 1200px;
  width: 100%;
  box-sizing: border-box;
  margin: 0 auto;
  padding: 24px 20px 80px;
}

.page-heading {
  margin-bottom: 20px;
}

.eyebrow {
  font-size: 11.5px;
  font-weight: 700;
  color: #5C6E68;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

h1 {
  font-size: 24px;
  font-weight: 800;
  margin: 4px 0 6px;
}

.subtitle {
  font-size: 13.5px;
  color: #5C6E68;
  max-width: 760px;
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  margin-bottom: 24px;
}

.metric-card {
  background: #fff;
  border: 1px solid #DCE7E2;
  border-radius: 12px;
  padding: 16px 20px;
}

.metric-card.alert-rose { border-left: 4px solid #DC2626; }
.metric-card.alert-amber { border-left: 4px solid #D97706; }
.metric-card.alert-blue { border-left: 4px solid #2563EB; }

.metric-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.metric-label {
  font-size: 12.5px;
  font-weight: 700;
  color: #5C6E68;
}

.metric-value {
  font-size: 28px;
  font-weight: 800;
  margin: 6px 0 2px;
}

.alert-rose .metric-value { color: #991B1B; }
.alert-amber .metric-value { color: #92400E; }
.alert-blue .metric-value { color: #075985; }

.metric-sub {
  font-size: 11.5px;
  color: #66736E;
}

.pending-pic-transfer-banner {
  background: #fffbeb;
  border: 1px solid #fcd34d;
  border-radius: 10px;
  padding: 14px 16px;
  margin-bottom: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.pic-transfer-banner-copy {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pic-transfer-banner-title {
  font-size: 13.5px;
  font-weight: 700;
  color: #92400e;
  line-height: 1.4;
}

.pic-transfer-meta-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid #fde68a;
}

.pic-transfer-meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12.5px;
  line-height: 1.45;
  color: #78350f;
}

.pic-transfer-meta-label {
  font-weight: 600;
  color: #92400e;
  flex-shrink: 0;
}

.pic-transfer-meta-value {
  color: #451a03;
  word-break: break-word;
}

.pic-transfer-banner-note {
  margin: 0;
  font-size: 12px;
  color: #92400e;
  line-height: 1.5;
}

.pic-transfer-banner-note strong {
  display: inline;
  font-weight: 700;
  color: #78350f;
}

.pic-transfer-banner-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.transfer-mode-hint {
  font-size: 12px;
  line-height: 1.45;
  padding: 8px 10px;
  border-radius: 8px;
  margin-bottom: 12px;
}

.transfer-mode-hint.direct {
  background: #e6f4ee;
  border: 1px solid #a7f3d0;
  color: #065f46;
}

.transfer-mode-hint.approval {
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #92400e;
}

.toolbar {
  background: #fff;
  border: 1px solid #DCE7E2;
  border-radius: 10px;
  padding: 12px 16px;
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;
  flex-wrap: wrap;
  max-width: 100%;
  box-sizing: border-box;
}

.filter-group {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
}

.filter-group label {
  font-size: 12.5px;
  font-weight: 700;
  color: #5C6E68;
}

.filter-group select {
  padding: 6px 10px;
  border: 1px solid #DCE7E2;
  border-radius: 6px;
  font-size: 12.5px;
  background: #fff;
  max-width: 100%;
  box-sizing: border-box;
  overflow: hidden;
  text-overflow: ellipsis;
}

.toolbar-spacer {
  flex: 1;
}

.btn-reset-queue-filter {
  margin-top: 8px;
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid #A9C7BC;
  background: #FFFFFF;
  color: #00674D;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.btn-reset-queue-filter:hover {
  background: #E6F4EE;
}

.btn-create {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 6px;
  background: #00674D;
  color: #fff;
  font-size: 12.5px;
  font-weight: 700;
  text-decoration: none;
}

.queue-split {
  display: grid;
  grid-template-columns: 460px minmax(0, 1fr);
  gap: 20px;
}

.ticket-list-col {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: calc(100vh - 240px);
  overflow-y: auto;
  padding-right: 4px;
  scroll-margin-top: 76px;
  min-width: 0;
  max-width: 100%;
}

.ticket-card {
  background: #fff;
  border: 1px solid #DCE7E2;
  border-radius: 10px;
  padding: 14px 16px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.ticket-card:hover {
  border-color: #A9C7BC;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
}

.ticket-card.selected {
  border-color: #00674D;
  background: #FAFCFB;
  box-shadow: 0 0 0 1px #00674D;
}

.ticket-card.sla-breached {
  border-left: 4px solid #DC2626;
}

.ticket-row-1 {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.badge-cluster {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
}

.sev-badge {
  font-size: 10.5px;
  font-weight: 800;
  padding: 2px 6px;
  border-radius: 4px;
  text-transform: uppercase;
}

.sev-badge.critical { background: #FEE2E2; color: #991B1B; }
.sev-badge.high { background: #FFEDD5; color: #9A3412; }
.sev-badge.medium { background: #FEF3C7; color: #92400E; }
.sev-badge.low { background: #EFF5F2; color: #5C6E68; }

.type-pill, .proj-pill {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: 4px;
  background: #EFF5F2;
  color: #5C6E68;
}

.status-badge {
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 4px;
  white-space: nowrap;
}

.status-badge.open { background: #FEF3C7; color: #92400E; }
.status-badge.acknowledged { background: #E0F2FE; color: #075985; }
.status-badge.in_progress { background: #E0E7FF; color: #3730A3; }
.status-badge.paused { background: #F1F5F9; color: #334155; border: 1px solid #CBD5E1; }
.status-badge.resolved { background: #CCFBF1; color: #0F766E; border: 1px solid #5EEAD4; }
.status-badge.accepted_risk { background: #FFF7ED; color: #C2410C; border: 1px solid #FED7AA; }
.status-badge.closed { background: #DCFCE7; color: #166534; border: 1px solid #86EFAC; }

.ticket-card.is-paused-card {
  border-left: 4px solid #64748B;
}

.sla-pause-overdue-badge {
  font-size: 10px;
  font-weight: 800;
  padding: 2px 6px;
  border-radius: 4px;
  background: #FEF3C7;
  color: #92400E;
  border: 1px solid #FCD34D;
  margin-right: 6px;
}

.sla-breach-badge {
  font-size: 10px;
  font-weight: 800;
  padding: 2px 6px;
  border-radius: 4px;
  background: #FEE2E2;
  color: #991B1B;
  margin-right: 6px;
}

.ticket-list-title {
  font-size: 13.5px;
  font-weight: 700;
  color: #0E211B;
  margin-bottom: 4px;
  line-height: 1.35;
}

.ticket-desc {
  font-size: 12.5px;
  font-weight: 400;
  color: #475B54;
  line-height: 1.4;
  margin: 0 0 10px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.ticket-row-3 {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: #5C6E68;
}

.ticket-meta {
  display: flex;
  align-items: center;
  gap: 6px;
}

.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.ticket-side-info {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.owner-badge {
  display: inline-flex;
  align-items: center;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: #F1F5F3;
  color: #475B54;
  border: 1px solid #DCE7E2;
  white-space: nowrap;
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.owner-badge.is-mine {
  background: #DCFCE7;
  color: #00674D;
  border-color: #86EFAC;
  font-weight: 700;
}

.pic-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.support-count {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #00674D;
  font-weight: 700;
  background: #E6F4EE;
  padding: 2px 6px;
  border-radius: 4px;
}

.ticket-detail-col {
  background: #fff;
  border: 1px solid #DCE7E2;
  border-radius: 12px;
  overflow: hidden;
  scroll-margin-top: 76px;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}

.detail-empty {
  padding: 60px 24px;
  text-align: center;
  color: #5C6E68;
  font-size: 13.5px;
}

.detail-head {
  padding: 16px 20px;
  border-bottom: 1px solid #DCE7E2;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #FAFCFB;
  flex-wrap: wrap;
  gap: 12px;
}

.ticket-id {
  font-size: 12px;
  font-family: var(--font-mono, monospace);
  color: #5C6E68;
}

.detail-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.detail-mobile-nav {
  display: none;
}

.btn-back-to-list {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid #CBE0D6;
  background: #fff;
  color: #00674D;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.btn-back-to-list:hover {
  background: #E6F4EE;
}

.btn-action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  border: 1px solid transparent;
}

.btn-action.ack { background: #E0F2FE; color: #075985; border-color: #BAE6FD; }
.btn-action.support { background: #E6F4EE; color: #00674D; border-color: #A7F3D0; }
.btn-action.accept-risk { background: #FFF7ED; color: #C2410C; border-color: #FED7AA; }
.btn-action.resolve { background: #DCFCE7; color: #166534; border-color: #86EFAC; }
.btn-action.reopen { background: #FEF2F2; color: #991B1B; border-color: #FECACA; }
.btn-action.close { background: #00674D; color: #FFFFFF; border-color: #00674D; }
.btn-action.edit { background: #F2FAF6; color: #00674D; border-color: #B7DEC9; }
.btn-action.delete { background: #FEF2F2; color: #991B1B; border-color: #FECACA; }
.btn-action.pause { background: #F1F5F9; color: #334155; border-color: #CBD5E1; }
.btn-action.pause:hover { background: #E2E8F0; }
.btn-action.resume { background: #00674D; color: #FFFFFF; border-color: #00674D; }
.btn-action.resume:hover { background: #00553F; }

.context-val-stack {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sla-inline-meta {
  font-size: 11.5px;
  color: #5C6E68;
  line-height: 1.4;
}

.sla-inline-meta strong {
  color: #0E211B;
}

.sla-adjusted-note {
  color: #00674D;
  font-weight: 600;
  margin-left: 3px;
}

.sup-detail-lines {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-top: 2px;
}

.sup-detail-line {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  line-height: 1.45;
}

.paused-banner {
  background: #F8FAFC;
  border: 1px solid #CBD5E1;
  border-left: 4px solid #475569;
  border-radius: 10px;
  padding: 10px 14px;
  color: #1E293B;
}

.paused-banner-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.paused-banner-title {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13px;
  color: #0F172A;
}

.paused-cat-chip {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: #E2E8F0;
  color: #334155;
  white-space: nowrap;
}

.overdue-inline-pill {
  display: inline-block;
  margin-left: 4px;
  padding: 1px 6px;
  border-radius: 4px;
  background: #FEF3C7;
  color: #92400E;
  border: 1px solid #FCD34D;
  font-size: 10.5px;
  font-weight: 700;
}

.support-item.variant-paused {
  background: #F8FAFC;
  border-color: #CBD5E1;
}

.support-item.variant-resumed {
  background: #ECFDF5;
  border-color: #6EE7B7;
}

.support-item.variant-paused .sup-meta {
  color: #334155;
}

.support-item.variant-resumed .sup-meta {
  color: #047857;
}

.sup-type-badge.variant-paused {
  background: #E2E8F0;
  color: #334155;
  border: 1px solid #CBD5E1;
}

.sup-type-badge.variant-resumed {
  background: #D1FAE5;
  color: #047857;
  border: 1px solid #6EE7B7;
}

.detail-body {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.info-block {
  min-width: 0;
}

.info-block label {
  font-size: 11.5px;
  font-weight: 700;
  color: #5C6E68;
  text-transform: uppercase;
  margin-bottom: 6px;
  display: block;
}

.desc-content {
  font-size: 13.5px;
  line-height: 1.5;
  color: #0E211B;
  background: #FAFCFB;
  padding: 12px 14px;
  border-radius: 8px;
  border: 1px solid #EFF5F2;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.parsed-title {
  font-size: 14px;
  font-weight: 700;
  color: #0E211B;
}

.parsed-body {
  margin: 0;
  font-size: 13px;
  color: #334841;
  white-space: pre-line;
}

.parsed-expectation {
  margin-top: 2px;
  padding: 8px 10px;
  border-radius: 6px;
  background: #EFF5F2;
  font-size: 12.5px;
  color: #1F352E;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.exp-label {
  font-size: 11px;
  font-weight: 700;
  color: #00674D;
  text-transform: uppercase;
}

.authority-stack {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.authority-primary {
  font-size: 13px;
  font-weight: 700;
  color: #0E211B;
  line-height: 1.35;
}

.authority-proj-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 6px;
  background: #E6F4EE;
  color: #00674D;
  border: 1px solid #B7E4D1;
  font-size: 11.5px;
  font-weight: 700;
}

.awaiting-confirm-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 8px;
  background: #FFFBEB;
  border: 1px solid #FDE68A;
  color: #92400E;
  font-size: 12.5px;
  font-weight: 600;
}

.closed-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 8px;
  background: #F0FDF4;
  border: 1px solid #86EFAC;
  color: #166534;
  font-size: 12.5px;
  font-weight: 600;
}

.accepted-risk-box {
  background: #FFF7ED;
  border: 1px solid #FED7AA;
  padding: 14px 16px;
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.risk-head {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #C2410C;
}

.risk-field-label {
  display: block;
  font-size: 11.5px;
  font-weight: 700;
  color: #9A3412;
  margin-bottom: 2px;
}

.risk-field p {
  margin: 0;
  font-size: 13px;
  color: #7C2D12;
  line-height: 1.45;
}

.info-grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.user-item {
  display: flex;
  gap: 10px;
  align-items: center;
}

.user-item strong {
  font-size: 13px;
  display: block;
}

.user-item small {
  font-size: 11.5px;
  color: #5C6E68;
}

.context-val {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
}

.resolution-box {
  background: #F0FDF4;
  border: 1px solid #86EFAC;
  padding: 14px 16px;
  border-radius: 8px;
}

.res-head {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #166534;
  margin-bottom: 6px;
}

.resolution-box p {
  font-size: 13px;
  color: #166534;
  margin: 0;
  line-height: 1.45;
}

.support-section {
  border-top: 1px solid #DCE7E2;
  padding-top: 16px;
}

.sec-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  color: #00674D;
}

.sec-head h3 {
  font-size: 14px;
  font-weight: 700;
  margin: 0;
}

.no-support {
  font-size: 12.5px;
  color: #5C6E68;
  padding: 12px;
  background: #FAFCFB;
  border-radius: 6px;
  text-align: center;
}

.support-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.support-item {
  background: #F4FBF7;
  border: 1px solid #C4EBD8;
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 12.5px;
  line-height: 1.45;
}

.support-item.variant-reopen {
  background: #FFFBEB;
  border-color: #FDE68A;
}

.support-item.variant-resolution {
  background: #F0FDFA;
  border-color: #5EEAD4;
}

.support-item.variant-risk {
  background: #FFF7ED;
  border-color: #FDBA74;
}

.support-item.variant-closed {
  background: #F0FDF4;
  border-color: #86EFAC;
}

.sup-meta {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
  color: #00674D;
}

.support-item.variant-reopen .sup-meta {
  color: #92400E;
}

.support-item.variant-resolution .sup-meta {
  color: #0F766E;
}

.support-item.variant-risk .sup-meta {
  color: #9A3412;
}

.support-item.variant-closed .sup-meta {
  color: #166534;
}

.sup-actor-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.sup-type-badge {
  display: inline-flex;
  align-items: center;
  font-size: 11px;
  font-weight: 700;
  padding: 1px 8px;
  border-radius: 999px;
  white-space: nowrap;
}

.sup-type-badge.variant-support {
  background: #DCFCE7;
  color: #166534;
  border: 1px solid #86EFAC;
}

.sup-type-badge.variant-reopen {
  background: #FEF3C7;
  color: #92400E;
  border: 1px solid #FCD34D;
}

.sup-type-badge.variant-resolution {
  background: #CCFBF1;
  color: #0F766E;
  border: 1px solid #5EEAD4;
}

.sup-type-badge.variant-risk {
  background: #FFEDD5;
  color: #9A3412;
  border: 1px solid #FDBA74;
}

.sup-type-badge.variant-closed {
  background: #DCFCE7;
  color: #166534;
  border: 1px solid #86EFAC;
}

.sup-time {
  white-space: nowrap;
}

.sup-feedback {
  margin-top: 4px;
  color: #991B1B;
}

.sup-feedback.is-progress {
  color: #1E40AF;
}

.sup-response-panel {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #CBD5E1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sup-response-prompt {
  font-size: 11.5px;
  font-weight: 700;
  color: #334155;
}

.sup-response-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.btn-sup-resolve {
  padding: 5px 10px;
  border-radius: 6px;
  border: none;
  background: #00674D;
  color: #fff;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-sup-accept {
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid #93C5FD;
  background: #EFF6FF;
  color: #1D4ED8;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-sup-reject {
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid #FECACA;
  background: #FEF2F2;
  color: #991B1B;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-sup-reject-submit {
  padding: 5px 10px;
  border-radius: 6px;
  border: none;
  background: #991B1B;
  color: #fff;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-sup-accept-submit {
  padding: 5px 10px;
  border-radius: 6px;
  border: none;
  background: #1D4ED8;
  color: #fff;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-sup-cancel {
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid #CBD5E1;
  background: #fff;
  color: #475569;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.inline-sup-reject-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.inline-sup-reject-form textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  border: 1px solid #CBD5E1;
  border-radius: 6px;
  font-family: inherit;
  font-size: 12px;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 20px;
}

.modal-card {
  background: #fff;
  border-radius: 12px;
  width: 100%;
  max-width: 520px;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 16px 36px rgba(14, 33, 27, 0.16);
}

.modal-card-wide {
  max-width: 660px;
}

.modal-head {
  padding: 16px 20px;
  border-bottom: 1px solid #DCE7E2;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-head h3 {
  font-size: 15px;
  font-weight: 700;
  margin: 0;
}

.btn-close {
  background: none;
  border: none;
  font-size: 16px;
  color: #5C6E68;
  cursor: pointer;
}

.modal-body {
  padding: 20px;
  overflow-y: auto;
}

.form-grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.reason-radio-grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.reason-radio-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border: 1.5px solid #DCE7E2;
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
}

.reason-radio-card.selected {
  border-color: #DC2626;
  background: #FEF2F2;
}

.reason-radio-card input {
  width: auto;
  margin-top: 3px;
}

.reason-title {
  font-size: 13px;
  font-weight: 700;
  color: #0E211B;
}

.reason-desc {
  font-size: 12px;
  color: #5C6E68;
  margin-top: 2px;
}

.btn-danger-solid {
  padding: 7px 16px;
  border-radius: 6px;
  border: none;
  background: #DC2626;
  color: #fff;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-danger-solid:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
}

.label-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.form-group label {
  font-size: 13px;
  font-weight: 600;
  color: #1E293B;
  margin: 0;
}

.req {
  color: #DC2626;
}

.char-count {
  font-size: 11.5px;
  font-weight: 600;
  color: #94A3B8;
  white-space: nowrap;
  flex-shrink: 0;
}

.char-count.ok {
  color: #00674D;
}

.form-group input,
.form-group select,
.form-group textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 12px;
  border: 1.5px solid #CBD5E1;
  border-radius: 8px;
  font-family: inherit;
  font-size: 13.5px;
  line-height: 1.5;
  color: #0F172A;
  background: #fff;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.form-group textarea {
  resize: vertical;
  min-height: 96px;
}

.form-group input:focus,
.form-group textarea:focus {
  outline: none;
  border-color: #00674D;
  box-shadow: 0 0 0 3px rgba(0, 103, 77, 0.12);
}

.modal-hint {
  font-size: 12.5px;
  color: #5C6E68;
  margin-bottom: 14px;
}

.modal-foot {
  padding: 14px 20px;
  border-top: 1px solid #DCE7E2;
  background: #FAFCFB;
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.btn-secondary {
  padding: 7px 14px;
  border-radius: 6px;
  border: 1px solid #DCE7E2;
  background: #fff;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.btn-primary {
  padding: 7px 16px;
  border-radius: 6px;
  border: none;
  background: #00674D;
  color: #fff;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.toast-popup {
  position: fixed;
  top: 70px;
  right: 24px;
  padding: 12px 18px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 10px;
  z-index: 250;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.modal-inline-error {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #FEF2F2;
  border: 1px solid #FECACA;
  color: #B91C1C;
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.4;
}

.impact-error-text {
  font-size: 12px;
  font-weight: 600;
  color: #B91C1C;
  margin: -2px 0 8px;
}

.toast-popup.success { background: #DCFCE7; color: #166534; border: 1px solid #86EFAC; }
.toast-popup.error { background: #FEE2E2; color: #991B1B; border: 1px solid #FCA5A5; }

.taxonomy-detail-box {
  background: #F8FBFA;
  border: 1px solid #E2ECE7;
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 12.5px;
  color: #1F352E;
}

.taxonomy-detail-title {
  display: block;
  font-size: 13px;
  font-weight: 700;
  color: #0E211B;
  margin-bottom: 4px;
}

.taxonomy-detail-desc {
  margin: 0;
  font-size: 12px;
  color: #475B54;
  line-height: 1.45;
}

.taxonomy-waiting-div {
  margin: 6px 0 0;
  font-size: 12px;
  color: #00674D;
}

.taxonomy-detail-impact-list {
  margin: 0;
  padding-left: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  line-height: 1.45;
}

.impact-hint-text {
  font-size: 12px;
  color: #5C6E68;
  margin: 0 0 8px;
}

.impact-checkbox-grid.compact {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
  max-height: 240px;
  overflow-y: auto;
  padding-right: 4px;
}

.impact-checkbox-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 11px;
  border: 1.5px solid #DCE7E2;
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
}

.impact-checkbox-card input[type="checkbox"] {
  width: auto;
  margin-top: 3px;
  accent-color: #00674D;
  flex-shrink: 0;
}

.impact-checkbox-card.selected {
  border-color: #00674D;
  background: #F4FBF7;
}

.impact-checkbox-card.disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.impact-checkbox-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.impact-name {
  font-size: 12.5px;
  font-weight: 700;
  color: #0E211B;
}

.impact-meaning {
  font-size: 11.5px;
  color: #5C6E68;
  line-height: 1.35;
}

@media (max-width: 1024px) {
  .queue-split {
    grid-template-columns: minmax(0, 1fr);
  }
  .ticket-list-col {
    max-height: 440px;
  }
  .detail-mobile-nav {
    display: flex;
    align-items: center;
    padding: 10px 16px;
    border-bottom: 1px solid #EFF5F2;
    background: #F7FAF9;
  }
}

@media (max-width: 900px) {
  .metrics-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .main-content {
    padding: 18px 14px 64px;
  }

  .toolbar {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    padding: 12px 14px;
  }

  .toolbar-spacer {
    display: none;
  }

  .filter-group {
    width: 100%;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
  }

  .filter-group select {
    width: 100%;
  }

  .btn-create {
    width: 100%;
    box-sizing: border-box;
    justify-content: center;
  }

  .detail-head {
    padding: 14px;
  }

  .detail-body {
    padding: 14px;
  }

  .detail-actions {
    width: 100%;
  }

  .info-grid-2 {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .sla-adaptive-strip {
    grid-template-columns: 1fr;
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

  .detail-actions .btn-action {
    flex: 1 1 auto;
    justify-content: center;
  }

  .modal-backdrop {
    padding: 12px;
  }

  .modal-head,
  .modal-body,
  .modal-foot {
    padding: 14px 16px;
  }
}

.modal-card-sm {
  max-width: 480px;
}

.close-confirm-note {
  margin-top: 12px;
  padding: 12px 14px;
  background: #FFFBEB;
  border: 1px solid #FCD34D;
  border-radius: 8px;
  color: #92400E;
  font-size: 13px;
  line-height: 1.45;
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.sla-mode-badges-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}

.sla-mode-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.sla-mode-chip.emergency {
  background: #FEE2E2;
  color: #991B1B;
  border: 1px solid #FCA5A5;
}

.sla-mode-chip.business {
  background: #EFF6FF;
  color: #1E40AF;
  border: 1px solid #BFDBFE;
}

.sla-mode-chip.offhours {
  background: #F1F5F9;
  color: #475569;
  border: 1px solid #CBD5E1;
}

.sla-mode-chip.escalated {
  background: #FFEDD5;
  color: #9A3412;
  border: 1px solid #FDBA74;
}

.sla-mode-note {
  display: block;
  margin-top: 4px;
  font-size: 11.5px;
  color: #5C6E68;
}

.btn-action.sla-mode {
  background: #EFF6FF;
  color: #1E40AF;
  border: 1px solid #BFDBFE;
}

.btn-action.invite-helper {
  background: #E6F4EE;
  color: #00674D;
  border: 1px solid #B7DEC9;
}

.btn-action.copy-link {
  background: #F8FAFC;
  color: #334155;
  border: 1px solid #CBD5E1;
}

.invited-helper-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  background: #E6F4EE;
  color: #00674D;
  border: 1px solid #B7DEC9;
}

.invited-helpers-detail-block {
  padding: 10px 12px;
  border-radius: 8px;
  background: #F7FBF9;
  border: 1px solid #D5E8DF;
}

.invited-helpers-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 6px;
}

.invited-helper-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 999px;
  background: #FFFFFF;
  border: 1px solid #B7DEC9;
  font-size: 12.5px;
  color: #0F172A;
}

.invited-helper-chip small {
  color: #64748B;
  font-size: 11.5px;
}

.helper-checklist {
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid #E2E8F0;
  border-radius: 8px;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.helper-check-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 13px;
}

.helper-check-item:hover {
  background: #F8FAFC;
}

.helper-check-item.selected {
  background: #E6F4EE;
}

.helper-check-item.disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.helper-check-item small {
  display: block;
  font-size: 11.5px;
  color: #64748B;
}

.helper-empty-note {
  margin: 8px;
  font-size: 12.5px;
  color: #64748B;
  text-align: center;
}

.queue-sla-toggle-label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #0F172A;
  cursor: pointer;
}

.queue-edit-routing-section {
  margin-top: 10px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid #D9EFE4;
  background: #F8FCFA;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.queue-edit-routing-hint {
  margin: 4px 0 0;
  font-size: 12px;
  color: #475569;
  line-height: 1.45;
}

.queue-edit-routing-locked-note {
  margin: 0;
  font-size: 12.5px;
  color: #475569;
  line-height: 1.5;
}
</style>
