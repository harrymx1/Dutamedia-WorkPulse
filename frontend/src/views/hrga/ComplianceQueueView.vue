<script setup lang="ts">
import ToastPopup from '../../components/ToastPopup.vue';
import TopBar from '../../components/TopBar.vue';
import { ref, computed, onMounted } from 'vue';
import { apiClient } from '../../api/client';
import { formatDateWib } from '../../utils/dateTime';
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Clock,
  User,
  Link2,
  X,
} from 'lucide-vue-next';

interface ComplianceEventItem {
  id: string;
  userId: string;
  eventDate: string;
  stage: 'NO_SUBMISSION' | 'PATTERN_FLAG_3X' | 'COACHING_LOGGED' | 'RECORDED_WARNING' | 'FORMAL_HR_ESCALATION';
  followUpStatus: string;
  followUpManagerNoteId?: string;
  user: { id: string; fullName: string; email: string };
  dailyRecord?: {
    id: string;
    zeroCommitmentReviewStatus?: string | null;
    zeroCommitmentReviewNote?: string | null;
    zeroCommitmentReason?: string | null;
  } | null;
  followUpManagerNote?: {
    id: string;
    noteType?: 'COACHING' | 'RECOGNITION' | 'CORRECTIVE';
    content: string;
    authorUser: { fullName: string };
  };
}

interface ComplianceSummary {
  totalEvents: number;
  openCount: number;
  patternCount: number;
  warningCount: number;
  escalationCount: number;
  noSubmissionCount: number;
}

// State
const loading = ref(false);
const events = ref<ComplianceEventItem[]>([]);
const summary = ref<ComplianceSummary | null>(null);

// Filters
const stageFilter = ref<string>('ALL');
const statusFilter = ref<string>('ALL');

// Modal
const isAddressModalOpen = ref(false);
const selectedEvent = ref<ComplianceEventItem | null>(null);
const managerNoteIdInput = ref('');
const selectedNoteType = ref<'COACHING' | 'CORRECTIVE'>('COACHING');
const submittingAddress = ref(false);

// Toast
const toastMessage = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

function showToast(msg: string, isError = false) {
  if (isError) {
    errorMessage.value = msg;
  } else {
    toastMessage.value = msg;
  }
}

async function loadData() {
  loading.value = true;
  try {
    let url = '/compliance/queue?';
    if (stageFilter.value !== 'ALL') url += `stage=${stageFilter.value}&`;
    if (statusFilter.value !== 'ALL') url += `status=${statusFilter.value}&`;

    const [eventsRes, summaryRes] = await Promise.all([
      apiClient<ComplianceEventItem[]>(url),
      apiClient<ComplianceSummary>('/compliance/summary'),
    ]);

    if (eventsRes.data) events.value = eventsRes.data;
    if (summaryRes.data) summary.value = summaryRes.data;
  } catch (err: any) {
    showToast(err.message || 'Gagal memuat antrean kepatuhan.', true);
  } finally {
    loading.value = false;
  }
}

const filteredEvents = computed(() => {
  return events.value.filter((e) => {
    if (stageFilter.value !== 'ALL' && e.stage !== stageFilter.value) return false;
    if (statusFilter.value !== 'ALL' && e.followUpStatus !== statusFilter.value) return false;
    return true;
  });
});

function isRejectedZeroCommitment(event: ComplianceEventItem | null | undefined): boolean {
  if (!event) return false;
  return (
    event.stage === 'NO_SUBMISSION' &&
    event.dailyRecord?.zeroCommitmentReviewStatus === 'REJECTED_VIOLATION'
  );
}

function resolveDefaultNoteType(event: ComplianceEventItem): 'COACHING' | 'CORRECTIVE' {
  if (event.followUpManagerNote?.noteType === 'CORRECTIVE') return 'CORRECTIVE';
  if (event.followUpManagerNote?.noteType === 'COACHING') return 'COACHING';
  if (
    isRejectedZeroCommitment(event) ||
    event.stage === 'RECORDED_WARNING' ||
    event.stage === 'FORMAL_HR_ESCALATION'
  ) {
    return 'CORRECTIVE';
  }
  return 'COACHING';
}

function formatNoteTypeLabel(noteType?: string): string {
  if (noteType === 'CORRECTIVE') return 'Tindakan Korektif';
  if (noteType === 'RECOGNITION') return 'Apresiasi';
  return 'Bimbingan';
}

