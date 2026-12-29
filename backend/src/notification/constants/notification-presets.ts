import { EmailTransportType } from '@prisma/client';

export const DEFAULT_COMPANY_DISPLAY_NAME = 'CV Cipta Duta Teknologi (Dutamedia)';
export const DEFAULT_EMAIL_FROM_NAME = 'WorkPulse Dutamedia';

export function resolveCompanyDisplayName(env: NodeJS.ProcessEnv = process.env): string {
  const configured = String(env.COMPANY_DISPLAY_NAME || '').trim();
  return configured || DEFAULT_COMPANY_DISPLAY_NAME;
}

export interface EmailProviderPreset {
  code: string;
  label: string;
  transport: EmailTransportType;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  helperNote: string;
  secretLabel: string;
  usernameLabel?: string;
}

export const EMAIL_PROVIDER_PRESETS: readonly EmailProviderPreset[] = [
  {
    code: 'GMAIL_WORKSPACE_SMTP',
    label: 'Gmail / Google Workspace (SMTP)',
    transport: EmailTransportType.SMTP,
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
    smtpSecure: false,
    helperNote:
      'Gunakan Sandi Aplikasi (App Password 16 karakter) dari akun Google Workspace / Gmail, bukan kata sandi login biasa.',
    secretLabel: 'Sandi Aplikasi (App Password)',
    usernameLabel: 'Alamat Email Akun Gmail / Workspace',
  },
  {
    code: 'MICROSOFT_365_SMTP',
    label: 'Microsoft 365 / Outlook (SMTP)',
    transport: EmailTransportType.SMTP,
    smtpHost: 'smtp.office365.com',
    smtpPort: 587,
    smtpSecure: false,
    helperNote:
      'Pastikan fitur Authenticated SMTP aktif pada kotak surat pengirim di pusat admin Microsoft 365.',
    secretLabel: 'Kata Sandi / Sandi Aplikasi SMTP',
    usernameLabel: 'Alamat Email Microsoft 365',
  },
  {
    code: 'ZOHO_SMTP',
    label: 'Zoho Mail (SMTP)',
    transport: EmailTransportType.SMTP,
    smtpHost: 'smtp.zoho.com',
    smtpPort: 465,
    smtpSecure: true,
    helperNote:
      'Gunakan port 465 (SSL/TLS) dengan Sandi Aplikasi Zoho Mail dan alamat pengirim yang sama dengan akun login.',
    secretLabel: 'Sandi Aplikasi Zoho Mail',
    usernameLabel: 'Alamat Email Zoho Mail',
  },
  {
    code: 'BREVO_SMTP',
    label: 'Brevo (SMTP Relay)',
    transport: EmailTransportType.SMTP,
    smtpHost: 'smtp-relay.brevo.com',
    smtpPort: 587,
    smtpSecure: false,
    helperNote:
      'Isi nama pengguna login SMTP Brevo dan Kunci SMTP (SMTP Key) dari menu SMTP & API di dasbor Brevo.',
    secretLabel: 'Kunci SMTP Brevo',
    usernameLabel: 'Login SMTP Brevo',
  },
  {
    code: 'BREVO_HTTP_API',
    label: 'Brevo (Layanan API HTTPS — Disarankan untuk Cloud)',
    transport: EmailTransportType.BREVO_API,
    smtpHost: '',
    smtpPort: 443,
    smtpSecure: true,
    helperNote:
      'Mengirim lewat HTTPS port 443 sehingga cepat, tahan pembatasan port SMTP cloud, dan tersedia kuota uji gratis 300 email/hari.',
    secretLabel: 'Kunci API Brevo (xkeysib-...)',
  },
  {
    code: 'RESEND_HTTP_API',
    label: 'Resend (Layanan API HTTPS)',
    transport: EmailTransportType.RESEND_API,
    smtpHost: '',
    smtpPort: 443,
    smtpSecure: true,
    helperNote:
      'Mengirim lewat HTTPS port 443 menggunakan Kunci API Resend (re_...) dan alamat pengirim dari domain terverifikasi.',
    secretLabel: 'Kunci API Resend (re_...)',
  },
  {
    code: 'CUSTOM_SMTP',
    label: 'Server Email Kantor / SMTP Kustom',
    transport: EmailTransportType.SMTP,
    smtpHost: '',
    smtpPort: 587,
    smtpSecure: false,
    helperNote:
      'Masukkan alamat server SMTP kantor beserta port 587 (STARTTLS) atau 465 (SSL/TLS). Jika memakai host lokal/internal, daftarkan di OUTBOUND_ALLOWED_PRIVATE_HOSTS.',
    secretLabel: 'Kata Sandi SMTP',
    usernameLabel: 'Nama Pengguna SMTP',
  },
];

