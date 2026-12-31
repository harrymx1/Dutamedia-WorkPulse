<script setup lang="ts">
import ToastPopup from '../../components/ToastPopup.vue';
import TopBar from '../../components/TopBar.vue';
import PositionStructureTab from '../../components/organization/PositionStructureTab.vue';
import DivisionManagementTab from '../../components/organization/DivisionManagementTab.vue';
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../../stores/auth';
import { useDivisionsStore, formatDynamicDivisionLabel } from '../../stores/divisions';
import {
  usePositionsStore,
  type OrganizationPositionItem,
  type PositionAssignmentDefaults,
} from '../../stores/positions';
import { apiClient } from '../../api/client';
import { formatDateWib, getTodayIsoWib } from '../../utils/dateTime';
import {
  EMPLOYMENT_STATUS_OPTIONS,
  isInternStatus,
  type EmploymentStatusCode,
} from '../../utils/employmentStatus';
import {
  Building2,
  FolderGit2,
  GitBranch,
  Plus,
  AlertCircle,
  Search,
  X,
  Layers,
  Info,
} from 'lucide-vue-next';

interface OrgAssignmentRow {
  id: string;
  userId: string;
  positionId?: string | null;
  position?: { id: string; code: string; title: string } | null;
  jobTitle: string;
  role: string;
  function: string;
  employmentStatus?: EmploymentStatusCode;
  directManagerId: string | null;
  effectiveDate: string;
  endDate: string | null;
  assignmentReason: string;
  user: { id: string; fullName: string; email: string; status?: string };
  directManager?: { id: string; fullName: string; email: string } | null;
}

interface ProjectAuthorityRow {
  id: string;
  projectCode: string;
  projectName: string;
  projectManagerId: string;
  escalationReviewerId: string;
  involvedFunction: string;
  involvedFunctions?: string[];
  effectiveDate: string;
  endDate: string | null;
  assignmentReason: string;
  projectManager: { id: string; fullName: string; email: string };
  escalationReviewer: { id: string; fullName: string; email: string };
}

const divisionsStore = useDivisionsStore();
const positionsStore = usePositionsStore();

const divisionOptions = computed(() => divisionsStore.divisionOptions);

function normalizeDivisionCode(fn?: string | null): string {
  const raw = String(fn || '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  const matched = divisionsStore.divisions.find(
    (opt) => opt.code.toLowerCase() === lower || opt.name.toLowerCase() === lower,
  );
  return matched ? matched.code : raw;
}

function formatDivisionLabel(fn?: string | null): string {
  const raw = String(fn || '').trim();
  if (!raw) return '-';
  return divisionsStore.formatLabel(raw) || formatDynamicDivisionLabel(raw);
}

function formatApiError(err: any, fallback: string): string {
  if (Array.isArray(err?.details) && err.details.length > 0) {
    const issues = err.details
      .map((d: any) => (typeof d?.issue === 'string' ? d.issue.trim() : ''))
      .filter(Boolean);
    if (issues.length > 0) {
      return issues.join(' ');
    }
  }
  return err?.message || fallback;
}

function getPaDivisions(pa: ProjectAuthorityRow): string[] {
  const list =
    Array.isArray(pa.involvedFunctions) && pa.involvedFunctions.length > 0
      ? pa.involvedFunctions
      : pa.involvedFunction
        ? [pa.involvedFunction]
        : [];
  return Array.from(new Set(list.map((d) => normalizeDivisionCode(d)).filter(Boolean)));
}

interface SimpleUser {
  id: string;
  fullName: string;
  email: string;
  status?: 'ACTIVE' | 'INVITED' | 'INACTIVE';
  employmentStatus?: EmploymentStatusCode;
}

const authStore = useAuthStore();
let route: ReturnType<typeof useRoute> | null = null;
let router: ReturnType<typeof useRouter> | null = null;
try {
  route = useRoute();
  router = useRouter();
} catch {
  // Aman untuk pengujian unit terisolasi tanpa plugin router
}

type OrgTabKey = 'positions' | 'assignments' | 'divisions' | 'projects';

function resolveInitialTab(): OrgTabKey {
  const raw = String(route?.query?.tab || '').toLowerCase();
  if (raw === 'assignments' || raw === 'org') return 'assignments';
  if (raw === 'divisions') return 'divisions';
  if (raw === 'projects' || raw === 'project') return 'projects';
  return 'positions';
}

// Urutan 4 tab final: Bagan & Posisi (bawaan) -> Penugasan Karyawan -> Daftar Divisi -> Kewenangan Proyek
const currentTab = ref<OrgTabKey>(resolveInitialTab());
const showGuideBanner = ref(true);
const positionTabRef = ref<{ reload: () => Promise<void> } | null>(null);

function switchTab(tab: OrgTabKey) {
  currentTab.value = tab;
  if (router && route) {
    router.replace({ query: { ...route.query, tab } }).catch(() => {});
  }
}

// Data Lists
const orgAssignments = ref<OrgAssignmentRow[]>([]);
const orgPage = ref(1);
const orgTotalPages = ref(1);
const orgTotalRecords = ref(0);
const projectAuthorities = ref<ProjectAuthorityRow[]>([]);
const availableUsers = ref<SimpleUser[]>([]);

// Karyawan Non-Intern & Non-Nonaktif yang memenuhi syarat sebagai Atasan Langsung, PM, Reviewer
const eligibleAuthorityUsers = computed(() =>
  availableUsers.value.filter(
    (u) => u.status !== 'INACTIVE' && !isInternStatus(u.employmentStatus),
  ),
);

const selectableAssigneeUsers = computed(() =>
  availableUsers.value.filter((u) => u.status !== 'INACTIVE'),
);

const isLoading = ref(false);
const toastMessage = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

// Search & Filters (Perbaikan Audit #8: bawaan status filter = ACTIVE)
const orgSearchQuery = ref('');
const orgFunctionFilter = ref('ALL');
const orgStatusFilter = ref<'ALL' | 'ACTIVE' | 'HISTORY'>('ACTIVE');
const paSearchQuery = ref('');

function isDateActiveWib(endDate: string | null | undefined): boolean {
  if (!endDate) return true;
  return endDate.slice(0, 10) >= getTodayIsoWib();
}

function isProjectAuthorityActiveWib(endDate: string | null | undefined): boolean {
  if (!endDate) return true;
  return endDate.slice(0, 10) > getTodayIsoWib();
}

function formatRoleLabel(role: string): string {
  switch (role) {
    case 'EMPLOYEE':
      return 'Karyawan';
    case 'SUPERVISOR':
      return 'Supervisor';
    case 'HEAD':
      return 'Kepala Divisi';
    case 'PROJECT_MANAGER':
      return 'Manajer Proyek';
    case 'HRGA':
      return 'HRGA';
    case 'CEO_MANAGEMENT':
      return 'Direktur / CEO';
    case 'SYSTEM_ADMIN':
      return 'Admin Sistem';
    default:
      return role;
  }
}

const orgFunctionOptions = computed(() => {
  const unique = new Set<string>();
  for (const asg of orgAssignments.value) {
    if (asg.function) unique.add(asg.function);
  }
  return Array.from(unique).sort((a, b) => a.localeCompare(b, 'id'));
});

