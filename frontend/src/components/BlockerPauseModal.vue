<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import {
  PauseCircle,
  Globe,
  GitBranch,
  ShieldAlert,
  AlertCircle,
  Info,
  X,
} from 'lucide-vue-next';
import { apiClient, ApiError } from '../api/client';
import { getBlockerStatusLabel, parseBlockerTextParts } from '../utils/blockerStatus';

type PauseCategory = 'EXTERNAL_DEPENDENCY' | 'DEPENDENCY_WAIT' | 'INTERNAL_JUSTIFIED';

interface CandidateTicketOption {
  id: string;
  code: string;
  description: string;
  status: string;
}

const props = withDefaults(
  defineProps<{
    open: boolean;
    ticketId: string;
    ticketTitle: string;
    hasActiveBlockingPrerequisite?: boolean;
  }>(),
  {
    hasActiveBlockingPrerequisite: false,
  },
);

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'paused'): void;
}>();

const category = ref<PauseCategory>('EXTERNAL_DEPENDENCY');
const externalPartyName = ref('');
const reason = ref('');
const evidenceNote = ref('');
const expectedResumeLocal = ref('');
const dependencyBlockerId = ref('');
const candidates = ref<CandidateTicketOption[]>([]);
const loadingCandidates = ref(false);
const submitting = ref(false);
const localError = ref<string | null>(null);

const isInternal = computed(() => category.value === 'INTERNAL_JUSTIFIED');
const isExternal = computed(() => category.value === 'EXTERNAL_DEPENDENCY');
const isDependency = computed(() => category.value === 'DEPENDENCY_WAIT');

const reasonMinChars = computed(() => (isInternal.value ? 20 : 10));

function formatTitle(desc: string) {
  return parseBlockerTextParts(desc).title;
}

async function loadCandidates() {
  loadingCandidates.value = true;
  try {
    const res = await apiClient<CandidateTicketOption[]>(
      `/blockers/link-candidates?excludeId=${encodeURIComponent(props.ticketId)}`,
    );
    candidates.value = res.data || [];
  } catch {
    candidates.value = [];
  } finally {
    loadingCandidates.value = false;
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      category.value = props.hasActiveBlockingPrerequisite
        ? 'DEPENDENCY_WAIT'
        : 'EXTERNAL_DEPENDENCY';
      externalPartyName.value = '';
      reason.value = '';
      evidenceNote.value = '';
      expectedResumeLocal.value = '';
      dependencyBlockerId.value = '';
      localError.value = null;
      void loadCandidates();
    }
  },
);

