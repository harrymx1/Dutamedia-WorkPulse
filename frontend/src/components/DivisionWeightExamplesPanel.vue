<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { BookOpen, ChevronDown, ChevronUp } from 'lucide-vue-next';
import {
  DEFAULT_POINT_SYSTEM_SUMMARY,
  WORK_WEIGHT_OPTIONS,
  getWorkWeightBasePoints,
  type DivisionExamplesSummary,
  type WorkWeightKey,
} from '../utils/workWeight';

const props = withDefaults(
  defineProps<{
    divisionExamples?: DivisionExamplesSummary | null;
    basePoints?: Partial<Record<WorkWeightKey, number>> | null;
    activeWeight?: WorkWeightKey;
    defaultExpanded?: boolean;
    compact?: boolean;
  }>(),
  {
    divisionExamples: null,
    basePoints: null,
    activeWeight: 'MEDIUM',
    defaultExpanded: false,
    compact: false,
  },
);

const isExpanded = ref(props.defaultExpanded);
const selectedTab = ref<WorkWeightKey>(props.activeWeight || 'MEDIUM');
const panelRef = ref<HTMLElement | null>(null);
const isHighlighted = ref(false);
let highlightTimer: ReturnType<typeof setTimeout> | null = null;

onUnmounted(() => {
  if (highlightTimer) clearTimeout(highlightTimer);
});

watch(
  () => props.activeWeight,
  (next) => {
    if (next) selectedTab.value = next;
  },
);

const resolvedHeadingText = computed(() => {
  const raw = props.divisionExamples?.divisionLabel?.trim();
  if (!raw || raw.toLowerCase() === 'divisi anda') {
    return 'Contoh Pekerjaan Divisi Anda';
  }
  return raw.toLowerCase().startsWith('divisi ')
    ? `Contoh Pekerjaan ${raw}`
    : `Contoh Pekerjaan Divisi ${raw}`;
});

const totalExamples = computed(() => props.divisionExamples?.totalCount || 0);

const activeTabItems = computed(() => {
  const grouped = props.divisionExamples?.grouped;
  if (!grouped) return [];
  return grouped[selectedTab.value] || [];
});

const activeOptionMeta = computed(
  () => WORK_WEIGHT_OPTIONS.find((opt) => opt.value === selectedTab.value) || WORK_WEIGHT_OPTIONS[1],
);

function getPointsFor(w: WorkWeightKey): number {
  return getWorkWeightBasePoints(w, props.basePoints || DEFAULT_POINT_SYSTEM_SUMMARY.basePoints);
}

function focusWeight(w: WorkWeightKey) {
  selectedTab.value = w;
  isExpanded.value = true;
  isHighlighted.value = true;
  if (highlightTimer) clearTimeout(highlightTimer);
  highlightTimer = setTimeout(() => {
    isHighlighted.value = false;
  }, 1600);
  void nextTick(() => {
    panelRef.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  });
}

defineExpose({ focusWeight, isExpanded, selectedTab });
</script>

<template>
  <section
    ref="panelRef"
    class="panel weight-examples-panel"
    :class="{ 'is-highlighted': isHighlighted, 'is-compact': compact }"
    data-testid="division-weight-examples-panel"
  >
    <div
      class="panel-head clickable"
      role="button"
      tabindex="0"
      :aria-expanded="isExpanded"
      data-testid="toggle-weight-examples-btn"
      @click="isExpanded = !isExpanded"
      @keydown.enter.prevent="isExpanded = !isExpanded"
      @keydown.space.prevent="isExpanded = !isExpanded"
    >
      <div class="examples-head-left">
        <div v-if="!compact" class="kicker">Acuan Ukuran Pekerjaan</div>
        <h2>
          <BookOpen :size="compact ? 14 : 16" class="inline-icon" />
          <span>{{ resolvedHeadingText }}</span>
        </h2>
      </div>
      <div class="examples-head-right">
        <span class="badge badge-info" data-testid="examples-total-badge">
          {{ totalExamples > 0 ? `${totalExamples} Contoh Divisi` : 'Panduan Umum' }}
        </span>
        <button type="button" class="btn btn-secondary icon-text-btn">
          <span>{{ isExpanded ? 'Tutup Acuan' : 'Lihat Contoh Bobot' }}</span>
          <ChevronUp v-if="isExpanded" :size="15" />
          <ChevronDown v-else :size="15" />
        </button>
      </div>
    </div>

    <div v-if="isExpanded" class="panel-body examples-body" data-testid="weight-examples-body">
      <div class="weight-tabs" role="tablist" aria-label="Filter Contoh Ukuran Bobot">
        <button
          v-for="opt in WORK_WEIGHT_OPTIONS"
          :key="opt.value"
          type="button"
          role="tab"
          class="weight-tab-btn"
          :class="[`tab-${opt.value.toLowerCase()}`, { active: selectedTab === opt.value }]"
          :aria-selected="selectedTab === opt.value"
          :data-testid="`example-tab-${opt.value}`"
          @click="selectedTab = opt.value"
        >
          <span class="tab-label">{{ opt.label }}</span>
          <span class="tab-pts">+{{ getPointsFor(opt.value) }}</span>
          <span class="tab-cnt">({{ (divisionExamples?.grouped?.[opt.value] || []).length }})</span>
        </button>
      </div>

      <div class="weight-criteria-banner" data-testid="weight-criteria-banner">
        <strong>{{ activeOptionMeta.label }} (+{{ getPointsFor(activeOptionMeta.value) }} poin dasar):</strong>
        <span> {{ activeOptionMeta.shortDesc }}</span>
      </div>

      <div v-if="activeTabItems.length > 0" class="examples-grid" data-testid="examples-list">
        <div
          v-for="(item, idx) in activeTabItems"
          :key="item.id || idx"
          class="example-card"
        >
          <div class="example-text">{{ item.exampleText }}</div>
          <div v-if="item.roleTitleScope || item.hintNote" class="example-meta">
            <span v-if="item.roleTitleScope" class="example-role-pill">{{ item.roleTitleScope }}</span>
            <span v-if="item.hintNote" class="example-hint">{{ item.hintNote }}</span>
          </div>
        </div>
      </div>

      <div v-else class="examples-empty" data-testid="examples-empty">
        Belum ada daftar contoh khusus divisi untuk ukuran <strong>{{ activeOptionMeta.label }}</strong>.
        Gunakan ciri utama di atas sebagai patokan pengisian bobot pekerjaan Anda.
      </div>
    </div>
  </section>
