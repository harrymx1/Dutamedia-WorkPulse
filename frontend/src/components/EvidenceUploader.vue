<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';
import {
  Upload,
  Link as LinkIcon,
  FileText,
  Image as ImageIcon,
  Trash2,
  Link2,
  ExternalLink,
  Eye,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-vue-next';
import { apiClient, ApiError } from '../api/client';
import {
  type WorkEvidenceItem,
  fetchProtectedEvidenceBlobUrl,
  formatEvidenceFileSize,
  openProtectedEvidenceFile,
} from '../utils/evidenceUrl';

const props = withDefaults(
  defineProps<{
    stage: 'BEFORE' | 'AFTER';
    files: WorkEvidenceItem[];
    links: string[];
    noBeforeEvidenceDeclared?: boolean;
    allowNoBeforeDeclaration?: boolean;
    required?: boolean;
    disabled?: boolean;
    title?: string;
    hint?: string;
    legacyReferenceLink?: string;
  }>(),
  {
    noBeforeEvidenceDeclared: false,
    allowNoBeforeDeclaration: false,
    required: false,
    disabled: false,
    title: '',
    hint: '',
    legacyReferenceLink: '',
  },
);

const emit = defineEmits<{
  (e: 'update:files', value: WorkEvidenceItem[]): void;
  (e: 'update:links', value: string[]): void;
  (e: 'update:noBeforeEvidenceDeclared', value: boolean): void;
}>();

const fileInputRef = ref<HTMLInputElement | null>(null);
const linkInput = ref('');
const uploading = ref(false);
const localError = ref<string | null>(null);
const previewMap = ref<Record<string, string>>({});
const lightboxItem = ref<{ title: string; url: string } | null>(null);
const isDragOver = ref(false);
let dragDepth = 0;

const MAX_FILES = 3;
const MAX_LINKS = 3;
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_ACCEPT = '.jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.md,.markdown,.txt';
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.pdf', '.docx', '.xlsx', '.md', '.markdown', '.txt'];
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/markdown',
  'text/x-markdown',
]);

const hasAnyEvidence = computed(
  () =>
    props.files.length > 0 ||
    props.links.length > 0 ||
    Boolean(props.legacyReferenceLink && props.legacyReferenceLink.trim().length > 0),
);

const isSatisfied = computed(
  () =>
    !props.required ||
    hasAnyEvidence.value ||
    (props.allowNoBeforeDeclaration && props.noBeforeEvidenceDeclared),
);

const resolvedTitle = computed(() => {
  if (props.title) return props.title;
  return props.stage === 'BEFORE'
    ? 'Bukti Kondisi Sebelum (Before)'
    : 'Bukti Hasil Penyelesaian (After)';
});

const resolvedHint = computed(() => {
  if (props.hint) return props.hint;
  return props.stage === 'BEFORE'
    ? 'Pilih file, seret gambar/berkas ke kotak ini, atau tempel screenshot (Ctrl+V) — JPG/PNG/WEBP/PDF/DOCX/XLSX/MD/TXT maks. 5 MB, atau tempel tautan tiket/PR.'
    : 'Pilih file, seret gambar/berkas ke kotak ini, atau tempel screenshot hasil (Ctrl+V) — JPG/PNG/WEBP/PDF/DOCX/XLSX/MD/TXT maks. 5 MB, atau tempel tautan PR/dokumen.';
});

async function hydrateThumbnails(items: WorkEvidenceItem[]) {
  for (const item of items) {
    if (item.isImage && item.downloadUrl && !previewMap.value[item.id]) {
      const url = await fetchProtectedEvidenceBlobUrl(item.downloadUrl);
      if (url) {
        previewMap.value = { ...previewMap.value, [item.id]: url };
      }
    }
  }
}

watch(
  () => props.files,
  (list) => {
    void hydrateThumbnails(list);
  },
  { immediate: true, deep: true },
);

onMounted(() => {
  void hydrateThumbnails(props.files);
});

function triggerFileDialog() {
  if (props.disabled || uploading.value || props.files.length >= MAX_FILES) return;
  fileInputRef.value?.click();
}

function isSupportedEvidenceFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime && ALLOWED_MIME_TYPES.has(mime)) return true;
  const lowerName = (file.name || '').toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
}

function normalizeClipboardFile(file: File): File {
  const genericNames = new Set(['', 'image.png', 'image.jpg', 'image.jpeg', 'image.webp', 'blob']);
  const lower = (file.name || '').trim().toLowerCase();
  if (!genericNames.has(lower)) return file;
  const extByMime: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'application/pdf': 'pdf',
  };
  const ext = extByMime[(file.type || '').toLowerCase()] || 'png';
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('');
  return new File([file], `screenshot-${stamp}.${ext}`, {
    type: file.type || 'image/png',
    lastModified: Date.now(),
  });
}

async function uploadFiles(selected: File[], options: { fromClipboard?: boolean } = {}) {
  if (props.disabled || uploading.value || selected.length === 0) return;

  localError.value = null;
  const remainingSlots = MAX_FILES - props.files.length;
  if (remainingSlots <= 0) {
    localError.value = `Maksimal ${MAX_FILES} berkas bukti per tahap.`;
    return;
  }

  const toUpload = selected.slice(0, remainingSlots);
  uploading.value = true;
  const nextFiles = [...props.files];

  try {
    for (const rawFile of toUpload) {
      const file = options.fromClipboard ? normalizeClipboardFile(rawFile) : rawFile;

      if (!isSupportedEvidenceFile(file)) {
        localError.value = `Format "${file.name || 'berkas'}" tidak didukung. Gunakan JPG, PNG, WEBP, PDF, DOCX, XLSX, MD, atau TXT.`;
        continue;
      }

      if (file.size > MAX_BYTES) {
        localError.value = `Ukuran "${file.name}" melebihi batas 5 MB.`;
        continue;
      }

      const formData = new FormData();
      formData.append('file', file);
      formData.append('stage', props.stage);

      const res = await apiClient<WorkEvidenceItem>('/daily/evidences/upload', {
        method: 'POST',
        body: formData,
      });

      if (res.data) {
        nextFiles.push(res.data);
        if (props.noBeforeEvidenceDeclared) {
          emit('update:noBeforeEvidenceDeclared', false);
        }
      }
    }
    if (nextFiles.length !== props.files.length) {
      emit('update:files', nextFiles);
    }
  } catch (err: any) {
    localError.value =
      err instanceof ApiError
        ? err.message
        : err?.message || 'Gagal mengunggah berkas bukti. Silakan coba lagi.';
  } finally {
    uploading.value = false;
  }
}

async function handleFileSelection(event: Event) {
  const input = event.target as HTMLInputElement;
  const selected = Array.from(input.files || []);
  input.value = '';
  if (selected.length === 0) return;
  await uploadFiles(selected);
}

function handleDragEnter(event: DragEvent) {
  if (props.disabled || uploading.value || props.files.length >= MAX_FILES) return;
  const hasFiles = Array.from(event.dataTransfer?.types || []).includes('Files');
  if (!hasFiles && !(event.dataTransfer?.files && event.dataTransfer.files.length > 0)) return;
  dragDepth += 1;
  isDragOver.value = true;
}

function handleDragOver(event: DragEvent) {
  if (props.disabled || uploading.value || props.files.length >= MAX_FILES) return;
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'copy';
  }
}

function handleDragLeave() {
  if (dragDepth > 0) dragDepth -= 1;
  if (dragDepth === 0) {
    isDragOver.value = false;
  }
}

async function handleDrop(event: DragEvent) {
  dragDepth = 0;
  isDragOver.value = false;
  if (props.disabled || uploading.value) return;
  const dropped = Array.from(event.dataTransfer?.files || []);
  if (dropped.length === 0) return;
  await uploadFiles(dropped);
}

async function handlePaste(event: ClipboardEvent) {
  if (props.disabled || uploading.value) return;
  const clipboard = event.clipboardData;
  if (!clipboard) return;

  const pastedFiles: File[] = [];
  if (clipboard.items && clipboard.items.length > 0) {
    for (const item of Array.from(clipboard.items)) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) pastedFiles.push(file);
      }
    }
  } else if (clipboard.files && clipboard.files.length > 0) {
    pastedFiles.push(...Array.from(clipboard.files));
  }

  // Biarkan paste teks/URL berjalan normal jika clipboard tidak berisi file/gambar
  if (pastedFiles.length === 0) return;
  event.preventDefault();
  await uploadFiles(pastedFiles, { fromClipboard: true });
}

