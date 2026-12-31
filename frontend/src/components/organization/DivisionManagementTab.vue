<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import {
  useDivisionsStore,
  type OrganizationDivisionItem,
} from '../../stores/divisions';
import { Plus, Pencil, Trash2, Power, ShieldCheck, Layers } from 'lucide-vue-next';

const emit = defineEmits<{
  (e: 'notify', message: string, isError?: boolean): void;
  (e: 'changed'): void;
}>();

const divisionsStore = useDivisionsStore();

const searchQuery = ref('');
const statusFilter = ref<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

const showFormModal = ref(false);
const editingDivision = ref<OrganizationDivisionItem | null>(null);
const saving = ref(false);
const formError = ref('');

const form = ref({
  name: '',
  shortCode: '',
  description: '',
  sortOrder: '' as string | number,
});

const confirmActionModal = ref<{
  open: boolean;
  mode: 'deactivate' | 'reactivate' | 'delete';
  division: OrganizationDivisionItem | null;
}>({
  open: false,
  mode: 'deactivate',
  division: null,
});
const confirming = ref(false);

const filteredDivisions = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return divisionsStore.adminDivisions.filter((d) => {
    if (statusFilter.value === 'ACTIVE' && !d.isActive) return false;
    if (statusFilter.value === 'INACTIVE' && d.isActive) return false;
    if (q) {
      const matchName = d.name.toLowerCase().includes(q);
      const matchShort = (d.shortCode || '').toLowerCase().includes(q);
      const matchDesc = (d.description || '').toLowerCase().includes(q);
      if (!matchName && !matchShort && !matchDesc) return false;
    }
    return true;
  });
});

const activeCount = computed(
  () => divisionsStore.adminDivisions.filter((d) => d.isActive).length,
);

onMounted(() => {
  divisionsStore.fetchAdminDivisions().catch(() => {
    emit('notify', 'Gagal memuat daftar divisi perusahaan.', true);
  });
});

function openCreateModal() {
  editingDivision.value = null;
  formError.value = '';
  const maxSort = divisionsStore.adminDivisions.reduce(
    (acc, d) => Math.max(acc, Number(d.sortOrder || 0)),
    0,
  );
  form.value = {
    name: '',
    shortCode: '',
    description: '',
    sortOrder: maxSort + 10,
  };
  showFormModal.value = true;
}

function openEditModal(div: OrganizationDivisionItem) {
  editingDivision.value = div;
  formError.value = '';
  form.value = {
    name: div.name,
    shortCode: div.shortCode || '',
    description: div.description || '',
    sortOrder: div.sortOrder ?? 100,
  };
  showFormModal.value = true;
}

function closeFormModal() {
  showFormModal.value = false;
  editingDivision.value = null;
  formError.value = '';
}

async function submitForm() {
  const cleanName = form.value.name.trim();
  if (cleanName.length < 2) {
    formError.value = 'Nama divisi minimal 2 karakter.';
    return;
  }

  saving.value = true;
  formError.value = '';
  try {
    const parsedSort =
      form.value.sortOrder !== '' && form.value.sortOrder !== null
        ? Number(form.value.sortOrder)
        : undefined;

    if (editingDivision.value) {
      await divisionsStore.updateDivision(editingDivision.value.id, {
        name: cleanName,
        shortCode: form.value.shortCode.trim() || null,
        description: form.value.description.trim() || null,
        ...(parsedSort !== undefined && !Number.isNaN(parsedSort)
          ? { sortOrder: parsedSort }
          : {}),
      });
      emit('notify', `Divisi "${cleanName}" berhasil diperbarui dan disinkronkan ke seluruh layar.`);
    } else {
      await divisionsStore.createDivision({
        name: cleanName,
        shortCode: form.value.shortCode.trim() || undefined,
        description: form.value.description.trim() || undefined,
        ...(parsedSort !== undefined && !Number.isNaN(parsedSort)
          ? { sortOrder: parsedSort }
          : {}),
      });
      emit('notify', `Divisi "${cleanName}" berhasil ditambahkan.`);
    }
    closeFormModal();
    emit('changed');
  } catch (err: any) {
    formError.value = err?.message || 'Gagal menyimpan data divisi.';
  } finally {
    saving.value = false;
  }
}

function openConfirmAction(
  mode: 'deactivate' | 'reactivate' | 'delete',
  division: OrganizationDivisionItem,
) {
  confirmActionModal.value = { open: true, mode, division };
}

function closeConfirmAction() {
  confirmActionModal.value = { open: false, mode: 'deactivate', division: null };
}

