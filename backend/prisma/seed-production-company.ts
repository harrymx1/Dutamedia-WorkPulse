import * as dotenv from 'dotenv';
dotenv.config();
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: require('path').resolve(__dirname, '..', '..', '.env.production') });
}
import {
  CanonicalRole,
  EmailTransportType,
  EmploymentStatus,
  EvidenceStorageProvider,
  InvitationStatus,
  PointTargetTier,
  PolicyCategory,
  PrismaClient,
  UserStatus,
} from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import {
  COMPANY_PRODUCTION_DATASET,
  CompanyProductionDataset,
  PRODUCTION_POSITIONS,
  ProductionUserSeedEntry,
} from './data/company-production-data';
import {
  CANONICAL_POLICY_FALLBACKS,
  formatCanonicalDivisionLabel,
} from '../src/policy/policy.constants';
import {
  DEFAULT_ORGANIZATION_DIVISIONS,
  getActiveDivisionCodes,
} from '../src/organization/constants/division.defaults';
import { STARTER_WORK_WEIGHT_EXAMPLES } from '../src/points/constants/starter-work-weight-examples';
import { StorageService } from '../src/common/storage/storage.service';
import { decryptNotificationSecret } from '../src/notification/utils/notification-secret-crypto.util';
import { renderAccountInvitationMessage } from '../src/notification/utils/notification-templates.util';
import {
  EmailProviderAdapter,
  OutboundEmailPayload,
  OutboundSendResult,
} from '../src/notification/adapters/email-provider.adapter.interface';
import { BrevoHttpEmailAdapter } from '../src/notification/adapters/brevo-http-email.adapter';
import { ResendHttpEmailAdapter } from '../src/notification/adapters/resend-http-email.adapter';
import { SmtpEmailAdapter } from '../src/notification/adapters/smtp-email.adapter';

export interface ValidationIssue {
  severity: 'ERROR' | 'PENDING_DATA';
  rule: string;
  message: string;
}

export interface ValidationReport {
  valid: boolean;
  hasPendingPlaceholders: boolean;
  errors: ValidationIssue[];
  pendingItems: ValidationIssue[];
  normalizedDataset: CompanyProductionDataset;
}

export interface ProductionSeedOptions {
  mode: 'dry-run' | 'wipe-dummy' | 'wipe-transactions-only' | 'send-invitations';
  dataset?: CompanyProductionDataset;
  todayWibStr?: string;
  effectiveDateStr?: string;
  credentialsOutPath?: string | null;
  repoRootPath?: string;
  env?: NodeJS.ProcessEnv;
  storageService?: Pick<StorageService, 'deleteWorkEvidence'>;
  emailAdapterOverride?: EmailProviderAdapter | null;
  invitationThrottleMs?: number;
}

function buildStandaloneEmailAdapterFromConfig(cfg: any): {
  ok: true;
  adapter: EmailProviderAdapter;
  fromName: string;
  fromAddress: string;
  replyTo?: string | null;
} | { ok: false; reason: string } {
  if (!cfg || !cfg.emailEnabled) {
    return { ok: false, reason: 'Saluran Email belum diaktifkan pada menu Saluran Notifikasi.' };
  }
  if (!cfg.encryptedEmailSecret || !cfg.emailFromAddress) {
    return { ok: false, reason: 'Kredensial atau alamat pengirim Email belum lengkap.' };
  }
  const dec = decryptNotificationSecret(cfg.encryptedEmailSecret);
  if (!dec.ok) {
    return { ok: false, reason: dec.message };
  }
  const timeoutMs = cfg.emailTimeoutMs || 8000;
  let adapter: EmailProviderAdapter;
  if (cfg.emailTransport === EmailTransportType.BREVO_API) {
    adapter = new BrevoHttpEmailAdapter({ apiKey: dec.secret, timeoutMs });
  } else if (cfg.emailTransport === EmailTransportType.RESEND_API) {
    adapter = new ResendHttpEmailAdapter({ apiKey: dec.secret, timeoutMs });
  } else {
    if (!cfg.smtpHost) {
      return { ok: false, reason: 'Host server SMTP belum diisi.' };
    }
    adapter = new SmtpEmailAdapter({
      host: cfg.smtpHost,
      port: cfg.smtpPort || 587,
      secure: Boolean(cfg.smtpSecure),
      username: cfg.smtpUsername || cfg.emailFromAddress,
      password: dec.secret,
      timeoutMs,
    });
  }
  return {
    ok: true,
    adapter,
    fromName: cfg.emailFromName || 'WorkPulse Notification',
    fromAddress: cfg.emailFromAddress,
    replyTo: cfg.emailReplyTo || null,
  };
}

const PLACEHOLDER_REGEX = /\[(MENUNGGU|DIISI|TODO|TBD)[^\]]*\]/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_FUNCTIONS = new Set<string>(getActiveDivisionCodes());

export const KNOWN_DUMMY_EMAIL_SET = new Set<string>([
  'admin@dutamedia.com',
  'direktur@dutamedia.com',
  'head.eng@dutamedia.com',
  'lead.tech@dutamedia.com',
  'dev.frontend@dutamedia.com',
  'dev.backend@dutamedia.com',
  'newhire@dutamedia.com',
  'head.delivery@dutamedia.com',
  'pm@dutamedia.com',
  'product@dutamedia.com',
  'qa@dutamedia.com',
  'head.ops@dutamedia.com',
  'lead.creative@dutamedia.com',
  'network.infra@dutamedia.com',
  'specialist.it@dutamedia.com',
  'it.support@dutamedia.com',
  'designer@dutamedia.com',
  'head.sales@dutamedia.com',
  'sales.bd@dutamedia.com',
  'finance@dutamedia.com',
  'staff.finance@dutamedia.com',
  'hrga@dutamedia.com',
  'ga@dutamedia.com',
  'calon.karyawan@dutamedia.com',
  'karyawan.baru@dutamedia.com',
  'intern.frontend@dutamedia.com',
  'intern.finance@dutamedia.com',
  'intern.eng@dutamedia.com',
  'intern.hrga@dutamedia.com',
  'intern.qa@dutamedia.com',
]);