async function removeFile(item: WorkEvidenceItem) {
  if (props.disabled) return;
  localError.value = null;
  try {
    await apiClient(`/daily/evidences/${item.id}`, { method: 'DELETE' });
  } catch {
    // Tetap lepas dari draft lokal jika sudah terhapus sebelumnya
  }
  emit(
    'update:files',
    props.files.filter((f) => f.id !== item.id),
  );
}

function addLink() {
  if (props.disabled) return;
  localError.value = null;
  const trimmed = linkInput.value.trim();
  if (!trimmed) return;
  if (!/^https?:\/\/\S+$/i.test(trimmed)) {
    localError.value = 'Tautan bukti harus diawali dengan http:// atau https://';
    return;
  }
  if (props.links.length >= MAX_LINKS) {
    localError.value = `Maksimal ${MAX_LINKS} tautan bukti per tahap.`;
    return;
  }
  if (props.links.includes(trimmed)) {
    localError.value = 'Tautan ini sudah ditambahkan.';
    return;
  }
  emit('update:links', [...props.links, trimmed]);
  if (props.noBeforeEvidenceDeclared) {
    emit('update:noBeforeEvidenceDeclared', false);
  }
  linkInput.value = '';
}

function removeLink(idx: number) {
  if (props.disabled) return;
  emit(
    'update:links',
    props.links.filter((_, i) => i !== idx),
  );
}

function toggleNoBeforeDeclaration(event: Event) {
  const checked = (event.target as HTMLInputElement).checked;
  emit('update:noBeforeEvidenceDeclared', checked);
}

async function openPreview(item: WorkEvidenceItem) {
  if (item.isImage) {
    const url = previewMap.value[item.id] || (await fetchProtectedEvidenceBlobUrl(item.downloadUrl));
    if (url) {
      previewMap.value = { ...previewMap.value, [item.id]: url };
      lightboxItem.value = { title: item.fileName || 'Pratinjau Gambar', url };
      return;
    }
  }
  await openProtectedEvidenceFile(item);
}
</script>