export type OutboundTriggerCode =
  | 'ACCOUNT_INVITATION'
  | 'PASSWORD_RESET'
  | 'MORNING_REMINDER'
  | 'EOD_REMINDER'
  | 'BLOCKER_CRITICAL_HIGH'
  | 'BLOCKER_ESCALATED'
  | 'BLOCKER_RESOLVED_REOPENED'
  | 'ZERO_COMMITMENT_SUBMITTED'
  | 'POINT_REVIEW_REQUIRED'
  | 'CORRECTION_MATERIAL_SUBMITTED'
  | 'LEAVE_WORKFLOW'
  | 'AI_SERVICE_CIRCUIT_OPEN';

export interface TriggerMatrixEntry {
  trigger: OutboundTriggerCode;
  label: string;
  description: string;
  recipient: string;
  inApp: boolean;
  email: boolean;
  telegram: boolean;
  emailLocked?: boolean;
}

export const CANONICAL_TRIGGER_MATRIX: readonly TriggerMatrixEntry[] = [
  {
    trigger: 'ACCOUNT_INVITATION',
    label: 'Undangan & Aktivasi Akun Baru',
    description:
      'Mengirim alamat email perusahaan, tombol aktivasi, dan kode token 72 jam ke Email Pribadi (bila diisi) atau Email Perusahaan.',
    recipient: 'Calon karyawan yang diundang',
    inApp: false,
    email: true,
    telegram: true,
    emailLocked: true,
  },
  {
    trigger: 'PASSWORD_RESET',
    label: 'Atur Ulang Kata Sandi (Reset Password)',
    description:
      'Mengirim tautan atur ulang kata sandi sekali pakai (berlaku 72 jam) saat diterbitkan HRGA atau Admin.',
    recipient: 'Karyawan pemilik akun aktif',
    inApp: false,
    email: true,
    telegram: true,
    emailLocked: true,
  },
  {
    trigger: 'MORNING_REMINDER',
    label: 'Pengingat Komitmen Pagi',
    description:
      'Dikirim dinamis sesuai menit pengingat pada Kebijakan sebelum batas tepat waktu pagi (melewati akhir pekan, tanggal merah opsional, dan cuti).',
    recipient: 'Karyawan wajib lapor yang belum mengirim Komitmen Pagi',
    inApp: true,
    email: false,
    telegram: true,
  },
  {
    trigger: 'EOD_REMINDER',
    label: 'Pengingat Evaluasi Sore (EOD)',
    description:
      'Dikirim dinamis sesuai menit pengingat pada Kebijakan sebelum batas tepat waktu sore (melewati 0 Komitmen disetujui tanpa pekerjaan tambahan).',
    recipient: 'Karyawan wajib lapor yang belum mengirim Evaluasi Sore',
    inApp: true,
    email: false,
    telegram: true,
  },
  {
    trigger: 'BLOCKER_CRITICAL_HIGH',
    label: 'Kendala Baru Prioritas Tinggi / Kritis / Darurat 24/7',
    description:
      'Peringatan segera saat tiket kendala berdampak tinggi, kritis, atau mode darurat 24/7 dilaporkan.',
    recipient: 'Penanggung Jawab Kendala & Atasan / Pimpinan terkait',
    inApp: true,
    email: true,
    telegram: true,
  },
  {
    trigger: 'BLOCKER_ESCALATED',
    label: 'Eskalasi Otomatis Kendala Melewati Batas Waktu',
    description:
      'Peringatan eskalasi otomatis saat kendala belum ditangani melewati batas waktu penanganan.',
    recipient: 'Atasan / jenjang eskalasi berikutnya hingga Direksi',
    inApp: true,
    email: true,
    telegram: true,
  },
  {
    trigger: 'BLOCKER_RESOLVED_REOPENED',
    label: 'Kendala Tuntas / Dikembalikan Pelapor',
    description:
      'Pemberitahuan saat kendala dinyatakan selesai untuk konfirmasi pelapor atau dikembalikan karena masalah belum tuntas.',
    recipient: 'Pelapor kendala atau Penanggung Jawab Kendala',
    inApp: true,
    email: false,
    telegram: true,
  },
  {
    trigger: 'ZERO_COMMITMENT_SUBMITTED',
    label: 'Pengajuan & Keputusan 0 Komitmen',
    description:
      'Pemberitahuan segera saat karyawan mengajukan 0 Komitmen pagi atau saat atasan menetapkan keputusannya.',
    recipient: 'Atasan langsung / Reviewer Sementara atau karyawan pemohon',
    inApp: true,
    email: false,
    telegram: true,
  },
  {
    trigger: 'POINT_REVIEW_REQUIRED',
    label: 'Ringkasan Sore Pemeriksaan Poin Tim',
    description:
      'Satu pemberitahuan gabungan per karyawan saat Evaluasi Sore atau Laporan Lembur menunggu pemeriksaan atasan.',
    recipient: 'Atasan langsung / Reviewer Sementara berwenang',
    inApp: true,
    email: true,
    telegram: true,
  },
  {
    trigger: 'CORRECTION_MATERIAL_SUBMITTED',
    label: 'Pengajuan & Keputusan Koreksi Material',
    description:
      'Pemberitahuan saat karyawan mengajukan koreksi material laporan harian atau saat atasan memutuskannya.',
    recipient: 'Peninjau berwenang atau karyawan pemohon koreksi',
    inApp: true,
    email: true,
    telegram: true,
  },
  {
    trigger: 'LEAVE_WORKFLOW',
    label: 'Pencatatan & Perubahan Cuti Resmi',
    description:
      'Pemberitahuan saat HRGA atau pimpinan mencatat maupun memperbarui data cuti resmi karyawan.',
    recipient: 'Karyawan pemilik catatan cuti resmi',
    inApp: true,
    email: true,
    telegram: true,
  },
  {
    trigger: 'AI_SERVICE_CIRCUIT_OPEN',
    label: 'Peringatan Gangguan Layanan AI',
    description:
      'Peringatan segera saat layanan AI rekomendasi bobot mengalami gangguan beruntun dan dialihkan otomatis ke Mode 1.',
    recipient: 'Admin Sistem & Direktur',
    inApp: true,
    email: true,
    telegram: true,
  },
];

