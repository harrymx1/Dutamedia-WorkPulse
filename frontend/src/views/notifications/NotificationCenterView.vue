<script setup lang="ts">
import ToastPopup from '../../components/ToastPopup.vue';
import TopBar from '../../components/TopBar.vue';
import AccessLink from '../../components/AccessLink.vue';
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { apiClient } from '../../api/client';
import { useAuthStore } from '../../stores/auth';
import { canAccessRoute } from '../../router/navigation';
import { formatTimeWib, formatDateTimeWib } from '../../utils/dateTime';
import { useUnreadNotifications } from '../../composables/useUnreadNotifications';
import {
  Bell,
  CheckCheck,
  AlertTriangle,
  Clock,
  AlertCircle,
  Search,
  Settings,
  ShieldAlert,
  Smartphone,
  Info,
  ExternalLink,
  Sparkles,
  ShieldCheck,
} from 'lucide-vue-next';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  channel: string;
  read: boolean;
  actionUrl?: string;
  relatedEntityId?: string | null;
  relatedEntityType?: string | null;
  createdAt: string;
}

const loading = ref(false);
const notifications = ref<NotificationItem[]>([]);
const unreadCount = ref(0);
const { setUnreadCount } = useUnreadNotifications();

// Active Tab: 'LIST' | 'CHANNELS'
const activeMainTab = ref<'LIST' | 'CHANNELS'>('LIST');

// Filter & Search
const activeFilter = ref<'ALL' | 'UNREAD' | 'BLOCKER' | 'DAILY'>('ALL');
const searchQuery = ref('');

// Web Push State
const pushPermission = ref<string>('default');
const pushRegistering = ref(false);

// Detail Modal
const authStore = useAuthStore();
const selectedNotification = ref<NotificationItem | null>(null);
const sharedNoteDetail = ref<any | null>(null);
const loadingNoteDetail = ref(false);

// Toasts
const toastMessage = ref('');
const errorMessage = ref('');

function showToast(msg: string, isError = false) {
  if (isError) {
    errorMessage.value = msg;
  } else {
    toastMessage.value = msg;
  }
}

async function loadNotifications() {
  loading.value = true;
  try {
    const [listRes, countRes] = await Promise.all([
      apiClient<any>('/notifications'),
      apiClient<{ unreadCount: number }>('/notifications/unread-count').catch(() => null),
    ]);
    const payload: any = listRes?.data ?? listRes;
    const rows: any[] = Array.isArray(payload) ? payload : Array.isArray(payload?.notifications) ? payload.notifications : [];
    notifications.value = rows.map((n) => ({
      ...n,
      type: n.type ?? n.triggerType ?? '',
      read: typeof n.read === 'boolean' ? n.read : !!n.readAt,
    }));
    unreadCount.value =
      countRes?.data?.unreadCount ??
      payload?.unreadCount ??
      notifications.value.filter((n) => !n.read).length;
    setUnreadCount(unreadCount.value);
  } catch (err: any) {
    showToast(err.message || 'Gagal memuat notifikasi.', true);
  } finally {
    loading.value = false;
  }
}

async function handleMarkAllAsRead() {
  if (unreadCount.value === 0) return;
  try {
    await apiClient('/notifications/read-all', { method: 'POST' });
    notifications.value.forEach((n) => {
      n.read = true;
    });
    unreadCount.value = 0;
    setUnreadCount(0);
    showToast('Seluruh notifikasi telah ditandai dibaca.');
  } catch (err: any) {
    showToast(err.message || 'Gagal menandai notifikasi.', true);
  }
}

function selectListFilter(filter: 'ALL' | 'UNREAD') {
  activeMainTab.value = 'LIST';
  activeFilter.value = filter;
}

function formatPushPermissionLabel(permission: string): string {
  switch (permission) {
    case 'granted':
      return 'Aktif';
    case 'denied':
      return 'Ditolak Peramban';
    case 'unsupported':
      return 'Tidak Didukung';
    default:
      return 'Belum Diatur';
  }
}

function getPushPermissionDescription(permission: string): string {
  switch (permission) {
    case 'granted':
      return 'Perangkat ini telah terdaftar menerima push notification.';
    case 'denied':
      return 'Izin notifikasi ditolak di peramban ini. Aktifkan izin notifikasi melalui pengaturan situs pada peramban Anda lalu muat ulang halaman.';
    case 'unsupported':
      return 'Peramban web pada perangkat ini belum mendukung push notification.';
    default:
      return 'Klik tombol di bawah untuk meminta izin push notification pada peramban Anda.';
  }
}

function getPushButtonLabel(): string {
  if (pushRegistering.value) return 'Memproses...';
  switch (pushPermission.value) {
    case 'granted':
      return 'Izin Aktif';
    case 'denied':
      return 'Ditolak di Peramban';
    case 'unsupported':
      return 'Tidak Didukung';
    default:
      return 'Aktifkan Browser Push';
  }
}

async function handleMarkAsRead(notif: NotificationItem) {
  if (notif.read) return;
  try {
    await apiClient(`/notifications/${notif.id}/read`, { method: 'POST' });
    notif.read = true;
    if (unreadCount.value > 0) unreadCount.value--;
    setUnreadCount(unreadCount.value);
  } catch (err: any) {
    // silently fail
  }
}

function isCoachingNoteNotification(notif?: NotificationItem | null): boolean {
  if (!notif) return false;
  const type = notif.type || '';
  const title = notif.title || '';
  return (
    type === 'MANAGER_NOTE_SHARED' ||
    type.includes('COACHING') ||
    title.includes('Catatan Manajerial') ||
    title.includes('Catatan Bimbingan') ||
    title.includes('Catatan Apresiasi') ||
    title.includes('Catatan Tindakan Korektif')
  );
}

interface CoachingNoteParsedLine {
  label?: string;
  value: string;
}

function parseCoachingNoteContent(content?: string): {
  isStructured: boolean;
  lines: CoachingNoteParsedLine[];
} {
  if (!content) return { isStructured: false, lines: [] };
  const rawLines = content
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: CoachingNoteParsedLine[] = [];
  let labeledCount = 0;

  for (const line of rawLines) {
    const match = line.match(/^\[([^\]]+)\]\s*:\s*(.*)$/);
    if (match) {
      labeledCount++;
      parsed.push({ label: match[1].trim(), value: match[2].trim() });
    } else {
      parsed.push({ value: line });
    }
  }

  return {
    isStructured: labeledCount > 0,
    lines: parsed,
  };
}

async function openDetail(notif: NotificationItem) {
  selectedNotification.value = notif;
  sharedNoteDetail.value = null;
  handleMarkAsRead(notif);

  // Jika notifikasi adalah catatan pembinaan (MANAGER_NOTE_SHARED), muat rincian isi catatan agar karyawan dapat membaca langsung
  if (isCoachingNoteNotification(notif) && authStore.user?.id) {
    loadingNoteDetail.value = true;
    try {
      const res = await apiClient<any[]>(`/coaching/users/${authStore.user.id}`);
      const notes = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
      if (notes.length > 0) {
        const match = (notif as any).relatedEntityId
          ? notes.find((n: any) => n.id === (notif as any).relatedEntityId)
          : notes[0];
        sharedNoteDetail.value = match || notes[0];
      }
    } catch {
      // Abaikan bila gagal memuat rincian
    } finally {
      loadingNoteDetail.value = false;
    }
  }
}

