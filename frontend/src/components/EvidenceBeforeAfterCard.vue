<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import {
  FileText,
  Image as ImageIcon,
  Link as LinkIcon,
  ExternalLink,
  CheckCircle2,
  X,
} from 'lucide-vue-next';
import {
  type WorkEvidenceItem,
  fetchProtectedEvidenceBlobUrl,
  formatEvidenceFileSize,
  openProtectedEvidenceFile,
} from '../utils/evidenceUrl';

const props = withDefaults(
  defineProps<{
    beforeEvidences?: WorkEvidenceItem[];
    afterEvidences?: WorkEvidenceItem[];
    noBeforeEvidenceDeclared?: boolean;
    showAfter?: boolean;
    compact?: boolean;
  }>(),
  {
    beforeEvidences: () => [],
    afterEvidences: () => [],
    noBeforeEvidenceDeclared: false,
    showAfter: true,
    compact: false,
  },
);

const previewMap = ref<Record<string, string>>({});
const lightboxItem = ref<{ title: string; url: string } | null>(null);

const hasBefore = computed(() => props.beforeEvidences.length > 0);
const hasAfter = computed(() => props.afterEvidences.length > 0);
const isMinimalNoBeforeOnly = computed(
  () => !hasBefore.value && !hasAfter.value && !props.showAfter && props.noBeforeEvidenceDeclared,
);

const shouldRender = computed(
  () =>
    hasBefore.value ||
    hasAfter.value ||
    props.noBeforeEvidenceDeclared ||
    (props.showAfter && (hasBefore.value || hasAfter.value)),
);

async function hydrateAll() {
  const all = [...props.beforeEvidences, ...props.afterEvidences];
  for (const item of all) {
    if (item.isImage && item.downloadUrl && !previewMap.value[item.id]) {
      const url = await fetchProtectedEvidenceBlobUrl(item.downloadUrl);
      if (url) {
        previewMap.value = { ...previewMap.value, [item.id]: url };
      }
    }
  }
}

watch(
  () => [props.beforeEvidences, props.afterEvidences],
  () => {
    void hydrateAll();
  },
  { immediate: true, deep: true },
);

async function handleOpen(item: WorkEvidenceItem) {
  if (item.isImage) {
    const url = previewMap.value[item.id] || (await fetchProtectedEvidenceBlobUrl(item.downloadUrl));
    if (url) {
      previewMap.value = { ...previewMap.value, [item.id]: url };
      lightboxItem.value = { title: item.fileName || 'Pratinjau Bukti', url };
      return;
    }
  }
  await openProtectedEvidenceFile(item);
}
</script>

