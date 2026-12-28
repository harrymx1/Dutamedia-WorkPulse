<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import TopBar from '../../components/TopBar.vue';
import ToastPopup from '../../components/ToastPopup.vue';
import EvidenceBeforeAfterCard from '../../components/EvidenceBeforeAfterCard.vue';
import type { WorkEvidenceItem } from '../../utils/evidenceUrl';
import { apiClient } from '../../api/client';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Gavel,
  Link2,
  MessageSquareWarning,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-vue-next';

type WorkWeightCode = 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';
type ReviewTab = 'daily' | 'alerts' | 'director' | 'disputes';

interface ReviewSummary {
  pendingCardsCount: number;
  pendingTasksCount: number;
  openAlertsCount: number;
  directorPendingCount: number;
  openDisputesCount: number;
  totalActionableCount: number;
  capabilities: {
    canReviewDaily: boolean;
    canViewAlerts: boolean;
    canActionAlerts: boolean;
    canDecideDirectorQueue: boolean;
    canReviewDisputes: boolean;
  };
}

interface PendingTaskItem {
  entityType: 'commitments' | 'additional_works' | 'overtime_reports';
  entityId: string;
  sequenceNo: number | null;
  reportType?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  durationMinutes?: number | null;
  taskText: string;
  reason: string | null;
  assignedByName: string | null;
  outcome: string | null;
  outcomeReason: string | null;
  isCarryOver: boolean;
  carryOverDaysCount: number;
  weight: WorkWeightCode;
  approvedWeight: WorkWeightCode | null;
  weightApprovalStatus: string;
  weightReviewNote: string | null;
  priorityLevel: 'NORMAL' | 'HIGH';
  isOvertimeClaim: boolean;
  overtimeNote: string | null;
  overtimeWorkDate: string | null;
  overtimeApprovalStatus: string | null;
  isHolidayWorkClaim: boolean;
  holidayWorkNote: string | null;
  holidayApprovalStatus: string | null;
  timeBonusReviewNote: string | null;
  hasRecurringOvertimeWarning: boolean;
  recurringOvertimeCount: number;
  recurringOvertimeWarningText: string | null;
  hasOverlappingOvertimeHours?: boolean;
  overlappingOvertimeNote?: string | null;
  overtimeBonusCoveredByOtherReport?: boolean;
  linkedBlockerId: string | null;
  linkedBlockerCode?: string | null;
  blockerPointsAlreadyEarned?: number;
  hasLinkedBlocker: boolean;
  reviewReasons?: string[];
  exceededSelfHighQuota?: boolean;
  highPriorityReason?: string | null;
  priorityDowngradedToNormal?: boolean;
  projectCode: string | null;
  estimatedPoints: {
    base: number;
    priority: number;
    timeBonus: number;
  };
  noBeforeEvidenceDeclared: boolean;
  beforeEvidences: WorkEvidenceItem[];
  afterEvidences: WorkEvidenceItem[];
}

interface ReviewedTaskItem {
  entityType: 'commitments' | 'additional_works' | 'overtime_reports';
  entityId: string;
  workDate: string;
  sequenceNo: number | null;
  reportType?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  durationMinutes?: number | null;
  taskText: string;
  reason: string | null;
  assignedByName: string | null;
  outcome: string | null;
  outcomeReason: string | null;
  currentWeight: WorkWeightCode;
  weight: WorkWeightCode;
  approvedWeight: WorkWeightCode | null;
  weightApprovalStatus: string;
  weightReviewNote: string | null;
  priorityLevel: 'NORMAL' | 'HIGH';
  hasTimeBonusClaim: boolean;
  isOvertimeClaim: boolean;
  isHolidayWorkClaim: boolean;
  overtimeApprovalStatus: string | null;
  holidayApprovalStatus: string | null;
  totalEarnedPointsForTask: number;
  projectCode: string | null;
  noBeforeEvidenceDeclared: boolean;
  beforeEvidences: WorkEvidenceItem[];
  afterEvidences: WorkEvidenceItem[];
}

interface ReviewedDailyCard {
  dailyRecordId: string;
  workDate: string;
  employee: {
    userId: string;
    fullName: string;
    email: string;
    jobTitle: string;
    division: string;
    divisionLabel: string;
  };
  totalReviewedItems: number;
  items: ReviewedTaskItem[];
}

interface DailyReviewCard {
  dailyRecordId: string;
  workDate: string;
  eodSubmittedAt: string | null;
  employee: {
    userId: string;
    fullName: string;
    email: string;
    jobTitle: string;
    division: string;
    divisionLabel: string;
  };
  pendingWeightCount: number;
  pendingTimeClaimCount: number;
  totalPendingItems: number;
  hasAnyRecurringOvertimeWarning: boolean;
  hasDisplacedCommitmentNotice?: boolean;
  displacedCommitmentNoticeText?: string | null;
  items: PendingTaskItem[];
}

interface IntegrityAlertItem {
  id: string;
  alertType: string;
  status: string;
  workDate: string;
  periodMonth: string;
  summaryTitle: string;
  detailPayload: Record<string, any>;
  reviewNote: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  directorDecisionNote: string | null;
  directorDecidedAt: string | null;
  directorDecidedByName: string | null;
  subject: {
    userId: string;
    fullName: string;
    jobTitle: string;
    division: string | null;
    divisionLabel: string;
  };
}

interface DirectorQueueItem {
  id: string;
  alertType: string;
  status: string;
  workDate: string;
  summaryTitle: string;
  detailPayload: Record<string, any>;
  proposedByName: string;
  proposedAt: string | null;
  headReviewNote: string;
  subject: {
    userId: string;
    fullName: string;
    jobTitle: string;
    divisionLabel: string;
  };
}

interface DisputeItem {
  id: string;
  status: string;
  workDate: string;
  periodMonth: string;
  ledgerEntryId: string | null;
  ledgerEntry: {
    id: string;
    sourceType: string;
    pointsDelta: number;
    reasonCategory: string;
    reasonNote: string;
    status: string;
  } | null;
  disputeReason: string;
  evidenceUrl: string | null;
  assignedReviewerName: string | null;
  reviewerNote: string | null;
  reviewedAt: string | null;
  escalationReason: string | null;
  pointsAdjustmentDelta: number;
  createdAt: string;
  requester: {
    userId: string;
    fullName: string;
    jobTitle: string;
    divisionLabel: string;
  };
}

const route = useRoute();
const router = useRouter();

const WEIGHT_LABELS: Record<WorkWeightCode, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  VERY_HIGH: 'Very High',
};

const WEIGHT_OPTIONS: WorkWeightCode[] = ['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH'];

const OUTCOME_LABELS: Record<string, string> = {
  COMPLETED: 'Selesai',
  PARTIALLY_COMPLETED: 'Sebagian',
  NOT_COMPLETED: 'Belum Selesai',
  CANCELLED: 'Dibatalkan',
  ADDITIONAL_PROGRESS: 'Progres Tambahan Lembur',
  UNRESOLVED_ATTEMPT: 'Belum Tuntas (Sudah Dicoba)',
};

const ADDITIONAL_REASON_LABELS: Record<string, string> = {
  NEWLY_ASSIGNED: 'Penugasan Baru dari Atasan',
  MISSED_IN_PLANNING: 'Tugas Terlewat Dicatat Pagi',
  MORNING_CUTOFF_MISSED: 'Komitmen Pagi Terlewat',
  PRIORITY_CHANGE: 'Perubahan Prioritas Kerja',
  OPERATIONAL_INCIDENT: 'Perbaikan Error / Bug Kritis',
  OTHER: 'Kebutuhan Operasional Lainnya',
};

const ALERT_TYPE_LABELS: Record<string, string> = {
  HIDDEN_RISK: 'Indikasi Risiko Disembunyikan',
  CANCELLED_AFTER_PARTIAL_3X: 'Pembatalan Berulang Setelah Cicilan',
  LOW_TASK_SPLITTING: 'Pecahan Tugas Low Berlebihan',
  ABNORMAL_HEAVY_RATIO: 'Porsi Bobot Tinggi Tidak Wajar',
  SUPPORT_PAIR_4X: 'Pasangan Bantuan Berulang (≥ 4x/Bulan)',
};

const ALERT_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  OPEN: { label: 'Menunggu Tindak Lanjut', cls: 'amber' },
  DISMISSED_VALID: { label: 'Ditutup (Wajar · 0 Poin)', cls: 'green' },
  PENALIZED_20: { label: 'Potongan Integritas (-20)', cls: 'red' },
  PENALIZED_25: { label: 'Potongan Head (-25)', cls: 'red' },
  PENDING_DIRECTOR_50: { label: 'Menunggu Keputusan Direktur (-50)', cls: 'amber' },
  PENALIZED_50: { label: 'Potongan Berat Direktur (-50)', cls: 'red' },
  DIRECTOR_REJECTED: { label: 'Usulan -50 Ditolak Direktur', cls: 'neutral' },
};

const DISPUTE_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  OPEN: { label: 'Menunggu Pemeriksaan', cls: 'amber' },
  ESCALATED: { label: 'Dieskalasi (Banding)', cls: 'red' },
  RESOLVED_ACCEPTED: { label: 'Klarifikasi Diterima', cls: 'green' },
  RESOLVED_REJECTED: { label: 'Klarifikasi Ditolak', cls: 'neutral' },
  ESCALATION_ACCEPTED: { label: 'Banding Diterima', cls: 'green' },
  ESCALATION_REJECTED: { label: 'Banding Ditolak', cls: 'neutral' },
};

const activeTab = ref<ReviewTab>('daily');
const loading = ref(false);
const busyKey = ref<string | null>(null);
const searchQuery = ref('');
const alertStatusFilter = ref<'OPEN' | 'ALL'>('OPEN');
const disputeStatusFilter = ref<'ACTIVE' | 'ALL'>('ACTIVE');

const summary = ref<ReviewSummary>({
  pendingCardsCount: 0,
  pendingTasksCount: 0,
  openAlertsCount: 0,
  directorPendingCount: 0,
  openDisputesCount: 0,
  totalActionableCount: 0,
  capabilities: {
    canReviewDaily: true,
    canViewAlerts: false,
    canActionAlerts: false,
    canDecideDirectorQueue: false,
    canReviewDisputes: false,
  },
});

const dailyCards = ref<DailyReviewCard[]>([]);
const dailyViewMode = ref<'pending' | 'reviewed'>('pending');
const reviewedPeriodMonth = ref<string>(
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  })
    .format(new Date())
    .slice(0, 7),
);
const reviewedCards = ref<ReviewedDailyCard[]>([]);
const selectedReviewedDailyRecordId = ref<string | null>(null);
const activeValidationMode = ref<'MODE_1_MANUAL' | 'MODE_2_AI'>('MODE_1_MANUAL');
const selectedDailyRecordId = ref<string | null>(null);
const integrityAlerts = ref<IntegrityAlertItem[]>([]);
const directorItems = ref<DirectorQueueItem[]>([]);
const disputes = ref<DisputeItem[]>([]);

// Modal Revisi / Koreksi Poin Tugas Pasca-Persetujuan (Jenis 1A & 1B — Butir 2.14)
const postReviewAdjustModal = ref<{
  open: boolean;
  item: ReviewedTaskItem | null;
  employeeUserId: string;
  employeeName: string;
  mode: 'TASK_WEIGHT_OR_CLAIM_REVISION' | 'TASK_QUALITY_ADJUSTMENT';
  revisedWeight: WorkWeightCode;
  timeBonusDecision: 'KEEP' | 'APPROVE' | 'REJECT';
  qualityDirection: 'ADD' | 'DEDUCT';
  pointsDelta: number;
  reasonNote: string;
}>({
  open: false,
  item: null,
  employeeUserId: '',
  employeeName: '',
  mode: 'TASK_WEIGHT_OR_CLAIM_REVISION',
  revisedWeight: 'MEDIUM',
  timeBonusDecision: 'KEEP',
  qualityDirection: 'ADD',
  pointsDelta: 5,
  reasonNote: '',
});

const postReviewQualityOptions = computed<number[]>(() => {
  if (postReviewAdjustModal.value.qualityDirection === 'ADD') {
    return [5, 10, 15];
  }
  const earned = postReviewAdjustModal.value.item?.totalEarnedPointsForTask || 0;
  const maxDeduct = Math.floor(earned / 5) * 5;
  const opts: number[] = [];
  for (let v = 5; v <= Math.min(30, maxDeduct); v += 5) {
    opts.push(-v);
  }
  return opts;
});

function openPostReviewAdjustModal(item: ReviewedTaskItem, emp: { userId: string; fullName: string }) {
  postReviewAdjustModal.value = {
    open: true,
    item,
    employeeUserId: emp.userId,
    employeeName: emp.fullName,
    mode: 'TASK_WEIGHT_OR_CLAIM_REVISION',
    revisedWeight: item.currentWeight,
    timeBonusDecision: 'KEEP',
    qualityDirection: 'ADD',
    pointsDelta: 5,
    reasonNote: '',
  };
}