export function getTodayWibString(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function addDaysToDateStr(dateStr: string, days: number): Date {
  const base = new Date(`${dateStr}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base;
}

/**
 * Aturan 1: Bersihkan seluruh spasi awal/akhir (`trim()`) dan normalkan seluruh email ke huruf kecil.
 */
export function normalizeProductionDataset(
  raw: CompanyProductionDataset,
): CompanyProductionDataset {
  const cleanEmail = (v?: string | null): string | null => {
    if (v === undefined || v === null) return null;
    const t = v.trim();
    return t ? t.toLowerCase() : null;
  };

  return {
    companyProfile: {
      legalName: raw.companyProfile.legalName.trim(),
      shortName: raw.companyProfile.shortName.trim(),
      industry: raw.companyProfile.industry.trim(),
      address: raw.companyProfile.address.trim(),
      phone: raw.companyProfile.phone.trim(),
      officialEmail: raw.companyProfile.officialEmail.trim().toLowerCase(),
      website: raw.companyProfile.website.trim(),
      timezone: raw.companyProfile.timezone.trim(),
      workingDaysNote: raw.companyProfile.workingDaysNote.trim(),
    },
    users: raw.users.map((u) => ({
      ...u,
      no: u.no.trim(),
      nik: u.nik ? u.nik.trim() : null,
      fullName: u.fullName.trim(),
      email: u.email.trim().toLowerCase(),
      personalEmail: cleanEmail(u.personalEmail),
      jobTitle: u.jobTitle.trim(),
      directManagerEmail: cleanEmail(u.directManagerEmail),
      assignmentEndDate: u.assignmentEndDate ? u.assignmentEndDate.trim() : null,
      permanentExemptionReason: u.permanentExemptionReason
        ? u.permanentExemptionReason.trim()
        : null,
      assignmentReason: u.assignmentReason.trim(),
      pendingConfirmationNote: u.pendingConfirmationNote
        ? u.pendingConfirmationNote.trim()
        : null,
    })),
    tempReviewers: raw.tempReviewers.map((tr) => ({
      ...tr,
      delegateEmail: tr.delegateEmail.trim().toLowerCase(),
      delegationReason: tr.delegationReason.trim(),
    })),
    categoryOwners: raw.categoryOwners.map((co) => ({
      ...co,
      blockerType: co.blockerType.trim().toUpperCase(),
      ownerEmail: co.ownerEmail.trim().toLowerCase(),
      assignmentReason: co.assignmentReason.trim(),
    })),
    projects: raw.projects.map((p) => ({
      ...p,
      projectCode: p.projectCode.trim().toUpperCase(),
      projectName: p.projectName.trim(),
      projectManagerEmail: p.projectManagerEmail.trim().toLowerCase(),
      escalationReviewerEmail: p.escalationReviewerEmail.trim().toLowerCase(),
      assignmentReason: p.assignmentReason.trim(),
    })),
    holidays: raw.holidays.map((h) => ({
      date: h.date.trim(),
      name: h.name.trim(),
    })),
    policyOverrides: {
      ...raw.policyOverrides,
      pointsEffectiveStartDate: raw.policyOverrides.pointsEffectiveStartDate.trim(),
    },
    policyOwnerCategories: raw.policyOwnerCategories.map((po) => ({ ...po })),
  };
}

/**
 * Menjalankan seluruh 9 aturan Pre-Flight Validator sebelum menyentuh database.
 */
export function validateProductionDataset(
  rawDataset: CompanyProductionDataset,
  options?: { todayWibStr?: string; effectiveDateStr?: string },
): ValidationReport {
  const dataset = normalizeProductionDataset(rawDataset);
  const errors: ValidationIssue[] = [];
  const pendingItems: ValidationIssue[] = [];

  const todayWibStr = options?.todayWibStr || getTodayWibString();
  const effectiveDateStr = options?.effectiveDateStr || todayWibStr;

  // Aturan 9: Kepatuhan 6 trigger `trg_no_backdating` (effectiveDate wajib >= todayWibStr)
  if (!ISO_DATE_REGEX.test(effectiveDateStr)) {
    errors.push({
      severity: 'ERROR',
      rule: 'RULE_9_NO_BACKDATING',
      message: `Format effectiveDate tidak valid (${effectiveDateStr}). Gunakan YYYY-MM-DD.`,
    });
  } else if (effectiveDateStr < todayWibStr) {
    errors.push({
      severity: 'ERROR',
      rule: 'RULE_9_NO_BACKDATING',
      message: `effectiveDate (${effectiveDateStr}) lebih lama dari tanggal WIB hari ini (${todayWibStr}). Ditolak oleh 6 trigger trg_no_backdating PostgreSQL.`,
    });
  }

  // Aturan 8: Validasi `pointsEffectiveStartDate`
  if (!ISO_DATE_REGEX.test(dataset.policyOverrides.pointsEffectiveStartDate)) {
    errors.push({
      severity: 'ERROR',
      rule: 'RULE_8_POINTS_START_DATE',
      message: `pointsEffectiveStartDate wajib berformat YYYY-MM-DD (nilai saat ini: "${dataset.policyOverrides.pointsEffectiveStartDate}").`,
    });
  }

  // Indeks pengguna untuk pemeriksaan aturan 2-7
  const userByEmail = new Map<string, ProductionUserSeedEntry>();
  const seenEmails = new Set<string>();

  for (const user of dataset.users) {
    // Aturan 2: Deteksi placeholder [MENUNGGU...] / [DIISI...]
    if (PLACEHOLDER_REGEX.test(user.email)) {
      pendingItems.push({
        severity: 'PENDING_DATA',
        rule: 'RULE_2_PLACEHOLDER_DETECTED',
        message: `Akun #${user.no} (${user.fullName}) masih memiliki email placeholder: "${user.email}".`,
      });
    } else if (!EMAIL_REGEX.test(user.email)) {
      // Aturan 3a: Format email sah
      errors.push({
        severity: 'ERROR',
        rule: 'RULE_3_EMAIL_FORMAT',
        message: `Format email tidak valid pada akun #${user.no} (${user.fullName}): "${user.email}".`,
      });
    }

    // Aturan 3b: Keunikan email
    if (seenEmails.has(user.email)) {
      errors.push({
        severity: 'ERROR',
        rule: 'RULE_3_EMAIL_UNIQUE',
        message: `Alamat email duplikat ditemukan: "${user.email}" (${user.fullName}).`,
      });
    }
    seenEmails.add(user.email);
    userByEmail.set(user.email, user);

    // Aturan 7: Divisi wajib termasuk dalam daftar divisi resmi aktif
    if (!ALLOWED_FUNCTIONS.has(user.function)) {
      errors.push({
        severity: 'ERROR',
        rule: 'RULE_7_OFFICIAL_DIVISIONS',
        message: `Divisi "${user.function}" pada ${user.fullName} tidak termasuk dalam 8 divisi resmi CV CIPTA DUTA TEKNOLOGI.`,
      });
    }

    // Aturan 5a & 6: Aturan khusus karyawan magang (INTERN)
    if (user.employmentStatus === EmploymentStatus.INTERN) {
      if (user.role !== CanonicalRole.EMPLOYEE) {
        errors.push({
          severity: 'ERROR',
          rule: 'RULE_5_INTERN_ROLE_RESTRICTION',
          message: `Karyawan magang ${user.fullName} dilarang diberi peran ${user.role} (wajib EMPLOYEE).`,
        });
      }
      if (!user.assignmentEndDate || !ISO_DATE_REGEX.test(user.assignmentEndDate)) {
        errors.push({
          severity: 'ERROR',
          rule: 'RULE_6_INTERN_END_DATE',
          message: `Karyawan magang ${user.fullName} wajib memiliki assignmentEndDate berformat YYYY-MM-DD.`,
        });
      }
    } else if (user.assignmentEndDate && !ISO_DATE_REGEX.test(user.assignmentEndDate)) {
      errors.push({
        severity: 'ERROR',
        rule: 'RULE_6_END_DATE_FORMAT',
        message: `Format assignmentEndDate tidak valid pada ${user.fullName}: "${user.assignmentEndDate}".`,
      });
    }
  }

  // Aturan 4: Validasi directManagerEmail ada di daftar & deteksi siklus atasan melingkar
  for (const user of dataset.users) {
    if (!user.directManagerEmail) continue;

    if (user.directManagerEmail === user.email) {
      errors.push({
        severity: 'ERROR',
        rule: 'RULE_4_MANAGER_CYCLE',
        message: `${user.fullName} tidak boleh menjadi atasan langsung bagi dirinya sendiri.`,
      });
      continue;
    }

    if (!userByEmail.has(user.directManagerEmail)) {
      errors.push({
        severity: 'ERROR',
        rule: 'RULE_4_MANAGER_EXISTS',
        message: `Atasan langsung "${user.directManagerEmail}" untuk ${user.fullName} tidak ditemukan dalam daftar pengguna.`,
      });
      continue;
    }

    const visited = new Set<string>([user.email]);
    let cursor: string | null = user.directManagerEmail;
    while (cursor) {
      if (visited.has(cursor)) {
        errors.push({
          severity: 'ERROR',
          rule: 'RULE_4_MANAGER_CYCLE',
          message: `Terdeteksi siklus atasan melingkar yang melibatkan ${user.fullName} (${user.email}) -> ${cursor}.`,
        });
        break;
      }
      visited.add(cursor);
      cursor = userByEmail.get(cursor)?.directManagerEmail || null;
    }
  }

  // Aturan 5b: Reviewer Sementara tidak boleh magang & harus ada di daftar pengguna
  for (const tr of dataset.tempReviewers) {
    const delegate = userByEmail.get(tr.delegateEmail);
    if (!delegate) {
      errors.push({
        severity: 'ERROR',
        rule: 'RULE_5_TEMP_REVIEWER_EXISTS',
        message: `Email Reviewer Sementara "${tr.delegateEmail}" tidak ditemukan di daftar pengguna.`,
      });
    } else if (delegate.employmentStatus === EmploymentStatus.INTERN) {
      errors.push({
        severity: 'ERROR',
        rule: 'RULE_5_INTERN_NO_TEMP_REVIEWER',
        message: `Karyawan magang ${delegate.fullName} dilarang ditunjuk sebagai Reviewer Sementara.`,
      });
    }
    if (!ALLOWED_FUNCTIONS.has(tr.targetFunction)) {
      errors.push({
        severity: 'ERROR',
        rule: 'RULE_7_OFFICIAL_DIVISIONS',
        message: `Divisi target Reviewer Sementara "${tr.targetFunction}" bukan bagian dari 8 divisi resmi.`,
      });
    }
  }

  // Aturan 5c: Penanggung Jawab Kategori Blocker tidak boleh magang & harus ada di daftar pengguna
  for (const co of dataset.categoryOwners) {
    const owner = userByEmail.get(co.ownerEmail);
    if (!owner) {
      errors.push({
        severity: 'ERROR',
        rule: 'RULE_5_CATEGORY_OWNER_EXISTS',
        message: `Penanggung Jawab Kategori ${co.blockerType} ("${co.ownerEmail}") tidak ditemukan di daftar pengguna.`,
      });
    } else if (owner.employmentStatus === EmploymentStatus.INTERN) {
      errors.push({
        severity: 'ERROR',
        rule: 'RULE_5_INTERN_NO_CATEGORY_OWNER',
        message: `Karyawan magang ${owner.fullName} dilarang ditunjuk sebagai Penanggung Jawab Kategori (${co.blockerType}).`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    hasPendingPlaceholders: pendingItems.length > 0,
    errors,
    pendingItems,
    normalizedDataset: dataset,
  };
}

/**
 * Pengaman #5: Tolak keras menulis berkas kata sandi / tautan aktivasi di dalam folder repositori proyek.
 */
export function assertCredentialsOutputPathOutsideRepo(
  outputPath: string,
  repoRootPath: string = path.resolve(__dirname, '..', '..'),
): string {
  const resolvedOut = path.resolve(outputPath);
  const resolvedRoot = path.resolve(repoRootPath);
  const rel = path.relative(resolvedRoot, resolvedOut);
  const isInsideRepo =
    rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));

  if (isInsideRepo) {
    throw new Error(
      `DITOLAK KEAMANAN: Path keluaran kredensial "${resolvedOut}" berada di dalam folder repositori proyek ("${resolvedRoot}"). Arahkan ke direktori di luar repositori (misalnya os.tmpdir()).`,
    );
  }
  return resolvedOut;
}