async function submitPause() {
  localError.value = null;
  const cleanReason = reason.value.trim();

  if (isExternal.value && externalPartyName.value.trim().length < 2) {
    localError.value = 'Nama pihak eksternal wajib diisi (mis. Klien PT ABC, Vendor Midtrans).';
    return;
  }

  if (cleanReason.length < reasonMinChars.value) {
    localError.value = isInternal.value
      ? `Alasan penundaan untuk Kondisi Internal wajib diisi minimal 20 karakter (saat ini ${cleanReason.length} karakter).`
      : 'Alasan penundaan wajib diisi minimal 10 karakter.';
    return;
  }

  if (isDependency.value && !props.hasActiveBlockingPrerequisite && !dependencyBlockerId.value) {
    localError.value = 'Pilih tiket kendala prasyarat yang sedang ditunggu.';
    return;
  }

  if (isInternal.value) {
    if (!expectedResumeLocal.value) {
      localError.value = 'Jeda Kondisi Internal wajib menentukan tanggal & jam rencana dilanjutkan.';
      return;
    }
    if (evidenceNote.value.trim().length < 10) {
      localError.value = 'Langkah Sementara Selama Menunggu wajib diisi minimal 10 karakter.';
      return;
    }
  }

  let expectedResumeIso: string | undefined;
  if (expectedResumeLocal.value) {
    const dt = new Date(expectedResumeLocal.value);
    if (Number.isNaN(dt.getTime())) {
      localError.value = 'Tanggal estimasi lanjut tidak valid.';
      return;
    }
    expectedResumeIso = dt.toISOString();
  }

  submitting.value = true;
  try {
    await apiClient(`/blockers/${props.ticketId}/pause`, {
      method: 'POST',
      body: JSON.stringify({
        category: category.value,
        reason: cleanReason,
        externalPartyName: isExternal.value ? externalPartyName.value.trim() : undefined,
        evidenceNote: evidenceNote.value.trim() || undefined,
        expectedResumeAt: expectedResumeIso,
        dependencyBlockerId:
          isDependency.value && dependencyBlockerId.value
            ? dependencyBlockerId.value
            : undefined,
      }),
    });
    emit('paused');
    emit('close');
  } catch (err: any) {
    localError.value =
      err instanceof ApiError ? err.message : 'Gagal menjeda tiket kendala.';
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div v-if="open" class="pm-backdrop" @click.self="emit('close')">
    <div class="pm-card" role="dialog" aria-modal="true" data-testid="blocker-pause-modal">
      <div class="pm-head">
        <div class="pm-title-wrap">
          <PauseCircle :size="20" class="pm-icon" />
          <div>
            <h3>Jeda Tiket Sementara (Pause SLA)</h3>
            <p class="pm-sub">{{ ticketTitle }}</p>
          </div>
        </div>
        <button type="button" class="pm-close" aria-label="Tutup" @click="emit('close')">
          <X :size="18" />
        </button>
      </div>

      <form class="pm-body" @submit.prevent="submitPause">
        <div v-if="localError" class="pm-error" role="alert">
          <AlertCircle :size="15" />
          <span>{{ localError }}</span>
        </div>

        <div class="pm-field">
          <label class="pm-label">Pilih Penyebab Jeda *</label>
          <div class="pm-cat-grid">
            <label
              class="pm-cat-card"
              :class="{ selected: category === 'EXTERNAL_DEPENDENCY' }"
              data-testid="pause-cat-external"
            >
              <input v-model="category" type="radio" value="EXTERNAL_DEPENDENCY" />
              <Globe :size="17" class="cat-ic" />
              <div>
                <strong>Menunggu Pihak Eksternal</strong>
                <span>Menunggu respons di luar perusahaan (klien, vendor, bank)</span>
              </div>
            </label>

            <label
              class="pm-cat-card"
              :class="{ selected: category === 'DEPENDENCY_WAIT' }"
              data-testid="pause-cat-dependency"
            >
              <input v-model="category" type="radio" value="DEPENDENCY_WAIT" />
              <GitBranch :size="17" class="cat-ic" />
              <div>
                <strong>Menunggu Blocker Lain</strong>
                <span>Tertahan tiket kendala lain di sistem — otomatis aktif lagi saat tiket itu selesai</span>
              </div>
            </label>

            <label
              class="pm-cat-card"
              :class="{ selected: category === 'INTERNAL_JUSTIFIED' }"
              data-testid="pause-cat-internal"
            >
              <input v-model="category" type="radio" value="INTERNAL_JUSTIFIED" />
              <ShieldAlert :size="17" class="cat-ic" />
              <div>
                <strong>Kondisi Internal</strong>
                <span>Bukan tiket lain: menunggu jam maintenance, jadwal rapat, atau barang datang</span>
              </div>
            </label>
          </div>
        </div>

        <!-- Khusus Eksternal -->
        <div v-if="isExternal" class="pm-field">
          <label class="pm-label" for="pauseExternalParty">Nama Pihak Eksternal yang Ditunggu *</label>
          <input
            id="pauseExternalParty"
            v-model="externalPartyName"
            type="text"
            class="pm-input"
            placeholder="Misal: Klien PT Nusantara, Vendor Midtrans, Bank Mandiri..."
            required
          />
        </div>

        <!-- Khusus Menunggu Blocker Lain -->
        <div v-if="isDependency" class="pm-field">
          <label class="pm-label" for="pauseDepTicket">
            Tiket Prasyarat yang Ditunggu
            <span v-if="!hasActiveBlockingPrerequisite">*</span>
            <span v-else class="pm-opt">(sudah ada prasyarat aktif, boleh tambah lagi)</span>
          </label>
          <select
            id="pauseDepTicket"
            v-model="dependencyBlockerId"
            class="pm-input"
            :disabled="loadingCandidates"
          >
            <option value="">
              {{
                hasActiveBlockingPrerequisite
                  ? '-- Gunakan prasyarat yang sudah tertaut --'
                  : '-- Pilih Tiket Kendala Prasyarat --'
              }}
            </option>
            <option v-for="c in candidates" :key="c.id" :value="c.id">
              {{ c.code }} · [{{ getBlockerStatusLabel(c.status) }}] {{ formatTitle(c.description) }}
            </option>
          </select>
        </div>

        <!-- Alasan Penundaan (Seragam untuk ketiga pilihan) -->
        <div class="pm-field">
          <label class="pm-label" for="pauseReason">
            Alasan Penundaan *
          </label>
          <textarea
            id="pauseReason"
            v-model="reason"
            class="pm-input"
            rows="3"
            :placeholder="
              isInternal
                ? 'Misal: Perbaikan database baru aman dijalankan di jam maintenance malam pukul 22:00 agar sistem operasional siang ini tidak terganggu (min. 20 karakter)...'
                : isDependency
                  ? 'Misal: Pengujian API belum bisa lanjut sebelum tiket Server Gateway Error 502 selesai diperbaiki tim Infra (min. 10 karakter)...'
                  : 'Misal: Menunggu tim teknis Vendor Midtrans mendaftarkan IP server staging ke daftar izin akses (min. 10 karakter)...'
            "
            required
          ></textarea>
          <span class="pm-counter">
            Terisi {{ reason.trim().length }} / minimal {{ reasonMinChars }} karakter
          </span>
        </div>

        <!-- Langkah Sementara Selama Menunggu (Tampil di semua pilihan; wajib untuk Kondisi Internal) -->
        <div class="pm-field">
          <label class="pm-label" for="pauseEvidenceNote">
            Langkah Sementara Selama Menunggu
            <span v-if="isInternal">*</span>
            <span v-else class="pm-opt">(opsional)</span>
          </label>
          <textarea
            id="pauseEvidenceNote"
            v-model="evidenceNote"
            class="pm-input"
            rows="2"
            placeholder="Misal: Pelapor dipinjamkan laptop cadangan, rapat pindah ke Ruang B, atau file perbaikan sudah siap dijalankan nanti malam..."
            :required="isInternal"
          ></textarea>
        </div>

        <!-- Estimasi Tanggal Lanjut -->
        <div class="pm-field">
          <label class="pm-label" for="pauseExpectedResume">
            Estimasi Tanggal &amp; Jam Dilanjutkan
            <span v-if="isInternal">* (wajib, maks. 14 hari ke depan)</span>
            <span v-else class="pm-opt">(opsional, disarankan diisi)</span>
          </label>
          <input
            id="pauseExpectedResume"
            v-model="expectedResumeLocal"
            type="datetime-local"
            class="pm-input"
            :required="isInternal"
          />
        </div>

        <!-- Kotak Transparansi (Jelas di ketiga pilihan) -->
        <div v-if="isExternal" class="pm-info-note" data-testid="pause-transparency-notice">
          <Info :size="15" />
          <span>
            <strong>Transparansi Jeda:</strong> Pelapor akan otomatis mendapat notifikasi bahwa tiket sedang dijeda menunggu pihak eksternal.
          </span>
        </div>
        <div v-else-if="isDependency" class="pm-info-note" data-testid="pause-transparency-notice">
          <Info :size="15" />
          <span>
            <strong>Transparansi &amp; Lanjut Otomatis:</strong> Pelapor otomatis mendapat notifikasi. Begitu semua tiket prasyarat selesai, tiket ini otomatis aktif kembali dan jam batas waktu berjalan lagi.
          </span>
        </div>
        <div v-else class="pm-transparency-box" data-testid="pause-transparency-notice">
          <Info :size="15" />
          <span>
            <strong>Pengawasan Jeda Internal:</strong> Gunakan opsi ini hanya jika bukan menunggu tiket tim lain (kalau menunggu kendala tim lain, pilih <strong>Menunggu Blocker Lain</strong>). Pelapor dan <strong>Atasan Langsung Anda</strong> otomatis menerima notifikasi berisi alasan penundaan, langkah sementara, dan estimasi tanggal lanjut.
          </span>
        </div>

        <div class="pm-foot">
          <button type="button" class="btn-pm-cancel" @click="emit('close')">Batal</button>
          <button
            type="submit"
            class="btn-pm-submit"
            :disabled="submitting"
            data-testid="btn-confirm-pause"
          >
            {{ submitting ? 'Menyimpan...' : 'Jeda Tiket & Bekukan SLA' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.pm-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.56);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1200;
  padding: 16px;
}

.pm-card {
  background: #ffffff;
  border-radius: 14px;
  width: 100%;
  max-width: 600px;
  max-height: 92vh;
  overflow-y: auto;
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.24);
}

.pm-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 16px 20px;
  border-bottom: 1px solid #e2e8f0;
}

