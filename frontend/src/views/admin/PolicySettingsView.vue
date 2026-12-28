<script setup lang="ts">
import ToastPopup from '../../components/ToastPopup.vue';
import TopBar from '../../components/TopBar.vue';
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { apiClient } from '../../api/client';
import { useAuthStore } from '@/stores/auth';
import { formatDateWib, formatDateTimeWib, getTodayIsoWib } from '../../utils/dateTime';
import { isInternStatus } from '../../utils/employmentStatus';
import {
  ShieldAlert,
  Clock,
  Layers,
  CheckCircle2,
  AlertCircle,
  X,
  Plus,
  FileSpreadsheet,
  AlertTriangle,
  Info,
  ShieldCheck,
  UserCheck,
  Trash2,
  Pencil,
  Bell,
  Search,
  Calendar,
  Award,
  ExternalLink,
} from 'lucide-vue-next';

interface CompanyHolidayItem {
  id: string;
  holidayDate: string;
  holidayName: string;
  createdBy?: { id: string; fullName: string } | null;
}

interface PolicyItem {
  id: string;
  category: string;
  configurationValues: Record<string, any>;
  isIllustrative: boolean;
  isFallback: boolean;
  effectiveDate: string;
  endDate: string | null;
  createdBy: { id: string; fullName: string; email: string };
  createdAt: string;
}

interface AuditLogItem {
  id: string;
  timestamp: string;
  actor: { fullName: string; email: string };
  actionCode: string;
  category: string;
  effectiveDate: string | null;
  changeJustification: string;
  valueBefore: any;
  valueAfter: any;
}

interface PolicyOwner {
  id: string;
  policyCategory: string;
  effectiveDate?: string;
  endDate?: string | null;
  user: {
    id: string;
    fullName: string;
    email: string;
    orgAssignments?: Array<{
      role?: string;
      jobTitle?: string | null;
      function?: string | null;
      division?: { id: string; name: string } | null;
    }>;
  };
}

interface SimpleUser {
  id: string;
  fullName: string;
  email: string;
  jobTitle?: string | null;
  role?: string | null;
  function?: string | null;
  employmentStatus?: string | null;
}

// State
const loading = ref(false);
const policies = ref<PolicyItem[]>([]);
const auditLogs = ref<AuditLogItem[]>([]);
const policyOwners = ref<PolicyOwner[]>([]);
const availableUsers = ref<SimpleUser[]>([]);
const toastMessage = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

// Modal state
const isModalOpen = ref(false);
const modalSubmitting = ref(false);
const modalError = ref<string | null>(null);

// Audit trail search & filter state
const auditSearchQuery = ref('');
const auditCategoryFilter = ref('');

// Policy owner modal state
const isOwnerModalOpen = ref(false);
const ownerModalSubmitting = ref(false);
const ownerModalError = ref<string | null>(null);
const editingOwnerId = ref<string | null>(null);
const editingOwnerOriginalEffectiveDate = ref<string | null>(null);

const ownerForm = ref({
  policyCategory: 'CHECKIN_TIMING',
  userId: '',
  effectiveDate: '',
});

const policyCategoryOptions = [
  {
    value: 'CHECKIN_TIMING',
    label: 'Jam Kerja & Batas Pengiriman Harian',
    description: 'Jadwal morning check-in, batas tepat waktu pagi/sore, serta penguncian formulir harian.',
  },
  {
    value: 'HOLIDAY_WORK_POLICY',
    label: 'Jadwal Tanggal Merah & Akhir Pekan',
    description: 'Batas jam pagi khusus tanggal merah, akhir pekan, serta kelompok divisi/peran/karyawan yang diwajarkan masuk.',
  },
  {
    value: 'BLOCKER_SLA',
    label: 'Target Waktu Respon & Penanganan Kendala',
    description: 'Target respon jenjang pertama, batas penanganan lanjutan, dan waktu naik ke atasan berikutnya.',
  },
  {
    value: 'COMPLIANCE_THRESHOLD',
    label: 'Ambang Batas Tugas Berlanjut (Carry-Over)',
    description: 'Batas hari tugas berlanjut (carry-over) yang memicu saran status YELLOW dan proteksi hak pilih GREEN.',
  },
  {
    value: 'COMMITMENT_QUOTA',
    label: 'Batas Komitmen Harian per Divisi',
    description: 'Pengaturan batas minimal dan maksimal jumlah Komitmen Pagi untuk masing-masing divisi.',
  },
  {
    value: 'CORRECTION_WINDOW',
    label: 'Jendela Waktu Koreksi Mandiri',
    description: 'Batas hari kerja pengajuan koreksi komitmen pagi dan evaluasi sore setelah melewati jam kunci.',
  },
  {
    value: 'NOTIFICATION_REMINDER_THRESHOLD',
    label: 'Ambang Batas Pengingat & Notifikasi',
    description: 'Jadwal pengingat otomatis sebelum batas tepat waktu pagi & sore serta ambang peringatan kendala.',
  },
  {
    value: 'POINT_SYSTEM',
    label: 'Aturan Angka & Mode Sistem Poin Performa',
    description: 'Target bulanan, poin dasar Low/Medium/High/Very High, cicilan Sebagian, lembur/tanggal merah, pengurangan, serta pilihan Mode 1/Mode 2.',
  },
];

const formCategory = ref('CHECKIN_TIMING');
const formEffectiveDate = ref('');
const formEndDate = ref('');
const formJustification = ref('');

// Dynamic fields for categories
const formMorningCutoff = ref('09:30');
const formEodCutoff = ref('21:00');
const formMorningOntime = ref('09:00');
const formEodOntime = ref('17:00');
const formHolidayExpectedOntime = ref('12:00');
const formHolidayExpectedLock = ref('12:30');
const formOptionalWorkdayLock = ref('21:00');
const formHolidayExpectedDivisions = ref<string[]>([]);
const formHolidayExpectedRoles = ref<string[]>([]);
const formHolidayExpectedUserIds = ref<string[]>([]);

const HOLIDAY_ROLE_OPTIONS = [
  { value: 'EMPLOYEE', label: 'Karyawan' },
  { value: 'SUPERVISOR', label: 'Supervisor' },
  { value: 'HEAD', label: 'Kepala Divisi' },
  { value: 'PROJECT_MANAGER', label: 'Manajer Proyek' },
  { value: 'HRGA', label: 'HRGA' },
] as const;

const activeHolidayTimingSummary = computed(() => {
  const holidayCfg = policyMap.value.HOLIDAY_WORK_POLICY?.configurationValues || {};
  const timingCfg = policyMap.value.CHECKIN_TIMING?.configurationValues || {};
  const exp = holidayCfg.holidayWorkExpectations || timingCfg.holidayWorkExpectations || {};
  const divisions: string[] = Array.isArray(exp.divisions) ? exp.divisions : [];
  const roles: string[] = Array.isArray(exp.roles) ? exp.roles : [];
  const userIds: string[] = Array.isArray(exp.userIds) ? exp.userIds : [];
  const divLabelMap = Object.fromEntries(
    DIVISION_COMMITMENT_OPTIONS.map((d) => [d.value, d.label]),
  );
  const roleLabelMap = Object.fromEntries(
    HOLIDAY_ROLE_OPTIONS.map((r) => [r.value, r.label]),
  );
  const userMap = Object.fromEntries(
    availableUsers.value.map((u) => [u.id, u.fullName]),
  );
  return {
    holidayExpectedOnTime:
      holidayCfg.holidayExpectedMorningOnTimeCutoff ||
      timingCfg.holidayExpectedMorningOnTimeCutoff ||
      '12:00',
    holidayExpectedLock:
      holidayCfg.holidayExpectedMorningLockCutoff ||
      timingCfg.holidayExpectedMorningLockCutoff ||
      '12:30',
    optionalWorkdayLock:
      holidayCfg.optionalWorkdayMorningLockCutoff ||
      timingCfg.optionalWorkdayMorningLockCutoff ||
      timingCfg.eodLockCutoff ||
      '21:00',
    divisionLabels: divisions.map((d) => divLabelMap[d] || d),
    roleLabels: roles.map((r) => roleLabelMap[r] || r),
    userLabels: userIds.map((id) => userMap[id] || id),
    hasAnyGroup: divisions.length > 0 || roles.length > 0 || userIds.length > 0,
  };
});

const formSlaL1Hours = ref(4);
const formSlaL2Hours = ref(8);
const formAutoEscalateHours = ref(4);
const formOperatingHoursStart = ref('09:00');
const formOperatingHoursEnd = ref('17:00');

const holidays = ref<CompanyHolidayItem[]>([]);
const newHolidayDate = ref('');
const newHolidayName = ref('');
const holidaySubmitting = ref(false);
const holidayError = ref<string | null>(null);

const formCarryOverAmberDays = ref(3);
const formAllowGreenWithCarryOver = ref(true);

const DIVISION_COMMITMENT_OPTIONS = [
  { value: 'Engineering', label: 'Engineering' },
  { value: 'Quality', label: 'Quality' },
  { value: 'OperationsInfrastructure', label: 'Operations & Infrastructure' },
  { value: 'RnD', label: 'R&D' },
  { value: 'Delivery', label: 'Delivery' },
  { value: 'BusinessDevelopment', label: 'Business Development' },
  { value: 'SalesEnablementPresales', label: 'Sales Enablement & Presales' },
  { value: 'Finance', label: 'Finance' },
  { value: 'HRGA', label: 'HRGA' },
  { value: 'Management', label: 'Management' },
] as const;

type DivisionCommitmentLimitEntry = {
  minCommitmentsPerDay: number;
  maxCommitmentsPerDay: number;
};

function createDefaultDivisionCommitmentLimits(): Record<string, DivisionCommitmentLimitEntry> {
  const map: Record<string, DivisionCommitmentLimitEntry> = {};
  for (const div of DIVISION_COMMITMENT_OPTIONS) {
    map[div.value] = { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 };
  }
  return map;
}

const formDivisionCommitmentLimits = ref<Record<string, DivisionCommitmentLimitEntry>>(
  createDefaultDivisionCommitmentLimits(),
);

const activeDivisionCommitmentLimits = computed(() => {
  const saved =
    policyMap.value.COMMITMENT_QUOTA?.configurationValues?.divisionCommitmentLimits ||
    policyMap.value.COMPLIANCE_THRESHOLD?.configurationValues?.divisionCommitmentLimits;
  return DIVISION_COMMITMENT_OPTIONS.map((div) => {
    const entry = saved && typeof saved === 'object' ? saved[div.value] : null;
    const min =
      entry && Number.isInteger(Number(entry.minCommitmentsPerDay))
        ? Number(entry.minCommitmentsPerDay)
        : 1;
    const max =
      entry && Number.isInteger(Number(entry.maxCommitmentsPerDay))
        ? Number(entry.maxCommitmentsPerDay)
        : 3;
    return {
      key: div.value,
      label: div.label,
      min,
      max,
      isCustom: min !== 1 || max !== 3,
    };
  });
});

const commitmentLimitRangeBadge = computed(() => {
  const rows = activeDivisionCommitmentLimits.value;
  const minAll = Math.min(...rows.map((r) => r.min));
  const maxAll = Math.max(...rows.map((r) => r.max));
  const hasCustom = rows.some((r) => r.isCustom);
  if (!hasCustom) return '0 s/d 3 Komitmen';
  return `Per Divisi (${minAll}–${maxAll} Komitmen)`;
});

const commitmentLimitRangeValue = computed(() => {
  const rows = activeDivisionCommitmentLimits.value;
  const minAll = Math.min(...rows.map((r) => r.min));
  const maxAll = Math.max(...rows.map((r) => r.max));
  const hasCustom = rows.some((r) => r.isCustom);
  if (!hasCustom) return '0 - 3';
  return `${minAll} - ${maxAll}`;
});

function resetFormDivisionLimitsToDefault() {
  formDivisionCommitmentLimits.value = createDefaultDivisionCommitmentLimits();
}

const formMaxCorrectionDays = ref(7);

const formMorningReminderMinutes = ref(60);
const formEodReminderMinutes = ref(60);
const formSlaWarningPercent = ref(75);

function createDefaultPointSystemForm() {
  return {
    validationMode: 'MODE_1_MANUAL' as 'MODE_1_MANUAL' | 'MODE_1_SHADOW_AI' | 'MODE_2_AI',
    aiConfidenceThreshold: 80,
    aiDailyUserLimit: 15,
    aiCacheTtlHours: 24,
    aiRequireReviewOnVeryHigh: true,
    pointsEffectiveStartDate: getTodayIsoWib(),
    isTrialPeriod: true,
    monthlyClosingWorkday: 3,
    targetPointsJuniorIntern: 350,
    targetPointsStaffSenior: 500,
    targetPointsLeadManagement: 500,
    basePoints: { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 },
    partialInstallments: {
      LOW: [2, 0] as [number, number],
      MEDIUM: [3, 3] as [number, number],
      HIGH: [6, 6] as [number, number],
      VERY_HIGH: [9, 9] as [number, number],
    },
    priorityBonusLowMedium: 5,
    priorityBonusHighVeryHigh: 10,
    maxSelfHighPriorityPerDay: 2,
    disciplineOnTimePoints: 2,
    overtimeBonusPoints: 5,
    holidayWorkBonusPoints: 5,
    blockerBasePoints: { LOW: 8, MEDIUM: 12, HIGH: 20, CRITICAL: 30 },
    blockerFastBonusLowMedium: 5,
    blockerFastBonusHighCritical: 10,
    blockerCrossDivisionBonus: 5,
    blockerPartialSupportPoints: 5,
    blockerAutoApproveWorkdays: 2,
    penaltyNoSubmissionOneSession: 5,
    penaltyNoSubmissionFullDay: 10,
    penaltyCarryOverPerDay: 5,
    penaltyBlockerSlaBreach: { LOW: 5, MEDIUM: 10, HIGH: 15, CRITICAL: 25 },
    penaltyBlockerInternalPauseOverdue: 10,
    penaltyHiddenRiskTeam: 25,
    penaltyHiddenRiskCritical: 50,
    penaltyFakeOrSplitManipulation: 20,
    maxSelfLowTasksBeforeReview: 5,
    sameTopicLowTasksThreshold: 3,
    abnormalNewHighPerDayThreshold: 2,
    abnormalWeeklyHeavyRatioPercent: 60,
    minWeeklyTasksForHeavyRatio: 5,
    managerManualAdjustmentLimit: 30,
    pmProjectAdjustmentLimit: 20,
    disputeWindowWorkdays: 2,
    overtimeReportWindowWorkdays: 1,
  };
}

const formPointSystem = ref(createDefaultPointSystemForm());

const activePointSystem = computed(() => {
  const defaults = createDefaultPointSystemForm();
  const saved = policyMap.value.POINT_SYSTEM?.configurationValues || {};
  return {
    ...defaults,
    ...saved,
    basePoints: { ...defaults.basePoints, ...(saved.basePoints || {}) },
    partialInstallments: {
      LOW: saved.partialInstallments?.LOW || defaults.partialInstallments.LOW,
      MEDIUM: saved.partialInstallments?.MEDIUM || defaults.partialInstallments.MEDIUM,
      HIGH: saved.partialInstallments?.HIGH || defaults.partialInstallments.HIGH,
      VERY_HIGH: saved.partialInstallments?.VERY_HIGH || defaults.partialInstallments.VERY_HIGH,
    },
    blockerBasePoints: { ...defaults.blockerBasePoints, ...(saved.blockerBasePoints || {}) },
    penaltyBlockerSlaBreach: {
      ...defaults.penaltyBlockerSlaBreach,
      ...(saved.penaltyBlockerSlaBreach || {}),
    },
  };
});

const todayStr = computed(() => getTodayIsoWib());

// Policies dictionary by category
const policyMap = computed(() => {
  const map: Record<string, PolicyItem | undefined> = {};
  for (const p of policies.value) {
    map[p.category] = p;
  }
  return map;
});

// Load data
async function loadData() {
  loading.value = true;
  try {
    const res = await apiClient<{ policies: PolicyItem[]; owners: PolicyOwner[]; availableUsers?: SimpleUser[] }>('/policies');
    policies.value = Array.isArray(res.data?.policies) ? res.data.policies : [];
    policyOwners.value = Array.isArray(res.data?.owners) ? res.data.owners : [];
    if (Array.isArray(res.data.availableUsers) && res.data.availableUsers.length > 0) {
      availableUsers.value = res.data.availableUsers.filter(
        (u) => !isInternStatus(u.employmentStatus),
      );
    }

    const auditRes = await apiClient<AuditLogItem[]>('/policies/audit');
    auditLogs.value = Array.isArray(auditRes.data) ? auditRes.data : [];

    try {
      const holidayRes = await apiClient<CompanyHolidayItem[]>('/policies/holidays');
      holidays.value = Array.isArray(holidayRes.data) ? holidayRes.data : [];
    } catch {
      // Tetap lanjutkan jika mock pengujian tidak menyediakan /policies/holidays
    }

    if (availableUsers.value.length === 0) {
      try {
        const usersRes = await apiClient<any>('/v1/organization/users');
        const uList = usersRes.data || [];
        if (Array.isArray(uList) && uList.length > 0) {
          availableUsers.value = uList.filter((u: any) => !isInternStatus(u.employmentStatus));
        }
      } catch {
        try {
          const adminUsersRes = await apiClient<any>('/v1/admin/users?limit=500');
          const raw = adminUsersRes.data?.data || adminUsersRes.data || [];
          if (Array.isArray(raw)) {
            availableUsers.value = raw.filter((u: any) => !isInternStatus(u.employmentStatus));
          }
        } catch {}
      }
    }
  } catch (err: any) {
    showToast(err.message || 'Gagal memuat pengaturan kebijakan.', true);
  } finally {
    loading.value = false;
  }
}

const authStore = useAuthStore();

const canManagePolicyOwners = computed(() => {
  const r = authStore.user?.role;
  if (!r) return true; // fallback for isolated component tests without authStore.user
  return r === 'CEO_MANAGEMENT' || r === 'SYSTEM_ADMIN';
});

const canManageHolidays = computed(() => {
  const r = authStore.user?.role;
  if (!r) return true;
  return r === 'HRGA' || r === 'CEO_MANAGEMENT' || r === 'SYSTEM_ADMIN';
});

async function submitCompanyHoliday() {
  holidayError.value = null;
  const dateStr = newHolidayDate.value.trim();
  const nameStr = newHolidayName.value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    holidayError.value = 'Tanggal libur wajib diisi dengan benar.';
    return;
  }
  if (nameStr.length < 3) {
    holidayError.value = 'Nama hari libur minimal 3 karakter.';
    return;
  }
  holidaySubmitting.value = true;
  try {
    await apiClient('/policies/holidays', {
      method: 'POST',
      body: JSON.stringify({ holidayDate: dateStr, holidayName: nameStr }),
    });
    newHolidayDate.value = '';
    newHolidayName.value = '';
    showToast(`Hari libur "${nameStr}" berhasil ditambahkan.`);
    const holidayRes = await apiClient<CompanyHolidayItem[]>('/policies/holidays');
    holidays.value = Array.isArray(holidayRes.data) ? holidayRes.data : [];
  } catch (err: any) {
    holidayError.value = err?.message || 'Gagal menambahkan hari libur.';
  } finally {
    holidaySubmitting.value = false;
  }
}

async function removeCompanyHoliday(id: string) {
  holidayError.value = null;
  try {
    await apiClient(`/policies/holidays/${id}`, { method: 'DELETE' });
    holidays.value = holidays.value.filter((h) => h.id !== id);
    showToast('Hari libur kantor berhasil dihapus.');
  } catch (err: any) {
    showToast(err?.message || 'Gagal menghapus hari libur.', true);
  }
}

// Kategori di mana pengguna saat ini aktif terdaftar sebagai Pemilik Kebijakan
const userOwnedCategories = computed(() => {
  const currentUserId = authStore.user?.id;
  if (!currentUserId) return [];
  return policyOwners.value
    .filter((o) => o.user?.id === currentUserId)
    .map((o) => o.policyCategory);
});

function getOwnersForCategory(category: string): PolicyOwner[] {
  return policyOwners.value.filter((o) => o.policyCategory === category);
}

// Validasi wewenang perubahan kebijakan (BR-15 & FR-34) — ketat berdasarkan tabel Policy Owners tanpa fallback
function canEditCategory(cat: string): boolean {
  return userOwnedCategories.value.includes(cat);
}

function getCategoryLabel(categoryVal: string): string {
  const found = policyCategoryOptions.find((c) => c.value === categoryVal);
  return found ? found.label : categoryVal;
}