async function executeConfirmAction() {
  const target = confirmActionModal.value.division;
  if (!target) return;

  confirming.value = true;
  try {
    if (confirmActionModal.value.mode === 'deactivate') {
      await divisionsStore.updateDivision(target.id, { isActive: false });
      emit('notify', `Divisi "${target.name}" berhasil dinonaktifkan. Riwayat lama tetap utuh.`);
    } else if (confirmActionModal.value.mode === 'reactivate') {
      await divisionsStore.updateDivision(target.id, { isActive: true });
      emit('notify', `Divisi "${target.name}" berhasil diaktifkan kembali.`);
    } else {
      await divisionsStore.deleteDivision(target.id);
      emit('notify', `Divisi "${target.name}" berhasil dihapus permanen.`);
    }
    closeConfirmAction();
    emit('changed');
  } catch (err: any) {
    emit('notify', err?.message || 'Aksi divisi gagal diproses.', true);
    closeConfirmAction();
  } finally {
    confirming.value = false;
  }
}

function formatActiveUsageSummary(div: OrganizationDivisionItem): string {
  const u = div.usage;
  if (!u) return '-';
  const parts: string[] = [];
  if (u.activeAssignments > 0) parts.push(`${u.activeAssignments} karyawan`);
  if (u.activePositions > 0) parts.push(`${u.activePositions} posisi`);
  if (u.activeProjects > 0) parts.push(`${u.activeProjects} proyek`);
  if (u.activeTempReviewers > 0) parts.push(`${u.activeTempReviewers} reviewer sementara`);
  if (u.activeBlockerCategories > 0) parts.push(`${u.activeBlockerCategories} kategori Blocker`);
  return parts.length > 0 ? parts.join(' · ') : 'Belum dipakai data aktif';
}
</script>

