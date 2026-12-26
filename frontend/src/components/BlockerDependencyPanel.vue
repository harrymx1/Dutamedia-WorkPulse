<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';
import {
  GitBranch,
  Link2,
  Pencil,
  Plus,
  Trash2,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Clock,
  X,
} from 'lucide-vue-next';
import { apiClient, ApiError } from '../api/client';
import { getBlockerStatusLabel, parseBlockerTextParts } from '../utils/blockerStatus';

export interface DependencyEdgeItem {
  id: string;
  blockerId: string;
  dependsOnBlockerId: string;
  relationType: 'BLOCKS' | 'RELATED';
  note?: string | null;
  createdAt?: string;
  dependsOnBlocker?: {
    id: string;
    description: string;
    status: string;
    severity: string;
    type?: string;
    raisedBy?: { id: string; fullName: string } | null;
    assignedOwner?: { id: string; fullName: string } | null;
  };
  blocker?: {
    id: string;
    description: string;
    status: string;
    severity: string;
    type?: string;
    raisedBy?: { id: string; fullName: string } | null;
    assignedOwner?: { id: string; fullName: string } | null;
  };
}

interface CandidateTicketOption {
  id: string;
  code: string;
  description: string;
  severity: string;
  status: string;
  assignedOwnerName?: string | null;
}

const props = withDefaults(
  defineProps<{
    ticketId: string;
    ticketTitle?: string;
    dependencies?: DependencyEdgeItem[];
    dependents?: DependencyEdgeItem[];
    canManage?: boolean;
    autoOpenAddForm?: boolean;
  }>(),
  {
    ticketTitle: '',
    dependencies: () => [],
    dependents: () => [],
    canManage: true,
    autoOpenAddForm: false,
  },
);

const emit = defineEmits<{
  (e: 'updated'): void;
  (e: 'select-ticket', ticketId: string): void;
}>();

const showAddForm = ref(false);
const loadingCandidates = ref(false);
const submitting = ref(false);
const removingId = ref<string | null>(null);
const editingEdgeId = ref<string | null>(null);
const editRelationType = ref<'BLOCKS' | 'RELATED'>('BLOCKS');
const editNote = ref('');
const savingEdit = ref(false);
const localError = ref<string | null>(null);
const candidates = ref<CandidateTicketOption[]>([]);

const selectedTargetId = ref('');
const selectedRelationType = ref<'BLOCKS' | 'RELATED'>('BLOCKS');
const linkNote = ref('');

const DONE_STATUSES = ['RESOLVED', 'CLOSED', 'ACCEPTED_RISK'];

const blockingPrerequisites = computed(() =>
  props.dependencies.filter((d) => d.relationType === 'BLOCKS'),
);

const relatedLinks = computed(() =>
  props.dependencies.filter((d) => d.relationType === 'RELATED'),
);

const waitingDependents = computed(() =>
  props.dependents.filter((d) => d.relationType === 'BLOCKS'),
);

const relatedByOthers = computed(() =>
  props.dependents.filter((d) => d.relationType === 'RELATED'),
);

const activePrerequisiteCount = computed(
  () =>
    blockingPrerequisites.value.filter(
      (d) => !DONE_STATUSES.includes(d.dependsOnBlocker?.status || ''),
    ).length,
);

const hasAnyLinks = computed(
  () =>
    blockingPrerequisites.value.length > 0 ||
    waitingDependents.value.length > 0 ||
    relatedLinks.value.length > 0 ||
    relatedByOthers.value.length > 0,
);

function getTicketTitle(description?: string) {
  return parseBlockerTextParts(description).title;
}

function isDone(status?: string) {
  return DONE_STATUSES.includes(status || '');
}

async function openAddForm() {
  localError.value = null;
  showAddForm.value = true;
  loadingCandidates.value = true;
  try {
    const res = await apiClient<CandidateTicketOption[]>(
      `/blockers/link-candidates?excludeId=${encodeURIComponent(props.ticketId)}`,
    );
    const alreadyIds = new Set(props.dependencies.map((d) => d.dependsOnBlockerId));
    candidates.value = (res.data || []).filter((c) => !alreadyIds.has(c.id));
  } catch (err: any) {
    localError.value =
      err instanceof ApiError ? err.message : 'Gagal memuat daftar tiket kendala.';
  } finally {
    loadingCandidates.value = false;
  }
}