function openAddressModal(event: ComplianceEventItem) {
  selectedEvent.value = event;
  managerNoteIdInput.value = event.followUpManagerNote?.content || '';
  selectedNoteType.value = resolveDefaultNoteType(event);
  isAddressModalOpen.value = true;
}

function formatStageLabel(stage: string, event?: ComplianceEventItem): string {
  if (event && isRejectedZeroCommitment(event)) {
    return '0 Komitmen Ditolak (Pelanggaran)';
  }
  switch (stage) {
    case 'PATTERN_FLAG_3X':
      return 'Pola Terlambat 3x';
    case 'RECORDED_WARNING':
      return 'Peringatan Tertulis';
    case 'FORMAL_HR_ESCALATION':
      return 'Eskalasi Direksi';
    case 'NO_SUBMISSION':
      return 'Tidak Check-in';
    case 'COACHING_LOGGED':
      return 'Sudah Dibina';
    default:
      return stage;
  }
}

function formatStatusLabel(status: string): string {
  switch (status) {
    case 'OPEN':
      return 'Belum Ditangani';
    case 'ADDRESSED':
      return 'Sudah Ditangani';
    default:
      return status;
  }
}

async function submitAddressCompliance() {
  if (!selectedEvent.value) return;
  const trimmedNote = managerNoteIdInput.value.trim();
  if (trimmedNote.length < 5) {
    showToast('Catatan tindak lanjut minimal 5 karakter.', true);
    return;
  }

  submittingAddress.value = true;
  try {
    await apiClient(`/compliance/events/${selectedEvent.value.id}/address`, {
      method: 'POST',
      body: JSON.stringify({
        managerNoteId: trimmedNote,
        noteType: selectedNoteType.value,
      }),
    });

    isAddressModalOpen.value = false;
    showToast('Tindak lanjut peristiwa kepatuhan berhasil disimpan.');
    await loadData();
  } catch (err: any) {
    showToast(err.message || 'Gagal menyimpan tindak lanjut.', true);
  } finally {
    submittingAddress.value = false;
  }
}

onMounted(() => {
  loadData();
});
</script>