.pm-title-wrap {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.pm-icon {
  color: #00674D;
  margin-top: 2px;
  flex-shrink: 0;
}

.pm-title-wrap h3 {
  margin: 0;
  font-size: 1.05rem;
  color: #0f172a;
}

.pm-sub {
  margin: 3px 0 0;
  font-size: 0.8rem;
  color: #64748b;
}

.pm-close {
  border: none;
  background: transparent;
  cursor: pointer;
  color: #64748b;
}

.pm-body {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.pm-error {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #b91c1c;
  padding: 9px 12px;
  border-radius: 8px;
  font-size: 0.82rem;
}

.pm-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pm-label {
  font-size: 0.82rem;
  font-weight: 600;
  color: #334155;
}

.pm-opt {
  font-weight: 400;
  color: #64748b;
}

.pm-cat-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 640px) {
  .pm-cat-grid {
    grid-template-columns: 1fr;
  }
}

.pm-cat-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 10px 11px;
  border-radius: 9px;
  border: 1px solid #DCE7E2;
  cursor: pointer;
  background: #FAFCFB;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.pm-cat-card:hover {
  border-color: #9BC7B7;
  background: #F4FAF7;
}

.pm-cat-card input {
  display: none;
}

.pm-cat-card strong {
  display: block;
  font-size: 0.8rem;
  color: #0E211B;
}

