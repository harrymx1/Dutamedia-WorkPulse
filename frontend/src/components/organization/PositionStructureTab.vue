<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import {
  usePositionsStore,
  type OrganizationPositionItem,
} from '../../stores/positions';
import { useDivisionsStore } from '../../stores/divisions';
import PositionTreeNodeRow from './PositionTreeNodeRow.vue';
import {
  Plus,
  GitBranch,
  Table2,
  UserPlus,
  Pencil,
  Power,
  Trash2,
  Layers,
} from 'lucide-vue-next';

const emit = defineEmits<{
  (e: 'notify', message: string, isError?: boolean): void;
  (e: 'open-divisions-tab'): void;
  (e: 'assign-position', pos: OrganizationPositionItem): void;
  (e: 'invite-position', pos: OrganizationPositionItem): void;
  (e: 'changed'): void;
}>();

const positionsStore = usePositionsStore();
const divisionsStore = useDivisionsStore();

const viewMode = ref<'tree' | 'table'>('tree');
const searchQuery = ref('');
const divisionFilter = ref('ALL');
const occupancyFilter = ref<'ALL' | 'FILLED' | 'VACANT'>('ALL');
const includeInactive = ref(false);

// Modal Tambah / Ubah Posisi
const showFormModal = ref(false);
const editingPosition = ref<OrganizationPositionItem | null>(null);
const saving = ref(false);
const formError = ref('');

const form = ref({
  title: '',
  divisionCode: '',
  defaultRole: 'EMPLOYEE',
  parentPositionId: '',
  description: '',
  sortOrder: '' as string | number,
  syncActiveHoldersJobTitle: true,
});

// Modal Pilihan Isi Posisi (Tugaskan Karyawan Ada vs Undang Karyawan Baru)
const fillPositionTarget = ref<OrganizationPositionItem | null>(null);

// Modal Konfirmasi Nonaktifkan / Aktifkan / Hapus
const confirmActionModal = ref<{
  open: boolean;
  mode: 'deactivate' | 'reactivate' | 'delete';
  position: OrganizationPositionItem | null;
}>({
  open: false,
  mode: 'deactivate',
  position: null,
});
const confirming = ref(false);

const ROLE_OPTIONS = [
  { value: 'EMPLOYEE', label: 'Karyawan' },
  { value: 'SUPERVISOR', label: 'Supervisor' },
  { value: 'PROJECT_MANAGER', label: 'Manajer Proyek' },
  { value: 'HEAD', label: 'Kepala Divisi' },
  { value: 'HRGA', label: 'HRGA' },
  { value: 'CEO_MANAGEMENT', label: 'Direktur / CEO' },
  { value: 'SYSTEM_ADMIN', label: 'Admin Sistem' },
];

const ROLE_LABELS: Record<string, string> = Object.fromEntries(
  ROLE_OPTIONS.map((r) => [r.value, r.label]),
);

function formatRole(role: string): string {
  return ROLE_LABELS[role] || role;
}

const isEditingOccupied = computed(
  () => Boolean(editingPosition.value && editingPosition.value.holderCount > 0),
);

const isTitleChangedOnOccupied = computed(
  () =>
    Boolean(
      editingPosition.value &&
        editingPosition.value.holderCount > 0 &&
        form.value.title.trim() !== editingPosition.value.title.trim(),
    ),
);

const parentPositionOptions = computed(() => {
  const selfId = editingPosition.value?.id;
  return positionsStore.activePositions.filter((p) => p.id !== selfId);
});

async function loadData() {
  try {
    await Promise.all([
      divisionsStore.fetchDivisions(),
      positionsStore.fetchPositions({
        admin: true,
        includeInactive: includeInactive.value,
        divisionCode: divisionFilter.value,
        occupancy: occupancyFilter.value,
        search: searchQuery.value,
      }),
    ]);
  } catch {
    emit('notify', 'Gagal memuat daftar posisi struktur organisasi.', true);
  }
}

onMounted(() => {
  loadData();
});

watch([divisionFilter, occupancyFilter, includeInactive], () => {
  loadData();
});

