<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import TopBar from '../../components/TopBar.vue';
import ToastPopup from '../../components/ToastPopup.vue';
import { apiClient, ApiError } from '../../api/client';
import { useBlockerTaxonomy } from '../../composables/useBlockerTaxonomy';
import {
  Plus,
  Pencil,
  Power,
  UserCheck,
  UserMinus,
  Search,
  Tags,
  AlertTriangle,
  X,
  RefreshCw,
  ArrowUp,
  ArrowDown,
} from 'lucide-vue-next';

interface CategoryOwnerSummary {
  assignmentId: string;
  userId: string;
  fullName: string;
  email: string;
  assignmentReason: string;
  effectiveDate: string;
}

interface AdminCategoryItem {
  id: string;
  code: string;
  groupName: string;
  groupOrder: number;
  name: string;
  examples: string;
  defaultDivision: string | null;
  defaultDivisionLabel: string | null;
  sortOrder: number;
  isActive: boolean;
  isSystemDefault: boolean;
  ticketCount: number;
  activeOwner: CategoryOwnerSummary | null;
}

interface GroupMetaItem {
  groupName: string;
  groupOrder: number;
  count: number;
  isFallbackGroup: boolean;
}

interface AdminImpactItem {
  id: string;
  code: string;
  name: string;
  meaning: string;
  examples: string;
  sortOrder: number;
  isActive: boolean;
  isSystemDefault: boolean;
  ticketCount: number;
}

interface DivisionOption {
  value: string;
  label: string;
}

interface EligibleOwnerOption {
  id: string;
  fullName: string;
  email: string;
  jobTitle: string;
  function: string | null;
}

const { loadBlockerTaxonomy } = useBlockerTaxonomy();

const activeTab = ref<'categories' | 'impacts'>('categories');
const loading = ref(false);
const saving = ref(false);
const searchQuery = ref('');
const statusFilter = ref<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

const categories = ref<AdminCategoryItem[]>([]);
const impacts = ref<AdminImpactItem[]>([]);
const groupsMeta = ref<GroupMetaItem[]>([]);
const existingGroups = ref<string[]>([]);
const divisionOptions = ref<DivisionOption[]>([]);
const eligibleOwners = ref<EligibleOwnerOption[]>([]);
const reorderingGroups = ref(false);

const toastMessage = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

// Modal Kategori
const showCategoryModal = ref(false);
const editingCategory = ref<AdminCategoryItem | null>(null);
const CUSTOM_GROUP_OPTION = '__CUSTOM_GROUP__';
const catFormGroupMode = ref<string>('1. Teknis & Sistem');
const catFormCustomGroup = ref<string>('');

const catForm = ref({
  name: '',
  code: '',
  groupName: '',
  examples: '',
  defaultDivision: '',
  sortOrder: 100,
});

// Modal Dampak
const showImpactModal = ref(false);
const editingImpact = ref<AdminImpactItem | null>(null);
const impForm = ref({
  name: '',
  code: '',
  meaning: '',
  examples: '',
  sortOrder: 100,
});

// Modal Atur PIC Kategori
const showOwnerModal = ref(false);
const ownerTargetCategory = ref<AdminCategoryItem | null>(null);
const ownerForm = ref({
  ownerUserId: '',
  assignmentReason: '',
});

function showToast(msg: string, isErr = false) {
  if (isErr) {
    errorMessage.value = msg;
    toastMessage.value = null;
  } else {
    toastMessage.value = msg;
    errorMessage.value = null;
  }
}

const kpiStats = computed(() => ({
  activeCategories: categories.value.filter((c) => c.isActive).length,
  customCategories: categories.value.filter((c) => !c.isSystemDefault).length,
  activeImpacts: impacts.value.filter((i) => i.isActive).length,
  customImpacts: impacts.value.filter((i) => !i.isSystemDefault).length,
}));

const filteredCategories = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return categories.value.filter((c) => {
    if (statusFilter.value === 'ACTIVE' && !c.isActive) return false;
    if (statusFilter.value === 'INACTIVE' && c.isActive) return false;
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q) ||
      c.groupName.toLowerCase().includes(q) ||
      c.examples.toLowerCase().includes(q) ||
      (c.activeOwner?.fullName || '').toLowerCase().includes(q)
    );
  });
});

const groupedFilteredCategories = computed(() => {
  const groupOrderMap = new Map<string, number>();
  groupsMeta.value.forEach((g) => groupOrderMap.set(g.groupName, g.groupOrder));
  if (groupOrderMap.size === 0) {
    existingGroups.value.forEach((g, idx) => groupOrderMap.set(g, (idx + 1) * 10));
  }

  const map = new Map<string, AdminCategoryItem[]>();
  for (const cat of filteredCategories.value) {
    const key = cat.groupName || '5. Lainnya';
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(cat);
  }

  const orderedEntries = Array.from(map.entries()).sort(([a, itemsA], [b, itemsB]) => {
    const ordA = itemsA[0]?.groupOrder ?? groupOrderMap.get(a) ?? (a === '5. Lainnya' ? 999 : 100);
    const ordB = itemsB[0]?.groupOrder ?? groupOrderMap.get(b) ?? (b === '5. Lainnya' ? 999 : 100);
    if (ordA !== ordB) return ordA - ordB;
    return a.localeCompare(b);
  });

  let seq = 0;
  return orderedEntries.map(([groupName, items]) => {
    const gMeta = groupsMeta.value.find((g) => g.groupName === groupName);
    const isFallbackGroup =
      Boolean(gMeta?.isFallbackGroup) ||
      groupName === '5. Lainnya' ||
      items.some((i) => i.code === 'OTHER');
    return {
      groupName,
      groupOrder: items[0]?.groupOrder ?? gMeta?.groupOrder ?? 100,
      isFallbackGroup,
      items: [...items]
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
        .map((cat) => {
          seq += 1;
          return { ...cat, displayIndex: seq };
        }),
    };
  });
});