/**
 * Pengaman #3: Blokir penghapusan bila PRODUCTION_LOCKED=true atau data harian nyata pengguna asli sudah ada.
 */
export function assertProductionNotLocked(params: {
  env?: NodeJS.ProcessEnv;
  existingNonDummyDailyRecordsCount?: number;
  mode: ProductionSeedOptions['mode'];
}): void {
  const env = params.env || process.env;
  if (
    (params.mode === 'wipe-dummy' || params.mode === 'wipe-transactions-only') &&
    String(env.PRODUCTION_LOCKED || '')
      .trim()
      .toLowerCase() === 'true'
  ) {
    throw new Error(
      'DITOLAK KEAMANAN: Variabel lingkungan PRODUCTION_LOCKED=true aktif. Penghapusan database produksi dikunci permanen setelah Go-Live.',
    );
  }

  if (
    params.mode === 'wipe-dummy' &&
    (params.existingNonDummyDailyRecordsCount || 0) > 0
  ) {
    throw new Error(
      `DITOLAK KEAMANAN: Ditemukan ${params.existingNonDummyDailyRecordsCount} laporan harian milik pengguna non-dummy. Gunakan mode --confirm-wipe-transactions-only jika ingin membersihkan transaksi uji tanpa menghapus akun asli.`,
    );
  }
}