let searchTimer: ReturnType<typeof setTimeout> | null = null;
watch(searchQuery, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    loadData();
  }, 220);
});

function openCreateModal(parentPos?: OrganizationPositionItem | null) {
  editingPosition.value = null;
  formError.value = '';
  const defaultDiv =
    parentPos?.divisionCode ||
    (divisionFilter.value !== 'ALL' ? divisionFilter.value : '') ||
    divisionsStore.defaultDivisionCode;
  form.value = {
    title: '',
    divisionCode: defaultDiv,
    defaultRole: 'EMPLOYEE',
    parentPositionId: parentPos?.id || '',
    description: '',
    sortOrder: '',
    syncActiveHoldersJobTitle: true,
  };
  showFormModal.value = true;
}

function openEditModal(pos: OrganizationPositionItem) {
  editingPosition.value = pos;
  formError.value = '';
  form.value = {
    title: pos.title,
    divisionCode: pos.divisionCode,
    defaultRole: pos.defaultRole,
    parentPositionId: pos.parentPositionId || '',
    description: pos.description || '',
    sortOrder: pos.sortOrder ?? 100,
    syncActiveHoldersJobTitle: true,
  };
  showFormModal.value = true;
}

function closeFormModal() {
  showFormModal.value = false;
  editingPosition.value = null;
  formError.value = '';
}

async function submitForm() {
  const cleanTitle = form.value.title.trim();
  if (cleanTitle.length < 2) {
    formError.value = 'Nama posisi minimal 2 karakter.';
    return;
  }
  if (!form.value.divisionCode) {
    formError.value = 'Divisi wajib dipilih.';
    return;
  }

  saving.value = true;
  formError.value = '';
  try {
    const parsedSort =
      form.value.sortOrder !== '' && form.value.sortOrder !== null
        ? Number(form.value.sortOrder)
        : undefined;

    if (editingPosition.value) {
      const res = await positionsStore.updatePosition(editingPosition.value.id, {
        title: cleanTitle,
        ...(!isEditingOccupied.value ? { divisionCode: form.value.divisionCode } : {}),
        defaultRole: form.value.defaultRole,
        parentPositionId: form.value.parentPositionId || null,
        description: form.value.description.trim() || null,
        ...(parsedSort !== undefined && !Number.isNaN(parsedSort)
          ? { sortOrder: parsedSort }
          : {}),
        ...(isTitleChangedOnOccupied.value
          ? { syncActiveHoldersJobTitle: form.value.syncActiveHoldersJobTitle }
          : {}),
      });
      const synced = Number((res as any)?.syncedHoldersCount || 0);
      emit(
        'notify',
        synced > 0
          ? `Posisi "${cleanTitle}" berhasil diperbarui (nama jabatan pada ${synced} karyawan aktif ikut diselaraskan).`
          : `Posisi "${cleanTitle}" berhasil diperbarui.`,
      );
    } else {
      await positionsStore.createPosition({
        title: cleanTitle,
        divisionCode: form.value.divisionCode,
        defaultRole: form.value.defaultRole,
        parentPositionId: form.value.parentPositionId || null,
        description: form.value.description.trim() || null,
        ...(parsedSort !== undefined && !Number.isNaN(parsedSort)
          ? { sortOrder: parsedSort }
          : {}),
      });
      emit('notify', `Posisi "${cleanTitle}" berhasil ditambahkan ke bagan struktur.`);
    }

    closeFormModal();
    await loadData();
    emit('changed');
  } catch (err: any) {
    formError.value = err?.message || 'Gagal menyimpan data posisi.';
  } finally {
    saving.value = false;
  }
}

function openFillModal(pos: OrganizationPositionItem) {
  fillPositionTarget.value = pos;
}

function chooseAssignExisting() {
  if (!fillPositionTarget.value) return;
  const target = fillPositionTarget.value;
  fillPositionTarget.value = null;
  emit('assign-position', target);
}

function chooseInviteNew() {
  if (!fillPositionTarget.value) return;
  const target = fillPositionTarget.value;
  fillPositionTarget.value = null;
  emit('invite-position', target);
}