<template>
  <section class="division-tab" data-testid="division-management-tab">
    <div class="tab-toolbar">
      <div class="toolbar-filters">
        <input
          v-model="searchQuery"
          type="text"
          class="search-input"
          placeholder="Cari nama divisi atau kode singkat..."
          data-testid="division-search-input"
        />
        <select v-model="statusFilter" class="filter-select" data-testid="division-status-filter">
          <option value="ALL">Semua Status ({{ divisionsStore.adminDivisions.length }})</option>
          <option value="ACTIVE">Aktif ({{ activeCount }})</option>
          <option value="INACTIVE">
            Nonaktif ({{ divisionsStore.adminDivisions.length - activeCount }})
          </option>
        </select>
      </div>
      <button
        type="button"
        class="btn-primary"
        data-testid="btn-add-division"
        @click="openCreateModal"
      >
        <Plus :size="16" />
        <span>Tambah Divisi</span>
      </button>
    </div>

    <div v-if="divisionsStore.adminLoading" class="state-box">
      Memuat daftar divisi perusahaan...
    </div>

    <div v-else-if="filteredDivisions.length === 0" class="state-box empty">
      <Layers :size="26" />
      <p>Tidak ada divisi yang cocok dengan pencarian Anda.</p>
    </div>

    <div v-else class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th style="width: 72px">Urutan</th>
            <th>Nama Divisi</th>
            <th>Status</th>
            <th>Pemakaian Aktif &amp; Riwayat</th>
            <th style="width: 240px; text-align: right">Aksi</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="div in filteredDivisions"
            :key="div.id"
            :class="{ 'row-inactive': !div.isActive }"
            :data-testid="`division-row-${div.code}`"
          >
            <td class="col-sort">{{ div.sortOrder }}</td>
            <td>
              <div class="div-name-row">
                <strong class="div-name">{{ div.name }}</strong>
                <span v-if="div.shortCode" class="short-badge">{{ div.shortCode }}</span>
                <span v-if="div.isSystemProtected" class="protected-badge" title="Divisi inti sistem tidak dapat dihapus atau dinonaktifkan">
                  <ShieldCheck :size="12" />
                  Dilindungi Sistem
                </span>
              </div>
              <p v-if="div.description" class="div-desc">{{ div.description }}</p>
            </td>
            <td>
              <span class="status-pill" :class="div.isActive ? 'active' : 'inactive'">
                {{ div.isActive ? 'Aktif' : 'Nonaktif' }}
              </span>
            </td>
            <td>
              <div class="usage-active">{{ formatActiveUsageSummary(div) }}</div>
              <div v-if="div.usage && div.usage.totalHistoricalUsage > 0" class="usage-history">
                Riwayat &amp; referensi tersimpan: {{ div.usage.totalHistoricalUsage }} catatan
              </div>
            </td>
            <td class="col-actions">
              <div class="action-group">
                <button
                  type="button"
                  class="btn-sm btn-ghost"
                  :data-testid="`btn-edit-division-${div.code}`"
                  @click="openEditModal(div)"
                >
                  <Pencil :size="14" />
                  <span>Ubah</span>
                </button>

                <button
                  v-if="div.isActive"
                  type="button"
                  class="btn-sm btn-amber"
                  :disabled="div.isSystemProtected || (div.usage && !div.usage.canDeactivate)"
                  :title="
                    div.usage && !div.usage.canDeactivate
                      ? div.usage.deactivateBlockReasons.join(' ')
                      : 'Nonaktifkan divisi'
                  "
                  :data-testid="`btn-deactivate-division-${div.code}`"
                  @click="openConfirmAction('deactivate', div)"
                >
                  <Power :size="14" />
                  <span>Nonaktifkan</span>
                </button>

                <button
                  v-else
                  type="button"
                  class="btn-sm btn-green"
                  :data-testid="`btn-reactivate-division-${div.code}`"
                  @click="openConfirmAction('reactivate', div)"
                >
                  <Power :size="14" />
                  <span>Aktifkan</span>
                </button>

                <button
                  type="button"
                  class="btn-sm btn-danger"
                  :disabled="div.isSystemProtected || (div.usage && !div.usage.canDelete)"
                  :title="
                    div.usage && !div.usage.canDelete
                      ? div.usage.deleteBlockReasons.join(' ')
                      : 'Hapus permanen divisi yang belum pernah dipakai'
                  "
                  :data-testid="`btn-delete-division-${div.code}`"
                  @click="openConfirmAction('delete', div)"
                >
                  <Trash2 :size="14" />
                  <span>Hapus</span>
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Modal Tambah / Ubah Divisi -->
    <div v-if="showFormModal" class="modal-backdrop" @click.self="closeFormModal">
      <div class="modal-card" role="dialog" aria-modal="true" data-testid="division-form-modal">
        <div class="modal-head">
          <h3>{{ editingDivision ? 'Ubah Divisi' : 'Tambah Divisi Baru' }}</h3>
          <button type="button" class="btn-close" aria-label="Tutup" @click="closeFormModal">×</button>
        </div>

        <form class="modal-body" @submit.prevent="submitForm">
          <div v-if="formError" class="form-error">{{ formError }}</div>

          <div class="field-group">
            <label for="div-name">Nama Divisi <span class="req">*</span></label>
            <input
              id="div-name"
              v-model="form.name"
              type="text"
              class="input-control"
              placeholder="Contoh: Marketing & Branding"
              maxlength="120"
              required
              data-testid="input-division-name"
            />
            <span class="field-hint">
              Mengubah nama divisi otomatis memperbarui label di seluruh layar tanpa memutus data laporan lama.
            </span>
          </div>

          <div class="field-row-2">
            <div class="field-group">
              <label for="div-short">Kode Singkat (Opsional)</label>
              <input
                id="div-short"
                v-model="form.shortCode"
                type="text"
                class="input-control"
                placeholder="Contoh: MKT"
                maxlength="20"
                data-testid="input-division-short-code"
              />
            </div>

            <div class="field-group">
              <label for="div-sort">Urutan Tampilan (Opsional)</label>
              <input
                id="div-sort"
                v-model="form.sortOrder"
                type="number"
                min="0"
                max="9999"
                class="input-control"
                data-testid="input-division-sort-order"
              />
            </div>
          </div>

          <div class="field-group">
            <label for="div-desc">Keterangan Singkat (Opsional)</label>
            <textarea
              id="div-desc"
              v-model="form.description"
              rows="3"
              class="input-control"
              placeholder="Ringkasan tanggung jawab utama divisi ini..."
              maxlength="500"
              data-testid="input-division-description"
            />
          </div>

          <div class="modal-foot">
            <button type="button" class="btn-secondary" @click="closeFormModal">Batal</button>
            <button
              type="submit"
              class="btn-primary"
              :disabled="saving"
              data-testid="btn-save-division"
            >
              {{ saving ? 'Menyimpan...' : editingDivision ? 'Simpan Perubahan' : 'Tambah Divisi' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal Konfirmasi Nonaktifkan / Aktifkan / Hapus -->
    <div
      v-if="confirmActionModal.open && confirmActionModal.division"
      class="modal-backdrop"
      @click.self="closeConfirmAction"
    >
      <div class="modal-card modal-sm" role="dialog" aria-modal="true" data-testid="division-confirm-modal">
        <div class="modal-head">
          <h3>
            {{
              confirmActionModal.mode === 'delete'
                ? 'Hapus Divisi Permanen'
                : confirmActionModal.mode === 'deactivate'
                  ? 'Nonaktifkan Divisi'
                  : 'Aktifkan Kembali Divisi'
            }}
          </h3>
          <button type="button" class="btn-close" aria-label="Tutup" @click="closeConfirmAction">×</button>
        </div>
        <div class="modal-body">
          <p v-if="confirmActionModal.mode === 'delete'">
            Apakah Anda yakin ingin menghapus permanen divisi
            <strong>{{ confirmActionModal.division.name }}</strong>? Tindakan ini tidak dapat dibatalkan.
          </p>
          <p v-else-if="confirmActionModal.mode === 'deactivate'">
            Divisi <strong>{{ confirmActionModal.division.name }}</strong> akan disembunyikan dari daftar pilihan baru, tetapi seluruh data laporan dan riwayat lama tetap tampil utuh.
          </p>
          <p v-else>
            Aktifkan kembali divisi <strong>{{ confirmActionModal.division.name }}</strong> agar kembali muncul di seluruh daftar pilihan?
          </p>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn-secondary" @click="closeConfirmAction">Batal</button>
          <button
            type="button"
            :class="confirmActionModal.mode === 'delete' ? 'btn-danger-solid' : 'btn-primary'"
            :disabled="confirming"
            data-testid="btn-confirm-division-action"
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
.division-tab {
  display: flex;
  flex-direction: column;
  gap: 14px;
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
  gap: 10px;
  flex: 1;
  min-width: 240px;
  flex-wrap: wrap;
}
.search-input,
.filter-select {
  height: 38px;
  padding: 0 12px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  background: #FFFFFF;
  font-size: 13.5px;
  color: var(--color-text-primary, #0E211B);
}
.search-input {
  flex: 1;
  min-width: 200px;
}
.btn-primary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 38px;
  padding: 0 14px;
  border: none;
  border-radius: 8px;
  background: var(--color-brand-primary, #00674D);
  color: #FFFFFF;
  font-weight: 600;
  font-size: 13.5px;
  cursor: pointer;
}
.btn-primary:hover:not(:disabled) {
  background: #00543F;
}
.btn-secondary {
  height: 38px;
  padding: 0 14px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  background: #FFFFFF;
  color: var(--color-text-primary, #0E211B);
  font-weight: 600;
  font-size: 13.5px;
  cursor: pointer;
}
.btn-danger-solid {
  height: 38px;
  padding: 0 14px;
  border: none;
  border-radius: 8px;
  background: #DC2626;
  color: #FFFFFF;
  font-weight: 600;
  font-size: 13.5px;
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
  font-size: 13.5px;
}
.data-table th {
  text-align: left;
  padding: 11px 14px;
  background: #F4F8F6;
  color: var(--color-text-secondary, #5C6E68);
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
}
.data-table td {
  padding: 12px 14px;
  border-bottom: 1px solid #EDF3F0;
  vertical-align: top;
}
.row-inactive {
  opacity: 0.72;
  background: #FAFAFA;
}
.col-sort {
  font-weight: 600;
  color: var(--color-text-secondary, #5C6E68);
}
.div-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.div-name {
  color: var(--color-text-primary, #0E211B);
  font-size: 14px;
}
.short-badge {
  display: inline-flex;
  padding: 2px 7px;
  border-radius: 6px;
  background: #EFF5F2;
  color: #00674D;
  font-size: 11px;
  font-weight: 700;
}
.protected-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #ECFDF5;
  color: #047857;
  border: 1px solid #A7F3D0;
  font-size: 11px;
  font-weight: 600;
}
.div-desc {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--color-text-secondary, #5C6E68);
  line-height: 1.45;
}
.status-pill {
  display: inline-flex;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}
.status-pill.active {
  background: #DCFCE7;
  color: #166534;
}
.status-pill.inactive {
  background: #F1F5F9;
  color: #475569;
}
.usage-active {
  font-size: 13px;
  color: var(--color-text-primary, #0E211B);
  font-weight: 500;
}
.usage-history {
  margin-top: 3px;
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
}
.col-actions {
  text-align: right;
}
.action-group {
  display: inline-flex;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.btn-sm {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 30px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
}
.btn-sm:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.btn-ghost {
  background: #FFFFFF;
  border-color: var(--color-border-subtle, #DCE7E2);
  color: var(--color-text-primary, #0E211B);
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
  max-width: 520px;
  background: #FFFFFF;
  border-radius: 14px;
  overflow: hidden;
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
}
.field-row-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.field-hint {
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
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