function closeAddForm() {
  showAddForm.value = false;
  selectedTargetId.value = '';
  selectedRelationType.value = 'BLOCKS';
  linkNote.value = '';
  localError.value = null;
}

function openEditEdge(edge: DependencyEdgeItem) {
  localError.value = null;
  editingEdgeId.value = edge.id;
  editRelationType.value = edge.relationType === 'RELATED' ? 'RELATED' : 'BLOCKS';
  editNote.value = edge.note || '';
}

function cancelEditEdge() {
  editingEdgeId.value = null;
  editNote.value = '';
  localError.value = null;
}

async function submitEditEdge(edgeId: string) {
  localError.value = null;
  savingEdit.value = true;
  try {
    await apiClient(`/blockers/${props.ticketId}/dependencies/${edgeId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        relationType: editRelationType.value,
        note: editNote.value.trim() || null,
      }),
    });
    cancelEditEdge();
    emit('updated');
  } catch (err: any) {
    localError.value =
      err instanceof ApiError ? err.message : 'Gagal memperbarui keterkaitan kendala.';
  } finally {
    savingEdit.value = false;
  }
}

onMounted(() => {
  if (props.autoOpenAddForm && props.canManage && !hasAnyLinks.value) {
    void openAddForm();
  }
});

watch(
  () => props.ticketId,
  () => {
    closeAddForm();
    cancelEditEdge();
    candidates.value = [];
  },
);

async function submitLink() {
  if (!selectedTargetId.value) {
    localError.value = 'Pilih tiket kendala yang ingin ditautkan terlebih dahulu.';
    return;
  }
  localError.value = null;
  submitting.value = true;
  try {
    await apiClient(`/blockers/${props.ticketId}/dependencies`, {
      method: 'POST',
      body: JSON.stringify({
        dependsOnBlockerId: selectedTargetId.value,
        relationType: selectedRelationType.value,
        note: linkNote.value.trim() || undefined,
      }),
    });
    closeAddForm();
    emit('updated');
  } catch (err: any) {
    localError.value =
      err instanceof ApiError ? err.message : 'Gagal menautkan keterkaitan kendala.';
  } finally {
    submitting.value = false;
  }
}

async function removeLink(edgeId: string) {
  localError.value = null;
  removingId.value = edgeId;
  try {
    await apiClient(`/blockers/${props.ticketId}/dependencies/${edgeId}`, {
      method: 'DELETE',
    });
    emit('updated');
  } catch (err: any) {
    localError.value =
      err instanceof ApiError ? err.message : 'Gagal melepas keterkaitan kendala.';
  } finally {
    removingId.value = null;
  }
}
</script>

<template>
  <section
    v-if="canManage || hasAnyLinks"
    class="dep-panel"
    data-testid="blocker-dependency-panel"
  >
    <div class="dep-head">
      <div class="dep-title-row">
        <GitBranch :size="15" class="dep-icon" />
        <h4>Keterkaitan &amp; Dependensi Kendala</h4>
        <span v-if="activePrerequisiteCount > 0" class="dep-pill pill-warn">
          Menunggu {{ activePrerequisiteCount }} prasyarat aktif
        </span>
      </div>
      <button
        v-if="canManage && !showAddForm"
        type="button"
        class="btn-dep-add"
        data-testid="btn-open-add-dependency"
        @click="openAddForm"
      >
        <Plus :size="14" /> Tambah Keterkaitan
      </button>
    </div>

    <div v-if="localError" class="dep-error" role="alert">
      <AlertCircle :size="14" />
      <span>{{ localError }}</span>
    </div>

    <!-- Form Inline Tambah Keterkaitan -->
    <div v-if="showAddForm" class="dep-add-box">
      <div class="dep-add-top">
        <strong>Tautkan dengan Tiket Kendala Lain</strong>
        <button type="button" class="btn-icon-close" @click="closeAddForm">
          <X :size="15" />
        </button>
      </div>

      <div v-if="ticketTitle" class="dep-add-source" data-testid="dep-add-source-title">
        <span class="dep-add-source-label">Menautkan dari tiket aktif:</span>
        <strong>{{ ticketTitle }}</strong>
      </div>

      <div class="dep-relation-row">
        <label class="dep-radio-pill" :class="{ selected: selectedRelationType === 'BLOCKS' }">
          <input v-model="selectedRelationType" type="radio" value="BLOCKS" />
          <span>Menunggu kendala tersebut selesai dulu</span>
        </label>
        <label class="dep-radio-pill" :class="{ selected: selectedRelationType === 'RELATED' }">
          <input v-model="selectedRelationType" type="radio" value="RELATED" />
          <span>Sekadar berkaitan</span>
        </label>
      </div>

      <select
        v-model="selectedTargetId"
        class="dep-select"
        :disabled="loadingCandidates || submitting"
        data-testid="select-dependency-target"
      >
        <option value="">
          {{ loadingCandidates ? 'Memuat daftar kendala aktif...' : '-- Pilih Tiket Kendala --' }}
        </option>
        <option v-for="c in candidates" :key="c.id" :value="c.id">
          {{ getTicketTitle(c.description) }}{{ c.assignedOwnerName ? ` — Penanggung Jawab: ${c.assignedOwnerName}` : '' }} ({{ getBlockerStatusLabel(c.status) }})
        </option>
      </select>

      <input
        v-model="linkNote"
        type="text"
        class="dep-note-input"
        placeholder="Catatan singkat hubungan (opsional, mis. Menunggu server staging menyala dulu)"
        @keydown.enter.prevent
      />

      <div class="dep-add-actions">
        <button type="button" class="btn-dep-cancel" @click="closeAddForm">Batal</button>
        <button
          type="button"
          class="btn-dep-save"
          :disabled="submitting || !selectedTargetId"
          data-testid="btn-submit-dependency"
          @click="submitLink"
        >
          {{ submitting ? 'Menyimpan...' : 'Simpan Keterkaitan' }}
        </button>
      </div>
    </div>

    <!-- Daftar Kosong -->
    <p
      v-if="
        blockingPrerequisites.length === 0 &&
        waitingDependents.length === 0 &&
        relatedLinks.length === 0 &&
        relatedByOthers.length === 0 &&
        !showAddForm
      "
      class="dep-empty"
    >
      Belum ada keterkaitan dengan tiket kendala lain. Tautkan jika tiket ini menunggu atau berhubungan dengan kendala lain.
    </p>

    <!-- 1. Menunggu Prasyarat (BLOCKS) -->
    <div v-if="blockingPrerequisites.length > 0" class="dep-group">
      <div class="dep-group-label is-wait">
        <Clock :size="13" />
        <span>Sedang Menunggu Kendala Lain ({{ blockingPrerequisites.length }})</span>
      </div>
      <div class="dep-list">
        <div v-for="edge in blockingPrerequisites" :key="edge.id" class="dep-item-wrap">
          <div class="dep-item">
            <button
              type="button"
              class="dep-item-main"
              @click="emit('select-ticket', edge.dependsOnBlockerId)"
            >
              <div class="dep-item-content">
                <div class="dep-item-top">
                  <CheckCircle2 v-if="isDone(edge.dependsOnBlocker?.status)" :size="14" class="ic-done" />
                  <Clock v-else :size="14" class="ic-wait" />
                  <span class="dep-text">{{ getTicketTitle(edge.dependsOnBlocker?.description) }}</span>
                  <span class="dep-st-badge" :class="isDone(edge.dependsOnBlocker?.status) ? 'st-done' : 'st-open'">
                    {{ getBlockerStatusLabel(edge.dependsOnBlocker?.status) }}
                  </span>
                </div>
                <div class="dep-item-people">
                  <span v-if="edge.dependsOnBlocker?.raisedBy?.fullName">
                    Pelapor: <strong>{{ edge.dependsOnBlocker.raisedBy.fullName }}</strong> ·
                  </span>
                  <span>
                    Penanggung Jawab:
                    <strong>{{ edge.dependsOnBlocker?.assignedOwner?.fullName || 'Belum ditugaskan' }}</strong>
                  </span>
                </div>
                <div v-if="edge.note" class="dep-item-note">Catatan: {{ edge.note }}</div>
              </div>
              <ArrowRight :size="14" class="dep-arrow" />
            </button>
            <button
              v-if="canManage"
              type="button"
              class="btn-dep-edit"
              :disabled="savingEdit"
              :data-testid="`btn-edit-dependency-${edge.id}`"
              title="Ubah keterkaitan"
              @click="openEditEdge(edge)"
            >
              <Pencil :size="13" />
            </button>
            <button
              v-if="canManage"
              type="button"
              class="btn-dep-remove"
              :disabled="removingId === edge.id"
              title="Lepas keterkaitan"
              @click="removeLink(edge.id)"
            >
              <Trash2 :size="13" />
            </button>
          </div>
          <div v-if="editingEdgeId === edge.id" class="dep-edit-box" :data-testid="`edit-dependency-box-${edge.id}`">
            <div class="dep-relation-row">
              <label class="dep-radio-pill" :class="{ selected: editRelationType === 'BLOCKS' }">
                <input v-model="editRelationType" type="radio" value="BLOCKS" />
                <span>Menunggu kendala tersebut selesai dulu</span>
              </label>
              <label class="dep-radio-pill" :class="{ selected: editRelationType === 'RELATED' }">
                <input v-model="editRelationType" type="radio" value="RELATED" />
                <span>Sekadar berkaitan</span>
              </label>
            </div>
            <input
              v-model="editNote"
              type="text"
              class="dep-note-input"
              placeholder="Catatan singkat hubungan (opsional)..."
              @keydown.enter.prevent="submitEditEdge(edge.id)"
            />
            <div class="dep-add-actions">
              <button type="button" class="btn-dep-cancel" @click="cancelEditEdge">Batal</button>
              <button
                type="button"
                class="btn-dep-save"
                :disabled="savingEdit"
                :data-testid="`btn-save-edit-dependency-${edge.id}`"
                @click="submitEditEdge(edge.id)"
              >
                {{ savingEdit ? 'Menyimpan...' : 'Simpan Perubahan' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 2. Ditunggu oleh Tiket Lain (Dependents) -->
    <div v-if="waitingDependents.length > 0" class="dep-group">
      <div class="dep-group-label is-downstream">
        <GitBranch :size="13" />
        <span>Sedang Ditunggu oleh Kendala Lain ({{ waitingDependents.length }})</span>
      </div>
      <div class="dep-list">
        <div v-for="edge in waitingDependents" :key="edge.id" class="dep-item dep-item-downstream">
          <button
            type="button"
            class="dep-item-main"
            @click="emit('select-ticket', edge.blockerId)"
          >
            <div class="dep-item-content">
              <div class="dep-item-top">
                <GitBranch :size="14" class="ic-down" />
                <span class="dep-text">{{ getTicketTitle(edge.blocker?.description) }}</span>
                <span class="dep-st-badge" :class="isDone(edge.blocker?.status) ? 'st-done' : 'st-open'">
                  {{ getBlockerStatusLabel(edge.blocker?.status) }}
                </span>
              </div>
              <div class="dep-item-people">
                <span v-if="edge.blocker?.raisedBy?.fullName">
                  Pelapor: <strong>{{ edge.blocker.raisedBy.fullName }}</strong> ·
                </span>
                <span>
                  Penanggung Jawab:
                  <strong>{{ edge.blocker?.assignedOwner?.fullName || 'Belum ditugaskan' }}</strong>
                </span>
              </div>
              <div v-if="edge.note" class="dep-item-note">Catatan: {{ edge.note }}</div>
            </div>
            <ArrowRight :size="14" class="dep-arrow" />
          </button>
        </div>
      </div>
    </div>

    <!-- 3. Sekadar Berkaitan (RELATED) -->
    <div v-if="relatedLinks.length > 0 || relatedByOthers.length > 0" class="dep-group">
      <div class="dep-group-label is-related">
        <Link2 :size="13" />
        <span>Sekadar Berkaitan ({{ relatedLinks.length + relatedByOthers.length }})</span>
      </div>
      <div class="dep-list">
        <div v-for="edge in relatedLinks" :key="edge.id" class="dep-item-wrap">
          <div class="dep-item">
            <button
              type="button"
              class="dep-item-main"
              @click="emit('select-ticket', edge.dependsOnBlockerId)"
            >
              <div class="dep-item-content">
                <div class="dep-item-top">
                  <Link2 :size="14" class="ic-rel" />
                  <span class="dep-text">{{ getTicketTitle(edge.dependsOnBlocker?.description) }}</span>
                  <span class="dep-st-badge st-rel">
                    {{ getBlockerStatusLabel(edge.dependsOnBlocker?.status) }}
                  </span>
                </div>
                <div class="dep-item-people">
                  <span v-if="edge.dependsOnBlocker?.raisedBy?.fullName">
                    Pelapor: <strong>{{ edge.dependsOnBlocker.raisedBy.fullName }}</strong> ·
                  </span>
                  <span>
                    Penanggung Jawab:
                    <strong>{{ edge.dependsOnBlocker?.assignedOwner?.fullName || 'Belum ditugaskan' }}</strong>
                  </span>
                </div>
                <div v-if="edge.note" class="dep-item-note">Catatan: {{ edge.note }}</div>
              </div>
              <ArrowRight :size="14" class="dep-arrow" />
            </button>
            <button
              v-if="canManage"
              type="button"
              class="btn-dep-edit"
              :disabled="savingEdit"
              :data-testid="`btn-edit-dependency-${edge.id}`"
              title="Ubah keterkaitan"
              @click="openEditEdge(edge)"
            >
              <Pencil :size="13" />
            </button>
            <button
              v-if="canManage"
              type="button"
              class="btn-dep-remove"
              :disabled="removingId === edge.id"
              title="Lepas keterkaitan"
              @click="removeLink(edge.id)"
            >
              <Trash2 :size="13" />
            </button>
          </div>
          <div v-if="editingEdgeId === edge.id" class="dep-edit-box" :data-testid="`edit-dependency-box-${edge.id}`">
            <div class="dep-relation-row">
              <label class="dep-radio-pill" :class="{ selected: editRelationType === 'BLOCKS' }">
                <input v-model="editRelationType" type="radio" value="BLOCKS" />
                <span>Menunggu kendala tersebut selesai dulu</span>
              </label>
              <label class="dep-radio-pill" :class="{ selected: editRelationType === 'RELATED' }">
                <input v-model="editRelationType" type="radio" value="RELATED" />
                <span>Sekadar berkaitan</span>
              </label>
            </div>
            <input
              v-model="editNote"
              type="text"
              class="dep-note-input"
              placeholder="Catatan singkat hubungan (opsional)..."
              @keydown.enter.prevent="submitEditEdge(edge.id)"
            />
            <div class="dep-add-actions">
              <button type="button" class="btn-dep-cancel" @click="cancelEditEdge">Batal</button>
              <button
                type="button"
                class="btn-dep-save"
                :disabled="savingEdit"
                :data-testid="`btn-save-edit-dependency-${edge.id}`"
                @click="submitEditEdge(edge.id)"
              >
                {{ savingEdit ? 'Menyimpan...' : 'Simpan Perubahan' }}
              </button>
            </div>
          </div>
        </div>

        <div v-for="edge in relatedByOthers" :key="`rev-${edge.id}`" class="dep-item">
          <button
            type="button"
            class="dep-item-main"
            @click="emit('select-ticket', edge.blockerId)"
          >
            <div class="dep-item-content">
              <div class="dep-item-top">
                <Link2 :size="14" class="ic-rel" />
                <span class="dep-text">{{ getTicketTitle(edge.blocker?.description) }}</span>
                <span class="dep-st-badge st-rel">
                  {{ getBlockerStatusLabel(edge.blocker?.status) }}
                </span>
              </div>
              <div class="dep-item-people">
                <span v-if="edge.blocker?.raisedBy?.fullName">
                  Pelapor: <strong>{{ edge.blocker.raisedBy.fullName }}</strong> ·
                </span>
                <span>
                  Penanggung Jawab:
                  <strong>{{ edge.blocker?.assignedOwner?.fullName || 'Belum ditugaskan' }}</strong>
                </span>
              </div>
              <div v-if="edge.note" class="dep-item-note">Catatan: {{ edge.note }}</div>
            </div>
            <ArrowRight :size="14" class="dep-arrow" />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.dep-panel {
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 12px 14px;
  background: #f8fafc;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dep-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.dep-title-row {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.dep-icon {
  color: #059669;
}

.dep-title-row h4 {
  margin: 0;
  font-size: 0.88rem;
  color: #0f172a;
}

.dep-pill {
  font-size: 0.7rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
}

.pill-warn {
  background: #fef3c7;
  color: #92400e;
}

.dep-item-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.btn-dep-edit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #00674d;
  cursor: pointer;
  flex-shrink: 0;
}

.btn-dep-edit:hover:not(:disabled) {
  background: #e6f4ee;
  border-color: #00674d;
}

.dep-edit-box {
  background: #ffffff;
  border: 1px solid #a9c7bc;
  border-radius: 8px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.btn-dep-add {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 7px;
  border: 1px solid #B7DEC9;
  background: #F2FAF6;
  color: #00674D;
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-dep-add:hover {
  background: #E6F4EE;
}

.dep-error {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  color: #b91c1c;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 7px;
  padding: 7px 10px;
}

.dep-add-box {
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 9px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.dep-add-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.82rem;
}

.dep-add-source {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 5px;
  padding: 6px 9px;
  border-radius: 7px;
  background: #F2FAF6;
  border: 1px solid #CFE6DC;
  font-size: 0.77rem;
  color: #0E211B;
}

.dep-add-source-label {
  color: #47655B;
}

.btn-icon-close {
  border: none;
  background: transparent;
  cursor: pointer;
  color: #64748b;
}

.dep-relation-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.dep-radio-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 7px;
  border: 1px solid #cbd5e1;
  font-size: 0.78rem;
  cursor: pointer;
}

.dep-radio-pill.selected {
  border-color: #00674D;
  background: #E6F4EE;
  color: #00674D;
  font-weight: 600;
}

.dep-select,
.dep-note-input {
  padding: 7px 10px;
  border: 1px solid #cbd5e1;
  border-radius: 7px;
  font-size: 0.8rem;
  background: #ffffff;
}

.dep-add-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.btn-dep-cancel {
  padding: 6px 12px;
  border-radius: 7px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  font-size: 0.78rem;
  cursor: pointer;
}

.btn-dep-save {
  padding: 6px 12px;
  border-radius: 7px;
  border: none;
  background: #00674D;
  color: #ffffff;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-dep-save:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.dep-empty {
  margin: 0;
  font-size: 0.78rem;
  color: #64748b;
  font-style: italic;
}

.dep-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.dep-group-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  font-weight: 700;
  color: #334155;
  margin-top: 2px;
}

.dep-group-label.is-wait {
  color: #92400E;
}

.dep-group-label.is-downstream {
  color: #C2410C;
}

.dep-group-label.is-related {
  color: #475569;
}

.dep-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dep-item {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #ffffff;
  border: 1px solid #DCE7E2;
  border-radius: 8px;
  padding: 9px 11px;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.dep-item:hover {
  border-color: #9BC7B7;
  background: #FAFCFB;
}

.dep-item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  background: transparent;
  border: none;
  padding: 0;
  text-align: left;
  cursor: pointer;
}

.dep-item-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dep-item-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.dep-text {
  font-size: 0.84rem;
  font-weight: 700;
  color: #0E211B;
  line-height: 1.35;
}

.dep-item-people {
  font-size: 0.76rem;
  color: #475B54;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding-left: 21px;
}

.dep-item-people strong {
  color: #0E211B;
  font-weight: 600;
}

.dep-item-note {
  font-size: 0.74rem;
  color: #5C6E68;
  padding-left: 21px;
  font-style: italic;
}

.dep-st-badge {
  font-size: 0.68rem;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  flex-shrink: 0;
}

.st-open {
  background: #fef3c7;
  color: #92400e;
}

.st-done {
  background: #dcfce7;
  color: #166534;
}

.st-rel {
  background: #e2e8f0;
  color: #334155;
}

.ic-done {
  color: #16a34a;
  flex-shrink: 0;
}

.ic-wait {
  color: #d97706;
  flex-shrink: 0;
}

.ic-down {
  color: #C2410C;
  flex-shrink: 0;
}

.ic-rel {
  color: #64748b;
  flex-shrink: 0;
}

.dep-arrow {
  color: #94a3b8;
  flex-shrink: 0;
}

.btn-dep-remove {
  border: none;
  background: transparent;
  color: #94a3b8;
  cursor: pointer;
  padding: 4px;
  border-radius: 5px;
}

.btn-dep-remove:hover {
  color: #dc2626;
  background: #fef2f2;
}
</style>