/**
 * Membangkitkan kata sandi acak kuat (Opsi A — nol kata sandi seragam untuk 3 akun pengelola inti).
 */
export function generateStrongRandomPassword(length = 16): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*_-+=';
  const all = upper + lower + digits + symbols;

  const pick = (chars: string): string => {
    const idx = crypto.randomBytes(1)[0] % chars.length;
    return chars[idx];
  };

  const required = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  const restCount = Math.max(10, length - required.length);
  const chars = [...required];
  for (let i = 0; i < restCount; i++) {
    chars.push(pick(all));
  }

  // Fisher-Yates shuffle berbasis crypto.randomInt
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

async function hashPasswordArgon2(plainText: string): Promise<string> {
  return argon2.hash(plainText, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
}

function resolveDefaultPointTargetTier(u: ProductionUserSeedEntry): PointTargetTier {
  if (u.pointTargetTier) return u.pointTargetTier;
  if (u.role === CanonicalRole.CEO_MANAGEMENT || u.role === CanonicalRole.SYSTEM_ADMIN) {
    return PointTargetTier.EXEMPT;
  }
  if (u.employmentStatus === EmploymentStatus.INTERN) {
    return PointTargetTier.JUNIOR_INTERN;
  }
  if (
    u.role === CanonicalRole.HEAD ||
    u.role === CanonicalRole.SUPERVISOR ||
    u.role === CanonicalRole.PROJECT_MANAGER ||
    u.role === CanonicalRole.HRGA
  ) {
    return PointTargetTier.LEAD_MANAGEMENT;
  }
  if (/junior|trainee/i.test(u.jobTitle)) {
    return PointTargetTier.JUNIOR_INTERN;
  }
  return PointTargetTier.STAFF_SENIOR;
}

/**
 * Menghapus seluruh 26 tabel transaksi/log/sesi dalam urutan relasi yang aman (FK-safe)
 * dan membersihkan berkas bukti kerja di Object Storage melalui StorageService.deleteWorkEvidence.
 */
export async function wipeTransactionTablesAndStorage(
  prisma: any,
  storageService: Pick<StorageService, 'deleteWorkEvidence'> = new StorageService(),
): Promise<{ deletedStorageFiles: number }> {
  const evidences: Array<{
    storageProvider: EvidenceStorageProvider | null;
    storageKey: string | null;
  }> = prisma.workEvidence?.findMany
    ? await prisma.workEvidence.findMany({
        where: { storageKey: { not: null } },
        select: { storageProvider: true, storageKey: true },
      })
    : [];

  let deletedStorageFiles = 0;
  for (const ev of evidences) {
    if (ev.storageKey && ev.storageProvider) {
      await storageService.deleteWorkEvidence({
        provider: ev.storageProvider,
        key: ev.storageKey,
      });
      deletedStorageFiles++;
    }
  }

  // Urutan FK-safe penghapusan 26 tabel transaksi & operasional sementara
  const orderedTables = [
    'pointDispute',
    'pointIntegrityAlert',
    'pointLedgerEntry',
    'monthlyPointClosing',
    'aiWeightEvaluation',
    'workEvidence',
    'correctionRequest',
    'overtimeReport',
    'supportContribution',
    'blockerPauseLog',
    'blockerDependency',
    'blockerTicket',
    'additionalWork',
    'commitment',
    'complianceEvent',
    'dailyAccountabilityRecord',
    'managerNote',
    'leaveRequest',
    'boundedExemption',
    'notification',
    'auditLog',
    'session',
    'telegramLinkToken',
    'passwordResetToken',
    'userInvitation',
    'systemJobLock',
  ];

  for (const modelKey of orderedTables) {
    if (prisma[modelKey]?.deleteMany) {
      await prisma[modelKey].deleteMany({});
    }
  }

  return { deletedStorageFiles };
}

/**
 * Menyelaraskan 8 kebijakan sistem (jam operasional, divisi, & tanggal mulai poin)
 * tanpa menghapus konfigurasi AI API / Saluran Notifikasi / Kategori Blocker yang sudah terpasang.
 */
async function syncProductionPoliciesAndDivisions(
  prisma: any,
  adminUserId: string,
  effectiveDate: Date,
  dataset: CompanyProductionDataset,
): Promise<void> {
  const divisionLimits: Record<string, { minCommitmentsPerDay: number; maxCommitmentsPerDay: number }> =
    {};
  for (const div of getActiveDivisionCodes()) {
    divisionLimits[div] = { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 };
  }

  const updates: Array<{ category: PolicyCategory; merge: (prev: any) => any }> = [
    {
      category: PolicyCategory.CHECKIN_TIMING,
      merge: (prev) => ({
        ...CANONICAL_POLICY_FALLBACKS[PolicyCategory.CHECKIN_TIMING],
        ...(prev || {}),
        ...dataset.policyOverrides.checkinTiming,
      }),
    },
    {
      category: PolicyCategory.BLOCKER_SLA,
      merge: (prev) => ({
        ...CANONICAL_POLICY_FALLBACKS[PolicyCategory.BLOCKER_SLA],
        ...(prev || {}),
        operatingHours: {
          ...((prev && prev.operatingHours) ||
            CANONICAL_POLICY_FALLBACKS[PolicyCategory.BLOCKER_SLA].operatingHours),
          ...dataset.policyOverrides.blockerSlaOperatingHours,
        },
      }),
    },
    {
      category: PolicyCategory.COMMITMENT_QUOTA,
      merge: (prev) => ({
        ...CANONICAL_POLICY_FALLBACKS[PolicyCategory.COMMITMENT_QUOTA],
        ...(prev || {}),
        divisionCommitmentLimits: divisionLimits,
      }),
    },
    {
      category: PolicyCategory.POINT_SYSTEM,
      merge: (prev) => ({
        ...CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM],
        ...(prev || {}),
        pointsEffectiveStartDate: dataset.policyOverrides.pointsEffectiveStartDate,
        weightValidationMode: dataset.policyOverrides.pointValidationMode,
        discipline: {
          ...CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM].discipline,
          ...((prev && prev.discipline) || {}),
          normalEodOnTime: dataset.policyOverrides.checkinTiming.eodOnTimeCutoff,
        },
      }),
    },
  ];

  for (const item of updates) {
    const latest = await prisma.policy.findFirst({
      where: { category: item.category },
      orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
    });
    if (latest) {
      await prisma.policy.update({
        where: { id: latest.id },
        data: {
          configurationValues: item.merge(latest.configurationValues),
          isIllustrative: false,
        },
      });
    } else {
      await prisma.policy.create({
        data: {
          category: item.category,
          configurationValues: item.merge(null),
          isIllustrative: false,
          effectiveDate,
          createdByUserId: adminUserId,
        },
      });
    }
  }
}