async function submitPostReviewAdjustment() {
  const m = postReviewAdjustModal.value;
  if (!m.item) return;
  if (m.reasonNote.trim().length < 15) {
    showToast('Catatan alasan penyesuaian wajib diisi minimal 15 karakter.', true);
    return;
  }

  const payload: Record<string, any> = {
    targetUserId: m.employeeUserId,
    adjustmentMode: m.mode,
    workDate: m.item.workDate,
    sourceEntityType: m.item.entityType,
    sourceEntityId: m.item.entityId,
    reasonNote: m.reasonNote.trim(),
  };

  if (m.mode === 'TASK_WEIGHT_OR_CLAIM_REVISION') {
    const weightChanged = m.revisedWeight !== m.item.currentWeight;
    const timeChanged = m.item.hasTimeBonusClaim && m.timeBonusDecision !== 'KEEP';
    if (!weightChanged && !timeChanged) {
      showToast('Pilih perubahan bobot baru atau status klaim waktu terlebih dahulu.', true);
      return;
    }
    if (weightChanged) payload.revisedWeight = m.revisedWeight;
    if (timeChanged) payload.timeBonusDecision = m.timeBonusDecision;
  } else {
    if (!m.pointsDelta || m.pointsDelta === 0 || m.pointsDelta % 5 !== 0) {
      showToast('Pilih nilai skala penyesuaian kualitas (kelipatan 5).', true);
      return;
    }
    payload.pointsDelta = Number(m.pointsDelta);
  }

  busyKey.value = `post-adjust:${m.item.entityId}`;
  try {
    const res = await apiClient<{ message?: string }>('/points/team-recap/adjustments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    showToast(res?.data?.message || 'Revisi/koreksi poin tugas berhasil dicatat permanen.');
    postReviewAdjustModal.value.open = false;
    await loadActiveTabData();
  } catch (err: any) {
    showToast(err?.message || 'Gagal mencatat revisi/koreksi poin tugas.', true);
  } finally {
    busyKey.value = null;
  }
}

function setDailyViewMode(mode: 'pending' | 'reviewed') {
  dailyViewMode.value = mode;
  void loadActiveTabData();
}

interface EmployeeReviewGroup {
  userId: string;
  employee: DailyReviewCard['employee'];
  cards: DailyReviewCard[];
  totalPendingWeightCount: number;
  totalPendingTimeClaimCount: number;
  totalOvertimePendingCount: number;
  totalHolidayPendingCount: number;
  attentionCount: number;
}

const groupedDailyEmployees = computed<EmployeeReviewGroup[]>(() => {
  const map = new Map<string, EmployeeReviewGroup>();
  for (const card of dailyCards.value) {
    const uid = card.employee.userId;
    const overtimeCount = (card.items || []).filter(
      (i) => i.overtimeApprovalStatus === 'PENDING',
    ).length;
    const holidayCount = (card.items || []).filter(
      (i) => i.holidayApprovalStatus === 'PENDING',
    ).length;
    const attCount = getAttentionItems(card).length;
    const existing = map.get(uid);
    if (existing) {
      existing.cards.push(card);
      existing.totalPendingWeightCount += card.pendingWeightCount;
      existing.totalPendingTimeClaimCount += card.pendingTimeClaimCount;
      existing.totalOvertimePendingCount += overtimeCount;
      existing.totalHolidayPendingCount += holidayCount;
      existing.attentionCount += attCount;
    } else {
      map.set(uid, {
        userId: uid,
        employee: card.employee,
        cards: [card],
        totalPendingWeightCount: card.pendingWeightCount,
        totalPendingTimeClaimCount: card.pendingTimeClaimCount,
        totalOvertimePendingCount: overtimeCount,
        totalHolidayPendingCount: holidayCount,
        attentionCount: attCount,
      });
    }
  }
  return Array.from(map.values());
});

const selectedDailyCard = computed<DailyReviewCard | null>(() => {
  if (dailyCards.value.length === 0) return null;
  if (selectedDailyRecordId.value) {
    const found = dailyCards.value.find(
      (c) => c.dailyRecordId === selectedDailyRecordId.value,
    );
    if (found) return found;
  }
  return dailyCards.value[0] || null;
});

const selectedEmployeeGroup = computed<EmployeeReviewGroup | null>(() => {
  const current = selectedDailyCard.value;
  if (!current) return groupedDailyEmployees.value[0] || null;
  return (
    groupedDailyEmployees.value.find((g) => g.userId === current.employee.userId) ||
    groupedDailyEmployees.value[0] ||
    null
  );
});

function selectDailyCard(dailyRecordId: string) {
  selectedDailyRecordId.value = dailyRecordId;
}

function selectEmployeeGroup(group: EmployeeReviewGroup) {
  const alreadySelectedInGroup = group.cards.some(
    (c) => c.dailyRecordId === selectedDailyCard.value?.dailyRecordId,
  );
  if (!alreadySelectedInGroup && group.cards[0]) {
    selectedDailyRecordId.value = group.cards[0].dailyRecordId;
  }
}

interface ReviewedEmployeeGroup {
  userId: string;
  employee: ReviewedDailyCard['employee'];
  cards: ReviewedDailyCard[];
  totalReviewedItems: number;
  totalPointsEarned: number;
}

const groupedReviewedEmployees = computed<ReviewedEmployeeGroup[]>(() => {
  const map = new Map<string, ReviewedEmployeeGroup>();
  for (const card of reviewedCards.value) {
    const uid = card.employee.userId;
    const cardPoints = (card.items || []).reduce(
      (sum, item) => sum + Number(item.totalEarnedPointsForTask || 0),
      0,
    );
    const existing = map.get(uid);
    if (existing) {
      existing.cards.push(card);
      existing.totalReviewedItems += card.totalReviewedItems || card.items.length;
      existing.totalPointsEarned += cardPoints;
    } else {
      map.set(uid, {
        userId: uid,
        employee: card.employee,
        cards: [card],
        totalReviewedItems: card.totalReviewedItems || card.items.length,
        totalPointsEarned: cardPoints,
      });
    }
  }
  return Array.from(map.values());
});

const selectedReviewedCard = computed<ReviewedDailyCard | null>(() => {
  if (reviewedCards.value.length === 0) return null;
  if (selectedReviewedDailyRecordId.value) {
    const found = reviewedCards.value.find(
      (c) => c.dailyRecordId === selectedReviewedDailyRecordId.value,
    );
    if (found) return found;
  }
  return reviewedCards.value[0] || null;
});

const selectedReviewedEmployeeGroup = computed<ReviewedEmployeeGroup | null>(() => {
  const current = selectedReviewedCard.value;
  if (!current) return groupedReviewedEmployees.value[0] || null;
  return (
    groupedReviewedEmployees.value.find((g) => g.userId === current.employee.userId) ||
    groupedReviewedEmployees.value[0] ||
    null
  );
});

function selectReviewedDailyCard(dailyRecordId: string) {
  selectedReviewedDailyRecordId.value = dailyRecordId;
}

function selectReviewedEmployeeGroup(group: ReviewedEmployeeGroup) {
  const alreadySelectedInGroup = group.cards.some(
    (c) => c.dailyRecordId === selectedReviewedCard.value?.dailyRecordId,
  );
  if (!alreadySelectedInGroup && group.cards[0]) {
    selectedReviewedDailyRecordId.value = group.cards[0].dailyRecordId;
  }
}

function getReviewedCardPoints(card: ReviewedDailyCard): number {
  return (card.items || []).reduce(
    (sum, item) => sum + Number(item.totalEarnedPointsForTask || 0),
    0,
  );
}

function formatGroupTimeClaimPillLabel(group: EmployeeReviewGroup): string {
  if (group.totalOvertimePendingCount > 0 && group.totalHolidayPendingCount === 0) {
    return `${group.totalOvertimePendingCount} Klaim Lembur`;
  }
  if (group.totalHolidayPendingCount > 0 && group.totalOvertimePendingCount === 0) {
    return `${group.totalHolidayPendingCount} Kerja Tanggal Merah`;
  }
  return `${group.totalPendingTimeClaimCount} Lembur/Tanggal Merah`;
}

function isItemNeedsAttention(item: PendingTaskItem): boolean {
  return Boolean(
    (item.exceededSelfHighQuota && item.priorityLevel === 'HIGH') ||
      item.hasRecurringOvertimeWarning,
  );
}

function getAttentionItems(card: DailyReviewCard): Array<{
  orderNo: number;
  entityId: string;
  reasonText: string;
}> {
  const result: Array<{ orderNo: number; entityId: string; reasonText: string }> = [];
  (card.items || []).forEach((item, idx) => {
    const reasons: string[] = [];
    if (item.exceededSelfHighQuota && item.priorityLevel === 'HIGH') {
      reasons.push('Melebihi batas harian Prioritas Tinggi pilihan sendiri');
    }
    if (item.hasRecurringOvertimeWarning) {
      reasons.push('Lembur/Tanggal Merah berulang pada tugas berlanjut');
    }
    if (reasons.length > 0) {
      result.push({
        orderNo: idx + 1,
        entityId: item.entityId,
        reasonText: reasons.join(' & '),
      });
    }
  });
  return result;
}

const selectedAttentionItems = computed(() =>
  selectedDailyCard.value ? getAttentionItems(selectedDailyCard.value) : [],
);

function formatTimeClaimPillLabel(card: DailyReviewCard): string {
  const overtimeCount = (card.items || []).filter(
    (i) => i.overtimeApprovalStatus === 'PENDING',
  ).length;
  const holidayCount = (card.items || []).filter(
    (i) => i.holidayApprovalStatus === 'PENDING',
  ).length;
  if (overtimeCount > 0 && holidayCount === 0) {
    return `${overtimeCount} Klaim Lembur`;
  }
  if (holidayCount > 0 && overtimeCount === 0) {
    return `${holidayCount} Kerja Tanggal Merah`;
  }
  return `${card.pendingTimeClaimCount} Lembur/Tanggal Merah`;
}

function scrollToTaskItem(entityId: string) {
  if (typeof document === 'undefined') return;
  const el = document.querySelector(`[data-testid="task-item-${entityId}"]`);
  el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
}

function getEffectiveReviewReasons(item: PendingTaskItem): string[] {
  if (Array.isArray(item.reviewReasons) && item.reviewReasons.length > 0) {
    return item.reviewReasons;
  }
  const reasons: string[] = [];
  const effectiveWeight = item.approvedWeight || item.weight;
  if (item.weightApprovalStatus === 'PENDING') {
    let special = false;
    if (effectiveWeight === 'VERY_HIGH') {
      reasons.push('Bobot Very High wajib diperiksa atasan');
      special = true;
    }
    if (item.exceededSelfHighQuota && item.priorityLevel === 'HIGH') {
      reasons.push('Melebihi batas harian Prioritas Tinggi pilihan sendiri');
      special = true;
    }
    if (!special) {
      reasons.push('Kesesuaian bobot harian (Mode Manual Atasan)');
    }
  }
  if (item.overtimeApprovalStatus === 'PENDING') {
    reasons.push(`Klaim Lembur (+${policyTimeBonus.value.overtimeBonusPoints} poin)`);
  }
  if (item.holidayApprovalStatus === 'PENDING') {
    reasons.push(`Klaim Kerja Tanggal Merah (+${policyTimeBonus.value.holidayWorkBonusPoints} poin)`);
  }
  if (item.hasRecurringOvertimeWarning) {
    reasons.push('Klaim lembur/tanggal merah berulang pada tugas berlanjut');
  }
  return reasons.length > 0 ? reasons : ['Pemeriksaan pengajuan harian'];
}

function getDisplayBlockerCode(item: PendingTaskItem): string {
  if (item.linkedBlockerCode) return item.linkedBlockerCode;
  if (item.linkedBlockerId) {
    return `#BLK-${String(item.linkedBlockerId).slice(0, 6).toUpperCase()}`;
  }
  return '#BLK';
}

// Toast state
const toastMessage = ref('');
const errorMessage = ref('');
const policyTimeBonus = ref({
  overtimeBonusPoints: 5,
  holidayWorkBonusPoints: 5,
});
let toastTimer: ReturnType<typeof setTimeout> | null = null;

function getItemTimeBonusPoints(item: PendingTaskItem): number {
  if (item.estimatedPoints?.timeBonus > 0) {
    return item.estimatedPoints.timeBonus;
  }
  return item.isHolidayWorkClaim
    ? policyTimeBonus.value.holidayWorkBonusPoints
    : policyTimeBonus.value.overtimeBonusPoints;
}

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

// Modal Revisi Bobot
const reviseModal = ref<{
  open: boolean;
  item: PendingTaskItem | null;
  employeeName: string;
  revisedWeight: WorkWeightCode;
  note: string;
  saveAsDivisionExample: boolean;
}>({
  open: false,
  item: null,
  employeeName: '',
  revisedWeight: 'MEDIUM',
  note: '',
  saveAsDivisionExample: false,
});

// Modal Tolak Klaim Lembur / Tanggal Merah
const rejectTimeModal = ref<{
  open: boolean;
  item: PendingTaskItem | null;
  employeeName: string;
  note: string;
}>({
  open: false,
  item: null,
  employeeName: '',
  note: '',
});

// Modal Aksi Sorotan Integritas (Tab 2)
const alertActionModal = ref<{
  open: boolean;
  alert: IntegrityAlertItem | null;
  action:
    | 'DISMISS_REASONABLE'
    | 'PENALTY_HIDDEN_RISK_25'
    | 'PROPOSE_HIDDEN_RISK_50'
    | 'PENALTY_INTEGRITY_20';
  actionTitle: string;
  note: string;
}>({
  open: false,
  alert: null,
  action: 'DISMISS_REASONABLE',
  actionTitle: '',
  note: '',
});

// Modal Keputusan Direktur (Tab 3)
const directorModal = ref<{
  open: boolean;
  item: DirectorQueueItem | null;
  decision: 'APPROVE_50' | 'DOWNGRADE_TO_25' | 'REJECT_DISMISS';
  decisionTitle: string;
  note: string;
}>({
  open: false,
  item: null,
  decision: 'APPROVE_50',
  decisionTitle: '',
  note: '',
});

// Modal Klarifikasi & Banding Poin (Tab 4)
const disputeModal = ref<{
  open: boolean;
  dispute: DisputeItem | null;
  decision: 'ACCEPT' | 'REJECT';
  note: string;
}>({
  open: false,
  dispute: null,
  decision: 'ACCEPT',
  note: '',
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

function getWeightBadgeClass(w?: string | null): string {
  switch (w) {
    case 'LOW':
      return 'badge-weight-low';
    case 'MEDIUM':
      return 'badge-weight-medium';
    case 'HIGH':
      return 'badge-weight-high';
    case 'VERY_HIGH':
      return 'badge-weight-very-high';
    default:
      return 'badge-weight-medium';
  }
}

async function loadSummary() {
  try {
    const res = await apiClient<ReviewSummary>('/points/reviews/summary');
    if (res?.data) {
      summary.value = res.data;
    }
  } catch {
    // Tetap gunakan ringkasan bawaan bila endpoint belum tersedia
  }
}

async function loadActiveTabData() {
  loading.value = true;
  try {
    if (activeTab.value === 'daily') {
      if (dailyViewMode.value === 'reviewed') {
        const qs = new URLSearchParams({ periodMonth: reviewedPeriodMonth.value });
        if (searchQuery.value.trim()) qs.set('search', searchQuery.value.trim());
        const res = await apiClient<{
          cards: ReviewedDailyCard[];
          policyTimeBonus?: { overtimeBonusPoints: number; holidayWorkBonusPoints: number };
        }>(`/points/reviews/reviewed?${qs.toString()}`);
        reviewedCards.value = Array.isArray(res?.data?.cards) ? res.data.cards : [];
        if (
          !selectedReviewedDailyRecordId.value ||
          !reviewedCards.value.some((c) => c.dailyRecordId === selectedReviewedDailyRecordId.value)
        ) {
          selectedReviewedDailyRecordId.value = reviewedCards.value[0]?.dailyRecordId || null;
        }
        if (res?.data?.policyTimeBonus) {
          policyTimeBonus.value = {
            overtimeBonusPoints: Number(res.data.policyTimeBonus.overtimeBonusPoints ?? 5),
            holidayWorkBonusPoints: Number(res.data.policyTimeBonus.holidayWorkBonusPoints ?? 5),
          };
        }
      } else {
        const qs = new URLSearchParams();
        if (searchQuery.value.trim()) qs.set('search', searchQuery.value.trim());
        const res = await apiClient<{
          validationMode?: 'MODE_1_MANUAL' | 'MODE_2_AI';
          cards: DailyReviewCard[];
          policyTimeBonus?: { overtimeBonusPoints: number; holidayWorkBonusPoints: number };
        }>(`/points/reviews/pending${qs.toString() ? `?${qs.toString()}` : ''}`);
        activeValidationMode.value =
          res?.data?.validationMode === 'MODE_2_AI' ? 'MODE_2_AI' : 'MODE_1_MANUAL';
        dailyCards.value = Array.isArray(res?.data?.cards) ? res.data.cards : [];
        if (
          !selectedDailyRecordId.value ||
          !dailyCards.value.some((c) => c.dailyRecordId === selectedDailyRecordId.value)
        ) {
          selectedDailyRecordId.value = dailyCards.value[0]?.dailyRecordId ?? null;
        }
        if (res?.data?.policyTimeBonus) {
          policyTimeBonus.value = {
            overtimeBonusPoints: Number(res.data.policyTimeBonus.overtimeBonusPoints ?? 5),
            holidayWorkBonusPoints: Number(res.data.policyTimeBonus.holidayWorkBonusPoints ?? 5),
          };
        }
      }
    } else if (activeTab.value === 'alerts' && summary.value.capabilities.canViewAlerts) {
      const res = await apiClient<{ alerts: IntegrityAlertItem[] }>(
        `/points/reviews/alerts?status=${alertStatusFilter.value}`,
      );
      integrityAlerts.value = Array.isArray(res?.data?.alerts) ? res.data.alerts : [];
    } else if (
      activeTab.value === 'director' &&
      summary.value.capabilities.canDecideDirectorQueue
    ) {
      const res = await apiClient<{ items: DirectorQueueItem[] }>(
        '/points/reviews/director-queue',
      );
      directorItems.value = Array.isArray(res?.data?.items) ? res.data.items : [];
    } else if (activeTab.value === 'disputes' && summary.value.capabilities.canReviewDisputes) {
      const res = await apiClient<{ disputes: DisputeItem[] }>(
        `/points/reviews/disputes?status=${disputeStatusFilter.value}`,
      );
      disputes.value = Array.isArray(res?.data?.disputes) ? res.data.disputes : [];
    }
  } catch (err: any) {
    showToast(err?.message || 'Gagal memuat data pemeriksaan poin.', true);
  } finally {
    loading.value = false;
  }
}

async function refreshAll() {
  await loadSummary();
  await loadActiveTabData();
}

function selectTab(tab: ReviewTab) {
  activeTab.value = tab;
  if (route.query.tab !== tab) {
    void router.replace({ query: { ...route.query, tab } });
  }
  void loadActiveTabData();
}

async function handleApproveWeight(item: PendingTaskItem) {
  busyKey.value = `weight:${item.entityId}`;
  try {
    const res = await apiClient<{ message?: string }>(
      `/points/reviews/tasks/${item.entityType}/${item.entityId}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({ weightDecision: 'APPROVE' }),
      },
    );
    showToast(res?.data?.message || 'Bobot tugas disetujui.');
    await refreshAll();
  } catch (err: any) {
    showToast(err?.message || 'Gagal menyetujui bobot tugas.', true);
  } finally {
    busyKey.value = null;
  }
}

function openReviseWeightModal(item: PendingTaskItem, employeeName: string) {
  reviseModal.value = {
    open: true,
    item,
    employeeName,
    revisedWeight: item.approvedWeight || item.weight || 'MEDIUM',
    note: '',
    saveAsDivisionExample: false,
  };
}

async function submitReviseWeight() {
  const m = reviseModal.value;
  if (!m.item) return;
  if (m.note.trim().length < 5) {
    showToast('Catatan alasan revisi bobot wajib diisi minimal 5 karakter.', true);
    return;
  }

  busyKey.value = `revise:${m.item.entityId}`;
  try {
    const res = await apiClient<{ message?: string; savedExampleId?: string | null }>(
      `/points/reviews/tasks/${m.item.entityType}/${m.item.entityId}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({
          weightDecision: 'REVISE',
          revisedWeight: m.revisedWeight,
          weightReviewNote: m.note.trim(),
          saveAsDivisionExample: m.saveAsDivisionExample,
        }),
      },
    );
    const exNote = res?.data?.savedExampleId
      ? ' Contoh tugas juga ditambahkan ke daftar acuan divisi.'
      : '';
    showToast((res?.data?.message || 'Revisi bobot tersimpan.') + exNote);
    reviseModal.value.open = false;
    await refreshAll();
  } catch (err: any) {
    showToast(err?.message || 'Gagal menyimpan revisi bobot.', true);
  } finally {
    busyKey.value = null;
  }
}

async function handleDowngradePriority(item: PendingTaskItem) {
  busyKey.value = `downgrade:${item.entityId}`;
  try {
    const res = await apiClient<{ message?: string }>(
      `/points/reviews/tasks/${item.entityType}/${item.entityId}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({ priorityDecision: 'DOWNGRADE_TO_NORMAL' }),
      },
    );
    showToast(res?.data?.message || 'Tingkat prioritas berhasil diturunkan menjadi Normal.');
    await refreshAll();
  } catch (err: any) {
    showToast(err?.message || 'Gagal menurunkan tingkat prioritas.', true);
  } finally {
    busyKey.value = null;
  }
}

async function handleApproveTimeBonus(item: PendingTaskItem) {
  busyKey.value = `time:${item.entityId}`;
  try {
    const res = await apiClient<{ message?: string }>(
      `/points/reviews/tasks/${item.entityType}/${item.entityId}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({ timeBonusDecision: 'APPROVE' }),
      },
    );
    showToast(res?.data?.message || 'Klaim tambahan poin waktu kerja disetujui.');
    await refreshAll();
  } catch (err: any) {
    showToast(err?.message || 'Gagal menyetujui klaim waktu.', true);
  } finally {
    busyKey.value = null;
  }
}

function openRejectTimeModal(item: PendingTaskItem, employeeName: string) {
  rejectTimeModal.value = {
    open: true,
    item,
    employeeName,
    note: '',
  };
}

async function submitRejectTimeBonus() {
  const m = rejectTimeModal.value;
  if (!m.item) return;
  if (m.note.trim().length < 5) {
    showToast('Catatan alasan penolakan klaim wajib diisi minimal 5 karakter.', true);
    return;
  }

  busyKey.value = `time-reject:${m.item.entityId}`;
  try {
    const res = await apiClient<{ message?: string }>(
      `/points/reviews/tasks/${m.item.entityType}/${m.item.entityId}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({
          timeBonusDecision: 'REJECT',
          timeBonusReviewNote: m.note.trim(),
        }),
      },
    );
    showToast(res?.data?.message || 'Klaim tambahan waktu ditolak.');
    rejectTimeModal.value.open = false;
    await refreshAll();
  } catch (err: any) {
    showToast(err?.message || 'Gagal menolak klaim waktu.', true);
  } finally {
    busyKey.value = null;
  }
}

async function handleApproveAllCard(card: DailyReviewCard) {
  busyKey.value = `approve-all:${card.dailyRecordId}`;
  try {
    const res = await apiClient<{ message?: string }>(
      `/points/reviews/daily-records/${card.dailyRecordId}/approve-all`,
      { method: 'POST' },
    );
    showToast(res?.data?.message || `Seluruh pengajuan ${card.employee.fullName} disetujui.`);
    await refreshAll();
  } catch (err: any) {
    showToast(err?.message || 'Gagal menyetujui sekaligus kartu harian ini.', true);
  } finally {
    busyKey.value = null;
  }
}

function openAlertActionModal(
  alert: IntegrityAlertItem,
  action:
    | 'DISMISS_REASONABLE'
    | 'PENALTY_HIDDEN_RISK_25'
    | 'PROPOSE_HIDDEN_RISK_50'
    | 'PENALTY_INTEGRITY_20',
  actionTitle: string,
) {
  alertActionModal.value = {
    open: true,
    alert,
    action,
    actionTitle,
    note: '',
  };
}

async function submitAlertAction() {
  const m = alertActionModal.value;
  if (!m.alert) return;
  if (m.note.trim().length < 10) {
    showToast('Catatan alasan keputusan wajib diisi minimal 10 karakter.', true);
    return;
  }

  busyKey.value = `alert:${m.alert.id}`;
  try {
    const res = await apiClient<{ message?: string }>(
      `/points/reviews/alerts/${m.alert.id}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify({
          action: m.action,
          reviewNote: m.note.trim(),
        }),
      },
    );
    showToast(res?.data?.message || 'Keputusan peringatan berhasil disimpan.');
    alertActionModal.value.open = false;
    await refreshAll();
  } catch (err: any) {
    showToast(err?.message || 'Gagal memproses peringatan.', true);
  } finally {
    busyKey.value = null;
  }
}