function openConfirmAction(
  mode: 'deactivate' | 'reactivate' | 'delete',
  position: OrganizationPositionItem,
) {
  confirmActionModal.value = { open: true, mode, position };
}

function closeConfirmAction() {
  confirmActionModal.value = { open: false, mode: 'deactivate', position: null };
}

async function executeConfirmAction() {
  const target = confirmActionModal.value.position;
  if (!target) return;

  confirming.value = true;
  try {
    if (confirmActionModal.value.mode === 'deactivate') {
      await positionsStore.updatePosition(target.id, { isActive: false });
      emit('notify', `Posisi "${target.title}" berhasil dinonaktifkan.`);
    } else if (confirmActionModal.value.mode === 'reactivate') {
      await positionsStore.updatePosition(target.id, { isActive: true });
      emit('notify', `Posisi "${target.title}" berhasil diaktifkan kembali.`);
    } else {
      await positionsStore.deletePosition(target.id);
      emit('notify', `Posisi "${target.title}" berhasil dihapus permanen.`);
    }
    closeConfirmAction();
    await loadData();
    emit('changed');
  } catch (err: any) {
    emit('notify', err?.message || 'Aksi posisi gagal diproses.', true);
    closeConfirmAction();
  } finally {
    confirming.value = false;
  }
}

defineExpose({ reload: loadData });
</script>