const filteredOrgAssignments = computed(() => {
  const q = orgSearchQuery.value.trim().toLowerCase();
  return orgAssignments.value.filter((asg) => {
    if (orgFunctionFilter.value !== 'ALL' && asg.function !== orgFunctionFilter.value) {
      return false;
    }
    const active = isDateActiveWib(asg.endDate);
    if (orgStatusFilter.value === 'ACTIVE' && !active) return false;
    if (orgStatusFilter.value === 'HISTORY' && active) return false;
    if (q) {
      const name = (asg.user?.fullName || '').toLowerCase();
      const email = (asg.user?.email || '').toLowerCase();
      const title = (asg.jobTitle || '').toLowerCase();
      const manager = (asg.directManager?.fullName || '').toLowerCase();
      if (!name.includes(q) && !email.includes(q) && !title.includes(q) && !manager.includes(q)) {
        return false;
      }
    }
    return true;
  });
});

const hasOrgFilters = computed(
  () =>
    orgSearchQuery.value.trim().length > 0 ||
    orgFunctionFilter.value !== 'ALL' ||
    orgStatusFilter.value !== 'ALL',
);

function resetOrgFilters() {
  orgSearchQuery.value = '';
  orgFunctionFilter.value = 'ALL';
  orgStatusFilter.value = 'ALL';
}

const filteredProjectAuthorities = computed(() => {
  const q = paSearchQuery.value.trim().toLowerCase();
  if (!q) return projectAuthorities.value;
  return projectAuthorities.value.filter((pa) => {
    const code = (pa.projectCode || '').toLowerCase();
    const name = (pa.projectName || '').toLowerCase();
    const pm = (pa.projectManager?.fullName || '').toLowerCase();
    const rev = (pa.escalationReviewer?.fullName || '').toLowerCase();
    const fn = getPaDivisions(pa)
      .map((d) => `${d} ${formatDivisionLabel(d)}`)
      .join(' ')
      .toLowerCase();
    return code.includes(q) || name.includes(q) || pm.includes(q) || rev.includes(q) || fn.includes(q);
  });
});

// Close Project Authority Confirmation Modal State
const endPaTarget = ref<ProjectAuthorityRow | null>(null);
const isEndingPa = ref(false);
const endPaError = ref<string | null>(null);

// Modal Org Assignment State
const isOrgModalOpen = ref(false);
const isOrgSubmitting = ref(false);
const orgModalError = ref<string | null>(null);
const orgPositionDefaults = ref<PositionAssignmentDefaults | null>(null);
const loadingPositionDefaults = ref(false);
const orgForm = ref({
  userId: '',
  positionId: '',
  jobTitle: '',
  role: 'EMPLOYEE',
  function: '',
  employmentStatus: 'PERMANENT' as EmploymentStatusCode,
  directManagerId: '',
  effectiveDate: getTodayIsoWib(),
  endDate: '',
  assignmentReason: '',
  reassignDirectChildSubordinates: false,
});

const prioritizedManagerOptions = computed(() => {
  const candidates = new Set(orgPositionDefaults.value?.candidateManagerIds || []);
  const filtered = eligibleAuthorityUsers.value.filter((x) => x.id !== orgForm.value.userId);
  return [...filtered].sort((a, b) => {
    const aCand = candidates.has(a.id) ? 0 : 1;
    const bCand = candidates.has(b.id) ? 0 : 1;
    if (aCand !== bCand) return aCand - bCand;
    return a.fullName.localeCompare(b.fullName, 'id');
  });
});

async function handleOrgPositionSelect() {
  const posId = orgForm.value.positionId;
  if (!posId) {
    orgPositionDefaults.value = null;
    orgForm.value.reassignDirectChildSubordinates = false;
    return;
  }
  loadingPositionDefaults.value = true;
  try {
    const defaults = await positionsStore.fetchAssignmentDefaults(posId);
    orgPositionDefaults.value = defaults;
    orgForm.value.function = defaults.divisionCode;
    orgForm.value.jobTitle = defaults.jobTitle;
    if (orgForm.value.employmentStatus !== 'INTERN') {
      orgForm.value.role = defaults.defaultRole;
    }
    orgForm.value.directManagerId = defaults.suggestedDirectManagerId || '';
    orgForm.value.reassignDirectChildSubordinates = false;
  } catch {
    orgPositionDefaults.value = null;
  } finally {
    loadingPositionDefaults.value = false;
  }
}

function handleOrgEmploymentStatusChange() {
  if (orgForm.value.employmentStatus === 'INTERN') {
    orgForm.value.role = 'EMPLOYEE';
  }
}

// Modal Project Authority State
const isPaModalOpen = ref(false);
const paModalMode = ref<'create' | 'edit'>('create');
const editingPaId = ref<string | null>(null);
const isCodeManuallyEdited = ref(false);
const isPaSubmitting = ref(false);
const paModalError = ref<string | null>(null);
const paForm = ref({
  projectCode: '',
  projectName: '',
  projectManagerId: '',
  escalationReviewerId: '',
  involvedFunctions: [] as string[],
  effectiveDate: getTodayIsoWib(),
  assignmentReason: '',
});

function generateSuggestedProjectCode(projectName: string): string {
  const words = projectName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return '';

  let base = '';
  if (words.length >= 2) {
    base = `${words[0].slice(0, 4)}-${words[1].slice(0, 4)}`;
  } else {
    base = `PRJ-${words[0].slice(0, 8)}`;
  }
  base = base.slice(0, 40);

  const existingCodes = new Set(
    projectAuthorities.value.map((pa) => String(pa.projectCode || '').trim().toUpperCase()),
  );
  if (!existingCodes.has(base)) {
    return base;
  }
  let counter = 2;
  while (existingCodes.has(`${base}-${counter}`)) {
    counter += 1;
  }
  return `${base}-${counter}`;
}

function handleProjectNameInput() {
  if (paModalMode.value !== 'create' || isCodeManuallyEdited.value) return;
  paForm.value.projectCode = generateSuggestedProjectCode(paForm.value.projectName);
}

function handleProjectCodeInput() {
  if (paModalMode.value !== 'create') return;
  const trimmed = paForm.value.projectCode.trim();
  isCodeManuallyEdited.value = trimmed.length > 0;
}

async function loadAssignmentsPage(page = 1) {
  const statusParam =
    orgStatusFilter.value === 'ACTIVE'
      ? 'active'
      : orgStatusFilter.value === 'HISTORY'
        ? 'historical'
        : 'all';
  const qs = new URLSearchParams({
    page: String(page),
    limit: '50',
    statusFilter: statusParam,
  });
  if (orgFunctionFilter.value !== 'ALL') {
    qs.set('function', orgFunctionFilter.value);
  }
  const orgRes = await apiClient<any>(`/v1/admin/organization/assignments?${qs.toString()}`);
  orgAssignments.value = orgRes.data.data || (Array.isArray(orgRes.data) ? orgRes.data : []);
  if (orgRes.data?.pagination) {
    orgPage.value = orgRes.data.pagination.page || page;
    orgTotalPages.value = orgRes.data.pagination.totalPages || 1;
    orgTotalRecords.value = orgRes.data.pagination.totalRecords || orgAssignments.value.length;
  } else {
    orgPage.value = 1;
    orgTotalPages.value = 1;
    orgTotalRecords.value = orgAssignments.value.length;
  }
}

async function loadData() {
  isLoading.value = true;
  errorMessage.value = null;
  try {
    await divisionsStore.fetchDivisions();
    const [, paRes, usersRes] = await Promise.all([
      loadAssignmentsPage(orgPage.value),
      apiClient<{ data: ProjectAuthorityRow[] }>('/v1/admin/project-authorities?limit=100'),
      apiClient<{ data: SimpleUser[] }>('/v1/organization/users?includeInvited=true'),
      positionsStore.fetchPositions({ admin: true }).catch(() => []),
    ]);

    projectAuthorities.value = paRes.data.data || (paRes.data as any) || [];
    const rawUsers = (usersRes.data as any)?.data || usersRes.data || [];
    availableUsers.value = Array.isArray(rawUsers) ? rawUsers : [];
  } catch (err: any) {
    showToast(err.message || 'Gagal memuat data struktur organisasi.', true);
  } finally {
    isLoading.value = false;
  }
}