function openDirectorDecisionModal(
  item: DirectorQueueItem,
  decision: 'APPROVE_50' | 'DOWNGRADE_TO_25' | 'REJECT_DISMISS',
  decisionTitle: string,
) {
  directorModal.value = {
    open: true,
    item,
    decision,
    decisionTitle,
    note: '',
  };
}

async function submitDirectorDecision() {
  const m = directorModal.value;
  if (!m.item) return;
  if (m.note.trim().length < 10) {
    showToast('Catatan keputusan Direktur wajib diisi minimal 10 karakter.', true);
    return;
  }

  busyKey.value = `director:${m.item.id}`;
  try {
    const res = await apiClient<{ message?: string }>(
      `/points/reviews/alerts/${m.item.id}/director-decision`,
      {
        method: 'POST',
        body: JSON.stringify({
          decision: m.decision,
          directorNote: m.note.trim(),
        }),
      },
    );
    showToast(res?.data?.message || 'Keputusan Direktur berhasil disimpan.');
    directorModal.value.open = false;
    await refreshAll();
  } catch (err: any) {
    showToast(err?.message || 'Gagal menyimpan keputusan Direktur.', true);
  } finally {
    busyKey.value = null;
  }
}

function openDisputeDecisionModal(dispute: DisputeItem, decision: 'ACCEPT' | 'REJECT') {
  disputeModal.value = {
    open: true,
    dispute,
    decision,
    note: '',
  };
}