<template>
  <section class="position-tab" data-testid="position-structure-tab">
    <!-- Ringkasan KPI Posisi -->
    <div class="summary-strip">
      <div class="summary-chip">
        <span class="chip-label">Total Posisi</span>
        <strong class="chip-val">{{ positionsStore.summary.totalPositions }}</strong>
      </div>
      <div class="summary-chip filled">
        <span class="chip-label">Sudah Terisi</span>
        <strong class="chip-val">{{ positionsStore.summary.filledPositions }}</strong>
      </div>
      <div class="summary-chip vacant">
        <span class="chip-label">Belum Terisi</span>
        <strong class="chip-val">{{ positionsStore.summary.vacantPositions }}</strong>
      </div>
    </div>

    <!-- Toolbar -->
    <div class="tab-toolbar">
      <div class="toolbar-filters">
        <input
          v-model="searchQuery"
          type="text"
          class="search-input"
          placeholder="Cari nama posisi, divisi, atau nama karyawan..."
          data-testid="position-search-input"
        />
        <select v-model="divisionFilter" class="filter-select" data-testid="position-division-filter">
          <option value="ALL">Semua Divisi</option>
          <option
            v-for="div in divisionsStore.activeDivisions"
            :key="div.code"
            :value="div.code"
          >
            {{ div.name }}
          </option>
        </select>
        <select v-model="occupancyFilter" class="filter-select" data-testid="position-occupancy-filter">
          <option value="ALL">Semua Status Pengisi</option>
          <option value="FILLED">Sudah Terisi</option>
          <option value="VACANT">Belum Terisi</option>
        </select>
        <label class="toggle-inactive">
          <input v-model="includeInactive" type="checkbox" />
          <span>Tampilkan Nonaktif</span>
        </label>
      </div>

      <div class="toolbar-right">
        <div class="mode-switch" role="group" aria-label="Mode tampilan posisi">
          <button
            type="button"
            class="mode-btn"
            :class="{ active: viewMode === 'tree' }"
            data-testid="btn-mode-tree"
            @click="viewMode = 'tree'"
          >
            <GitBranch :size="15" />
            <span>Bagan Struktur</span>
          </button>
          <button
            type="button"
            class="mode-btn"
            :class="{ active: viewMode === 'table' }"
            data-testid="btn-mode-table"
            @click="viewMode = 'table'"
          >
            <Table2 :size="15" />
            <span>Daftar Tabel</span>
          </button>
        </div>

        <button
          type="button"
          class="btn-primary"
          data-testid="btn-add-position"
          @click="openCreateModal(null)"
        >
          <Plus :size="16" />
          <span>Tambah Posisi</span>
        </button>
      </div>
    </div>

    <div v-if="positionsStore.loading" class="state-box">
      Memuat bagan struktur dan daftar posisi...
    </div>

    <!-- Keadaan Kosong (Server Baru Belum Ada Posisi) -->
    <div
      v-else-if="positionsStore.positions.length === 0 && !searchQuery && divisionFilter === 'ALL' && occupancyFilter === 'ALL'"
      class="state-box empty-org"
      data-testid="position-empty-state"
    >
      <GitBranch :size="30" />
      <h3>Belum Ada Posisi dalam Bagan Struktur</h3>
      <p>
        Anda dapat menyusun susunan posisi dan jabatan perusahaan terlebih dahulu walaupun akun karyawan belum didaftarkan.
      </p>
      <div class="empty-actions">
        <button
          type="button"
          class="btn-primary"
          data-testid="btn-add-first-position"
          @click="openCreateModal(null)"
        >
          <Plus :size="16" />
          <span>Tambah Posisi Pertama</span>
        </button>
        <button
          type="button"
          class="btn-secondary"
          data-testid="btn-empty-open-divisions"
          @click="emit('open-divisions-tab')"
        >
          <Layers :size="15" />
          <span>Kelola Daftar Divisi</span>
        </button>
      </div>
    </div>

    <div v-else-if="positionsStore.positions.length === 0" class="state-box">
      Tidak ada posisi yang sesuai dengan filter pencarian Anda.
    </div>

    <!-- Mode 1: Bagan Struktur Pohon Vertikal -->
    <div v-else-if="viewMode === 'tree'" class="tree-container" data-testid="position-tree-view">
      <PositionTreeNodeRow
        v-for="root in positionsStore.tree"
        :key="root.id"
        :node="root"
        :depth="0"
        @add-child="openCreateModal($event)"
        @fill-position="openFillModal($event)"
        @edit="openEditModal($event)"
        @deactivate="openConfirmAction('deactivate', $event)"
        @reactivate="openConfirmAction('reactivate', $event)"
        @delete="openConfirmAction('delete', $event)"
      />
    </div>

    <!-- Mode 2: Daftar Tabel -->
    <div v-else class="table-wrap" data-testid="position-table-view">
      <table class="data-table">
        <thead>
          <tr>
            <th>Nama Posisi</th>
            <th>Divisi</th>
            <th>Peran Bawaan</th>
            <th>Posisi Atasan Induk</th>
            <th>Status Pengisi</th>
            <th style="text-align: right; width: 250px">Aksi</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="pos in positionsStore.positions"
            :key="pos.id"
            :class="{ 'row-inactive': !pos.isActive }"
          >
            <td>
              <strong>{{ pos.title }}</strong>
              <span v-if="!pos.isActive" class="inactive-badge">Nonaktif</span>
            </td>
            <td>{{ pos.divisionName }}</td>
            <td>{{ formatRole(pos.defaultRole) }}</td>
            <td>{{ pos.parentPositionTitle || 'Pucuk Pimpinan' }}</td>
            <td>
              <template v-if="pos.holderCount === 0">
                <span class="occ-pill vacant">Belum Terisi</span>
                <div v-if="pos.temporaryHandlers.length > 0" class="sub-note">
                  Ditangani sementara oleh: {{ pos.temporaryHandlers.map((h) => h.fullName).join(', ') }}
                </div>
              </template>
              <template v-else-if="pos.holderCount === 1">
                <span class="occ-pill filled">
                  {{ pos.holders[0].fullName }}
                  <em v-if="pos.holders[0].status === 'INVITED'" class="invited-tag">(Belum Aktivasi)</em>
                </span>
              </template>
              <template v-else>
                <span class="occ-pill filled">Terisi ({{ pos.holderCount }} orang)</span>
                <div class="sub-note">
                  {{ pos.holders.map((h) => h.fullName + (h.status === 'INVITED' ? ' (Belum Aktivasi)' : '')).join(', ') }}
                </div>
              </template>
            </td>
            <td style="text-align: right">
              <div class="action-group">
                <button
                  v-if="pos.isActive"
                  type="button"
                  class="btn-xs btn-fill"
                  @click="openFillModal(pos)"
                >
                  <UserPlus :size="13" />
                  <span>{{ pos.holderCount === 0 ? 'Isi' : 'Tambah' }}</span>
                </button>
                <button
                  v-if="pos.isActive"
                  type="button"
                  class="btn-xs btn-ghost"
                  @click="openCreateModal(pos)"
                >
                  <Plus :size="13" />
                  <span>Bawahan</span>
                </button>
                <button type="button" class="btn-xs btn-ghost" @click="openEditModal(pos)">
                  <Pencil :size="13" />
                </button>
                <button
                  v-if="pos.isActive"
                  type="button"
                  class="btn-xs btn-amber"
                  :disabled="!pos.canDeactivate"
                  :title="pos.canDeactivate ? 'Nonaktifkan' : pos.deactivateBlockReasons.join(' · ')"
                  @click="openConfirmAction('deactivate', pos)"
                >
                  <Power :size="13" />
                </button>
                <button
                  v-else
                  type="button"
                  class="btn-xs btn-green"
                  @click="openConfirmAction('reactivate', pos)"
                >
                  <Power :size="13" />
                </button>
                <button
                  type="button"
                  class="btn-xs btn-danger"
                  :disabled="!pos.canDelete"
                  :title="pos.canDelete ? 'Hapus permanen' : pos.deleteBlockReasons.join(' · ')"
                  @click="openConfirmAction('delete', pos)"
                >
                  <Trash2 :size="13" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Modal Tambah / Ubah Posisi -->
    <div v-if="showFormModal" class="modal-backdrop" @click.self="closeFormModal">
      <div class="modal-card" role="dialog" aria-modal="true" data-testid="position-form-modal">
        <div class="modal-head">
          <h3>{{ editingPosition ? 'Ubah Posisi' : 'Tambah Posisi Baru' }}</h3>
          <button type="button" class="btn-close" aria-label="Tutup" @click="closeFormModal">×</button>
        </div>

        <form class="modal-body" @submit.prevent="submitForm">
          <div v-if="formError" class="form-error">{{ formError }}</div>

          <div class="field-group">
            <label for="pos-title">Nama Posisi / Jabatan <span class="req">*</span></label>
            <input
              id="pos-title"
              v-model="form.title"
              type="text"
              class="input-control"
              placeholder="Contoh: Head of Marketing, Fullstack Developer"
              maxlength="150"
              required
              data-testid="input-position-title"
            />
            <label
              v-if="isTitleChangedOnOccupied && editingPosition"
              class="checkbox-box"
              data-testid="checkbox-sync-job-title"
            >
              <input v-model="form.syncActiveHoldersJobTitle" type="checkbox" />
              <span>
                Perbarui juga nama jabatan pada
                <strong>{{ editingPosition.holderCount }} karyawan aktif</strong> di posisi ini
                (tidak mengubah laporan hari-hari lalu maupun target poin bulan berjalan)
              </span>
            </label>
          </div>

          <div class="field-group">
            <label for="pos-division">Divisi <span class="req">*</span></label>
            <select
              id="pos-division"
              v-model="form.divisionCode"
              class="input-control"
              :disabled="isEditingOccupied"
              required
              data-testid="select-position-division"
            >
              <option value="" disabled>-- Pilih Divisi --</option>
              <option
                v-for="div in divisionsStore.activeDivisions"
                :key="div.code"
                :value="div.code"
              >
                {{ div.name }}
              </option>
            </select>
            <span v-if="isEditingOccupied && editingPosition" class="field-hint warn" data-testid="division-locked-hint">
              Divisi tidak dapat diubah selama masih ada {{ editingPosition.holderCount }} karyawan aktif di posisi ini. Pindahkan penugasan karyawan di tab Penugasan Karyawan terlebih dahulu, atau buat posisi baru di divisi tujuan.
            </span>
            <span v-else class="field-hint">
              Divisi yang dibutuhkan belum ada?
              <button
                type="button"
                class="inline-link"
                @click="closeFormModal(); emit('open-divisions-tab')"
              >
                Kelola di Daftar Divisi
              </button>
            </span>
          </div>

          <div class="field-row-2">
            <div class="field-group">
              <label for="pos-role">Peran Bawaan <span class="req">*</span></label>
              <select
                id="pos-role"
                v-model="form.defaultRole"
                class="input-control"
                required
                data-testid="select-position-role"
              >
                <option v-for="r in ROLE_OPTIONS" :key="r.value" :value="r.value">
                  {{ r.label }}
                </option>
              </select>
              <span class="field-hint">
                Berlaku otomatis untuk penugasan atau undangan baru. Untuk mengubah peran karyawan aktif, ubah melalui tab Penugasan Karyawan.
              </span>
            </div>

            <div class="field-group">
              <label for="pos-sort">Urutan Tampilan (Opsional)</label>
              <input
                id="pos-sort"
                v-model="form.sortOrder"
                type="number"
                min="0"
                max="9999"
                class="input-control"
              />
            </div>
          </div>

          <div class="field-group">
            <label for="pos-parent">Posisi Atasan Induk (Opsional)</label>
            <select
              id="pos-parent"
              v-model="form.parentPositionId"
              class="input-control"
              data-testid="select-position-parent"
            >
              <option value="">-- Tidak Ada (Pucuk Pimpinan) --</option>
              <option
                v-for="p in parentPositionOptions"
                :key="p.id"
                :value="p.id"
              >
                {{ p.title }} ({{ p.divisionName }})
              </option>
            </select>
          </div>

          <div class="field-group">
            <label for="pos-desc">Keterangan Singkat (Opsional)</label>
            <textarea
              id="pos-desc"
              v-model="form.description"
              rows="2"
              class="input-control"
              maxlength="500"
              placeholder="Ringkasan ruang lingkup posisi..."
            />
          </div>

          <div class="modal-foot">
            <button type="button" class="btn-secondary" @click="closeFormModal">Batal</button>
            <button
              type="submit"
              class="btn-primary"
              :disabled="saving"
              data-testid="btn-save-position"
            >
              {{ saving ? 'Menyimpan...' : editingPosition ? 'Simpan Perubahan' : 'Tambah Posisi' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal Pilihan Isi Posisi -->
    <div
      v-if="fillPositionTarget"
      class="modal-backdrop"
      @click.self="fillPositionTarget = null"
    >
      <div class="modal-card modal-sm" role="dialog" aria-modal="true" data-testid="fill-position-modal">
        <div class="modal-head">
          <h3>Isi Posisi: {{ fillPositionTarget.title }}</h3>
          <button type="button" class="btn-close" aria-label="Tutup" @click="fillPositionTarget = null">×</button>
        </div>
        <div class="modal-body">
          <p class="modal-intro">
            Pilih cara menempatkan karyawan ke posisi <strong>{{ fillPositionTarget.title }}</strong> ({{ fillPositionTarget.divisionName }}):
          </p>
          <button
            type="button"
            class="choice-card"
            data-testid="btn-fill-assign-existing"
            @click="chooseAssignExisting"
          >
            <strong>Tugaskan Karyawan yang Sudah Ada</strong>
            <span>Membuka formulir penugasan dengan Divisi, Nama Jabatan, Peran, dan saran Atasan Langsung sudah terisi otomatis.</span>
          </button>
          <button
            type="button"
            class="choice-card"
            data-testid="btn-fill-invite-new"
            @click="chooseInviteNew"
          >
            <strong>Undang Karyawan Baru ke Posisi Ini</strong>
            <span>Membuka formulir Undang Pengguna Baru dengan data posisi dan saran Atasan Langsung sudah terisi otomatis.</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Konfirmasi Nonaktifkan / Aktifkan / Hapus -->
    <div
      v-if="confirmActionModal.open && confirmActionModal.position"
      class="modal-backdrop"
      @click.self="closeConfirmAction"
    >
      <div class="modal-card modal-sm" role="dialog" aria-modal="true" data-testid="position-confirm-modal">
        <div class="modal-head">
          <h3>
            {{
              confirmActionModal.mode === 'delete'
                ? 'Hapus Posisi Permanen'
                : confirmActionModal.mode === 'deactivate'
                  ? 'Nonaktifkan Posisi'
                  : 'Aktifkan Kembali Posisi'
            }}
          </h3>
          <button type="button" class="btn-close" aria-label="Tutup" @click="closeConfirmAction">×</button>
        </div>
        <div class="modal-body">
          <p v-if="confirmActionModal.mode === 'delete'">
            Hapus permanen posisi <strong>{{ confirmActionModal.position.title }}</strong>? Tindakan ini tidak dapat dibatalkan.
          </p>
          <p v-else-if="confirmActionModal.mode === 'deactivate'">
            Posisi <strong>{{ confirmActionModal.position.title }}</strong> akan disembunyikan dari daftar pilihan baru tanpa menghapus riwayat penugasan lama.
          </p>
          <p v-else>
            Aktifkan kembali posisi <strong>{{ confirmActionModal.position.title }}</strong>?
          </p>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn-secondary" @click="closeConfirmAction">Batal</button>
          <button
            type="button"
            :class="confirmActionModal.mode === 'delete' ? 'btn-danger-solid' : 'btn-primary'"
            :disabled="confirming"
            data-testid="btn-confirm-position-action"
            @click="executeConfirmAction"
          >
            {{ confirming ? 'Memproses...' : 'Ya, Lanjutkan' }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.position-tab {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.summary-strip {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.summary-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: 10px;
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  font-size: 13px;
}
.summary-chip.filled {
  background: #ECFDF5;
  border-color: #A7F3D0;
  color: #065F46;
}
.summary-chip.vacant {
  background: #FFFBEB;
  border-color: #FDE68A;
  color: #92400E;
}
.chip-label {
  font-weight: 500;
}
.chip-val {
  font-size: 15px;
  font-weight: 800;
}
.tab-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.toolbar-filters {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 240px;
  flex-wrap: wrap;
}
.toolbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.search-input,
.filter-select {
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  background: #FFFFFF;
  font-size: 13px;
  color: var(--color-text-primary, #0E211B);
}
.search-input {
  flex: 1;
  min-width: 190px;
}
.toggle-inactive {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--color-text-secondary, #5C6E68);
  cursor: pointer;
}
.mode-switch {
  display: inline-flex;
  background: #EFF5F2;
  padding: 3px;
  border-radius: 8px;
  border: 1px solid #DCE7E2;
}
.mode-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #5C6E68;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.mode-btn.active {
  background: #FFFFFF;
  color: #00674D;
  box-shadow: 0 1px 2px rgba(14, 33, 27, 0.08);
}
.btn-primary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 14px;
  border: none;
  border-radius: 8px;
  background: var(--color-brand-primary, #00674D);
  color: #FFFFFF;
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
}
.btn-secondary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 14px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  background: #FFFFFF;
  color: var(--color-text-primary, #0E211B);
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
}
.btn-danger-solid {
  height: 36px;
  padding: 0 14px;
  border: none;
  border-radius: 8px;
  background: #DC2626;
  color: #FFFFFF;
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
}
.state-box {
  padding: 36px 20px;
  text-align: center;
  color: var(--color-text-secondary, #5C6E68);
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
}
.empty-org h3 {
  margin: 10px 0 6px;
  font-size: 16px;
  color: var(--color-text-primary, #0E211B);
}
.empty-org p {
  margin: 0 auto 16px;
  max-width: 480px;
  font-size: 13.5px;
}
.empty-actions {
  display: inline-flex;
  gap: 10px;
  flex-wrap: wrap;
  justify-content: center;
}
.tree-container {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.table-wrap {
  width: 100%;
  overflow-x: auto;
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
}
.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.data-table th {
  text-align: left;
  padding: 10px 12px;
  background: #F4F8F6;
  color: var(--color-text-secondary, #5C6E68);
  font-size: 11.5px;
  font-weight: 700;
  text-transform: uppercase;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
}
.data-table td {
  padding: 11px 12px;
  border-bottom: 1px solid #EDF3F0;
  vertical-align: top;
}
.row-inactive {
  opacity: 0.72;
  background: #FAFAFA;
}
.inactive-badge {
  margin-left: 6px;
  padding: 2px 6px;
  border-radius: 6px;
  background: #E2E8F0;
  color: #475569;
  font-size: 11px;
  font-weight: 700;
}
.occ-pill {
  display: inline-flex;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}
.occ-pill.filled {
  background: #ECFDF5;
  color: #065F46;
}
.occ-pill.vacant {
  background: #FEF3C7;
  color: #92400E;
}
.invited-tag {
  font-style: normal;
  color: #B45309;
  font-weight: 700;
  margin-left: 4px;
}
.sub-note {
  margin-top: 3px;
  font-size: 11.5px;
  color: #5C6E68;
}
.action-group {
  display: inline-flex;
  gap: 5px;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.btn-xs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
}
.btn-xs:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}
.btn-fill {
  background: #ECFDF5;
  border-color: #6EE7B7;
  color: #00674D;
}
.btn-ghost {
  background: #FFFFFF;
  border-color: #DCE7E2;
  color: #0E211B;
}
.btn-amber {
  background: #FFFBEB;
  border-color: #FCD34D;
  color: #92400E;
}
.btn-green {
  background: #ECFDF5;
  border-color: #6EE7B7;
  color: #065F46;
}
.btn-danger {
  background: #FEF2F2;
  border-color: #FCA5A5;
  color: #B91C1C;
}
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(14, 33, 27, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 90;
}
.modal-card {
  width: 100%;
  max-width: 540px;
  max-height: 90vh;
  overflow-y: auto;
  background: #FFFFFF;
  border-radius: 14px;
  box-shadow: 0 20px 45px rgba(14, 33, 27, 0.22);
}
.modal-sm {
  max-width: 440px;
}
.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
}
.modal-head h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}
.btn-close {
  border: none;
  background: transparent;
  font-size: 22px;
  line-height: 1;
  color: var(--color-text-secondary, #5C6E68);
  cursor: pointer;
}
.modal-body {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 20px;
  border-top: 1px solid #EDF3F0;
}
.modal-intro {
  margin: 0;
  font-size: 13.5px;
  color: #475569;
}
.choice-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  text-align: left;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid #DCE7E2;
  background: #F7FAF9;
  cursor: pointer;
  transition: all 0.15s ease;
}
.choice-card:hover {
  border-color: #00674D;
  background: #ECFDF5;
}
.choice-card strong {
  font-size: 14px;
  color: #0E211B;
}
.choice-card span {
  font-size: 12.5px;
  color: #5C6E68;
  line-height: 1.4;
}
.field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field-group label {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary, #0E211B);
}
.req {
  color: #DC2626;
}
.input-control {
  width: 100%;
  padding: 9px 12px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  font-size: 13.5px;
  font-family: inherit;
  box-sizing: border-box;
  background: #FFFFFF;
}
.input-control:disabled {
  background: #F1F5F9;
  color: #64748B;
  cursor: not-allowed;
}
.field-row-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.field-hint {
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
  line-height: 1.4;
}
.field-hint.warn {
  color: #92400E;
}
.inline-link {
  border: none;
  background: none;
  padding: 0;
  color: #00674D;
  font-weight: 700;
  font-size: 12px;
  text-decoration: underline;
  cursor: pointer;
}
.checkbox-box {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #ECFDF5;
  border: 1px solid #A7F3D0;
  font-size: 12.5px;
  font-weight: 500 !important;
  color: #065F46 !important;
  cursor: pointer;
}
.form-error {
  padding: 10px 12px;
  border-radius: 8px;
  background: #FEF2F2;
  border: 1px solid #FCA5A5;
  color: #B91C1C;
  font-size: 13px;
}
@media (max-width: 640px) {
  .field-row-2 {
    grid-template-columns: 1fr;
  }
}
</style>