const isGroupReorderAllowed = computed(
  () => !searchQuery.value.trim() && statusFilter.value === 'ALL',
);

const filteredImpacts = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return impacts.value.filter((i) => {
    if (statusFilter.value === 'ACTIVE' && !i.isActive) return false;
    if (statusFilter.value === 'INACTIVE' && i.isActive) return false;
    if (!q) return true;
    return (
      i.name.toLowerCase().includes(q) ||
      i.code.toLowerCase().includes(q) ||
      i.meaning.toLowerCase().includes(q) ||
      i.examples.toLowerCase().includes(q)
    );
  });
});

async function loadData() {
  loading.value = true;
  try {
    const res = await apiClient<{
      categories: AdminCategoryItem[];
      impacts: AdminImpactItem[];
      groupsMeta?: GroupMetaItem[];
      existingGroups: string[];
      divisionOptions: DivisionOption[];
      eligibleOwners: EligibleOwnerOption[];
    }>('/admin/blocker-taxonomy');

    if (res.data) {
      categories.value = res.data.categories || [];
      impacts.value = res.data.impacts || [];
      groupsMeta.value = res.data.groupsMeta || [];
      existingGroups.value = res.data.existingGroups || [];
      divisionOptions.value = res.data.divisionOptions || [];
      eligibleOwners.value = res.data.eligibleOwners || [];
    }
  } catch (err: any) {
    showToast(err instanceof ApiError ? err.message : 'Gagal memuat master data Blocker.', true);
  } finally {
    loading.value = false;
  }
}

function computeNextCategorySortOrder(targetGroupName?: string): number {
  const gName = (targetGroupName || '').trim().toLowerCase();
  const regularOrders = categories.value
    .filter(
      (c) =>
        c.code !== 'OTHER' &&
        c.sortOrder < 900 &&
        (!gName || c.groupName.trim().toLowerCase() === gName),
    )
    .map((c) => c.sortOrder);
  const maxOrder = regularOrders.length > 0 ? Math.max(...regularOrders) : 0;
  return maxOrder + 10;
}

function computeNextImpactSortOrder(): number {
  const regularOrders = impacts.value
    .filter((i) => i.sortOrder < 900)
    .map((i) => i.sortOrder);
  const maxOrder = regularOrders.length > 0 ? Math.max(...regularOrders) : 0;
  return maxOrder + 10;
}

function openCreateCategoryModal() {
  editingCategory.value = null;
  const defaultGroup = existingGroups.value[0] || '1. Teknis & Sistem';
  catFormGroupMode.value = defaultGroup;
  catFormCustomGroup.value = '';
  catForm.value = {
    name: '',
    code: '',
    groupName: defaultGroup,
    examples: '',
    defaultDivision: '',
    sortOrder: computeNextCategorySortOrder(defaultGroup),
  };
  showCategoryModal.value = true;
}

function openEditCategoryModal(cat: AdminCategoryItem) {
  editingCategory.value = cat;
  if (existingGroups.value.includes(cat.groupName)) {
    catFormGroupMode.value = cat.groupName;
    catFormCustomGroup.value = '';
  } else {
    catFormGroupMode.value = CUSTOM_GROUP_OPTION;
    catFormCustomGroup.value = cat.groupName;
  }
  catForm.value = {
    name: cat.name,
    code: cat.code,
    groupName: cat.groupName,
    examples: cat.examples,
    defaultDivision: cat.defaultDivision || '',
    sortOrder: cat.sortOrder,
  };
  showCategoryModal.value = true;
}

function handleGroupModeChange() {
  if (catFormGroupMode.value === CUSTOM_GROUP_OPTION) {
    catForm.value.groupName = catFormCustomGroup.value.trim();
    if (!editingCategory.value) {
      catForm.value.sortOrder = 10;
    }
  } else {
    catForm.value.groupName = catFormGroupMode.value;
    if (!editingCategory.value) {
      catForm.value.sortOrder = computeNextCategorySortOrder(catFormGroupMode.value);
    }
  }
}

function canMoveGroupUp(groupIndex: number, group: { isFallbackGroup: boolean }): boolean {
  if (!isGroupReorderAllowed.value || group.isFallbackGroup) return false;
  return groupIndex > 0;
}

function canMoveGroupDown(
  groupIndex: number,
  group: { isFallbackGroup: boolean },
  allGroups: Array<{ isFallbackGroup: boolean }>,
): boolean {
  if (!isGroupReorderAllowed.value || group.isFallbackGroup) return false;
  const nextGroup = allGroups[groupIndex + 1];
  return Boolean(nextGroup && !nextGroup.isFallbackGroup);
}