export async function executeProductionSeed(
  prisma: any,
  options: ProductionSeedOptions,
): Promise<{
  mode: ProductionSeedOptions['mode'];
  validation: ValidationReport;
  summary: Record<string, any>;
}> {
  const rawDataset = options.dataset || COMPANY_PRODUCTION_DATASET;
  const todayWibStr = options.todayWibStr || getTodayWibString();
  const effectiveDateStr = options.effectiveDateStr || todayWibStr;
  const env = options.env || process.env;

  if (options.credentialsOutPath) {
    assertCredentialsOutputPathOutsideRepo(options.credentialsOutPath, options.repoRootPath);
  }

  const validation = validateProductionDataset(rawDataset, {
    todayWibStr,
    effectiveDateStr,
  });

  if (options.mode === 'dry-run') {
    const counts = {
      users: prisma.user?.count ? await prisma.user.count() : 0,
      dailyRecords: prisma.dailyAccountabilityRecord?.count
        ? await prisma.dailyAccountabilityRecord.count()
        : 0,
      blockers: prisma.blockerTicket?.count ? await prisma.blockerTicket.count() : 0,
      workEvidences: prisma.workEvidence?.count ? await prisma.workEvidence.count() : 0,
    };

    return {
      mode: 'dry-run',
      validation,
      summary: {
        databaseCurrentCounts: counts,
        targetUsersCount: validation.normalizedDataset.users.length,
        targetCoreActiveUsers: validation.normalizedDataset.users.filter(
          (u) => u.initialAccountMode === 'ACTIVE_CORE',
        ).length,
        targetInvitedUsers: validation.normalizedDataset.users.filter(
          (u) => u.initialAccountMode === 'INVITED',
        ).length,
        targetTempReviewers: validation.normalizedDataset.tempReviewers.length,
        targetCategoryOwners: validation.normalizedDataset.categoryOwners.length,
        targetHolidays: validation.normalizedDataset.holidays.length,
        effectiveDateUsed: effectiveDateStr,
        readyForLiveExecution: validation.valid && !validation.hasPendingPlaceholders,
      },
    };
  }

  // Mode pembersihan transaksi uji saja pasca-Simulasi 12 Skenario
  if (options.mode === 'wipe-transactions-only') {
    assertProductionNotLocked({ env, mode: 'wipe-transactions-only' });
    const { deletedStorageFiles } = await wipeTransactionTablesAndStorage(
      prisma,
      options.storageService,
    );
    return {
      mode: 'wipe-transactions-only',
      validation,
      summary: {
        deletedStorageFiles,
        preservedAccountsAndConfig: true,
      },
    };
  }

  // Mode pengiriman undangan Go-Live ke akun INVITED (token unik 72 jam + kirim Email nyata Fase 6 + jeda 500 ms)
  if (options.mode === 'send-invitations') {
    const adminUser = await prisma.user.findUnique({
      where: { email: 'admin@dutamedia.com' },
    });
    if (!adminUser) {
      throw new Error('Akun admin@dutamedia.com tidak ditemukan.');
    }

    const invitedUsers = await prisma.user.findMany({
      where: { status: UserStatus.INVITED },
      include: {
        orgAssignments: {
          orderBy: { effectiveDate: 'desc' },
          take: 1,
          select: { jobTitle: true, function: true },
        },
      },
      orderBy: { fullName: 'asc' },
    });

    const appPublicUrl = (env.APP_PUBLIC_URL || 'https://workpulse.dutamedia.com').replace(
      /\/+$/,
      '',
    );
    const throttleMs = options.invitationThrottleMs ?? 500;

    // Siapkan pengirim email nyata dari konfigurasi Saluran Notifikasi Fase 6 (kecuali di-override saat uji)
    let resolvedEmailSender: {
      adapter: EmailProviderAdapter;
      fromName: string;
      fromAddress: string;
      replyTo?: string | null;
    } | null = null;
    let emailChannelNotice = 'Email aktif';

    if (options.emailAdapterOverride) {
      resolvedEmailSender = {
        adapter: options.emailAdapterOverride,
        fromName: 'WorkPulse Dutamedia',
        fromAddress: 'no-reply@dutamedia.com',
        replyTo: 'gita@dutamedia.com',
      };
    } else if (prisma.notificationChannelConfig?.findUnique) {
      const channelCfg = await prisma.notificationChannelConfig.findUnique({
        where: { singletonKey: 'DEFAULT' },
      });
      const built = buildStandaloneEmailAdapterFromConfig(channelCfg);
      if (built.ok) {
        resolvedEmailSender = {
          adapter: built.adapter,
          fromName: built.fromName,
          fromAddress: built.fromAddress,
          replyTo: built.replyTo,
        };
      } else {
        emailChannelNotice = built.reason;
      }
    } else {
      emailChannelNotice = 'Konfigurasi Saluran Notifikasi tidak tersedia (cadangan berkas saja).';
    }

    const generatedLinks: Array<{
      fullName: string;
      loginEmail: string;
      deliveryEmail: string;
      activationUrl: string;
      emailDeliveryStatus: 'SENT' | 'FAILED' | 'SKIPPED';
      deliveryNote?: string;
    }> = [];
    let emailSentCount = 0;
    let emailFailedCount = 0;

    for (const u of invitedUsers) {
      await prisma.userInvitation.updateMany({
        where: { userId: u.id, status: InvitationStatus.PENDING },
        data: {
          status: InvitationStatus.REVOKED,
          revokedAt: new Date(),
          revocationReason: 'Digantikan undangan Go-Live terbaru',
        },
      });

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
      const activationUrl = `${appPublicUrl}/activate?token=${rawToken}`;
      const deliveryEmail = (u.personalEmail || u.email).trim().toLowerCase();
      const activeOrg = Array.isArray(u.orgAssignments) ? u.orgAssignments[0] : null;

      await prisma.userInvitation.create({
        data: {
          userId: u.id,
          tokenHash,
          status: InvitationStatus.PENDING,
          expiresAt,
          createdByUserId: adminUser.id,
        },
      });

      let emailDeliveryStatus: 'SENT' | 'FAILED' | 'SKIPPED' = 'SKIPPED';
      let deliveryNote: string | undefined = resolvedEmailSender ? undefined : emailChannelNotice;

      if (resolvedEmailSender) {
        const rendered = renderAccountInvitationMessage({
          fullName: u.fullName,
          companyEmail: u.email,
          division: activeOrg?.function ? formatCanonicalDivisionLabel(activeOrg.function) : null,
          jobTitle: activeOrg?.jobTitle || null,
          rawToken,
          activationUrl,
          expiresAt,
          companyName: validation.normalizedDataset.companyProfile.legalName,
        });
        const payload: OutboundEmailPayload = {
          to: deliveryEmail,
          toName: u.fullName,
          subject: rendered.subject,
          html: rendered.emailHtml,
          text: rendered.emailText,
          fromName: resolvedEmailSender.fromName,
          fromAddress: resolvedEmailSender.fromAddress,
          replyTo: resolvedEmailSender.replyTo || undefined,
        };
        try {
          const sendRes: OutboundSendResult = await resolvedEmailSender.adapter.sendEmail(payload);
          if (sendRes.ok) {
            emailDeliveryStatus = 'SENT';
            emailSentCount++;
          } else {
            emailDeliveryStatus = 'FAILED';
            deliveryNote = sendRes.errorMessage || 'Pengiriman email ditolak penyedia.';
            emailFailedCount++;
          }
        } catch (err: any) {
          emailDeliveryStatus = 'FAILED';
          deliveryNote = err?.message || 'Gagal menghubungi penyedia email.';
          emailFailedCount++;
        }
      }

      generatedLinks.push({
        fullName: u.fullName,
        loginEmail: u.email,
        deliveryEmail,
        activationUrl,
        emailDeliveryStatus,
        ...(deliveryNote ? { deliveryNote } : {}),
      });

      if (throttleMs > 0) {
        await new Promise((r) => setTimeout(r, throttleMs));
      }
    }

    if (options.credentialsOutPath) {
      const safeOut = assertCredentialsOutputPathOutsideRepo(
        options.credentialsOutPath,
        options.repoRootPath,
      );
      fs.writeFileSync(
        safeOut,
        JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            company: validation.normalizedDataset.companyProfile.legalName,
            note: 'BERKAS RAHASIA SEMENTARA — HAPUS SEGERA SETELAH AKTIVASI SELESAI.',
            emailChannelNotice,
            invitations: generatedLinks,
          },
          null,
          2,
        ),
        { encoding: 'utf8', mode: 0o600 },
      );
    }

    return {
      mode: 'send-invitations',
      validation,
      summary: {
        issuedInvitationsCount: generatedLinks.length,
        emailSentCount,
        emailFailedCount,
        emailChannelNotice,
        exportedToFile: Boolean(options.credentialsOutPath),
      },
    };
  }

  // Mode penuh `--confirm-wipe-dummy`: wajib 0 error dan 0 placeholder [MENUNGGU]
  if (!validation.valid || validation.hasPendingPlaceholders) {
    const reasons = [
      ...validation.errors.map((e) => `[${e.rule}] ${e.message}`),
      ...validation.pendingItems.map((p) => `[${p.rule}] ${p.message}`),
    ].join('\n');
    throw new Error(
      `Pre-Flight Validator gagal. Impor produksi dibatalkan sebelum menyentuh database:\n${reasons}`,
    );
  }

  const nonDummyDailyRecordsCount = prisma.dailyAccountabilityRecord?.count
    ? await prisma.dailyAccountabilityRecord.count({
        where: {
          user: {
            email: { notIn: Array.from(KNOWN_DUMMY_EMAIL_SET) },
          },
        },
      })
    : 0;

  assertProductionNotLocked({
    env,
    existingNonDummyDailyRecordsCount: nonDummyDailyRecordsCount,
    mode: 'wipe-dummy',
  });

  const dataset = validation.normalizedDataset;
  const effectiveDate = new Date(`${effectiveDateStr}T00:00:00.000Z`);

  // Langkah 1 (FK-Safe onDelete: Restrict): Pertahankan/buat admin@dutamedia.com dulu & alihkan policies.createdByUserId
  const adminCoreEntry = dataset.users.find((u) => u.email === 'admin@dutamedia.com');
  if (!adminCoreEntry) {
    throw new Error('Akun admin@dutamedia.com wajib ada dalam daftar pengguna produksi.');
  }

  const generatedCoreCredentials: Array<{
    fullName: string;
    email: string;
    role: string;
    temporaryPassword: string;
  }> = [];

  const adminPassword = generateStrongRandomPassword(16);
  const adminPasswordHash = await hashPasswordArgon2(adminPassword);
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@dutamedia.com' },
    update: {
      fullName: adminCoreEntry.fullName,
      status: UserStatus.ACTIVE,
      passwordHash: adminPasswordHash,
      mustResetPassword: true,
    },
    create: {
      fullName: adminCoreEntry.fullName,
      email: 'admin@dutamedia.com',
      status: UserStatus.ACTIVE,
      passwordHash: adminPasswordHash,
      mustResetPassword: true,
    },
  });
  generatedCoreCredentials.push({
    fullName: adminCoreEntry.fullName,
    email: adminCoreEntry.email,
    role: adminCoreEntry.role,
    temporaryPassword: adminPassword,
  });

  // Alihkan FK Restrict pada tabel konfigurasi sebelum menghapus user dummy lainnya
  if (prisma.policy?.updateMany) {
    await prisma.policy.updateMany({
      data: { createdByUserId: adminUser.id },
    });
  }
  if (prisma.aiProviderConfig?.updateMany) {
    await prisma.aiProviderConfig.updateMany({
      data: { updatedByUserId: adminUser.id },
    });
  }
  if (prisma.notificationChannelConfig?.updateMany) {
    await prisma.notificationChannelConfig.updateMany({
      data: { updatedByUserId: adminUser.id },
    });
  }

  // Langkah 2: Hapus 26 tabel transaksi + berkas bukti kerja di Object Storage, lalu 7 tabel master & user dummy lainnya
  const { deletedStorageFiles } = await wipeTransactionTablesAndStorage(
    prisma,
    options.storageService,
  );

  for (const masterModel of [
    'blockerCategoryOwner',
    'temporaryReviewerAssignment',
    'projectAuthorityMapping',
    'organizationalAssignment',
    'policyOwnerAssignment',
    'companyHoliday',
    'workWeightExample',
  ]) {
    if (prisma[masterModel]?.deleteMany) {
      await prisma[masterModel].deleteMany({});
    }
  }

  // Pengaman Audit Independen #1: Lepas self-FK parent_position_id terlebih dahulu sebelum deleteMany
  if (prisma.organizationPosition?.updateMany && prisma.organizationPosition?.deleteMany) {
    await prisma.organizationPosition.updateMany({
      data: { parentPositionId: null },
    });
    await prisma.organizationPosition.deleteMany({});
  }

  await prisma.user.deleteMany({
    where: { id: { not: adminUser.id } },
  });

  // Sinkronkan 8 Divisi bawaan secara idempoten ke organization_divisions
  if (prisma.organizationDivision?.upsert) {
    for (const div of DEFAULT_ORGANIZATION_DIVISIONS) {
      await prisma.organizationDivision.upsert({
        where: { code: div.code },
        update: {
          name: div.name,
          shortCode: div.shortCode,
          description: div.description,
          sortOrder: div.sortOrder,
          isActive: true,
          isSystemProtected: div.isSystemProtected,
          updatedByUserId: adminUser.id,
        },
        create: {
          code: div.code,
          name: div.name,
          shortCode: div.shortCode,
          description: div.description,
          sortOrder: div.sortOrder,
          isActive: true,
          isSystemProtected: div.isSystemProtected,
          createdByUserId: adminUser.id,
          updatedByUserId: adminUser.id,
        },
      });
    }
  }

  // Isi 28 Posisi Resmi Perusahaan dalam 2 fase (buat posisi lalu tautkan parentPositionId)
  const positionIdByCode = new Map<string, string>();
  const positionsList = dataset.positions || PRODUCTION_POSITIONS;
  if (prisma.organizationPosition?.create && prisma.organizationPosition?.update) {
    for (const pos of positionsList) {
      const createdPos = await prisma.organizationPosition.create({
        data: {
          code: pos.code,
          title: pos.title,
          divisionCode: pos.divisionCode,
          defaultRole: pos.defaultRole,
          parentPositionId: null,
          sortOrder: pos.sortOrder,
          isActive: true,
          createdByUserId: adminUser.id,
          updatedByUserId: adminUser.id,
        },
      });
      positionIdByCode.set(pos.code, createdPos.id);
    }
    for (const pos of positionsList) {
      if (!pos.parentCode) continue;
      const posId = positionIdByCode.get(pos.code);
      const parentId = positionIdByCode.get(pos.parentCode);
      if (posId && parentId) {
        await prisma.organizationPosition.update({
          where: { id: posId },
          data: { parentPositionId: parentId },
        });
      }
    }
  }

  const resolveUserPositionId = (entry: ProductionUserSeedEntry): string | null => {
    if (entry.positionCode && positionIdByCode.has(entry.positionCode)) {
      return positionIdByCode.get(entry.positionCode)!;
    }
    // Penanganan khusus Finance (Head vs Staff yang sama-sama bertitel "Finance")
    if (entry.function === 'Finance') {
      const code = entry.role === CanonicalRole.HEAD ? 'HEAD_FINANCE' : 'FINANCE_STAFF';
      return positionIdByCode.get(code) || null;
    }
    const exactMatch = positionsList.find(
      (p) =>
        p.divisionCode === entry.function &&
        p.title.trim().toLowerCase() === entry.jobTitle.trim().toLowerCase(),
    );
    return exactMatch ? positionIdByCode.get(exactMatch.code) || null : null;
  };

  // Langkah 3: Masukkan 29 personel asli + seluruh struktur & master produksi
  const userIdByEmail = new Map<string, string>([['admin@dutamedia.com', adminUser.id]]);

  for (const entry of dataset.users) {
    if (entry.email === 'admin@dutamedia.com') continue;

    let passwordHash: string | null = null;
    let status: UserStatus = UserStatus.INVITED;
    let mustResetPassword = false;

    if (entry.initialAccountMode === 'ACTIVE_CORE') {
      const randomPass = generateStrongRandomPassword(16);
      passwordHash = await hashPasswordArgon2(randomPass);
      status = UserStatus.ACTIVE;
      mustResetPassword = true;
      generatedCoreCredentials.push({
        fullName: entry.fullName,
        email: entry.email,
        role: entry.role,
        temporaryPassword: randomPass,
      });
    }

    const createdUser = await prisma.user.create({
      data: {
        fullName: entry.fullName,
        email: entry.email,
        personalEmail: entry.personalEmail || null,
        passwordHash,
        status,
        mustResetPassword,
      },
    });
    userIdByEmail.set(entry.email, createdUser.id);
  }

  // Penugasan Organisasi (effectiveDate = todayDate WIB — patuh trg_no_backdating)
  for (const entry of dataset.users) {
    const userId = userIdByEmail.get(entry.email)!;
    const directManagerId = entry.directManagerEmail
      ? userIdByEmail.get(entry.directManagerEmail) || null
      : null;

    const resolvedPosId = resolveUserPositionId(entry);
    await prisma.organizationalAssignment.create({
      data: {
        userId,
        ...(resolvedPosId ? { positionId: resolvedPosId } : {}),
        jobTitle: entry.jobTitle,
        role: entry.role,
        function: entry.function,
        employmentStatus: entry.employmentStatus,
        pointTargetTier: resolveDefaultPointTargetTier(entry),
        directManagerId,
        effectiveDate,
        endDate: entry.assignmentEndDate
          ? new Date(`${entry.assignmentEndDate}T00:00:00.000Z`)
          : null,
        assignmentReason: entry.assignmentReason,
        createdByUserId: adminUser.id,
      },
    });

    if (entry.permanentExemptionReason) {
      await prisma.boundedExemption.create({
        data: {
          userId,
          startDate: effectiveDate,
          endDate: null,
          exemptionCategory: 'Dispensasi Permanen Operasional',
          reason: entry.permanentExemptionReason,
          createdByUserId: adminUser.id,
        },
      });
    }
  }

  // Reviewer Sementara
  for (const tr of dataset.tempReviewers) {
    const delegateUserId = userIdByEmail.get(tr.delegateEmail)!;
    await prisma.temporaryReviewerAssignment.create({
      data: {
        delegateUserId,
        targetFunction: tr.targetFunction,
        delegationReason: tr.delegationReason,
        effectiveDate,
        expiryDate: addDaysToDateStr(effectiveDateStr, tr.durationDays),
        createdByUserId: adminUser.id,
      },
    });
  }

  // Penanggung Jawab Kategori Blocker
  for (const co of dataset.categoryOwners) {
    const ownerUserId = userIdByEmail.get(co.ownerEmail)!;
    await prisma.blockerCategoryOwner.create({
      data: {
        blockerType: co.blockerType,
        ownerUserId,
        effectiveDate,
        endDate: null,
        assignmentReason: co.assignmentReason,
        createdByUserId: adminUser.id,
      },
    });
  }

  // Pemetaan Proyek Awal (bila sudah diisi)
  for (const prj of dataset.projects) {
    const pmId = userIdByEmail.get(prj.projectManagerEmail);
    const escId = userIdByEmail.get(prj.escalationReviewerEmail);
    if (!pmId || !escId || prj.involvedFunctions.length === 0) continue;
    await prisma.projectAuthorityMapping.create({
      data: {
        projectCode: prj.projectCode,
        projectName: prj.projectName,
        projectManagerId: pmId,
        escalationReviewerId: escId,
        involvedFunction: prj.involvedFunctions[0],
        involvedFunctions: prj.involvedFunctions,
        effectiveDate,
        endDate: null,
        assignmentReason: prj.assignmentReason,
        createdByUserId: adminUser.id,
      },
    });
  }

  // Hari Libur Nasional 2027
  if (dataset.holidays.length > 0 && prisma.companyHoliday?.createMany) {
    await prisma.companyHoliday.createMany({
      data: dataset.holidays.map((h) => ({
        holidayDate: new Date(`${h.date}T00:00:00.000Z`),
        holidayName: h.name,
        createdByUserId: adminUser.id,
      })),
      skipDuplicates: true,
    });
  }

  // Contoh Bobot Pekerjaan Bawaan (8 Divisi resmi, minimal 3 per bobot = 8/8 Siap)
  if (prisma.workWeightExample?.createMany) {
    await prisma.workWeightExample.createMany({
      data: STARTER_WORK_WEIGHT_EXAMPLES.map((item) => ({
        function: item.function,
        roleTitleScope: item.roleTitleScope || null,
        weight: item.weight,
        exampleText: item.exampleText,
        hintNote: item.hintNote || null,
        sortOrder: item.sortOrder,
        isActive: true,
        isSystemDefault: true,
        createdByUserId: adminUser.id,
        updatedByUserId: adminUser.id,
      })),
    });
  }

  // Pemilik 8 Kebijakan Resmi
  const ceoEntry = dataset.users.find((u) => u.role === CanonicalRole.CEO_MANAGEMENT);
  const hrgaEntry = dataset.users.find((u) => u.role === CanonicalRole.HRGA);
  const ceoId = ceoEntry ? userIdByEmail.get(ceoEntry.email) || adminUser.id : adminUser.id;
  const hrgaId = hrgaEntry ? userIdByEmail.get(hrgaEntry.email) || adminUser.id : adminUser.id;

  for (const po of dataset.policyOwnerCategories) {
    const ownerUserId =
      po.ownerRole === 'CEO' ? ceoId : po.ownerRole === 'HRGA' ? hrgaId : adminUser.id;
    await prisma.policyOwnerAssignment.create({
      data: {
        userId: ownerUserId,
        policyCategory: po.policyCategory,
        effectiveDate,
        endDate: null,
        createdByUserId: adminUser.id,
      },
    });
  }

  // Selaraskan Kebijakan Sistem (tanpa menghapus AI/Notifikasi/Kategori Blocker)
  await syncProductionPoliciesAndDivisions(prisma, adminUser.id, effectiveDate, dataset);

  // Opsional tulis kredensial 3 akun inti ke file aman DI LUAR repositori
  if (options.credentialsOutPath) {
    const safeOut = assertCredentialsOutputPathOutsideRepo(
      options.credentialsOutPath,
      options.repoRootPath,
    );
    fs.writeFileSync(
      safeOut,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          company: dataset.companyProfile.legalName,
          note: 'KREDENSIAL RAHASIA 3 AKUN PENGELOLA INTI — SERAHKAN SECARA PRIBADI & HAPUS BERKAS INI.',
          coreAccounts: generatedCoreCredentials,
        },
        null,
        2,
      ),
      { encoding: 'utf8', mode: 0o600 },
    );
  }

  return {
    mode: 'wipe-dummy',
    validation,
    summary: {
      deletedStorageFiles,
      totalUsersImported: dataset.users.length,
      coreActiveAccounts: generatedCoreCredentials.map((c) => ({
        fullName: c.fullName,
        email: c.email,
        role: c.role,
      })),
      generatedCoreCredentials,
      invitedAccountsCount: dataset.users.filter((u) => u.initialAccountMode === 'INVITED').length,
      tempReviewersCreated: dataset.tempReviewers.length,
      categoryOwnersCreated: dataset.categoryOwners.length,
      holidaysCreated: dataset.holidays.length,
      starterExamplesCreated: STARTER_WORK_WEIGHT_EXAMPLES.length,
      effectiveDateUsed: effectiveDateStr,
    },
  };
}