.pm-cat-card span {
  display: block;
  font-size: 0.72rem;
  color: #5C6E68;
  line-height: 1.35;
}

.pm-cat-card.selected {
  border-color: #00674D;
  background: #E6F4EE;
  box-shadow: 0 0 0 1px #00674D;
}

.cat-ic {
  color: #00674D;
}

.pm-input {
  padding: 8px 11px;
  border: 1px solid #CBD5E1;
  border-radius: 8px;
  font-size: 0.84rem;
  font-family: inherit;
  background: #ffffff;
}

.pm-input:focus {
  outline: none;
  border-color: #00674D;
  box-shadow: 0 0 0 3px rgba(0, 103, 77, 0.12);
}

.pm-counter {
  font-size: 0.73rem;
  color: #5C6E68;
}

.pm-info-note {
  margin: 0;
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 0.76rem;
  color: #00674D;
  background: #E6F4EE;
  border: 1px solid #B7DEC9;
  border-radius: 7px;
  padding: 7px 10px;
}

.pm-transparency-box {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 0.78rem;
  color: #92400e;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 8px;
  padding: 9px 12px;
}

.pm-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 8px;
  border-top: 1px solid #e2e8f0;
}

.btn-pm-cancel {
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #334155;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-pm-submit {
  padding: 8px 16px;
  border-radius: 8px;
  border: none;
  background: #00674D;
  color: #ffffff;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-pm-submit:hover:not(:disabled) {
  background: #00523D;
}

.btn-pm-submit:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