async function moveGroupOrder(groupIndex: number, direction: -1 | 1) {
  const list = groupedFilteredCategories.value;
  const targetIdx = groupIndex + direction;
  if (targetIdx < 0 || targetIdx >= list.length) return;
  if (list[groupIndex].isFallbackGroup || list[targetIdx].isFallbackGroup) return;

  const nonFallback = list.filter((g) => !g.isFallbackGroup);
  const idxA = nonFallback.findIndex((g) => g.groupName === list[groupIndex].groupName);
  const idxB = nonFallback.findIndex((g) => g.groupName === list[targetIdx].groupName);
  if (idxA < 0 || idxB < 0) return;

  const reordered = [...nonFallback];
  const temp = reordered[idxA];
  reordered[idxA] = reordered[idxB];
  reordered[idxB] = temp;

  const payloadGroups = [
    ...reordered.map((g, i) => ({
      groupName: g.groupName,
      groupOrder: (i + 1) * 10,
    })),
    ...list
      .filter((g) => g.isFallbackGroup)
      .map((g) => ({
        groupName: g.groupName,
        groupOrder: 999,
      })),
  ];

  reorderingGroups.value = true;
  try {
    await apiClient('/admin/blocker-taxonomy/groups/reorder', {
      method: 'PATCH',
      body: JSON.stringify({ groups: payloadGroups }),
    });
    showToast(`Urutan kelompok "${list[groupIndex].groupName}" berhasil diperbarui.`);
    await Promise.all([loadData(), loadBlockerTaxonomy(true)]);
  } catch (err: any) {
    showToast(err instanceof ApiError ? err.message : 'Gagal mengubah urutan kelompok kategori.', true);
  } finally {
    reorderingGroups.value = false;
  }
}

async function saveCategory() {
  const resolvedGroupName =
    catFormGroupMode.value === CUSTOM_GROUP_OPTION
      ? catFormCustomGroup.value.trim()
      : catFormGroupMode.value.trim();
  catForm.value.groupName = resolvedGroupName;

  if (catForm.value.name.trim().length < 2) {
    showToast('Nama kategori wajib diisi minimal 2 karakter.', true);
    return;
  }
  if (catForm.value.groupName.trim().length < 2) {
    showToast('Nama kelompok kategori wajib dipilih atau diisi minimal 2 karakter.', true);
    return;
  }
  if (catForm.value.examples.trim().length < 5) {
    showToast('Contoh nyata kendala wajib diisi minimal 5 karakter.', true);
    return;
  }

  saving.value = true;
  try {
    if (editingCategory.value) {
      await apiClient(`/admin/blocker-taxonomy/categories/${editingCategory.value.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: catForm.value.name.trim(),
          groupName: catForm.value.groupName.trim(),
          examples: catForm.value.examples.trim(),
          defaultDivision: catForm.value.defaultDivision || null,
          sortOrder: Number(catForm.value.sortOrder) || 100,
        }),
      });
      showToast(`Kategori "${catForm.value.name.trim()}" berhasil diperbarui.`);
    } else {
      await apiClient('/admin/blocker-taxonomy/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: catForm.value.name.trim(),
          groupName: catForm.value.groupName.trim(),
          examples: catForm.value.examples.trim(),
          defaultDivision: catForm.value.defaultDivision || null,
          sortOrder: Number(catForm.value.sortOrder) || 10,
        }),
      });
      showToast(`Kategori baru "${catForm.value.name.trim()}" berhasil ditambahkan.`);
    }
    showCategoryModal.value = false;
    await Promise.all([loadData(), loadBlockerTaxonomy(true)]);
  } catch (err: any) {
    showToast(err instanceof ApiError ? err.message : 'Gagal menyimpan kategori.', true);
  } finally {
    saving.value = false;
  }
}

async function toggleCategoryActive(cat: AdminCategoryItem) {
  if (cat.code === 'OTHER' && cat.isActive) {
    showToast('Kategori cadangan "Kendala Lainnya (OTHER)" tidak dapat dinonaktifkan.', true);
    return;
  }
  try {
    await apiClient(`/admin/blocker-taxonomy/categories/${cat.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !cat.isActive }),
    });
    showToast(
      `Kategori "${cat.name}" berhasil ${cat.isActive ? 'dinonaktifkan' : 'diaktifkan kembali'}.`,
    );
    await Promise.all([loadData(), loadBlockerTaxonomy(true)]);
  } catch (err: any) {
    showToast(err instanceof ApiError ? err.message : 'Gagal mengubah status kategori.', true);
  }
}

function openCreateImpactModal() {
  editingImpact.value = null;
  impForm.value = {
    name: '',
    code: '',
    meaning: '',
    examples: '',
    sortOrder: computeNextImpactSortOrder(),
  };
  showImpactModal.value = true;
}

function openEditImpactModal(imp: AdminImpactItem) {
  editingImpact.value = imp;
  impForm.value = {
    name: imp.name,
    code: imp.code,
    meaning: imp.meaning,
    examples: imp.examples,
    sortOrder: imp.sortOrder,
  };
  showImpactModal.value = true;
}