export type TriggerMatrixMap = Record<OutboundTriggerCode, { email: boolean; telegram: boolean }>;

export function buildDefaultTriggerMatrixMap(): TriggerMatrixMap {
  const map = {} as TriggerMatrixMap;
  for (const row of CANONICAL_TRIGGER_MATRIX) {
    map[row.trigger] = { email: row.email, telegram: row.telegram };
  }
  return map;
}

export function mergeTriggerMatrix(raw: unknown): TriggerMatrixEntry[] {
  const stored = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};
  return CANONICAL_TRIGGER_MATRIX.map((def) => {
    const entry = stored[def.trigger];
    const emailVal = def.emailLocked
      ? true
      : typeof entry?.email === 'boolean'
        ? entry.email
        : def.email;
    const telegramVal =
      typeof entry?.telegram === 'boolean' ? entry.telegram : def.telegram;
    return {
      ...def,
      email: emailVal,
      telegram: telegramVal,
    };
  });
}

export function maskEmailAddress(email?: string | null): string | null {
  const trimmed = String(email || '').trim();
  if (!trimmed || !trimmed.includes('@')) return trimmed ? '***' : null;
  const [local, domain] = trimmed.split('@');
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function maskTelegramChatId(chatId?: string | null): string | null {
  const trimmed = String(chatId || '').trim();
  if (!trimmed) return null;
  if (trimmed.length <= 4) return `****${trimmed}`;
  return `****${trimmed.slice(-4)}`;
}