</template>

<style scoped>
.panel.weight-examples-panel {
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  overflow: hidden;
  scroll-margin-top: 84px;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.panel.weight-examples-panel.is-highlighted {
  border-color: var(--color-brand-primary);
  box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.16);
}

.panel-head {
  padding: 16px 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  transition: background 0.15s;
}

.panel-head.clickable {
  cursor: pointer;
}

.panel-head.clickable:hover {
  background: var(--color-surface-subtle);
}

.examples-head-left {
  min-width: 0;
}

.kicker {
  font-size: 11px;
  font-weight: 700;
  color: var(--color-brand-primary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-bottom: 4px;
}

.panel-head h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-primary);
  display: flex;
  align-items: center;
  gap: 8px;
}

.inline-icon {
  color: var(--color-brand-primary);
  flex-shrink: 0;
}

.examples-head-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  flex-wrap: wrap;
}

.badge {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
}

.badge-info {
  background: #e0f2fe;
  color: #0369a1;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
  border-radius: var(--radius-sm);
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s, border-color 0.15s;
}

.btn-secondary.icon-text-btn {
  padding: 7px 12px;
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface);
  color: var(--color-text-primary);
}

.btn-secondary.icon-text-btn:hover {
  background: var(--color-surface-subtle);
  border-color: var(--color-brand-primary);
}

.panel-body.examples-body {
  padding: 16px 20px 20px;
  border-top: 1px solid var(--color-border-subtle);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.weight-examples-panel.is-compact {
  border-radius: var(--radius-sm);
  margin-top: 8px;
}

.weight-examples-panel.is-compact .panel-head {
  padding: 8px 12px;
  gap: 10px;
  background: var(--color-surface-subtle);
}

.weight-examples-panel.is-compact .panel-head:hover {
  background: var(--color-brand-tint);
}

.weight-examples-panel.is-compact .panel-head h2 {
  font-size: 13px;
  font-weight: 600;
  gap: 6px;
}

.weight-examples-panel.is-compact .examples-head-right {
  gap: 8px;
}

.weight-examples-panel.is-compact .badge {
  padding: 2px 8px;
  font-size: 11px;
}

.weight-examples-panel.is-compact .btn-secondary.icon-text-btn {
  padding: 4px 10px;
  font-size: 12px;
}

.weight-examples-panel.is-compact .panel-body.examples-body {
  padding: 12px 14px 14px;
}

.weight-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.weight-tab-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s, color 0.15s;
}

.weight-tab-btn:hover {
  border-color: var(--color-brand-primary);
  color: var(--color-text-primary);
}

.weight-tab-btn.active {
  background: #e6f4ee;
  border-color: var(--color-brand-primary);
  color: var(--color-brand-primary);
}

.tab-pts {
  font-size: 11px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--color-surface-subtle);
}

.weight-tab-btn.active .tab-pts {
  background: var(--color-brand-primary);
  color: #fff;
}

.tab-cnt {
  font-size: 11px;
  opacity: 0.8;
}

.weight-criteria-banner {
  background: #eef7f3;
  border: 1px solid #cce3d8;
  border-radius: var(--radius-sm);
  padding: 9px 12px;
  font-size: 12.5px;
  color: var(--color-text-primary);
  line-height: 1.45;
}

.examples-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 8px;
}

.example-card {
  background: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 9px 11px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.example-text {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--color-text-primary);
  line-height: 1.4;
}

.example-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.example-role-pill {
  font-size: 11px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  background: #eef2ff;
  color: #3730a3;
}

.example-hint {
  font-size: 11.5px;
  color: var(--color-text-secondary);
}

.examples-empty {
  padding: 12px;
  border-radius: var(--radius-sm);
  background: var(--color-surface-subtle);
  color: var(--color-text-secondary);
  font-size: 12.5px;
}

@media (max-width: 720px) {
  .panel-head {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }

  .weight-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
