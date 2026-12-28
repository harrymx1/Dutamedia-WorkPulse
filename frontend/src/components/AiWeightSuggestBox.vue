<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { Sparkles, Check, AlertCircle, RefreshCw } from 'lucide-vue-next';
import { apiClient } from '../api/client';
import { getWorkWeightLabel, type WorkWeightKey } from '../utils/workWeight';

interface Props {
  enabled: boolean;
  taskText: string;
  selectedWeight: WorkWeightKey;
  projectCode?: string | null;
  blockerId?: string | null;
  sourceStage: 'FORM_DRAFT' | 'MORNING_DRAFT' | 'ADDITIONAL_WORK_DRAFT' | 'OVERTIME_DRAFT';
  disabled?: boolean;
  isOvertimeMode?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  projectCode: null,
  blockerId: null,
  disabled: false,
  isOvertimeMode: false,
});

const emit = defineEmits<{
  (e: 'apply', weight: WorkWeightKey): void;
}>();

interface AiSuggestResult {
  recommendedWeight: WorkWeightKey;
  confidence: number;
  reason: string;
  fromCache: boolean;
}

const loading = ref(false);
const suggestion = ref<AiSuggestResult | null>(null);
const evaluatedText = ref('');
const fallbackMessage = ref<string | null>(null);

const trimmedTaskText = computed(() => (props.taskText || '').trim());
const canRequest = computed(
  () => props.enabled && !props.disabled && !loading.value && trimmedTaskText.value.length >= 10,
);
const isStale = computed(
  () => Boolean(suggestion.value && evaluatedText.value && trimmedTaskText.value !== evaluatedText.value),
);
const isDifferentFromSelected = computed(
  () =>
    Boolean(
      suggestion.value &&
        !isStale.value &&
        props.selectedWeight !== suggestion.value.recommendedWeight,
    ),
);

watch(
  () => props.enabled,
  (next) => {
    if (!next) {
      suggestion.value = null;
      fallbackMessage.value = null;
    }
  },
);