function getInitials(name?: string): string {
  if (!name) return 'PIC';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function isUserAlreadyOwnerOfCategory(userId: string, category: string): boolean {
  return getOwnersForCategory(category).some(
    (o) => o.user?.id === userId && o.id !== editingOwnerId.value,
  );
}

function getUserSubtext(userId?: string): string {
  if (!userId) return '-';
  const owner = policyOwners.value.find((o) => o.user?.id === userId);
  const org = owner?.user?.orgAssignments?.[0];
  if (org) {
    const roleTitle = org.jobTitle || org.role;
    const divName = org.function || org.division?.name;
    return divName ? `${roleTitle} · ${divName}` : `${roleTitle}`;
  }

  const found = availableUsers.value.find((u) => u.id === userId);
  if (found?.jobTitle) {
    return `${found.jobTitle}${found.function ? ` · ${found.function}` : ''}`;
  }
  if (found?.role) {
    return found.role;
  }
  return '-';
}

function openOwnerModal(category?: string) {
  ownerModalError.value = null;
  editingOwnerId.value = null;
  editingOwnerOriginalEffectiveDate.value = null;
  const initialCategory = category || 'CHECKIN_TIMING';
  
  // Pilih default user yang belum aktif ditugaskan pada kategori ini
  const existingUserIds = getOwnersForCategory(initialCategory).map((o) => o.user?.id);
  const candidateUser = availableUsers.value.find((u) => !existingUserIds.includes(u.id)) || availableUsers.value[0];

  ownerForm.value = {
    policyCategory: initialCategory,
    userId: candidateUser?.id || '',
    effectiveDate: todayStr.value,
  };
  isOwnerModalOpen.value = true;
}

function openEditOwnerModal(owner: PolicyOwner) {
  ownerModalError.value = null;
  editingOwnerId.value = owner.id;
  const effStr = owner.effectiveDate ? String(owner.effectiveDate).split('T')[0] : todayStr.value;
  editingOwnerOriginalEffectiveDate.value = effStr;
  ownerForm.value = {
    policyCategory: owner.policyCategory,
    userId: owner.user?.id || '',
    effectiveDate: effStr,
  };
  isOwnerModalOpen.value = true;
}

function closeOwnerModal() {
  isOwnerModalOpen.value = false;
  editingOwnerId.value = null;
  editingOwnerOriginalEffectiveDate.value = null;
  ownerModalError.value = null;
}

const ownerEffectiveMinDate = computed(() => {
  if (
    editingOwnerId.value &&
    editingOwnerOriginalEffectiveDate.value &&
    editingOwnerOriginalEffectiveDate.value < todayStr.value
  ) {
    return editingOwnerOriginalEffectiveDate.value;
  }
  return todayStr.value;
});

async function submitOwnerAssignment() {
  if (!ownerForm.value.userId) {
    ownerModalError.value = 'Silakan pilih pejabat penanggung jawab kebijakan.';
    return;
  }
  if (!ownerForm.value.effectiveDate) {
    ownerModalError.value = 'Silakan tentukan tanggal berlaku efektif.';
    return;
  }

  const keepingOriginalPastDate = Boolean(
    editingOwnerId.value &&
      editingOwnerOriginalEffectiveDate.value &&
      ownerForm.value.effectiveDate === editingOwnerOriginalEffectiveDate.value,
  );
  if (!keepingOriginalPastDate && ownerForm.value.effectiveDate < todayStr.value) {
    ownerModalError.value =
      'Tanggal mulai berlaku penugasan tidak boleh di masa lampau (harus hari ini atau masa depan).';
    return;
  }

  ownerModalSubmitting.value = true;
  ownerModalError.value = null;
  try {
    if (editingOwnerId.value) {
      await apiClient(`/policies/owners/${editingOwnerId.value}`, {
        method: 'PUT',
        body: JSON.stringify({
          policyCategory: ownerForm.value.policyCategory,
          userId: ownerForm.value.userId,
          effectiveDate: ownerForm.value.effectiveDate,
        }),
      });
      showToast('Penugasan pemilik kebijakan berhasil diperbarui.');
    } else {
      await apiClient('/policies/owners', {
        method: 'POST',
        body: JSON.stringify({
          policyCategory: ownerForm.value.policyCategory,
          userId: ownerForm.value.userId,
          effectiveDate: ownerForm.value.effectiveDate,
        }),
      });
      showToast('Penugasan pemilik kebijakan berhasil disimpan.');
    }
    closeOwnerModal();
    await loadData();
    try { await authStore.fetchMe(); } catch {}
  } catch (err: any) {
    ownerModalError.value = err.message || 'Gagal menyimpan penugasan pemilik kebijakan.';
  } finally {
    ownerModalSubmitting.value = false;
  }
}

// State & metode untuk pencabutan penugasan pemilik kebijakan (Revoke)
const ownerToRevoke = ref<PolicyOwner | null>(null);
const isRevokeModalOpen = ref(false);
const revokeModalSubmitting = ref(false);
const revokeModalError = ref<string | null>(null);
const selfRevokeConfirmed = ref(false);

const isRevokingSelf = computed(() => {
  const targetUserId = ownerToRevoke.value?.user?.id;
  const currentUserId = authStore.user?.id;
  return Boolean(targetUserId && currentUserId && targetUserId === currentUserId);
});

const isRevokingLastOwner = computed(() => {
  const cat = ownerToRevoke.value?.policyCategory;
  if (!cat) return false;
  return getOwnersForCategory(cat).length <= 1;
});

function confirmRevokeOwner(owner: PolicyOwner) {
  ownerToRevoke.value = owner;
  revokeModalError.value = null;
  selfRevokeConfirmed.value = false;
  isRevokeModalOpen.value = true;
}

function closeRevokeModal() {
  isRevokeModalOpen.value = false;
  ownerToRevoke.value = null;
  revokeModalError.value = null;
  selfRevokeConfirmed.value = false;
}

async function executeRevokeOwner() {
  if (!ownerToRevoke.value) return;
  if (isRevokingLastOwner.value) {
    revokeModalError.value =
      'Kategori kebijakan tidak boleh kosong tanpa penanggung jawab. Tetapkan pemilik kebijakan pengganti terlebih dahulu sebelum mencabut pemilik terakhir pada kategori ini.';
    return;
  }
  if (isRevokingSelf.value && !selfRevokeConfirmed.value) {
    revokeModalError.value =
      'Harap centang konfirmasi pencabutan wewenang diri sendiri terlebih dahulu.';
    return;
  }
  revokeModalSubmitting.value = true;
  revokeModalError.value = null;
  try {
    await apiClient(`/policies/owners/${ownerToRevoke.value.id}`, {
      method: 'DELETE',
    });
    showToast(`Wewenang ${ownerToRevoke.value.user?.fullName} untuk kategori ${getCategoryLabel(ownerToRevoke.value.policyCategory)} berhasil dicabut.`);
    closeRevokeModal();
    await loadData();
    try { await authStore.fetchMe(); } catch {}
  } catch (err: any) {
    revokeModalError.value = err.message || 'Gagal mencabut wewenang pemilik kebijakan.';
  } finally {
    revokeModalSubmitting.value = false;
  }
}

function syncFormWithActivePolicy() {
  const timing = policyMap.value.CHECKIN_TIMING?.configurationValues;
  if (timing) {
    formMorningOntime.value = timing.morningOnTimeCutoff || '09:00';
    formMorningCutoff.value = timing.morningLockCutoff || '09:30';
    formEodOntime.value = timing.eodOnTimeCutoff || '17:00';
    formEodCutoff.value = timing.eodLockCutoff || '21:00';
  }

  const holidayCfg =
    policyMap.value.HOLIDAY_WORK_POLICY?.configurationValues ||
    policyMap.value.CHECKIN_TIMING?.configurationValues ||
    {};
  formHolidayExpectedOntime.value = holidayCfg.holidayExpectedMorningOnTimeCutoff || '12:00';
  formHolidayExpectedLock.value = holidayCfg.holidayExpectedMorningLockCutoff || '12:30';
  formOptionalWorkdayLock.value =
    holidayCfg.optionalWorkdayMorningLockCutoff || timing?.eodLockCutoff || '21:00';
  const exp = holidayCfg.holidayWorkExpectations || {};
  formHolidayExpectedDivisions.value = Array.isArray(exp.divisions) ? [...exp.divisions] : [];
  formHolidayExpectedRoles.value = Array.isArray(exp.roles) ? [...exp.roles] : [];
  formHolidayExpectedUserIds.value = Array.isArray(exp.userIds) ? [...exp.userIds] : [];

  const sla = policyMap.value.BLOCKER_SLA?.configurationValues;
  if (sla) {
    formSlaL1Hours.value = sla.level1Hours ?? 4;
    formSlaL2Hours.value = sla.level2Hours ?? 8;
    formAutoEscalateHours.value = sla.autoEscalateAfterHours ?? 4;
    formOperatingHoursStart.value = sla.operatingHoursStart || '09:00';
    formOperatingHoursEnd.value = sla.operatingHoursEnd || '17:00';
  }

  const comp = policyMap.value.COMPLIANCE_THRESHOLD?.configurationValues;
  if (comp) {
    formCarryOverAmberDays.value = comp.carryOverAmberDays ?? 3;
    formAllowGreenWithCarryOver.value = comp.allowGreenWithCarryOver ?? true;
  }

  const quota =
    policyMap.value.COMMITMENT_QUOTA?.configurationValues ||
    policyMap.value.COMPLIANCE_THRESHOLD?.configurationValues;
  const syncedLimits = createDefaultDivisionCommitmentLimits();
  if (quota?.divisionCommitmentLimits && typeof quota.divisionCommitmentLimits === 'object') {
    for (const div of DIVISION_COMMITMENT_OPTIONS) {
      const entry = quota.divisionCommitmentLimits[div.value];
      if (entry && typeof entry === 'object') {
        const minVal = Number(entry.minCommitmentsPerDay);
        const maxVal = Number(entry.maxCommitmentsPerDay);
        syncedLimits[div.value] = {
          minCommitmentsPerDay: Number.isInteger(minVal) && minVal >= 1 && minVal <= 10 ? minVal : 1,
          maxCommitmentsPerDay: Number.isInteger(maxVal) && maxVal >= 1 && maxVal <= 10 ? maxVal : 3,
        };
      }
    }
  }
  formDivisionCommitmentLimits.value = syncedLimits;

  const corr = policyMap.value.CORRECTION_WINDOW?.configurationValues;
  if (corr) {
    formMaxCorrectionDays.value = corr.maxCorrectionDays ?? 7;
  }

  const notif = policyMap.value.NOTIFICATION_REMINDER_THRESHOLD?.configurationValues;
  if (notif) {
    formMorningReminderMinutes.value = notif.morningReminderMinutesBefore ?? 60;
    formEodReminderMinutes.value = notif.eodReminderMinutesBefore ?? 60;
    formSlaWarningPercent.value = notif.slaWarningPercent ?? 75;
  }

  const ptDefaults = createDefaultPointSystemForm();
  const ptSaved = policyMap.value.POINT_SYSTEM?.configurationValues || {};
  formPointSystem.value = {
    ...ptDefaults,
    ...ptSaved,
    basePoints: { ...ptDefaults.basePoints, ...(ptSaved.basePoints || {}) },
    partialInstallments: {
      LOW: [...(ptSaved.partialInstallments?.LOW || ptDefaults.partialInstallments.LOW)] as [number, number],
      MEDIUM: [...(ptSaved.partialInstallments?.MEDIUM || ptDefaults.partialInstallments.MEDIUM)] as [number, number],
      HIGH: [...(ptSaved.partialInstallments?.HIGH || ptDefaults.partialInstallments.HIGH)] as [number, number],
      VERY_HIGH: [...(ptSaved.partialInstallments?.VERY_HIGH || ptDefaults.partialInstallments.VERY_HIGH)] as [number, number],
    },
    blockerBasePoints: { ...ptDefaults.blockerBasePoints, ...(ptSaved.blockerBasePoints || {}) },
    penaltyBlockerSlaBreach: {
      ...ptDefaults.penaltyBlockerSlaBreach,
      ...(ptSaved.penaltyBlockerSlaBreach || {}),
    },
  };
}

function openCreateModal(defaultCategory?: string) {
  syncFormWithActivePolicy();
  if (defaultCategory) {
    formCategory.value = defaultCategory;
  } else if (userOwnedCategories.value.length > 0 && !userOwnedCategories.value.includes(formCategory.value)) {
    formCategory.value = userOwnedCategories.value[0];
  }
  formEffectiveDate.value = todayStr.value;
  formEndDate.value = '';
  formJustification.value = '';
  modalError.value = null;
  isModalOpen.value = true;
}

function closeModal() {
  isModalOpen.value = false;
  modalError.value = null;
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (isModalOpen.value) closeModal();
    if (isOwnerModalOpen.value) closeOwnerModal();
    if (isRevokeModalOpen.value) closeRevokeModal();
  }
}