async function saveImpact() {
  if (impForm.value.name.trim().length < 2) {
    showToast('Nama jenis dampak wajib diisi minimal 2 karakter.', true);
    return;
  }
  if (impForm.value.meaning.trim().length < 5) {
    showToast('Penjelasan arti dampak wajib diisi minimal 5 karakter.', true);
    return;
  }
  if (impForm.value.examples.trim().length < 5) {
    showToast('Contoh nyata dampak wajib diisi minimal 5 karakter.', true);
    return;
  }

  saving.value = true;
  try {
    if (editingImpact.value) {
      await apiClient(`/admin/blocker-taxonomy/impacts/${editingImpact.value.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: impForm.value.name.trim(),
          meaning: impForm.value.meaning.trim(),
          examples: impForm.value.examples.trim(),
          sortOrder: Number(impForm.value.sortOrder) || 100,
        }),
      });
      showToast(`Dampak "${impForm.value.name.trim()}" berhasil diperbarui.`);
    } else {
      await apiClient('/admin/blocker-taxonomy/impacts', {
        method: 'POST',
        body: JSON.stringify({
          name: impForm.value.name.trim(),
          meaning: impForm.value.meaning.trim(),
          examples: impForm.value.examples.trim(),
          sortOrder: Number(impForm.value.sortOrder) || 100,
        }),
      });
      showToast(`Dampak baru "${impForm.value.name.trim()}" berhasil ditambahkan.`);
    }
    showImpactModal.value = false;
    await Promise.all([loadData(), loadBlockerTaxonomy(true)]);
  } catch (err: any) {
    showToast(err instanceof ApiError ? err.message : 'Gagal menyimpan jenis dampak.', true);
  } finally {
    saving.value = false;
  }
}

async function toggleImpactActive(imp: AdminImpactItem) {
  try {
    await apiClient(`/admin/blocker-taxonomy/impacts/${imp.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !imp.isActive }),
    });
    showToast(
      `Dampak "${imp.name}" berhasil ${imp.isActive ? 'dinonaktifkan' : 'diaktifkan kembali'}.`,
    );
    await Promise.all([loadData(), loadBlockerTaxonomy(true)]);
  } catch (err: any) {
    showToast(err instanceof ApiError ? err.message : 'Gagal mengubah status dampak.', true);
  }
}

function openOwnerModal(cat: AdminCategoryItem) {
  ownerTargetCategory.value = cat;
  ownerForm.value = {
    ownerUserId: cat.activeOwner?.userId || '',
    assignmentReason:
      cat.activeOwner?.assignmentReason ||
      `Ditunjuk sebagai penanggung jawab resmi untuk kategori ${cat.name}`,
  };
  showOwnerModal.value = true;
}

async function saveCategoryOwner() {
  if (!ownerTargetCategory.value) return;
  if (!ownerForm.value.ownerUserId) {
    showToast('Pilih karyawan yang akan ditunjuk sebagai penanggung jawab kategori.', true);
    return;
  }
  if (ownerForm.value.assignmentReason.trim().length < 5) {
    showToast('Alasan penunjukan wajib diisi minimal 5 karakter.', true);
    return;
  }

  saving.value = true;
  try {
    await apiClient(
      `/admin/blocker-taxonomy/categories/${ownerTargetCategory.value.code}/owner`,
      {
        method: 'POST',
        body: JSON.stringify({
          ownerUserId: ownerForm.value.ownerUserId,
          assignmentReason: ownerForm.value.assignmentReason.trim(),
        }),
      },
    );
    showToast(`Penanggung jawab kategori "${ownerTargetCategory.value.name}" berhasil ditetapkan.`);
    showOwnerModal.value = false;
    await loadData();
  } catch (err: any) {
    showToast(err instanceof ApiError ? err.message : 'Gagal menetapkan penanggung jawab kategori.', true);
  } finally {
    saving.value = false;
  }
}