async function requestSuggestion() {
  if (!canRequest.value) return;
  loading.value = true;
  fallbackMessage.value = null;
  try {
    const body: Record<string, any> = {
      taskText: trimmedTaskText.value,
      sourceStage: props.sourceStage,
    };
    if (props.projectCode) body.projectCode = props.projectCode;
    if (props.blockerId) body.blockerId = props.blockerId;

    const res = await apiClient<any>('/points/ai-suggest-weight', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const data = res?.data;
    if (data?.available && data?.recommendedWeight) {
      suggestion.value = {
        recommendedWeight: data.recommendedWeight as WorkWeightKey,
        confidence: Number(data.confidence ?? 0),
        reason: String(data.reason || ''),
        fromCache: Boolean(data.fromCache),
      };
      evaluatedText.value = trimmedTaskText.value;
    } else {
      suggestion.value = null;
      fallbackMessage.value =
        data?.message ||
        'Layanan AI sedang tidak tersedia. Silakan pilih ukuran bobot secara manual.';
    }
  } catch (err: any) {
    suggestion.value = null;
    fallbackMessage.value =
      err?.message ||
      'Layanan AI sedang tidak tersedia. Silakan pilih ukuran bobot secara manual.';
  } finally {
    loading.value = false;
  }
}

function applySuggestion() {
  if (!suggestion.value || props.disabled) return;
  emit('apply', suggestion.value.recommendedWeight);
}
</script>

<template>
  <div v-if="enabled" class="ai-suggest-box" data-testid="ai-weight-suggest-box">
    <div class="ai-suggest-top">
      <button
        type="button"
        class="btn-ai-suggest"
        :disabled="!canRequest"
        data-testid="btn-request-ai-suggest"
        @click="requestSuggestion"
      >
        <RefreshCw v-if="loading" :size="14" class="spin" />
        <Sparkles v-else :size="14" />
        <span>
          {{
            loading
              ? 'Meminta Saran AI...'
              : suggestion
                ? 'Perbarui Saran Bobot AI'
                : 'Minta Saran Bobot AI'
          }}
        </span>
      </button>
      <span v-if="trimmedTaskText.length < 10" class="ai-hint">
        Tulis minimal 10 karakter uraian tugas untuk meminta saran bobot AI.
      </span>
      <span v-else-if="isOvertimeMode" class="ai-hint">
        Saran AI bersifat pembanding; seluruh laporan lembur tetap diperiksa atasan bersama klaim lembur.
      </span>
    </div>

    <div
      v-if="suggestion"
      class="ai-result-card"
      :class="{ stale: isStale }"
      data-testid="ai-suggest-result"
    >
      <div class="ai-result-head">
        <div class="ai-result-badges">
          <span class="ai-rec-pill">
            Saran AI: <strong>{{ getWorkWeightLabel(suggestion.recommendedWeight) }}</strong>
          </span>
          <span class="ai-conf-pill">Keyakinan {{ suggestion.confidence }}%</span>
          <span v-if="suggestion.fromCache" class="ai-cache-pill">Dari cache</span>
        </div>
        <button
          v-if="!isStale && selectedWeight !== suggestion.recommendedWeight"
          type="button"
          class="btn-apply-ai"
          :disabled="disabled"
          data-testid="btn-apply-ai-suggest"
          @click="applySuggestion"
        >
          <Check :size="13" />
          <span>Pakai Saran Ini</span>
        </button>
        <span
          v-else-if="!isStale && selectedWeight === suggestion.recommendedWeight"
          class="ai-matched-tag"
          data-testid="ai-matched-tag"
        >
          <Check :size="13" />
          <span>Sesuai Pilihan Anda</span>
        </span>
      </div>

      <p class="ai-reason">{{ suggestion.reason }}</p>

      <div v-if="isStale" class="ai-stale-note" data-testid="ai-stale-note">
        <AlertCircle :size="13" />
        <span>Teks tugas diubah — klik Minta Saran Bobot AI lagi untuk memperbarui.</span>
      </div>

      <div
        v-else-if="isDifferentFromSelected"
        class="ai-diff-note"
        data-testid="ai-diff-note"
      >
        <AlertCircle :size="13" />
        <span>
          Bobot pilihan Anda berbeda dari saran AI — tugas tetap bisa dikirim dan akan diteruskan ke pemeriksaan atasan.
        </span>
      </div>
    </div>

    <div v-if="fallbackMessage" class="ai-fallback-note" data-testid="ai-fallback-note">
      <AlertCircle :size="14" />
      <span>{{ fallbackMessage }}</span>
    </div>
  </div>
</template>

<style scoped>
.ai-suggest-box {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ai-suggest-top {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.btn-ai-suggest {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 7px;
  border: 1px solid #006b47;
  background: #ecfdf5;
  color: #006b47;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.btn-ai-suggest:hover:not(:disabled) {
  background: #d1fae5;
}
.btn-ai-suggest:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.ai-hint {
  font-size: 12px;
  color: #64748b;
}
.ai-result-card {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid #a7f3d0;
  background: #f0fdf4;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ai-result-card.stale {
  border-color: #fde68a;
  background: #fffbeb;
}
.ai-result-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.ai-result-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.ai-rec-pill {
  font-size: 12.5px;
  color: #065f46;
}
.ai-conf-pill {
  font-size: 11.5px;
  padding: 2px 7px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  color: #334155;
  font-weight: 600;
}
.ai-cache-pill {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  background: #e2e8f0;
  color: #475569;
}
.btn-apply-ai {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 6px;
  border: none;
  background: #006b47;
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.btn-apply-ai:hover:not(:disabled) {
  background: #005437;
}
.ai-matched-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: #047857;
}
.ai-reason {
  margin: 0;
  font-size: 12.5px;
  color: #1e293b;
  line-height: 1.45;
}
.ai-stale-note,
.ai-diff-note {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 12px;
  color: #92400e;
  background: #fef3c7;
  padding: 6px 8px;
  border-radius: 6px;
}
.ai-fallback-note {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 12px;
  color: #475569;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  padding: 8px 10px;
  border-radius: 7px;
}
.spin {
  animation: spin 0.9s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