watch([orgStatusFilter, orgFunctionFilter], () => {
  orgPage.value = 1;
  loadAssignmentsPage(1).catch(() => {});
});

onMounted(async () => {
  if (!authStore.user) {
    await authStore.fetchMe();
  }
  // Pembatasan peran ditegakkan oleh router guard (meta.roles) sebelum halaman dimuat.
  window.addEventListener('keydown', handleKeydown);
  await loadData();
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (isOrgModalOpen.value) isOrgModalOpen.value = false;
    if (isPaModalOpen.value) isPaModalOpen.value = false;
    if (endPaTarget.value && !isEndingPa.value) endPaTarget.value = null;
  }
}

async function openOrgModal(prefillPosition?: OrganizationPositionItem | null) {
  orgModalError.value = null;
  orgPositionDefaults.value = null;
  const defaultDiv =
    prefillPosition?.divisionCode || divisionsStore.defaultDivisionCode || '';
  orgForm.value = {
    userId: selectableAssigneeUsers.value[0]?.id || '',
    positionId: prefillPosition?.id || '',
    jobTitle: prefillPosition?.title || '',
    role: prefillPosition?.defaultRole || 'EMPLOYEE',
    function: defaultDiv,
    employmentStatus: 'PERMANENT',
    directManagerId: '',
    effectiveDate: getTodayIsoWib(),
    endDate: '',
    assignmentReason: prefillPosition ? `Penempatan ke posisi ${prefillPosition.title}` : '',
    reassignDirectChildSubordinates: false,
  };
  isOrgModalOpen.value = true;
  if (prefillPosition?.id) {
    await handleOrgPositionSelect();
  }
}

function handleInviteForPosition(pos: OrganizationPositionItem) {
  if (router) {
    router.push({ path: '/admin/users', query: { invitePositionId: pos.id } }).catch(() => {});
  }
}

function openPaModal() {
  paModalMode.value = 'create';
  editingPaId.value = null;
  isCodeManuallyEdited.value = false;
  paModalError.value = null;
  const firstDiv = divisionsStore.defaultDivisionCode;
  paForm.value = {
    projectCode: '',
    projectName: '',
    projectManagerId: eligibleAuthorityUsers.value[0]?.id || '',
    escalationReviewerId:
      eligibleAuthorityUsers.value[1]?.id || eligibleAuthorityUsers.value[0]?.id || '',
    involvedFunctions: firstDiv ? [firstDiv] : [],
    effectiveDate: getTodayIsoWib(),
    assignmentReason: '',
  };
  isPaModalOpen.value = true;
}

function openEditPaModal(pa: ProjectAuthorityRow) {
  paModalMode.value = 'edit';
  editingPaId.value = pa.id;
  isCodeManuallyEdited.value = true;
  paModalError.value = null;
  const divisions = getPaDivisions(pa);
  const firstDiv = divisionsStore.defaultDivisionCode;
  paForm.value = {
    projectCode: pa.projectCode,
    projectName: pa.projectName,
    projectManagerId: pa.projectManagerId,
    escalationReviewerId: pa.escalationReviewerId,
    involvedFunctions: divisions.length > 0 ? [...divisions] : firstDiv ? [firstDiv] : [],
    effectiveDate: getTodayIsoWib(),
    assignmentReason: '',
  };
  isPaModalOpen.value = true;
}

async function handleCreateOrgAssignment() {
  orgModalError.value = null;
  if (!orgForm.value.userId || !orgForm.value.jobTitle.trim() || !orgForm.value.assignmentReason.trim()) {
    orgModalError.value = 'Semua field wajib diisi.';
    return;
  }
  if (orgForm.value.employmentStatus === 'INTERN' && !orgForm.value.endDate) {
    orgModalError.value = 'Tanggal selesai magang wajib diisi untuk karyawan berstatus Intern.';
    return;
  }
  if (orgForm.value.userId === orgForm.value.directManagerId) {
    orgModalError.value = 'Karyawan tidak dapat melapor kepada dirinya sendiri.';
    return;
  }

  isOrgSubmitting.value = true;
  try {
    const res = await apiClient<any>('/v1/admin/organization/assignments', {
      method: 'POST',
      body: JSON.stringify({
        ...orgForm.value,
        positionId: orgForm.value.positionId || null,
        role: orgForm.value.employmentStatus === 'INTERN' ? 'EMPLOYEE' : orgForm.value.role,
        directManagerId: orgForm.value.directManagerId || null,
        endDate: orgForm.value.endDate || undefined,
        reassignDirectChildSubordinates: Boolean(orgForm.value.reassignDirectChildSubordinates),
      }),
    });
    isOrgModalOpen.value = false;
    const reassigned = Number(res.data?.reassignedSubordinatesCount || 0);
    showToast(
      reassigned > 0
        ? `Penugasan organisasi berhasil disimpan dan ${reassigned} karyawan di posisi bawahan ikut diarahkan ke atasan baru.`
        : 'Penugasan organisasi baru berhasil disimpan dan masa berlaku lama telah ditutup!',
    );
    await loadData();
    await positionTabRef.value?.reload?.();
  } catch (err: any) {
    orgModalError.value = formatApiError(err, 'Gagal menyimpan penugasan organisasi.');
  } finally {
    isOrgSubmitting.value = false;
  }
}

async function handleSubmitPa() {
  paModalError.value = null;
  const trimmedCode = paForm.value.projectCode.trim().toUpperCase();
  const trimmedName = paForm.value.projectName.trim();
  const selectedDivisions = Array.from(new Set(paForm.value.involvedFunctions.filter(Boolean)));

  if (!trimmedName || !paForm.value.projectManagerId || !paForm.value.escalationReviewerId) {
    paModalError.value = 'Nama proyek, Project Manager, dan Pengarah Proyek wajib diisi.';
    return;
  }
  if (paModalMode.value === 'create' && !trimmedCode) {
    paModalError.value = 'Kode proyek wajib diisi.';
    return;
  }
  if (selectedDivisions.length === 0) {
    paModalError.value = 'Minimal 1 divisi terlibat wajib dipilih.';
    return;
  }
  if (paForm.value.projectManagerId === paForm.value.escalationReviewerId) {
    paModalError.value = 'Project Manager dan Pengarah Proyek tidak boleh dijabat oleh orang yang sama.';
    return;
  }

  isPaSubmitting.value = true;
  try {
    if (paModalMode.value === 'edit' && editingPaId.value) {
      await apiClient(`/v1/admin/project-authorities/${editingPaId.value}`, {
        method: 'PATCH',
        body: JSON.stringify({
          projectName: trimmedName,
          projectManagerId: paForm.value.projectManagerId,
          escalationReviewerId: paForm.value.escalationReviewerId,
          involvedFunction: selectedDivisions[0],
          involvedFunctions: selectedDivisions,
          effectiveDate: paForm.value.effectiveDate,
          assignmentReason: paForm.value.assignmentReason.trim() || undefined,
        }),
      });
      isPaModalOpen.value = false;
      showToast('Perubahan data proyek berhasil disimpan!');
    } else {
      await apiClient('/v1/admin/project-authorities', {
        method: 'POST',
        body: JSON.stringify({
          projectCode: trimmedCode,
          projectName: trimmedName,
          projectManagerId: paForm.value.projectManagerId,
          escalationReviewerId: paForm.value.escalationReviewerId,
          involvedFunction: selectedDivisions[0],
          involvedFunctions: selectedDivisions,
          effectiveDate: paForm.value.effectiveDate,
        }),
      });
      isPaModalOpen.value = false;
      showToast('Proyek baru berhasil ditambahkan!');
    }
    await loadData();
  } catch (err: any) {
    paModalError.value = formatApiError(err, 'Gagal menyimpan data proyek.');
  } finally {
    isPaSubmitting.value = false;
  }
}