<template>
  <div
    v-if="shouldRender"
    class="ebac-wrapper"
    :class="{ 'is-compact': compact, 'is-minimal-row': isMinimalNoBeforeOnly }"
  >
    <div class="ebac-head">
      <span class="ebac-label">Bukti Pekerjaan</span>
      <span v-if="hasBefore && hasAfter" class="ebac-pill pill-complete">
        <CheckCircle2 :size="12" /> Lengkap (Sebelum &amp; Sesudah)
      </span>
      <span v-else-if="hasAfter && noBeforeEvidenceDeclared" class="ebac-pill pill-complete">
        <CheckCircle2 :size="12" /> Bukti Sesudah Tercatat
      </span>
      <span v-else-if="hasBefore" class="ebac-pill pill-partial">
        Bukti Sebelum Tercatat
      </span>
      <span v-else-if="isMinimalNoBeforeOnly" class="ebac-pill pill-neutral">
        Tanpa Berkas Awal (Tugas baru / koordinasi lisan)
      </span>
      <span v-else-if="noBeforeEvidenceDeclared" class="ebac-pill pill-neutral">
        Tanpa Berkas Awal (Tercatat)
      </span>
    </div>

    <div v-if="!isMinimalNoBeforeOnly" class="ebac-grid" :class="{ 'single-col': !showAfter }">
      <!-- Kolom Sebelum -->
      <div class="ebac-col">
        <div class="ebac-col-title before-title">Kondisi Sebelum</div>
        <div v-if="hasBefore" class="ebac-items">
          <button
            v-for="item in beforeEvidences"
            :key="item.id"
            type="button"
            class="ebac-item"
            @click="handleOpen(item)"
          >
            <img
              v-if="item.isImage && previewMap[item.id]"
              :src="previewMap[item.id]"
              :alt="item.fileName || 'Bukti sebelum'"
              class="ebac-thumb"
            />
            <span v-else class="ebac-icon">
              <LinkIcon v-if="item.evidenceType === 'LINK'" :size="14" />
              <ImageIcon v-else-if="item.isImage" :size="14" />
              <FileText v-else :size="14" />
            </span>
            <span class="ebac-item-text">
              <span class="ebac-item-name">
                {{ item.evidenceType === 'LINK' ? item.externalUrl : item.fileName }}
              </span>
              <span v-if="item.fileSize" class="ebac-item-sub">
                {{ formatEvidenceFileSize(item.fileSize) }}
              </span>
            </span>
            <ExternalLink :size="12" class="ebac-ext" />
          </button>
        </div>
        <div v-else-if="noBeforeEvidenceDeclared" class="ebac-empty">
          Belum ada berkas/tautan awal (tugas baru / koordinasi lisan).
        </div>
        <div v-else class="ebac-empty">Tidak ada bukti sebelum.</div>
      </div>

      <!-- Kolom Sesudah -->
      <div v-if="showAfter" class="ebac-col">
        <div class="ebac-col-title after-title">Hasil Sesudah</div>
        <div v-if="hasAfter" class="ebac-items">
          <button
            v-for="item in afterEvidences"
            :key="item.id"
            type="button"
            class="ebac-item"
            @click="handleOpen(item)"
          >
            <img
              v-if="item.isImage && previewMap[item.id]"
              :src="previewMap[item.id]"
              :alt="item.fileName || 'Bukti sesudah'"
              class="ebac-thumb"
            />
            <span v-else class="ebac-icon">
              <LinkIcon v-if="item.evidenceType === 'LINK'" :size="14" />
              <ImageIcon v-else-if="item.isImage" :size="14" />
              <FileText v-else :size="14" />
            </span>
            <span class="ebac-item-text">
              <span class="ebac-item-name">
                {{ item.evidenceType === 'LINK' ? item.externalUrl : item.fileName }}
              </span>
              <span v-if="item.fileSize" class="ebac-item-sub">
                {{ formatEvidenceFileSize(item.fileSize) }}
              </span>
            </span>
            <ExternalLink :size="12" class="ebac-ext" />
          </button>
        </div>
        <div v-else class="ebac-empty">Belum ada bukti sesudah.</div>
      </div>
    </div>

    <div v-if="lightboxItem" class="ebac-lightbox" @click.self="lightboxItem = null">
      <div class="ebac-lightbox-card">
        <div class="ebac-lightbox-head">
          <strong>{{ lightboxItem.title }}</strong>
          <button type="button" class="ebac-lightbox-close" @click="lightboxItem = null">
            <X :size="18" />
          </button>
        </div>
        <img :src="lightboxItem.url" :alt="lightboxItem.title" class="ebac-lightbox-img" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.ebac-wrapper {
  margin-top: 10px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 10px 12px;
  background: #f8fafc;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}

.ebac-wrapper.is-compact {
  padding: 8px 10px;
}

.ebac-wrapper.is-minimal-row {
  padding: 8px 12px;
}

.ebac-wrapper.is-minimal-row .ebac-head {
  margin-bottom: 0;
}

.ebac-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}

.ebac-label {
  font-size: 0.76rem;
  font-weight: 700;
  color: #334155;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.ebac-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.7rem;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
}

.pill-complete {
  background: #dcfce7;
  color: #166534;
}

.pill-partial {
  background: #e0f2fe;
  color: #0369a1;
}

.pill-neutral {
  background: #e2e8f0;
  color: #475569;
}

.ebac-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.ebac-grid.single-col {
  grid-template-columns: minmax(0, 1fr);
}

@media (max-width: 640px) {
  .ebac-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.ebac-col {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 8px 10px;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}

.ebac-col-title {
  font-size: 0.72rem;
  font-weight: 700;
  margin-bottom: 6px;
}

.before-title {
  color: #0369a1;
}

.after-title {
  color: #15803d;
}

.ebac-items {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
}

.ebac-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 7px;
  border-radius: 7px;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  cursor: pointer;
  text-align: left;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}

.ebac-item:hover {
  border-color: #059669;
  background: #ecfdf5;
}

.ebac-thumb {
  width: 32px;
  height: 32px;
  object-fit: cover;
  border-radius: 4px;
  flex-shrink: 0;
}

.ebac-icon {
  width: 28px;
  height: 28px;
  border-radius: 5px;
  background: #e2e8f0;
  color: #334155;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.ebac-item-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.ebac-item-name {
  font-size: 0.76rem;
  font-weight: 600;
  color: #0f172a;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ebac-item-sub {
  font-size: 0.68rem;
  color: #64748b;
}

.ebac-ext {
  color: #64748b;
  flex-shrink: 0;
}

.ebac-empty {
  font-size: 0.75rem;
  color: #64748b;
  font-style: italic;
}

.ebac-lightbox {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1200;
  padding: 20px;
}

.ebac-lightbox-card {
  background: #ffffff;
  border-radius: 12px;
  max-width: min(92vw, 900px);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.ebac-lightbox-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid #e2e8f0;
}

.ebac-lightbox-close {
  border: none;
  background: transparent;
  cursor: pointer;
  color: #475569;
}

.ebac-lightbox-img {
  max-width: 100%;
  max-height: calc(90vh - 60px);
  object-fit: contain;
  background: #0f172a;
}
</style>