<template>
  <div
    class="evidence-uploader"
    :class="{
      'is-before': stage === 'BEFORE',
      'is-after': stage === 'AFTER',
      'is-needs-attention': required && !isSatisfied,
      'is-drag-over': isDragOver,
    }"
    :tabindex="disabled ? undefined : 0"
    data-testid="evidence-uploader-dropzone"
    @dragenter.prevent="handleDragEnter"
    @dragover.prevent="handleDragOver"
    @dragleave.prevent="handleDragLeave"
    @drop.prevent="handleDrop"
    @paste="handlePaste"
  >
    <div class="eu-header">
      <div class="eu-title-row">
        <strong class="eu-title">{{ resolvedTitle }}</strong>
      </div>
      <span v-if="required && isSatisfied" class="eu-status-badge badge-ok">
        <CheckCircle2 :size="13" /> Terpenuhi
      </span>
      <span v-else-if="required" class="eu-status-badge badge-req">
        <AlertCircle :size="13" /> Wajib min. 1 bukti
      </span>
      <span v-else class="eu-status-badge badge-opt">Opsional</span>
    </div>

    <div v-if="isDragOver" class="eu-drop-banner" data-testid="evidence-drop-banner">
      <Upload :size="15" />
      <span>Lepaskan gambar atau berkas di sini untuk mengunggah...</span>
    </div>

    <p class="eu-hint">{{ resolvedHint }}</p>

    <div v-if="localError" class="eu-error" role="alert">
      <AlertCircle :size="14" />
      <span>{{ localError }}</span>
    </div>

    <!-- Daftar Berkas Terunggah -->
    <div v-if="files.length > 0" class="eu-file-list">
      <div v-for="item in files" :key="item.id" class="eu-file-chip">
        <button
          type="button"
          class="eu-file-preview-trigger"
          @click="openPreview(item)"
          :title="item.fileName || 'Lihat berkas'"
        >
          <img
            v-if="item.isImage && previewMap[item.id]"
            :src="previewMap[item.id]"
            :alt="item.fileName || 'Gambar bukti'"
            class="eu-thumb"
          />
          <span v-else class="eu-file-icon">
            <ImageIcon v-if="item.isImage" :size="16" />
            <FileText v-else :size="16" />
          </span>
          <span class="eu-file-meta">
            <span class="eu-file-name">{{ item.fileName || 'Berkas bukti' }}</span>
            <span class="eu-file-size">{{ formatEvidenceFileSize(item.fileSize) }}</span>
          </span>
          <Eye :size="14" class="eu-eye" />
        </button>
        <button
          v-if="!disabled"
          type="button"
          class="eu-remove-btn"
          title="Hapus berkas"
          @click="removeFile(item)"
        >
          <Trash2 :size="14" />
        </button>
      </div>
    </div>

    <!-- Daftar Tautan Bukti -->
    <div v-if="links.length > 0" class="eu-link-list">
      <div v-for="(url, idx) in links" :key="`${url}-${idx}`" class="eu-link-chip">
        <a :href="url" target="_blank" rel="noopener noreferrer" class="eu-link-anchor">
          <LinkIcon :size="13" />
          <span>{{ url }}</span>
          <ExternalLink :size="12" />
        </a>
        <button
          v-if="!disabled"
          type="button"
          class="eu-remove-btn"
          title="Hapus tautan"
          @click="removeLink(idx)"
        >
          <X :size="13" />
        </button>
      </div>
    </div>

    <!-- Baris Kontrol Upload & Tambah Tautan -->
    <div v-if="!disabled" class="eu-controls">
      <input
        ref="fileInputRef"
        type="file"
        class="eu-hidden-input"
        :accept="ALLOWED_ACCEPT"
        multiple
        @change="handleFileSelection"
      />
      <button
        type="button"
        class="eu-upload-btn"
        :disabled="uploading || files.length >= MAX_FILES"
        @click="triggerFileDialog"
      >
        <Upload :size="14" />
        <span v-if="uploading">Mengunggah...</span>
        <span v-else>Unggah Gambar / File ({{ files.length }}/{{ MAX_FILES }})</span>
      </button>

      <div class="eu-link-form">
        <input
          v-model="linkInput"
          type="url"
          class="eu-link-input"
          placeholder="Atau tempel link (https://...) lalu klik Tautkan"
          :disabled="links.length >= MAX_LINKS"
          @keydown.enter.prevent="addLink"
        />
        <button
          type="button"
          class="eu-add-link-btn"
          :disabled="!linkInput.trim() || links.length >= MAX_LINKS"
          @click="addLink"
        >
          <Link2 :size="14" /> Tautkan
        </button>
      </div>
    </div>

    <!-- Opsi Wajib Cerdas untuk Tahap Sebelum -->
    <label
      v-if="allowNoBeforeDeclaration && !disabled && !hasAnyEvidence"
      class="eu-declare-row"
    >
      <input
        type="checkbox"
        :checked="noBeforeEvidenceDeclared"
        @change="toggleNoBeforeDeclaration"
      />
      <span>Belum ada berkas/tautan awal (tugas baru dari nol atau koordinasi lisan)</span>
    </label>

    <!-- Modal Lightbox Pratinjau Gambar -->
    <div v-if="lightboxItem" class="eu-lightbox" @click.self="lightboxItem = null">
      <div class="eu-lightbox-card">
        <div class="eu-lightbox-head">
          <strong>{{ lightboxItem.title }}</strong>
          <button type="button" class="eu-lightbox-close" @click="lightboxItem = null">
            <X :size="18" />
          </button>
        </div>
        <img :src="lightboxItem.url" :alt="lightboxItem.title" class="eu-lightbox-img" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.evidence-uploader {
  border: 1px solid var(--color-border-subtle, #e2e8f0);
  border-radius: 10px;
  padding: 12px 14px;
  background: var(--color-surface-subtle, #f8fafc);
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}

.evidence-uploader:focus {
  outline: none;
  box-shadow: 0 0 0 2px rgba(5, 150, 105, 0.18);
}

.evidence-uploader.is-needs-attention {
  border-color: #f59e0b;
  background: #fffbeb;
}

.evidence-uploader.is-drag-over {
  border: 2px dashed #059669;
  background: #ecfdf5;
}

.eu-drop-banner {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #d1fae5;
  color: #065f46;
  font-size: 0.8rem;
  font-weight: 600;
}

.eu-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.eu-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.eu-stage-pill {
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  padding: 2px 7px;
  border-radius: 999px;
}

.pill-before {
  background: #e0f2fe;
  color: #0369a1;
}

.pill-after {
  background: #dcfce7;
  color: #15803d;
}

.eu-title {
  font-size: 0.85rem;
  color: var(--color-text-primary, #0f172a);
}

.eu-status-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.72rem;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
}

.badge-ok {
  background: #dcfce7;
  color: #166534;
}

.badge-req {
  background: #fef3c7;
  color: #92400e;
}

.badge-opt {
  background: #e2e8f0;
  color: #475569;
}

.eu-hint {
  margin: 0;
  font-size: 0.76rem;
  color: var(--color-text-secondary, #64748b);
  line-height: 1.4;
}

.eu-error {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  color: #b91c1c;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
  padding: 6px 10px;
}

.eu-file-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.eu-file-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 5px 8px;
  max-width: 100%;
}

.eu-file-preview-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
  color: inherit;
  text-align: left;
  min-width: 0;
}

.eu-thumb {
  width: 34px;
  height: 34px;
  object-fit: cover;
  border-radius: 5px;
  border: 1px solid #e2e8f0;
  flex-shrink: 0;
}

.eu-file-icon {
  width: 32px;
  height: 32px;
  border-radius: 6px;
  background: #f1f5f9;
  color: #334155;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.eu-file-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.eu-file-name {
  font-size: 0.78rem;
  font-weight: 600;
  color: #0f172a;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.eu-file-size {
  font-size: 0.7rem;
  color: #64748b;
}

.eu-eye {
  color: #047857;
  flex-shrink: 0;
}

.eu-remove-btn {
  background: transparent;
  border: none;
  color: #94a3b8;
  cursor: pointer;
  padding: 4px;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
}

.eu-remove-btn:hover {
  color: #dc2626;
  background: #fef2f2;
}

.eu-link-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.eu-link-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 7px;
  padding: 5px 9px;
}