async function submitNewVersion() {
  if (formJustification.value.trim().length < 15) {
    modalError.value = 'Alasan perubahan kebijakan minimal 15 karakter untuk kebutuhan jejak audit kepatuhan.';
    return;
  }

  if (formEffectiveDate.value < todayStr.value) {
    modalError.value = 'Tanggal mulai berlaku tidak boleh di masa lampau (Dilarang Backdating / Ubah Surut).';
    return;
  }

  if (formEndDate.value && formEndDate.value < formEffectiveDate.value) {
    modalError.value = 'Tanggal berakhir kebijakan tidak boleh mendahului tanggal mulai berlaku.';
    return;
  }

  if (!canEditCategory(formCategory.value)) {
    modalError.value = `Akses Ditolak: Anda tidak terdaftar sebagai Pemilik Kebijakan aktif untuk kategori "${getCategoryLabel(formCategory.value)}". Wewenang penerbitan versi baru hanya dimiliki oleh personil yang tercatat pada tabel Penugasan Pemilik Kebijakan.`;
    return;
  }

  const checkIntRange = (val: unknown, min: number, max: number, label: string): string | null => {
    const n = Number(val);
    if (!Number.isInteger(n) || n < min || n > max) {
      return `${label} harus berupa bilangan bulat antara ${min} hingga ${max}.`;
    }
    return null;
  };

  let configurationValues: Record<string, any> = {};

  if (formCategory.value === 'CHECKIN_TIMING') {
    if (!formMorningOntime.value || !formMorningCutoff.value || !formEodOntime.value || !formEodCutoff.value) {
      modalError.value = 'Semua kolom jam batas pagi dan sore wajib diisi.';
      return;
    }
    if (formMorningCutoff.value <= formMorningOntime.value) {
      modalError.value =
        'Batas Kunci Pengisian Pagi (Cut-Off) harus lebih lambat daripada Batas Tepat Waktu Pagi.';
      return;
    }
    if (formEodOntime.value <= formMorningCutoff.value) {
      modalError.value =
        'Batas Tepat Waktu Sore (EOD) harus lebih lambat daripada Batas Kunci Pengisian Pagi.';
      return;
    }
    if (formEodCutoff.value <= formEodOntime.value) {
      modalError.value =
        'Batas Kunci Pengisian Sore (Cut-Off) harus lebih lambat daripada Batas Tepat Waktu Sore (EOD).';
      return;
    }
    configurationValues = {
      morningOnTimeCutoff: formMorningOntime.value,
      morningLockCutoff: formMorningCutoff.value,
      eodOnTimeCutoff: formEodOntime.value,
      eodLockCutoff: formEodCutoff.value,
      timezone: 'Asia/Jakarta',
    };
  } else if (formCategory.value === 'HOLIDAY_WORK_POLICY') {
    if (!formHolidayExpectedOntime.value || !formHolidayExpectedLock.value || !formOptionalWorkdayLock.value) {
      modalError.value = 'Semua kolom jam batas pagi khusus tanggal merah dan akhir pekan wajib diisi.';
      return;
    }
    if (formHolidayExpectedLock.value <= formHolidayExpectedOntime.value) {
      modalError.value =
        'Batas Kunci Pagi Kelompok Tanggal Merah harus lebih lambat daripada Batas Tepat Waktu Pagi Kelompok Tanggal Merah.';
      return;
    }
    configurationValues = {
      holidayExpectedMorningOnTimeCutoff: formHolidayExpectedOntime.value,
      holidayExpectedMorningLockCutoff: formHolidayExpectedLock.value,
      optionalWorkdayMorningLockCutoff: formOptionalWorkdayLock.value,
      holidayWorkExpectations: {
        divisions: [...formHolidayExpectedDivisions.value],
        roles: [...formHolidayExpectedRoles.value],
        userIds: [...formHolidayExpectedUserIds.value],
      },
    };
  } else if (formCategory.value === 'BLOCKER_SLA') {
    const errL1 = checkIntRange(formSlaL1Hours.value, 1, 24, 'Batas Respon Jenjang Pertama');
    const errL2 = checkIntRange(formSlaL2Hours.value, 1, 48, 'Batas Penanganan Jenjang Lanjutan');
    const errAuto = checkIntRange(formAutoEscalateHours.value, 1, 24, 'Batas Waktu Naik ke Atasan Berikutnya');
    const rangeErr = errL1 || errL2 || errAuto;
    if (rangeErr) {
      modalError.value = rangeErr;
      return;
    }
    if (Number(formSlaL2Hours.value) < Number(formSlaL1Hours.value)) {
      modalError.value =
        'Batas Penanganan Jenjang Lanjutan tidak boleh lebih pendek daripada Batas Respon Jenjang Pertama.';
      return;
    }
    if (!formOperatingHoursStart.value || !formOperatingHoursEnd.value) {
      modalError.value = 'Jam Mulai dan Jam Selesai operasional wajib diisi.';
      return;
    }
    if (formOperatingHoursEnd.value <= formOperatingHoursStart.value) {
      modalError.value = 'Jam Selesai Operasional harus lebih lambat daripada Jam Mulai Operasional.';
      return;
    }
    configurationValues = {
      level1Hours: Number(formSlaL1Hours.value),
      level2Hours: Number(formSlaL2Hours.value),
      autoEscalateAfterHours: Number(formAutoEscalateHours.value),
      operatingHoursStart: formOperatingHoursStart.value,
      operatingHoursEnd: formOperatingHoursEnd.value,
      countWeekends: false,
      operatingDays: [1, 2, 3, 4, 5],
      autoEmergencyImpacts: ['PRODUCTION'],
    };
  } else if (formCategory.value === 'COMPLIANCE_THRESHOLD') {
    const errDays = checkIntRange(formCarryOverAmberDays.value, 1, 10, 'Ambang Saran Kuning (YELLOW) Tugas Berlanjut');
    if (errDays) {
      modalError.value = errDays;
      return;
    }
    configurationValues = {
      carryOverAmberDays: Number(formCarryOverAmberDays.value),
      allowGreenWithCarryOver: true,
      maxConsecutiveNoSubmissions: 2,
    };
  } else if (formCategory.value === 'COMMITMENT_QUOTA') {
    const normalizedDivisionLimits: Record<string, DivisionCommitmentLimitEntry> = {};
    for (const div of DIVISION_COMMITMENT_OPTIONS) {
      const entry = formDivisionCommitmentLimits.value[div.value] || {
        minCommitmentsPerDay: 1,
        maxCommitmentsPerDay: 3,
      };
      const errMin = checkIntRange(
        entry.minCommitmentsPerDay,
        1,
        10,
        `Batas Minimal Komitmen Divisi ${div.label}`,
      );
      if (errMin) {
        modalError.value = errMin;
        return;
      }
      const errMax = checkIntRange(
        entry.maxCommitmentsPerDay,
        1,
        10,
        `Batas Maksimal Komitmen Divisi ${div.label}`,
      );
      if (errMax) {
        modalError.value = errMax;
        return;
      }
      const minVal = Number(entry.minCommitmentsPerDay);
      const maxVal = Number(entry.maxCommitmentsPerDay);
      if (minVal > maxVal) {
        modalError.value = `Batas Minimal Komitmen Divisi ${div.label} (${minVal}) tidak boleh lebih besar daripada Batas Maksimalnya (${maxVal}).`;
        return;
      }
      normalizedDivisionLimits[div.value] = {
        minCommitmentsPerDay: minVal,
        maxCommitmentsPerDay: maxVal,
      };
    }
    configurationValues = {
      minCommitmentsPerDay: 0,
      maxCommitmentsPerDay: 3,
      zeroCommitmentRequiresReason: true,
      divisionCommitmentLimits: normalizedDivisionLimits,
    };
  } else if (formCategory.value === 'CORRECTION_WINDOW') {
    const errCorr = checkIntRange(formMaxCorrectionDays.value, 1, 30, 'Batas Jendela Pengajuan Koreksi');
    if (errCorr) {
      modalError.value = errCorr;
      return;
    }
    configurationValues = {
      maxCorrectionDays: Number(formMaxCorrectionDays.value),
      requireDirectManagerApproval: true,
      requireHrgaApproval: true,
    };
  } else if (formCategory.value === 'POINT_SYSTEM') {
    const pt = formPointSystem.value;
    const ptIntErr =
      checkIntRange(pt.targetPointsJuniorIntern, 50, 2000, 'Target Bulanan Magang / Junior') ||
      checkIntRange(pt.targetPointsStaffSenior, 50, 2000, 'Target Bulanan Staf / Senior') ||
      checkIntRange(pt.targetPointsLeadManagement, 50, 2000, 'Target Bulanan Lead / Head / PM') ||
      checkIntRange(pt.basePoints.LOW, 1, 200, 'Poin Dasar Low') ||
      checkIntRange(pt.basePoints.MEDIUM, 1, 200, 'Poin Dasar Medium') ||
      checkIntRange(pt.basePoints.HIGH, 1, 200, 'Poin Dasar High') ||
      checkIntRange(pt.basePoints.VERY_HIGH, 1, 200, 'Poin Dasar Very High') ||
      checkIntRange(pt.priorityBonusLowMedium, 0, 100, 'Bonus Prioritas Tinggi (Low/Medium)') ||
      checkIntRange(pt.priorityBonusHighVeryHigh, 0, 100, 'Bonus Prioritas Tinggi (High/Very High)') ||
      checkIntRange(pt.maxSelfHighPriorityPerDay, 1, 10, 'Batas Prioritas Tinggi Mandiri per Hari') ||
      checkIntRange(pt.disciplineOnTimePoints, 0, 20, 'Poin Disiplin Harian') ||
      checkIntRange(pt.overtimeBonusPoints, 0, 50, 'Tambahan Poin Lembur') ||
      checkIntRange(pt.holidayWorkBonusPoints, 0, 50, 'Tambahan Poin Kerja Tanggal Merah') ||
      checkIntRange(pt.penaltyNoSubmissionOneSession, 0, 50, 'Pengurangan Tidak Lapor 1 Sesi') ||
      checkIntRange(pt.penaltyNoSubmissionFullDay, 0, 100, 'Pengurangan Tidak Lapor Seharian') ||
      checkIntRange(pt.penaltyCarryOverPerDay, 0, 50, 'Pengurangan Tugas Berlanjut per Hari') ||
      checkIntRange(pt.penaltyHiddenRiskTeam, 0, 100, 'Pengurangan Menyembunyikan Risiko (Tim)') ||
      checkIntRange(pt.penaltyHiddenRiskCritical, 0, 150, 'Pengurangan Menyembunyikan Risiko (Kritis)') ||
      checkIntRange(pt.penaltyFakeOrSplitManipulation, 0, 100, 'Pengurangan Bukti Palsu / Manipulasi') ||
      checkIntRange(pt.aiConfidenceThreshold, 50, 99, 'Ambang Keyakinan Otomatis AI (%)') ||
      checkIntRange(pt.aiDailyUserLimit, 5, 50, 'Batas Klik Saran AI per Karyawan per Hari') ||
      checkIntRange(pt.aiCacheTtlHours, 1, 72, 'Masa Simpan Cache Saran AI (Jam)');

    if (ptIntErr) {
      modalError.value = ptIntErr;
      return;
    }
    if (
      !(
        Number(pt.basePoints.LOW) < Number(pt.basePoints.MEDIUM) &&
        Number(pt.basePoints.MEDIUM) < Number(pt.basePoints.HIGH) &&
        Number(pt.basePoints.HIGH) < Number(pt.basePoints.VERY_HIGH)
      )
    ) {
      modalError.value = 'Urutan poin dasar harus menanjak: Low < Medium < High < Very High.';
      return;
    }
    for (const wKey of ['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH'] as const) {
      const h1 = Number(pt.partialInstallments[wKey][0]);
      const h2 = Number(pt.partialInstallments[wKey][1]);
      const bVal = Number(pt.basePoints[wKey]);
      if (!Number.isInteger(h1) || !Number.isInteger(h2) || h1 < 0 || h2 < 0 || h1 + h2 >= bVal) {
        modalError.value = `Total cicilan Hari 1 + Hari 2 untuk bobot ${wKey} harus lebih kecil dari poin dasarnya (${bVal}).`;
        return;
      }
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(pt.pointsEffectiveStartDate || '').trim())) {
      modalError.value = 'Tanggal Mulai Berlaku Perhitungan Poin wajib diisi.';
      return;
    }
    configurationValues = {
      ...pt,
      basePoints: {
        LOW: Number(pt.basePoints.LOW),
        MEDIUM: Number(pt.basePoints.MEDIUM),
        HIGH: Number(pt.basePoints.HIGH),
        VERY_HIGH: Number(pt.basePoints.VERY_HIGH),
      },
      partialInstallments: {
        LOW: [Number(pt.partialInstallments.LOW[0]), Number(pt.partialInstallments.LOW[1])],
        MEDIUM: [Number(pt.partialInstallments.MEDIUM[0]), Number(pt.partialInstallments.MEDIUM[1])],
        HIGH: [Number(pt.partialInstallments.HIGH[0]), Number(pt.partialInstallments.HIGH[1])],
        VERY_HIGH: [Number(pt.partialInstallments.VERY_HIGH[0]), Number(pt.partialInstallments.VERY_HIGH[1])],
      },
      targetPointsJuniorIntern: Number(pt.targetPointsJuniorIntern),
      targetPointsStaffSenior: Number(pt.targetPointsStaffSenior),
      targetPointsLeadManagement: Number(pt.targetPointsLeadManagement),
      priorityBonusLowMedium: Number(pt.priorityBonusLowMedium),
      priorityBonusHighVeryHigh: Number(pt.priorityBonusHighVeryHigh),
      maxSelfHighPriorityPerDay: Number(pt.maxSelfHighPriorityPerDay),
      disciplineOnTimePoints: Number(pt.disciplineOnTimePoints),
      overtimeBonusPoints: Number(pt.overtimeBonusPoints),
      holidayWorkBonusPoints: Number(pt.holidayWorkBonusPoints),
      penaltyNoSubmissionOneSession: Number(pt.penaltyNoSubmissionOneSession),
      penaltyNoSubmissionFullDay: Number(pt.penaltyNoSubmissionFullDay),
      penaltyCarryOverPerDay: Number(pt.penaltyCarryOverPerDay),
      penaltyHiddenRiskTeam: Number(pt.penaltyHiddenRiskTeam),
      penaltyHiddenRiskCritical: Number(pt.penaltyHiddenRiskCritical),
      penaltyFakeOrSplitManipulation: Number(pt.penaltyFakeOrSplitManipulation),
      aiConfidenceThreshold: Number(pt.aiConfidenceThreshold),
      aiDailyUserLimit: Number(pt.aiDailyUserLimit),
      aiCacheTtlHours: Number(pt.aiCacheTtlHours),
      aiRequireReviewOnVeryHigh: Boolean(pt.aiRequireReviewOnVeryHigh),
      monthlyClosingWorkday: Number(pt.monthlyClosingWorkday),
    };
  } else {
    const errMorn = checkIntRange(formMorningReminderMinutes.value, 5, 180, 'Pengingat Pagi');
    const errEod = checkIntRange(formEodReminderMinutes.value, 5, 180, 'Pengingat Sore EOD');
    const errWarn = checkIntRange(formSlaWarningPercent.value, 10, 99, 'Ambang Peringatan Batas Waktu Kendala');
    const remErr = errMorn || errEod || errWarn;
    if (remErr) {
      modalError.value = remErr;
      return;
    }
    configurationValues = {
      morningReminderMinutesBefore: Number(formMorningReminderMinutes.value),
      eodReminderMinutesBefore: Number(formEodReminderMinutes.value),
      slaWarningPercent: Number(formSlaWarningPercent.value),
    };
  }

  modalSubmitting.value = true;
  modalError.value = null;

  const serializeForCompare = (val: unknown): string => {
    if (val === null || val === undefined) return String(val);
    if (Array.isArray(val)) return `[${val.map(serializeForCompare).join(',')}]`;
    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      return `{${Object.keys(obj)
        .sort()
        .map((key) => `${JSON.stringify(key)}:${serializeForCompare(obj[key])}`)
        .join(',')}}`;
    }
    return JSON.stringify(val);
  };

  const activePol = policyMap.value[formCategory.value];
  if (activePol && !activePol.isIllustrative && activePol.configurationValues) {
    const prev = activePol.configurationValues;
    const isSame = Object.keys(configurationValues).every(
      (k) => serializeForCompare(prev[k]) === serializeForCompare(configurationValues[k]),
    );
    if (isSame) {
      modalError.value =
        'Tidak ada perubahan nilai parameter dibandingkan kebijakan yang sedang berlaku saat ini. Silakan ubah minimal satu parameter sebelum menyimpan.';
      modalSubmitting.value = false;
      return;
    }
  }

  try {
    await apiClient('/policies', {
      method: 'POST',
      body: JSON.stringify({
        category: formCategory.value,
        configurationValues,
        isIllustrative: false, // Perubahan resmi menandai parameter non-ilustratif
        effectiveDate: formEffectiveDate.value,
        endDate: formEndDate.value ? formEndDate.value : undefined,
        changeJustification: formJustification.value.trim(),
      }),
    });

    showToast('Versi kebijakan baru berhasil disimpan dan diterapkan.');
    closeModal();
    await loadData();
  } catch (err: any) {
    modalError.value = err.message || 'Gagal menyimpan versi kebijakan baru.';
  } finally {
    modalSubmitting.value = false;
  }
}

function formatDateDisplay(val?: string | null): string {
  if (!val) return '-';
  return formatDateWib(val, val);
}

function formatTimestampDisplay(val: string): string {
  return formatDateTimeWib(val, val);
}

function formatCategoryLabel(cat?: string): string {
  switch (cat) {
    case 'CHECKIN_TIMING':
      return 'Jam Kerja & Cut-Off Harian';
    case 'HOLIDAY_WORK_POLICY':
      return 'Jadwal Tanggal Merah & Akhir Pekan';
    case 'BLOCKER_SLA':
      return 'Target Waktu Penanganan Kendala';
    case 'COMPLIANCE_THRESHOLD':
      return 'Ambang Batas Tugas Berlanjut';
    case 'COMMITMENT_QUOTA':
      return 'Batas Komitmen Harian per Divisi';
    case 'CORRECTION_WINDOW':
      return 'Jendela Pengajuan Koreksi';
    case 'NOTIFICATION_REMINDER_THRESHOLD':
      return 'Ambang Notifikasi & Pengingat';
    case 'POINT_SYSTEM':
      return 'Aturan Angka & Mode Sistem Poin Performa';
    default:
      return cat || 'Umum';
  }
}

function formatAuditChanges(log: AuditLogItem): string {
  const after = log.valueAfter;
  const before = log.valueBefore;
  if (!after) return 'Versi Baru Diterapkan';

  if (log.actionCode === 'POLICY_OWNER_ASSIGNED') {
    const targetUser = availableUsers.value.find((u) => u.id === after.userId);
    const userName = after.userName || targetUser?.fullName || after.userId || 'Pejabat Terpilih';
    return `Penugasan Pemilik: ${userName} (${formatCategoryLabel(after.category || log.category)})`;
  }

  if (log.actionCode === 'POLICY_OWNER_UPDATED') {
    const prevName = before?.userName || 'PIC Sebelumnya';
    const nextName = after.userName || 'PIC Baru';
    return `Perubahan Pemilik: ${prevName} → ${nextName} (${formatCategoryLabel(after.category || log.category)})`;
  }

  if (log.actionCode === 'POLICY_OWNER_REVOKED') {
    const prevName = before?.userName || 'PIC';
    return `Pencabutan Wewenang: ${prevName} (${formatCategoryLabel(before?.category || log.category)})`;
  }

  if (log.category === 'CHECKIN_TIMING') {
    const parts: string[] = [];
    if (after.morningLockCutoff) {
      if (before?.morningLockCutoff && before.morningLockCutoff !== after.morningLockCutoff) {
        parts.push(`Cut-Off Pagi: ${before.morningLockCutoff} → ${after.morningLockCutoff} WIB`);
      } else {
        parts.push(`Cut-Off Pagi: ${after.morningLockCutoff} WIB`);
      }
    }
    if (after.morningOnTimeCutoff) {
      if (before?.morningOnTimeCutoff && before.morningOnTimeCutoff !== after.morningOnTimeCutoff) {
        parts.push(`On-Time Pagi: ${before.morningOnTimeCutoff} → ${after.morningOnTimeCutoff} WIB`);
      } else {
        parts.push(`On-Time Pagi: ${after.morningOnTimeCutoff} WIB`);
      }
    }
    if (after.eodLockCutoff) {
      if (before?.eodLockCutoff && before.eodLockCutoff !== after.eodLockCutoff) {
        parts.push(`Cut-Off EOD: ${before.eodLockCutoff} → ${after.eodLockCutoff} WIB`);
      } else {
        parts.push(`Cut-Off EOD: ${after.eodLockCutoff} WIB`);
      }
    }
    if (after.eodOnTimeCutoff) {
      if (before?.eodOnTimeCutoff && before.eodOnTimeCutoff !== after.eodOnTimeCutoff) {
        parts.push(`On-Time EOD: ${before.eodOnTimeCutoff} → ${after.eodOnTimeCutoff} WIB`);
      }
    }
    return parts.join(' · ') || 'Parameter Cut-Off Diperbarui';
  }

  if (log.category === 'HOLIDAY_WORK_POLICY') {
    const parts: string[] = [];
    if (after.holidayExpectedMorningOnTimeCutoff || after.holidayExpectedMorningLockCutoff) {
      parts.push(
        `Tanggal Merah: ${after.holidayExpectedMorningOnTimeCutoff || '12:00'} / ${after.holidayExpectedMorningLockCutoff || '12:30'} WIB`,
      );
    }
    if (after.optionalWorkdayMorningLockCutoff) {
      parts.push(`Akhir Pekan/Sukarela: s.d. ${after.optionalWorkdayMorningLockCutoff} WIB`);
    }
    const exp = after.holidayWorkExpectations;
    if (exp && typeof exp === 'object') {
      const divCount = Array.isArray(exp.divisions) ? exp.divisions.length : 0;
      const roleCount = Array.isArray(exp.roles) ? exp.roles.length : 0;
      const userCount = Array.isArray(exp.userIds) ? exp.userIds.length : 0;
      parts.push(`Kelompok Masuk: ${divCount} divisi, ${roleCount} peran, ${userCount} karyawan`);
    }
    return parts.join(' · ') || 'Jadwal Tanggal Merah Diperbarui';
  }

  if (log.category === 'COMMITMENT_QUOTA') {
    if (after.divisionCommitmentLimits && typeof after.divisionCommitmentLimits === 'object') {
      const changedDivs: string[] = [];
      for (const div of DIVISION_COMMITMENT_OPTIONS) {
        const bLim = before?.divisionCommitmentLimits?.[div.value] || {
          minCommitmentsPerDay: 1,
          maxCommitmentsPerDay: 3,
        };
        const aLim = after.divisionCommitmentLimits[div.value];
        if (!aLim) continue;
        const bTxt = `${bLim.minCommitmentsPerDay ?? 1}–${bLim.maxCommitmentsPerDay ?? 3}`;
        const aTxt = `${aLim.minCommitmentsPerDay ?? 1}–${aLim.maxCommitmentsPerDay ?? 3}`;
        if (bTxt !== aTxt) {
          changedDivs.push(`${div.label}: ${bTxt} → ${aTxt}`);
        }
      }
      if (changedDivs.length > 0) {
        return `Batas Komitmen (${changedDivs.join(', ')})`;
      }
    }
    return 'Batas Komitmen Harian per Divisi Diperbarui';
  }

  if (log.category === 'BLOCKER_SLA') {
    const parts: string[] = [];
    if (after.level1Hours !== undefined) {
      if (before?.level1Hours !== undefined && before.level1Hours !== after.level1Hours) {
        parts.push(`Respon Jenjang 1: ${before.level1Hours}j → ${after.level1Hours}j`);
      } else {
        parts.push(`Respon Jenjang 1: ${after.level1Hours}j Kerja`);
      }
    }
    if (after.level2Hours !== undefined) {
      if (before?.level2Hours !== undefined && before.level2Hours !== after.level2Hours) {
        parts.push(`Penanganan Jenjang Lanjutan: ${before.level2Hours}j → ${after.level2Hours}j`);
      } else {
        parts.push(`Penanganan Jenjang Lanjutan: ${after.level2Hours}j Kerja`);
      }
    }
    if (after.autoEscalateAfterHours !== undefined) {
      if (before?.autoEscalateAfterHours !== undefined && before.autoEscalateAfterHours !== after.autoEscalateAfterHours) {
        parts.push(`Batas Naik Jenjang: ${before.autoEscalateAfterHours}j → ${after.autoEscalateAfterHours}j`);
      } else {
        parts.push(`Batas Naik Jenjang: ${after.autoEscalateAfterHours}j`);
      }
    }
    return parts.join(' · ') || 'Target Waktu Kendala Diperbarui';
  }

  if (log.category === 'COMPLIANCE_THRESHOLD') {
    const parts: string[] = [];
    if (after.carryOverAmberDays !== undefined) {
      if (before?.carryOverAmberDays !== undefined && before.carryOverAmberDays !== after.carryOverAmberDays) {
        parts.push(`Ambang Carry-Over: ${before.carryOverAmberDays} → ${after.carryOverAmberDays} Hari`);
      } else {
        parts.push(`Ambang Carry-Over: ${after.carryOverAmberDays} Hari`);
      }
    }
    if (after.divisionCommitmentLimits && typeof after.divisionCommitmentLimits === 'object') {
      const changedDivs: string[] = [];
      for (const div of DIVISION_COMMITMENT_OPTIONS) {
        const bLim = before?.divisionCommitmentLimits?.[div.value] || {
          minCommitmentsPerDay: 1,
          maxCommitmentsPerDay: 3,
        };
        const aLim = after.divisionCommitmentLimits[div.value];
        if (!aLim) continue;
        const bTxt = `${bLim.minCommitmentsPerDay ?? 1}–${bLim.maxCommitmentsPerDay ?? 3}`;
        const aTxt = `${aLim.minCommitmentsPerDay ?? 1}–${aLim.maxCommitmentsPerDay ?? 3}`;
        if (bTxt !== aTxt) {
          changedDivs.push(`${div.label}: ${bTxt} → ${aTxt}`);
        }
      }
      if (changedDivs.length > 0) {
        parts.push(`Batas Komitmen (${changedDivs.join(', ')})`);
      }
    }
    return parts.join(' · ') || 'Ambang Batas Kepatuhan Diperbarui';
  }

  if (log.category === 'CORRECTION_WINDOW') {
    const afterDays = after.maxCorrectionDays ?? 7;
    if (before?.maxCorrectionDays !== undefined && before.maxCorrectionDays !== afterDays) {
      return `Batas Koreksi: ${before.maxCorrectionDays} → ${afterDays} Hari Kerja`;
    }
    return `Batas Koreksi: ${afterDays} Hari Kerja`;
  }

  if (log.category === 'NOTIFICATION_REMINDER_THRESHOLD') {
    const parts: string[] = [];
    if (after.morningReminderMinutesBefore !== undefined) {
      if (
        before?.morningReminderMinutesBefore !== undefined &&
        before.morningReminderMinutesBefore !== after.morningReminderMinutesBefore
      ) {
        parts.push(
          `Pengingat Pagi: ${before.morningReminderMinutesBefore} → ${after.morningReminderMinutesBefore} menit`,
        );
      } else {
        parts.push(`Pengingat Pagi: ${after.morningReminderMinutesBefore} menit`);
      }
    }
    if (after.eodReminderMinutesBefore !== undefined) {
      if (
        before?.eodReminderMinutesBefore !== undefined &&
        before.eodReminderMinutesBefore !== after.eodReminderMinutesBefore
      ) {
        parts.push(
          `Pengingat Sore: ${before.eodReminderMinutesBefore} → ${after.eodReminderMinutesBefore} menit`,
        );
      } else {
        parts.push(`Pengingat Sore: ${after.eodReminderMinutesBefore} menit`);
      }
    }
    if (after.slaWarningPercent !== undefined) {
      if (
        before?.slaWarningPercent !== undefined &&
        before.slaWarningPercent !== after.slaWarningPercent
      ) {
        parts.push(
          `Peringatan Batas Kendala: ${before.slaWarningPercent}% → ${after.slaWarningPercent}%`,
        );
      } else {
        parts.push(`Peringatan Batas Kendala: ${after.slaWarningPercent}%`);
      }
    }
    return parts.join(' · ') || 'Pengaturan Pengingat & Notifikasi Diperbarui';
  }

  if (log.category === 'POINT_SYSTEM') {
    const modeTxt =
      after.validationMode === 'MODE_2_AI'
        ? 'Mode 2 (Rekomendasi Layanan AI)'
        : after.validationMode === 'MODE_1_SHADOW_AI'
          ? 'Mode 1 + Uji Bayangan AI (Shadow Mode)'
          : 'Mode 1 (Pemeriksaan Penuh Atasan)';
    const bp = after.basePoints || { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 };
    return `Mode: ${modeTxt} · Target: ${after.targetPointsJuniorIntern ?? 350}/${after.targetPointsStaffSenior ?? 500} · Bobot: ${bp.LOW}/${bp.MEDIUM}/${bp.HIGH}/${bp.VERY_HIGH} · Prioritas Tinggi: +${after.priorityBonusLowMedium ?? 5}/+${after.priorityBonusHighVeryHigh ?? 10} (maks. ${after.maxSelfHighPriorityPerDay ?? 2}/hari) · Lembur +${after.overtimeBonusPoints ?? 5} · Tgl Merah +${after.holidayWorkBonusPoints ?? 5}`;
  }

  return 'Versi Kebijakan Diterapkan';
}

