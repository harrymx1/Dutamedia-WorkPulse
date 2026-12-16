<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import TopBar from '../../components/TopBar.vue';
import ToastPopup from '../../components/ToastPopup.vue';
import { apiClient } from '../../api/client';
import {
  Award,
  CheckCircle2,
  ListChecks,
  Pencil,
  Plus,
  Power,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-vue-next';

type WorkWeightCode = 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';

interface WorkWeightExampleItem {
  id: string;
  function: string;
  roleTitleScope: string | null;
  weight: WorkWeightCode;
  exampleText: string;
  hintNote: string | null;
  sortOrder: number;
  isActive: boolean;
  isSystemDefault: boolean;
  createdBy?: { id: string; fullName: string } | null;
  updatedBy?: { id: string; fullName: string } | null;
}

interface DivisionOption {
  value: string;
  label: string;
}

interface DivisionSummary {
  function: string;
  divisionLabel: string;
  counts: Record<WorkWeightCode, number>;
  total: number;
}

const WEIGHT_META: Record<
  WorkWeightCode,
  { label: string; badgeClass: string; desc: string }
> = {
  LOW: {
    label: 'Low',
    badgeClass: 'weight-low',
    desc: 'Rutin, langkah jelas, langsung dikerjakan sendiri tanpa koordinasi rumit',
  },
  MEDIUM: {
    label: 'Medium',
    badgeClass: 'weight-medium',
    desc: 'Butuh analisis atau pengerjaan bertahap dan menghasilkan 1 hasil kerja utuh',
  },
  HIGH: {
    label: 'High',
    badgeClass: 'weight-high',
    desc: 'Rumit, menyentuh beberapa bagian/data, atau berdampak besar ke target divisi/proyek',
  },
  VERY_HIGH: {
    label: 'Very High',
    badgeClass: 'weight-very-high',
    desc: 'Risiko tinggi, lintas divisi, atau hasil kerja penting bagi perusahaan/klien',
  },
};

const WEIGHT_LIST: WorkWeightCode[] = ['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH'];

const loading = ref(false);
const saving = ref(false);
const seeding = ref(false);

const canManageAllDivisions = ref(false);
const selectedDivision = ref('Engineering');
const selectedDivisionLabel = ref('Engineering');
const availableDivisions = ref<DivisionOption[]>([]);
const basePoints = ref<Record<WorkWeightCode, number>>({
  LOW: 5,
  MEDIUM: 10,
  HIGH: 20,
  VERY_HIGH: 30,
});
const selectedCounts = ref<Record<WorkWeightCode, number>>({
  LOW: 0,
  MEDIUM: 0,
  HIGH: 0,
  VERY_HIGH: 0,
});
const divisionSummaries = ref<DivisionSummary[]>([]);
const items = ref<WorkWeightExampleItem[]>([]);

const searchQuery = ref('');
const weightFilter = ref<'ALL' | WorkWeightCode>('ALL');
const statusFilter = ref<'ACTIVE' | 'ALL'>('ACTIVE');

const toastMessage = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

// Modal Tambah / Ubah
const isFormModalOpen = ref(false);
const editingItem = ref<WorkWeightExampleItem | null>(null);
const modalError = ref<string | null>(null);
const form = ref({
  function: 'Engineering',
  weight: 'MEDIUM' as WorkWeightCode,
  roleTitleScope: '',
  exampleText: '',
  hintNote: '',
  sortOrder: 100,
});

// Modal Konfirmasi Hapus
const deleteTarget = ref<WorkWeightExampleItem | null>(null);
const deleting = ref(false);

function showToast(msg: string, isErr = false) {
  if (isErr) {
    errorMessage.value = msg;
  } else {
    toastMessage.value = msg;
  }
}

async function loadData(divisionCode?: string) {
  loading.value = true;
  try {
    const query = divisionCode ? `?function=${encodeURIComponent(divisionCode)}` : '';
    const res = await apiClient<any>(`/points/examples/manage${query}`);
    const payload = res.data || {};
    canManageAllDivisions.value = Boolean(payload.canManageAllDivisions);
    selectedDivision.value = payload.selectedDivision || divisionCode || 'Engineering';
    selectedDivisionLabel.value = payload.selectedDivisionLabel || selectedDivision.value;
    availableDivisions.value = Array.isArray(payload.availableDivisions)
      ? payload.availableDivisions
      : [];
    if (payload.basePoints) {
      basePoints.value = {
        LOW: Number(payload.basePoints.LOW ?? 5),
        MEDIUM: Number(payload.basePoints.MEDIUM ?? 10),
        HIGH: Number(payload.basePoints.HIGH ?? 20),
        VERY_HIGH: Number(payload.basePoints.VERY_HIGH ?? 30),
      };
    }
    selectedCounts.value = payload.selectedCounts || {
      LOW: 0,
      MEDIUM: 0,
      HIGH: 0,
      VERY_HIGH: 0,
    };
    divisionSummaries.value = Array.isArray(payload.divisionSummaries)
      ? payload.divisionSummaries
      : [];
    items.value = Array.isArray(payload.items) ? payload.items : [];
  } catch (err: any) {
    showToast(err?.message || 'Gagal memuat daftar contoh bobot pekerjaan.', true);
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  loadData();
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (isFormModalOpen.value && !saving.value) isFormModalOpen.value = false;
    if (deleteTarget.value && !deleting.value) deleteTarget.value = null;
  }
}

function handleDivisionChange() {
  loadData(selectedDivision.value);
}

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return items.value.filter((item) => {
    if (statusFilter.value === 'ACTIVE' && !item.isActive) return false;
    if (weightFilter.value !== 'ALL' && item.weight !== weightFilter.value) return false;
    if (q) {
      const haystack = [
        item.exampleText,
        item.hintNote || '',
        item.roleTitleScope || '',
        WEIGHT_META[item.weight]?.label || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
});

const groupedFilteredItems = computed(() => {
  const visibleWeights =
    weightFilter.value === 'ALL' ? WEIGHT_LIST : [weightFilter.value];
  return visibleWeights
    .map((w) => ({
      weight: w,
      meta: WEIGHT_META[w],
      points: basePoints.value[w],
      activeCount: selectedCounts.value[w] || 0,
      entries: filteredItems.value.filter((it) => it.weight === w),
    }))
    .filter((group) => group.entries.length > 0 || weightFilter.value === 'ALL');
});

const canSeedStarterForSelected = computed(
  () => items.value.length === 0 && !loading.value,
);

function openCreateModal(defaultWeight?: WorkWeightCode) {
  editingItem.value = null;
  modalError.value = null;
  form.value = {
    function: selectedDivision.value,
    weight: defaultWeight || (weightFilter.value !== 'ALL' ? weightFilter.value : 'MEDIUM'),
    roleTitleScope: '',
    exampleText: '',
    hintNote: '',
    sortOrder: 100,
  };
  isFormModalOpen.value = true;
}

function openEditModal(item: WorkWeightExampleItem) {
  editingItem.value = item;
  modalError.value = null;
  form.value = {
    function: item.function,
    weight: item.weight,
    roleTitleScope: item.roleTitleScope || '',
    exampleText: item.exampleText,
    hintNote: item.hintNote || '',
    sortOrder: item.sortOrder ?? 100,
  };
  isFormModalOpen.value = true;
}

async function submitForm() {
  modalError.value = null;
  if (form.value.exampleText.trim().length < 5) {
    modalError.value = 'Deskripsi contoh pekerjaan minimal 5 karakter.';
    return;
  }

  saving.value = true;
  try {
    const payload = {
      function: form.value.function,
      weight: form.value.weight,
      roleTitleScope: form.value.roleTitleScope.trim() || null,
      exampleText: form.value.exampleText.trim(),
      hintNote: form.value.hintNote.trim() || null,
      sortOrder: Number(form.value.sortOrder) || 100,
    };

    if (editingItem.value) {
      await apiClient(`/points/examples/${editingItem.value.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      showToast('Contoh pekerjaan berhasil diperbarui.');
    } else {
      await apiClient('/points/examples', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast('Contoh pekerjaan baru berhasil ditambahkan.');
    }
    isFormModalOpen.value = false;
    await loadData(selectedDivision.value);
  } catch (err: any) {
    modalError.value = err?.message || 'Gagal menyimpan contoh pekerjaan.';
  } finally {
    saving.value = false;
  }
}

async function toggleActiveStatus(item: WorkWeightExampleItem) {
  try {
    await apiClient(`/points/examples/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    showToast(
      item.isActive
        ? 'Contoh pekerjaan dinonaktifkan.'
        : 'Contoh pekerjaan diaktifkan kembali.',
    );
    await loadData(selectedDivision.value);
  } catch (err: any) {
    showToast(err?.message || 'Gagal mengubah status contoh pekerjaan.', true);
  }
}

async function confirmDelete() {
  if (!deleteTarget.value) return;
  deleting.value = true;
  try {
    await apiClient(`/points/examples/${deleteTarget.value.id}`, {
      method: 'DELETE',
    });
    deleteTarget.value = null;
    showToast('Contoh pekerjaan berhasil dihapus.');
    await loadData(selectedDivision.value);
  } catch (err: any) {
    showToast(err?.message || 'Gagal menghapus contoh pekerjaan.', true);
  } finally {
    deleting.value = false;
  }
}

async function handleSeedStarter() {
  seeding.value = true;
  try {
    const res = await apiClient<any>('/points/examples/seed-division', {
      method: 'POST',
      body: JSON.stringify({ function: selectedDivision.value }),
    });
    const insertedCount = res.data?.insertedCount ?? 0;
    showToast(
      `Berhasil memuat ${insertedCount} contoh awal untuk divisi ${selectedDivisionLabel.value}.`,
    );
    await loadData(selectedDivision.value);
  } catch (err: any) {
    showToast(err?.message || 'Gagal memuat contoh awal divisi.', true);
  } finally {
    seeding.value = false;
  }
}
</script>

<template>
  <div class="admin-layout">
    <TopBar breadcrumb="Management / Contoh Bobot Pekerjaan" />

    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = null"
      @clear-error="errorMessage = null"
    />

    <main class="content-container">
      <div class="page-header">
        <div>
          <h2>Daftar Contoh Bobot Pekerjaan per Divisi</h2>
          <p class="subtitle">
            Susun ±10 contoh pekerjaan nyata untuk setiap ukuran bobot (Low, Medium, High, Very High) agar karyawan mempunyai patokan jelas saat mengisi Komitmen Pagi &amp; Pekerjaan Tambahan.
          </p>
        </div>
        <div class="header-actions">
          <button
            v-if="canSeedStarterForSelected"
            type="button"
            class="btn btn-secondary"
            data-testid="btn-seed-division"
            :disabled="seeding"
            @click="handleSeedStarter"
          >
            <Sparkles :size="16" />
            <span>{{ seeding ? 'Memuat...' : 'Isi Contoh Awal Divisi Ini' }}</span>
          </button>
          <button
            type="button"
            class="btn btn-primary"
            data-testid="btn-add-example"
            @click="openCreateModal()"
          >
            <Plus :size="17" />
            <span>Tambah Contoh Pekerjaan</span>
          </button>
        </div>
      </div>

      <!-- Pemilih Divisi & Saringan -->
      <section class="toolbar-card">
        <div class="toolbar-grid">
          <div class="field-box">
            <label for="select-division">Divisi yang Dikelola</label>
            <select
              v-if="canManageAllDivisions"
              id="select-division"
              v-model="selectedDivision"
              class="input-control"
              data-testid="select-division"
              @change="handleDivisionChange"
            >
              <option
                v-for="div in availableDivisions"
                :key="div.value"
                :value="div.value"
              >
                {{ div.label }}
              </option>
            </select>
            <div v-else class="locked-division-pill" data-testid="locked-division-badge">
              <CheckCircle2 :size="15" />
              <span>{{ selectedDivisionLabel }} (Divisi Anda)</span>
            </div>
          </div>

          <div class="field-box">
            <label for="search-example">Cari Contoh Pekerjaan</label>
            <div class="search-wrap">
              <Search :size="15" class="search-icon" />
              <input
                id="search-example"
                v-model="searchQuery"
                type="search"
                class="input-control search-input"
                placeholder="Cari tugas, jabatan khusus, atau bukti..."
                data-testid="input-search-example"
              />
            </div>
          </div>

          <div class="field-box">
            <label for="filter-weight">Saring Ukuran Bobot</label>
            <select
              id="filter-weight"
              v-model="weightFilter"
              class="input-control"
              data-testid="filter-weight"
            >
              <option value="ALL">Semua Bobot</option>
              <option value="LOW">Low (+{{ basePoints.LOW }})</option>
              <option value="MEDIUM">Medium (+{{ basePoints.MEDIUM }})</option>
              <option value="HIGH">High (+{{ basePoints.HIGH }})</option>
              <option value="VERY_HIGH">Very High (+{{ basePoints.VERY_HIGH }})</option>
            </select>
          </div>

          <div class="field-box">
            <label for="filter-status">Status Tampil</label>
            <select
              id="filter-status"
              v-model="statusFilter"
              class="input-control"
              data-testid="filter-status"
            >
              <option value="ACTIVE">Hanya yang Aktif</option>
              <option value="ALL">Semua (Termasuk Nonaktif)</option>
            </select>
          </div>
        </div>
      </section>

      <!-- 4 Kartu Ringkasan Progres per Bobot -->
      <section class="summary-cards-grid" aria-label="Ringkasan Jumlah Contoh per Bobot">
        <div
          v-for="w in WEIGHT_LIST"
          :key="w"
          :class="['summary-card', WEIGHT_META[w].badgeClass]"
          :data-testid="`summary-card-${w}`"
        >
          <div class="summary-head">
            <span class="weight-pill">{{ WEIGHT_META[w].label }} (+{{ basePoints[w] }} poin)</span>
            <strong class="summary-count mono-num">
              {{ selectedCounts[w] || 0 }} contoh
            </strong>
          </div>
          <p class="summary-desc">{{ WEIGHT_META[w].desc }}</p>
        </div>
      </section>

      <!-- Ringkasan Seluruh Divisi (khusus Admin/HRGA/Direktur) -->
      <section v-if="canManageAllDivisions && divisionSummaries.length > 1" class="mini-div-bar">
        <span class="mini-div-label">Klik divisi untuk pindah cepat:</span>
        <div class="mini-div-pills">
          <button
            v-for="ds in divisionSummaries"
            :key="ds.function"
            type="button"
            :class="['mini-div-btn', { active: ds.function === selectedDivision }]"
            :data-testid="`quick-div-${ds.function}`"
            @click="selectedDivision = ds.function; handleDivisionChange()"
          >
            <span>{{ ds.divisionLabel }}</span>
            <span class="mini-count mono-num">{{ ds.total }}</span>
          </button>
        </div>
      </section>

      <!-- Daftar Contoh per Kelompok Bobot -->
      <div v-if="loading" class="state-box">
        <p>Memuat daftar contoh pekerjaan divisi...</p>
      </div>
      <div v-else-if="items.length === 0" class="state-box empty-state">
        <ListChecks :size="36" class="empty-ic" />
        <h3>Belum Ada Contoh Pekerjaan di Divisi {{ selectedDivisionLabel }}</h3>
        <p>
          Anda dapat langsung mengisi daftar awal atau menambahkan contoh pekerjaan satu per satu agar tim punya patokan saat mengisi laporan harian.
        </p>
        <div class="empty-actions">
          <button
            type="button"
            class="btn btn-secondary"
            :disabled="seeding"
            @click="handleSeedStarter"
          >
            <Sparkles :size="16" />
            <span>{{ seeding ? 'Memuat...' : 'Isi Contoh Awal Divisi Ini' }}</span>
          </button>
          <button type="button" class="btn btn-primary" @click="openCreateModal()">
            <Plus :size="16" />
            <span>Tambah Contoh Manual</span>
          </button>
        </div>
      </div>
      <div v-else class="groups-stack">
        <section
          v-for="group in groupedFilteredItems"
          :key="group.weight"
          class="weight-group-card"
          :data-testid="`group-card-${group.weight}`"
        >
          <div class="group-header">
            <div class="group-title-left">
              <span :class="['group-badge', group.meta.badgeClass]">
                {{ group.meta.label }} (+{{ group.points }} poin)
              </span>
              <span class="group-subtitle">{{ group.meta.desc }}</span>
            </div>
            <button
              type="button"
              class="btn btn-secondary btn-xs"
              @click="openCreateModal(group.weight)"
            >
              <Plus :size="14" />
              <span>Tambah {{ group.meta.label }}</span>
            </button>
          </div>

          <div v-if="group.entries.length === 0" class="group-empty">
            Belum ada contoh yang cocok pada ukuran bobot {{ group.meta.label }}.
          </div>

          <ul v-else class="example-list">
            <li
              v-for="item in group.entries"
              :key="item.id"
              :class="['example-row', { inactive: !item.isActive }]"
              :data-testid="`example-row-${item.id}`"
            >
              <div class="example-main">
                <div class="example-text-row">
                  <span class="example-title">{{ item.exampleText }}</span>
                  <span v-if="item.roleTitleScope" class="scope-badge">
                    Khusus: {{ item.roleTitleScope }}
                  </span>
                  <span v-if="!item.isActive" class="inactive-badge">Nonaktif</span>
                </div>
                <p v-if="item.hintNote" class="example-hint">
                  Patokan bukti/hasil: {{ item.hintNote }}
                </p>
              </div>
              <div class="example-actions">
                <button
                  type="button"
                  class="btn-icon"
                  title="Ubah contoh"
                  :data-testid="`btn-edit-example-${item.id}`"
                  @click="openEditModal(item)"
                >
                  <Pencil :size="15" />
                  <span>Ubah</span>
                </button>
                <button
                  type="button"
                  class="btn-icon"
                  :title="item.isActive ? 'Nonaktifkan contoh' : 'Aktifkan kembali'"
                  :data-testid="`btn-toggle-example-${item.id}`"
                  @click="toggleActiveStatus(item)"
                >
                  <Power :size="15" />
                  <span>{{ item.isActive ? 'Nonaktifkan' : 'Aktifkan' }}</span>
                </button>
                <button
                  type="button"
                  class="btn-icon btn-icon-danger"
                  title="Hapus contoh"
                  :data-testid="`btn-delete-example-${item.id}`"
                  @click="deleteTarget = item"
                >
                  <Trash2 :size="15" />
                </button>
              </div>
            </li>
          </ul>
        </section>
      </div>
    </main>

    <!-- Modal Tambah / Ubah Contoh -->
    <div
      v-if="isFormModalOpen"
      class="modal-backdrop"
      @click.self="!saving && (isFormModalOpen = false)"
    >
      <div class="modal-box" role="dialog" aria-modal="true">
        <div class="modal-header">
          <div class="modal-title-wrap">
            <Award :size="18" class="modal-ic" />
            <h3>{{ editingItem ? 'Ubah Contoh Pekerjaan' : 'Tambah Contoh Pekerjaan Baru' }}</h3>
          </div>
          <button
            type="button"
            class="close-btn"
            aria-label="Tutup"
            @click="isFormModalOpen = false"
          >
            <X :size="18" />
          </button>
        </div>

        <form class="modal-form" @submit.prevent="submitForm">
          <div v-if="modalError" class="modal-error">{{ modalError }}</div>

          <div class="form-row">
            <div class="form-group">
              <label for="ex-division">Divisi</label>
              <select
                v-if="canManageAllDivisions"
                id="ex-division"
                v-model="form.function"
                class="input-control"
                required
              >
                <option
                  v-for="div in availableDivisions"
                  :key="div.value"
                  :value="div.value"
                >
                  {{ div.label }}
                </option>
              </select>
              <input
                v-else
                id="ex-division"
                :value="selectedDivisionLabel"
                type="text"
                class="input-control"
                disabled
              />
            </div>

            <div class="form-group">
              <label for="ex-weight">Ukuran Bobot *</label>
              <select
                id="ex-weight"
                v-model="form.weight"
                class="input-control"
                data-testid="input-example-weight"
                required
              >
                <option value="LOW">Low (+{{ basePoints.LOW }} poin)</option>
                <option value="MEDIUM">Medium (+{{ basePoints.MEDIUM }} poin)</option>
                <option value="HIGH">High (+{{ basePoints.HIGH }} poin)</option>
                <option value="VERY_HIGH">Very High (+{{ basePoints.VERY_HIGH }} poin)</option>
              </select>
            </div>
          </div>

          <div class="form-group">
            <label for="ex-text">Contoh Pekerjaan Nyata *</label>
            <textarea
              id="ex-text"
              v-model="form.exampleText"
              rows="2"
              class="input-control"
              placeholder="Contoh: Membuat halaman formulir cuti lengkap dengan validasi dan penyimpanan data"
              data-testid="input-example-text"
              required
            ></textarea>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="ex-scope">Khusus Peran / Jabatan (Opsional)</label>
              <input
                id="ex-scope"
                v-model="form.roleTitleScope"
                type="text"
                class="input-control"
                placeholder="Misal: Backend Developer, QA, Tax Staff"
                data-testid="input-example-scope"
              />
            </div>
            <div class="form-group">
              <label for="ex-order">Urutan Tampil</label>
              <input
                id="ex-order"
                v-model.number="form.sortOrder"
                type="number"
                min="1"
                max="9999"
                class="input-control"
              />
            </div>
          </div>

          <div class="form-group">
            <label for="ex-hint">Patokan Hasil / Bukti (Opsional)</label>
            <input
              id="ex-hint"
              v-model="form.hintNote"
              type="text"
              class="input-control"
              placeholder="Contoh: Ada tampilan layar, bukti simpan, dan hasil uji dasar"
              data-testid="input-example-hint"
            />
          </div>

          <div class="modal-footer">
            <button
              type="button"
              class="btn btn-secondary"
              :disabled="saving"
              @click="isFormModalOpen = false"
            >
              Batal
            </button>
            <button
              type="submit"
              class="btn btn-primary"
              data-testid="btn-submit-example"
              :disabled="saving"
            >
              {{ saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan Contoh' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal Konfirmasi Hapus -->
    <div
      v-if="deleteTarget"
      class="modal-backdrop"
      @click.self="!deleting && (deleteTarget = null)"
    >
      <div class="modal-box modal-sm" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>Hapus Contoh Pekerjaan</h3>
          <button
            type="button"
            class="close-btn"
            aria-label="Tutup"
            @click="deleteTarget = null"
          >
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body-text">
          <p>Yakin ingin menghapus contoh pekerjaan berikut?</p>
          <p class="delete-quote">"{{ deleteTarget.exampleText }}"</p>
        </div>
        <div class="modal-footer">
          <button
            type="button"
            class="btn btn-secondary"
            :disabled="deleting"
            @click="deleteTarget = null"
          >
            Batal
          </button>
          <button
            type="button"
            class="btn btn-danger"
            data-testid="btn-confirm-delete-example"
            :disabled="deleting"
            @click="confirmDelete"
          >
            {{ deleting ? 'Menghapus...' : 'Ya, Hapus' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.admin-layout {
  min-height: 100vh;
  background: var(--color-bg-page, #f5f8f6);
}
.content-container {
  max-width: 1180px;
  margin: 0 auto;
  padding: 24px 20px 44px;
}
.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}
.page-header h2 {
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  color: #0e211b;
}
.subtitle {
  margin: 6px 0 0;
  font-size: 13.5px;
  color: #4b5e58;
  max-width: 720px;
  line-height: 1.45;
}
.header-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border-radius: 8px;
  padding: 9px 14px;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.btn-xs {
  padding: 6px 10px;
  font-size: 12.5px;
}
.btn-primary {
  background: #00674d;
  color: #ffffff;
}
.btn-primary:hover:not(:disabled) {
  background: #00523d;
}
.btn-secondary {
  background: #ffffff;
  color: #0e211b;
  border-color: #cbd8d2;
}
.btn-secondary:hover:not(:disabled) {
  background: #f0f6f3;
}
.btn-danger {
  background: #b91c1c;
  color: #ffffff;
}
.btn-danger:hover:not(:disabled) {
  background: #991b1b;
}

.toolbar-card {
  background: #ffffff;
  border: 1px solid #d9e4df;
  border-radius: 12px;
  padding: 14px 16px;
  margin-bottom: 16px;
}
.toolbar-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.field-box {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.field-box label {
  font-size: 12px;
  font-weight: 600;
  color: #364b44;
}
.input-control {
  width: 100%;
  border: 1px solid #cbd8d2;
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 13.5px;
  color: #0e211b;
  background: #ffffff;
}
.input-control:focus {
  outline: none;
  border-color: #00674d;
  box-shadow: 0 0 0 2px rgba(0, 103, 77, 0.12);
}
.search-wrap {
  position: relative;
}
.search-icon {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: #6b7d77;
}
.search-input {
  padding-left: 32px;
}
.locked-division-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  background: #e6f4ee;
  color: #00523d;
  border: 1px solid #b5dacb;
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 600;
}

.summary-cards-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}
.summary-card {
  background: #ffffff;
  border: 1px solid #d9e4df;
  border-top-width: 3px;
  border-radius: 10px;
  padding: 12px 14px;
}
.summary-card.weight-low {
  border-top-color: #16a34a;
}
.summary-card.weight-medium {
  border-top-color: #0284c7;
}
.summary-card.weight-high {
  border-top-color: #d97706;
}
.summary-card.weight-very-high {
  border-top-color: #dc2626;
}
.summary-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.weight-pill {
  font-size: 12.5px;
  font-weight: 700;
  color: #0e211b;
}
.summary-count {
  font-size: 13px;
  font-weight: 700;
  color: #00674d;
}
.summary-desc {
  margin: 0;
  font-size: 12px;
  color: #546963;
  line-height: 1.38;
}

.mini-div-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 16px;
  padding: 10px 12px;
  background: #ffffff;
  border: 1px solid #d9e4df;
  border-radius: 10px;
}
.mini-div-label {
  font-size: 12px;
  font-weight: 600;
  color: #4b5e58;
}
.mini-div-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.mini-div-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid #d2e0da;
  background: #f8fbf9;
  color: #263932;
  font-size: 12px;
  cursor: pointer;
}
.mini-div-btn.active {
  background: #00674d;
  border-color: #00674d;
  color: #ffffff;
}
.mini-count {
  font-weight: 700;
  opacity: 0.85;
}

.state-box {
  background: #ffffff;
  border: 1px solid #d9e4df;
  border-radius: 12px;
  padding: 36px 20px;
  text-align: center;
  color: #4b5e58;
}
.empty-ic {
  color: #00674d;
  margin-bottom: 8px;
}
.empty-state h3 {
  margin: 0 0 6px;
  color: #0e211b;
}
.empty-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 14px;
}

.groups-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.weight-group-card {
  background: #ffffff;
  border: 1px solid #d9e4df;
  border-radius: 12px;
  overflow: hidden;
}
.group-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 16px;
  background: #f6faf8;
  border-bottom: 1px solid #e3ece8;
}
.group-title-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.group-badge {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 700;
}
.group-badge.weight-low {
  background: #dcfce7;
  color: #166534;
}
.group-badge.weight-medium {
  background: #e0f2fe;
  color: #075985;
}
.group-badge.weight-high {
  background: #fef3c7;
  color: #92400e;
}
.group-badge.weight-very-high {
  background: #fee2e2;
  color: #991b1b;
}
.group-subtitle {
  font-size: 12.5px;
  color: #4b5e58;
}
.group-empty {
  padding: 16px;
  font-size: 13px;
  color: #6b7d77;
}
.example-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.example-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  padding: 12px 16px;
  border-bottom: 1px solid #edf2ef;
}
.example-row:last-child {
  border-bottom: none;
}
.example-row.inactive {
  background: #f8f9fa;
  opacity: 0.72;
}
.example-main {
  flex: 1;
  min-width: 0;
}
.example-text-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.example-title {
  font-size: 13.8px;
  font-weight: 600;
  color: #0e211b;
  line-height: 1.4;
}
.scope-badge {
  font-size: 11.5px;
  font-weight: 600;
  background: #edf5f1;
  color: #00523d;
  border: 1px solid #c6e0d4;
  border-radius: 6px;
  padding: 1px 7px;
}
.inactive-badge {
  font-size: 11.5px;
  font-weight: 600;
  background: #f1f5f9;
  color: #475569;
  border-radius: 6px;
  padding: 1px 7px;
}
.example-hint {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: #546963;
}
.example-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.btn-icon {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 9px;
  border-radius: 7px;
  border: 1px solid #d4e0db;
  background: #ffffff;
  color: #263932;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.btn-icon:hover {
  background: #f2f7f5;
}
.btn-icon-danger {
  color: #b91c1c;
  border-color: #fecaca;
}
.btn-icon-danger:hover {
  background: #fef2f2;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 20, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 90;
}
.modal-box {
  width: 100%;
  max-width: 580px;
  background: #ffffff;
  border-radius: 14px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.22);
  overflow: hidden;
}
.modal-box.modal-sm {
  max-width: 440px;
}
.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 18px;
  border-bottom: 1px solid #e4ece8;
}
.modal-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}
.modal-ic {
  color: #00674d;
}
.modal-header h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: #0e211b;
}
.close-btn {
  background: none;
  border: none;
  color: #546963;
  cursor: pointer;
  padding: 4px;
}
.modal-form {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.modal-error {
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #991b1b;
  border-radius: 8px;
  padding: 9px 12px;
  font-size: 13px;
}
.form-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.form-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.form-group label {
  font-size: 12.5px;
  font-weight: 600;
  color: #263932;
}
.modal-body-text {
  padding: 16px 18px 8px;
  font-size: 13.5px;
  color: #263932;
}
.delete-quote {
  background: #f8faf9;
  border-left: 3px solid #cbd8d2;
  padding: 8px 10px;
  font-weight: 600;
  margin-top: 8px;
}
.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 18px 16px;
  border-top: 1px solid #edf2ef;
}
.mono-num {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 960px) {
  .toolbar-grid,
  .summary-cards-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .toolbar-grid,
  .summary-cards-grid,
  .form-row {
    grid-template-columns: 1fr;
  }
  .example-row {
    flex-direction: column;
  }
}
</style>