function parseCliArgs(argv: string[]): {
  mode: ProductionSeedOptions['mode'];
  credentialsOutPath: string | null;
} {
  let mode: ProductionSeedOptions['mode'] = 'dry-run';
  let credentialsOutPath: string | null = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--confirm-wipe-dummy') mode = 'wipe-dummy';
    else if (arg === '--confirm-wipe-transactions-only') mode = 'wipe-transactions-only';
    else if (arg === '--send-go-live-invitations') mode = 'send-invitations';
    else if (arg === '--dry-run') mode = 'dry-run';
    else if (arg === '--export-credentials-out' && argv[i + 1]) {
      credentialsOutPath = argv[i + 1];
      i++;
    } else if (arg.startsWith('--export-credentials-out=')) {
      credentialsOutPath = arg.slice('--export-credentials-out='.length);
    }
  }

  return { mode, credentialsOutPath };
}

async function runCli() {
  const { mode, credentialsOutPath } = parseCliArgs(process.argv.slice(2));
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL belum diatur pada variabel lingkungan.');
  }

  const isSslRequired =
    connectionString.includes('supabase.co') || connectionString.includes('sslmode=require');
  const pool = new Pool({
    connectionString,
    ssl: isSslRequired ? { rejectUnauthorized: false } : undefined,
  });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    const result = await executeProductionSeed(prisma, {
      mode,
      credentialsOutPath,
    });

    console.log('\n════════════════════════════════════════════════════════════════════');
    console.log(
      `WORKPULSE PRODUCTION SEED — ${COMPANY_PRODUCTION_DATASET.companyProfile.legalName} [${result.mode.toUpperCase()}]`,
    );
    console.log('════════════════════════════════════════════════════════════════════');

    if (result.validation.errors.length > 0) {
      console.log('\n[ERROR VALIDASI STRUKTUR]:');
      for (const e of result.validation.errors) {
        console.log(`  - [${e.rule}] ${e.message}`);
      }
    }

    if (result.validation.pendingItems.length > 0) {
      console.log(
        `\n[DATA MENUNGGU KONFIRMASI HRGA/HARRY (${result.validation.pendingItems.length} item)]:`,
      );
      for (const p of result.validation.pendingItems) {
        console.log(`  - ${p.message}`);
      }
    }

    const safeSummary = { ...result.summary };
    if (safeSummary.generatedCoreCredentials && credentialsOutPath) {
      delete safeSummary.generatedCoreCredentials;
    }
    console.log('\n[RINGKASAN]:');
    console.log(JSON.stringify(safeSummary, null, 2));
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

if (require.main === module) {
  runCli().catch((err) => {
    console.error('\n❌ [WorkPulse Production Seed] Gagal:', err?.message || err);
    process.exit(1);
  });
}