const filteredAuditLogs = computed(() => {
  const list = Array.isArray(auditLogs.value) ? auditLogs.value : [];
  const q = auditSearchQuery.value.trim().toLowerCase();
  return list.filter((log) => {
    if (auditCategoryFilter.value && log.category !== auditCategoryFilter.value) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      formatCategoryLabel(log.category),
      log.actor?.fullName || '',
      log.actor?.email || '',
      log.changeJustification || '',
      formatAuditChanges(log),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
});

const hasActiveAuditFilters = computed(
  () => auditSearchQuery.value.trim().length > 0 || auditCategoryFilter.value !== '',
);

function resetAuditFilters() {
  auditSearchQuery.value = '';
  auditCategoryFilter.value = '';
}

function exportAuditCSV() {
  const sourceLogs = filteredAuditLogs.value;
  if (sourceLogs.length === 0) {
    showToast('Tidak ada jejak audit untuk diunduh.', true);
    return;
  }

  const escapeCsv = (val: unknown) =>
    `"${String(val ?? '').replace(/"/g, '""')}"`;

  const headers = ['ID', 'Waktu', 'Pengubah', 'Email', 'Kategori', 'Tanggal Efektif', 'Alasan Perubahan', 'Perubahan Parameter'];
  const rows = sourceLogs.map((log) =>
    [
      log.id,
      formatTimestampDisplay(log.timestamp),
      log.actor?.fullName || 'System',
      log.actor?.email || '-',
      formatCategoryLabel(log.category),
      formatDateDisplay(log.effectiveDate),
      log.changeJustification || '',
      formatAuditChanges(log),
    ]
      .map(escapeCsv)
      .join(','),
  );

  const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', objectUrl);
  link.setAttribute('download', `workpulse-policy-audit-${todayStr.value}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

function showToast(msg: string, isError = false) {
  if (isError) {
    errorMessage.value = msg;
  } else {
    toastMessage.value = msg;
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
  loadData();
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <div class="admin-layout">
    <!-- Top Navigation Bar -->
    <TopBar breadcrumb="Administration / Pengaturan Kebijakan" />

    <!-- Toast Notifications -->
    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = null"
      @clear-error="errorMessage = null"
    />

    <main class="content-container">
      <!-- Page Header -->
      <div class="page-header">
        <div>
          <div class="kicker">
            <ShieldAlert :size="14" />
            <span>Administration · Policy Governance & Versioned Audit</span>
          </div>
          <h1>Pengaturan Kebijakan Sistem (Policy Settings)</h1>
          <p class="subtitle">
            Konfigurasi parameter operasional organisasi: jam kerja dan batas penguncian formulir (cut-off), target waktu penanganan kendala berjenjang, ambang batas tugas berlanjut (carry-over), kebijakan hari bebas komitmen, serta penegakan tanggal berlaku efektif tanpa perubahan surut.
          </p>
        </div>
        <div class="header-actions">
          <button class="btn btn-primary" type="button" @click="openCreateModal()">
            <Plus :size="18" />
            <span>+ Buat Versi Kebijakan Baru</span>
          </button>
        </div>
      </div>

      <!-- 4 Summary Metric Cards -->
      <section class="metrics-grid" aria-label="Ringkasan Kebijakan Sistem">
        <article class="metric-card">
          <div class="metric-top">
            <span class="metric-label">Morning Cut-Off</span>
            <span class="badge badge-info">Komitmen Pagi</span>
          </div>
          <div class="metric-value">
            {{ policyMap.CHECKIN_TIMING?.configurationValues?.morningLockCutoff || '09:30' }} WIB
          </div>
          <div class="metric-sub">
            On-Time Deadline: {{ policyMap.CHECKIN_TIMING?.configurationValues?.morningOnTimeCutoff || '09:00' }} WIB
          </div>
        </article>

        <article class="metric-card">
          <div class="metric-top">
            <span class="metric-label">EOD Cut-Off</span>
            <span class="badge badge-info">Evaluasi Sore</span>
          </div>
          <div class="metric-value">
            {{ policyMap.CHECKIN_TIMING?.configurationValues?.eodLockCutoff || '21:00' }} WIB
          </div>
          <div class="metric-sub">
            On-Time Deadline: {{ policyMap.CHECKIN_TIMING?.configurationValues?.eodOnTimeCutoff || '17:00' }} WIB
          </div>
        </article>

        <article class="metric-card">
          <div class="metric-top">
            <span class="metric-label">Target Waktu Penanganan Kendala</span>
            <span class="badge badge-active">Acuan Respon</span>
          </div>
          <div class="metric-value">
            {{ policyMap.BLOCKER_SLA?.configurationValues?.level1Hours || 4 }}j / {{ policyMap.BLOCKER_SLA?.configurationValues?.level2Hours || 8 }}j Kerja
          </div>
          <div class="metric-sub">
            Batas naik ke atasan berikutnya: {{ policyMap.BLOCKER_SLA?.configurationValues?.autoEscalateAfterHours || 4 }} jam tanpa ditanggapi
          </div>
        </article>

        <article class="metric-card">
          <div class="metric-top">
            <span class="metric-label">Versi Audit Tercatat</span>
            <span class="badge badge-neutral">Jejak Audit</span>
          </div>
          <div class="metric-value">{{ auditLogs.length }} Versi</div>
          <div class="metric-sub">Riwayat versi tersimpan aman tanpa overwrite</div>
        </article>
      </section>

      <!-- Architecture Principle Callout -->
      <div class="callout">
        <Info class="callout-icon" :size="20" />
        <div class="callout-content">
          <div class="callout-title">Prinsip Tata Kelola Kebijakan Organisasi</div>
          <p>
            Perubahan nilai kebijakan tidak pernah menimpa (overwrite) rekaman historis secara langsung. Setiap modifikasi parameter akan menerbitkan <strong>Versi Kebijakan Baru</strong> dengan tanggal berlaku efektif mulai hari ini atau masa depan. Penegakan status penguncian formulir otomatis dijalankan secara konsisten oleh sistem guna menjaga integritas dan akuntabilitas kerja.
          </p>
        </div>
      </div>

      <!-- SECTION 1: Jam Kerja & Batas Pengiriman -->
      <section class="policy-section">
        <div class="policy-head">
          <div class="policy-head-info">
            <h2>
              <Clock :size="18" />
              <span>1. Jam Kerja, Batas Pengiriman & Penguncian Cut-Off</span>
            </h2>
            <p>Menetapkan jadwal kerja operasional, batas on-time check-in, dan jendela cut-off penguncian formulir otomatis.</p>
          </div>
          <div class="head-badges">
            <span v-if="policyMap.CHECKIN_TIMING?.isIllustrative" class="badge badge-illustrative">
              Nilai Awal
            </span>
            <button
              v-if="canEditCategory('CHECKIN_TIMING')"
              type="button"
              class="btn-section-edit"
              data-testid="btn-edit-section-timing"
              @click="openCreateModal('CHECKIN_TIMING')"
            >
              Ubah Pengaturan
            </button>
          </div>
        </div>
        <div class="policy-body">
          <div class="params-grid">
            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Morning On-Time Deadline</span>
                <span class="badge badge-ontime">On-Time</span>
              </div>
              <div class="param-value-box">
                <span class="param-value">{{ policyMap.CHECKIN_TIMING?.configurationValues?.morningOnTimeCutoff || '09:00' }}</span>
                <span class="param-unit">WIB</span>
              </div>
              <div class="param-desc">Batas waktu pengiriman Morning Commitment agar berstatus On-Time. Pengingat otomatis dikirim {{ policyMap.NOTIFICATION_REMINDER_THRESHOLD?.configurationValues?.morningReminderMinutesBefore ?? 60 }} menit sebelumnya.</div>
              <div class="param-status-rule">
                <span class="badge badge-ontime">On-Time</span>
                <span class="status-note">Pengiriman sebelum jam deadline dihitung tepat waktu</span>
              </div>
            </div>

            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Morning Cut-Off & Penguncian Formulir</span>
                <span class="badge badge-cutoff">Cut-Off</span>
              </div>
              <div class="param-value-box">
                <span class="param-value">{{ policyMap.CHECKIN_TIMING?.configurationValues?.morningLockCutoff || '09:30' }}</span>
                <span class="param-unit">WIB</span>
              </div>
              <div class="param-desc">Batas akhir pengisian komitmen pagi. Pengiriman antara deadline & cutoff berstatus LATE. Melewati batas ini form <strong>LOCKED</strong>.</div>
              <div class="param-status-rule">
                <span class="badge badge-late">Late</span>
                <span class="badge badge-neutral">Locked</span>
                <span class="status-note">Setelah cutoff otomatis tercatat No Submission</span>
              </div>
            </div>

            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">EOD On-Time Deadline</span>
                <span class="badge badge-ontime">On-Time</span>
              </div>
              <div class="param-value-box">
                <span class="param-value">{{ policyMap.CHECKIN_TIMING?.configurationValues?.eodOnTimeCutoff || '17:00' }}</span>
                <span class="param-unit">WIB</span>
              </div>
              <div class="param-desc">Batas waktu pengisian evaluasi EOD Outcome harian sebelum jam pulang resmi perusahaan.</div>
              <div class="param-status-rule">
                <span class="badge badge-ontime">On-Time</span>
                <span class="status-note">Pengiriman sebelum deadline berstatus On-Time</span>
              </div>
            </div>

            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">EOD Cut-Off & Penguncian Malam Hari</span>
                <span class="badge badge-cutoff">Cut-Off</span>
              </div>
              <div class="param-value-box">
                <span class="param-value">{{ policyMap.CHECKIN_TIMING?.configurationValues?.eodLockCutoff || '21:00' }}</span>
                <span class="param-unit">WIB</span>
              </div>
              <div class="param-desc">Batas toleransi evaluasi kerja harian. Melewati batas cut-off sore, hari dinyatakan selesai dan form EOD <strong>LOCKED</strong>.</div>
              <div class="param-status-rule">
                <span class="badge badge-neutral">Locked</span>
                <span class="status-note">Koreksi pasca-cut-off hanya lewat alur koreksi resmi</span>
              </div>
            </div>
          </div>
          <div class="policy-guidance">
            <strong>Prinsip Penguncian Formulir:</strong> Status Locked mencegah manipulasi pengisian retroaktif di luar jam kerja. Anggota tim yang melewatkan jam cut-off tidak dapat lagi mengisi form secara reguler; sistem otomatis mencatat status <code>No Submission</code> pada hari kerja tersebut dan memerlukan pengajuan <em>Correction Request</em> bertahap.
          </div>
        </div>
      </section>

      <!-- SECTION 2: Jadwal Tanggal Merah, Akhir Pekan & Kelompok Diwajarkan Masuk -->
      <section class="policy-section">
        <div class="policy-head">
          <div class="policy-head-info">
            <h2>
              <Calendar :size="18" />
              <span>2. Jadwal Tanggal Merah, Akhir Pekan &amp; Kelompok Diwajarkan Masuk</span>
            </h2>
            <p>Aturan batas jam pagi tersendiri untuk kelompok yang diwajarkan masuk di tanggal merah serta pengisian sukarela di Sabtu/Minggu dan hari libur resmi.</p>
          </div>
          <div class="head-badges">
            <span v-if="policyMap.HOLIDAY_WORK_POLICY?.isIllustrative" class="badge badge-illustrative">
              Nilai Awal
            </span>
            <button
              v-if="canEditCategory('HOLIDAY_WORK_POLICY')"
              type="button"
              class="btn-section-edit"
              data-testid="btn-edit-section-holiday-policy"
              @click="openCreateModal('HOLIDAY_WORK_POLICY')"
            >
              Ubah Pengaturan
            </button>
          </div>
        </div>
        <div class="policy-body">
          <div class="holiday-expectations-summary" data-testid="holiday-work-expectations-summary">
            <div class="division-limits-summary-head">
              <strong>Ringkasan Jadwal Tanggal Merah &amp; Akhir Pekan</strong>
              <span>Sabtu &amp; Minggu bersifat opsional (tidak dihitung Tidak Lapor)</span>
            </div>
            <div class="holiday-timing-pills">
              <div class="division-limit-chip">
                <span class="div-chip-name">Kelompok Diwajarkan Masuk Tanggal Merah</span>
                <span class="div-chip-val mono">
                  Tepat Waktu {{ activeHolidayTimingSummary.holidayExpectedOnTime }} · Kunci {{ activeHolidayTimingSummary.holidayExpectedLock }} WIB
                </span>
              </div>
              <div class="division-limit-chip">
                <span class="div-chip-name">Akhir Pekan &amp; Sukarela Tanggal Merah</span>
                <span class="div-chip-val mono">
                  Terbuka s.d. {{ activeHolidayTimingSummary.optionalWorkdayLock }} WIB
                </span>
              </div>
            </div>
            <div class="holiday-group-tags">
              <template v-if="activeHolidayTimingSummary.hasAnyGroup">
                <span v-if="activeHolidayTimingSummary.divisionLabels.length > 0" class="holiday-group-line">
                  <strong>Divisi:</strong> {{ activeHolidayTimingSummary.divisionLabels.join(', ') }}
                </span>
                <span v-if="activeHolidayTimingSummary.roleLabels.length > 0" class="holiday-group-line">
                  <strong>Peran:</strong> {{ activeHolidayTimingSummary.roleLabels.join(', ') }}
                </span>
                <span v-if="activeHolidayTimingSummary.userLabels.length > 0" class="holiday-group-line">
                  <strong>Karyawan Khusus:</strong> {{ activeHolidayTimingSummary.userLabels.join(', ') }}
                </span>
              </template>
              <span v-else class="holiday-group-empty">
                Belum ada kelompok khusus ditetapkan — seluruh karyawan bebas memilih masuk secara sukarela di tanggal merah.
              </span>
            </div>
          </div>
        </div>
      </section>

      <!-- SECTION 3: Target Waktu Penanganan Kendala -->
      <section class="policy-section">
        <div class="policy-head">
          <div class="policy-head-info">
            <h2>
              <AlertTriangle :size="18" />
              <span>3. Target Waktu Respon &amp; Eskalasi Berjenjang Kendala</span>
            </h2>
            <p>Aturan batas waktu bagi penanggung jawab untuk menanggapi kendala di setiap jenjang wewenang sebelum dinaikkan ke pimpinan di atasnya.</p>
          </div>
          <div class="head-badges">
            <span v-if="policyMap.BLOCKER_SLA?.isIllustrative" class="badge badge-illustrative">
              Nilai Awal
            </span>
            <button
              v-if="canEditCategory('BLOCKER_SLA')"
              type="button"
              class="btn-section-edit"
              data-testid="btn-edit-section-sla"
              @click="openCreateModal('BLOCKER_SLA')"
            >
              Ubah Pengaturan
            </button>
          </div>
        </div>
        <div class="policy-body">
          <div class="params-grid">
            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Batas Respon Jenjang Pertama</span>
                <span class="badge badge-active">Penanggung Jawab Awal</span>
              </div>
              <div class="param-value-box">
                <span class="param-value">{{ policyMap.BLOCKER_SLA?.configurationValues?.level1Hours || 4 }}</span>
                <span class="param-unit">Jam Kerja</span>
              </div>
              <div class="param-desc">Batas waktu bagi penanggung jawab pertama (Atasan Langsung, Ketua Proyek, atau PIC terkait) untuk menanggapi laporan kendala dalam {{ policyMap.BLOCKER_SLA?.configurationValues?.level1Hours || 4 }} jam kerja dan memulai penanganan awal.</div>
            </div>

            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Batas Penanganan Jenjang Lanjutan</span>
                <span class="badge badge-warning">Pimpinan di Atasnya</span>
              </div>
              <div class="param-value-box">
                <span class="param-value">{{ policyMap.BLOCKER_SLA?.configurationValues?.level2Hours || 8 }}</span>
                <span class="param-unit">Jam Kerja</span>
              </div>
              <div class="param-desc">Batas waktu penanganan setelah kendala naik ke pimpinan satu tingkat di atasnya (Kepala Divisi, Pengarah Proyek, atau Direksi) selama {{ policyMap.BLOCKER_SLA?.configurationValues?.level2Hours || 8 }} jam kerja. Jika melewati batas ini belum tuntas, kendala naik lagi hingga tingkat Direksi dan berstatus Lewat Batas Waktu.</div>
            </div>

            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Batas Waktu Naik ke Atasan Berikutnya</span>
                <span class="badge badge-danger">Naik Otomatis</span>
              </div>
              <div class="param-value-box">
                <span class="param-value">{{ policyMap.BLOCKER_SLA?.configurationValues?.autoEscalateAfterHours || 4 }}</span>
                <span class="param-unit">jam kerja tanpa ditanggapi</span>
              </div>
              <div class="param-desc">Jika kendala belum ditanggapi sama sekali selama {{ policyMap.BLOCKER_SLA?.configurationValues?.autoEscalateAfterHours || 4 }} jam kerja, sistem meneruskan kendala satu tingkat ke atasan di atasnya secara berjenjang.</div>
            </div>

            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Jam Kerja Perhitungan Waktu</span>
                <span class="badge badge-info">Senin - Jumat</span>
              </div>
              <div class="param-value-box">
                <span class="param-value compact" data-testid="policy-operating-hours-display">
                  {{ policyMap.BLOCKER_SLA?.configurationValues?.operatingHoursStart || '09:00' }} - {{ policyMap.BLOCKER_SLA?.configurationValues?.operatingHoursEnd || '17:00' }}
                </span>
                <span class="param-unit">WIB</span>
              </div>
              <div class="param-desc">Perhitungan Mode Jam Kerja berjalan pada hari Senin–Jumat pukul {{ policyMap.BLOCKER_SLA?.configurationValues?.operatingHoursStart || '09:00' }}–{{ policyMap.BLOCKER_SLA?.configurationValues?.operatingHoursEnd || '17:00' }} WIB dan otomatis dijeda di luar jam kerja serta hari libur kantor (kecuali tiket Darurat 24/7).</div>
            </div>
          </div>
          <div class="policy-guidance">
            <strong>Panduan Alur Eskalasi Berjenjang &amp; Perbedaannya dengan Tingkat Keparahan (Severity):</strong> (1) <strong>Rantai Wewenang Dinamis:</strong> Jenjang mengikuti posisi pelapor secara otomatis (N+1 → N+2 → Direksi); jika yang melapor adalah Supervisor atau Kepala Divisi, maka jenjang pertamanya langsung atasan di atasnya hingga bermuara di Direktur/CEO, dan jika penanggung jawab sedang cuti/memiliki Reviewer Sementara aktif, kendala otomatis dialihkan. (2) <strong>Berdampingan dengan Severity Kendala:</strong> Parameter di atas mengatur batas waktu tanggap di setiap jenjang jabatan, sedangkan target waktu penyelesaian masalah secara keseluruhan mengikuti tingkat keparahan kendala saat dilaporkan (<em>Critical</em> 2 jam, <em>High</em> 4 jam, <em>Medium</em> 8 jam, <em>Low</em> 24 jam). Khusus kendala <em>Critical</em>, pemberitahuan eskalasi darurat dikirim seketika ke pimpinan tanpa menunggu batas waktu normal.
          </div>
        </div>
      </section>

      <!-- SECTION 4: Carry-Over Threshold -->
      <section class="policy-section">
        <div class="policy-head">
          <div class="policy-head-info">
            <h2>
              <Layers :size="18" />
              <span>4. Ambang Batas Carry-Over Berulang & Larangan Kunci GREEN</span>
            </h2>
            <p>Aturan deteksi tugas berlanjut tanpa menghukum atau mengunci hak refleksi mandiri karyawan.</p>
          </div>
          <div class="head-badges">
            <span v-if="policyMap.COMPLIANCE_THRESHOLD?.isIllustrative" class="badge badge-illustrative">
              Nilai Awal
            </span>
            <button
              v-if="canEditCategory('COMPLIANCE_THRESHOLD')"
              type="button"
              class="btn-section-edit"
              data-testid="btn-edit-section-carryover"
              @click="openCreateModal('COMPLIANCE_THRESHOLD')"
            >
              Ubah Pengaturan
            </button>
          </div>
        </div>
        <div class="policy-body">
          <div class="params-grid">
            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Ambang Peringatan Saran YELLOW (Kuning)</span>
                <span class="badge badge-warning">Hari ke-{{ policyMap.COMPLIANCE_THRESHOLD?.configurationValues?.carryOverAmberDays ?? 3 }}+</span>
              </div>
              <div class="param-value-box">
                <span class="param-value">{{ policyMap.COMPLIANCE_THRESHOLD?.configurationValues?.carryOverAmberDays || 3 }}</span>
                <span class="param-unit">Hari Berturut-turut</span>
              </div>
              <div class="param-desc">Tugas yang dipilih <strong>Lanjutkan Besok</strong> sebanyak {{ policyMap.COMPLIANCE_THRESHOLD?.configurationValues?.carryOverAmberDays ?? 3 }} hari berturut-turut memicu status saran minimal YELLOW dari sistem.</div>
            </div>

            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Proteksi Hak Opsi GREEN</span>
                <span class="badge badge-active">Hak Karyawan</span>
              </div>
              <div class="param-value-box">
                <span class="param-value text-green">Bebas Dipilih (Tidak Terkunci)</span>
              </div>
              <div class="param-desc">Opsi GREEN pada Morning maupun EOD dapat dipilih secara bebas oleh karyawan dengan konfirmasi refleksi mandiri.</div>
            </div>
          </div>
          <div class="policy-guidance">
            <strong>Prinsip Kepatuhan Transparan:</strong> Sistem WorkPulse menolak pola antarmuka punitif. Deteksi carry-over berulang dihadirkan melalui penanda tugas berlanjut dan dialog refleksi persuasif, guna membangun transparansi tanpa merampas hak anggota tim.
          </div>
        </div>
      </section>

      <!-- SECTION 5: Zero-Commitment & Batas Komitmen per Divisi -->
      <section class="policy-section">
        <div class="policy-head">
          <div class="policy-head-info">
            <h2>
              <CheckCircle2 :size="18" />
              <span>5. Kebijakan Hari Bebas Komitmen (Zero-Commitment) &amp; Batas Komitmen per Divisi</span>
            </h2>
            <p>Pengaturan toleransi hari kerja tanpa komitmen terencana untuk skenario pelatihan atau penugasan khusus.</p>
          </div>
          <div class="head-badges">
            <span v-if="policyMap.COMMITMENT_QUOTA?.isIllustrative" class="badge badge-illustrative">
              Nilai Awal
            </span>
            <button
              v-if="canEditCategory('COMMITMENT_QUOTA')"
              type="button"
              class="btn-section-edit"
              data-testid="btn-edit-section-commitment-limits"
              @click="openCreateModal('COMMITMENT_QUOTA')"
            >
              Ubah Batas Komitmen
            </button>
          </div>
        </div>
        <div class="policy-body">
          <div class="params-grid">
            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Batas Jumlah Komitmen Harian</span>
                <span class="badge badge-info">{{ commitmentLimitRangeBadge }}</span>
              </div>
              <div class="param-value-box">
                <span class="param-value">{{ commitmentLimitRangeValue }}</span>
                <span class="param-unit">Komitmen</span>
              </div>
              <div class="param-desc">Rentang komitmen pagi per divisi yang berlaku untuk karyawan (klik tombol <strong>Ubah Batas Komitmen</strong> di kanan atas kartu ini untuk mengubahnya).</div>
            </div>

            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Penanganan Kasus 0 Komitmen</span>
                <span class="badge badge-neutral">Wajib Alasan &amp; Cek Atasan</span>
              </div>
              <div class="param-value-box">
                <span class="param-value text-bold">Diperiksa Atasan</span>
              </div>
              <div class="param-desc">Jika 0 komitmen dipilih, karyawan wajib mengisi alasan yang jelas lalu pengajuan langsung dikirim ke atasan untuk diperiksa (Disetujui, Diminta Isi Ulang 60 Menit, atau Ditolak sebagai Pelanggaran).</div>
            </div>
          </div>
          <div class="division-limits-summary" data-testid="division-commitment-limits-table">
            <div class="division-limits-summary-head">
              <strong>Batas Minimal &amp; Maksimal Komitmen per Divisi</strong>
              <span>Pilihan 0 Komitmen tetap tersedia universal dengan alasan sah &amp; pemeriksaan atasan</span>
            </div>
            <div class="division-limits-grid">
              <div
                v-for="item in activeDivisionCommitmentLimits"
                :key="item.key"
                :class="['division-limit-chip', { custom: item.isCustom }]"
              >
                <span class="div-chip-name">{{ item.label }}</span>
                <span class="div-chip-val mono">
                  {{ item.min === item.max ? `${item.min} Komitmen` : `${item.min}–${item.max} Komitmen` }}
                </span>
              </div>
            </div>
          </div>
          <div class="policy-guidance">
            <strong>Makna Status Bebas Komitmen:</strong> Status <strong>Bebas Komitmen (Disetujui)</strong> baru berlaku setelah pengajuan 0 Komitmen diperiksa dan disetujui oleh atasan langsung; dicatat tersendiri (bukan status GREEN dan bukan No Submission).
          </div>
        </div>
      </section>

      <!-- SECTION 6: Effective Date & Anti-Backdating -->
      <section class="policy-section">
        <div class="policy-head">
          <div class="policy-head-info">
            <h2>
              <ShieldAlert :size="18" />
              <span>6. Penegakan Tanggal Efektif & Larangan Ubah Surut (Anti-Backdating)</span>
            </h2>
            <p>Aturan integritas data legal agar histori performa masa lampau tidak dapat diubah surut.</p>
          </div>
        </div>
        <div class="policy-body">
          <div class="params-grid">
            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Validasi Tanggal Berlaku Efektif</span>
                <span class="badge badge-info">Integritas Data</span>
              </div>
              <div class="param-value-box">
                <span class="param-value text-green">Hari Ini / Masa Depan</span>
              </div>
              <div class="param-desc">Tanggal mulai berlaku kebijakan baru WAJIB hari ini atau masa depan. Input tanggal lampau otomatis ditolak sistem.</div>
            </div>

            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Alasan Perubahan Kebijakan</span>
                <span class="badge badge-info">Wajib Diisi</span>
              </div>
              <div class="param-value-box">
                <span class="param-value text-primary">Justifikasi Bisnis Wajib</span>
              </div>
              <div class="param-desc">Setiap penerbitan versi baru wajib menyertakan minimal 15 karakter alasan bisnis untuk kebutuhan jejak audit ISO/HRGA.</div>
            </div>
          </div>
        </div>
      </section>

      <!-- SECTION 7: Jendela Pengajuan Koreksi & Pengingat Otomatis -->
      <section class="policy-section" id="secCorrectionAndReminder">
        <div class="policy-head">
          <div class="policy-head-info">
            <h2>
              <Bell :size="18" />
              <span>7. Jendela Pengajuan Koreksi &amp; Ambang Pengingat Otomatis</span>
            </h2>
            <p>Pengaturan batas hari kerja pengajuan koreksi komitmen/evaluasi serta jadwal pengingat otomatis sebelum tenggat.</p>
          </div>
          <div class="head-badges">
            <span
              v-if="policyMap.CORRECTION_WINDOW?.isIllustrative || policyMap.NOTIFICATION_REMINDER_THRESHOLD?.isIllustrative"
              class="badge badge-illustrative"
            >
              Nilai Awal
            </span>
            <button
              v-if="canEditCategory('CORRECTION_WINDOW')"
              type="button"
              class="btn-section-edit"
              data-testid="btn-edit-section-correction"
              @click="openCreateModal('CORRECTION_WINDOW')"
            >
              Ubah Koreksi
            </button>
            <button
              v-if="canEditCategory('NOTIFICATION_REMINDER_THRESHOLD')"
              type="button"
              class="btn-section-edit"
              data-testid="btn-edit-section-reminder"
              @click="openCreateModal('NOTIFICATION_REMINDER_THRESHOLD')"
            >
              Ubah Pengingat
            </button>
          </div>
        </div>
        <div class="policy-body">
          <div class="params-grid">
            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Batas Jendela Pengajuan Koreksi</span>
                <span class="badge badge-info">Koreksi Mandiri</span>
              </div>
              <div class="param-value-box">
                <span class="param-value">{{ policyMap.CORRECTION_WINDOW?.configurationValues?.maxCorrectionDays ?? 7 }}</span>
                <span class="param-unit">Hari Kerja</span>
              </div>
              <div class="param-desc">Batas maksimal pengajuan koreksi komitmen pagi maupun evaluasi sore sejak tanggal kerja terkait setelah formulir terkunci.</div>
            </div>

            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Pengingat Komitmen Pagi</span>
                <span class="badge badge-ontime">Otomatis Pagi</span>
              </div>
              <div class="param-value-box">
                <span class="param-value">{{ policyMap.NOTIFICATION_REMINDER_THRESHOLD?.configurationValues?.morningReminderMinutesBefore ?? 60 }}</span>
                <span class="param-unit">Menit Sebelum Batas</span>
              </div>
              <div class="param-desc">Jeda waktu pengiriman pengingat otomatis sebelum jam batas tepat waktu komitmen pagi tiba.</div>
            </div>

            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Pengingat Evaluasi Sore (EOD)</span>
                <span class="badge badge-ontime">Otomatis Sore</span>
              </div>
              <div class="param-value-box">
                <span class="param-value">{{ policyMap.NOTIFICATION_REMINDER_THRESHOLD?.configurationValues?.eodReminderMinutesBefore ?? 60 }}</span>
                <span class="param-unit">Menit Sebelum Batas</span>
              </div>
              <div class="param-desc">Jeda waktu pengiriman pengingat otomatis sebelum jam batas tepat waktu evaluasi sore tiba.</div>
            </div>

            <div class="param-item">
              <div class="param-item-header">
                <span class="param-title">Ambang Peringatan Batas Waktu Kendala</span>
                <span class="badge badge-warning">Peringatan Dini</span>
              </div>
              <div class="param-value-box">
                <span class="param-value">{{ policyMap.NOTIFICATION_REMINDER_THRESHOLD?.configurationValues?.slaWarningPercent ?? 75 }}</span>
                <span class="param-unit">% dari Target Waktu</span>
              </div>
              <div class="param-desc">Persentase waktu terpakai sebelum sistem mengirimkan pengingat dini kepada penanggung jawab kendala.</div>
            </div>
          </div>
          <div class="policy-guidance">
            <strong>Keterbukaan Parameter:</strong> Seluruh nilai pada seksi ini dapat diperbarui langsung melalui tombol <strong>+ Buat Versi Kebijakan Baru</strong> oleh pejabat berwenang pada kategori terkait.
          </div>
        </div>
      </section>

      <!-- SECTION 8: Aturan Angka & Mode Sistem Poin Performa -->
      <section class="policy-section" id="secPointSystem" data-testid="point-system-section">
        <div class="policy-head">
          <div class="policy-head-info">
            <h2>
              <Award :size="18" />
              <span>8. Aturan Angka &amp; Mode Sistem Poin Performa</span>
            </h2>
            <p>Pengaturan mode validasi bobot, target poin bulanan, angka poin hasil kerja, bonus lembur/tanggal merah, Blocker, serta pengurangan poin.</p>
          </div>
          <div class="head-badges">
            <span
              v-if="policyMap.POINT_SYSTEM?.isIllustrative"
              class="badge badge-illustrative"
            >
              Nilai Awal
            </span>
            <router-link
              v-if="canManagePolicyOwners"
              to="/admin/ai-settings"
              class="btn-section-edit"
              data-testid="link-ai-settings"
            >
              <ExternalLink :size="14" />
              <span>Pengaturan Layanan AI</span>
            </router-link>
            <router-link
              to="/point-examples"
              class="btn-section-edit"
              data-testid="link-point-examples"
            >
              <ExternalLink :size="14" />
              <span>Kelola Contoh Bobot Divisi</span>
            </router-link>
            <button
              v-if="canEditCategory('POINT_SYSTEM')"
              type="button"
              class="btn-section-edit"
              data-testid="btn-edit-section-point-system"
              @click="openCreateModal('POINT_SYSTEM')"
            >
              Ubah Pengaturan
            </button>
          </div>
        </div>
        <div class="policy-body">
          <div class="point-system-grid">
            <!-- Kartu 1: Mode Validasi Bobot Aktif -->
            <div class="ps-card">
              <div class="ps-card-head">
                <span class="ps-card-title">Mode Validasi Bobot Aktif</span>
                <span class="badge badge-ontime">
                  {{ activePointSystem.isTrialPeriod ? 'Masa Uji Coba 1 Bulan' : 'Berlaku Resmi' }}
                </span>
              </div>
              <div class="ps-highlight">
                <span class="ps-highlight-text">
                  {{
                    activePointSystem.validationMode === 'MODE_2_AI'
                      ? 'Mode 2 — Rekomendasi Layanan AI'
                      : activePointSystem.validationMode === 'MODE_1_SHADOW_AI'
                        ? 'Mode 1 + Uji Bayangan AI (Shadow Mode)'
                        : 'Mode 1 — Persetujuan Penuh Atasan'
                  }}
                </span>
              </div>
              <dl class="ps-kv-list">
                <div class="ps-kv-row">
                  <dt>Mulai Dihitung</dt>
                  <dd>{{ formatDateDisplay(activePointSystem.pointsEffectiveStartDate) }}</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Jadwal Tutup Buku</dt>
                  <dd>Hari Kerja ke-{{ activePointSystem.monthlyClosingWorkday }} bulan berikut</dd>
                </div>
                <div v-if="activePointSystem.validationMode !== 'MODE_1_MANUAL'" class="ps-kv-row">
                  <dt>Ambang Keyakinan AI</dt>
                  <dd class="mono">&gt;= {{ activePointSystem.aiConfidenceThreshold }}% · Maks. {{ activePointSystem.aiDailyUserLimit }} klik/hari</dd>
                </div>
              </dl>
            </div>

            <!-- Kartu 2: Target Poin Bulanan -->
            <div class="ps-card">
              <div class="ps-card-head">
                <span class="ps-card-title">Target Poin Bulanan</span>
                <span class="badge badge-info">Otomatis Sesuai Libur</span>
              </div>
              <div class="ps-highlight ps-highlight-num">
                <span class="ps-big-num">
                  {{ activePointSystem.targetPointsJuniorIntern }} / {{ activePointSystem.targetPointsStaffSenior }}
                </span>
                <span class="ps-unit">Poin / 20 Hari Kerja</span>
              </div>
              <dl class="ps-kv-list">
                <div class="ps-kv-row">
                  <dt>Magang / Junior</dt>
                  <dd class="mono">{{ activePointSystem.targetPointsJuniorIntern }} poin</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Staf / Senior / Spesialis</dt>
                  <dd class="mono">{{ activePointSystem.targetPointsStaffSenior }} poin</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Lead / Manager / Head / PM</dt>
                  <dd class="mono">{{ activePointSystem.targetPointsLeadManagement }} poin</dd>
                </div>
              </dl>
            </div>

            <!-- Kartu 3: Poin Dasar & Cicilan Sebagian -->
            <div class="ps-card">
              <div class="ps-card-head">
                <span class="ps-card-title">Poin Dasar Hasil Kerja</span>
                <span class="badge badge-info">4 Bobot Resmi</span>
              </div>
              <div class="ps-weight-table" aria-label="Tabel poin dasar dan cicilan sebagian">
                <div class="ps-wt-head">
                  <span>Bobot</span>
                  <span class="align-right">Selesai</span>
                  <span class="align-right">Cicilan H1 / H2</span>
                </div>
                <div class="ps-wt-row">
                  <span class="ps-wt-name">Low</span>
                  <span class="ps-wt-val mono positive">+{{ activePointSystem.basePoints.LOW }}</span>
                  <span class="ps-wt-part mono">{{ activePointSystem.partialInstallments.LOW.join(' + ') }}</span>
                </div>
                <div class="ps-wt-row">
                  <span class="ps-wt-name">Medium</span>
                  <span class="ps-wt-val mono positive">+{{ activePointSystem.basePoints.MEDIUM }}</span>
                  <span class="ps-wt-part mono">{{ activePointSystem.partialInstallments.MEDIUM.join(' + ') }}</span>
                </div>
                <div class="ps-wt-row">
                  <span class="ps-wt-name">High</span>
                  <span class="ps-wt-val mono positive">+{{ activePointSystem.basePoints.HIGH }}</span>
                  <span class="ps-wt-part mono">{{ activePointSystem.partialInstallments.HIGH.join(' + ') }}</span>
                </div>
                <div class="ps-wt-row">
                  <span class="ps-wt-name">Very High</span>
                  <span class="ps-wt-val mono positive">+{{ activePointSystem.basePoints.VERY_HIGH }}</span>
                  <span class="ps-wt-part mono">{{ activePointSystem.partialInstallments.VERY_HIGH.join(' + ') }}</span>
                </div>
              </div>
            </div>

            <!-- Kartu 4: Bonus Prioritas, Disiplin, & Tambahan Waktu -->
            <div class="ps-card">
              <div class="ps-card-head">
                <span class="ps-card-title">Bonus, Disiplin, &amp; Blocker</span>
                <span class="badge badge-ontime">Persetujuan Atasan</span>
              </div>
              <dl class="ps-kv-list">
                <div class="ps-kv-row">
                  <dt>Prioritas Tinggi (Low / Med)</dt>
                  <dd class="mono positive">+{{ activePointSystem.priorityBonusLowMedium }}</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Prioritas Tinggi (High / Very High)</dt>
                  <dd class="mono positive">+{{ activePointSystem.priorityBonusHighVeryHigh }}</dd>
                </div>
                <div class="ps-kv-row" data-testid="ps-max-self-high-row">
                  <dt>Batas Prioritas Tinggi Mandiri</dt>
                  <dd class="mono">{{ activePointSystem.maxSelfHighPriorityPerDay ?? 2 }} tugas / hari</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Lembur / Kerja Tanggal Merah</dt>
                  <dd class="mono positive">+{{ activePointSystem.overtimeBonusPoints }} / +{{ activePointSystem.holidayWorkBonusPoints }}</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Disiplin Laporan Tepat Waktu</dt>
                  <dd class="mono positive">+{{ activePointSystem.disciplineOnTimePoints }} / hari</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Blocker PIC (L / M / H / Crit)</dt>
                  <dd class="mono positive">
                    +{{ activePointSystem.blockerBasePoints.LOW }} / +{{ activePointSystem.blockerBasePoints.MEDIUM }} / +{{ activePointSystem.blockerBasePoints.HIGH }} / +{{ activePointSystem.blockerBasePoints.CRITICAL }}
                  </dd>
                </div>
              </dl>
            </div>

            <!-- Kartu 5: Aturan Pengurangan Poin (-) -->
            <div class="ps-card" data-testid="point-system-penalties-card">
              <div class="ps-card-head">
                <span class="ps-card-title">Aturan Pengurangan Poin (-)</span>
                <span class="badge badge-danger">Pelanggaran &amp; Telat</span>
              </div>
              <dl class="ps-kv-list">
                <div class="ps-kv-row">
                  <dt>Tidak Lapor ke-2 dst. (1 sesi / penuh)</dt>
                  <dd class="mono negative">
                    -{{ activePointSystem.penaltyNoSubmissionOneSession }} / -{{ activePointSystem.penaltyNoSubmissionFullDay }}
                  </dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Tugas Berlanjut tanpa Blocker</dt>
                  <dd class="mono negative">-{{ activePointSystem.penaltyCarryOverPerDay }} / hari</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Sembunyikan Risiko (Head / Direktur)</dt>
                  <dd class="mono negative">
                    -{{ activePointSystem.penaltyHiddenRiskTeam }} / -{{ activePointSystem.penaltyHiddenRiskCritical }}
                  </dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Bukti Palsu / Pecah Bobot</dt>
                  <dd class="mono negative">-{{ activePointSystem.penaltyFakeOrSplitManipulation }}</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Blocker Lewat Batas (L / M / H / C)</dt>
                  <dd class="mono negative">
                    -{{ activePointSystem.penaltyBlockerSlaBreach.LOW }} / -{{ activePointSystem.penaltyBlockerSlaBreach.MEDIUM }} / -{{ activePointSystem.penaltyBlockerSlaBreach.HIGH }} / -{{ activePointSystem.penaltyBlockerSlaBreach.CRITICAL }}
                  </dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Jeda Internal &gt;24 Jam Kerja</dt>
                  <dd class="mono negative">-{{ activePointSystem.penaltyBlockerInternalPauseOverdue }}</dd>
                </div>
              </dl>
              <div class="ps-card-footnote">Catatan: Tidak Lapor ke-1 dalam sebulan = 0 poin (pengingat).</div>
            </div>

            <!-- Kartu 6: Batas Pemeriksaan & Wewenang Poin -->
            <div class="ps-card" data-testid="point-system-guardrails-card">
              <div class="ps-card-head">
                <span class="ps-card-title">Batas Pemeriksaan &amp; Wewenang</span>
                <span class="badge badge-info">Aturan Pengaman</span>
              </div>
              <dl class="ps-kv-list">
                <div class="ps-kv-row">
                  <dt>Batas Tugas Low Mandiri</dt>
                  <dd class="mono">Maks. {{ activePointSystem.maxSelfLowTasksBeforeReview }} / hari</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Wajib Cek Atasan</dt>
                  <dd>Ke-{{ activePointSystem.maxSelfLowTasksBeforeReview + 1 }}+ atau ≥{{ activePointSystem.sameTopicLowTasksThreshold }} topik sama</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Penyesuaian Manual Atasan</dt>
                  <dd class="mono">Maks. ±{{ activePointSystem.managerManualAdjustmentLimit }} poin</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Kontribusi Proyek (PM)</dt>
                  <dd class="mono">Maks. ±{{ activePointSystem.pmProjectAdjustmentLimit }} poin</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Batas Klarifikasi &amp; Banding</dt>
                  <dd class="mono">{{ activePointSystem.disputeWindowWorkdays }} hari kerja</dd>
                </div>
                <div class="ps-kv-row">
                  <dt>Batas Kirim Laporan Lembur</dt>
                  <dd class="mono">{{ activePointSystem.overtimeReportWindowWorkdays ?? 1 }} hari kerja</dd>
                </div>
              </dl>
            </div>
          </div>

          <div class="policy-guidance">
            <strong>Keterbukaan Parameter:</strong> Seluruh angka poin, bonus, target, dan pengurangan di atas dapat diperbarui melalui tombol <strong>Ubah Pengaturan</strong> tanpa mengubah kode dan tidak mengubah catatan poin hari yang sudah lewat.
          </div>
        </div>
      </section>

      <!-- Daftar Hari Libur Kantor (CompanyHoliday) -->
      <section
        class="policy-section"
        aria-label="Daftar Hari Libur Kantor"
        data-testid="company-holidays-section"
      >
        <div class="policy-head">
          <div class="policy-head-info">
            <div class="policy-title-row">
              <Calendar :size="20" class="policy-icon" />
              <h2>Daftar Hari Libur Kantor &amp; Tanggal Merah</h2>
              <span class="badge badge-info">{{ holidays.length }} Tanggal Terdaftar</span>
            </div>
            <p class="policy-desc">
              Tanggal libur resmi yang didaftarkan di sini otomatis dilewati dalam perhitungan batas waktu Mode Jam Kerja dan rekap hari kerja harian.
            </p>
          </div>
        </div>
        <div class="policy-body">
          <form
            v-if="canManageHolidays"
            class="holiday-add-form"
            @submit.prevent="submitCompanyHoliday"
          >
            <input
              v-model="newHolidayDate"
              type="date"
              class="input-control holiday-date-input"
              aria-label="Tanggal hari libur"
              data-testid="input-holiday-date"
              required
            />
            <input
              v-model="newHolidayName"
              type="text"
              class="input-control holiday-name-input"
              placeholder="Nama hari libur (mis. Hari Raya Natal / Cuti Bersama)..."
              aria-label="Nama hari libur"
              data-testid="input-holiday-name"
              required
            />
            <button
              type="submit"
              class="btn btn-primary"
              data-testid="btn-add-holiday"
              :disabled="holidaySubmitting"
            >
              <Plus :size="15" />
              <span>{{ holidaySubmitting ? 'Menyimpan...' : 'Tambah Libur' }}</span>
            </button>
          </form>
          <p v-if="holidayError" class="holiday-error-msg">{{ holidayError }}</p>

          <div v-if="holidays.length === 0" class="empty-owners-box mt-2">
            <span class="text-muted">Belum ada hari libur kantor tambahan yang tercatat.</span>
          </div>
          <div v-else class="table-card mt-2">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Keterangan Hari Libur</th>
                  <th v-if="canManageHolidays" style="text-align: right;">Aksi</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="hol in holidays" :key="hol.id">
                  <td><strong>{{ formatDateWib(hol.holidayDate) }}</strong></td>
                  <td>{{ hol.holidayName }}</td>
                  <td v-if="canManageHolidays" style="text-align: right;">
                    <button
                      type="button"
                      class="btn-inline-danger"
                      :data-testid="`btn-delete-holiday-${hol.id}`"
                      @click="removeCompanyHoliday(hol.id)"
                    >
                      <Trash2 :size="13" />
                      <span>Hapus</span>
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- Penugasan Pemilik Kebijakan (Policy Owners) -->
      <section class="policy-section policy-owners-section" aria-label="Penugasan Pemilik Kebijakan (Policy Owners)">
        <div class="policy-head">
          <div class="policy-head-info">
            <div class="policy-title-row">
              <ShieldCheck :size="20" class="policy-icon" />
              <h2>Penugasan Pemilik Kebijakan (Policy Owners)</h2>
              <span class="badge badge-active">Tata Kelola &amp; Akuntabilitas</span>
            </div>
            <p class="policy-desc">
              Penetapan pejabat penanggung jawab resmi (PIC) untuk setiap kategori kebijakan operasional perusahaan guna memastikan kepemilikan dan akuntabilitas tata kelola.
            </p>
          </div>
          <div class="policy-head-actions">
            <button
              v-if="canManagePolicyOwners"
              class="btn btn-primary"
              type="button"
              @click="openOwnerModal()"
            >
              <UserCheck :size="16" />
              <span>Tetapkan Pemilik</span>
            </button>
            <span v-else class="badge badge-neutral">
              Dikelola Direktur &amp; Admin
            </span>
          </div>
        </div>

        <div class="table-card">
          <table class="data-table policy-owners-table">
            <thead>
              <tr>
                <th style="width: 28%;">Kategori Kebijakan</th>
                <th style="width: 54%;">Pejabat Penanggung Jawab Aktif (Multi-Owner PIC)</th>
                <th style="width: 18%; text-align: right;">Aksi Tata Kelola</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="cat in policyCategoryOptions" :key="cat.value">
                <td style="vertical-align: top;">
                  <strong>{{ cat.label }}</strong>
                  <div class="param-desc">{{ cat.description }}</div>
                  <div class="category-owner-count mt-2">
                    <span v-if="getOwnersForCategory(cat.value).length > 0" class="badge badge-active badge-xs">
                      {{ getOwnersForCategory(cat.value).length }} Pemilik Aktif
                    </span>
                    <span v-else class="badge badge-warning badge-xs">
                      Belum Ada Pemilik
                    </span>
                  </div>
                </td>
                <td>
                  <div v-if="getOwnersForCategory(cat.value).length > 0" class="owner-chips-grid">
                    <div
                      v-for="owner in getOwnersForCategory(cat.value)"
                      :key="owner.id"
                      class="owner-chip-card"
                    >
                      <div class="owner-chip-avatar">
                        <span class="avatar-text">{{ getInitials(owner.user?.fullName) }}</span>
                      </div>
                      <div class="owner-chip-body">
                        <div class="owner-chip-top">
                          <span class="owner-chip-name">{{ owner.user?.fullName }}</span>
                          <span class="badge badge-active badge-xs">Aktif</span>
                        </div>
                        <div class="owner-chip-email">{{ owner.user?.email }}</div>
                        <div class="owner-chip-role">
                          {{ getUserSubtext(owner.user?.id) }}
                        </div>
                        <div class="owner-chip-date">
                          Mulai: <span class="wp-datetime">{{ formatDateDisplay(owner.effectiveDate) }}</span>
                        </div>
                      </div>
                      <div v-if="canManagePolicyOwners" class="owner-chip-action">
                        <button
                          class="btn-edit-owner"
                          type="button"
                          :title="`Ubah penugasan ${owner.user?.fullName}`"
                          @click="openEditOwnerModal(owner)"
                        >
                          <Pencil :size="13" />
                          <span>Ubah</span>
                        </button>
                        <button
                          class="btn-revoke-owner"
                          type="button"
                          :title="`Cabut wewenang ${owner.user?.fullName}`"
                          @click="confirmRevokeOwner(owner)"
                        >
                          <Trash2 :size="13" />
                          <span>Cabut</span>
                        </button>
                      </div>
                    </div>
                  </div>
                  <div v-else class="empty-owners-box">
                    <span class="text-muted">Belum ada pejabat penanggung jawab ditetapkan untuk kategori ini.</span>
                  </div>
                </td>
                <td style="text-align: right; vertical-align: top;">
                  <button
                    v-if="canManagePolicyOwners"
                    class="btn btn-secondary btn-sm"
                    type="button"
                    @click="openOwnerModal(cat.value)"
                  >
                    <Plus :size="14" />
                    <span>Tambah Pemilik</span>
                  </button>
                  <span v-else class="badge badge-neutral badge-xs">Hanya Lihat (Direktur/Admin)</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Audit Trail Table -->
      <section class="audit-section" aria-label="Jejak Audit Perubahan Kebijakan">
        <div class="audit-head">
          <div>
            <h2>Jejak Audit Perubahan Kebijakan (Policy Audit Trail)</h2>
            <p>Catatan lengkap riwayat versi, parameter sebelum/sesudah, pembuat, dan alasan perubahan.</p>
          </div>
          <button class="btn btn-secondary" type="button" @click="exportAuditCSV">
            <FileSpreadsheet :size="16" />
            <span>Unduh Audit CSV</span>
          </button>
        </div>

        <div class="audit-toolbar">
          <div class="audit-toolbar-search">
            <Search :size="15" class="search-icon" />
            <input
              id="auditSearchInput"
              v-model="auditSearchQuery"
              type="text"
              class="toolbar-input"
              placeholder="Cari pengubah, alasan, atau parameter perubahan..."
              aria-label="Cari catatan jejak audit"
            />
          </div>
          <select
            id="auditCategoryFilter"
            v-model="auditCategoryFilter"
            class="toolbar-select"
            aria-label="Saring berdasarkan kategori kebijakan"
          >
            <option value="">Semua Kategori Kebijakan</option>
            <option v-for="cat in policyCategoryOptions" :key="cat.value" :value="cat.value">
              {{ cat.label }}
            </option>
          </select>
          <span class="audit-toolbar-count">
            Menampilkan {{ filteredAuditLogs.length }} dari {{ auditLogs.length }} catatan
          </span>
        </div>

        <div class="table-card">
          <table class="data-table audit-trail-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Kategori Kebijakan</th>
                <th>Mulai Berlaku</th>
                <th>Diubah Oleh</th>
                <th>Alasan Perubahan</th>
                <th>Perubahan Parameter</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="auditLogs.length === 0">
                <td colspan="6" class="text-center empty-cell">
                  Belum ada jejak audit perubahan kebijakan yang tercatat.
                </td>
              </tr>
              <tr v-else-if="filteredAuditLogs.length === 0">
                <td colspan="6" class="text-center empty-cell">
                  <div class="empty-filter-box">
                    <span>Tidak ada catatan jejak audit yang cocok dengan kata kunci atau kategori yang dipilih.</span>
                    <button
                      v-if="hasActiveAuditFilters"
                      type="button"
                      class="btn btn-secondary btn-sm btn-reset-audit-filter"
                      @click="resetAuditFilters"
                    >
                      Tampilkan Semua Catatan
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-for="log in filteredAuditLogs" :key="log.id">
                <td class="mono-text wp-datetime">{{ formatTimestampDisplay(log.timestamp) }}</td>
                <td>
                  <span class="badge badge-info">{{ formatCategoryLabel(log.category) }}</span>
                </td>
                <td class="mono-text wp-datetime">{{ formatDateDisplay(log.effectiveDate) }}</td>
                <td>
                  <div class="user-meta">
                    <span class="user-name">{{ log.actor?.fullName || 'System' }}</span>
                    <span class="user-email">{{ log.actor?.email || '' }}</span>
                  </div>
                </td>
                <td class="rationale-cell">{{ log.changeJustification || '-' }}</td>
                <td class="changes-cell">
                  <span class="change-detail-text">{{ formatAuditChanges(log) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>

    <!-- Modal Buat Versi Kebijakan Baru -->
    <div
      v-if="isModalOpen"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modalTitle"
      @click.self="closeModal"
    >
      <div class="modal-box">
        <div class="modal-header">
          <div>
            <h3 id="modalTitle">Buat Versi Kebijakan Baru</h3>
            <p class="modal-subtitle">Nilai lama akan diarsipkan otomatis sebagai riwayat audit tanpa ditimpa (Versioned Audit Trail).</p>
          </div>
          <button class="icon-btn" type="button" @click="closeModal" aria-label="Tutup dialog">
            <X :size="20" />
          </button>
        </div>

        <div v-if="modalError" class="modal-error-alert" role="alert">
          <AlertCircle :size="16" />
          <span>{{ modalError }}</span>
        </div>

        <form @submit.prevent="submitNewVersion" class="modal-form" novalidate>
          <div class="form-group">
            <label for="select-cat">Kategori Kebijakan *</label>
            <select id="select-cat" v-model="formCategory" @change="syncFormWithActivePolicy" class="input-control" required>
              <option value="CHECKIN_TIMING">
                Jam Kerja &amp; Batas Pengiriman Harian {{ canEditCategory('CHECKIN_TIMING') ? '— [Wewenang Anda Aktif]' : '— [Terkunci: Bukan Pemilik]' }}
              </option>
              <option value="HOLIDAY_WORK_POLICY">
                Jadwal Tanggal Merah &amp; Akhir Pekan {{ canEditCategory('HOLIDAY_WORK_POLICY') ? '— [Wewenang Anda Aktif]' : '— [Terkunci: Bukan Pemilik]' }}
              </option>
              <option value="BLOCKER_SLA">
                Target Waktu Penanganan Kendala {{ canEditCategory('BLOCKER_SLA') ? '— [Wewenang Anda Aktif]' : '— [Terkunci: Bukan Pemilik]' }}
              </option>
              <option value="COMPLIANCE_THRESHOLD">
                Ambang Batas Tugas Berlanjut (Carry-Over) {{ canEditCategory('COMPLIANCE_THRESHOLD') ? '— [Wewenang Anda Aktif]' : '— [Terkunci: Bukan Pemilik]' }}
              </option>
              <option value="COMMITMENT_QUOTA">
                Batas Komitmen Harian per Divisi {{ canEditCategory('COMMITMENT_QUOTA') ? '— [Wewenang Anda Aktif]' : '— [Terkunci: Bukan Pemilik]' }}
              </option>
              <option value="CORRECTION_WINDOW">
                Jendela Pengajuan Koreksi {{ canEditCategory('CORRECTION_WINDOW') ? '— [Wewenang Anda Aktif]' : '— [Terkunci: Bukan Pemilik]' }}
              </option>
              <option value="NOTIFICATION_REMINDER_THRESHOLD">
                Ambang Notifikasi &amp; Pengingat {{ canEditCategory('NOTIFICATION_REMINDER_THRESHOLD') ? '— [Wewenang Anda Aktif]' : '— [Terkunci: Bukan Pemilik]' }}
              </option>
              <option value="POINT_SYSTEM">
                Aturan Angka &amp; Mode Sistem Poin Performa {{ canEditCategory('POINT_SYSTEM') ? '— [Wewenang Anda Aktif]' : '— [Terkunci: Bukan Pemilik]' }}
              </option>
            </select>
            <div v-if="!canEditCategory(formCategory)" class="category-wewenang-alert mt-2">
              <AlertTriangle :size="16" />
              <span>Perhatian: Anda tidak terdaftar sebagai Pemilik Kebijakan aktif untuk kategori ini. Wewenang perubahan hanya dimiliki oleh personil yang tercatat pada tabel Penugasan Pemilik Kebijakan.</span>
            </div>
          </div>

          <!-- Dynamic inputs based on category -->
          <div v-if="formCategory === 'CHECKIN_TIMING'" class="form-row">
            <div class="form-group">
              <label for="input-morning-ontime">Batas Tepat Waktu Pagi *</label>
              <input id="input-morning-ontime" v-model="formMorningOntime" type="time" class="input-control" required />
            </div>
            <div class="form-group">
              <label for="input-morning-cutoff">Batas Kunci Pengisian Pagi (Cut-Off) *</label>
              <input id="input-morning-cutoff" v-model="formMorningCutoff" type="time" class="input-control" required />
            </div>
            <div class="form-group">
              <label for="input-eod-ontime">Batas Tepat Waktu Sore (EOD) *</label>
              <input id="input-eod-ontime" v-model="formEodOntime" type="time" class="input-control" required />
            </div>
            <div class="form-group">
              <label for="input-eod-cutoff">Batas Kunci Pengisian Sore (Cut-Off) *</label>
              <input id="input-eod-cutoff" v-model="formEodCutoff" type="time" class="input-control" required />
            </div>
          </div>

          <div v-else-if="formCategory === 'HOLIDAY_WORK_POLICY'" class="compliance-form-block" data-testid="holiday-timing-editor">
            <div class="form-row">
              <div class="form-group">
                <label for="input-holiday-ontime">Tepat Waktu Pagi (Kelompok Tanggal Merah) *</label>
                <input id="input-holiday-ontime" v-model="formHolidayExpectedOntime" type="time" class="input-control" data-testid="input-holiday-ontime" required />
              </div>
              <div class="form-group">
                <label for="input-holiday-lock">Batas Kunci Pagi (Kelompok Tanggal Merah) *</label>
                <input id="input-holiday-lock" v-model="formHolidayExpectedLock" type="time" class="input-control" data-testid="input-holiday-lock" required />
              </div>
              <div class="form-group">
                <label for="input-optional-lock">Batas Kunci Pagi (Akhir Pekan &amp; Sukarela Libur) *</label>
                <input id="input-optional-lock" v-model="formOptionalWorkdayLock" type="time" class="input-control" data-testid="input-optional-lock" required />
              </div>
            </div>

            <div class="holiday-picker-section">
              <label class="picker-heading">Kelompok Diwajarkan Masuk Tanggal Merah — Pilih Divisi:</label>
              <div class="checkbox-pill-grid">
                <label
                  v-for="div in DIVISION_COMMITMENT_OPTIONS"
                  :key="div.value"
                  class="checkbox-pill"
                >
                  <input
                    v-model="formHolidayExpectedDivisions"
                    type="checkbox"
                    :value="div.value"
                    :data-testid="`chk-holiday-div-${div.value}`"
                  />
                  <span>{{ div.label }}</span>
                </label>
              </div>
            </div>

            <div class="holiday-picker-section">
              <label class="picker-heading">Pilih Peran (Opsional):</label>
              <div class="checkbox-pill-grid">
                <label
                  v-for="r in HOLIDAY_ROLE_OPTIONS"
                  :key="r.value"
                  class="checkbox-pill"
                >
                  <input
                    v-model="formHolidayExpectedRoles"
                    type="checkbox"
                    :value="r.value"
                    :data-testid="`chk-holiday-role-${r.value}`"
                  />
                  <span>{{ r.label }}</span>
                </label>
              </div>
            </div>

            <div v-if="availableUsers.length > 0" class="holiday-picker-section">
              <label class="picker-heading">Pilih Karyawan Tertentu (Opsional):</label>
              <div class="checkbox-pill-grid checkbox-pill-scroll">
                <label
                  v-for="u in availableUsers"
                  :key="u.id"
                  class="checkbox-pill"
                >
                  <input
                    v-model="formHolidayExpectedUserIds"
                    type="checkbox"
                    :value="u.id"
                    :data-testid="`chk-holiday-user-${u.id}`"
                  />
                  <span>{{ u.fullName }}</span>
                </label>
              </div>
            </div>
          </div>

          <div v-else-if="formCategory === 'BLOCKER_SLA'" class="form-row">
            <div class="form-group">
              <label for="input-sla-l1">Batas Respon Jenjang Pertama (Jam Kerja) *</label>
              <input id="input-sla-l1" v-model="formSlaL1Hours" type="number" min="1" max="24" class="input-control" required />
            </div>
            <div class="form-group">
              <label for="input-sla-l2">Batas Penanganan Jenjang Lanjutan (Jam Kerja) *</label>
              <input id="input-sla-l2" v-model="formSlaL2Hours" type="number" min="1" max="48" class="input-control" required />
            </div>
            <div class="form-group">
              <label for="input-sla-auto">Batas Waktu Naik ke Atasan Berikutnya (Jam Kerja) *</label>
              <input id="input-sla-auto" v-model="formAutoEscalateHours" type="number" min="1" max="24" class="input-control" required />
            </div>
            <div class="form-group">
              <label for="input-ops-start">Jam Mulai Operasional (WIB) *</label>
              <input id="input-ops-start" v-model="formOperatingHoursStart" type="time" class="input-control" required />
            </div>
            <div class="form-group">
              <label for="input-ops-end">Jam Selesai Operasional (WIB) *</label>
              <input id="input-ops-end" v-model="formOperatingHoursEnd" type="time" class="input-control" required />
            </div>
          </div>

          <div v-else-if="formCategory === 'COMPLIANCE_THRESHOLD'" class="form-row">
            <div class="form-group">
              <label for="input-carryover-days">Ambang Saran Kuning (YELLOW) Tugas Berlanjut (Hari) *</label>
              <input id="input-carryover-days" v-model="formCarryOverAmberDays" type="number" min="1" max="10" class="input-control" required />
            </div>
            <div class="form-group">
              <label>Proteksi Hak Hijau</label>
              <div class="readonly-badge">Bebas Dipilih (Tidak Terkunci)</div>
            </div>
          </div>

          <div v-else-if="formCategory === 'COMMITMENT_QUOTA'" class="compliance-form-block">
            <div class="division-limits-editor" data-testid="division-limits-editor">
              <div class="division-limits-editor-head">
                <div>
                  <strong>Batas Minimal &amp; Maksimal Komitmen Harian per Divisi</strong>
                  <p class="field-hint">
                    Rentang yang diizinkan adalah 1 hingga 10 komitmen (Minimal tidak boleh melebihi Maksimal). Opsi 0 Komitmen tetap dibuka secara universal dengan syarat wajib alasan.
                  </p>
                </div>
                <button
                  type="button"
                  class="btn btn-secondary btn-xs"
                  data-testid="btn-reset-division-limits"
                  @click="resetFormDivisionLimitsToDefault"
                >
                  Samakan Semua ke 1–3
                </button>
              </div>
              <div class="division-limits-table-wrap">
                <table class="division-limits-table">
                  <thead>
                    <tr>
                      <th scope="col">Divisi</th>
                      <th scope="col">Minimal (1–10)</th>
                      <th scope="col">Maksimal (1–10)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="div in DIVISION_COMMITMENT_OPTIONS" :key="div.value">
                      <td class="div-name-cell">{{ div.label }}</td>
                      <td>
                        <input
                          v-model.number="formDivisionCommitmentLimits[div.value].minCommitmentsPerDay"
                          type="number"
                          min="1"
                          max="10"
                          class="input-control input-compact"
                          :aria-label="`Minimal komitmen divisi ${div.label}`"
                          :data-testid="`input-div-min-${div.value}`"
                          required
                        />
                      </td>
                      <td>
                        <input
                          v-model.number="formDivisionCommitmentLimits[div.value].maxCommitmentsPerDay"
                          type="number"
                          min="1"
                          max="10"
                          class="input-control input-compact"
                          :aria-label="`Maksimal komitmen divisi ${div.label}`"
                          :data-testid="`input-div-max-${div.value}`"
                          required
                        />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div v-else-if="formCategory === 'CORRECTION_WINDOW'" class="form-row">
            <div class="form-group">
              <label for="input-max-correction-days">Batas Jendela Pengajuan Koreksi (Hari Kerja) *</label>
              <input id="input-max-correction-days" v-model="formMaxCorrectionDays" type="number" min="1" max="30" class="input-control" required />
            </div>
          </div>

          <div v-else-if="formCategory === 'NOTIFICATION_REMINDER_THRESHOLD'" class="form-row">
            <div class="form-group">
              <label for="input-morning-reminder">Pengingat Pagi (Menit Sebelum Deadline) *</label>
              <input id="input-morning-reminder" v-model="formMorningReminderMinutes" type="number" min="5" max="180" class="input-control" required />
            </div>
            <div class="form-group">
              <label for="input-eod-reminder">Pengingat Sore EOD (Menit Sebelum Deadline) *</label>
              <input id="input-eod-reminder" v-model="formEodReminderMinutes" type="number" min="5" max="180" class="input-control" required />
            </div>
            <div class="form-group">
              <label for="input-sla-warning">Ambang Peringatan Batas Waktu Kendala (%) *</label>
              <input id="input-sla-warning" v-model="formSlaWarningPercent" type="number" min="10" max="99" class="input-control" required />
            </div>
          </div>

          <div v-else-if="formCategory === 'POINT_SYSTEM'" class="compliance-form-block" data-testid="point-system-editor">
            <div class="form-row">
              <div class="form-group">
                <label for="input-pt-mode">Mode Validasi Bobot Pekerjaan *</label>
                <select id="input-pt-mode" v-model="formPointSystem.validationMode" class="input-control" data-testid="select-pt-mode">
                  <option value="MODE_1_MANUAL">Mode 1 — Pemeriksaan Penuh Atasan (Tanpa AI)</option>
                  <option value="MODE_1_SHADOW_AI">Mode 1 + Uji Bayangan AI (Shadow Mode — Evaluasi Tanpa Bias)</option>
                  <option value="MODE_2_AI">Mode 2 — Rekomendasi Layanan AI (Otomatis Sah Bila Cocok)</option>
                </select>
                <small v-if="formPointSystem.validationMode !== 'MODE_1_MANUAL'" class="form-hint">
                  Syarat wajib: sambungan layanan AI sudah aktif &amp; lulus Uji Koneksi di
                  <router-link to="/admin/ai-settings">Pengaturan Layanan AI</router-link>.
                </small>
              </div>
              <div class="form-group">
                <label for="input-pt-start">Tanggal Mulai Perhitungan Poin *</label>
                <input id="input-pt-start" v-model="formPointSystem.pointsEffectiveStartDate" type="date" class="input-control" data-testid="input-pt-start" required />
              </div>
              <div class="form-group">
                <label for="input-pt-trial">Status Masa Penerapan</label>
                <select id="input-pt-trial" v-model="formPointSystem.isTrialPeriod" class="input-control">
                  <option :value="true">Masa Uji Coba 1 Bulan (Belum Mengikat)</option>
                  <option :value="false">Berlaku Resmi Penuh</option>
                </select>
              </div>
            </div>

            <div
              v-if="formPointSystem.validationMode !== 'MODE_1_MANUAL'"
              class="form-row"
              data-testid="point-system-ai-params"
            >
              <div class="form-group">
                <label for="input-pt-ai-conf">Ambang Keyakinan Otomatis AI (%) *</label>
                <input id="input-pt-ai-conf" v-model.number="formPointSystem.aiConfidenceThreshold" type="number" min="50" max="99" class="input-control" data-testid="input-pt-ai-conf" required />
              </div>
              <div class="form-group">
                <label for="input-pt-ai-limit">Batas Klik Saran AI / Karyawan / Hari *</label>
                <input id="input-pt-ai-limit" v-model.number="formPointSystem.aiDailyUserLimit" type="number" min="5" max="50" class="input-control" data-testid="input-pt-ai-limit" required />
              </div>
              <div class="form-group">
                <label for="input-pt-ai-cache">Masa Simpan Cache Saran AI (Jam) *</label>
                <input id="input-pt-ai-cache" v-model.number="formPointSystem.aiCacheTtlHours" type="number" min="1" max="72" class="input-control" data-testid="input-pt-ai-cache" required />
              </div>
              <div class="form-group">
                <label for="input-pt-ai-vh">Bobot Very High Tetap Dicek Atasan</label>
                <select id="input-pt-ai-vh" v-model="formPointSystem.aiRequireReviewOnVeryHigh" class="input-control">
                  <option :value="true">Ya — Wajib Diperiksa Atasan (Disarankan)</option>
                  <option :value="false">Tidak — Ikuti Ambang AI</option>
                </select>
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="input-pt-target-jr">Target Magang / Junior *</label>
                <input id="input-pt-target-jr" v-model.number="formPointSystem.targetPointsJuniorIntern" type="number" min="50" max="2000" class="input-control" required />
              </div>
              <div class="form-group">
                <label for="input-pt-target-sr">Target Staf / Senior *</label>
                <input id="input-pt-target-sr" v-model.number="formPointSystem.targetPointsStaffSenior" type="number" min="50" max="2000" class="input-control" required />
              </div>
              <div class="form-group">
                <label for="input-pt-target-lead">Target Lead / Head / PM *</label>
                <input id="input-pt-target-lead" v-model.number="formPointSystem.targetPointsLeadManagement" type="number" min="50" max="2000" class="input-control" required />
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="input-pt-base-low">Poin Dasar Low *</label>
                <input id="input-pt-base-low" v-model.number="formPointSystem.basePoints.LOW" type="number" min="1" max="200" class="input-control" data-testid="input-pt-base-low" required />
              </div>
              <div class="form-group">
                <label for="input-pt-base-med">Poin Dasar Medium *</label>
                <input id="input-pt-base-med" v-model.number="formPointSystem.basePoints.MEDIUM" type="number" min="1" max="200" class="input-control" required />
              </div>
              <div class="form-group">
                <label for="input-pt-base-high">Poin Dasar High *</label>
                <input id="input-pt-base-high" v-model.number="formPointSystem.basePoints.HIGH" type="number" min="1" max="200" class="input-control" required />
              </div>
              <div class="form-group">
                <label for="input-pt-base-vh">Poin Dasar Very High *</label>
                <input id="input-pt-base-vh" v-model.number="formPointSystem.basePoints.VERY_HIGH" type="number" min="1" max="200" class="input-control" required />
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="input-pt-prio-lm">Bonus Prioritas Tinggi (Low / Med) *</label>
                <input id="input-pt-prio-lm" v-model.number="formPointSystem.priorityBonusLowMedium" type="number" min="0" max="100" class="input-control" data-testid="input-pt-prio-lm" required />
              </div>
              <div class="form-group">
                <label for="input-pt-prio-hv">Bonus Prioritas Tinggi (High / Very High) *</label>
                <input id="input-pt-prio-hv" v-model.number="formPointSystem.priorityBonusHighVeryHigh" type="number" min="0" max="100" class="input-control" data-testid="input-pt-prio-hv" required />
              </div>
              <div class="form-group">
                <label for="input-pt-max-self-high">Batas Prioritas Tinggi Mandiri / Hari *</label>
                <input id="input-pt-max-self-high" v-model.number="formPointSystem.maxSelfHighPriorityPerDay" type="number" min="1" max="10" class="input-control" data-testid="input-pt-max-self-high" required />
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="input-pt-overtime">Tambahan Poin Lembur *</label>
                <input id="input-pt-overtime" v-model.number="formPointSystem.overtimeBonusPoints" type="number" min="0" max="50" class="input-control" data-testid="input-pt-overtime" required />
              </div>
              <div class="form-group">
                <label for="input-pt-overtime-window">Batas Kirim Laporan Lembur (Hari Kerja) *</label>
                <input id="input-pt-overtime-window" v-model.number="formPointSystem.overtimeReportWindowWorkdays" type="number" min="1" max="5" class="input-control" data-testid="input-pt-overtime-window" required />
              </div>
              <div class="form-group">
                <label for="input-pt-holiday">Tambahan Kerja Tanggal Merah *</label>
                <input id="input-pt-holiday" v-model.number="formPointSystem.holidayWorkBonusPoints" type="number" min="0" max="50" class="input-control" data-testid="input-pt-holiday" required />
              </div>
              <div class="form-group">
                <label for="input-pt-discipline">Disiplin Check-In Tepat Waktu *</label>
                <input id="input-pt-discipline" v-model.number="formPointSystem.disciplineOnTimePoints" type="number" min="0" max="20" class="input-control" required />
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="input-pt-pen-1s">Pengurangan Tidak Lapor 1 Sesi *</label>
                <input id="input-pt-pen-1s" v-model.number="formPointSystem.penaltyNoSubmissionOneSession" type="number" min="0" max="50" class="input-control" required />
              </div>
              <div class="form-group">
                <label for="input-pt-pen-full">Pengurangan Tidak Lapor Seharian *</label>
                <input id="input-pt-pen-full" v-model.number="formPointSystem.penaltyNoSubmissionFullDay" type="number" min="0" max="100" class="input-control" required />
              </div>
              <div class="form-group">
                <label for="input-pt-pen-co">Pengurangan Tugas Berlanjut / Hari *</label>
                <input id="input-pt-pen-co" v-model.number="formPointSystem.penaltyCarryOverPerDay" type="number" min="0" max="50" class="input-control" required />
              </div>
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="input-effective-date">Tanggal Mulai Berlaku *</label>
              <input
                id="input-effective-date"
                v-model="formEffectiveDate"
                type="date"
                :min="todayStr"
                class="input-control"
                required
              />
              <span class="field-help">Harus hari ini atau masa depan (Dilarang Backdating / Ubah Surut).</span>
            </div>
            <div class="form-group">
              <label for="input-end-date">Tanggal Berakhir (Opsional)</label>
              <input
                id="input-end-date"
                v-model="formEndDate"
                type="date"
                :min="formEffectiveDate || todayStr"
                class="input-control"
              />
              <span class="field-help">Kosongkan bila berlaku permanen.</span>
            </div>
          </div>

          <div class="form-group">
            <label for="input-reason">Alasan Perubahan Kebijakan *</label>
            <textarea
              id="input-reason"
              v-model="formJustification"
              rows="3"
              class="input-control"
              placeholder="Tuliskan latar belakang dan alasan operasional perubahan ini..."
              minlength="15"
              required
            ></textarea>
            <div class="reason-meta-row">
              <span class="field-help">Minimal 15 karakter untuk kebutuhan jejak audit kepatuhan.</span>
              <span
                class="char-counter"
                :class="{ valid: formJustification.trim().length >= 15 }"
              >
                {{
                  formJustification.trim().length >= 15
                    ? `Alasan memenuhi syarat (${formJustification.trim().length} karakter)`
                    : `${formJustification.trim().length} / 15 karakter minimum`
                }}
              </span>
            </div>
          </div>

          <div class="modal-actions">
            <button class="btn btn-secondary" type="button" @click="closeModal">Batal</button>
            <button
              class="btn btn-primary"
              type="submit"
              :disabled="modalSubmitting || !canEditCategory(formCategory)"
            >
              <span>{{ modalSubmitting ? 'Menyimpan...' : 'Simpan & Terapkan Versi Baru' }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal Tetapkan Pemilik Kebijakan (Policy Owner Assignment) -->
    <div
      v-if="isOwnerModalOpen"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ownerModalTitle"
      @click.self="closeOwnerModal"
    >
      <div class="modal-box">
        <div class="modal-header">
          <div>
            <h3 id="ownerModalTitle">
              {{ editingOwnerId ? 'Ubah Penugasan Pemilik Kebijakan' : 'Tetapkan Pemilik Kebijakan (Policy Owner)' }}
            </h3>
            <p class="modal-subtitle">
              {{ editingOwnerId
                ? 'Perbarui pejabat penanggung jawab, kategori kebijakan, atau tanggal efektif berlaku penugasan ini.'
                : 'Tunjuk pejabat penanggung jawab resmi yang berwenang atas tata kelola dan evaluasi kategori kebijakan ini.' }}
            </p>
          </div>
          <button class="icon-btn" type="button" @click="closeOwnerModal" aria-label="Tutup dialog">
            <X :size="20" />
          </button>
        </div>

        <div v-if="ownerModalError" class="modal-error-alert" role="alert">
          <AlertCircle :size="16" />
          <span>{{ ownerModalError }}</span>
        </div>

        <form @submit.prevent="submitOwnerAssignment" class="modal-form" novalidate>
          <div class="form-group">
            <label for="owner-cat">Kategori Kebijakan *</label>
            <select id="owner-cat" v-model="ownerForm.policyCategory" class="input-control" required>
              <option v-for="cat in policyCategoryOptions" :key="cat.value" :value="cat.value">
                {{ cat.label }}
              </option>
            </select>
          </div>

          <div class="form-group">
            <label for="owner-user">Pejabat Penanggung Jawab (Pemilik Kebijakan) *</label>
            <select id="owner-user" v-model="ownerForm.userId" class="input-control" required>
              <option value="" disabled>-- Pilih Pejabat / Staf Penanggung Jawab --</option>
              <option
                v-for="u in availableUsers"
                :key="u.id"
                :value="u.id"
                :disabled="isUserAlreadyOwnerOfCategory(u.id, ownerForm.policyCategory)"
              >
                {{ u.fullName }} — {{ u.jobTitle || u.role || 'Staf' }} ({{ u.email }})
                {{ isUserAlreadyOwnerOfCategory(u.id, ownerForm.policyCategory) ? '— [Sudah Aktif Ditugaskan]' : '' }}
              </option>
            </select>
          </div>

          <div class="form-group">
            <label for="owner-effective">Mulai Berlaku Efektif *</label>
            <input
              id="owner-effective"
              v-model="ownerForm.effectiveDate"
              type="date"
              class="input-control"
              :min="ownerEffectiveMinDate"
              required
            />
            <small class="helper-text">
              Penetapan penanggung jawab berlaku efektif mulai tanggal yang ditentukan dan dicatat dalam Jejak Audit.
            </small>
          </div>

          <div class="modal-actions">
            <button class="btn btn-secondary" type="button" @click="closeOwnerModal" :disabled="ownerModalSubmitting">
              Batal
            </button>
            <button class="btn btn-primary" type="submit" :disabled="ownerModalSubmitting">
              <span>{{ ownerModalSubmitting ? 'Menyimpan...' : (editingOwnerId ? 'Simpan Perubahan' : 'Simpan Penugasan') }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal Konfirmasi Cabut Wewenang Pemilik Kebijakan (Revoke) -->
    <div
      v-if="isRevokeModalOpen"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="revokeModalTitle"
      @click.self="closeRevokeModal"
    >
      <div class="modal-box modal-box-sm">
        <div class="modal-header">
          <div class="modal-title-with-icon">
            <AlertTriangle :size="20" class="text-danger" />
            <h3 id="revokeModalTitle">Cabut Wewenang Pemilik Kebijakan</h3>
          </div>
          <button class="icon-btn" type="button" @click="closeRevokeModal" aria-label="Tutup dialog">
            <X :size="20" />
          </button>
        </div>

        <div v-if="revokeModalError" class="modal-error-alert" role="alert">
          <AlertCircle :size="16" />
          <span>{{ revokeModalError }}</span>
        </div>

        <div class="modal-body-content">
          <p class="modal-lead-text">
            Apakah Anda yakin ingin mencabut wewenang tata kelola kebijakan dari personil berikut?
          </p>

          <div class="revoke-target-card">
            <div class="revoke-target-name">{{ ownerToRevoke?.user?.fullName }}</div>
            <div class="revoke-target-email">{{ ownerToRevoke?.user?.email }}</div>
            <div class="revoke-target-cat">
              Kategori Kebijakan: <strong>{{ getCategoryLabel(ownerToRevoke?.policyCategory || '') }}</strong>
            </div>
          </div>

          <p class="helper-text mt-3">
            Pencabutan ini akan menonaktifkan hak akses personil tersebut untuk menerbitkan versi baru pada kategori kebijakan ini. Tindakan ini akan dicatat dalam Jejak Audit resmi.
          </p>

          <div v-if="isRevokingLastOwner" class="last-owner-warning-box mt-3" role="alert">
            <AlertCircle :size="16" class="warning-icon" />
            <div>
              <strong>Tidak Dapat Mencabut Pemilik Terakhir:</strong>
              <p>
                Kategori kebijakan tidak boleh kosong tanpa penanggung jawab. Silakan tetapkan atau ubah ke pemilik kebijakan pengganti terlebih dahulu sebelum mencabut pemilik terakhir pada kategori ini.
              </p>
            </div>
          </div>

          <div v-else-if="isRevokingSelf" class="self-revoke-warning-box mt-3" role="alert">
            <div class="self-revoke-warning-head">
              <AlertTriangle :size="16" class="warning-icon" />
              <strong>Peringatan: Anda Mencabut Wewenang Akun Anda Sendiri</strong>
            </div>
            <p class="self-revoke-warning-desc">
              Setelah dicabut, Anda tidak akan lagi dapat menerbitkan versi kebijakan baru pada kategori ini. Perubahan ini akan dicatat dalam Jejak Audit dan diberitahukan kepada Direktur, Admin, serta HRGA.
            </p>
            <label class="self-revoke-confirm-check">
              <input
                id="confirm-self-revoke-checkbox"
                v-model="selfRevokeConfirmed"
                type="checkbox"
              />
              <span>Saya memahami konsekuensi ini dan yakin ingin mencabut wewenang kepemilikan saya sendiri pada kategori ini.</span>
            </label>
          </div>

          <div class="modal-actions mt-4">
            <button class="btn btn-secondary" type="button" @click="closeRevokeModal" :disabled="revokeModalSubmitting">
              Batal
            </button>
            <button
              class="btn btn-danger"
              type="button"
              @click="executeRevokeOwner"
              :disabled="revokeModalSubmitting || isRevokingLastOwner || (isRevokingSelf && !selfRevokeConfirmed)"
            >
              <span>{{ revokeModalSubmitting ? 'Mencabut...' : 'Ya, Cabut Wewenang' }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.admin-layout {
  min-height: 100vh;
  background-color: var(--color-canvas);
  display: flex;
  flex-direction: column;
}

.top-nav {
  height: 60px;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
}

.nav-left {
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

.brand-name {
  font-weight: 700;
  font-size: 16px;
  color: var(--color-text-primary);
}

.system-tag {
  background: var(--color-surface-subtle);
  color: var(--color-brand-primary);
  font-size: 12px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 4px;
}

.nav-right {
  display: flex;
  gap: 16px;
}

.nav-link {
  font-size: 13px;
  color: var(--color-text-secondary);
  font-weight: 500;
  text-decoration: none;
  padding: 6px 12px;
  border-radius: var(--radius-sm);
}

.nav-link.active,
.nav-link:hover {
  color: var(--color-brand-primary);
  background: var(--color-brand-tint);
}

.content-container {
  max-width: 1200px;
  width: 100%;
  margin: 0 auto;
  padding: 32px 24px 64px;
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}

.kicker {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: var(--color-brand-primary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-bottom: 6px;
}

h1 {
  font-size: 26px;
  font-weight: 800;
  color: var(--color-text-primary);
  margin-bottom: 8px;
}

.subtitle {
  font-size: 14px;
  color: var(--color-text-secondary);
  max-width: 820px;
  line-height: 1.6;
}

.header-actions {
  display: flex;
  gap: 12px;
  align-items: center;
  flex-shrink: 0;
}

.header-actions .btn {
  white-space: nowrap;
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
  transition: all 0.15s ease;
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
  border-color: var(--color-border-subtle);
  color: var(--color-text-primary);
}

.btn-secondary:hover {
  background: var(--color-surface-subtle);
}

/* Metrics Grid */
.metrics-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
}

.metric-card {
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  padding: 18px 20px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
}

.metric-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.metric-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.metric-value {
  font-size: 24px;
  font-weight: 800;
  color: var(--color-text-primary);
  font-family: var(--font-mono);
  margin-bottom: 6px;
}

.metric-sub {
  font-size: 11px;
  color: var(--color-text-secondary);
  line-height: 1.4;
}

/* Callout */
.callout {
  display: flex;
  gap: 14px;
  background: var(--color-surface-subtle);
  border-left: 4px solid var(--color-brand-primary);
  padding: 16px 20px;
  border-radius: 4px var(--radius-sm) var(--radius-sm) 4px;
}

.callout-icon {
  color: var(--color-brand-primary);
  flex-shrink: 0;
  margin-top: 2px;
}

.callout-title {
  font-weight: 700;
  font-size: 14px;
  color: var(--color-text-primary);
  margin-bottom: 4px;
}

.callout-content p {
  font-size: 13px;
  color: var(--color-text-secondary);
  line-height: 1.5;
}

/* Policy Section */
.policy-section {
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.policy-head {
  padding: 18px 22px;
  border-bottom: 1px solid var(--color-border-subtle);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.policy-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.policy-head-actions {
  flex-shrink: 0;
}

.policy-head-actions .btn {
  white-space: nowrap;
  flex-shrink: 0;
}

.policy-head-info h2 {
  font-size: 16px;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--color-text-primary);
  margin-bottom: 4px;
}

.policy-head-info p {
  font-size: 13px;
  color: var(--color-text-secondary);
}

.head-badges {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  flex-shrink: 0;
}

.btn-section-edit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 32px;
  padding: 5px 12px;
  border-radius: 6px;
  border: 1px solid var(--color-brand-primary);
  background: var(--color-brand-tint);
  color: var(--color-brand-primary);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
  text-decoration: none;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s;
}

.btn-section-edit svg {
  flex-shrink: 0;
  display: block;
}

.btn-section-edit:hover {
  background: var(--color-brand-primary);
  color: #FFFFFF;
}

.policy-body {
  padding: 22px;
}

.params-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 18px;
  margin-bottom: 16px;
}

.param-item {
  background: var(--color-canvas);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 16px;
}

.param-item-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.param-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.param-value-box {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin-bottom: 8px;
}

.param-value {
  font-size: 26px;
  font-weight: 800;
  font-family: var(--font-mono);
  color: var(--color-text-primary);
}

.param-value.compact {
  font-size: 19px;
  white-space: nowrap;
}

.param-unit {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.param-desc {
  font-size: 12px;
  color: var(--color-text-secondary);
  line-height: 1.45;
  margin-bottom: 10px;
}

.param-status-rule {
  display: flex;
  align-items: center;
  gap: 8px;
}

.status-note {
  font-size: 11px;
  color: var(--color-text-secondary);
}

.policy-guidance {
  background: #f8fafc;
  border: 1px dashed var(--color-border-subtle);
  padding: 12px 16px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  color: var(--color-text-secondary);
  line-height: 1.5;
}

/* Seksi 8: Grid 3x2 Kartu Terstruktur Sistem Poin */
.point-system-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 16px;
}

.ps-card {
  background: var(--color-canvas);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ps-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ps-card-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.ps-highlight {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
  padding-bottom: 4px;
}

.ps-highlight-text {
  font-size: 16px;
  font-weight: 800;
  color: var(--color-brand-primary);
  line-height: 1.3;
}

.ps-big-num {
  font-size: 24px;
  font-weight: 800;
  font-family: var(--font-mono);
  color: var(--color-text-primary);
  line-height: 1.15;
}

.ps-unit {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.ps-kv-list {
  margin: 0;
  display: flex;
  flex-direction: column;
}

.ps-kv-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 6px 0;
  border-top: 1px solid var(--color-border-subtle);
  font-size: 12px;
}

.ps-kv-row dt {
  margin: 0;
  color: var(--color-text-secondary);
  line-height: 1.35;
}

.ps-kv-row dd {
  margin: 0;
  font-weight: 700;
  color: var(--color-text-primary);
  text-align: right;
  white-space: nowrap;
}

.ps-kv-row dd.mono,
.ps-wt-row .mono {
  font-family: var(--font-mono);
  font-size: 12px;
}

.ps-kv-row dd.positive,
.ps-wt-val.positive {
  color: var(--color-brand-primary);
}

.ps-kv-row dd.negative {
  color: var(--color-status-red-fg);
}

.ps-weight-table {
  display: flex;
  flex-direction: column;
}

.ps-wt-head,
.ps-wt-row {
  display: grid;
  grid-template-columns: 1fr auto auto;
  align-items: center;
  gap: 14px;
  padding: 6px 0;
}

.ps-wt-head {
  font-size: 11px;
  font-weight: 700;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.03em;
  border-bottom: 1px solid var(--color-border-subtle);
  padding-top: 0;
}

.ps-wt-row {
  border-bottom: 1px solid var(--color-border-subtle);
  font-size: 12.5px;
}

.ps-wt-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.ps-wt-name {
  font-weight: 700;
  color: var(--color-text-primary);
}

.ps-wt-val {
  font-weight: 800;
  text-align: right;
  min-width: 34px;
}

.ps-wt-part {
  color: var(--color-text-secondary);
  font-weight: 600;
  text-align: right;
  min-width: 78px;
}

.align-right {
  text-align: right;
}

.ps-card-footnote {
  font-size: 11.5px;
  color: var(--color-text-secondary);
  padding-top: 6px;
  border-top: 1px dashed var(--color-border-subtle);
  line-height: 1.4;
}

@media (max-width: 1120px) {
  .point-system-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 680px) {
  .point-system-grid {
    grid-template-columns: 1fr;
  }
}

/* Audit Section */
.audit-section {
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  padding: 22px;
}

.audit-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 18px;
}

.audit-head .btn {
  white-space: nowrap;
  flex-shrink: 0;
}

.audit-head h2 {
  font-size: 16px;
  font-weight: 700;
  color: var(--color-text-primary);
  margin-bottom: 4px;
}

.audit-head p {
  font-size: 13px;
  color: var(--color-text-secondary);
}

.table-card {
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  overflow-x: auto;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.data-table th {
  background: var(--color-canvas);
  color: var(--color-text-secondary);
  font-weight: 600;
  text-align: left;
  padding: 10px 14px;
  border-bottom: 1px solid var(--color-border-subtle);
}

.data-table td {
  padding: 12px 14px;
  border-bottom: 1px solid var(--color-border-subtle);
  color: var(--color-text-primary);
}

.mono-text {
  font-family: var(--font-mono);
  font-size: 12px;
}

.user-meta {
  display: flex;
  flex-direction: column;
}

.user-name {
  font-weight: 600;
}

.user-email {
  font-size: 11px;
  color: var(--color-text-secondary);
}

.rationale-cell {
  max-width: 300px;
  color: var(--color-text-secondary);
}

.changes-cell {
  max-width: 340px;
}

.audit-trail-table {
  min-width: 960px;
}

.audit-trail-table td.mono-text {
  white-space: nowrap;
}

.audit-trail-table .rationale-cell {
  min-width: 190px;
}

.audit-trail-table .changes-cell {
  min-width: 240px;
}

.change-detail-text {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-brand-primary);
  background: var(--color-surface-subtle);
  padding: 4px 8px;
  border-radius: 4px;
  display: inline-block;
  line-height: 1.45;
  border: 1px solid var(--color-border-subtle);
}

/* Badges */
.badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  flex-shrink: 0;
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

.badge-cutoff {
  background: #ffedd5;
  color: #c2410c;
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

.badge-illustrative {
  background: #fef3c7;
  color: #92400e;
  border: 1px solid #fcd34d;
}

.text-green {
  color: var(--color-status-green-fg);
  font-size: 16px;
}

.text-bold {
  color: var(--color-text-primary);
  font-size: 16px;
}

.text-primary {
  color: var(--color-brand-primary);
  font-size: 16px;
}

.readonly-badge {
  padding: 9px 12px;
  background: var(--color-status-green-bg);
  color: var(--color-status-green-fg);
  font-weight: 700;
  font-size: 13px;
  border-radius: var(--radius-sm);
}

/* Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 16px;
}

.modal-box {
  background: var(--color-surface);
  border-radius: var(--radius-md);
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.15);
  max-width: 640px;
  width: 100%;
  max-height: calc(100vh - 32px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.modal-header {
  padding: 16px 24px;
  border-bottom: 1px solid var(--color-border-subtle);
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-shrink: 0;
}

.modal-header h3 {
  font-size: 18px;
  font-weight: 700;
  color: var(--color-text-primary);
  margin-bottom: 4px;
}

.modal-subtitle {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.icon-btn {
  background: transparent;
  border: none;
  cursor: pointer;
  color: var(--color-text-secondary);
}

.modal-error-alert {
  margin: 12px 24px 0;
  padding: 10px 14px;
  background: var(--color-status-red-bg);
  border: 1px solid var(--color-status-red-border);
  color: var(--color-status-red-fg);
  border-radius: var(--radius-sm);
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 13px;
  flex-shrink: 0;
}

.modal-form {
  padding: 18px 24px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  flex: 1;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
}

.form-group label {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-primary);
}

.input-control {
  padding: 9px 12px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  font-size: 13px;
  background: #fff;
  color: var(--color-text-primary);
}

.input-control:focus {
  outline: none;
  border-color: var(--color-brand-primary);
  box-shadow: 0 0 0 3px var(--color-brand-tint);
}

.field-help {
  font-size: 11px;
  color: var(--color-text-secondary);
}

.form-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.reason-meta-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.char-counter {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-status-amber-fg, #b45309);
}

.char-counter.valid {
  color: var(--color-status-green-fg, #166534);
}

.audit-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;
}

.audit-toolbar-search {
  position: relative;
  flex: 1 1 240px;
  min-width: 200px;
}

.search-icon {
  position: absolute;
  left: 11px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--color-text-secondary);
  pointer-events: none;
}

.toolbar-input {
  width: 100%;
  padding: 8px 12px 8px 34px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  font-size: 13px;
  background: #fff;
  color: var(--color-text-primary);
}

.toolbar-input:focus,
.toolbar-select:focus {
  outline: none;
  border-color: var(--color-brand-primary);
  box-shadow: 0 0 0 3px var(--color-brand-tint);
}

.toolbar-select {
  padding: 8px 12px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  font-size: 13px;
  background: #fff;
  color: var(--color-text-primary);
  max-width: 100%;
}

.audit-toolbar-count {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
  margin-left: auto;
}

.empty-cell {
  padding: 28px 16px !important;
  color: var(--color-text-secondary);
}

.empty-filter-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 8px;
}

/* Toast popup */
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

.btn-sm {
  padding: 6px 12px;
  font-size: 12.5px;
  gap: 6px;
}

.policy-icon {
  color: var(--color-brand-primary);
}

.helper-text {
  display: block;
  font-size: 11.5px;
  color: var(--color-text-secondary);
  margin-top: 4px;
}

.text-muted {
  color: var(--color-text-secondary);
  font-style: italic;
  font-size: 12px;
}

/* Policy Owners Multi-PIC Styling */
.owner-chips-grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.owner-chip-card {
  display: flex;
  align-items: center;
  gap: 12px;
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 8px 12px;
  transition: all 0.15s ease;
}

.owner-chip-card:hover {
  border-color: var(--color-border-default, #cbd5e1);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
}

.owner-chip-avatar .avatar-text {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--color-brand-subtle, #ecfdf5);
  color: var(--color-brand-primary, #047857);
  font-weight: 700;
  font-size: 11px;
}

.owner-chip-body {
  flex: 1;
  min-width: 0;
}

.owner-chip-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.owner-chip-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
}

.owner-chip-email {
  font-size: 11.5px;
  color: var(--color-text-secondary);
}

.owner-chip-role {
  font-size: 11px;
  color: var(--color-text-secondary);
  margin-top: 1px;
}

.owner-chip-date {
  font-size: 10.5px;
  color: var(--color-text-secondary);
  font-family: var(--font-mono);
  margin-top: 2px;
}

.owner-chip-action {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 6px;
}

.btn-edit-owner {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  font-size: 11.5px;
  font-weight: 600;
  border-radius: var(--radius-xs, 4px);
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #334155;
  cursor: pointer;
  transition: all 0.15s ease;
}

.btn-edit-owner:hover {
  background: #e2e8f0;
  border-color: #94a3b8;
  color: #0f172a;
}

.btn-revoke-owner {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  font-size: 11.5px;
  font-weight: 600;
  border-radius: var(--radius-xs, 4px);
  border: 1px solid #fecaca;
  background: #fef2f2;
  color: #dc2626;
  cursor: pointer;
  transition: all 0.15s ease;
}

.btn-revoke-owner:hover {
  background: #fee2e2;
  border-color: #fca5a5;
  color: #b91c1c;
}

.btn-danger {
  background: #dc2626;
  color: #fff;
  border: 1px solid #dc2626;
}

.btn-danger:hover {
  background: #b91c1c;
  border-color: #b91c1c;
}

.badge-xs {
  font-size: 10px;
  padding: 1px 6px;
}

.modal-box-sm {
  max-width: 480px;
}

.modal-title-with-icon {
  display: flex;
  align-items: center;
  gap: 8px;
}

.modal-body-content {
  padding: 18px 24px 22px;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  flex: 1;
}

.modal-lead-text {
  font-size: 13.5px;
  color: var(--color-text-primary);
  line-height: 1.5;
}

.revoke-target-card {
  background: var(--color-surface-subtle, #f8fafc);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 12px 14px;
  margin-top: 12px;
}

.revoke-target-name {
  font-weight: 700;
  font-size: 14px;
  color: var(--color-text-primary);
}

.revoke-target-email {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.revoke-target-cat {
  font-size: 12px;
  color: var(--color-text-primary);
  margin-top: 6px;
}

.category-wewenang-alert {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  background: #fffbeb;
  border: 1px solid #fef3c7;
  color: #b45309;
  border-radius: var(--radius-sm);
  font-size: 12px;
  line-height: 1.4;
}

.text-danger {
  color: #dc2626;
}

.empty-owners-box {
  padding: 12px;
  background: var(--color-surface-subtle);
  border-radius: var(--radius-sm);
  border: 1px dashed var(--color-border-subtle);
}

.last-owner-warning-box {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #991b1b;
  border-radius: var(--radius-sm);
  font-size: 12.5px;
  line-height: 1.45;
}

.last-owner-warning-box p {
  margin: 4px 0 0;
}

.self-revoke-warning-box {
  padding: 12px 14px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #92400e;
  border-radius: var(--radius-sm);
  font-size: 12.5px;
  line-height: 1.45;
}

.self-revoke-warning-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.self-revoke-warning-desc {
  margin: 6px 0 10px;
}

.self-revoke-confirm-check {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  cursor: pointer;
  font-weight: 600;
  color: #78350f;
}

.self-revoke-confirm-check input[type='checkbox'] {
  margin-top: 2px;
  flex-shrink: 0;
}

.warning-icon {
  flex-shrink: 0;
  margin-top: 2px;
}

@media (max-width: 1024px) {
  .metrics-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .content-container {
    padding: 18px 14px 48px;
    gap: 20px;
  }

  .page-header {
    flex-direction: column;
    align-items: stretch;
  }

  .header-actions {
    width: 100%;
  }

  .header-actions .btn {
    width: 100%;
    justify-content: center;
  }

  .metrics-grid {
    grid-template-columns: 1fr;
  }

  .policy-head {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
    padding: 16px;
  }

  .policy-head-actions {
    width: 100%;
  }

  .policy-head-actions .btn {
    width: 100%;
    justify-content: center;
  }

  .policy-body {
    padding: 16px;
  }

  .params-grid {
    grid-template-columns: 1fr;
  }

  .audit-section {
    padding: 16px;
  }

  .audit-head {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
  }

  .audit-head .btn {
    width: 100%;
    justify-content: center;
  }

  .audit-toolbar {
    flex-direction: column;
    align-items: stretch;
  }

  .audit-toolbar-search {
    flex: none;
    width: 100%;
    max-width: 100%;
    min-width: 0;
  }

  .toolbar-select {
    width: 100%;
  }

  .audit-toolbar-count {
    margin-left: 0;
  }

  .table-card {
    overflow-x: auto;
    max-width: 100%;
  }

  .policy-owners-table {
    display: block;
    width: 100%;
  }

  .policy-owners-table thead {
    display: none;
  }

  .policy-owners-table tbody {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px;
  }

  .policy-owners-table tr {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-sm);
    background: var(--color-canvas);
  }

  .policy-owners-table td {
    display: block;
    width: 100% !important;
    padding: 0;
    border-bottom: none;
    text-align: left !important;
  }

  .policy-owners-table td:last-child .btn {
    width: 100%;
    justify-content: center;
  }

  .owner-chip-card {
    flex-wrap: wrap;
    align-items: flex-start;
  }

  .owner-chip-action {
    width: 100%;
    justify-content: flex-end;
    padding-top: 6px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .form-row {
    grid-template-columns: 1fr;
  }

  .modal-header {
    padding: 14px 16px;
  }

  .modal-form,
  .modal-body-content {
    padding: 16px;
  }

  .modal-actions {
    flex-direction: column-reverse;
  }

  .modal-actions .btn {
    width: 100%;
    justify-content: center;
  }
}

.holiday-add-form {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.holiday-date-input {
  width: 175px;
}

.holiday-name-input {
  flex: 1 1 260px;
}

.holiday-error-msg {
  margin: 8px 0 0;
  color: #991B1B;
  font-size: 12.5px;
  font-weight: 600;
}

.btn-inline-danger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid #FCA5A5;
  background: #FEF2F2;
  color: #991B1B;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.mt-2 {
  margin-top: 10px;
}

.division-limits-summary {
  margin-top: 14px;
  padding: 14px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: var(--color-surface-subtle);
}

.division-limits-summary-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
  font-size: 12.5px;
  color: var(--color-text-secondary);
}

.division-limits-summary-head strong {
  color: var(--color-text-primary);
  font-size: 13px;
}

.division-limits-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 8px;
}

.division-limit-chip {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid var(--color-border-subtle);
  background: var(--color-surface);
  font-size: 12px;
}

.division-limit-chip.custom {
  border-color: var(--color-brand-primary);
  background: var(--color-brand-tint);
}

.div-chip-name {
  font-weight: 600;
  color: var(--color-text-primary);
}

.div-chip-val {
  font-weight: 700;
  color: var(--color-brand-primary);
  white-space: nowrap;
}

.compliance-form-block {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.division-limits-editor {
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 12px 14px;
  background: var(--color-surface-subtle);
}

.division-limits-editor-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.division-limits-editor-head strong {
  font-size: 13px;
  color: var(--color-text-primary);
}

.division-limits-editor-head .field-hint {
  margin: 3px 0 0;
  font-size: 11.5px;
  color: var(--color-text-secondary);
  line-height: 1.4;
}

.division-limits-table-wrap {
  overflow-x: auto;
  max-height: 280px;
  overflow-y: auto;
  border: 1px solid var(--color-border-subtle);
  border-radius: 6px;
  background: var(--color-surface);
}

.division-limits-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}

.division-limits-table th {
  position: sticky;
  top: 0;
  background: var(--color-surface-subtle);
  text-align: left;
  padding: 8px 10px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--color-text-secondary);
  border-bottom: 1px solid var(--color-border-subtle);
}

.division-limits-table td {
  padding: 6px 10px;
  border-bottom: 1px solid var(--color-border-subtle);
  vertical-align: middle;
}

.division-limits-table tr:last-child td {
  border-bottom: 0;
}

.div-name-cell {
  font-weight: 600;
  color: var(--color-text-primary);
}

.input-compact {
  height: 34px;
  width: 84px;
  padding: 0 8px;
  font-size: 13px;
}

.holiday-expectations-summary {
  margin-top: 14px;
  padding: 14px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: var(--color-surface-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.holiday-timing-pills {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 8px;
}

.holiday-group-tags {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12.5px;
  color: var(--color-text-primary);
}

.holiday-group-empty {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.holiday-picker-section {
  margin-top: 10px;
}

.picker-heading {
  display: block;
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-primary);
  margin-bottom: 6px;
}

.checkbox-pill-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.checkbox-pill-scroll {
  max-height: 120px;
  overflow-y: auto;
  padding: 4px;
  border: 1px solid var(--color-border-subtle);
  border-radius: 6px;
  background: var(--color-surface);
}

.checkbox-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface);
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-primary);
  cursor: pointer;
}

.text-sm-val {
  font-size: 14.5px !important;
  line-height: 1.35;
}
</style>