<template>
  <div class="compliance-layout">
    <!-- Topbar Navigation -->
    <TopBar breadcrumb="Administration / Antrean Kepatuhan" />

    <!-- Toasts -->
    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = null"
      @clear-error="errorMessage = null"
    />

    <main class="main-content">
      <!-- Heading -->
      <div class="page-heading">
        <div>
          <span class="eyebrow">Pengawasan Kepatuhan &amp; Budaya Positif</span>
          <h1>Antrean Kepatuhan &amp; Tindak Lanjut HRGA</h1>
          <p class="subtitle">
            Pantau pelanggaran batas waktu check-in secara bertingkat. Sistem menjamin pendekatan non-punitif berorientasi pembinaan (Coaching First).
          </p>
        </div>
      </div>

      <!-- Top Metric Cards -->
      <div class="metrics-grid">
        <div class="metric-card slate">
          <div class="metric-top">
            <span class="metric-title">Tidak Check-in / 0 Komitmen</span>
            <AlertCircle :size="20" class="metric-icon" />
          </div>
          <div class="metric-value">{{ summary?.noSubmissionCount ?? 0 }}</div>
          <div class="metric-sub">Tidak mengisi laporan atau 0 Komitmen ditolak atasan</div>
        </div>

        <div class="metric-card amber">
          <div class="metric-top">
            <span class="metric-title">Pola 3x (Stage 1)</span>
            <AlertTriangle :size="20" class="metric-icon" />
          </div>
          <div class="metric-value">{{ summary?.patternCount ?? 0 }}</div>
          <div class="metric-sub">Pola keterlambatan berulang butuh klarifikasi atasan</div>
        </div>

        <div class="metric-card red">
          <div class="metric-top">
            <span class="metric-title">Peringatan Tertulis (Stage 2)</span>
            <ShieldAlert :size="20" class="metric-icon" />
          </div>
          <div class="metric-value">{{ summary?.warningCount ?? 0 }}</div>
          <div class="metric-sub">Peringatan formal yang tercatat dalam berkas HRGA</div>
        </div>

        <div class="metric-card dark-red">
          <div class="metric-top">
            <span class="metric-title">Eskalasi Direksi (Stage 3)</span>
            <Clock :size="20" class="metric-icon" />
          </div>
          <div class="metric-value">{{ summary?.escalationCount ?? 0 }}</div>
          <div class="metric-sub">Sidang evaluasi khusus bersama pimpinan eksekutif</div>
        </div>

        <div class="metric-card blue">
          <div class="metric-top">
            <span class="metric-title">Kasus Belum Ditangani</span>
            <AlertCircle :size="20" class="metric-icon" />
          </div>
          <div class="metric-value">{{ summary?.openCount ?? 0 }}</div>
          <div class="metric-sub">Total peristiwa kepatuhan yang masih menunggu tindak lanjut</div>
        </div>
      </div>

      <!-- Table Panel -->
      <div class="panel">
        <div class="panel-head">
          <div class="filter-row">
            <h2>Daftar Peristiwa Kepatuhan Aktif</h2>
            <div class="filters">
              <select v-model="stageFilter" class="filter-select">
                <option value="ALL">Semua Jenjang</option>
                <option value="PATTERN_FLAG_3X">Pola Terlambat 3x</option>
                <option value="RECORDED_WARNING">Peringatan Tertulis</option>
                <option value="FORMAL_HR_ESCALATION">Eskalasi Direksi</option>
                <option value="NO_SUBMISSION">Tidak Check-in / 0 Komitmen Ditolak</option>
              </select>

              <select v-model="statusFilter" class="filter-select">
                <option value="ALL">Semua Status</option>
                <option value="OPEN">Belum Ditangani</option>
                <option value="ADDRESSED">Sudah Ditangani</option>
              </select>
            </div>
          </div>
        </div>

        <div class="table-container">
          <div v-if="loading && events.length === 0" class="loading-state">
            <span>Memuat data kepatuhan...</span>
          </div>

          <div v-else-if="filteredEvents.length === 0" class="empty-state">
            <CheckCircle2 :size="36" class="empty-icon" />
            <h3>Tidak Ada Catatan Pelanggaran</h3>
            <p>Seluruh karyawan mematuhi disiplin pelaporan akuntabilitas dengan baik.</p>
          </div>

          <table v-else class="compliance-table">
            <thead>
              <tr>
                <th>Karyawan</th>
                <th>Tanggal Kejadian</th>
                <th>Jenjang Kepatuhan</th>
                <th>Status Tindak Lanjut</th>
                <th>Catatan Pembinaan / Solusi</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in filteredEvents" :key="item.id">
                <td class="col-user">
                  <div class="user-inline">
                    <User :size="15" />
                    <div>
                      <strong>{{ item.user.fullName }}</strong>
                      <small>{{ item.user.email }}</small>
                    </div>
                  </div>
                </td>
                <td class="col-date wp-datetime">
                  {{ formatDateWib(item.eventDate) }}
                </td>
                <td class="col-stage">
                  <span
                    class="stage-badge"
                    :class="isRejectedZeroCommitment(item) ? 'rejected_zero' : item.stage.toLowerCase()"
                  >
                    {{ formatStageLabel(item.stage, item) }}
                  </span>
                  <div
                    v-if="isRejectedZeroCommitment(item) && item.dailyRecord?.zeroCommitmentReviewNote"
                    class="stage-sub-note"
                  >
                    Catatan atasan: "{{ item.dailyRecord.zeroCommitmentReviewNote }}"
                  </div>
                </td>
                <td class="col-status">
                  <span
                    class="status-pill"
                    :class="item.followUpStatus === 'OPEN' ? 'status-open' : 'status-addressed'"
                  >
                    {{ formatStatusLabel(item.followUpStatus) }}
                  </span>
                </td>
                <td class="col-note">
                  <div v-if="item.followUpManagerNote" class="linked-note">
                    <div class="linked-note-head">
                      <span
                        class="note-type-pill"
                        :class="item.followUpManagerNote.noteType === 'CORRECTIVE' ? 'corrective' : 'coaching'"
                      >
                        {{ formatNoteTypeLabel(item.followUpManagerNote.noteType) }}
                      </span>
                      <strong>{{ item.followUpManagerNote.authorUser?.fullName }}:</strong>
                    </div>
                    <span>{{ item.followUpManagerNote.content }}</span>
                  </div>
                  <span v-else class="no-note-text">Belum ada catatan tindak lanjut</span>
                </td>
                <td class="col-action">
                  <button
                    type="button"
                    class="btn-action"
                    @click="openAddressModal(item)"
                  >
                    <Link2 :size="14" />
                    <span>{{ item.followUpStatus === 'ADDRESSED' ? 'Ubah Catatan' : 'Tindak Lanjut' }}</span>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </main>

    <!-- Modal Tindak Lanjut HRGA -->
    <div v-if="isAddressModalOpen" class="modal-backdrop" @click.self="isAddressModalOpen = false">
      <div class="modal-card">
        <div class="modal-head">
          <h3>Tindak Lanjut Peristiwa Kepatuhan</h3>
          <button type="button" class="btn-close" aria-label="Tutup" @click="isAddressModalOpen = false">
            <X :size="18" />
          </button>
        </div>
        <div class="modal-body">
          <p class="modal-hint">
            Tuliskan ringkasan tindak lanjut untuk <strong>{{ selectedEvent?.user.fullName }}</strong>
            <span v-if="selectedEvent"> ({{ formatStageLabel(selectedEvent.stage, selectedEvent) }})</span>.
            Catatan ini akan otomatis tersimpan di halaman <strong>Catatan Coaching</strong> milik karyawan sesuai jenis yang Anda pilih dan dikirim ke halaman Notifikasi.
          </p>
          <div class="form-group">
            <label>Jenis Catatan di Catatan Coaching <span class="req">*</span></label>
            <div class="note-type-choices" role="radiogroup" aria-label="Jenis Catatan Tindak Lanjut">
              <label
                class="note-type-choice coaching"
                :class="{ selected: selectedNoteType === 'COACHING' }"
              >
                <input
                  v-model="selectedNoteType"
                  type="radio"
                  value="COACHING"
                  data-testid="radio-note-type-coaching"
                />
                <div>
                  <strong>Bimbingan</strong>
                  <small>Klarifikasi &amp; pendampingan jika terjadi kendala wajar.</small>
                </div>
              </label>
              <label
                class="note-type-choice corrective"
                :class="{ selected: selectedNoteType === 'CORRECTIVE' }"
              >
                <input
                  v-model="selectedNoteType"
                  type="radio"
                  value="CORRECTIVE"
                  data-testid="radio-note-type-corrective"
                />
                <div>
                  <strong>Tindakan Korektif</strong>
                  <small>Pencatatan pelanggaran disiplin &amp; langkah perbaikan tegas.</small>
                </div>
              </label>
            </div>
          </div>
          <div class="form-group">
            <label for="followUpNoteInput">Catatan Tindak Lanjut / Pembinaan <span class="req">*</span></label>
            <textarea
              id="followUpNoteInput"
              v-model="managerNoteIdInput"
              rows="4"
              minlength="5"
              placeholder="Tuliskan ringkasan pembinaan atau tindakan korektif bersama atasan (minimal 5 karakter)..."
            ></textarea>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn-secondary" @click="isAddressModalOpen = false">Batal</button>
          <button
            type="button"
            class="btn-primary"
            :disabled="submittingAddress || managerNoteIdInput.trim().length < 5"
            @click="submitAddressCompliance"
          >
            {{ submittingAddress ? 'Menyimpan...' : 'Simpan Tindak Lanjut' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.compliance-layout {
  min-height: 100vh;
  background: var(--color-canvas, #F7FAF9);
  color: var(--color-text-primary, #0E211B);
  font-family: var(--font-sans, "Plus Jakarta Sans", system-ui, sans-serif);
}

.topbar {
  height: 56px;
  background: #fff;
  border-bottom: 1px solid #DCE7E2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  position: sticky;
  top: 0;
  z-index: 30;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-badge {
  background: #00674D;
  color: #fff;
  font-weight: 800;
  font-size: 13px;
  padding: 4px 8px;
  border-radius: 6px;
}

.brand-title {
  font-weight: 800;
  font-size: 15px;
}

.breadcrumb {
  font-size: 13px;
  color: #5C6E68;
  border-left: 1px solid #DCE7E2;
  padding-left: 12px;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.btn-topbar {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid #DCE7E2;
  background: #fff;
  font-size: 12.5px;
  font-weight: 600;
  color: #5C6E68;
  text-decoration: none;
}

.main-content {
  max-width: 1200px;
  margin: 0 auto;
  padding: 24px 20px 80px;
}

.page-heading {
  margin-bottom: 24px;
}

.eyebrow {
  font-size: 11.5px;
  font-weight: 700;
  color: #5C6E68;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

h1 {
  font-size: 24px;
  font-weight: 800;
  margin: 4px 0 6px;
}

.subtitle {
  font-size: 13.5px;
  color: #5C6E68;
  max-width: 760px;
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 14px;
  margin-bottom: 24px;
}

.metric-card {
  background: #fff;
  border: 1px solid #DCE7E2;
  border-radius: 12px;
  padding: 16px 18px;
}

.metric-card.slate { border-left: 4px solid #475569; }
.metric-card.amber { border-left: 4px solid #D97706; }
.metric-card.red { border-left: 4px solid #DC2626; }
.metric-card.dark-red { border-left: 4px solid #7F1D1D; }
.metric-card.blue { border-left: 4px solid #2563EB; }

.metric-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.metric-title {
  font-size: 12.5px;
  font-weight: 700;
  color: #5C6E68;
}

.metric-value {
  font-size: 32px;
  font-weight: 800;
  margin: 6px 0 2px;
}

.slate .metric-value { color: #334155; }
.amber .metric-value { color: #92400E; }
.red .metric-value { color: #991B1B; }
.dark-red .metric-value { color: #7F1D1D; }
.blue .metric-value { color: #075985; }

.metric-sub {
  font-size: 11.5px;
  color: #66736E;
}

.panel {
  background: #fff;
  border: 1px solid #DCE7E2;
  border-radius: 12px;
  overflow: hidden;
}

.panel-head {
  padding: 16px 20px;
  border-bottom: 1px solid #DCE7E2;
  background: #FAFCFB;
}

.filter-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.filter-row h2 {
  font-size: 16px;
  font-weight: 700;
  margin: 0;
}

.filters {
  display: flex;
  align-items: center;
  gap: 12px;
}

.filter-select {
  padding: 6px 10px;
  border: 1px solid #DCE7E2;
  border-radius: 6px;
  font-size: 12.5px;
  background: #fff;
}

.table-container {
  overflow-x: auto;
}

.compliance-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  font-size: 13px;
}

.compliance-table th {
  background: #EFF5F2;
  padding: 12px 16px;
  font-weight: 700;
  font-size: 12px;
  color: #5C6E68;
  border-bottom: 1px solid #DCE7E2;
  text-transform: uppercase;
}

.compliance-table td {
  padding: 14px 16px;
  border-bottom: 1px solid #DCE7E2;
  vertical-align: middle;
}

.user-inline {
  display: flex;
  align-items: center;
  gap: 10px;
}

.user-inline strong {
  display: block;
}

.user-inline small {
  color: #5C6E68;
}

.stage-badge {
  font-size: 10.5px;
  font-weight: 800;
  padding: 2px 6px;
  border-radius: 4px;
}

.stage-badge.pattern_flag_3x { background: #FEF3C7; color: #92400E; }
.stage-badge.recorded_warning { background: #FEE2E2; color: #991B1B; }
.stage-badge.formal_hr_escalation { background: #7F1D1D; color: #fff; }
.stage-badge.no_submission { background: #EFF5F2; color: #5C6E68; }
.stage-badge.rejected_zero { background: #FEE2E2; color: #991B1B; }
.stage-badge.coaching_logged { background: #E0F2FE; color: #075985; }

.stage-sub-note {
  margin-top: 4px;
  font-size: 11px;
  color: #66736E;
  white-space: normal;
  max-width: 220px;
  line-height: 1.35;
}

.linked-note-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 3px;
  flex-wrap: wrap;
}

.note-type-pill {
  display: inline-block;
  font-size: 10px;
  font-weight: 800;
  padding: 1px 6px;
  border-radius: 4px;
}

.note-type-pill.coaching {
  background: #E6F4EE;
  color: #00674D;
}

.note-type-pill.corrective {
  background: #FEE2E2;
  color: #991B1B;
}

.note-type-choices {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.note-type-choice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1.5px solid #DCE7E2;
  background: #fff;
  cursor: pointer;
  margin-bottom: 0;
  font-weight: 500;
}

.note-type-choice input {
  margin-top: 2px;
}

.note-type-choice strong {
  display: block;
  font-size: 12.5px;
  margin-bottom: 2px;
}

.note-type-choice small {
  display: block;
  font-size: 11px;
  color: #5C6E68;
  line-height: 1.35;
}

.note-type-choice.coaching.selected {
  border-color: #00674D;
  background: #E6F4EE;
  color: #00674D;
}

.note-type-choice.corrective.selected {
  border-color: #DC2626;
  background: #FEF2F2;
  color: #991B1B;
}

.status-pill {
  font-size: 11px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 6px;
}

.status-open { background: #FEE2E2; color: #991B1B; }
.status-addressed { background: #DCFCE7; color: #166534; }

.linked-note {
  font-size: 12px;
  background: #FAFCFB;
  padding: 6px 8px;
  border-radius: 4px;
  border: 1px solid #EFF5F2;
  max-width: 320px;
}

.no-note-text {
  font-size: 12px;
  color: #66736E;
  font-style: italic;
}

.btn-action {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 6px;
  background: #E6F4EE;
  color: #00674D;
  font-weight: 700;
  font-size: 12px;
  border: 1px solid #A9C7BC;
  cursor: pointer;
}

.btn-action:hover {
  background: #00674D;
  color: #fff;
}

.empty-state, .loading-state {
  padding: 60px 24px;
  text-align: center;
  color: #5C6E68;
}

.empty-icon {
  color: #166534;
  margin-bottom: 8px;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 20px;
}

.modal-card {
  background: #fff;
  border-radius: 12px;
  width: 100%;
  max-width: 500px;
  overflow: hidden;
  box-shadow: 0 16px 36px rgba(14, 33, 27, 0.16);
}

.modal-head {
  padding: 16px 20px;
  border-bottom: 1px solid #DCE7E2;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-head h3 {
  font-size: 15px;
  font-weight: 700;
  margin: 0;
}

.btn-close {
  background: none;
  border: none;
  font-size: 16px;
  color: #5C6E68;
  cursor: pointer;
}

.modal-body {
  padding: 20px;
}

.modal-hint {
  font-size: 12.5px;
  color: #5C6E68;
  margin-bottom: 14px;
}

.form-group {
  margin-bottom: 14px;
}

label {
  font-size: 12.5px;
  font-weight: 700;
  display: block;
  margin-bottom: 6px;
}

.req { color: #991B1B; }

input[type="text"],
textarea {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid #DCE7E2;
  border-radius: 6px;
  font-size: 13px;
  font-family: inherit;
  line-height: 1.5;
  box-sizing: border-box;
}

input[type="text"]:focus,
textarea:focus {
  outline: none;
  border-color: #00674D;
  box-shadow: 0 0 0 2px rgba(0, 103, 77, 0.15);
}

.modal-foot {
  padding: 14px 20px;
  border-top: 1px solid #DCE7E2;
  background: #FAFCFB;
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.btn-secondary {
  padding: 7px 14px;
  border-radius: 6px;
  border: 1px solid #DCE7E2;
  background: #fff;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.btn-primary {
  padding: 7px 16px;
  border-radius: 6px;
  border: none;
  background: #00674D;
  color: #fff;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-primary:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.toast-popup {
  position: fixed;
  top: 70px;
  right: 24px;
  padding: 12px 18px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 10px;
  z-index: 100;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.toast-popup.success { background: #DCFCE7; color: #166534; border: 1px solid #86EFAC; }
.toast-popup.error { background: #FEE2E2; color: #991B1B; border: 1px solid #FCA5A5; }

.col-user {
  min-width: 190px;
}

.col-date,
.col-stage,
.col-status,
.col-action {
  white-space: nowrap;
}

.col-note {
  min-width: 260px;
}

.stage-badge,
.status-pill {
  display: inline-block;
  white-space: nowrap;
}

.btn-action {
  white-space: nowrap;
}

@media (max-width: 1100px) {
  .metrics-grid { grid-template-columns: 1fr 1fr; }
}

@media (max-width: 640px) {
  .main-content {
    padding: 16px 12px 64px;
  }

  h1 {
    font-size: 20px;
  }

  .metrics-grid {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .panel-head {
    padding: 14px 16px;
  }

  .filter-row {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }

  .filters {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    width: 100%;
  }

  .filter-select {
    width: 100%;
    max-width: 100%;
    box-sizing: border-box;
  }

  .table-container {
    width: 100%;
    max-width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }

  .modal-backdrop {
    padding: 12px;
  }

  .modal-head,
  .modal-body,
  .modal-foot {
    padding: 14px 16px;
  }

  .modal-foot {
    flex-direction: column-reverse;
    align-items: stretch;
  }

  .note-type-choices {
    grid-template-columns: 1fr;
  }

  .modal-foot .btn-primary,
  .modal-foot .btn-secondary {
    width: 100%;
    text-align: center;
  }

  .toast-popup {
    left: 12px;
    right: 12px;
    top: 64px;
  }
}
</style>