function openEndPaConfirm(pa: ProjectAuthorityRow) {
  endPaError.value = null;
  endPaTarget.value = pa;
}

function cancelEndPaConfirm() {
  if (isEndingPa.value) return;
  endPaError.value = null;
  endPaTarget.value = null;
}

async function confirmEndPa() {
  if (!endPaTarget.value) return;
  isEndingPa.value = true;
  endPaError.value = null;
  try {
    await apiClient(`/v1/admin/project-authorities/${endPaTarget.value.id}/end`, { method: 'PATCH' });
    endPaTarget.value = null;
    showToast('Kewenangan proyek berhasil ditutup.');
    await loadData();
  } catch (err: any) {
    endPaError.value = err.message || 'Gagal menutup kewenangan proyek.';
  } finally {
    isEndingPa.value = false;
  }
}

function showToast(msg: string, isError = false) {
  if (isError) {
    errorMessage.value = msg;
  } else {
    toastMessage.value = msg;
  }
}
</script>

<template>
  <div class="admin-layout">
    <TopBar breadcrumb="Administrasi / Struktur Organisasi" />

    <!-- Toast Notification -->
    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = null"
      @clear-error="errorMessage = null"
    />

    <main class="content-container">
      <div class="page-header">
        <div>
          <h2>Struktur Organisasi &amp; Kewenangan Proyek</h2>
          <p class="subtitle">
            Susun daftar divisi, bagan posisi dan jabatan, penugasan karyawan, serta penanggung jawab proyek perusahaan.
          </p>
        </div>
        <div class="header-actions">
          <button
            v-if="currentTab === 'assignments'"
            class="btn btn-primary"
            data-testid="btn-open-org-modal"
            @click="openOrgModal(null)"
          >
            <Plus :size="18" />
            <span>Atur Penugasan Baru</span>
          </button>
          <button
            v-else-if="currentTab === 'projects'"
            class="btn btn-primary"
            data-testid="btn-open-pa-modal"
            @click="openPaModal"
          >
            <Plus :size="18" />
            <span>Tetapkan Wewenang Proyek</span>
          </button>
        </div>
      </div>

      <!-- Panduan Ringkas Alur 3 Lapis (Dapat Ditutup) -->
      <div v-if="showGuideBanner" class="org-guide-banner" data-testid="org-guide-banner">
        <Info :size="16" class="guide-icon" />
        <p>
          <strong>Panduan singkat:</strong> pastikan unit perusahaan sudah sesuai di
          <strong>Daftar Divisi</strong>, susun susunan jabatan di <strong>Bagan &amp; Posisi</strong>
          (bisa dilakukan meski karyawan belum ada), lalu tempatkan orangnya di
          <strong>Penugasan Karyawan</strong>.
        </p>
        <button
          type="button"
          class="guide-dismiss"
          aria-label="Tutup panduan singkat"
          @click="showGuideBanner = false"
        >
          ×
        </button>
      </div>

      <!-- Tab Navigation (Urutan Final: Bagan & Posisi -> Penugasan Karyawan -> Daftar Divisi -> Kewenangan Proyek) -->
      <div class="tab-bar" role="tablist">
        <button
          :class="['tab-bar-btn', { active: currentTab === 'positions' }]"
          data-testid="tab-positions"
          @click="switchTab('positions')"
        >
          <GitBranch :size="16" />
          <span>Bagan &amp; Posisi</span>
        </button>
        <button
          :class="['tab-bar-btn', { active: currentTab === 'assignments' }]"
          data-testid="tab-assignments"
          @click="switchTab('assignments')"
        >
          <Building2 :size="16" />
          <span>Penugasan Karyawan</span>
        </button>
        <button
          :class="['tab-bar-btn', { active: currentTab === 'divisions' }]"
          data-testid="tab-divisions"
          @click="switchTab('divisions')"
        >
          <Layers :size="16" />
          <span>Daftar Divisi</span>
        </button>
        <button
          :class="['tab-bar-btn', { active: currentTab === 'projects' }]"
          data-testid="tab-projects"
          @click="switchTab('projects')"
        >
          <FolderGit2 :size="16" />
          <span>Kewenangan Proyek</span>
        </button>
      </div>

      <!-- Tab 1 (Bawaan): Bagan & Posisi -->
      <PositionStructureTab
        v-if="currentTab === 'positions'"
        ref="positionTabRef"
        @notify="showToast"
        @open-divisions-tab="switchTab('divisions')"
        @assign-position="openOrgModal($event)"
        @invite-position="handleInviteForPosition($event)"
        @changed="loadData"
      />

      <!-- Tab 2: Penugasan Karyawan -->
      <div v-else-if="currentTab === 'assignments'" class="table-card" data-testid="assignments-tab-content">
        <div v-if="orgAssignments.length > 0" class="table-toolbar">
          <div class="toolbar-search">
            <Search :size="15" class="search-icon" />
            <input
              id="orgSearchInput"
              v-model="orgSearchQuery"
              type="search"
              placeholder="Cari nama, email, jabatan, atau atasan..."
              aria-label="Cari penugasan karyawan"
            />
          </div>
          <div class="toolbar-selects">
            <select
              id="orgFunctionFilter"
              v-model="orgFunctionFilter"
              aria-label="Saring divisi"
            >
              <option value="ALL">Semua Divisi</option>
              <option v-for="fn in orgFunctionOptions" :key="fn" :value="fn">{{ formatDivisionLabel(fn) }}</option>
            </select>
            <select
              id="orgStatusFilter"
              v-model="orgStatusFilter"
              aria-label="Saring status penugasan"
            >
              <option value="ALL">Semua Status</option>
              <option value="ACTIVE">Aktif</option>
              <option value="HISTORY">Riwayat</option>
            </select>
          </div>
          <span class="toolbar-count">
            {{ filteredOrgAssignments.length }} dari {{ orgAssignments.length }} data
          </span>
        </div>

        <div v-if="isLoading" class="state-container">
          <p>Memuat data penugasan organisasi...</p>
        </div>
        <div v-else-if="orgAssignments.length === 0" class="state-container empty">
          <Layers :size="36" class="empty-icon" />
          <h3>Belum Ada Penugasan Aktif</h3>
          <p>Klik tombol "Atur Penugasan Baru" untuk memetakan karyawan ke struktur organisasi.</p>
        </div>
        <div v-else-if="filteredOrgAssignments.length === 0" class="state-container empty">
          <Layers :size="36" class="empty-icon" />
          <h3>Tidak Ada Penugasan yang Cocok</h3>
          <p>Ubah kata kunci pencarian atau saringan divisi dan status untuk melihat data lainnya.</p>
          <button v-if="hasOrgFilters" type="button" class="btn btn-secondary btn-reset-filter" @click="resetOrgFilters">
            Tampilkan Semua Penugasan
          </button>
        </div>
        <div v-else class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>KARYAWAN</th>
                <th>JABATAN &amp; PERAN</th>
                <th>DIVISI</th>
                <th>ATASAN LANGSUNG</th>
                <th>MASA BERLAKU</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="asg in filteredOrgAssignments" :key="asg.id">
                <td>
                  <strong class="user-name">{{ asg.user?.fullName || '-' }}</strong>
                  <span class="user-email-text mono-num">{{ asg.user?.email || '-' }}</span>
                  <div
                    v-if="isInternStatus(asg.employmentStatus) || asg.employmentStatus === 'CONTRACT' || asg.employmentStatus === 'PROBATION'"
                    class="user-status-badges"
                  >
                    <span v-if="isInternStatus(asg.employmentStatus)" class="badge-intern">Intern</span>
                    <span v-else-if="asg.employmentStatus === 'CONTRACT'" class="badge-contract">Kontrak</span>
                    <span v-else-if="asg.employmentStatus === 'PROBATION'" class="badge-probation">Masa Percobaan</span>
                  </div>
                </td>
                <td>
                  <span class="role-badge">{{ formatRoleLabel(asg.role) }}</span>
                  <span class="job-title-text">{{ asg.jobTitle }}</span>
                </td>
                <td>
                  <span class="func-pill">{{ formatDivisionLabel(asg.function) }}</span>
                </td>
                <td>
                  <template v-if="asg.directManager">
                    <span class="manager-name">{{ asg.directManager.fullName }}</span>
                    <span class="manager-email mono-num">{{ asg.directManager.email }}</span>
                  </template>
                  <span v-else class="text-muted">(Pucuk Pimpinan / Tidak Ada)</span>
                </td>
                <td>
                  <span class="date-text mono-num wp-datetime">
                    {{ formatDateWib(asg.effectiveDate) }}
                    s/d
                    {{ asg.endDate ? formatDateWib(asg.endDate) : 'Sekarang' }}
                  </span>
                </td>
                <td>
                  <span :class="['status-badge', isDateActiveWib(asg.endDate) ? 'active' : 'inactive']">
                    {{ isDateActiveWib(asg.endDate) ? 'Aktif' : 'Riwayat' }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Pagination Penugasan Karyawan (Perbaikan Audit #8) -->
        <div v-if="orgTotalPages > 1" class="pagination-bar" data-testid="assignments-pagination">
          <span class="pagination-info">
            Halaman {{ orgPage }} dari {{ orgTotalPages }} ({{ orgTotalRecords }} data)
          </span>
          <div class="pagination-actions">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="orgPage <= 1"
              @click="loadAssignmentsPage(orgPage - 1)"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="orgPage >= orgTotalPages"
              @click="loadAssignmentsPage(orgPage + 1)"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>

      <!-- Tab 3: Daftar Divisi -->
      <DivisionManagementTab
        v-else-if="currentTab === 'divisions'"
        @notify="showToast"
        @changed="loadData"
      />

      <!-- Tab 4: Kewenangan Proyek -->
      <div v-else class="table-card" data-testid="projects-tab-content">
        <div v-if="projectAuthorities.length > 0" class="table-toolbar">
          <div class="toolbar-search">
            <Search :size="15" class="search-icon" />
            <input
              id="paSearchInput"
              v-model="paSearchQuery"
              type="search"
              placeholder="Cari kode, nama proyek, Project Manager, atau divisi..."
              aria-label="Cari kewenangan proyek"
            />
          </div>
          <span class="toolbar-count">
            {{ filteredProjectAuthorities.length }} dari {{ projectAuthorities.length }} proyek
          </span>
        </div>

        <div v-if="isLoading" class="state-container">
          <p>Memuat kewenangan proyek...</p>
        </div>
        <div v-else-if="projectAuthorities.length === 0" class="state-container empty">
          <FolderGit2 :size="36" class="empty-icon" />
          <h3>Belum Ada Wewenang Proyek</h3>
          <p>Belum ada penunjukan Project Authority. Klik tombol untuk menambahkan proyek baru.</p>
        </div>
        <div v-else-if="filteredProjectAuthorities.length === 0" class="state-container empty">
          <FolderGit2 :size="36" class="empty-icon" />
          <h3>Tidak Ada Proyek yang Cocok</h3>
          <p>Ubah kata kunci pencarian untuk melihat daftar proyek lainnya.</p>
          <button type="button" class="btn btn-secondary btn-reset-filter" @click="paSearchQuery = ''">
            Tampilkan Semua Proyek
          </button>
        </div>
        <div v-else class="table-scroll">
          <table class="data-table project-authority-table">
            <thead>
              <tr>
                <th class="col-project">KODE &amp; NAMA PROYEK</th>
                <th class="col-person">PROJECT MANAGER</th>
                <th class="col-person">PENGARAH PROYEK</th>
                <th class="col-divisions">DIVISI TERLIBAT</th>
                <th class="col-period">MASA BERLAKU</th>
                <th class="col-actions">AKSI</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="pa in filteredProjectAuthorities" :key="pa.id">
                <td class="col-project">
                  <strong class="project-code mono-num">{{ pa.projectCode }}</strong>
                  <span class="project-name-text">{{ pa.projectName }}</span>
                </td>
                <td class="col-person">
                  <span class="pm-name">{{ pa.projectManager?.fullName || '-' }}</span>
                  <span class="pm-email mono-num">{{ pa.projectManager?.email || '-' }}</span>
                </td>
                <td class="col-person">
                  <span class="reviewer-name">{{ pa.escalationReviewer?.fullName || '-' }}</span>
                  <span class="reviewer-email mono-num">{{ pa.escalationReviewer?.email || '-' }}</span>
                </td>
                <td class="col-divisions">
                  <div class="func-pill-list">
                    <span v-for="div in getPaDivisions(pa)" :key="div" class="func-pill">
                      {{ formatDivisionLabel(div) }}
                    </span>
                  </div>
                </td>
                <td class="col-period">
                  <div class="date-stack mono-num" data-testid="pa-period-stack">
                    <span class="date-stack-start">{{ formatDateWib(pa.effectiveDate) }}</span>
                    <span class="date-stack-end">
                      <span class="date-stack-sep">s/d</span>
                      <span :class="{ 'date-stack-active': !pa.endDate }">
                        {{ pa.endDate ? formatDateWib(pa.endDate) : 'Aktif' }}
                      </span>
                    </span>
                  </div>
                </td>
                <td class="col-actions">
                  <div v-if="isProjectAuthorityActiveWib(pa.endDate)" class="action-btn-group">
                    <button
                      type="button"
                      class="btn-edit-pa"
                      data-testid="btn-edit-pa"
                      @click="openEditPaModal(pa)"
                    >
                      Ubah
                    </button>
                    <button
                      type="button"
                      class="btn-end-pa"
                      @click="openEndPaConfirm(pa)"
                    >
                      Tutup Wewenang
                    </button>
                  </div>
                  <span v-else class="pa-closed-badge" data-testid="pa-closed-badge">Ditutup</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </main>

    <!-- Modal Atur Penugasan Baru -->
    <div v-if="isOrgModalOpen" class="modal-backdrop" @click.self="isOrgModalOpen = false">
      <div class="modal-box" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>Atur Penugasan Organisasi Baru</h3>
          <button type="button" class="close-btn" aria-label="Tutup" @click="isOrgModalOpen = false"><X :size="20" /></button>
        </div>
        <form @submit.prevent="handleCreateOrgAssignment">
          <div v-if="orgModalError" class="alert-banner error">
            <AlertCircle :size="18" />
            <span>{{ orgModalError }}</span>
          </div>

          <div class="form-group">
            <label for="asg-position">Pilih dari Struktur Posisi (Opsional)</label>
            <select
              id="asg-position"
              v-model="orgForm.positionId"
              data-testid="select-asg-position"
              @change="handleOrgPositionSelect"
            >
              <option value="">-- Ketik Manual / Tanpa Tautan Posisi --</option>
              <option
                v-for="pos in positionsStore.activePositions"
                :key="pos.id"
                :value="pos.id"
              >
                {{ pos.title }} — {{ pos.divisionName }} ({{ pos.holderCount === 0 ? 'Belum Terisi' : `Terisi ${pos.holderCount}` }})
              </option>
            </select>
            <span v-if="loadingPositionDefaults" class="field-hint">
              Mengambil data posisi dan saran atasan langsung...
            </span>
            <span v-else-if="orgPositionDefaults" class="field-hint info-hint" data-testid="asg-position-notice">
              Divisi, Nama Jabatan, Peran, dan saran Atasan Langsung telah diisi otomatis dari posisi terpilih. Anda tetap dapat menyesuaikannya bila perlu.
              <strong>{{ orgPositionDefaults.resolutionNotice }}</strong>
            </span>
          </div>

          <div class="form-group">
            <label for="asg-user">Karyawan</label>
            <select id="asg-user" v-model="orgForm.userId" required>
              <option v-for="u in selectableAssigneeUsers" :key="u.id" :value="u.id">
                {{ u.fullName }}{{ u.status === 'INVITED' ? ' (Belum Aktivasi)' : '' }} ({{ u.email }})
              </option>
            </select>
          </div>

          <div class="form-group">
            <label for="asg-title">Nama Jabatan</label>
            <input id="asg-title" v-model="orgForm.jobTitle" type="text" placeholder="Contoh: Senior Fullstack Engineer" required />
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="asg-emp-status">Status Karyawan</label>
              <select
                id="asg-emp-status"
                v-model="orgForm.employmentStatus"
                @change="handleOrgEmploymentStatusChange"
                required
              >
                <option v-for="opt in EMPLOYMENT_STATUS_OPTIONS" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
              </select>
            </div>
            <div class="form-group">
              <label for="asg-role">Peran Jabatan</label>
              <select
                id="asg-role"
                v-model="orgForm.role"
                :disabled="orgForm.employmentStatus === 'INTERN'"
                required
              >
                <option value="EMPLOYEE">Karyawan</option>
                <option value="SUPERVISOR">Supervisor</option>
                <option value="HEAD">Kepala Divisi</option>
                <option value="PROJECT_MANAGER">Manajer Proyek</option>
                <option value="HRGA">HRGA</option>
                <option value="CEO_MANAGEMENT">Direktur / CEO</option>
              </select>
              <span v-if="orgForm.employmentStatus === 'INTERN'" class="field-hint">
                Karyawan Intern otomatis menggunakan peran Karyawan.
              </span>
            </div>
          </div>

          <div class="form-group">
            <label for="asg-func">Divisi</label>
            <select id="asg-func" v-model="orgForm.function" required>
              <option v-for="div in divisionOptions" :key="div.value" :value="div.value">
                {{ div.label }}
              </option>
            </select>
          </div>

          <div class="form-group">
            <label for="asg-mgr">Atasan Langsung</label>
            <select id="asg-mgr" v-model="orgForm.directManagerId">
              <option value="">-- Tanpa Atasan (Pucuk Pimpinan) --</option>
              <option
                v-for="u in prioritizedManagerOptions"
                :key="u.id"
                :value="u.id"
              >
                {{ u.fullName }}{{ orgPositionDefaults?.candidateManagerIds?.includes(u.id) ? ' — Pemegang posisi induk' : '' }}{{ u.status === 'INVITED' ? ' (Belum Aktivasi)' : '' }} ({{ u.email }})
              </option>
            </select>
          </div>

          <label
            v-if="orgPositionDefaults && orgPositionDefaults.reassignableSubordinatesCount > 0"
            class="reassign-subordinates-box"
            data-testid="checkbox-reassign-subordinates"
          >
            <input v-model="orgForm.reassignDirectChildSubordinates" type="checkbox" />
            <span>
              Ada <strong>{{ orgPositionDefaults.reassignableSubordinatesCount }} karyawan aktif</strong> pada posisi bawahan langsung yang saat ini melapor ke atasan lain. Sekalian arahkan atasan langsung mereka ke karyawan ini?
            </span>
          </label>

          <div class="form-row">
            <div class="form-group">
              <label for="asg-date">Tanggal Efektif Penugasan</label>
              <input id="asg-date" v-model="orgForm.effectiveDate" type="date" required />
              <span class="field-hint">Penetapan tanggal lampau tidak diizinkan oleh sistem.</span>
            </div>
            <div class="form-group">
              <label for="asg-end-date">
                {{ orgForm.employmentStatus === 'INTERN' ? 'Tanggal Selesai Magang *' : 'Tanggal Berakhir (Opsional)' }}
              </label>
              <input
                id="asg-end-date"
                v-model="orgForm.endDate"
                type="date"
                :min="orgForm.effectiveDate"
                :required="orgForm.employmentStatus === 'INTERN'"
              />
              <span class="field-hint">
                {{ orgForm.employmentStatus === 'INTERN' ? 'Wajib diisi untuk karyawan Intern.' : 'Kosongkan bila tidak ada batas akhir.' }}
              </span>
            </div>
          </div>

          <div class="form-group">
            <label for="asg-reason">Alasan Penugasan</label>
            <textarea id="asg-reason" v-model="orgForm.assignmentReason" rows="2" placeholder="Jelaskan alasan penugasan atau perubahan hierarki..." required></textarea>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" @click="isOrgModalOpen = false">Batal</button>
            <button type="submit" class="btn btn-primary" :disabled="isOrgSubmitting">
              {{ isOrgSubmitting ? 'Menyimpan...' : 'Simpan Penugasan' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal Tambah / Ubah Proyek & Penanggung Jawab -->
    <div v-if="isPaModalOpen" class="modal-backdrop" @click.self="isPaModalOpen = false">
      <div class="modal-box" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>{{ paModalMode === 'edit' ? 'Ubah Proyek &amp; Penanggung Jawab' : 'Tambah Proyek &amp; Penanggung Jawab' }}</h3>
          <button type="button" class="close-btn" aria-label="Tutup" @click="isPaModalOpen = false"><X :size="20" /></button>
        </div>
        <form @submit.prevent="handleSubmitPa">
          <div v-if="paModalError" class="alert-banner error">
            <AlertCircle :size="18" />
            <span>{{ paModalError }}</span>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="pa-name">Nama Proyek</label>
              <input
                id="pa-name"
                v-model="paForm.projectName"
                type="text"
                placeholder="Contoh: WorkPulse Dutamedia"
                required
                @input="handleProjectNameInput"
              />
            </div>
            <div class="form-group">
              <label for="pa-code">Kode Proyek</label>
              <input
                id="pa-code"
                v-model="paForm.projectCode"
                type="text"
                placeholder="Otomatis dari nama proyek"
                class="mono-num"
                :disabled="paModalMode === 'edit'"
                required
                @input="handleProjectCodeInput"
              />
              <span class="field-hint">
                {{
                  paModalMode === 'edit'
                    ? 'Kode proyek dikunci agar riwayat proyek tetap terhubung.'
                    : 'Terisi otomatis dari nama proyek, bisa diubah jika punya kode sendiri.'
                }}
              </span>
            </div>
          </div>

          <div class="form-group">
            <label for="pa-pm">Project Manager</label>
            <select id="pa-pm" v-model="paForm.projectManagerId" required>
              <option v-for="u in eligibleAuthorityUsers" :key="u.id" :value="u.id">
                {{ u.fullName }} ({{ u.email }})
              </option>
            </select>
          </div>

          <div class="form-group">
            <label for="pa-rev">Pengarah Proyek</label>
            <select id="pa-rev" v-model="paForm.escalationReviewerId" required>
              <option v-for="u in eligibleAuthorityUsers" :key="u.id" :value="u.id">
                {{ u.fullName }} ({{ u.email }})
              </option>
            </select>
            <span class="field-hint">
              Pihak yang menerima eskalasi kendala proyek jika Project Manager sedang cuti atau kendala melewati batas waktu.
            </span>
          </div>

          <div class="form-group">
            <label class="divisions-label">
              Divisi Terlibat
              <span class="divisions-count">({{ paForm.involvedFunctions.length }} dipilih)</span>
            </label>
            <div class="divisions-checkbox-grid" data-testid="pa-divisions-picker">
              <label
                v-for="div in divisionOptions"
                :key="div.value"
                class="division-check-item"
                :class="{ checked: paForm.involvedFunctions.includes(div.value) }"
              >
                <input
                  type="checkbox"
                  :value="div.value"
                  v-model="paForm.involvedFunctions"
                />
                <span>{{ div.label }}</span>
              </label>
            </div>
            <span class="field-hint">
              Pilih minimal 1 divisi yang terlibat dalam proyek ini (boleh lebih dari satu).
            </span>
          </div>

          <div class="form-group">
            <label for="pa-date">Tanggal Efektif</label>
            <input id="pa-date" v-model="paForm.effectiveDate" type="date" required />
          </div>

          <div v-if="paModalMode === 'edit'" class="form-group">
            <label for="pa-reason">Catatan / Alasan Perubahan (Opsional)</label>
            <textarea
              id="pa-reason"
              v-model="paForm.assignmentReason"
              rows="2"
              placeholder="Opsional — mis. Serah terima Project Manager atau penyesuaian divisi terlibat..."
            ></textarea>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" @click="isPaModalOpen = false">Batal</button>
            <button type="submit" class="btn btn-primary" :disabled="isPaSubmitting">
              {{
                isPaSubmitting
                  ? 'Menyimpan...'
                  : paModalMode === 'edit'
                    ? 'Simpan Perubahan'
                    : 'Simpan Proyek'
              }}
            </button>
          </div>
        </form>
      </div>
    </div>
    <!-- Modal Konfirmasi Tutup Kewenangan Proyek -->
    <div v-if="endPaTarget" class="modal-backdrop" @click.self="cancelEndPaConfirm">
      <div class="modal-box modal-confirm-box" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>Konfirmasi Tutup Wewenang Proyek</h3>
          <button type="button" class="close-btn" aria-label="Tutup" :disabled="isEndingPa" @click="cancelEndPaConfirm">
            <X :size="20" />
          </button>
        </div>
        <div v-if="endPaError" class="alert-banner error">
          <AlertCircle :size="18" />
          <span>{{ endPaError }}</span>
        </div>
        <p class="confirm-text">
          Apakah Anda yakin ingin menutup kewenangan proyek
          <strong>{{ endPaTarget.projectName }} ({{ endPaTarget.projectCode }})</strong>
          mulai hari ini?
        </p>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" :disabled="isEndingPa" @click="cancelEndPaConfirm">
            Batal
          </button>
          <button type="button" class="btn btn-danger" :disabled="isEndingPa" @click="confirmEndPa">
            {{ isEndingPa ? 'Menutup...' : 'Ya, Tutup Wewenang' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.admin-layout {
  min-height: 100vh;
  background: var(--color-canvas);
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
  width: 32px;
  height: 32px;
  background: var(--color-brand-tint);
  color: var(--color-brand-primary);
  border-radius: 8px;
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 14px;
}

.brand-name {
  font-size: 16px;
  font-weight: 800;
  color: var(--color-brand-primary);
}

.system-tag {
  font-size: 11px;
  background: var(--color-surface-subtle);
  color: var(--color-text-secondary);
  padding: 2px 8px;
  border-radius: 4px;
  font-weight: 600;
}

.nav-right {
  display: flex;
  gap: 16px;
}

.nav-link {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--color-brand-primary);
}

.content-container {
  max-width: 1180px;
  margin: 32px auto;
  padding: 0 20px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;
}

.header-actions {
  flex-shrink: 0;
}

.header-actions .btn {
  white-space: nowrap;
  flex-shrink: 0;
}

.page-header h2 {
  font-size: 22px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.subtitle {
  font-size: 13.5px;
  color: var(--color-text-secondary);
  margin-top: 4px;
}

.tab-bar {
  display: flex;
  gap: 8px;
  border-bottom: 1px solid var(--color-border-subtle);
  margin-bottom: 20px;
}

.tab-bar-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border: 0;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 13.5px;
  font-weight: 700;
  border-bottom: 2px solid transparent;
  cursor: pointer;
  transition: all 0.15s;
}

.tab-bar-btn.active {
  color: var(--color-brand-primary);
  border-bottom-color: var(--color-brand-primary);
}

.table-card {
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.data-table th {
  background: var(--color-surface-subtle);
  padding: 12px 18px;
  font-size: 11.5px;
  font-weight: 800;
  color: var(--color-text-secondary);
  letter-spacing: 0.05em;
  border-bottom: 1px solid var(--color-border-subtle);
}

.data-table td {
  padding: 14px 18px;
  border-bottom: 1px solid var(--color-border-subtle);
  font-size: 13px;
}

.user-name {
  display: block;
  font-size: 13.5px;
  color: var(--color-text-primary);
}

.user-email-text, .manager-email, .pm-email, .reviewer-email {
  font-size: 11.5px;
  color: var(--color-text-secondary);
  display: block;
}

.user-status-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.role-badge {
  display: inline-block;
  font-size: 11px;
  font-weight: 800;
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--color-surface-subtle);
  border: 1px solid var(--color-border-strong);
  color: var(--color-brand-primary);
  white-space: nowrap;
}

.job-title-text {
  display: block;
  font-size: 12px;
  color: var(--color-text-secondary);
  margin-top: 2px;
}

.func-pill {
  display: inline-block;
  font-size: 12px;
  font-weight: 600;
  background: var(--color-surface-subtle);
  padding: 3px 8px;
  border-radius: 6px;
  white-space: nowrap;
}

.manager-name, .pm-name, .reviewer-name {
  display: block;
  font-weight: 600;
}

.project-code {
  display: block;
  font-weight: 800;
  color: var(--color-brand-primary);
  white-space: nowrap;
}

.project-name-text {
  display: block;
  font-size: 12px;
  color: var(--color-text-secondary);
}

.date-text {
  font-size: 12px;
}

.date-stack {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 11.5px;
  line-height: 1.35;
  font-weight: 600;
  color: var(--color-text-primary);
  white-space: nowrap;
}

.date-stack-end {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.date-stack-sep {
  font-weight: 500;
  color: var(--color-text-secondary);
}

.date-stack-active {
  color: var(--color-brand-primary);
  font-weight: 700;
}

.status-badge {
  display: inline-block;
  font-size: 11px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 6px;
  white-space: nowrap;
}

.status-badge.active {
  background: var(--color-status-green-bg);
  color: var(--color-status-green-fg);
}

.status-badge.inactive {
  background: var(--color-surface-subtle);
  color: var(--color-text-secondary);
}

.func-pill-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.action-btn-group {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 5px;
}

.btn-edit-pa {
  font-size: 11.5px;
  font-weight: 600;
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid #0E7490;
  background: #ECFEFF;
  color: #155E75;
  cursor: pointer;
  white-space: nowrap;
  text-align: center;
}

.btn-edit-pa:hover {
  background: #CFFAFE;
}

.field-hint {
  display: block;
  margin-top: 4px;
  font-size: 11.5px;
  line-height: 1.4;
  color: var(--color-text-secondary);
}

.divisions-label {
  display: flex;
  align-items: center;
  gap: 6px;
}

.divisions-count {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--color-brand-primary);
}

.divisions-checkbox-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin-top: 4px;
  padding: 10px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  background: #FAFCFB;
  max-height: 170px;
  overflow-y: auto;
}

.division-check-item {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--color-text-primary);
  padding: 4px 6px;
  border-radius: 6px;
  cursor: pointer;
  margin-bottom: 0;
}

.division-check-item input[type="checkbox"] {
  width: auto;
  margin: 0;
  accent-color: var(--color-brand-primary);
}

.division-check-item.checked {
  background: #ECFDF5;
  color: #065F46;
  font-weight: 600;
}

.btn-end-pa {
  font-size: 12px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface);
  cursor: pointer;
  white-space: nowrap;
}

.btn-end-pa:hover {
  background: #FEE2E2;
  color: #991B1B;
}

.pa-closed-badge {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  background: #F1F5F9;
  color: #64748B;
  border: 1px solid #CBD5E1;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 18px;
  border-radius: var(--radius-sm);
  font-size: 13.5px;
  font-weight: 700;
  border: 0;
  cursor: pointer;
}

.btn-primary {
  background: var(--color-brand-primary);
  color: #FFFFFF;
}

.btn-primary:hover {
  background: var(--color-brand-hover);
}

.btn-secondary {
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  color: var(--color-text-primary);
}

.state-container {
  padding: 48px 24px;
  text-align: center;
  color: var(--color-text-secondary);
}

.empty-icon {
  margin: 0 auto 12px;
  color: var(--color-brand-primary);
}

.toast-popup {
  position: fixed;
  top: 20px;
  right: 20px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  border-radius: var(--radius-sm);
  font-size: 13.5px;
  font-weight: 600;
  z-index: 9999;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
}

.toast-popup.success {
  background: #00674D;
  color: #FFFFFF;
}

.toast-popup.error {
  background: #991B1B;
  color: #FFFFFF;
}

/* Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(14, 33, 27, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  overflow-y: auto;
  z-index: 1000;
}

.modal-box {
  width: min(100%, 540px);
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  padding: 28px;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.2);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.modal-header h3 {
  font-size: 18px;
  font-weight: 800;
}

.close-btn {
  background: transparent;
  border: 0;
  color: var(--color-text-secondary);
  cursor: pointer;
}

.form-group {
  margin-bottom: 14px;
}

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

label {
  display: block;
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 4px;
}

input, select, textarea {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  font-size: 13.5px;
}

.field-hint {
  display: block;
  font-size: 11px;
  color: var(--color-text-secondary);
  margin-top: 4px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}

.alert-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  line-height: 1.45;
  margin-bottom: 14px;
}

.alert-banner svg {
  flex-shrink: 0;
  margin-top: 2px;
}

.alert-banner.error {
  background: var(--color-status-red-bg);
  border: 1px solid var(--color-status-red-border);
  color: var(--color-status-red-fg);
}

.table-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--color-border-subtle);
  background: #FAFCFB;
  flex-wrap: wrap;
}

.toolbar-search {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1 1 240px;
  min-width: 0;
}

.search-icon {
  position: absolute;
  left: 10px;
  color: var(--color-text-secondary);
  pointer-events: none;
}

.toolbar-search input[type="search"] {
  padding-left: 32px;
}

.toolbar-selects {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}

.toolbar-selects select {
  width: auto;
  min-width: 150px;
}

.toolbar-count {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
  margin-left: auto;
}

.table-scroll {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.project-authority-table {
  width: 100%;
  min-width: 780px;
}

.project-authority-table th,
.project-authority-table td {
  padding: 12px 11px;
  vertical-align: top;
}

.project-authority-table .func-pill {
  font-size: 11.5px;
  padding: 2px 7px;
}

.project-authority-table .pm-email,
.project-authority-table .reviewer-email {
  font-size: 11px;
  overflow-wrap: anywhere;
}

.project-authority-table .btn-end-pa {
  font-size: 11.5px;
  padding: 5px 10px;
  text-align: center;
}

.col-project {
  min-width: 150px;
  max-width: 195px;
}

.col-person {
  min-width: 150px;
  max-width: 185px;
}

.col-divisions {
  min-width: 145px;
  max-width: 215px;
}

.col-period {
  width: 114px;
  white-space: nowrap;
}

.col-actions {
  width: 132px;
}

.btn-reset-filter {
  margin-top: 12px;
}

.modal-confirm-box {
  width: min(100%, 440px);
}

.confirm-text {
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--color-text-primary);
  margin: 0;
}

.btn-danger {
  background: #DC2626;
  color: #FFFFFF;
}

.btn-danger:hover {
  background: #B91C1C;
}

.btn-danger:disabled,
.btn-primary:disabled,
.btn-secondary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

@media (max-width: 768px) {
  .content-container {
    margin: 16px auto;
    padding: 0 12px 48px;
  }

  .page-header {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
  }

  .header-actions .btn {
    width: 100%;
    justify-content: center;
  }

  .tab-bar {
    flex-wrap: wrap;
  }

  .tab-bar-btn {
    flex: 1 1 auto;
    justify-content: center;
    padding: 10px 12px;
    font-size: 12.5px;
  }
}

@media (max-width: 640px) {
  .page-header h2 {
    font-size: 19px;
  }

  .table-toolbar {
    flex-direction: column;
    align-items: stretch;
    padding: 12px 14px;
    gap: 8px;
  }

  .toolbar-search,
  .toolbar-selects,
  .toolbar-selects select {
    width: 100%;
    max-width: 100%;
    min-width: 0;
  }

  .toolbar-search {
    flex: none;
  }

  .toolbar-count {
    margin-left: 0;
  }

  .form-row {
    grid-template-columns: 1fr;
    gap: 0;
  }

  .modal-box {
    padding: 18px;
  }

  .modal-footer {
    flex-direction: column-reverse;
    align-items: stretch;
  }

  .modal-footer .btn {
    width: 100%;
    justify-content: center;
  }

  .toast-popup {
    left: 12px;
    right: 12px;
    top: 64px;
  }
}

.org-guide-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  margin-bottom: 14px;
  border-radius: 10px;
  background: #F0FDF4;
  border: 1px solid #BBF7D0;
  color: #166534;
  font-size: 13px;
  line-height: 1.45;
}
.org-guide-banner p {
  margin: 0;
  flex: 1;
}
.guide-icon {
  flex-shrink: 0;
  color: #00674D;
}
.guide-dismiss {
  border: none;
  background: transparent;
  font-size: 18px;
  line-height: 1;
  color: #166534;
  cursor: pointer;
  padding: 2px 6px;
}
.pagination-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-top: 1px solid var(--color-border-subtle, #DCE7E2);
  flex-wrap: wrap;
}
.pagination-info {
  font-size: 12.5px;
  color: var(--color-text-secondary, #5C6E68);
}
.pagination-actions {
  display: flex;
  gap: 8px;
}
.info-hint {
  display: block;
  margin-top: 6px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #F0FDF4;
  border: 1px solid #BBF7D0;
  color: #166534 !important;
  line-height: 1.45;
}
.reassign-subordinates-box {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  margin-bottom: 14px;
  border-radius: 8px;
  background: #ECFDF5;
  border: 1px solid #A7F3D0;
  color: #065F46;
  font-size: 12.5px;
  line-height: 1.45;
  cursor: pointer;
}
</style>