async function submitDisputeDecision() {
  const m = disputeModal.value;
  if (!m.dispute) return;
  if (m.note.trim().length < 10) {
    showToast('Catatan pemeriksaan klarifikasi wajib diisi minimal 10 karakter.', true);
    return;
  }

  busyKey.value = `dispute:${m.dispute.id}`;
  try {
    const res = await apiClient<{ message?: string }>(
      `/points/reviews/disputes/${m.dispute.id}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({
          decision: m.decision,
          reviewerNote: m.note.trim(),
        }),
      },
    );
    showToast(res?.data?.message || 'Keputusan klarifikasi berhasil disimpan.');
    disputeModal.value.open = false;
    await refreshAll();
  } catch (err: any) {
    showToast(err?.message || 'Gagal memproses klarifikasi poin.', true);
  } finally {
    busyKey.value = null;
  }
}

const visibleTabs = computed(() => {
  const tabs: Array<{ key: ReviewTab; label: string; count: number }> = [];
  if (summary.value.capabilities.canReviewDaily) {
    tabs.push({
      key: 'daily',
      label: 'Pemeriksaan Harian',
      count: summary.value.pendingCardsCount,
    });
  }
  if (summary.value.capabilities.canViewAlerts) {
    tabs.push({
      key: 'alerts',
      label: 'Peringatan & Sorotan',
      count: summary.value.openAlertsCount,
    });
  }
  if (summary.value.capabilities.canDecideDirectorQueue) {
    tabs.push({
      key: 'director',
      label: 'Menunggu Keputusan Direktur',
      count: summary.value.directorPendingCount,
    });
  }
  if (summary.value.capabilities.canReviewDisputes) {
    tabs.push({
      key: 'disputes',
      label: 'Klarifikasi & Banding Poin',
      count: summary.value.openDisputesCount,
    });
  }
  if (tabs.length === 0) {
    tabs.push({
      key: 'daily',
      label: 'Pemeriksaan Harian',
      count: summary.value.pendingCardsCount,
    });
  }
  return tabs;
});

watch(alertStatusFilter, () => {
  if (activeTab.value === 'alerts') void loadActiveTabData();
});

watch(disputeStatusFilter, () => {
  if (activeTab.value === 'disputes') void loadActiveTabData();
});

onMounted(async () => {
  await loadSummary();
  const qTab = String(route.query.tab || '').toLowerCase();
  if (qTab === 'director' && summary.value.capabilities.canDecideDirectorQueue) {
    activeTab.value = 'director';
  } else if (qTab === 'alerts' && summary.value.capabilities.canViewAlerts) {
    activeTab.value = 'alerts';
  } else if (qTab === 'disputes' && summary.value.capabilities.canReviewDisputes) {
    activeTab.value = 'disputes';
  } else if (!visibleTabs.value.some((t) => t.key === activeTab.value)) {
    activeTab.value = visibleTabs.value[0]?.key || 'daily';
  }
  await loadActiveTabData();
});
</script>

<template>
  <div class="page-wrap">
    <TopBar breadcrumb="Management / Pemeriksaan Poin Tim" />
    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = ''"
      @clear-error="errorMessage = ''"
    />

    <div class="page-content">
      <header class="page-header">
        <div>
          <span class="eyebrow">PERSETUJUAN &amp; PENGAWASAN POIN TIM</span>
          <h1>Pemeriksaan Poin Tim</h1>
          <p class="subtitle">
            Periksa bobot hasil kerja harian, klaim Lembur atau Kerja Tanggal Merah secara terpisah, tindak lanjuti peringatan integritas, serta putuskan klarifikasi poin anggota tim Anda.
          </p>
        </div>
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="loading"
          data-testid="refresh-point-reviews-btn"
          @click="refreshAll"
        >
          <RefreshCw :size="15" :class="{ spin: loading }" />
          <span>Muat Ulang</span>
        </button>
      </header>

      <!-- Ringkasan Antrean -->
      <section class="summary-grid" data-testid="point-reviews-summary">
        <div class="summary-card">
          <div class="sc-label">Kartu Harian Menunggu</div>
          <div class="sc-val-row">
            <strong class="sc-val">{{ summary.pendingCardsCount }}</strong>
            <span class="sc-unit">karyawan · {{ summary.pendingTasksCount }} tugas</span>
          </div>
        </div>
        <div class="summary-card" v-if="summary.capabilities.canViewAlerts">
          <div class="sc-label">Sorotan Integritas Aktif</div>
          <div class="sc-val-row">
            <strong class="sc-val" :class="summary.openAlertsCount > 0 ? 'text-amber' : ''">
              {{ summary.openAlertsCount }}
            </strong>
            <span class="sc-unit">perlu dicek pimpinan</span>
          </div>
        </div>
        <div class="summary-card" v-if="summary.capabilities.canDecideDirectorQueue">
          <div class="sc-label">Usulan -50 Menunggu Direktur</div>
          <div class="sc-val-row">
            <strong class="sc-val" :class="summary.directorPendingCount > 0 ? 'text-red' : ''">
              {{ summary.directorPendingCount }}
            </strong>
            <span class="sc-unit">perlu keputusan final</span>
          </div>
        </div>
        <div class="summary-card" v-if="summary.capabilities.canReviewDisputes">
          <div class="sc-label">Klarifikasi &amp; Banding Aktif</div>
          <div class="sc-val-row">
            <strong class="sc-val">{{ summary.openDisputesCount }}</strong>
            <span class="sc-unit">batas 2 hari kerja</span>
          </div>
        </div>
      </section>

      <!-- Tab Navigasi -->
      <nav class="tabs-bar" aria-label="Tab Pemeriksaan Poin Tim" data-testid="point-reviews-tabs">
        <button
          v-for="t in visibleTabs"
          :key="t.key"
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === t.key }"
          :data-testid="`tab-${t.key}`"
          @click="selectTab(t.key)"
        >
          <span>{{ t.label }}</span>
          <span v-if="t.count > 0" class="tab-count">{{ t.count }}</span>
        </button>
      </nav>

      <!-- TAB 1: PEMERIKSAAN HARIAN -->
      <section v-if="activeTab === 'daily'" data-testid="daily-reviews-panel">
        <!-- Butir 2.11: Keterangan Mode Pemeriksaan Aktif -->
        <div
          class="validation-mode-banner"
          role="status"
          data-testid="review-validation-mode-banner"
        >
          <ShieldAlert :size="15" />
          <span v-if="activeValidationMode === 'MODE_2_AI'">
            Mode aktif: <strong>Bantuan AI</strong> — tugas biasa yang sesuai saran AI sudah otomatis sah; daftar di bawah hanya menampilkan pengajuan yang memerlukan pengecekan atasan.
          </span>
          <span v-else>
            Mode aktif: <strong>Pemeriksaan Manual Atasan</strong> — seluruh pengajuan bobot pekerjaan dan klaim lembur/tanggal merah tim masuk ke antrean ini untuk disetujui atau disesuaikan bobotnya.
          </span>
        </div>

        <!-- Butir 2.14: Switch Menunggu Pemeriksaan vs Sudah Diperiksa (Bulan Ini) -->
        <div class="daily-subview-bar" data-testid="daily-subview-bar">
          <div class="filter-pills">
            <button
              type="button"
              class="filter-pill"
              :class="{ active: dailyViewMode === 'pending' }"
              data-testid="daily-mode-pending-btn"
              @click="setDailyViewMode('pending')"
            >
              Menunggu Pemeriksaan ({{ summary.pendingCardsCount }})
            </button>
            <button
              type="button"
              class="filter-pill"
              :class="{ active: dailyViewMode === 'reviewed' }"
              data-testid="daily-mode-reviewed-btn"
              @click="setDailyViewMode('reviewed')"
            >
              Sudah Diperiksa (Bulan Ini)
            </button>
          </div>

          <div v-if="dailyViewMode === 'reviewed'" class="reviewed-filter-controls">
            <label class="reviewed-month-label" for="reviewed-month-picker">Periode:</label>
            <input
              id="reviewed-month-picker"
              v-model="reviewedPeriodMonth"
              type="month"
              class="input-control-sm"
              aria-label="Pilih Bulan Tugas Sudah Diperiksa"
              data-testid="reviewed-month-input"
              @change="loadActiveTabData"
            />
          </div>
        </div>

        <div v-if="loading" class="empty-state">
          <Clock :size="24" />
          <p>Memuat daftar pengajuan poin harian...</p>
        </div>

        <!-- MODE SUDAH DIPERIKSA (BULAN INI) — TATA LETAK 2 KOLOM SERAGAM -->
        <template v-else-if="dailyViewMode === 'reviewed'">
          <div v-if="reviewedCards.length === 0" class="empty-state" data-testid="empty-reviewed-cards">
            <div v-if="searchQuery.trim()" class="empty-search-bar">
              <input
                v-model="searchQuery"
                type="text"
                class="input-control"
                placeholder="Cari nama karyawan, jabatan, atau divisi..."
                @keyup.enter="loadActiveTabData"
              />
              <button type="button" class="btn btn-secondary btn-sm" @click="loadActiveTabData">
                Cari
              </button>
            </div>
            <CheckCircle2 :size="28" class="text-green" />
            <h3>Belum Ada Tugas yang Sudah Diperiksa</h3>
            <p>Belum ditemukan tugas tim yang sudah selesai diputuskan pada bulan {{ reviewedPeriodMonth }}.</p>
          </div>

          <div v-else class="daily-split-layout" data-testid="reviewed-daily-list">
            <!-- Kolom Kiri: Pencarian + Daftar Karyawan (1 Baris Unik per Karyawan) -->
            <aside class="daily-master-col" data-testid="reviewed-master-list">
              <div class="master-search-row">
                <div class="search-box">
                  <Search :size="15" />
                  <input
                    v-model="searchQuery"
                    type="text"
                    placeholder="Cari nama, jabatan, divisi..."
                    @keyup.enter="loadActiveTabData"
                  />
                </div>
                <button type="button" class="btn btn-secondary btn-sm" @click="loadActiveTabData">
                  Cari
                </button>
              </div>

              <div class="master-list-scroll">
                <button
                  v-for="group in groupedReviewedEmployees"
                  :key="group.userId"
                  type="button"
                  class="master-queue-item"
                  :class="{ active: selectedReviewedEmployeeGroup?.userId === group.userId }"
                  :data-testid="`reviewed-queue-item-${group.cards[0].dailyRecordId}`"
                  @click="selectReviewedEmployeeGroup(group)"
                >
                  <div class="mqi-top">
                    <strong class="mqi-name">{{ group.employee.fullName }}</strong>
                    <span class="mqi-date">
                      {{
                        group.cards.length > 1
                          ? `${group.cards.length} Hari`
                          : formatDateId(group.cards[0].workDate)
                      }}
                    </span>
                  </div>
                  <div class="mqi-sub">
                    {{ group.employee.jobTitle }} · {{ group.employee.divisionLabel }}
                  </div>
                  <div class="mqi-pills">
                    <span class="pill neutral">{{ group.totalReviewedItems }} Tugas</span>
                    <span class="pill green">+{{ group.totalPointsEarned }} Poin</span>
                  </div>
                </button>
              </div>
            </aside>

            <!-- Kolom Kanan: Pemilih Tanggal (bila >1 hari) + Header + Kartu Tugas Sudah Diperiksa -->
            <div
              v-if="selectedReviewedCard"
              class="daily-detail-col"
              :data-testid="`reviewed-card-${selectedReviewedCard.dailyRecordId}`"
            >
              <div
                v-if="selectedReviewedEmployeeGroup && selectedReviewedEmployeeGroup.cards.length > 1"
                class="emp-date-switcher"
                data-testid="reviewed-date-switcher"
              >
                <span class="emp-date-switcher-label">
                  Pilih Tanggal ({{ selectedReviewedEmployeeGroup.cards.length }} Hari Diperiksa):
                </span>
                <div class="emp-date-chips">
                  <button
                    v-for="dateCard in selectedReviewedEmployeeGroup.cards"
                    :key="dateCard.dailyRecordId"
                    type="button"
                    class="emp-date-chip"
                    :class="{ active: selectedReviewedCard.dailyRecordId === dateCard.dailyRecordId }"
                    :data-testid="`reviewed-date-switch-${dateCard.dailyRecordId}`"
                    @click="selectReviewedDailyCard(dateCard.dailyRecordId)"
                  >
                    <span class="edc-date">{{ formatDateId(dateCard.workDate) }}</span>
                    <span class="edc-meta">
                      {{ dateCard.totalReviewedItems }} Tugas · +{{ getReviewedCardPoints(dateCard) }} Poin
                    </span>
                  </button>
                </div>
              </div>

              <div class="detail-emp-header">
                <div class="rc-emp">
                  <div class="rc-emp-name">{{ selectedReviewedCard.employee.fullName }}</div>
                  <div class="rc-emp-meta">
                    {{ selectedReviewedCard.employee.jobTitle }} · {{ selectedReviewedCard.employee.divisionLabel }} ·
                    <strong>{{ formatDateId(selectedReviewedCard.workDate) }}</strong>
                  </div>
                </div>
                <span class="pill neutral">{{ selectedReviewedCard.totalReviewedItems }} Tugas Sudah Diperiksa</span>
              </div>

              <div class="task-cards-list">
                <article
                  v-for="(item, idx) in selectedReviewedCard.items"
                  :key="`${item.entityType}-${item.entityId}`"
                  class="task-card"
                  :data-testid="`reviewed-task-${item.entityId}`"
                >
                  <div class="task-head reviewed-task-head">
                    <div class="task-title-block">
                      <div class="task-kicker-row">
                        <span class="order-tag">
                          Tugas {{ idx + 1 }} dari {{ selectedReviewedCard.items.length }}
                        </span>
                        <span class="kicker-tag">
                          {{
                            item.entityType === 'overtime_reports'
                              ? 'Laporan Lembur'
                              : item.entityType === 'commitments'
                                ? `Komitmen Pagi #${item.sequenceNo || 1}`
                                : 'Pekerjaan Tambahan'
                          }}
                        </span>
                        <span class="weight-pill" :class="getWeightBadgeClass(item.currentWeight)">
                          {{ WEIGHT_LABELS[item.currentWeight] }}
                        </span>
                        <span class="pill green">
                          Total Poin Diterima: +{{ item.totalEarnedPointsForTask }}
                        </span>
                        <span v-if="item.outcome" class="pill neutral">
                          {{ OUTCOME_LABELS[item.outcome] || item.outcome }}
                        </span>
                      </div>
                      <h4 class="task-text">{{ item.taskText }}</h4>
                      <p v-if="item.outcomeReason" class="task-note">
                        Catatan Hasil: {{ item.outcomeReason }}
                      </p>
                    </div>
                    <button
                      type="button"
                      class="btn btn-secondary btn-xs btn-revise-task"
                      :data-testid="`post-review-adjust-btn-${item.entityId}`"
                      @click="openPostReviewAdjustModal(item, selectedReviewedCard.employee)"
                    >
                      Revisi / Koreksi Poin Tugas
                    </button>
                  </div>

                  <EvidenceBeforeAfterCard
                    :before-evidences="item.beforeEvidences"
                    :after-evidences="item.afterEvidences"
                    :no-before-evidence-declared="item.noBeforeEvidenceDeclared"
                    compact
                  />
                </article>
              </div>
            </div>
          </div>
        </template>

        <div v-else-if="dailyCards.length === 0" class="empty-state" data-testid="empty-daily-cards">
          <div v-if="searchQuery.trim()" class="empty-search-bar">
            <input
              v-model="searchQuery"
              type="text"
              class="input-control"
              placeholder="Cari nama karyawan, jabatan, atau divisi..."
              @keyup.enter="loadActiveTabData"
            />
            <button type="button" class="btn btn-secondary btn-sm" @click="loadActiveTabData">
              Cari
            </button>
          </div>
          <CheckCircle2 :size="28" class="text-green" />
          <h3>Tidak Ada Pengajuan Harian yang Menunggu</h3>
          <p>Seluruh bobot pekerjaan dan klaim Lembur/Tanggal Merah tim Anda sudah selesai diperiksa.</p>
        </div>

        <!-- Butir 2.11: Tata Letak 2 Kolom (Daftar Karyawan Kiri + Detail Pengajuan Kanan) -->
        <div v-else class="daily-split-layout" data-testid="daily-split-layout">
          <!-- Kolom Kiri: Pencarian + Daftar Karyawan Menunggu -->
          <aside class="daily-master-col" data-testid="daily-master-list">
            <div class="master-search-row">
              <div class="search-box">
                <Search :size="15" />
                <input
                  v-model="searchQuery"
                  type="text"
                  placeholder="Cari nama, jabatan, divisi..."
                  @keyup.enter="loadActiveTabData"
                />
              </div>
              <button type="button" class="btn btn-secondary btn-sm" @click="loadActiveTabData">
                Cari
              </button>
            </div>

            <div class="master-list-scroll">
              <button
                v-for="group in groupedDailyEmployees"
                :key="group.userId"
                type="button"
                class="master-queue-item"
                :class="{ active: selectedEmployeeGroup?.userId === group.userId }"
                :data-testid="`daily-queue-item-${group.cards[0].dailyRecordId}`"
                @click="selectEmployeeGroup(group)"
              >
                <div class="mqi-top">
                  <strong class="mqi-name">{{ group.employee.fullName }}</strong>
                  <span class="mqi-date">
                    {{
                      group.cards.length > 1
                        ? `${group.cards.length} Hari`
                        : formatDateId(group.cards[0].workDate)
                    }}
                  </span>
                </div>
                <div class="mqi-sub">
                  {{ group.employee.jobTitle }} · {{ group.employee.divisionLabel }}
                </div>
                <div class="mqi-pills">
                  <span class="pill neutral">{{ group.totalPendingWeightCount }} Bobot</span>
                  <span v-if="group.totalPendingTimeClaimCount > 0" class="pill amber">
                    {{ formatGroupTimeClaimPillLabel(group) }}
                  </span>
                  <span
                    v-if="group.attentionCount > 0"
                    class="pill red"
                  >
                    Perlu Perhatian
                  </span>
                </div>
              </button>
            </div>
          </aside>

          <!-- Kolom Kanan: Header Karyawan Terpilih + 1 Kartu Mandiri per Pengajuan -->
          <div
            v-if="selectedDailyCard"
            class="daily-detail-col"
            :data-testid="`daily-card-${selectedDailyCard.dailyRecordId}`"
          >
            <!-- Pemilih Tanggal Pengajuan (tampil hanya bila karyawan memiliki > 1 tanggal menunggu) -->
            <div
              v-if="selectedEmployeeGroup && selectedEmployeeGroup.cards.length > 1"
              class="emp-date-switcher"
              data-testid="employee-date-switcher"
            >
              <span class="emp-date-switcher-label">
                Pilih Tanggal ({{ selectedEmployeeGroup.cards.length }} Hari Menunggu):
              </span>
              <div class="emp-date-chips">
                <button
                  v-for="dateCard in selectedEmployeeGroup.cards"
                  :key="dateCard.dailyRecordId"
                  type="button"
                  class="emp-date-chip"
                  :class="{ active: selectedDailyCard.dailyRecordId === dateCard.dailyRecordId }"
                  :data-testid="`date-switch-${dateCard.dailyRecordId}`"
                  @click="selectDailyCard(dateCard.dailyRecordId)"
                >
                  <span class="edc-date">{{ formatDateId(dateCard.workDate) }}</span>
                  <span class="edc-meta">
                    {{ dateCard.pendingWeightCount }} Bobot
                    <template v-if="dateCard.pendingTimeClaimCount > 0">
                      · {{ formatTimeClaimPillLabel(dateCard) }}
                    </template>
                    <template v-if="getAttentionItems(dateCard).length > 0">
                      · <strong class="edc-att">Perlu Perhatian</strong>
                    </template>
                  </span>
                </button>
              </div>
            </div>
            <div class="detail-emp-header">
              <div class="rc-emp">
                <div class="rc-emp-name">{{ selectedDailyCard.employee.fullName }}</div>
                <div class="rc-emp-meta">
                  {{ selectedDailyCard.employee.jobTitle }} · {{ selectedDailyCard.employee.divisionLabel }} ·
                  <strong>{{ formatDateId(selectedDailyCard.workDate) }}</strong>
                </div>
                <div class="rc-badges">
                  <span class="pill neutral">{{ selectedDailyCard.pendingWeightCount }} Bobot Menunggu</span>
                  <span v-if="selectedDailyCard.pendingTimeClaimCount > 0" class="pill amber">
                    {{ formatTimeClaimPillLabel(selectedDailyCard) }}
                  </span>
                  <span
                    v-if="selectedAttentionItems.length > 0"
                    class="pill red"
                    data-testid="detail-attention-pill"
                  >
                    {{ selectedAttentionItems.length }} Perlu Perhatian
                  </span>
                </div>
              </div>
              <button
                type="button"
                class="btn btn-primary btn-sm"
                :disabled="busyKey === `approve-all:${selectedDailyCard.dailyRecordId}`"
                :data-testid="`approve-all-btn-${selectedDailyCard.dailyRecordId}`"
                @click="handleApproveAllCard(selectedDailyCard)"
              >
                <CheckCircle2 :size="15" />
                <span>Setujui Sekaligus Pengajuan Hari Ini</span>
              </button>
            </div>

            <!-- Ringkasan Ringkas Alasan Perlu Perhatian + Tombol Lompat ke Kartu -->
            <div
              v-if="selectedAttentionItems.length > 0"
              class="inline-attention-banner"
              role="status"
              data-testid="detail-attention-summary"
            >
              <div class="attention-summary-copy">
                <AlertTriangle :size="14" class="attention-icon" />
                <span>
                  <strong>Perlu Perhatian:</strong>
                  <template v-for="(att, aIdx) in selectedAttentionItems" :key="att.entityId">
                    <span v-if="aIdx > 0"> · </span>
                    Pengajuan #{{ att.orderNo }} ({{ att.reasonText }})
                  </template>
                </span>
              </div>
              <div class="attention-jump-actions">
                <button
                  v-for="att in selectedAttentionItems"
                  :key="`jump-${att.entityId}`"
                  type="button"
                  class="btn-attention-jump"
                  :data-testid="`jump-attention-btn-${att.entityId}`"
                  @click="scrollToTaskItem(att.entityId)"
                >
                  Lihat Pengajuan #{{ att.orderNo }} &darr;
                </button>
              </div>
            </div>

            <div
              v-if="
                selectedDailyCard.hasDisplacedCommitmentNotice &&
                selectedDailyCard.displacedCommitmentNoticeText
              "
              class="inline-info-banner card-context-banner"
              data-testid="displaced-commitment-info"
            >
              <AlertTriangle :size="14" />
              <span>{{ selectedDailyCard.displacedCommitmentNoticeText }}</span>
            </div>

            <!-- 1 Kartu Mandiri per Pengajuan Tugas -->
            <div class="task-cards-list">
              <article
                v-for="(item, idx) in selectedDailyCard.items"
                :key="`${item.entityType}-${item.entityId}`"
                class="task-card"
                :class="{ 'is-attention': isItemNeedsAttention(item) }"
                :data-testid="`task-item-${item.entityId}`"
              >
                <div class="task-head">
                  <div class="task-title-block">
                    <div class="task-kicker-row">
                      <span
                        class="order-tag"
                        :data-testid="`task-order-badge-${item.entityId}`"
                      >
                        Pengajuan {{ idx + 1 }} dari {{ selectedDailyCard.items.length }}
                      </span>
                      <span
                        v-if="isItemNeedsAttention(item)"
                        class="pill red"
                        :data-testid="`task-attention-badge-${item.entityId}`"
                      >
                        Perlu Perhatian
                      </span>
                      <span class="kicker-tag">
                        {{
                          item.entityType === 'overtime_reports'
                            ? item.reportType === 'NEW_OVERTIME_TASK'
                              ? 'Laporan Lembur (Tugas Baru)'
                              : 'Laporan Lembur (Lanjutan Tugas)'
                            : item.entityType === 'commitments'
                              ? `Komitmen Pagi #${item.sequenceNo || 1}`
                              : `Pekerjaan Tambahan (${ADDITIONAL_REASON_LABELS[item.reason || ''] || item.reason || 'Tambahan'})`
                        }}
                      </span>
                      <span
                        v-if="item.entityType === 'overtime_reports' && item.startTime && item.endTime"
                        class="pill neutral wp-datetime"
                        data-testid="overtime-review-hours-badge"
                      >
                        {{ item.startTime }}–{{ item.endTime }} WIB<template v-if="item.durationMinutes"> ({{ item.durationMinutes }} mnt)</template>
                      </span>
                      <span class="pill" :class="item.outcome === 'COMPLETED' ? 'green' : 'amber'">
                        {{ OUTCOME_LABELS[item.outcome || ''] || item.outcome || '-' }}
                      </span>
                      <span v-if="item.priorityLevel === 'HIGH'" class="pill red">
                        Prioritas Tinggi
                      </span>
                      <span v-if="item.isCarryOver" class="pill neutral">
                        Carry-Over · Hari ke-{{ item.carryOverDaysCount }}
                      </span>
                      <span v-if="item.projectCode" class="pill neutral">
                        Proyek {{ item.projectCode }}
                      </span>
                      <a
                        v-if="item.hasLinkedBlocker && item.linkedBlockerId"
                        :href="`/blockers?ticketId=${encodeURIComponent(item.linkedBlockerId)}`"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="pill neutral pill-link"
                        title="Buka detail tiket Blocker di tab baru"
                        data-testid="review-blocker-pill"
                      >
                        <Link2 :size="11" />
                        <span>Blocker Dikerjakan: {{ getDisplayBlockerCode(item) }}</span>
                        <ExternalLink :size="10" />
                      </a>
                      <span
                        v-else-if="item.hasLinkedBlocker"
                        class="pill neutral"
                        data-testid="review-blocker-pill"
                      >
                        <Link2 :size="11" />
                        <span>Blocker Dikerjakan: {{ getDisplayBlockerCode(item) }}</span>
                      </span>
                      <span
                        v-if="item.assignedByName"
                        class="pill neutral"
                        data-testid="review-assigned-by-pill"
                      >
                        Ditugaskan oleh: {{ item.assignedByName }}
                      </span>
                    </div>
                    <h4 class="task-text">{{ item.taskText }}</h4>
                    <p v-if="item.outcomeReason" class="task-note">
                      Catatan Hasil: {{ item.outcomeReason }}
                    </p>
                  </div>
                </div>

                <!-- Baris Alasan Pemeriksaan (Perlu dicek) -->
                <div
                  class="review-reasons-line"
                  :data-testid="`task-review-reasons-${item.entityId}`"
                >
                  <strong>Perlu dicek:</strong>
                  <span>{{ getEffectiveReviewReasons(item).join(' · ') }}</span>
                </div>

                <!-- Peringatan K-03C: Lembur Berulang pada Carry-Over -->
                <div
                  v-if="item.hasRecurringOvertimeWarning"
                  class="inline-warn-banner"
                  data-testid="k03c-recurring-warning"
                >
                  <AlertTriangle :size="15" />
                  <span>{{ item.recurringOvertimeWarningText }}</span>
                </div>

                <!-- Butir 2.7: Catatan info jam lembur beririsan & tambahan +5 tercakup laporan lain -->
                <div
                  v-if="item.hasOverlappingOvertimeHours && item.overlappingOvertimeNote"
                  class="inline-info-banner"
                  data-testid="overtime-overlap-info"
                >
                  <Clock :size="14" />
                  <span>{{ item.overlappingOvertimeNote }}</span>
                </div>
                <div
                  v-if="item.overtimeBonusCoveredByOtherReport"
                  class="inline-info-banner"
                  data-testid="overtime-bonus-covered-note"
                >
                  <Clock :size="14" />
                  <span>
                    Tambahan +{{ policyTimeBonus.overtimeBonusPoints }} poin lembur hari ini sudah tercakup pada laporan lembur lain di tanggal yang sama (maks. 1x per hari kerja).
                  </span>
                </div>

                <!-- Sorotan Prioritas Tinggi melebihi kuota 2/hari di Additional Work + tombol 1 klik Turunkan ke Normal -->
                <div
                  v-if="item.exceededSelfHighQuota && item.priorityLevel === 'HIGH'"
                  class="inline-warn-banner quota-override-banner"
                  data-testid="exceeded-high-quota-warning"
                >
                  <div class="quota-override-copy">
                    <AlertTriangle :size="15" />
                    <span>
                      <strong>Melebihi batas harian Prioritas Tinggi pilihan sendiri — cek kewajaran alasan mendesak.</strong>
                      <template v-if="item.highPriorityReason">
                        Alasan karyawan: "{{ item.highPriorityReason }}"
                      </template>
                    </span>
                  </div>
                  <button
                    type="button"
                    class="btn btn-secondary btn-xs"
                    :disabled="busyKey === `downgrade:${item.entityId}`"
                    :data-testid="`downgrade-priority-btn-${item.entityId}`"
                    @click="handleDowngradePriority(item)"
                  >
                    {{ busyKey === `downgrade:${item.entityId}` ? 'Menurunkan...' : 'Turunkan ke Normal' }}
                  </button>
                </div>

                <!-- Bukti Before-After -->
                <EvidenceBeforeAfterCard
                  :before-evidences="item.beforeEvidences"
                  :after-evidences="item.afterEvidences"
                  :no-before-evidence-declared="item.noBeforeEvidenceDeclared"
                  compact
                />

                <!-- Panel Keputusan Terpisah 2 Kolom (K-02): Bobot vs Klaim Waktu -->
                <div class="decision-grid">
                  <!-- Kolom 1: Keputusan Bobot -->
                  <div class="decision-box">
                    <div class="db-head">
                      <span class="db-title">1. Bobot Pekerjaan</span>
                      <span class="weight-pill" :class="getWeightBadgeClass(item.approvedWeight || item.weight)">
                        {{ WEIGHT_LABELS[item.approvedWeight || item.weight] }}
                      </span>
                    </div>
                    <div class="db-meta">
                      Estimasi poin dasar: <strong>+{{ item.estimatedPoints.base }}</strong>
                      <template v-if="item.estimatedPoints.priority > 0">
                        · Bonus Prioritas: <strong>+{{ item.estimatedPoints.priority }}</strong>
                      </template>
                    </div>
                    <p
                      v-if="(item.blockerPointsAlreadyEarned || 0) > 0"
                      class="blocker-adjusted-note"
                      data-testid="blocker-points-adjusted-note"
                    >
                      Poin dasar otomatis disesuaikan sistem (karyawan sudah menerima +{{ item.blockerPointsAlreadyEarned }} poin dari penyelesaian {{ getDisplayBlockerCode(item) }}).
                    </p>

                    <div v-if="item.weightApprovalStatus === 'PENDING'" class="db-actions">
                      <button
                        type="button"
                        class="btn btn-primary btn-xs"
                        :disabled="busyKey === `weight:${item.entityId}`"
                        :data-testid="`approve-weight-btn-${item.entityId}`"
                        @click="handleApproveWeight(item)"
                      >
                        <CheckCircle2 :size="13" />
                        <span>Setujui Bobot</span>
                      </button>
                      <button
                        type="button"
                        class="btn btn-secondary btn-xs"
                        :data-testid="`revise-weight-btn-${item.entityId}`"
                        @click="openReviseWeightModal(item, selectedDailyCard.employee.fullName)"
                      >
                        <Sparkles :size="13" />
                        <span>Revisi Bobot</span>
                      </button>
                    </div>
                    <div v-else class="db-settled">
                      <span
                        class="pill"
                        :class="item.weightApprovalStatus === 'NOT_REQUIRED' ? 'neutral' : 'green'"
                      >
                        {{
                          item.weightApprovalStatus === 'NOT_REQUIRED'
                            ? 'Tidak Perlu Persetujuan Bobot'
                            : item.weightApprovalStatus === 'REVISED'
                              ? 'Bobot Direvisi'
                              : 'Bobot Disetujui'
                        }}
                      </span>
                      <span v-if="item.weightReviewNote" class="settled-note">
                        "{{ item.weightReviewNote }}"
                      </span>
                    </div>
                  </div>

                  <!-- Kolom 2: Keputusan Klaim Lembur / Tanggal Merah (K-02) -->
                  <div
                    v-if="item.isOvertimeClaim || item.isHolidayWorkClaim"
                    class="decision-box time-box"
                    :data-testid="`time-claim-box-${item.entityId}`"
                  >
                    <div class="db-head">
                      <span class="db-title">
                        2. {{ item.isOvertimeClaim ? 'Klaim Lembur' : 'Klaim Kerja Tanggal Merah' }}
                      </span>
                      <span class="pill amber">+{{ item.estimatedPoints.timeBonus || 5 }} Poin</span>
                    </div>
                    <div class="time-claim-details">
                      <div v-if="item.overtimeWorkDate" class="time-claim-row">
                        <span class="time-claim-label">
                          {{ item.isOvertimeClaim ? 'Tanggal lembur:' : 'Tanggal kerja:' }}
                        </span>
                        <strong class="time-claim-date">{{ formatDateId(item.overtimeWorkDate) }}</strong>
                      </div>
                      <div class="time-claim-note-block">
                        <span class="time-claim-label">Ringkasan karyawan:</span>
                        <p class="time-claim-note">
                          {{ item.isOvertimeClaim ? item.overtimeNote || '-' : item.holidayWorkNote || '-' }}
                        </p>
                      </div>
                    </div>

                    <div
                      v-if="
                        item.overtimeApprovalStatus === 'PENDING' ||
                        item.holidayApprovalStatus === 'PENDING'
                      "
                      class="db-actions"
                    >
                      <button
                        type="button"
                        class="btn btn-primary btn-xs"
                        :disabled="busyKey === `time:${item.entityId}`"
                        :data-testid="`approve-time-btn-${item.entityId}`"
                        @click="handleApproveTimeBonus(item)"
                      >
                        <CheckCircle2 :size="13" />
                        <span>Setujui (+{{ getItemTimeBonusPoints(item) }} Poin)</span>
                      </button>
                      <button
                        type="button"
                        class="btn btn-danger-outline btn-xs"
                        :data-testid="`reject-time-btn-${item.entityId}`"
                        @click="openRejectTimeModal(item, selectedDailyCard.employee.fullName)"
                      >
                        <X :size="13" />
                        <span>Tolak Klaim</span>
                      </button>
                    </div>
                    <div v-else class="db-settled">
                      <span
                        class="pill"
                        :class="
                          item.overtimeApprovalStatus === 'REJECTED' ||
                          item.holidayApprovalStatus === 'REJECTED'
                            ? 'red'
                            : 'green'
                        "
                      >
                        {{
                          item.overtimeApprovalStatus === 'REJECTED' ||
                          item.holidayApprovalStatus === 'REJECTED'
                            ? 'Klaim Ditolak (0 Poin)'
                            : `Klaim Disetujui (+${getItemTimeBonusPoints(item)} Poin)`
                        }}
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>

      <!-- TAB 2: PERINGATAN & SOROTAN INTEGRITAS -->
      <section v-else-if="activeTab === 'alerts'" data-testid="alerts-panel">
        <div class="toolbar-row">
          <div class="filter-pills">
            <button
              type="button"
              class="filter-pill"
              :class="{ active: alertStatusFilter === 'OPEN' }"
              @click="alertStatusFilter = 'OPEN'"
            >
              Menunggu Tindak Lanjut
            </button>
            <button
              type="button"
              class="filter-pill"
              :class="{ active: alertStatusFilter === 'ALL' }"
              @click="alertStatusFilter = 'ALL'"
            >
              Semua Riwayat
            </button>
          </div>
        </div>

        <div v-if="loading" class="empty-state">
          <Clock :size="24" />
          <p>Memuat daftar peringatan integritas...</p>
        </div>

        <div v-else-if="integrityAlerts.length === 0" class="empty-state">
          <ShieldAlert :size="28" class="text-green" />
          <h3>Tidak Ada Peringatan Integritas</h3>
          <p>Peringatan otomatis tidak pernah memotong poin sendiri; keputusan selalu ditinjau oleh Head Divisi atau Direktur.</p>
        </div>

        <div v-else class="cards-stack">
          <article
            v-for="a in integrityAlerts"
            :key="a.id"
            class="alert-card"
            :data-testid="`alert-card-${a.id}`"
          >
            <div class="ac-top">
              <div>
                <div class="ac-kicker-row">
                  <span class="pill red">{{ ALERT_TYPE_LABELS[a.alertType] || a.alertType }}</span>
                  <span class="pill" :class="ALERT_STATUS_LABELS[a.status]?.cls || 'neutral'">
                    {{ ALERT_STATUS_LABELS[a.status]?.label || a.status }}
                  </span>
                </div>
                <h3 class="ac-title">{{ a.summaryTitle }}</h3>
                <div class="ac-meta">
                  <strong>{{ a.subject.fullName }}</strong> · {{ a.subject.jobTitle }} ({{ a.subject.divisionLabel }}) · Tanggal kerja {{ formatDateId(a.workDate) }}
                </div>
              </div>
            </div>

            <div v-if="a.reviewNote" class="ac-history-note">
              <strong>Catatan Peninjau ({{ a.reviewedByName || 'Pimpinan' }}):</strong> {{ a.reviewNote }}
            </div>
            <div v-if="a.directorDecisionNote" class="ac-history-note">
              <strong>Catatan Direktur ({{ a.directorDecidedByName || 'Direktur' }}):</strong> {{ a.directorDecisionNote }}
            </div>

            <div
              v-if="a.status === 'OPEN' && summary.capabilities.canActionAlerts"
              class="ac-actions"
            >
              <button
                type="button"
                class="btn btn-secondary btn-xs"
                :data-testid="`alert-dismiss-${a.id}`"
                @click="
                  openAlertActionModal(a, 'DISMISS_REASONABLE', 'Tutup Peringatan (Wajar — 0 Poin)')
                "
              >
                Tutup Peringatan (Wajar)
              </button>
              <button
                type="button"
                class="btn btn-danger-outline btn-xs"
                :data-testid="`alert-pen25-${a.id}`"
                @click="
                  openAlertActionModal(
                    a,
                    'PENALTY_HIDDEN_RISK_25',
                    'Tetapkan Pengurangan -25 Poin (Menyembunyikan Risiko)',
                  )
                "
              >
                Potong -25 Poin
              </button>
              <button
                type="button"
                class="btn btn-danger-outline btn-xs"
                :data-testid="`alert-pen50-${a.id}`"
                @click="
                  openAlertActionModal(
                    a,
                    'PROPOSE_HIDDEN_RISK_50',
                    summary.capabilities.canDecideDirectorQueue
                      ? 'Tetapkan Pengurangan Berat -50 Poin (Direktur)'
                      : 'Ajukan Pengurangan Berat -50 Poin ke Direktur',
                  )
                "
              >
                {{
                  summary.capabilities.canDecideDirectorQueue
                    ? 'Tetapkan -50 Poin'
                    : 'Ajukan -50 ke Direktur'
                }}
              </button>
              <button
                type="button"
                class="btn btn-danger-outline btn-xs"
                :data-testid="`alert-pen20-${a.id}`"
                @click="
                  openAlertActionModal(
                    a,
                    'PENALTY_INTEGRITY_20',
                    'Batalkan Poin Tugas & Potong -20 Poin (Pelanggaran Integritas)',
                  )
                "
              >
                Batal Poin Tugas &amp; -20 Poin
              </button>
            </div>
          </article>
        </div>
      </section>

      <!-- TAB 3: MENUNGGU KEPUTUSAN DIREKTUR (-50) -->
      <section v-else-if="activeTab === 'director'" data-testid="director-queue-panel">
        <div v-if="loading" class="empty-state">
          <Clock :size="24" />
          <p>Memuat daftar usulan pengurangan berat (-50 poin)...</p>
        </div>

        <div v-else-if="directorItems.length === 0" class="empty-state">
          <Gavel :size="28" class="text-green" />
          <h3>Tidak Ada Usulan Pengurangan -50 yang Menunggu</h3>
          <p>Setiap usulan pengurangan berat (-50 poin) dari Head Divisi hanya berlaku setelah disetujui Direktur di tab ini.</p>
        </div>

        <div v-else class="cards-stack">
          <article
            v-for="item in directorItems"
            :key="item.id"
            class="alert-card"
            :data-testid="`director-card-${item.id}`"
          >
            <div class="ac-kicker-row">
              <span class="pill red">Usulan Pengurangan Berat (-50 Poin)</span>
              <span class="pill amber">{{ ALERT_TYPE_LABELS[item.alertType] || item.alertType }}</span>
            </div>
            <h3 class="ac-title">{{ item.summaryTitle }}</h3>
            <div class="ac-meta">
              Karyawan: <strong>{{ item.subject.fullName }}</strong> · {{ item.subject.jobTitle }} ({{ item.subject.divisionLabel }}) · Tanggal kerja {{ formatDateId(item.workDate) }}
            </div>
            <div class="ac-history-note">
              <strong>Usulan dari {{ item.proposedByName }}:</strong> {{ item.headReviewNote }}
            </div>

            <div class="ac-actions">
              <button
                type="button"
                class="btn btn-danger btn-xs"
                :data-testid="`director-approve50-${item.id}`"
                @click="
                  openDirectorDecisionModal(item, 'APPROVE_50', 'Setujui Pengurangan Berat (-50 Poin)')
                "
              >
                Setujui (-50 Poin)
              </button>
              <button
                type="button"
                class="btn btn-secondary btn-xs"
                :data-testid="`director-downgrade25-${item.id}`"
                @click="
                  openDirectorDecisionModal(item, 'DOWNGRADE_TO_25', 'Turunkan Menjadi -25 Poin')
                "
              >
                Turunkan ke -25 Poin
              </button>
              <button
                type="button"
                class="btn btn-secondary btn-xs"
                :data-testid="`director-reject-${item.id}`"
                @click="
                  openDirectorDecisionModal(item, 'REJECT_DISMISS', 'Tolak Usulan / Wajar (0 Poin)')
                "
              >
                Tolak Usulan (0 Poin)
              </button>
            </div>
          </article>
        </div>
      </section>

      <!-- TAB 4: KLARIFIKASI & BANDING POIN -->
      <section v-else-if="activeTab === 'disputes'" data-testid="disputes-panel">
        <div class="toolbar-row">
          <div class="filter-pills">
            <button
              type="button"
              class="filter-pill"
              :class="{ active: disputeStatusFilter === 'ACTIVE' }"
              @click="disputeStatusFilter = 'ACTIVE'"
            >
              Menunggu Keputusan
            </button>
            <button
              type="button"
              class="filter-pill"
              :class="{ active: disputeStatusFilter === 'ALL' }"
              @click="disputeStatusFilter = 'ALL'"
            >
              Semua Riwayat
            </button>
          </div>
        </div>

        <div v-if="loading" class="empty-state">
          <Clock :size="24" />
          <p>Memuat daftar klarifikasi &amp; banding poin...</p>
        </div>

        <div v-else-if="disputes.length === 0" class="empty-state">
          <MessageSquareWarning :size="28" class="text-green" />
          <h3>Tidak Ada Pengajuan Klarifikasi Poin</h3>
          <p>Klarifikasi dan banding yang diajukan karyawan dalam batas 2 hari kerja akan muncul di sini untuk ditinjau.</p>
        </div>

        <div v-else class="cards-stack">
          <article
            v-for="d in disputes"
            :key="d.id"
            class="alert-card"
            :data-testid="`dispute-card-${d.id}`"
          >
            <div class="ac-kicker-row">
              <span class="pill" :class="DISPUTE_STATUS_LABELS[d.status]?.cls || 'neutral'">
                {{ DISPUTE_STATUS_LABELS[d.status]?.label || d.status }}
              </span>
              <span v-if="d.ledgerEntry" class="pill neutral">
                Catatan Poin: {{ d.ledgerEntry.pointsDelta > 0 ? '+' : '' }}{{ d.ledgerEntry.pointsDelta }} Poin
              </span>
            </div>
            <h3 class="ac-title">
              {{ d.requester.fullName }} · {{ d.requester.jobTitle }} ({{ d.requester.divisionLabel }})
            </h3>
            <div class="ac-meta">
              Tanggal kerja {{ formatDateId(d.workDate) }}
              <template v-if="d.ledgerEntry">
                · Catatan awal: "{{ d.ledgerEntry.reasonNote }}"
              </template>
            </div>
            <div class="ac-history-note">
              <strong>Alasan Klarifikasi Karyawan:</strong> {{ d.disputeReason }}
              <div v-if="d.evidenceUrl" class="evidence-link-row">
                <a :href="d.evidenceUrl" target="_blank" rel="noopener noreferrer">
                  Lihat Tautan Bukti Pendukung &rarr;
                </a>
              </div>
            </div>
            <div v-if="d.escalationReason" class="ac-history-note">
              <strong>Alasan Banding Lanjutan:</strong> {{ d.escalationReason }}
            </div>
            <div v-if="d.reviewerNote" class="ac-history-note">
              <strong>Hasil Pemeriksaan:</strong> {{ d.reviewerNote }}
            </div>

            <div
              v-if="d.status === 'OPEN' || d.status === 'ESCALATED'"
              class="ac-actions"
            >
              <button
                type="button"
                class="btn btn-primary btn-xs"
                :data-testid="`dispute-accept-${d.id}`"
                @click="openDisputeDecisionModal(d, 'ACCEPT')"
              >
                <CheckCircle2 :size="13" />
                <span>Terima Klarifikasi &amp; Kembalikan Poin</span>
              </button>
              <button
                type="button"
                class="btn btn-danger-outline btn-xs"
                :data-testid="`dispute-reject-${d.id}`"
                @click="openDisputeDecisionModal(d, 'REJECT')"
              >
                <X :size="13" />
                <span>Tolak Klarifikasi</span>
              </button>
            </div>
          </article>
        </div>
      </section>
    </div>

    <!-- MODAL REVISI BOBOT -->
    <div v-if="reviseModal.open" class="modal-backdrop" @click.self="reviseModal.open = false">
      <div class="modal-card" role="dialog" aria-modal="true" data-testid="revise-weight-modal">
        <div class="modal-head">
          <h3>Revisi Bobot Tugas — {{ reviseModal.employeeName }}</h3>
          <button type="button" class="icon-close" @click="reviseModal.open = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-task-preview">"{{ reviseModal.item?.taskText }}"</p>

          <label class="form-label">Pilih Bobot Pengganti</label>
          <div class="weight-picker-grid">
            <button
              v-for="w in WEIGHT_OPTIONS"
              :key="w"
              type="button"
              class="weight-pick-btn"
              :class="{ selected: reviseModal.revisedWeight === w }"
              @click="reviseModal.revisedWeight = w"
            >
              {{ WEIGHT_LABELS[w] }}
            </button>
          </div>

          <label class="form-label" for="revise-weight-note">
            Catatan Alasan Revisi (Wajib min. 5 karakter)
          </label>
          <textarea
            id="revise-weight-note"
            v-model="reviseModal.note"
            rows="3"
            class="form-textarea"
            placeholder="Jelaskan secara konkret alasan penyesuaian bobot tugas ini..."
          ></textarea>

          <label class="checkbox-row">
            <input v-model="reviseModal.saveAsDivisionExample" type="checkbox" />
            <span>Simpan ke Daftar Contoh Acuan Divisi (agar menjadi rujukan standar tim berikutnya)</span>
          </label>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" @click="reviseModal.open = false">
            Batal
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="busyKey !== null"
            data-testid="confirm-revise-weight-btn"
            @click="submitReviseWeight"
          >
            Simpan Revisi Bobot
          </button>
        </div>
      </div>
    </div>

    <!-- MODAL TOLAK KLAIM WAKTU -->
    <div
      v-if="rejectTimeModal.open"
      class="modal-backdrop"
      @click.self="rejectTimeModal.open = false"
    >
      <div class="modal-card" role="dialog" aria-modal="true" data-testid="reject-time-modal">
        <div class="modal-head">
          <h3>Tolak Klaim Tambahan Waktu — {{ rejectTimeModal.employeeName }}</h3>
          <button type="button" class="icon-close" @click="rejectTimeModal.open = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-task-preview">"{{ rejectTimeModal.item?.taskText }}"</p>
          <p class="modal-helper">
            Menolak klaim Lembur/Tanggal Merah hanya membatalkan poin tambahan waktu kerja tanpa menghapus poin hasil kerja tugasnya.
          </p>
          <label class="form-label" for="reject-time-note">
            Alasan Penolakan Klaim (Wajib min. 5 karakter)
          </label>
          <textarea
            id="reject-time-note"
            v-model="rejectTimeModal.note"
            rows="3"
            class="form-textarea"
            placeholder="Misalnya: pekerjaan selesai masih di dalam jam kerja normal..."
          ></textarea>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" @click="rejectTimeModal.open = false">
            Batal
          </button>
          <button
            type="button"
            class="btn btn-danger"
            :disabled="busyKey !== null"
            data-testid="confirm-reject-time-btn"
            @click="submitRejectTimeBonus"
          >
            Tolak Klaim (+0 Poin Waktu)
          </button>
        </div>
      </div>
    </div>

    <!-- MODAL TINDAK LANJUT SOROTAN INTEGRITAS -->
    <div
      v-if="alertActionModal.open"
      class="modal-backdrop"
      @click.self="alertActionModal.open = false"
    >
      <div class="modal-card" role="dialog" aria-modal="true" data-testid="alert-action-modal">
        <div class="modal-head">
          <h3>{{ alertActionModal.actionTitle }}</h3>
          <button type="button" class="icon-close" @click="alertActionModal.open = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-task-preview">
            <strong>{{ alertActionModal.alert?.subject.fullName }}</strong> —
            {{ alertActionModal.alert?.summaryTitle }}
          </p>
          <label class="form-label" for="alert-action-note">
            Catatan Alasan Keputusan (Wajib min. 10 karakter)
          </label>
          <textarea
            id="alert-action-note"
            v-model="alertActionModal.note"
            rows="3"
            class="form-textarea"
            placeholder="Tuliskan pertimbangan objektif dan hasil verifikasi pimpinan..."
          ></textarea>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" @click="alertActionModal.open = false">
            Batal
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="busyKey !== null"
            data-testid="confirm-alert-action-btn"
            @click="submitAlertAction"
          >
            Simpan Keputusan
          </button>
        </div>
      </div>
    </div>

    <!-- MODAL KEPUTUSAN DIREKTUR (-50) -->
    <div v-if="directorModal.open" class="modal-backdrop" @click.self="directorModal.open = false">
      <div class="modal-card" role="dialog" aria-modal="true" data-testid="director-decision-modal">
        <div class="modal-head">
          <h3>{{ directorModal.decisionTitle }}</h3>
          <button type="button" class="icon-close" @click="directorModal.open = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-task-preview">
            <strong>{{ directorModal.item?.subject.fullName }}</strong> —
            {{ directorModal.item?.summaryTitle }}
          </p>
          <label class="form-label" for="director-note-input">
            Catatan Keputusan Direktur (Wajib min. 10 karakter)
          </label>
          <textarea
            id="director-note-input"
            v-model="directorModal.note"
            rows="3"
            class="form-textarea"
            placeholder="Tuliskan catatan keputusan resmi Direktur..."
          ></textarea>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" @click="directorModal.open = false">
            Batal
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="busyKey !== null"
            data-testid="confirm-director-decision-btn"
            @click="submitDirectorDecision"
          >
            Tetapkan Keputusan Direktur
          </button>
        </div>
      </div>
    </div>

    <!-- MODAL REVISI / KOREKSI POIN TUGAS PASCA-PERSETUJUAN (BUTIR 2.14) -->
    <div
      v-if="postReviewAdjustModal.open"
      class="modal-backdrop"
      @click.self="postReviewAdjustModal.open = false"
    >
      <div class="modal-card" role="dialog" aria-modal="true" data-testid="post-review-adjust-modal">
        <div class="modal-head">
          <h3>Revisi / Koreksi Poin Tugas</h3>
          <button type="button" class="icon-close" @click="postReviewAdjustModal.open = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-task-preview">
            <strong>{{ postReviewAdjustModal.employeeName }}</strong> —
            {{ postReviewAdjustModal.item?.taskText }}
            <br />
            <small>
              Bobot saat ini: <strong>{{ WEIGHT_LABELS[postReviewAdjustModal.item?.currentWeight || 'MEDIUM'] }}</strong> ·
              Total poin diterima: <strong>+{{ postReviewAdjustModal.item?.totalEarnedPointsForTask || 0 }} poin</strong>
            </small>
          </p>

          <div class="filter-pills">
            <button
              type="button"
              class="filter-pill"
              :class="{ active: postReviewAdjustModal.mode === 'TASK_WEIGHT_OR_CLAIM_REVISION' }"
              data-testid="post-adjust-mode-1a"
              @click="postReviewAdjustModal.mode = 'TASK_WEIGHT_OR_CLAIM_REVISION'"
            >
              Revisi Bobot / Klaim Waktu
            </button>
            <button
              type="button"
              class="filter-pill"
              :class="{ active: postReviewAdjustModal.mode === 'TASK_QUALITY_ADJUSTMENT' }"
              data-testid="post-adjust-mode-1b"
              @click="postReviewAdjustModal.mode = 'TASK_QUALITY_ADJUSTMENT'"
            >
              Penyesuaian Kualitas Hasil
            </button>
          </div>

          <template v-if="postReviewAdjustModal.mode === 'TASK_WEIGHT_OR_CLAIM_REVISION'">
            <label class="form-label" for="post-rev-weight">Bobot Baru</label>
            <select
              id="post-rev-weight"
              v-model="postReviewAdjustModal.revisedWeight"
              class="form-input"
            >
              <option v-for="w in WEIGHT_OPTIONS" :key="w" :value="w">
                {{ WEIGHT_LABELS[w] }}
              </option>
            </select>

            <div v-if="postReviewAdjustModal.item?.hasTimeBonusClaim">
              <label class="form-label" for="post-rev-time">Keputusan Klaim Lembur / Tanggal Merah</label>
              <select
                id="post-rev-time"
                v-model="postReviewAdjustModal.timeBonusDecision"
                class="form-input"
              >
                <option value="KEEP">Pertahankan status saat ini</option>
                <option value="APPROVE">Setujui klaim (+5 poin)</option>
                <option value="REJECT">Tolak klaim (0 poin)</option>
              </select>
            </div>
          </template>

          <template v-else>
            <div class="filter-pills">
              <button
                type="button"
                class="filter-pill"
                :class="{ active: postReviewAdjustModal.qualityDirection === 'ADD' }"
                @click="
                  postReviewAdjustModal.qualityDirection = 'ADD';
                  postReviewAdjustModal.pointsDelta = 5;
                "
              >
                Tambah Kualitas (+5 s/d +15)
              </button>
              <button
                type="button"
                class="filter-pill"
                :class="{ active: postReviewAdjustModal.qualityDirection === 'DEDUCT' }"
                @click="
                  postReviewAdjustModal.qualityDirection = 'DEDUCT';
                  postReviewAdjustModal.pointsDelta = -5;
                "
              >
                Kurangi Kualitas / Kerja Ulang
              </button>
            </div>
            <div class="filter-pills">
              <button
                v-for="val in postReviewQualityOptions"
                :key="val"
                type="button"
                class="filter-pill"
                :class="{ active: postReviewAdjustModal.pointsDelta === val }"
                @click="postReviewAdjustModal.pointsDelta = val"
              >
                {{ val > 0 ? `+${val}` : val }} poin
              </button>
            </div>
          </template>

          <label class="form-label" for="post-rev-note">
            Catatan Alasan Permanen (Wajib min. 15 karakter)
          </label>
          <textarea
            id="post-rev-note"
            v-model="postReviewAdjustModal.reasonNote"
            rows="3"
            class="form-textarea"
            placeholder="Jelaskan alasan revisi bobot atau penyesuaian kualitas hasil tugas ini..."
          ></textarea>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" @click="postReviewAdjustModal.open = false">
            Batal
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="busyKey !== null"
            data-testid="confirm-post-review-adjust-btn"
            @click="submitPostReviewAdjustment"
          >
            Simpan Revisi / Koreksi
          </button>
        </div>
      </div>
    </div>

    <!-- MODAL KEPUTUSAN KLARIFIKASI / BANDING -->
    <div v-if="disputeModal.open" class="modal-backdrop" @click.self="disputeModal.open = false">
      <div class="modal-card" role="dialog" aria-modal="true" data-testid="dispute-decision-modal">
        <div class="modal-head">
          <h3>
            {{
              disputeModal.decision === 'ACCEPT'
                ? 'Terima Klarifikasi Poin'
                : 'Tolak Klarifikasi Poin'
            }}
          </h3>
          <button type="button" class="icon-close" @click="disputeModal.open = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-task-preview">
            <strong>{{ disputeModal.dispute?.requester.fullName }}</strong> —
            "{{ disputeModal.dispute?.disputeReason }}"
          </p>
          <label class="form-label" for="dispute-note-input">
            Catatan Hasil Pemeriksaan (Wajib min. 10 karakter)
          </label>
          <textarea
            id="dispute-note-input"
            v-model="disputeModal.note"
            rows="3"
            class="form-textarea"
            placeholder="Jelaskan dasar penerimaan atau penolakan klarifikasi ini..."
          ></textarea>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" @click="disputeModal.open = false">
            Batal
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="busyKey !== null"
            data-testid="confirm-dispute-decision-btn"
            @click="submitDisputeDecision"
          >
            Simpan Keputusan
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
  max-width: 1280px;
  margin: 0 auto;
  padding: 24px 28px 48px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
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
  max-width: 760px;
  line-height: 1.5;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 12px;
  margin-bottom: 18px;
}