function closeDetail() {
  selectedNotification.value = null;
  sharedNoteDetail.value = null;
}

function normalizeLegacyActionUrl(url?: string): string {
  if (!url) return '';
  if (url === '/hrga/compliance' || url.startsWith('/hrga/compliance?')) {
    return url.replace('/hrga/compliance', '/compliance');
  }
  return url;
}

function canUserAccess(url?: string): boolean {
  const normalized = normalizeLegacyActionUrl(url);
  if (!normalized) return false;
  if (normalized === '/notifications' || normalized === '#') return false;
  return canAccessRoute(normalized, authStore.user);
}

function formatNoteTypeLabel(type?: string): string {
  switch (type) {
    case 'COACHING':
      return 'Bimbingan';
    case 'RECOGNITION':
      return 'Apresiasi';
    case 'CORRECTIVE':
      return 'Tindakan Korektif';
    default:
      return type || 'Catatan Pembinaan';
  }
}

function formatNotificationTypeLabel(type?: string): string {
  switch (type) {
    case 'BLOCKER_RAISED':
      return 'Alokasi Kendala';
    case 'BLOCKER_ACKNOWLEDGED':
      return 'Penerimaan Kendala';
    case 'BLOCKER_CRITICAL_ESCALATION':
    case 'BLOCKER_CRITICAL_ALERT':
    case 'BLOCKER_ESCALATED_L2':
      return 'Eskalasi Kendala';
    case 'BLOCKER_RESOLVED_AWAITING_CONFIRMATION':
      return 'Solusi Kendala';
    case 'BLOCKER_ACCEPTED_RISK_AWAITING_CONFIRMATION':
      return 'Keputusan Mitigasi Kendala';
    case 'BLOCKER_REOPENED_BY_REPORTER':
      return 'Solusi Belum Memadai';
    case 'BLOCKER_CLOSED_BY_REPORTER':
      return 'Penutupan Kendala';
    case 'BLOCKER_SUPPORT_CONTRIBUTED':
      return 'Bantuan Kendala';
    case 'BLOCKER_SUPPORT_ACCEPTED':
      return 'Respons Bantuan Kendala';
    case 'BLOCKER_SUPPORT_REJECTED':
      return 'Umpan Balik Bantuan';
    case 'BLOCKER_UPDATED_BY_REPORTER':
      return 'Perubahan Kendala';
    case 'BLOCKER_DELETED_BY_REPORTER':
      return 'Pembatalan Kendala';
    case 'BLOCKER_PAUSED':
      return 'Jeda Tiket Kendala';
    case 'BLOCKER_RESUMED':
      return 'Kendala Dilanjutkan';
    case 'BLOCKER_DEPENDENCY_UNBLOCKED':
      return 'Prasyarat Kendala Selesai';
    case 'BLOCKER_DEPENDENCY_ADDED':
      return 'Keterkaitan Kendala Ditambahkan';
    case 'BLOCKER_DEPENDENCY_UPDATED':
      return 'Keterkaitan Kendala Diperbarui';
    case 'BLOCKER_DEPENDENCY_REMOVED':
      return 'Keterkaitan Kendala Dilepas';
    case 'BLOCKER_HELP_INVITED':
      return 'Permintaan Bantuan Kendala';
    case 'POLICY_UPDATED':
      return 'Pembaruan Kebijakan';
    case 'POLICY_OWNER_ASSIGNED':
    case 'POLICY_OWNER_UPDATED':
    case 'POLICY_OWNER_REVOKED':
      return 'Tata Kelola Kebijakan';
    case 'TEMPORARY_REVIEWER_ASSIGNED':
    case 'TEMPORARY_REVIEWER_DELEGATED':
    case 'TEMPORARY_REVIEWER_UPDATED':
    case 'TEMPORARY_REVIEWER_REVOKED':
    case 'TEMPORARY_REVIEWER_TEAM_NOTICE':
      return 'Delegasi Wewenang';
    case 'MANAGER_NOTE_SHARED':
      return 'Catatan Pembinaan';
    case 'LEAVE_REQUESTED':
    case 'LEAVE_APPROVED':
    case 'LEAVE_REJECTED':
    case 'LEAVE_RECONCILED':
    case 'LEAVE_RECORDED':
    case 'LEAVE_UPDATED':
    case 'LEAVE_DELETED':
      return 'Catatan Cuti Resmi';
    case 'EXEMPTION_GRANTED':
    case 'EXEMPTION_UPDATED':
    case 'EXEMPTION_DELETED':
      return 'Dispensasi Resmi';
    case 'CORRECTION_REQUESTED':
    case 'CORRECTION_SUBMITTED':
    case 'CORRECTION_APPROVED':
    case 'CORRECTION_REJECTED':
      return 'Koreksi Komitmen';
    case 'EOD_REMINDER':
    case 'MORNING_REMINDER':
      return 'Pengingat Harian';
    case 'ADDITIONAL_WORK_UPDATED':
    case 'ADDITIONAL_WORK_DELETED':
      return 'Pekerjaan Tambahan';
    case 'ZERO_COMMITMENT_SUBMITTED':
      return 'Laporan 0 Komitmen';
    case 'ZERO_COMMITMENT_APPROVED':
      return 'Persetujuan 0 Komitmen';
    case 'ZERO_COMMITMENT_REJECTED_REOPENED':
      return 'Penolakan 0 Komitmen';
    case 'ZERO_COMMITMENT_VIOLATION':
      return 'Pelanggaran 0 Komitmen';
    case 'COMPLIANCE_PATTERN_ALERT':
      return 'Peringatan Kepatuhan';
    case 'AI_SERVICE_CIRCUIT_OPEN':
      return 'Gangguan Layanan AI';
    case 'TEST_SIMULATION':
      return 'Simulasi Notifikasi';
    default: {
      if (!type) return 'Pemberitahuan Sistem';
      if (type.includes('ESCALAT')) return 'Eskalasi Kendala';
      if (type.startsWith('BLOCKER_')) return 'Tiket Kendala';
      if (type.startsWith('ADDITIONAL_WORK_')) return 'Pekerjaan Tambahan';
      if (type.startsWith('POLICY_OWNER_')) return 'Tata Kelola Kebijakan';
      if (type.startsWith('POLICY_')) return 'Pembaruan Kebijakan';
      if (type.startsWith('TEMPORARY_REVIEWER_')) return 'Delegasi Wewenang';
      if (type.startsWith('LEAVE_')) return 'Catatan Cuti Resmi';
      if (type.startsWith('EXEMPTION_')) return 'Dispensasi Resmi';
      if (type.startsWith('CORRECTION_')) return 'Koreksi Komitmen';
      if (type.includes('COACHING') || type.includes('NOTE')) return 'Catatan Pembinaan';
      if (type.includes('REMINDER')) return 'Pengingat Harian';
      if (type.includes('COMPLIANCE')) return 'Peringatan Kepatuhan';
      return 'Pemberitahuan Sistem';
    }
  }
}