async function revokeOwner(cat: AdminCategoryItem) {
  if (!cat.activeOwner) return;
  try {
    await apiClient(
      `/admin/blocker-taxonomy/category-owners/${cat.activeOwner.assignmentId}`,
      { method: 'DELETE' },
    );
    showToast(`Penanggung jawab kategori "${cat.name}" berhasil dicabut.`);
    await loadData();
  } catch (err: any) {
    showToast(err instanceof ApiError ? err.message : 'Gagal mencabut penanggung jawab kategori.', true);
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="taxonomy-admin-page">
    <TopBar breadcrumb="Administration / Kategori & Dampak Blocker" />

    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = null"
      @clear-error="errorMessage = null"
    />

    <div class="page-content">
      <div v-if="errorMessage && !loading" class="inline-error-banner" role="alert">
        <AlertTriangle :size="16" />
        <span>{{ errorMessage }}</span>
      </div>
      <div class="page-header">
        <div>
          <span class="kicker">MASTER DATA DINAMIS</span>
          <h1>Kelola Kategori &amp; Dampak Kendala (Blocker)</h1>
          <p class="subtitle">
            Tambah, ubah, atau nonaktifkan pilihan kategori kendala, dampak, divisi tujuan, serta Penanggung Jawab Kategori tanpa mengubah tiket historis.
          </p>
        </div>
        <div class="header-actions">
          <button type="button" class="btn btn-secondary" :disabled="loading" @click="loadData">
            <RefreshCw :size="15" /> Segarkan
          </button>
          <button
            v-if="activeTab === 'categories'"
            type="button"
            class="btn btn-primary"
            data-testid="btn-add-category"
            @click="openCreateCategoryModal"
          >
            <Plus :size="16" /> Tambah Kategori
          </button>
          <button
            v-else
            type="button"
            class="btn btn-primary"
            data-testid="btn-add-impact"
            @click="openCreateImpactModal"
          >
            <Plus :size="16" /> Tambah Dampak
          </button>
        </div>
      </div>

      <!-- KPI Strip -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">Kategori Aktif</span>
          <strong class="kpi-val">{{ kpiStats.activeCategories }}</strong>
          <span class="kpi-sub">Tampil pada formulir lapor kendala</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Kategori Kustom</span>
          <strong class="kpi-val">{{ kpiStats.customCategories }}</strong>
          <span class="kpi-sub">Ditambahkan oleh Admin/HRGA</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Dampak Aktif</span>
          <strong class="kpi-val">{{ kpiStats.activeImpacts }}</strong>
          <span class="kpi-sub">Pilihan checkbox dampak (1–3)</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Dampak Kustom</span>
          <strong class="kpi-val">{{ kpiStats.customImpacts }}</strong>
          <span class="kpi-sub">Disesuaikan dengan kebutuhan tim</span>
        </div>
      </div>

      <!-- Tab & Filter Toolbar -->
      <div class="toolbar-panel">
        <div class="tab-bar">
          <button
            type="button"
            class="tab-btn"
            :class="{ active: activeTab === 'categories' }"
            data-testid="tab-categories"
            @click="activeTab = 'categories'"
          >
            <Tags :size="15" /> Kategori Kendala ({{ categories.length }})
          </button>
          <button
            type="button"
            class="tab-btn"
            :class="{ active: activeTab === 'impacts' }"
            data-testid="tab-impacts"
            @click="activeTab = 'impacts'"
          >
            <AlertTriangle :size="15" /> Dampak Kendala ({{ impacts.length }})
          </button>
        </div>

        <div class="filter-controls">
          <span v-if="activeTab === 'categories'" class="sort-order-hint">
            Urutan: Kelompok dulu → Kategori di dalam kelompok
          </span>
          <div class="search-wrap">
            <Search :size="15" class="search-icon" />
            <input
              v-model="searchQuery"
              type="text"
              class="search-input"
              placeholder="Cari nama, contoh, kelompok, atau PIC..."
            />
          </div>
          <select v-model="statusFilter" class="filter-select">
            <option value="ALL">Semua Status</option>
            <option value="ACTIVE">Hanya Aktif</option>
            <option value="INACTIVE">Hanya Nonaktif</option>
          </select>
        </div>
      </div>

      <!-- Tab 1: Kategori Kendala -->
      <section v-if="activeTab === 'categories'" class="list-panel">
        <div v-if="loading" class="empty-box">Memuat daftar kategori kendala...</div>
        <div v-else-if="filteredCategories.length === 0" class="empty-box">
          Tidak ada kategori kendala yang cocok dengan filter pencarian.
        </div>
        <div v-else class="category-groups-stack">
          <div
            v-for="(group, gIdx) in groupedFilteredCategories"
            :key="group.groupName"
            class="category-group-section"
          >
            <div class="category-group-head">
              <div class="category-group-title-wrap">
                <span class="group-seq-badge">Kelompok #{{ gIdx + 1 }}</span>
                <h2 class="category-group-title">{{ group.groupName }}</h2>
              </div>
              <div class="category-group-actions">
                <div v-if="!group.isFallbackGroup" class="group-order-btns">
                  <button
                    type="button"
                    class="btn-group-move"
                    :disabled="reorderingGroups || !canMoveGroupUp(gIdx, group)"
                    title="Naikkan urutan kelompok"
                    :data-testid="`btn-move-group-up-${gIdx}`"
                    @click="moveGroupOrder(gIdx, -1)"
                  >
                    <ArrowUp :size="13" /> Naik
                  </button>
                  <button
                    type="button"
                    class="btn-group-move"
                    :disabled="reorderingGroups || !canMoveGroupDown(gIdx, group, groupedFilteredCategories)"
                    title="Turunkan urutan kelompok"
                    :data-testid="`btn-move-group-down-${gIdx}`"
                    @click="moveGroupOrder(gIdx, 1)"
                  >
                    <ArrowDown :size="13" /> Turun
                  </button>
                </div>
                <span v-else class="group-pinned-note">Posisi akhir baku</span>
                <span class="category-group-count">{{ group.items.length }} kategori</span>
              </div>
            </div>
            <div class="card-list">
              <article
                v-for="cat in group.items"
                :key="cat.id"
                class="master-card"
                :class="{ 'is-inactive': !cat.isActive }"
              >
                <div class="mc-top">
                  <div class="mc-title-group">
                    <span class="seq-pill">#{{ cat.displayIndex }}</span>
                    <h3>{{ cat.name }}</h3>
                    <code class="code-pill">{{ cat.code }}</code>
                    <span class="status-pill" :class="cat.isActive ? 'st-active' : 'st-inactive'">
                      {{ cat.isActive ? 'Aktif' : 'Nonaktif' }}
                    </span>
                    <span v-if="!cat.isSystemDefault" class="custom-pill">Kustom</span>
                  </div>
                  <div class="mc-actions">
                    <button
                      type="button"
                      class="btn-sm btn-outline"
                      @click="openOwnerModal(cat)"
                    >
                      <UserCheck :size="14" /> {{ cat.activeOwner ? 'Ganti PIC' : 'Atur PIC' }}
                    </button>
                    <button
                      v-if="cat.activeOwner"
                      type="button"
                      class="btn-sm btn-outline-danger"
                      title="Cabut PIC Kategori"
                      @click="revokeOwner(cat)"
                    >
                      <UserMinus :size="14" />
                    </button>
                    <button
                      type="button"
                      class="btn-sm btn-outline"
                      @click="openEditCategoryModal(cat)"
                    >
                      <Pencil :size="14" /> Edit
                    </button>
                    <button
                      type="button"
                      class="btn-sm"
                      :class="cat.isActive ? 'btn-outline-warn' : 'btn-outline-ok'"
                      :disabled="cat.code === 'OTHER' && cat.isActive"
                      @click="toggleCategoryActive(cat)"
                    >
                      <Power :size="14" /> {{ cat.isActive ? 'Nonaktifkan' : 'Aktifkan' }}
                    </button>
                  </div>
                </div>

                <p class="mc-desc"><strong>Contoh nyata:</strong> {{ cat.examples }}</p>

                <div class="mc-meta-row">
                  <span>
                    <strong>Divisi Cadangan:</strong>
                    {{ cat.defaultDivisionLabel || 'Mengikuti Atasan Langsung Pelapor' }}
                  </span>
                  <span>
                    <strong>PIC Kategori:</strong>
                    <template v-if="cat.activeOwner">
                      {{ cat.activeOwner.fullName }} ({{ cat.activeOwner.email }})
                    </template>
                    <template v-else>Belum ditetapkan</template>
                  </span>
                  <span><strong>Urutan di Kelompok:</strong> {{ cat.sortOrder }}</span>
                  <span><strong>Dipakai di Tiket:</strong> {{ cat.ticketCount }} tiket</span>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>

      <!-- Tab 2: Dampak Kendala -->
      <section v-else class="list-panel">
        <div v-if="loading" class="empty-box">Memuat daftar dampak kendala...</div>
        <div v-else-if="filteredImpacts.length === 0" class="empty-box">
          Tidak ada jenis dampak yang cocok dengan filter pencarian.
        </div>
        <div v-else class="card-list">
          <article
            v-for="(imp, idx) in filteredImpacts"
            :key="imp.id"
            class="master-card"
            :class="{ 'is-inactive': !imp.isActive }"
          >
            <div class="mc-top">
              <div class="mc-title-group">
                <span class="seq-pill">#{{ idx + 1 }}</span>
                <h3>{{ imp.name }}</h3>
                <code class="code-pill">{{ imp.code }}</code>
                <span class="status-pill" :class="imp.isActive ? 'st-active' : 'st-inactive'">
                  {{ imp.isActive ? 'Aktif' : 'Nonaktif' }}
                </span>
                <span v-if="!imp.isSystemDefault" class="custom-pill">Kustom</span>
              </div>
              <div class="mc-actions">
                <button
                  type="button"
                  class="btn-sm btn-outline"
                  @click="openEditImpactModal(imp)"
                >
                  <Pencil :size="14" /> Edit
                </button>
                <button
                  type="button"
                  class="btn-sm"
                  :class="imp.isActive ? 'btn-outline-warn' : 'btn-outline-ok'"
                  @click="toggleImpactActive(imp)"
                >
                  <Power :size="14" /> {{ imp.isActive ? 'Nonaktifkan' : 'Aktifkan' }}
                </button>
              </div>
            </div>

            <p class="mc-desc"><strong>Arti:</strong> {{ imp.meaning }}</p>
            <p class="mc-desc"><strong>Contoh sehari-hari:</strong> {{ imp.examples }}</p>

            <div class="mc-meta-row">
              <span><strong>Urutan Tampil:</strong> {{ imp.sortOrder }}</span>
              <span><strong>Dipakai di Tiket:</strong> {{ imp.ticketCount }} tiket</span>
            </div>
          </article>
        </div>
      </section>
    </div>

    <!-- Modal Tambah / Edit Kategori -->
    <div v-if="showCategoryModal" class="modal-backdrop" @click.self="showCategoryModal = false">
      <div class="modal-card">
        <div class="modal-head">
          <h2>{{ editingCategory ? 'Ubah Kategori Kendala' : 'Tambah Kategori Kendala Baru' }}</h2>
          <button type="button" class="icon-close" @click="showCategoryModal = false">
            <X :size="18" />
          </button>
        </div>
        <form class="modal-body" @submit.prevent="saveCategory">
          <div class="form-field">
            <label>Nama Kategori *</label>
            <input v-model="catForm.name" type="text" required placeholder="Misal: Logistik & Pengiriman" />
          </div>

          <div class="form-field">
            <label for="cat-group-select">Kelompok Kategori *</label>
            <select
              id="cat-group-select"
              v-model="catFormGroupMode"
              data-testid="cat-group-select"
              required
              @change="handleGroupModeChange"
            >
              <option v-for="g in existingGroups" :key="g" :value="g">{{ g }}</option>
              <option :value="CUSTOM_GROUP_OPTION">+ Buat Kelompok Baru...</option>
            </select>
            <input
              v-if="catFormGroupMode === CUSTOM_GROUP_OPTION"
              v-model="catFormCustomGroup"
              type="text"
              data-testid="cat-group-custom-input"
              required
              placeholder="Ketik nama kelompok baru (mis. 6. Operasional Lapangan)"
              style="margin-top: 8px;"
            />
          </div>

          <div class="form-field">
            <label>Contoh Nyata Lintas Divisi *</label>
            <textarea
              v-model="catForm.examples"
              rows="3"
              required
              placeholder="Tuliskan contoh kendala nyata agar karyawan mudah memilih kategori ini..."
            ></textarea>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label>Divisi Tujuan Cadangan (Opsional)</label>
              <select v-model="catForm.defaultDivision">
                <option value="">Ikuti Atasan Langsung Pelapor</option>
                <option v-for="d in divisionOptions" :key="d.value" :value="d.value">
                  {{ d.label }}
                </option>
              </select>
            </div>

            <div class="form-field">
              <label>Urutan di Dalam Kelompok</label>
              <input v-model.number="catForm.sortOrder" type="number" min="1" max="9999" />
            </div>
          </div>

          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" @click="showCategoryModal = false">
              Batal
            </button>
            <button type="submit" class="btn btn-primary" :disabled="saving">
              {{ saving ? 'Menyimpan...' : editingCategory ? 'Simpan Perubahan' : 'Tambah Kategori' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal Tambah / Edit Dampak -->
    <div v-if="showImpactModal" class="modal-backdrop" @click.self="showImpactModal = false">
      <div class="modal-card">
        <div class="modal-head">
          <h2>{{ editingImpact ? 'Ubah Jenis Dampak' : 'Tambah Jenis Dampak Baru' }}</h2>
          <button type="button" class="icon-close" @click="showImpactModal = false">
            <X :size="18" />
          </button>
        </div>
        <form class="modal-body" @submit.prevent="saveImpact">
          <div class="form-field">
            <label>Nama Jenis Dampak *</label>
            <input v-model="impForm.name" type="text" required placeholder="Misal: Reputasi & Media Sosial" />
          </div>

          <div class="form-field">
            <label>Artinya Apa? (Bahasa Sehari-hari) *</label>
            <textarea
              v-model="impForm.meaning"
              rows="2"
              required
              placeholder="Jelaskan arti dampak ini secara sederhana..."
            ></textarea>
          </div>

          <div class="form-field">
            <label>Contoh Nyata Sehari-hari *</label>
            <textarea
              v-model="impForm.examples"
              rows="2"
              required
              placeholder="Tuliskan contoh kejadian nyata dari dampak ini..."
            ></textarea>
          </div>

          <div class="form-field">
            <label>Urutan Tampil</label>
            <input v-model.number="impForm.sortOrder" type="number" min="1" max="9999" />
          </div>

          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" @click="showImpactModal = false">
              Batal
            </button>
            <button type="submit" class="btn btn-primary" :disabled="saving">
              {{ saving ? 'Menyimpan...' : editingImpact ? 'Simpan Perubahan' : 'Tambah Dampak' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal Atur Penanggung Jawab Kategori -->
    <div v-if="showOwnerModal && ownerTargetCategory" class="modal-backdrop" @click.self="showOwnerModal = false">
      <div class="modal-card">
        <div class="modal-head">
          <h2>Atur PIC Kategori: {{ ownerTargetCategory.name }}</h2>
          <button type="button" class="icon-close" @click="showOwnerModal = false">
            <X :size="18" />
          </button>
        </div>
        <form class="modal-body" @submit.prevent="saveCategoryOwner">
          <div class="form-field">
            <label>Pilih Penanggung Jawab Kategori (Karyawan Aktif Non-Magang) *</label>
            <select v-model="ownerForm.ownerUserId" required>
              <option value="">-- Pilih Karyawan --</option>
              <option v-for="u in eligibleOwners" :key="u.id" :value="u.id">
                {{ u.fullName }} — {{ u.jobTitle }} ({{ u.email }})
              </option>
            </select>
          </div>

          <div class="form-field">
            <label>Alasan Penunjukan Resmi *</label>
            <textarea
              v-model="ownerForm.assignmentReason"
              rows="3"
              required
              placeholder="Jelaskan mandat resmi penanggung jawab kategori ini..."
            ></textarea>
          </div>

          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" @click="showOwnerModal = false">
              Batal
            </button>
            <button type="submit" class="btn btn-primary" :disabled="saving">
              {{ saving ? 'Menyimpan...' : 'Tetapkan PIC Kategori' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.taxonomy-admin-page {
  min-height: 100vh;
  background: var(--color-canvas, #F7FAF9);
}

.page-content {
  max-width: 1200px;
  margin: 0 auto;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.inline-error-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #b91c1c;
  border-radius: 10px;
  padding: 10px 14px;
  font-size: 0.86rem;
  font-weight: 500;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.kicker {
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--color-brand-primary, #00674D);
}

.page-header h1 {
  margin: 4px 0 6px;
  font-size: 1.5rem;
  color: #0f172a;
}

.subtitle {
  margin: 0;
  color: #475569;
  font-size: 0.9rem;
  max-width: 720px;
}

.header-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 900px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.kpi-card {
  background: var(--color-surface, #ffffff);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.kpi-label {
  font-size: 0.78rem;
  color: #64748b;
  font-weight: 600;
}

.kpi-val {
  font-size: 1.6rem;
  color: #0f172a;
}

.kpi-sub {
  font-size: 0.75rem;
  color: #64748b;
}

.toolbar-panel {
  background: var(--color-surface, #ffffff);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  padding: 12px 16px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.tab-bar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  color: #475569;
  font-weight: 600;
  font-size: 0.85rem;
  cursor: pointer;
}

.tab-btn.active {
  background: var(--color-brand-primary, #00674D);
  border-color: var(--color-brand-primary, #00674D);
  color: #ffffff;
}

.filter-controls {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}

.search-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 10px;
  color: #94a3b8;
}

.search-input {
  padding: 8px 12px 8px 32px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-size: 0.85rem;
  min-width: 240px;
}

.filter-select {
  padding: 8px 12px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-size: 0.85rem;
  background: #ffffff;
}

.category-groups-stack {
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.category-group-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.category-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 6px 2px 6px 10px;
  border-left: 3px solid var(--color-brand-primary, #00674D);
}

.category-group-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.group-seq-badge {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--color-brand-primary, #00674D);
  background: var(--color-surface, #ffffff);
  border: 1px solid var(--color-border-strong, #A9C7BC);
  padding: 2px 8px;
  border-radius: 6px;
}

.category-group-title {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--color-text-primary, #0E211B);
}

.category-group-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.group-order-btns {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.btn-group-move {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  background: var(--color-surface, #ffffff);
  color: var(--color-text-primary, #0E211B);
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-group-move:hover:not(:disabled) {
  background: var(--color-brand-tint, #E6F4EE);
  border-color: var(--color-brand-primary, #00674D);
  color: var(--color-brand-primary, #00674D);
}

.btn-group-move:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.group-pinned-note {
  font-size: 0.72rem;
  color: var(--color-text-secondary, #5C6E68);
  font-style: italic;
}

.sort-order-hint {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--color-brand-primary, #00674D);
  background: var(--color-brand-tint, #E6F4EE);
  padding: 5px 10px;
  border-radius: 999px;
}

.category-group-count {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--color-brand-primary, #00674D);
  background: var(--color-brand-tint, #E6F4EE);
  padding: 2px 9px;
  border-radius: 999px;
}

.seq-pill {
  font-size: 0.75rem;
  font-weight: 700;
  background: var(--color-brand-tint, #E6F4EE);
  color: var(--color-brand-primary, #00674D);
  padding: 2px 8px;
  border-radius: 999px;
  font-variant-numeric: tabular-nums;
}

.card-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.master-card {
  background: var(--color-surface, #ffffff);
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.master-card.is-inactive {
  opacity: 0.72;
  background: var(--color-surface-subtle, #EFF5F2);
}

.mc-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}

.mc-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.mc-title-group h3 {
  margin: 0;
  font-size: 1rem;
  color: #0f172a;
}

.group-pill {
  font-size: 0.72rem;
  font-weight: 700;
  background: var(--color-brand-tint, #E6F4EE);
  color: var(--color-brand-primary, #00674D);
  padding: 2px 8px;
  border-radius: 999px;
}

.code-pill {
  font-size: 0.72rem;
  background: #f1f5f9;
  color: #334155;
  padding: 2px 6px;
  border-radius: 5px;
}

.status-pill {
  font-size: 0.72rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
}

.st-active {
  background: #dcfce7;
  color: #166534;
}

.st-inactive {
  background: #fee2e2;
  color: #991b1b;
}

.custom-pill {
  font-size: 0.7rem;
  font-weight: 700;
  background: #dbeafe;
  color: #1e40af;
  padding: 2px 7px;
  border-radius: 999px;
}

.mc-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.mc-desc {
  margin: 0;
  font-size: 0.85rem;
  color: #334155;
  line-height: 1.45;
}

.mc-meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 0.78rem;
  color: #475569;
  padding-top: 6px;
  border-top: 1px dashed #e2e8f0;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 15px;
  border-radius: 8px;
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
}

.btn-primary {
  background: var(--color-brand-primary, #00674D);
  color: #ffffff;
}

.btn-primary:hover:not(:disabled) {
  background: var(--color-brand-hover, #00523E);
}

.btn-secondary {
  background: #ffffff;
  color: #334155;
  border-color: #cbd5e1;
}

.btn-sm {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 7px;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  background: #ffffff;
}

.btn-outline {
  border: 1px solid #cbd5e1;
  color: #334155;
}

.btn-outline:hover {
  background: #f1f5f9;
}

.btn-outline-warn {
  border: 1px solid #f59e0b;
  color: #b45309;
}

.btn-outline-ok {
  border: 1px solid var(--color-brand-primary, #00674D);
  color: var(--color-brand-primary, #00674D);
}

.btn-outline-danger {
  border: 1px solid #fecaca;
  color: #dc2626;
}

.btn-sm:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.empty-box {
  background: #ffffff;
  border: 1px dashed #cbd5e1;
  border-radius: 12px;
  padding: 36px;
  text-align: center;
  color: #64748b;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1100;
  padding: 16px;
}

.modal-card {
  background: #ffffff;
  border-radius: 14px;
  width: 100%;
  max-width: 560px;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.2);
}

.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid #e2e8f0;
}

.modal-head h2 {
  margin: 0;
  font-size: 1.05rem;
}

.icon-close {
  border: none;
  background: transparent;
  cursor: pointer;
  color: #64748b;
}

.modal-body {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.form-field label {
  font-size: 0.8rem;
  font-weight: 600;
  color: #334155;
}

.form-field input,
.form-field textarea,
.form-field select {
  padding: 8px 11px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-size: 0.86rem;
  font-family: inherit;
}

.form-row-2 {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 12px;
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 8px;
  border-top: 1px solid #e2e8f0;
}
</style>