.summary-card {
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  padding: 14px 16px;
}

.sc-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary, #5C6E68);
  margin-bottom: 6px;
}

.sc-val-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.sc-val {
  font-size: 24px;
  color: var(--color-text-primary, #0E211B);
}

.sc-unit {
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
}

.tabs-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
  margin-bottom: 18px;
  padding-bottom: 8px;
}

.tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--color-text-secondary, #5C6E68);
  font-weight: 600;
  font-size: 13.5px;
  cursor: pointer;
}

.tab-btn:hover {
  background: var(--color-surface-subtle, #EFF5F2);
}

.tab-btn.active {
  background: var(--color-brand-tint, #E6F4EE);
  color: var(--color-brand-primary, #00674D);
  border-color: var(--color-border-strong, #A9C7BC);
}

.tab-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--color-brand-primary, #00674D);
  color: #FFFFFF;
  font-size: 11px;
  font-weight: 700;
}

.toolbar-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.search-box {
  flex: 1;
  max-width: 380px;
  display: flex;
  align-items: center;
  gap: 8px;
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  padding: 7px 12px;
  color: var(--color-text-secondary, #5C6E68);
}

.search-box input {
  border: none;
  outline: none;
  width: 100%;
  font-size: 13.5px;
  color: var(--color-text-primary, #0E211B);
  background: transparent;
}

.filter-pills {
  display: flex;
  gap: 8px;
}

.filter-pill {
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--color-border-strong, #A9C7BC);
  background: var(--color-surface, #FFFFFF);
  color: var(--color-text-primary, #0E211B);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.filter-pill.active {
  background: var(--color-brand-primary, #00674D);
  border-color: var(--color-brand-primary, #00674D);
  color: #FFFFFF;
}

.empty-state {
  background: var(--color-surface, #FFFFFF);
  border: 1px dashed var(--color-border-strong, #A9C7BC);
  border-radius: 12px;
  padding: 36px 24px;
  text-align: center;
  color: var(--color-text-secondary, #5C6E68);
}

.empty-state h3 {
  margin: 10px 0 6px;
  color: var(--color-text-primary, #0E211B);
  font-size: 16px;
}

.empty-state p {
  margin: 0;
  font-size: 13.5px;
}

.cards-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Butir 2.11 & 2.14: Mode Banner, Subview Switch, Tata Letak 2 Kolom & Kartu Mandiri */
.daily-subview-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;
}

.reviewed-filter-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.input-control-sm {
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  background: var(--color-surface, #FFFFFF);
  font-size: 13px;
  color: var(--color-text-primary, #0E211B);
}

.reviewed-month-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--color-text-secondary, #5c6e68);
}

.reviewed-task-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}

.reviewed-task-head .task-title-block {
  flex: 1 1 320px;
  min-width: 0;
}

.btn-revise-task {
  flex-shrink: 0;
  white-space: nowrap;
}

.validation-mode-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  margin-bottom: 14px;
  border-radius: 10px;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: #1e3a8a;
  font-size: 13px;
  line-height: 1.45;
}

.daily-split-layout {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.daily-master-col {
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  padding: 12px;
  position: sticky;
  top: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: calc(100vh - 36px);
}

.master-search-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.master-search-row .search-box {
  flex: 1;
  min-width: 0;
}

.master-list-scroll {
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
  padding-right: 2px;
}

.master-queue-item {
  width: 100%;
  text-align: left;
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-left: 3px solid transparent;
  border-radius: 10px;
  padding: 11px 12px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 5px;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.master-queue-item:hover {
  background: #f5faf7;
  border-color: #b7dec9;
}

.master-queue-item.active {
  background: #e6f4ee;
  border-color: #00674d;
  border-left-color: #00674d;
}

.mqi-top {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
}

.mqi-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--color-text-primary, #0E211B);
}

.mqi-date {
  font-size: 11.5px;
  color: var(--color-text-secondary, #5C6E68);
  white-space: nowrap;
}

.mqi-sub {
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
}

.mqi-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 2px;
}

.daily-detail-col {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.detail-emp-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding: 16px 18px;
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  flex-wrap: wrap;
}

.task-cards-list {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.task-card {
  background: #ffffff;
  border: 1.5px solid #b9cdc5;
  border-radius: 12px;
  padding: 18px 20px;
  box-shadow: 0 3px 10px rgba(14, 33, 27, 0.07);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.task-card.is-attention {
  border-color: #fca5a5;
  border-left: 3px solid #dc2626;
}

.order-tag {
  font-size: 11px;
  font-weight: 700;
  color: #334155;
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  padding: 2px 8px;
  border-radius: 6px;
}

.review-reasons-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  padding: 7px 11px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  font-size: 12.5px;
  color: #334155;
}

.blocker-adjusted-note {
  margin: -2px 0 12px;
  font-size: 12px;
  color: #075985;
  line-height: 1.45;
}

.emp-date-switcher {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 14px;
  background: var(--color-surface, #ffffff);
  border: 1px solid var(--color-border-subtle, #dce7e2);
  border-radius: 10px;
}

.emp-date-switcher-label {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--color-text-secondary, #5c6e68);
}

.emp-date-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.emp-date-chip {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid var(--color-border-subtle, #dce7e2);
  background: var(--color-surface-subtle, #eff5f2);
  color: var(--color-text-primary, #0e211b);
  font-family: inherit;
  cursor: pointer;
  text-align: left;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.emp-date-chip:hover:not(.active) {
  border-color: var(--color-border-strong, #b8cdc4);
  background: #e6f0ec;
}

.emp-date-chip.active {
  background: var(--color-brand-tint, #e6f4ee);
  border-color: var(--color-brand-primary, #00674d);
}

.emp-date-chip.active .edc-date {
  color: var(--color-brand-primary, #00674d);
}

.edc-date {
  font-size: 12.5px;
  font-weight: 700;
}

.edc-meta {
  font-size: 11px;
  color: var(--color-text-secondary, #5c6e68);
}

.edc-att {
  color: #b91c1c;
}

.pill-link {
  gap: 5px;
  padding: 2px 9px;
  border: 1px solid #cbd5e1;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.pill-link:hover {
  background: var(--color-brand-tint, #e6f4ee);
  border-color: var(--color-brand-primary, #00674d);
  color: var(--color-brand-primary, #00674d);
}

.time-claim-details {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
  font-size: 12.5px;
  line-height: 1.45;
}

.time-claim-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-wrap: wrap;
}

.time-claim-label {
  font-size: 11.5px;
  font-weight: 600;
  color: #78350f;
}

.time-claim-date {
  font-size: 12.5px;
  font-weight: 700;
  color: #451a03;
}

.time-claim-note-block {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.time-claim-note {
  margin: 0;
  font-size: 12.5px;
  font-weight: 400;
  color: #1f2937;
  line-height: 1.5;
}

.empty-search-bar {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-bottom: 16px;
}

@media (max-width: 960px) {
  .daily-split-layout {
    grid-template-columns: 1fr;
  }

  .daily-master-col {
    position: static;
    max-height: 300px;
  }
}

.review-card,
.alert-card {
  background: var(--color-surface, #FFFFFF);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  overflow: hidden;
}

.alert-card {
  padding: 16px 18px;
}

.rc-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding: 16px 18px;
  background: var(--color-surface-subtle, #EFF5F2);
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
  flex-wrap: wrap;
}

.rc-emp-name {
  font-size: 16px;
  font-weight: 700;
  color: var(--color-text-primary, #0E211B);
}

.rc-emp-meta {
  font-size: 13px;
  color: var(--color-text-secondary, #5C6E68);
  margin-top: 2px;
}

.rc-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.rc-items {
  display: flex;
  flex-direction: column;
}

.task-row {
  padding: 16px 18px;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.task-row:last-child {
  border-bottom: none;
}

.task-kicker-row,
.ac-kicker-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}

.kicker-tag {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--color-brand-primary, #00674D);
  background: var(--color-brand-tint, #E6F4EE);
  padding: 2px 8px;
  border-radius: 6px;
}

.task-text {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--color-text-primary, #0E211B);
  line-height: 1.4;
}

.task-note {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--color-text-secondary, #5C6E68);
}

.inline-info-banner {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--color-timing-ontime-bg, #E0F2FE);
  border: 1px solid var(--color-timing-ontime-border, #7DD3FC);
  color: var(--color-timing-ontime-fg, #075985);
  font-size: 12.5px;
}

.inline-warn-banner {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--color-status-amber-bg, #FEF3C7);
  border: 1px solid var(--color-status-amber-border, #FCD34D);
  color: var(--color-status-amber-fg, #92400E);
  font-size: 12.5px;
  font-weight: 600;
}

.inline-attention-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 8px 12px;
  border-radius: 8px;
  background: #fef2f2;
  border: 1px solid #fca5a5;
  color: #991b1b;
  font-size: 12.5px;
  line-height: 1.4;
}

.attention-summary-copy {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  flex: 1 1 260px;
  min-width: 0;
}

.attention-icon {
  flex-shrink: 0;
  margin-top: 2px;
}

.attention-jump-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex-shrink: 0;
}

.btn-attention-jump {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid #fca5a5;
  background: #ffffff;
  color: #991b1b;
  font-size: 11.5px;
  font-weight: 700;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.btn-attention-jump:hover {
  background: #fee2e2;
  border-color: #dc2626;
}

.card-context-banner {
  margin: 0;
}

.quota-override-banner {
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.quota-override-copy {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  flex: 1 1 280px;
  min-width: 0;
}

.decision-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 12px;
  margin-top: 4px;
}

.decision-box {
  background: var(--color-surface-subtle, #EFF5F2);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 10px;
  padding: 12px 14px;
}

.decision-box.time-box {
  background: var(--color-status-amber-bg, #FEF3C7);
  border-color: var(--color-status-amber-border, #FCD34D);
}

.db-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.db-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary, #0E211B);
}

.db-meta {
  font-size: 12.5px;
  color: var(--color-text-secondary, #5C6E68);
  margin-bottom: 10px;
  line-height: 1.45;
}

.db-actions,
.ac-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.db-settled {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.settled-note {
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
}

.ac-title {
  margin: 4px 0;
  font-size: 15.5px;
  color: var(--color-text-primary, #0E211B);
}

.ac-meta {
  font-size: 13px;
  color: var(--color-text-secondary, #5C6E68);
  margin-bottom: 10px;
}

.ac-history-note {
  background: var(--color-surface-subtle, #EFF5F2);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 13px;
  color: var(--color-text-primary, #0E211B);
  margin-bottom: 10px;
  line-height: 1.45;
}

.evidence-link-row {
  margin-top: 6px;
}

.evidence-link-row a {
  color: var(--color-brand-primary, #00674D);
  font-weight: 600;
  text-decoration: none;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
}

.pill svg {
  flex-shrink: 0;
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

.weight-pill {
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}

.badge-weight-low {
  background: var(--color-timing-ontime-bg, #E0F2FE);
  color: var(--color-timing-ontime-fg, #075985);
}
.badge-weight-medium {
  background: var(--color-brand-tint, #E6F4EE);
  color: var(--color-brand-primary, #00674D);
}
.badge-weight-high {
  background: var(--color-status-amber-bg, #FEF3C7);
  color: var(--color-status-amber-fg, #92400E);
}
.badge-weight-very-high {
  background: var(--color-status-red-bg, #FEE2E2);
  color: var(--color-status-red-fg, #991B1B);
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
  padding: 7px 12px;
  font-size: 13px;
}

.btn-xs {
  padding: 5px 10px;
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

.btn-danger {
  background: #DC2626;
  color: #FFFFFF;
}

.btn-danger-outline {
  background: var(--color-surface, #FFFFFF);
  color: var(--color-status-red-fg, #991B1B);
  border-color: var(--color-status-red-border, #FCA5A5);
}
.btn-danger-outline:hover:not(:disabled) {
  background: var(--color-status-red-bg, #FEE2E2);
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
  padding: 16px 18px;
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

.modal-task-preview {
  margin: 0;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--color-surface-subtle, #EFF5F2);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  font-size: 13.5px;
  color: var(--color-text-primary, #0E211B);
}

.modal-helper {
  margin: 0;
  font-size: 12.5px;
  color: var(--color-text-secondary, #5C6E68);
}

.form-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary, #0E211B);
}

.weight-picker-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.weight-pick-btn {
  padding: 8px 6px;
  border-radius: 8px;
  border: 1px solid var(--color-border-strong, #A9C7BC);
  background: var(--color-surface, #FFFFFF);
  color: var(--color-text-primary, #0E211B);
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
}

.weight-pick-btn.selected {
  background: var(--color-brand-primary, #00674D);
  border-color: var(--color-brand-primary, #00674D);
  color: #FFFFFF;
}

.form-textarea {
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

.checkbox-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  color: var(--color-text-primary, #0E211B);
  cursor: pointer;
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 18px;
  border-top: 1px solid var(--color-border-subtle, #DCE7E2);
  background: var(--color-surface-subtle, #EFF5F2);
}

@media (max-width: 640px) {
  .page-content {
    padding: 16px 14px 36px;
  }
  .weight-picker-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