const DAILY_FILTER_KEYWORDS = [
  'COMMITMENT',
  'REMINDER',
  'POLICY',
  'ADDITIONAL_WORK',
  'CORRECTION',
  'LEAVE',
  'MANAGER_NOTE',
  'COACHING',
];

const filteredNotifications = computed(() => {
  return notifications.value.filter((n) => {
    if (activeFilter.value === 'UNREAD' && n.read) return false;
    if (activeFilter.value === 'BLOCKER' && !n.type.includes('BLOCKER')) return false;
    if (
      activeFilter.value === 'DAILY' &&
      !DAILY_FILTER_KEYWORDS.some((keyword) => n.type.includes(keyword))
    ) {
      return false;
    }

    if (searchQuery.value.trim()) {
      const q = searchQuery.value.toLowerCase();
      return n.title.toLowerCase().includes(q) || n.message.toLowerCase().includes(q);
    }
    return true;
  });
});

async function requestPushPermission() {
  pushRegistering.value = true;
  try {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const permission = await Notification.requestPermission();
      pushPermission.value = permission;
      if (permission === 'granted') {
        await apiClient('/notifications/push-subscription', {
          method: 'POST',
          body: JSON.stringify({
            endpoint: 'https://fcm.googleapis.com/simulated-push-token',
            p256dh: 'simulated-key-p256dh',
            auth: 'simulated-auth-secret',
          }),
        });
        showToast('Izin Browser Push berhasil diaktifkan.');
      } else {
        showToast('Izin Browser Push tidak diizinkan oleh browser.', true);
      }
    } else {
      pushPermission.value = 'unsupported';
      showToast('Peramban web ini tidak mendukung push notification API.', true);
    }
  } catch (err: any) {
    showToast(err.message || 'Gagal mendaftarkan browser push.', true);
  } finally {
    pushRegistering.value = false;
  }
}

function formatTime(isoStr: string) {
  return formatTimeWib(isoStr);
}

function isDelegationNotification(notifOrType?: NotificationItem | string | null): boolean {
  if (!notifOrType) return false;
  if (typeof notifOrType === 'string') {
    return (
      notifOrType.includes('TEMPORARY_REVIEWER') ||
      notifOrType.includes('POLICY') ||
      notifOrType.includes('BLOCKER')
    );
  }
  if (isCoachingNoteNotification(notifOrType)) {
    return false;
  }
  const t = notifOrType.type || '';
  const title = notifOrType.title || '';
  const msg = notifOrType.message || '';
  return (
    t.includes('TEMPORARY_REVIEWER') ||
    t.includes('POLICY') ||
    (t.includes('BLOCKER') && msg.includes('\n')) ||
    title.includes('Kebijakan') ||
    msg.includes('Kategori Kebijakan:')
  );
}