.eu-link-anchor {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  color: #047857;
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.eu-link-anchor:hover {
  text-decoration: underline;
}

.eu-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.eu-hidden-input {
  display: none;
}

.eu-upload-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid #059669;
  background: #ecfdf5;
  color: #065f46;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.eu-upload-btn:hover:not(:disabled) {
  background: #d1fae5;
}

.eu-upload-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.eu-link-form {
  display: flex;
  flex: 1;
  min-width: 220px;
  gap: 6px;
}

.eu-link-input {
  flex: 1;
  min-width: 0;
  padding: 7px 10px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-size: 0.78rem;
  background: #ffffff;
}

.eu-add-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 7px 11px;
  border-radius: 8px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #334155;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.eu-add-link-btn:hover:not(:disabled) {
  background: #f1f5f9;
}

.eu-add-link-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.eu-declare-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 0.78rem;
  color: #334155;
  cursor: pointer;
  padding-top: 2px;
}

.eu-declare-row input {
  margin-top: 2px;
  accent-color: #059669;
}

.eu-lightbox {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1200;
  padding: 20px;
}

.eu-lightbox-card {
  background: #ffffff;
  border-radius: 12px;
  max-width: min(92vw, 900px);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.eu-lightbox-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid #e2e8f0;
  font-size: 0.9rem;
}

.eu-lightbox-close {
  border: none;
  background: transparent;
  cursor: pointer;
  color: #475569;
  padding: 4px;
}

.eu-lightbox-img {
  max-width: 100%;
  max-height: calc(90vh - 60px);
  object-fit: contain;
  background: #0f172a;
}
</style>