function normalizeStructuredMessage(raw: string): string {
  if (!raw) return '';
  let text = raw.replace(/\r\n/g, '\n');
  if (!text.includes('\n') && text.includes('Kategori Kebijakan:')) {
    const splitKeys = [
      'Kategori Kebijakan:',
      'Pemilik Kebijakan Baru:',
      'Pemilik Sebelumnya:',
      'Pejabat Sebelumnya:',
      'Dialihkan Kepada:',
      'Pemilik Baru:',
      'Personil yang Dicabut:',
      'Status Wewenang Anda:',
      'Status Wewenang:',
      'Mulai Berlaku:',
      'Tanggal Pencabutan:',
      'Batas Tepat Waktu Pagi:',
      'Batas Kunci Formulir Pagi (Cut-Off):',
      'Batas Tepat Waktu Sore (EOD):',
      'Batas Kunci Formulir Sore (EOD Cut-Off):',
      'Batas Respon Jenjang Pertama:',
      'Batas Penanganan Jenjang Lanjutan:',
      'Batas Waktu Naik ke Atasan Berikutnya:',
      'Batas Respon Atasan Langsung:',
      'Batas Respon Kepala Divisi:',
      'Batas Naik ke Atasan Berikutnya:',
      'Ambang Peringatan Saran AMBER:',
      'Ambang Peringatan Saran YELLOW:',
      'Proteksi Hak Opsi GREEN:',
      'Batas Maksimal Pengajuan Koreksi:',
      'Waktu Pengingat:',
      'Artinya bagi Anda:',
      'Alasan Perubahan:',
      'Diubah Oleh:',
      'Ditetapkan Oleh:',
      'Dicabut Oleh:',
    ];
    for (const key of splitKeys) {
      text = text.replace(new RegExp(`\\s+(?=${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'g'), '\n');
    }
  }
  return text;
}

function cleanStructuredLine(line: string): { label?: string; value: string; text: string } {
  const colonIdx = line.indexOf(':');
  if (colonIdx === -1) {
    return { value: line, text: line };
  }
  let label = line.substring(0, colonIdx).trim();
  let value = line.substring(colonIdx + 1).trim();

  // Normalisasi label lama dan bersihkan awalan "Tetap " agar tampilan selalu rapi
  if (label === 'Batas Respon Atasan Langsung') label = 'Batas Respon Jenjang Pertama';
  if (label === 'Batas Respon Kepala Divisi') label = 'Batas Penanganan Jenjang Lanjutan';
  if (label === 'Batas Naik ke Atasan Berikutnya') label = 'Batas Waktu Naik ke Atasan Berikutnya';
  if (label === 'Alasan Pengembalian') label = 'Catatan / Alasan Belum Memadai';
  if (label === 'Ambang Peringatan Saran AMBER') label = 'Ambang Peringatan Saran YELLOW';
  if (label === 'Justifikasi Risiko') label = 'Alasan Lanjut dengan Mitigasi';
  value = value.replace(/^Tetap\s+/i, '');

  return { label, value, text: `${label}: ${value}` };
}

function getNotificationPreview(message: string): string {
  if (!message) return '';
  const normalized = normalizeStructuredMessage(message);
  if (normalized.includes('\n')) {
    const rawLines = normalized
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (rawLines.some((l) => l.startsWith('Judul Kendala:'))) {
      return rawLines[0] || '';
    }
    const lines = rawLines.map((l) => cleanStructuredLine(l).text);
    const intro = lines[0] || '';
    const impactLine = lines.find((l) => l.startsWith('Artinya bagi Anda:'));
    if (impactLine) {
      return `${intro}\n${impactLine}`;
    }
    return lines.slice(0, 6).join('\n');
  }
  return message;
}

const ACTION_BUTTON_LABELS: Record<string, string> = {
  '/admin/leaves': 'Buka Pencatatan Cuti Resmi',
  '/compliance': 'Buka Antrean Kepatuhan',
  '/dashboard': 'Buka Pulse Dashboard',
  '/blockers': 'Buka Antrean Eskalasi Blocker',
  '/daily/morning': 'Buka Morning Commitment',
  '/daily/additional-work': 'Buka Pekerjaan Tambahan',
  '/daily/eod': 'Buka Evaluasi Sore (EOD)',
  '/daily/history': 'Lihat Riwayat Cuti & Dispensasi',
  '/admin/policies': 'Buka Pengaturan Kebijakan',
  '/admin/ai-settings': 'Buka Pengaturan Layanan AI',
  '/corrections/review': 'Buka Review Koreksi',
  '/corrections/morning': 'Buka Koreksi Komitmen Pagi',
  '/corrections/eod': 'Buka Koreksi Evaluasi Sore',
};

function getActionButtonLabel(actionUrl?: string): string {
  const normalized = normalizeLegacyActionUrl(actionUrl);
  if (!normalized) return 'Buka Halaman Terkait';
  const basePath = normalized.split('?')[0];
  if (ACTION_BUTTON_LABELS[normalized]) return ACTION_BUTTON_LABELS[normalized];
  if (ACTION_BUTTON_LABELS[basePath]) return ACTION_BUTTON_LABELS[basePath];
  if (basePath === '/raise-blockers') return 'Lihat & Konfirmasi Tiket Saya';
  return 'Buka Halaman Terkait';
}

function resolveNotificationActionUrl(notif?: NotificationItem | null): string {
  const raw = normalizeLegacyActionUrl(notif?.actionUrl);
  if (!raw) return '';
  const basePath = raw.split('?')[0];
  const entityId = notif?.relatedEntityId ? String(notif.relatedEntityId).trim() : '';
  if (
    entityId &&
    !raw.includes('ticketId=') &&
    (basePath === '/raise-blockers' || basePath === '/blockers')
  ) {
    const sep = raw.includes('?') ? '&' : '?';
    if (basePath === '/raise-blockers' && !raw.includes('tab=')) {
      return `${raw}${sep}tab=mine&ticketId=${encodeURIComponent(entityId)}`;
    }
    return `${raw}${sep}ticketId=${encodeURIComponent(entityId)}`;
  }
  return raw;
}

function getDelegationHeading(notifOrType?: NotificationItem | string | null): string {
  const type = typeof notifOrType === 'string' ? notifOrType : (notifOrType?.type || '');
  const title = typeof notifOrType === 'object' && notifOrType ? (notifOrType.title || '') : '';
  if (type === 'BLOCKER_RAISED') return 'Rincian Alokasi Tiket Kendala (Blocker)';
  if (type === 'BLOCKER_ACKNOWLEDGED') return 'Rincian Penerimaan & Penanganan Tiket Kendala';
  if (type === 'BLOCKER_CRITICAL_ESCALATION' || (type.includes('BLOCKER') && type.includes('ESCALAT'))) {
    return 'Rincian Eskalasi Darurat Kendala (Critical)';
  }
  if (type === 'BLOCKER_RESOLVED_AWAITING_CONFIRMATION') return 'Rincian Penyelesaian Kendala oleh PIC';
  if (type === 'BLOCKER_ACCEPTED_RISK_AWAITING_CONFIRMATION') return 'Rincian Keputusan Lanjut dengan Mitigasi';
  if (type === 'BLOCKER_REOPENED_BY_REPORTER') {
    if (title.startsWith('Mitigasi Belum Memadai')) {
      return 'Rincian Mitigasi Belum Memadai (Perlu Penanganan Ulang)';
    }
    if (title.startsWith('Solusi Belum Memadai')) {
      return 'Rincian Solusi Belum Memadai (Perlu Penanganan Ulang)';
    }
    return 'Rincian Solusi / Mitigasi Belum Memadai (Perlu Penanganan Ulang)';
  }
  if (type === 'BLOCKER_CLOSED_BY_REPORTER') return 'Rincian Konfirmasi & Penutupan Tiket';
  if (type === 'BLOCKER_SUPPORT_CONTRIBUTED') return 'Rincian Kontribusi Bantuan Kendala';
  if (type === 'BLOCKER_SUPPORT_ACCEPTED') return 'Rincian Konfirmasi Bantuan (Membantu Sebagian)';
  if (type === 'BLOCKER_SUPPORT_REJECTED') return 'Rincian Umpan Balik Bantuan (Kendala Masih Berlanjut)';
  if (type === 'BLOCKER_UPDATED_BY_REPORTER') return 'Rincian Pembaruan Laporan Kendala oleh Pelapor';
  if (type === 'BLOCKER_DELETED_BY_REPORTER') return 'Rincian Penghapusan Tiket Kendala oleh Pelapor';
  if (type === 'BLOCKER_PAUSED') return 'Rincian Penjedaan Sementara Tiket Kendala';
  if (type === 'BLOCKER_RESUMED') return 'Rincian Dilanjutkannya Penanganan Tiket Kendala';
  if (type === 'BLOCKER_DEPENDENCY_UNBLOCKED') return 'Rincian Prasyarat Kendala Selesai & Siap Dilanjutkan';
  if (type === 'BLOCKER_DEPENDENCY_ADDED') return 'Rincian Penambahan Keterkaitan Tiket Kendala';
  if (type === 'BLOCKER_DEPENDENCY_UPDATED') return 'Rincian Pembaruan Keterkaitan Tiket Kendala';
  if (type === 'BLOCKER_DEPENDENCY_REMOVED') return 'Rincian Pelepasan Keterkaitan Tiket Kendala';
  if (type === 'BLOCKER_HELP_INVITED') return 'Rincian Undangan Bantuan Tiket Kendala';
  if (type.includes('BLOCKER')) return 'Rincian Pemberitahuan Tiket Kendala';
  if (type === 'POLICY_OWNER_ASSIGNED') return 'Rincian Penetapan Pemilik Kebijakan';
  if (type === 'POLICY_OWNER_UPDATED') return 'Rincian Perubahan Pemilik Kebijakan';
  if (type === 'POLICY_OWNER_REVOKED') return 'Rincian Pencabutan Wewenang Pemilik Kebijakan';
  if (type.includes('POLICY') || title.includes('Kebijakan')) return 'Rincian Perubahan Kebijakan Operasional';
  if (!type) return 'Mandat Wewenang & Tata Kelola Delegasi Reviewer';
  if (type.includes('TEAM_NOTICE')) return 'Rincian Pelimpahan Wewenang Atasan Tim Anda';
  if (type.includes('ASSIGNED')) return 'Rincian Mandat Penugasan Reviewer Sementara';
  if (type.includes('DELEGATED')) return 'Rincian Mandat Pelimpahan Wewenang Peninjauan';
  if (type.includes('UPDATED')) return 'Rincian Pembaruan Ketentuan Pendelegasian';
  if (type.includes('REVOKED')) return 'Rincian Pengakhiran & Pemulihan Wewenang Peninjauan';
  return 'Mandat Wewenang & Tata Kelola Delegasi Reviewer';
}

interface DelegationLineItem {
  label: string;
  value: string;
  isHighlight?: boolean;
}

interface DelegationParsedContent {
  introText: string;
  items: DelegationLineItem[];
}

function parseDelegationContent(message: string): DelegationParsedContent {
  if (!message) return { introText: '', items: [] };

  let introText = '';
  const items: DelegationLineItem[] = [];
  const normalized = normalizeStructuredMessage(message);

  // 1. Jika pesan sudah berformat newline (format baru terstruktur)
  if (normalized.includes('\n')) {
    const rawLines = normalized.split('\n').map(l => l.trim()).filter(Boolean);
    for (let lineIdx = 0; lineIdx < rawLines.length; lineIdx++) {
      const line = rawLines[lineIdx];
      const colonIdx = line.indexOf(':');
      // Jika baris adalah narasi personal pengantar (baris pertama berupa kalimat utuh berakhiran titik)
      if (
        colonIdx === -1 ||
        (lineIdx === 0 && line.endsWith('.')) ||
        line.startsWith('Anda telah') ||
        line.startsWith('Wewenang peninjauan Anda') ||
        line.startsWith('Ketentuan pelimpahan') ||
        line.startsWith('Pelimpahan wewenang') ||
        line.startsWith('Mulai ')
      ) {
        if (!introText) {
          introText = line;
          continue;
        }
      }

      if (colonIdx !== -1) {
        const cleaned = cleanStructuredLine(line);
        const label = cleaned.label || '';
        const value = cleaned.value;
        if (label.toLowerCase() === 'tindak lanjut anda') {
          continue;
        }
        if (label.toLowerCase() === 'kategori & keparahan') {
          const katMatch = value.match(
            /^(.+?)\s*—\s*Tingkat\s*(.+?)\s*\(Dampak:\s*(.+?)\)\s*$/i,
          );
          if (katMatch) {
            items.push(
              { label: 'Kategori Kendala', value: katMatch[1].trim(), isHighlight: true },
              { label: 'Tingkat Keparahan', value: katMatch[2].trim(), isHighlight: true },
              { label: 'Dampak Kendala', value: katMatch[3].trim(), isHighlight: true },
            );
            continue;
          }
        }

        const isHighlight =
          label.toLowerCase() === 'pelapor' ||
          [
            'Judul Kendala',
            'Kategori Kendala',
            'Tingkat Keparahan',
            'Dampak Kendala',
            'Kategori & Keparahan',
            'Target Respons',
            'Target Penyelesaian',
            'Status Tiket',
            'Status Terakhir',
            'Aksi Bantuan yang Diterima',
            'Catatan Progres & Sisa Kendala',
            'Bantuan yang Dicoba',
            'Catatan / Kendala yang Masih Terjadi',
            'Catatan / Alasan Belum Memadai',
            'Kategori Alasan Hapus',
            'Detail Alasan Penghapusan',
            'Penanggung Jawab Awal (PIC)',
            'Penanggung Jawab (PIC)',
            'Mandat',
            'Wewenang',
            'Status',
            'Kategori Kebijakan',
            'Pemilik Kebijakan Baru',
            'Pemilik Baru',
            'Pemilik Sebelumnya',
            'Pejabat Sebelumnya',
            'Dialihkan Kepada',
            'Personil yang Dicabut',
            'Periode Berlaku',
            'Periode Pelimpahan',
            'Periode Baru',
            'Pejabat Pengganti',
            'Menggantikan',
            'Mulai Berlaku',
            'Tanggal Pencabutan',
            'Batas Tepat Waktu',
            'Batas Kunci',
            'Batas Respon',
            'Batas Penanganan',
            'Batas Waktu Naik',
            'Batas Naik',
            'Ambang Peringatan',
            'Batas Maksimal',
            'Artinya bagi Anda',
          ].some(h => label.toLowerCase().includes(h.toLowerCase()));
        items.push({ label, value, isHighlight });
      } else {
        items.push({ label: 'Keterangan', value: line, isHighlight: false });
      }
    }
    return { introText, items };
  }

  // 2. Fallback untuk pesan lama (satu paragraf) agar tetap terpecah rapi
  const firstSentenceMatch = message.match(/^([^.]+?\.)/);
  if (firstSentenceMatch) {
    introText = firstSentenceMatch[1].trim();
  }

  // Ekstrak wewenang
  if (message.includes('Wewenang mencakup')) {
    const authMatch = message.match(/Wewenang mencakup\s+([^\.]+?)(?=\.\s*Alasan|$)/i);
    if (authMatch && authMatch[1]) {
      items.push({ label: 'Cakupan Wewenang', value: authMatch[1].trim(), isHighlight: true });
    }
  } else {
    items.push({
      label: 'Cakupan Wewenang',
      value: 'Persetujuan cuti dan review koreksi komitmen tim',
      isHighlight: true,
    });
  }

  // Ekstrak Divisi
  const divMatch = message.match(/Divisi\s+([A-Za-z0-9_]+)/i);
  if (divMatch && divMatch[1]) {
    items.push({ label: 'Divisi Target', value: divMatch[1].trim(), isHighlight: false });
  }

  // Ekstrak Siapa yang digantikan / Pengganti
  if (message.includes('menggantikan')) {
    const match = message.match(/menggantikan\s+([^pada]+?)\s+pada/i);
    if (match && match[1]) {
      items.push({ label: 'Menggantikan', value: match[1].trim(), isHighlight: true });
    }
  } else if (message.includes('didelegasikan sementara kepada')) {
    const match = message.match(/didelegasikan sementara kepada\s+([^pada]+?)\s+pada/i);
    if (match && match[1]) {
      items.push({ label: 'Pejabat Pengganti', value: match[1].trim(), isHighlight: true });
    }
  }

  // Ekstrak Periode
  const periodMatch = message.match(/periode\s+([^\.]+?)(?=\.\s*Wewenang|\.\s*Catatan|\.|$)/i);
  if (periodMatch && periodMatch[1]) {
    items.push({ label: 'Periode Berlaku', value: periodMatch[1].trim(), isHighlight: true });
  }

  // Ekstrak Alasan
  const reasonMatch = message.match(/Alasan[^:]*:\s*"([^"]+)"/i);
  if (reasonMatch && reasonMatch[1]) {
    items.push({ label: 'Alasan Pelimpahan', value: reasonMatch[1].trim(), isHighlight: false });
  }

  // Ekstrak Penerbit / Pemroses
  const issuerMatch = message.match(/(?:Diterbitkan|Diperbarui|Diproses)\s+oleh:\s*([^.]+)/i);
  if (issuerMatch && issuerMatch[1]) {
    items.push({ label: 'Penanggung Jawab', value: issuerMatch[1].trim(), isHighlight: false });
  }

  return { introText, items };
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && selectedNotification.value) {
    closeDetail();
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    if ('Notification' in window) {
      pushPermission.value = Notification.permission;
    }
    window.addEventListener('keydown', handleKeydown);
  }
  loadNotifications();
});

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown);
  }
});
</script>

<template>
  <div class="notif-layout">
    <!-- Topbar -->
    <TopBar breadcrumb="Workspace / Notifications" />

    <!-- Toasts -->
    <ToastPopup
      :toast-message="toastMessage"
      :error-message="errorMessage"
      @clear-toast="toastMessage = ''"
      @clear-error="errorMessage = ''"
    />

    <main class="main-content">
      <!-- Page Heading -->
      <div class="page-heading">
        <div>
          <span class="eyebrow">Pusat Komunikasi &amp; Pembaruan</span>
          <h1>Web Notification Center</h1>
          <p class="subtitle">
            Pusat pemantauan pemberitahuan komitmen kerja, eskalasi kendala, status pengajuan koreksi/cuti, serta pengingat aktivitas harian.
          </p>
        </div>
        <div class="heading-actions">
          <span class="pill amber">
            <span class="dot-sm"></span>
            {{ unreadCount }} belum dibaca
          </span>
          <button
            type="button"
            class="btn btn-secondary"
            data-testid="mark-all-read-btn"
            :disabled="unreadCount === 0 || loading"
            @click="handleMarkAllAsRead"
          >
            <CheckCheck :size="15" />
            <span>Tandai semua dibaca</span>
          </button>
        </div>
      </div>

      <!-- Metric Summary Cards -->
      <div class="summary-strip">
        <div class="metric-card" data-testid="metric-card-all" @click="selectListFilter('ALL')">
          <div class="metric-head">
            <span class="metric-label">Total Notifikasi</span>
            <Bell :size="18" class="metric-icon" />
          </div>
          <div class="metric-value">{{ notifications.length }}</div>
          <div class="metric-note">Tercatat dalam sistem</div>
        </div>

        <div class="metric-card" data-testid="metric-card-unread" @click="selectListFilter('UNREAD')">
          <div class="metric-head">
            <span class="metric-label">Belum Dibaca</span>
            <AlertCircle :size="18" class="metric-icon text-amber" />
          </div>
          <div class="metric-value text-amber">{{ unreadCount }}</div>
          <div class="metric-note">Perlu peninjauan Anda</div>
        </div>

        <div class="metric-card" data-testid="metric-card-push" @click="activeMainTab = 'CHANNELS'">
          <div class="metric-head">
            <span class="metric-label">Browser Push Perangkat</span>
            <Smartphone :size="18" class="metric-icon" />
          </div>
          <div class="metric-value" data-testid="push-permission-metric">{{ formatPushPermissionLabel(pushPermission) }}</div>
          <div class="metric-note">Status izin peramban</div>
        </div>
      </div>

      <!-- Main Tabs -->
      <div class="view-tabs" role="tablist">
        <button
          type="button"
          class="view-tab"
          :class="{ active: activeMainTab === 'LIST' }"
          @click="activeMainTab = 'LIST'"
        >
          <Bell :size="16" />
          <span>Daftar Notifikasi</span>
          <span v-if="unreadCount > 0" class="tab-badge">{{ unreadCount }}</span>
        </button>
        <button
          type="button"
          class="view-tab"
          :class="{ active: activeMainTab === 'CHANNELS' }"
          @click="activeMainTab = 'CHANNELS'"
        >
          <Settings :size="16" />
          <span>Pengaturan Kanal &amp; Perangkat</span>
        </button>
      </div>

      <!-- TAB 1: DAFTAR NOTIFIKASI -->
      <div v-if="activeMainTab === 'LIST'" class="tab-panel">
        <section class="panel">
          <div class="filter-row">
            <div class="tabs">
              <button
                type="button"
                class="filter-pill"
                :class="{ active: activeFilter === 'ALL' }"
                @click="activeFilter = 'ALL'"
              >
                Semua
              </button>
              <button
                type="button"
                class="filter-pill"
                :class="{ active: activeFilter === 'UNREAD' }"
                @click="activeFilter = 'UNREAD'"
              >
                Belum Dibaca ({{ unreadCount }})
              </button>
              <button
                type="button"
                class="filter-pill"
                :class="{ active: activeFilter === 'BLOCKER' }"
                @click="activeFilter = 'BLOCKER'"
              >
                Blocker &amp; Eskalasi
              </button>
              <button
                type="button"
                class="filter-pill"
                :class="{ active: activeFilter === 'DAILY' }"
                @click="activeFilter = 'DAILY'"
              >
                Komitmen &amp; Pengingat
              </button>
            </div>

            <div class="search-wrap">
              <Search :size="15" class="search-icon" />
              <input
                v-model="searchQuery"
                type="search"
                class="search-input"
                placeholder="Cari notifikasi..."
              />
            </div>
          </div>

          <div v-if="loading" class="empty-state">
            <Clock :size="24" class="spin" />
            <p>Memuat notifikasi...</p>
          </div>

          <div v-else-if="filteredNotifications.length === 0" class="empty-state">
            <Bell :size="32" />
            <p>Tidak ada notifikasi yang sesuai filter.</p>
          </div>

          <div v-else class="notif-list">
            <div
              v-for="item in filteredNotifications"
              :key="item.id"
              class="notif-item"
              :class="{ unread: !item.read }"
              @click="openDetail(item)"
            >
              <div
                class="item-icon-box"
                :class="{
                  red: item.type.includes('BLOCKER'),
                  amber: item.type.includes('REMINDER'),
                  blue: item.type.includes('LEAVE') || item.type.includes('CORRECTION'),
                  green: item.type.includes('APPROVAL') || item.type.includes('RESOLVED'),
                }"
              >
                <AlertTriangle v-if="item.type.includes('BLOCKER')" :size="18" />
                <Clock v-else-if="item.type.includes('REMINDER')" :size="18" />
                <ShieldAlert v-else-if="item.type.includes('COMPLIANCE')" :size="18" />
                <Bell v-else :size="18" />
              </div>

              <div class="item-content">
                <div class="item-title-row">
                  <span v-if="!item.read" class="unread-dot"></span>
                  <strong class="item-title">{{ item.title }}</strong>
                </div>
                <p class="item-desc">{{ getNotificationPreview(item.message) }}</p>
                <div class="item-meta">
                  <span class="context-chip">{{ formatNotificationTypeLabel(item.type) }}</span>
                  <span class="item-time wp-datetime">{{ formatTime(item.createdAt) }}</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- TAB 2: PENGATURAN KANAL & PERANGKAT -->
      <div v-else class="tab-panel">
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Izin Notifikasi Web Push Perangkat</h2>
              <p class="panel-subtitle">Aktifkan notifikasi peramban agar Anda tidak melewatkan eskalasi blocker mendesak.</p>
            </div>
          </div>

          <div class="panel-body">
            <div class="push-status-card">
              <div class="push-status-icon">
                <Smartphone :size="24" />
              </div>
              <div>
                <h3>
                  Status Izin Peramban:
                  <strong data-testid="push-permission-status">{{ formatPushPermissionLabel(pushPermission) }}</strong>
                </h3>
                <p class="panel-subtitle" data-testid="push-permission-desc">
                  {{ getPushPermissionDescription(pushPermission) }}
                </p>
              </div>
              <button
                type="button"
                class="btn btn-primary"
                data-testid="push-enable-btn"
                :disabled="pushRegistering || pushPermission === 'granted' || pushPermission === 'denied' || pushPermission === 'unsupported'"
                @click="requestPushPermission"
              >
                <Bell :size="15" />
                <span>{{ getPushButtonLabel() }}</span>
              </button>
            </div>

            <div class="info-note">
              <Info :size="18" class="info-icon" />
              <div>
                <strong>Konfigurasi Pengiriman:</strong> Notifikasi sistem dikirim ke daftar notifikasi aplikasi ini dan ke notifikasi peramban web bila diizinkan. Pengaturan saluran lengkap tersedia pada menu <strong>Saluran Notifikasi</strong> (khusus Admin / Pimpinan).
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- Detail Modal -->
      <div
        v-if="selectedNotification"
        class="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Rincian Pemberitahuan"
        @click.self="closeDetail"
      >
        <div class="modal-card">
          <div class="modal-header">
            <h3>Rincian Pemberitahuan</h3>
            <button type="button" class="close-btn" aria-label="Tutup rincian" @click="closeDetail">✕</button>
          </div>
          <div class="modal-body">
            <h4 class="modal-title">{{ selectedNotification.title }}</h4>
            <!-- Teks deskripsi umum HANYA jika bukan notifikasi terstruktur atau coaching callout -->
            <p v-if="!isDelegationNotification(selectedNotification) && !sharedNoteDetail" class="modal-desc">
              {{ selectedNotification.message }}
            </p>

            <!-- Box Rincian Khusus Catatan Pembinaan jika tipe MANAGER_NOTE_SHARED -->
            <div v-if="sharedNoteDetail" class="coaching-note-callout">
              <div class="callout-head">
                <Sparkles :size="16" class="callout-icon" />
                <strong>{{ formatNoteTypeLabel(sharedNoteDetail.noteType) }} dari {{ sharedNoteDetail.authorUser?.fullName || 'Atasan' }}</strong>
              </div>
              <div
                v-if="parseCoachingNoteContent(sharedNoteDetail.content).isStructured"
                class="coaching-structured-list"
                data-testid="coaching-structured-content"
              >
                <div
                  v-for="(line, idx) in parseCoachingNoteContent(sharedNoteDetail.content).lines"
                  :key="idx"
                  class="coaching-structured-item"
                >
                  <span v-if="line.label" class="coaching-item-label">{{ line.label }}</span>
                  <p class="coaching-item-value">{{ line.value }}</p>
                </div>
              </div>
              <p v-else class="callout-body">{{ sharedNoteDetail.content }}</p>
            </div>

            <!-- Box Rincian Khusus Pendelegasian Wewenang & Perubahan Kebijakan -->
            <div v-if="isDelegationNotification(selectedNotification)" class="delegation-note-callout">
              <div class="callout-head">
                <ShieldCheck :size="18" class="callout-icon" />
                <strong>{{ getDelegationHeading(selectedNotification) }}</strong>
              </div>

              <!-- Kalimat Pengantar Personal Spesifik -->
              <p
                v-if="parseDelegationContent(selectedNotification.message).introText"
                class="delegation-intro-text"
              >
                {{ parseDelegationContent(selectedNotification.message).introText }}
              </p>

              <div class="delegation-grid">
                <div
                  v-for="(row, idx) in parseDelegationContent(selectedNotification.message).items"
                  :key="idx"
                  class="delegation-row"
                >
                  <span class="row-label">{{ row.label }}:</span>
                  <span class="row-value" :class="{ highlight: row.isHighlight }">{{ row.value }}</span>
                </div>
              </div>
            </div>

            <div class="modal-detail-box">
              <div class="detail-row">
                <span>Waktu Diterima:</span>
                <span class="wp-datetime">{{ formatDateTimeWib(selectedNotification.createdAt) }}</span>
              </div>
            </div>

            <!-- Tombol Buka Antrean / Halaman Terkait hanya tampil jika actionUrl valid, bukan ke /notifications, dan pengguna punya izin -->
            <div
              v-if="selectedNotification.actionUrl && selectedNotification.actionUrl !== '/notifications' && canUserAccess(selectedNotification.actionUrl)"
              class="action-link-wrap"
            >
              <AccessLink
                :to="resolveNotificationActionUrl(selectedNotification)"
                class="btn btn-primary"
                data-testid="notification-action-link"
              >
                <ExternalLink :size="15" />
                <span>{{ getActionButtonLabel(selectedNotification.actionUrl) }}</span>
              </AccessLink>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.notif-layout {
  min-height: 100vh;
  max-width: 100%;
  overflow-x: clip;
  box-sizing: border-box;
  background: var(--color-canvas, #F7FAF9);
  color: var(--color-text-primary, #0E211B);
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 24px;
  background: #FFFFFF;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-badge {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--color-brand-primary, #00674D);
  color: #FFFFFF;
  font-weight: 800;
  display: grid;
  place-items: center;
}

.brand-title {
  font-weight: 800;
  font-size: 16px;
}

.breadcrumb {
  font-size: 13.5px;
  color: var(--color-text-secondary, #5C6E68);
  margin-left: 8px;
}

.btn-topbar {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border: 1px solid var(--color-border-strong, #A9C7BC);
  border-radius: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary, #0E211B);
  text-decoration: none;
}

.main-content {
  max-width: 1080px;
  width: 100%;
  box-sizing: border-box;
  margin: 0 auto;
  padding: 24px 20px 48px;
}

.page-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
  flex-wrap: wrap;
}

.eyebrow {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-brand-primary, #00674D);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

h1 {
  font-size: 24px;
  font-weight: 800;
  margin: 4px 0 6px;
}

.subtitle {
  font-size: 14px;
  color: var(--color-text-secondary, #5C6E68);
  max-width: 720px;
}

.heading-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.summary-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}

@media (max-width: 640px) {
  .summary-strip {
    grid-template-columns: 1fr;
  }
}

.metric-card {
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  padding: 16px 18px;
  cursor: pointer;
  min-width: 0;
  box-sizing: border-box;
  transition: all 0.15s ease;
}

.metric-card:hover {
  border-color: var(--color-brand-primary, #00674D);
}

.metric-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.metric-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-secondary, #5C6E68);
}

.metric-icon {
  color: var(--color-brand-primary, #00674D);
}

.metric-value {
  font-size: 24px;
  font-weight: 800;
  margin: 6px 0 2px;
}

.capitalize {
  text-transform: capitalize;
}

.text-amber {
  color: #92400E;
}

.metric-note {
  font-size: 12px;
  color: var(--color-text-secondary, #5C6E68);
}

.view-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.view-tab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 16px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: #FFFFFF;
  color: var(--color-text-secondary, #5C6E68);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.view-tab.active {
  background: #E6F4EE;
  color: var(--color-brand-primary, #00674D);
  border-color: #86EFAC;
}

.tab-badge {
  background: #DC2626;
  color: #FFFFFF;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 11px;
}

.panel {
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 12px;
  overflow: hidden;
  max-width: 100%;
  box-sizing: border-box;
}

.panel-head {
  padding: 16px 20px;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
}

.panel-head h2 {
  font-size: 16px;
  font-weight: 800;
}

.panel-subtitle {
  font-size: 12.5px;
  color: var(--color-text-secondary, #5C6E68);
  margin-top: 2px;
}

.panel-body {
  padding: 20px;
}

.filter-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
  gap: 12px;
  flex-wrap: wrap;
}

.tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.filter-pill {
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--color-text-secondary, #5C6E68);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.filter-pill.active {
  background: #E6F4EE;
  color: var(--color-brand-primary, #00674D);
  border-color: #86EFAC;
}

.search-wrap {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 200px;
}

.search-icon {
  position: absolute;
  left: 10px;
  color: var(--color-text-secondary, #5C6E68);
}

.search-input {
  width: 100%;
  box-sizing: border-box;
  padding: 6px 10px 6px 30px;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 6px;
  font-size: 12.5px;
}

.notif-list {
  display: flex;
  flex-direction: column;
}

.notif-item {
  display: flex;
  gap: 14px;
  padding: 16px 20px;
  border-bottom: 1px solid #EBF1EE;
  border-left: 3.5px solid transparent;
  cursor: pointer;
  transition: background 0.15s ease;
}

.notif-item:hover {
  background: #F8FAF9;
}

.notif-item.unread {
  background: #F8FCFA;
  border-left-color: var(--color-brand-primary, #00674D);
}

.item-icon-box {
  width: 40px;
  height: 40px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.item-icon-box.red { background: #FEE2E2; color: #991B1B; }
.item-icon-box.amber { background: #FEF3C7; color: #92400E; }
.item-icon-box.blue { background: #E0F2FE; color: #075985; }
.item-icon-box.green { background: #DCFCE7; color: #166534; }

.item-content {
  flex: 1;
  min-width: 0;
}

.item-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 3px;
}

.unread-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--color-brand-primary, #00674D);
}

.item-title {
  font-size: 14px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.item-desc {
  font-size: 13px;
  color: #3F524A;
  margin: 0;
  line-height: 1.45;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.item-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 6px;
}

.context-chip {
  background: #F1F5F9;
  border: 1px solid #CBD5E1;
  border-radius: 4px;
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-secondary, #5C6E68);
}

.item-time {
  font-size: 11.5px;
  color: var(--color-text-secondary, #5C6E68);
}

.push-status-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background: #F8FAF9;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 10px;
  padding: 16px 20px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.push-status-icon {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: #E6F4EE;
  color: #00674D;
  display: grid;
  place-items: center;
}

.info-note {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  background: #E0F2FE;
  border: 1px solid #7DD3FC;
  border-radius: 8px;
  padding: 12px;
  font-size: 12.5px;
  color: #075985;
  line-height: 1.45;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(14, 33, 27, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 999;
  padding: 16px;
}

.modal-card {
  background: #FFFFFF;
  border-radius: 12px;
  max-width: 640px;
  width: 100%;
  max-height: calc(100vh - 32px);
  display: flex;
  flex-direction: column;
  box-shadow: 0 16px 36px rgba(14, 33, 27, 0.16);
  overflow: hidden;
}

.modal-header {
  padding: 12px 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-shrink: 0;
  border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
}

.modal-header h3 {
  font-size: 15px;
  font-weight: 800;
}

.close-btn {
  background: transparent;
  border: none;
  cursor: pointer;
  font-size: 16px;
  padding: 4px 6px;
  line-height: 1;
  border-radius: 6px;
  color: var(--color-text-secondary, #5C6E68);
}

.close-btn:hover {
  background: #F1F5F9;
  color: #0E211B;
}

.modal-body {
  padding: 16px 20px;
  overflow-y: auto;
  flex: 1;
}

.modal-title {
  font-size: 15px;
  font-weight: 800;
  margin-bottom: 6px;
}

.modal-desc {
  font-size: 13.5px;
  color: #3F524A;
  line-height: 1.5;
  margin-bottom: 12px;
  white-space: pre-line;
}

.modal-detail-box {
  background: #F8FAF9;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 12.5px;
  margin-bottom: 12px;
}

.modal-detail-box .detail-row:last-child {
  margin-bottom: 0;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  margin-bottom: 4px;
}

.action-link-wrap {
  display: flex;
  justify-content: flex-end;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}

.pill.amber {
  background: #FEF3C7;
  color: #92400E;
  border: 1px solid #FCD34D;
}

.dot-sm {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #92400E;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  border: 1px solid transparent;
  text-decoration: none;
}

.btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.btn-secondary {
  background: #FFFFFF;
  border-color: var(--color-border-strong, #A9C7BC);
  color: var(--color-text-primary, #0E211B);
}

.btn-primary {
  background: var(--color-brand-primary, #00674D);
  color: #FFFFFF;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px 24px;
  color: var(--color-text-secondary, #5C6E68);
  gap: 12px;
}

.toast-popup {
  position: fixed;
  top: 20px;
  right: 20px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 18px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  z-index: 1000;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.toast-popup.success {
  background: #DCFCE7;
  border: 1px solid #86EFAC;
  color: #166534;
}

.toast-popup.error {
  background: #FEE2E2;
  border: 1px solid #FCA5A5;
  color: #991B1B;
}

.spin {
  animation: spin 1s linear infinite;
}

.coaching-note-callout {
  margin: 14px 0 16px;
  padding: 14px 16px;
  background: #F0FDF4;
  border: 1px solid #BBF7D0;
  border-left: 4px solid #16A34A;
  border-radius: 8px;
}

.coaching-note-callout .callout-head {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #166534;
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 10px;
  padding-bottom: 8px;
  border-bottom: 1px dashed #BBF7D0;
}

.coaching-note-callout .callout-icon {
  color: #16A34A;
}

.coaching-note-callout .callout-body {
  margin: 0;
  color: #1E293B;
  font-size: 13.5px;
  line-height: 1.55;
  white-space: pre-line;
}

.coaching-structured-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.coaching-structured-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.coaching-item-label {
  font-size: 12px;
  font-weight: 700;
  color: #166534;
}

.coaching-item-value {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.5;
  color: #1E293B;
  white-space: pre-line;
}

.delegation-note-callout {
  margin: 10px 0 12px;
  padding: 12px 14px;
  background: #F0FDF4;
  border: 1px solid #BBF7D0;
  border-left: 4px solid var(--color-brand-primary, #00674D);
  border-radius: 8px;
}

.delegation-note-callout .callout-head {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--color-brand-primary, #00674D);
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 1px dashed #BBF7D0;
}

.delegation-note-callout .callout-icon {
  color: var(--color-brand-primary, #00674D);
  flex-shrink: 0;
}

.delegation-intro-text {
  margin: 0 0 10px;
  font-size: 13px;
  line-height: 1.45;
  color: #0E211B;
  font-weight: 500;
  padding-bottom: 8px;
  border-bottom: 1px dashed #BBF7D0;
}

.delegation-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.delegation-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  font-size: 12.5px;
  line-height: 1.45;
}

.delegation-row .row-label {
  width: 195px;
  flex-shrink: 0;
  font-weight: 600;
  color: #374151;
}

.delegation-row .row-value {
  flex: 1;
  color: #111827;
  word-break: break-word;
}

.delegation-row .row-value.highlight {
  font-weight: 600;
  color: var(--color-brand-primary, #00674D);
}

@media (max-width: 768px) {
  .main-content {
    padding: 18px 14px 48px;
  }

  .heading-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .view-tab {
    flex: 1 1 auto;
    justify-content: center;
  }

  .filter-row {
    padding: 12px 14px;
    flex-direction: column;
    align-items: stretch;
  }

  .search-wrap {
    min-width: 0;
    width: 100%;
  }

  .notif-item {
    padding: 14px;
    gap: 10px;
  }

  .push-status-card {
    flex-direction: column;
    align-items: flex-start;
    padding: 14px;
  }

  .push-status-card .btn {
    width: 100%;
    justify-content: center;
  }

  .toast-popup {
    left: 16px;
    right: 16px;
    top: 16px;
  }
}

@media (max-width: 640px) {
  .delegation-row {
    flex-direction: column;
    gap: 2px;
  }
  .delegation-row .row-label {
    width: 100%;
    color: #6B7280;
    font-size: 12px;
  }
}

@media (max-width: 480px) {
  h1 {
    font-size: 20px;
  }

  .view-tabs {
    flex-direction: column;
    align-items: stretch;
  }

  .view-tab {
    width: 100%;
  }
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
