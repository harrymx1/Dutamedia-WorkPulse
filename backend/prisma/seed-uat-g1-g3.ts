import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

dotenv.config();
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: path.resolve(__dirname, '../../.env.production') });
}

import {
  AdditionalWorkReason,
  AuthorityContext,
  BlockerDependencyType,
  BlockerPauseCategory,
  BlockerSeverity,
  BlockerStatus,
  CommitmentOutcome,
  CommitmentRisk,
  ContinuationStatus,
  DailyRiskStatus,
  EvidenceStage,
  EvidenceType,
  LeaveStatus,
  NotificationChannel,
  NotificationStatus,
  PolicyCategory,
  PrismaClient,
  SlaClockMode,
  TimingStatus,
} from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import {
  SLA_MODE_CHANGED_ACTION_PREFIX,
  TICKET_PAUSED_ACTION_PREFIX,
  formatWibDateTime,
} from '../src/daily/services/blocker-dependency-sla.service';
import { OperatingHoursCalculator } from '../src/daily/services/operating-hours.calculator';
import { DEFAULT_BLOCKER_CATEGORIES } from '../src/daily/constants/blocker-taxonomy.defaults';

/**
 * WorkPulse Self-Test Seeder — Paket Lengkap Pengujian Mandiri Gelombang 1, 2A, 2B, & 3
 *
 * Idempoten & aman dijalankan ulang kapan saja (`npm run seed:test-g1-g3`):
 * 1. Memulihkan urutan 5 kelompok master kategori baku (10/20/30/40/999) dan membersihkan
 *    kategori/dampak/hari libur/tiket uji sementara sisa latihan sebelumnya.
 * 2. Menanam riwayat kerja H-2 & H-1 milik Aditya Nugroho dengan 2 komitmen CONTINUE
 *    (Carry-Over Hari ke-1 & Carry-Over Berulang Hari ke-3) dan mengosongkan HARI INI milik Aditya
 *    agar Morning Commitment (Copy-Forward), Additional Work, EOD, & My History siap diuji LIVE.
 * 3. Menanam data lintas divisi (Engineering = Padat, Delivery = Normal, Finance = Longgar,
 *    Raka Pratama = Cuti Disetujui hari ini, Bayu & Eko = Belum Submit hari ini) untuk
 *    Daily Team Pulse (/dashboard) & Laporan Beban Kerja Tim (/reports).
 * 4. Menanam rantai komitmen Siti Rahma (H-2 & H-1 GREEN tanpa kendala -> Hari Ini NOT_COMPLETED / RED)
 *    + bukti gambar Before-After PNG nyata untuk menguji 4 jenis Warning (termasuk Indikasi Risiko
 *    Disembunyikan) & modal Detail Output + Preview Bukti.
 * 5. Menanam 12 tiket Blocker komprehensif mencakup: rantai dependensi A->B->C, 4 bantuan nyata
 *    lintas divisi & sesama divisi, pola kategori berulang (INFRA, TECHNICAL, CLIENT),
 *    log sistem [SLA_MODE_CHANGED] (uji anti-bocor di Dashboard & Laporan), tiket Eskalasi Lv. 1,
 *    tiket Acknowledge-and-Stall Darurat 24/7 (siap tereskalasi otomatis oleh worker), serta
 *    pasangan kontras Kritis Jam Kerja vs Kritis Darurat 24/7.
 */

const TEST_IDS = {
  T1_GATEWAY_PAUSED: 'f1300000-0000-4000-a000-000000000001',
  T2_API_PAUSED: 'f1300000-0000-4000-a000-000000000002',
  T3_QA_OPEN: 'f1300000-0000-4000-a000-000000000003',
  T4_INFRA_RESOLVED: 'f1300000-0000-4000-a000-000000000004',
  T5_DELIVERY_CLOSED: 'f1300000-0000-4000-a000-000000000005',
  T6_HOSTING_OPEN: 'f1300000-0000-4000-a000-000000000006',
  T7_TECH_PEER: 'f1300000-0000-4000-a000-000000000007',
  T8_ESCALATED_L1: 'f1300000-0000-4000-a000-000000000008',
  T9_STALLED_247: 'f1300000-0000-4000-a000-000000000009',
  T10_CLIENT_OPEN_26H: 'f1300000-0000-4000-a000-000000000010',
  T11_CLIENT_RESOLVED: 'f1300000-0000-4000-a000-000000000011',
  T12_CRIT_BUSINESS: 'f1300000-0000-4000-a000-000000000012',
};

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL tidak ditemukan. Pastikan .env atau .env.production tersedia.');
}

const isSslRequired =
  connectionString.includes('supabase.co') ||
  connectionString.includes('sslmode=require');

const pool = new Pool({
  connectionString,
  ssl: isSslRequired ? { rejectUnauthorized: false } : undefined,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

function toWibDateKey(d: Date): string {
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function dateKeyToUtcMidnight(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

function wibDateTime(dateKey: string, timeHHMM: string): Date {
  return new Date(`${dateKey}T${timeHHMM}:00+07:00`);
}

function getPreviousWorkdays(todayKey: string, count: number, holidaySet: Set<string>): string[] {
  const result: string[] = [];
  const cursor = dateKeyToUtcMidnight(todayKey);
  let safety = 0;
  while (result.length < count && safety < 40) {
    safety += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    const dow = cursor.getUTCDay(); // 0=Sun, 6=Sat
    const key = cursor.toISOString().slice(0, 10);
    if (dow !== 0 && dow !== 6 && !holidaySet.has(key)) {
      result.push(key);
    }
  }
  return result; // [H-1, H-2, H-3, ...]
}

function loadSamplePng(fileName: string): Uint8Array<ArrayBuffer> {
  const assetPath = path.resolve(__dirname, '../../Demo-Revisi-Stakeholder/assets', fileName);
  if (fs.existsSync(assetPath)) {
    const raw = fs.readFileSync(assetPath);
    const ab = new ArrayBuffer(raw.byteLength);
    new Uint8Array(ab).set(raw);
    return new Uint8Array(ab);
  }
  // Fallback 1x1 valid transparent PNG
  const raw = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  const ab = new ArrayBuffer(raw.byteLength);
  new Uint8Array(ab).set(raw);
  return new Uint8Array(ab);
}

async function requireUser(email: string) {
  const u = await prisma.user.findUnique({ where: { email } });
  if (!u) {
    throw new Error(
      `Akun wajib "${email}" belum ada di database. Jalankan "npm run db:seed" terlebih dahulu.`,
    );
  }
  return u;
}

interface SeedCommitmentSpec {
  sequenceNo: number;
  taskText: string;
  projectCode?: string;
  linkedBlockerId?: string;
  initialRisk: CommitmentRisk;
  knownBlockerNote?: string | null;
  supportNeeded?: string | null;
  isCarryOver?: boolean;
  carryOverDaysCount?: number;
  originCommitmentId?: string | null;
  outcome?: CommitmentOutcome | null;
  outcomeReason?: string | null;
  continuation?: ContinuationStatus | null;
  continuationReason?: string | null;
  noBeforeEvidenceDeclared?: boolean;
  evidences?: Array<{
    stage: EvidenceStage;
    evidenceType: EvidenceType;
    fileName?: string;
    mimeType?: string;
    fileData?: Uint8Array<ArrayBuffer>;
    externalUrl?: string;
    caption?: string;
  }>;
}

interface SeedAdditionalWorkSpec {
  taskText: string;
  reason: AdditionalWorkReason;
  assignedByUserId?: string;
  outcome?: CommitmentOutcome | null;
  outcomeReason?: string | null;
  noBeforeEvidenceDeclared?: boolean;
  evidences?: Array<{
    stage: EvidenceStage;
    evidenceType: EvidenceType;
    externalUrl?: string;
    caption?: string;
  }>;
}

async function deleteDailyRecordsSafely(userIds: string[], dateKeys: string[]) {
  const dateObjs = dateKeys.map(dateKeyToUtcMidnight);
  const records = await prisma.dailyAccountabilityRecord.findMany({
    where: {
      userId: { in: userIds },
      workDate: { in: dateObjs },
    },
    include: {
      commitments: { select: { id: true } },
    },
  });

  if (records.length === 0) return;

  const commitmentIds = records.flatMap((r) => r.commitments.map((c) => c.id));
  if (commitmentIds.length > 0) {
    // Lepaskan relasi Restrict sebelum hapus commitments/records
    await prisma.blockerTicket.updateMany({
      where: { linkedCommitmentId: { in: commitmentIds } },
      data: { linkedCommitmentId: null },
    });
    await prisma.correctionRequest.deleteMany({
      where: { targetCommitmentId: { in: commitmentIds } },
    });
    await prisma.commitment.updateMany({
      where: {
        OR: [
          { id: { in: commitmentIds } },
          { originCommitmentId: { in: commitmentIds } },
        ],
      },
      data: {
        originCommitmentId: null,
        isCarryOver: false,
        carryOverDaysCount: 0,
      },
    });
  }

  await prisma.dailyAccountabilityRecord.deleteMany({
    where: { id: { in: records.map((r) => r.id) } },
  });
}

let futureCounter = 1;

async function createDailyRecordBypassTrigger(params: {
  userId: string;
  workDateKey: string;
  todayKey: string;
  department: string;
  jobTitle: string;
  initialDailyStatus: DailyRiskStatus;
  finalDailyStatus: DailyRiskStatus | null;
  morningSubmittedAt: Date;
  eodSubmittedAt: Date | null;
  commitments: SeedCommitmentSpec[];
  additionalWorks?: SeedAdditionalWorkSpec[];
}) {
  const targetDate = dateKeyToUtcMidnight(params.workDateKey);
  const isPastDate = params.workDateKey < params.todayKey;

  const commitmentMeta: Record<string, any> = {};
  for (const c of params.commitments) {
    if (c.projectCode || c.linkedBlockerId) {
      commitmentMeta[String(c.sequenceNo)] = {
        ...(c.projectCode ? { projectCode: c.projectCode } : {}),
        ...(c.linkedBlockerId ? { linkedBlockerId: c.linkedBlockerId } : {}),
      };
    }
  }

  // Untuk tanggal masa lalu, sisipkan sementara di tanggal 2099-xx-xx agar lolos trigger BEFORE INSERT
  // trg_no_backdating_daily_records, lalu update workDate ke targetDate (trigger tidak aktif pada UPDATE).
  let insertDate = targetDate;
  if (isPastDate) {
    const dayOffset = futureCounter++;
    const future = new Date('2099-01-01T00:00:00.000Z');
    future.setUTCDate(future.getUTCDate() + dayOffset);
    insertDate = future;

    await prisma.dailyAccountabilityRecord.deleteMany({
      where: { userId: params.userId, workDate: insertDate },
    });
  }

  const record = await prisma.dailyAccountabilityRecord.create({
    data: {
      userId: params.userId,
      workDate: insertDate,
      orgContextSnapshot: {
        department: params.department,
        jobTitle: params.jobTitle,
        commitmentMeta,
      },
      policySnapshot: { morningCutoff: '09:30', eodCutoff: '21:00', maxCommitments: 3 },
      morningSubmittedAt: params.morningSubmittedAt,
      eodSubmittedAt: params.eodSubmittedAt,
      morningTiming: TimingStatus.ON_TIME,
      eodTiming: params.eodSubmittedAt ? TimingStatus.ON_TIME : TimingStatus.NO_SUBMISSION,
      initialDailyStatus: params.initialDailyStatus,
      finalDailyStatus: params.finalDailyStatus,
    },
  });

  if (isPastDate) {
    await prisma.dailyAccountabilityRecord.update({
      where: { id: record.id },
      data: { workDate: targetDate },
    });
  }

  const createdCommitments: Array<{ id: string; sequenceNo: number }> = [];
  for (const c of params.commitments) {
    const created = await prisma.commitment.create({
      data: {
        dailyRecordId: record.id,
        sequenceNo: c.sequenceNo,
        taskText: c.taskText,
        noBeforeEvidenceDeclared: Boolean(c.noBeforeEvidenceDeclared),
        initialRisk: c.initialRisk,
        knownBlockerNote: c.knownBlockerNote ?? null,
        supportNeeded: c.supportNeeded ?? null,
        isCarryOver: Boolean(c.isCarryOver),
        carryOverDaysCount: c.carryOverDaysCount ?? 0,
        originCommitmentId: c.originCommitmentId ?? null,
        outcome: c.outcome ?? null,
        outcomeReason: c.outcomeReason ?? null,
        continuation: c.continuation ?? null,
        continuationReason: c.continuationReason ?? null,
        isMorningLocked: true,
        isEodLocked: Boolean(params.eodSubmittedAt),
      },
    });
    createdCommitments.push({ id: created.id, sequenceNo: created.sequenceNo });

    if (c.evidences && c.evidences.length > 0) {
      for (const ev of c.evidences) {
        await prisma.workEvidence.create({
          data: {
            uploadedByUserId: params.userId,
            commitmentId: created.id,
            stage: ev.stage,
            evidenceType: ev.evidenceType,
            fileName: ev.fileName ?? null,
            mimeType: ev.mimeType ?? null,
            fileSize: ev.fileData ? ev.fileData.byteLength : null,
            fileData: ev.fileData ?? null,
            externalUrl: ev.externalUrl ?? null,
            caption: ev.caption ?? null,
          },
        });
      }
    }
  }

  for (const aw of params.additionalWorks || []) {
    const createdAw = await prisma.additionalWork.create({
      data: {
        dailyRecordId: record.id,
        taskText: aw.taskText,
        reason: aw.reason,
        assignedByUserId: aw.assignedByUserId ?? null,
        noBeforeEvidenceDeclared: Boolean(aw.noBeforeEvidenceDeclared),
        outcome: aw.outcome ?? null,
        outcomeReason: aw.outcomeReason ?? null,
        isEodLocked: Boolean(params.eodSubmittedAt),
      },
    });

    if (aw.evidences && aw.evidences.length > 0) {
      for (const ev of aw.evidences) {
        await prisma.workEvidence.create({
          data: {
            uploadedByUserId: params.userId,
            additionalWorkId: createdAw.id,
            stage: ev.stage,
            evidenceType: ev.evidenceType,
            externalUrl: ev.externalUrl ?? null,
            caption: ev.caption ?? null,
          },
        });
      }
    }
  }

  return { record, commitments: createdCommitments };
}

async function main() {
  const now = new Date();
  const todayKey = toWibDateKey(now);
  const todayDate = dateKeyToUtcMidnight(todayKey);

  console.log('=== WorkPulse Seeder Pengujian Mandiri Gelombang 1, 2A, 2B, & 3 ===');
  console.log(`Waktu eksekusi (WIB): ${formatWibDateTime(now)} (Tanggal kerja: ${todayKey})`);

  // 1. Verifikasi akun-akun resmi
  const [
    direktur,
    hrga,
    headEng,
    bambang,
    aditya,
    siti,
    raka,
    headDelivery,
    dimas,
    nadia,
    bagas,
    headOps,
    reza,
    gilang,
    headSales,
    bayu,
    ratna,
    intan,
    nisa,
    eko,
  ] = await Promise.all([
    requireUser('direktur@dutamedia.com'),
    requireUser('hrga@dutamedia.com'),
    requireUser('head.eng@dutamedia.com'),
    requireUser('lead.tech@dutamedia.com'),
    requireUser('dev.frontend@dutamedia.com'),
    requireUser('dev.backend@dutamedia.com'),
    requireUser('intern.frontend@dutamedia.com'),
    requireUser('head.delivery@dutamedia.com'),
    requireUser('pm@dutamedia.com'),
    requireUser('qa@dutamedia.com'),
    requireUser('product@dutamedia.com'),
    requireUser('head.ops@dutamedia.com'),
    requireUser('network.infra@dutamedia.com'),
    requireUser('specialist.it@dutamedia.com'),
    requireUser('head.sales@dutamedia.com'),
    requireUser('sales.bd@dutamedia.com'),
    requireUser('finance@dutamedia.com'),
    requireUser('staff.finance@dutamedia.com'),
    requireUser('intern.finance@dutamedia.com'),
    requireUser('ga@dutamedia.com'),
  ]);

  // 2. Pulihkan urutan baku 5 kelompok Master Kategori & bersihkan sisa kategori/dampak uji
  for (const defCat of DEFAULT_BLOCKER_CATEGORIES) {
    await prisma.blockerCategory.updateMany({
      where: { code: defCat.code },
      data: {
        groupName: defCat.groupName,
        groupOrder: defCat.groupOrder,
        sortOrder: defCat.sortOrder,
        isActive: true,
      },
    });
  }

  const deletedCustomCats = await prisma.blockerCategory.deleteMany({
    where: {
      isSystemDefault: false,
      OR: [
        { name: { contains: 'Uji', mode: 'insensitive' } },
        { name: { contains: 'Keamanan Data & Privasi', mode: 'insensitive' } },
        { name: { contains: 'Audit Akses', mode: 'insensitive' } },
        { name: { contains: 'Logistik & Kurir', mode: 'insensitive' } },
      ],
    },
  });
  const deletedCustomImpacts = await prisma.blockerImpactConfig.deleteMany({
    where: {
      isSystemDefault: false,
      OR: [
        { name: { contains: 'Uji', mode: 'insensitive' } },
        { name: { contains: 'Reputasi & Publikasi', mode: 'insensitive' } },
      ],
    },
  });
  if (deletedCustomCats.count > 0 || deletedCustomImpacts.count > 0) {
    console.log(
      `- Membersihkan ${deletedCustomCats.count} kategori kustom & ${deletedCustomImpacts.count} dampak kustom sisa uji.`,
    );
  }

  // 3. Bersihkan hari libur uji sementara & pastikan kebijakan BLOCKER_SLA punya jam kerja 09:00-17:00
  const deletedTestHolidays = await prisma.companyHoliday.deleteMany({
    where: {
      OR: [
        { holidayDate: dateKeyToUtcMidnight('2026-12-26') },
        { holidayDate: dateKeyToUtcMidnight('2026-12-28') },
        { holidayName: { contains: 'Uji', mode: 'insensitive' } },
        { holidayName: { contains: 'Smoke', mode: 'insensitive' } },
      ],
    },
  });
  if (deletedTestHolidays.count > 0) {
    console.log(`- Membersihkan ${deletedTestHolidays.count} hari libur uji sementara.`);
  }

  const activeSlaPolicy = await prisma.policy.findFirst({
    where: { category: PolicyCategory.BLOCKER_SLA, endDate: null },
    orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
  });
  if (activeSlaPolicy) {
    const cfg = (activeSlaPolicy.configurationValues as Record<string, any>) || {};
    await prisma.policy.update({
      where: { id: activeSlaPolicy.id },
      data: {
        configurationValues: {
          ...cfg,
          level1Hours: cfg.level1Hours ?? 4,
          level2Hours: cfg.level2Hours ?? 8,
          autoEscalateAfterHours: cfg.autoEscalateAfterHours ?? 4,
          operatingHoursStart: '09:00',
          operatingHoursEnd: '17:00',
          operatingDays: [1, 2, 3, 4, 5],
          autoEmergencyImpacts: ['PRODUCTION'],
        },
      },
    });
  }

  // Muat daftar hari libur resmi untuk hitung hari kerja sebelumnya & target jam kerja adil
  const holidaysRows = await prisma.companyHoliday.findMany({ select: { holidayDate: true } });
  const holidaySet = new Set(holidaysRows.map((h) => h.holidayDate.toISOString().slice(0, 10)));
  const [h1Key, h2Key, h3Key] = getPreviousWorkdays(todayKey, 3, holidaySet);
  console.log(`- Hari kerja tersinkron: H-3=${h3Key}, H-2=${h2Key}, H-1=${h1Key}, Hari Ini=${todayKey}`);

  // 4. Bersihkan tiket uji lama (termasuk sisa demo stakeholder d3000000 agar tidak duplikat di /blockers)
  const legacyDemoIds = [
    'd3000000-0000-4000-a000-000000000001',
    'd3000000-0000-4000-a000-000000000002',
    'd3000000-0000-4000-a000-000000000003',
    'd3000000-0000-4000-a000-000000000004',
    'd3000000-0000-4000-a000-000000000005',
    'd3000000-0000-4000-a000-000000000006',
  ];
  const testTicketIds = [...Object.values(TEST_IDS), ...legacyDemoIds];
  const oldTestTickets = await prisma.blockerTicket.findMany({
    where: {
      OR: [
        { id: { in: testTicketIds } },
        { description: { contains: 'SMOKE-G3', mode: 'insensitive' } },
        { description: { contains: 'UJI-G13', mode: 'insensitive' } },
        { description: { startsWith: '[Halaman Checkout Klien Gagal Uji' } },
        { description: { startsWith: '[Kritis Jam Kerja — Revisi Laporan Audit Internal]' } },
        { description: { startsWith: '[Kritis Darurat 24/7 — Aplikasi Utama Klien Down]' } },
        { description: { startsWith: '[Server Gateway Staging Error 502]' } },
        { description: { startsWith: '[API Pembayaran Staging Gagal Merespons]' } },
        { description: { startsWith: '[Skenario Uji Transaksi QA Portal Pembayaran]' } },
        { description: { startsWith: '[Uji Kritis' } },
      ],
    },
    select: { id: true },
  });
  const oldIds = oldTestTickets.map((t) => t.id);
  if (oldIds.length > 0) {
    await prisma.notification.deleteMany({
      where: { relatedEntityId: { in: oldIds } },
    });
    await prisma.blockerTicket.deleteMany({
      where: { id: { in: oldIds } },
    });
    console.log(`- Membersihkan ${oldIds.length} tiket uji lama.`);
  }

  // 5. Bersihkan record harian 14 hari terakhir s.d. Hari Ini untuk seluruh akun skenario uji (mencegah data basi lintas tanggal)
  const managedUserIds = [
    aditya.id,
    siti.id,
    bambang.id,
    raka.id,
    headEng.id,
    nadia.id,
    dimas.id,
    bagas.id,
    headDelivery.id,
    ratna.id,
    intan.id,
    nisa.id,
    bayu.id,
    eko.id,
  ];
  const recentDateKeys: string[] = [];
  for (let offset = 0; offset <= 14; offset += 1) {
    const d = dateKeyToUtcMidnight(todayKey);
    d.setUTCDate(d.getUTCDate() - offset);
    recentDateKeys.push(d.toISOString().slice(0, 10));
  }
  await deleteDailyRecordsSafely(managedUserIds, recentDateKeys);

  // Bersihkan draf bukti orphan Aditya agar form Morning Commitment bersih
  await prisma.workEvidence.deleteMany({
    where: {
      uploadedByUserId: aditya.id,
      commitmentId: null,
      additionalWorkId: null,
    },
  });

  // 6. Tanam Cuti Resmi Disetujui (APPROVED) hari ini untuk Raka Pratama (Engineering - Magang)
  await prisma.leaveRequest.deleteMany({
    where: {
      userId: raka.id,
      OR: [
        { startDate: todayDate },
        { reason: { contains: '[UJI-G13]' } },
      ],
    },
  });
  await prisma.leaveRequest.create({
    data: {
      userId: raka.id,
      startDate: todayDate,
      endDate: todayDate,
      leaveType: 'ANNUAL_LEAVE',
      reason: '[UJI-G13] Cuti tahunan disetujui HRGA untuk verifikasi pengecualian Belum Submit & Beban Kerja.',
      status: LeaveStatus.APPROVED,
      reviewedByUserId: hrga.id,
      reviewNote: 'Disetujui oleh HRGA sesuai jadwal cuti resmi.',
      reviewedAt: now,
    },
  });
  console.log('- Menanam Cuti Resmi Disetujui hari ini untuk Raka Pratama (Engineering / Magang).');

  // Muat gambar bukti PNG nyata untuk Detail Output Before-After Siti Rahma
  const beforePng = loadSamplePng('bukti-before-error-checkout.png');
  const afterPng = loadSamplePng('bukti-after-checkout-berhasil.png');

  // 7. Tanam Riwayat H-3, H-2, & H-1 Aditya Nugroho (Hari Ini sengaja KOSONG untuk uji LIVE!)
  const adityaH3 = await createDailyRecordBypassTrigger({
    userId: aditya.id,
    workDateKey: h3Key,
    todayKey,
    department: 'Engineering',
    jobTitle: 'Frontend Developer',
    initialDailyStatus: DailyRiskStatus.GREEN,
    finalDailyStatus: DailyRiskStatus.GREEN,
    morningSubmittedAt: wibDateTime(h3Key, '08:40'),
    eodSubmittedAt: wibDateTime(h3Key, '17:05'),
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Integrasi filter ekspor laporan CSV klien PRJ-PORTAL',
        projectCode: 'PRJ-PORTAL',
        initialRisk: CommitmentRisk.GREEN,
        isCarryOver: false,
        carryOverDaysCount: 0,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        outcomeReason: 'Kerangka tombol ekspor dan pengambilan data awal selesai.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Dilanjutkan besok untuk penyusunan kolom CSV.',
        noBeforeEvidenceDeclared: true,
      },
    ],
  });

  const adityaH2 = await createDailyRecordBypassTrigger({
    userId: aditya.id,
    workDateKey: h2Key,
    todayKey,
    department: 'Engineering',
    jobTitle: 'Frontend Developer',
    initialDailyStatus: DailyRiskStatus.GREEN,
    finalDailyStatus: DailyRiskStatus.AMBER,
    morningSubmittedAt: wibDateTime(h2Key, '08:45'),
    eodSubmittedAt: wibDateTime(h2Key, '17:15'),
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Integrasi filter ekspor laporan CSV klien PRJ-PORTAL',
        projectCode: 'PRJ-PORTAL',
        initialRisk: CommitmentRisk.GREEN,
        isCarryOver: true,
        carryOverDaysCount: 1,
        originCommitmentId: adityaH3.commitments[0].id,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        outcomeReason: 'Struktur kolom CSV selesai, tinggal pemformatan angka desimal dan uji unduh.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Dilanjutkan besok untuk verifikasi pemformatan kolom CSV.',
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 2,
        taskText: 'Perapihan spacing kartu ringkasan dashboard mobile PRJ-PORTAL',
        projectCode: 'PRJ-PORTAL',
        initialRisk: CommitmentRisk.GREEN,
        outcome: CommitmentOutcome.COMPLETED,
        noBeforeEvidenceDeclared: true,
      },
    ],
  });

  await createDailyRecordBypassTrigger({
    userId: aditya.id,
    workDateKey: h1Key,
    todayKey,
    department: 'Engineering',
    jobTitle: 'Frontend Developer',
    initialDailyStatus: DailyRiskStatus.AMBER,
    finalDailyStatus: DailyRiskStatus.AMBER,
    morningSubmittedAt: wibDateTime(h1Key, '08:50'),
    eodSubmittedAt: wibDateTime(h1Key, '17:20'),
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Merapikan komponen tabel responsif halaman katalog produk PRJ-PORTAL',
        projectCode: 'PRJ-PORTAL',
        initialRisk: CommitmentRisk.GREEN,
        isCarryOver: false,
        carryOverDaysCount: 0,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        outcomeReason: 'Tampilan desktop beres, tinggal menyesuaikan breakpoint 390px.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Menunggu penyesuaian lebar kolom mobile dari tim desain.',
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 2,
        taskText: 'Integrasi filter ekspor laporan CSV klien PRJ-PORTAL',
        projectCode: 'PRJ-PORTAL',
        initialRisk: CommitmentRisk.AMBER,
        knownBlockerNote: 'Format tanggal ekspor masih perlu diselaraskan dengan zona WIB.',
        isCarryOver: true,
        carryOverDaysCount: 2,
        originCommitmentId: adityaH2.commitments[0].id,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        outcomeReason: 'Filter tanggal sudah aktif, tersisa verifikasi format ribuan dan header UTF-8.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Masih menyelesaikan format kolom angka ribuan untuk ekspor CSV.',
        noBeforeEvidenceDeclared: true,
      },
    ],
  });
  console.log('- Menanam H-2 & H-1 Aditya (2 tugas siap Copy-Forward: Hari ke-1 & Berulang Hari ke-3; Hari Ini dikosongkan).');

  // 8. Tanam Riwayat & Hari Ini Siti Rahma (Pemicu HIDDEN_RISK_SUSPECTED + RECURRING_CARRY_OVER_NO_BLOCKER + Bukti Before-After)
  const sitiH2 = await createDailyRecordBypassTrigger({
    userId: siti.id,
    workDateKey: h2Key,
    todayKey,
    department: 'Engineering',
    jobTitle: 'Backend Developer',
    initialDailyStatus: DailyRiskStatus.GREEN,
    finalDailyStatus: DailyRiskStatus.GREEN,
    morningSubmittedAt: wibDateTime(h2Key, '08:40'),
    eodSubmittedAt: wibDateTime(h2Key, '17:10'),
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Optimasi query laporan rekonsiliasi transaksi harian PRJ-CORE',
        projectCode: 'PRJ-CORE',
        initialRisk: CommitmentRisk.GREEN,
        knownBlockerNote: null,
        isCarryOver: false,
        carryOverDaysCount: 0,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        outcomeReason: 'Masih dalam tahap pengujian indeks lokal.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Dilanjutkan uji benchmark besok.',
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 2,
        taskText: 'Refactor middleware validasi token sesi API PRJ-CORE',
        projectCode: 'PRJ-CORE',
        initialRisk: CommitmentRisk.GREEN,
        outcome: CommitmentOutcome.COMPLETED,
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 3,
        taskText: 'Tambah indeks komposit tabel audit log transaksi',
        projectCode: 'PRJ-CORE',
        initialRisk: CommitmentRisk.GREEN,
        outcome: CommitmentOutcome.COMPLETED,
        noBeforeEvidenceDeclared: true,
      },
    ],
    additionalWorks: [
      {
        taskText: 'Investigasi lonjakan koneksi idle database staging PRJ-CORE',
        reason: AdditionalWorkReason.OPERATIONAL_INCIDENT,
        outcome: CommitmentOutcome.COMPLETED,
        noBeforeEvidenceDeclared: true,
      },
    ],
  });

  const sitiH1 = await createDailyRecordBypassTrigger({
    userId: siti.id,
    workDateKey: h1Key,
    todayKey,
    department: 'Engineering',
    jobTitle: 'Backend Developer',
    initialDailyStatus: DailyRiskStatus.GREEN,
    finalDailyStatus: DailyRiskStatus.GREEN,
    morningSubmittedAt: wibDateTime(h1Key, '08:42'),
    eodSubmittedAt: wibDateTime(h1Key, '17:12'),
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Optimasi query laporan rekonsiliasi transaksi harian PRJ-CORE',
        projectCode: 'PRJ-CORE',
        initialRisk: CommitmentRisk.GREEN,
        knownBlockerNote: null,
        isCarryOver: true,
        carryOverDaysCount: 1,
        originCommitmentId: sitiH2.commitments[0].id,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        outcomeReason: 'Uji query masih butuh satu iterasi penyetelan.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Dilanjutkan finalisasi hari berikutnya.',
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 2,
        taskText: 'Sinkronisasi webhook pembayaran staging PRJ-PORTAL',
        projectCode: 'PRJ-PORTAL',
        initialRisk: CommitmentRisk.GREEN,
        outcome: CommitmentOutcome.COMPLETED,
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 3,
        taskText: 'Perbaikan pagination endpoint riwayat tiket',
        projectCode: 'WP-CORE',
        initialRisk: CommitmentRisk.GREEN,
        outcome: CommitmentOutcome.COMPLETED,
        noBeforeEvidenceDeclared: true,
      },
    ],
    additionalWorks: [
      {
        taskText: 'Patch sanitasi input ekspor CSV laporan manajemen',
        reason: AdditionalWorkReason.PRIORITY_CHANGE,
        outcome: CommitmentOutcome.COMPLETED,
        noBeforeEvidenceDeclared: true,
      },
    ],
  });

  await createDailyRecordBypassTrigger({
    userId: siti.id,
    workDateKey: todayKey,
    todayKey,
    department: 'Engineering',
    jobTitle: 'Backend Developer',
    initialDailyStatus: DailyRiskStatus.AMBER,
    finalDailyStatus: DailyRiskStatus.RED,
    morningSubmittedAt: wibDateTime(todayKey, '08:35'),
    eodSubmittedAt: wibDateTime(todayKey, '16:50'),
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Optimasi query laporan rekonsiliasi transaksi harian PRJ-CORE',
        projectCode: 'PRJ-CORE',
        initialRisk: CommitmentRisk.GREEN,
        knownBlockerNote: null,
        supportNeeded: 'Butuh review query plan dari Technical Lead / DBA karena data staging > 500 ribu baris.',
        isCarryOver: true,
        carryOverDaysCount: 2,
        originCommitmentId: sitiH1.commitments[0].id,
        outcome: CommitmentOutcome.NOT_COMPLETED,
        outcomeReason:
          'Query masih timeout saat data transaksi > 500 ribu baris dan indeks baru belum lolos uji beban.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Perlu pendampingan optimasi query bersama Technical Lead.',
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 2,
        taskText: 'Perbaikan format respons API checkout portal klien PRJ-PORTAL',
        projectCode: 'PRJ-PORTAL',
        initialRisk: CommitmentRisk.AMBER,
        knownBlockerNote: 'Respons gateway sempat fluktuatif 502 di pagi hari.',
        outcome: CommitmentOutcome.COMPLETED,
        evidences: [
          {
            stage: EvidenceStage.BEFORE,
            evidenceType: EvidenceType.FILE,
            fileName: 'bukti-before-error-checkout.png',
            mimeType: 'image/png',
            fileData: beforePng,
            caption: 'Kondisi awal API checkout mengembalikan HTTP 502',
          },
          {
            stage: EvidenceStage.AFTER,
            evidenceType: EvidenceType.FILE,
            fileName: 'bukti-after-checkout-berhasil.png',
            mimeType: 'image/png',
            fileData: afterPng,
            caption: 'Kondisi akhir API checkout kembali normal HTTP 200 OK',
          },
        ],
      },
      {
        sequenceNo: 3,
        taskText: 'Audit logging perubahan status dan mode waktu tiket kendala',
        projectCode: 'WP-CORE',
        initialRisk: CommitmentRisk.GREEN,
        outcome: CommitmentOutcome.COMPLETED,
        evidences: [
          {
            stage: EvidenceStage.BEFORE,
            evidenceType: EvidenceType.LINK,
            externalUrl: 'https://docs.dutamedia.co.id/wp-core/audit-log-before',
            caption: 'Spesifikasi awal audit log',
          },
          {
            stage: EvidenceStage.AFTER,
            evidenceType: EvidenceType.LINK,
            externalUrl: 'https://docs.dutamedia.co.id/wp-core/audit-log-verified',
            caption: 'Hasil uji lulus audit log',
          },
        ],
      },
    ],
    additionalWorks: [
      {
        taskText: 'Hotfix validasi zona waktu WIB pada ekspor laporan bulanan',
        reason: AdditionalWorkReason.PRIORITY_CHANGE,
        outcome: CommitmentOutcome.COMPLETED,
        evidences: [
          {
            stage: EvidenceStage.BEFORE,
            evidenceType: EvidenceType.LINK,
            externalUrl: 'https://docs.dutamedia.co.id/wp-core/hotfix-wib-ticket',
          },
          {
            stage: EvidenceStage.AFTER,
            evidenceType: EvidenceType.LINK,
            externalUrl: 'https://docs.dutamedia.co.id/wp-core/hotfix-wib-deployed',
          },
        ],
      },
      {
        taskText: 'Pendampingan analisis query lambat untuk tim QA staging',
        reason: AdditionalWorkReason.NEWLY_ASSIGNED,
        assignedByUserId: headEng.id,
        outcome: CommitmentOutcome.COMPLETED,
        noBeforeEvidenceDeclared: true,
      },
    ],
  });
  console.log('- Menanam rantai Siti Rahma (HIDDEN_RISK_SUSPECTED + Carry-Over Tanpa Blocker + Bukti PNG Before-After).');

  // 9. Tanam Data Bambang Pratama & Arif Budiman (Engineering -> Beban Kerja Tinggi / Padat)
  for (const dayKey of [h2Key, h1Key, todayKey]) {
    const isToday = dayKey === todayKey;
    await createDailyRecordBypassTrigger({
      userId: bambang.id,
      workDateKey: dayKey,
      todayKey,
      department: 'Engineering',
      jobTitle: 'Technical Lead 1',
      initialDailyStatus: isToday ? DailyRiskStatus.AMBER : DailyRiskStatus.GREEN,
      finalDailyStatus: isToday ? null : DailyRiskStatus.GREEN,
      morningSubmittedAt: wibDateTime(dayKey, '08:30'),
      eodSubmittedAt: isToday ? null : wibDateTime(dayKey, '17:25'),
      commitments: [
        {
          sequenceNo: 1,
          taskText: `Code review & supervisi arsitektur layanan pembayaran PRJ-PORTAL (${dayKey})`,
          projectCode: 'PRJ-PORTAL',
          initialRisk: CommitmentRisk.GREEN,
          outcome: isToday ? null : CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
        {
          sequenceNo: 2,
          taskText: `Penanganan eskalasi teknis backend & database PRJ-CORE (${dayKey})`,
          projectCode: 'PRJ-CORE',
          initialRisk: isToday ? CommitmentRisk.AMBER : CommitmentRisk.GREEN,
          knownBlockerNote: isToday ? 'Antrean tiket kritis staging perlu sinkronisasi tim Ops.' : null,
          supportNeeded: isToday ? 'Sinkronisasi jendela maintenance server staging bersama tim Infra.' : null,
          outcome: isToday ? null : CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
        {
          sequenceNo: 3,
          taskText: `Review keamanan autentikasi & performa endpoint laporan (${dayKey})`,
          projectCode: 'WP-CORE',
          initialRisk: CommitmentRisk.GREEN,
          outcome: isToday ? null : CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
      ],
      additionalWorks: [
        {
          taskText: `Triage insiden mendadak integrasi API klien (${dayKey})`,
          reason: AdditionalWorkReason.OPERATIONAL_INCIDENT,
          outcome: isToday ? null : CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
        {
          taskText: `Koordinasi pembagian tugas sprint darurat tim engineering (${dayKey})`,
          reason: AdditionalWorkReason.PRIORITY_CHANGE,
          outcome: isToday ? null : CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
      ],
    });

    await createDailyRecordBypassTrigger({
      userId: headEng.id,
      workDateKey: dayKey,
      todayKey,
      department: 'Engineering',
      jobTitle: 'Head of Engineering',
      initialDailyStatus: DailyRiskStatus.GREEN,
      finalDailyStatus: DailyRiskStatus.GREEN,
      morningSubmittedAt: wibDateTime(dayKey, '08:35'),
      eodSubmittedAt: wibDateTime(dayKey, '17:05'),
      commitments: [
        {
          sequenceNo: 1,
          taskText: `Evaluasi kapasitas & kualitas rilis mingguan Divisi Engineering (${dayKey})`,
          projectCode: 'WP-CORE',
          initialRisk: CommitmentRisk.GREEN,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
        {
          sequenceNo: 2,
          taskText: `Review eskalasi teknis & koordinasi SLA lintas divisi (${dayKey})`,
          projectCode: 'PRJ-PORTAL',
          initialRisk: CommitmentRisk.GREEN,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
        {
          sequenceNo: 3,
          taskText: `Audit progres proyek strategis PRJ-CORE bersama Tech Lead (${dayKey})`,
          projectCode: 'PRJ-CORE',
          initialRisk: CommitmentRisk.GREEN,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
      ],
      additionalWorks: [
        {
          taskText: `Peninjauan darurat bottleneck performa rilis klien (${dayKey})`,
          reason: AdditionalWorkReason.OPERATIONAL_INCIDENT,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
      ],
    });
  }

  // 10. Tanam Data Divisi Delivery (Nadia, Dimas, Bagas, Dharma -> Beban Kerja Normal / Seimbang)
  let nadiaTodayCommitment1Id: string | null = null;
  let nadiaPrevOriginId: string | null = null;
  const nadiaDays = [
    { dayKey: h3Key, coDays: 0 },
    { dayKey: h2Key, coDays: 1 },
    { dayKey: h1Key, coDays: 2 },
    { dayKey: todayKey, coDays: 3 },
  ];
  for (const { dayKey, coDays } of nadiaDays) {
    const isToday = dayKey === todayKey;
    const isCarryOver = coDays > 0 && Boolean(nadiaPrevOriginId);
    const nadiaRec = await createDailyRecordBypassTrigger({
      userId: nadia.id,
      workDateKey: dayKey,
      todayKey,
      department: 'Delivery',
      jobTitle: 'Software Quality Assurance Specialist',
      initialDailyStatus: isToday ? DailyRiskStatus.AMBER : DailyRiskStatus.GREEN,
      finalDailyStatus: DailyRiskStatus.GREEN,
      morningSubmittedAt: wibDateTime(dayKey, '08:45'),
      eodSubmittedAt: wibDateTime(dayKey, '17:00'),
      commitments: [
        {
          sequenceNo: 1,
          taskText: 'Verifikasi skenario uji transaksi UAT PRJ-PORTAL',
          projectCode: 'PRJ-PORTAL',
          linkedBlockerId: isToday ? TEST_IDS.T3_QA_OPEN : undefined,
          initialRisk: isToday ? CommitmentRisk.AMBER : CommitmentRisk.GREEN,
          knownBlockerNote: isToday ? 'Menunggu penyelarasan skenario metode pembayaran pada tiket QA.' : null,
          isCarryOver,
          carryOverDaysCount: isCarryOver ? coDays : 0,
          originCommitmentId: isCarryOver ? nadiaPrevOriginId : null,
          outcome: isToday ? CommitmentOutcome.PARTIALLY_COMPLETED : CommitmentOutcome.PARTIALLY_COMPLETED,
          outcomeReason: isToday
            ? 'Terhubung dengan tiket kendala aktif menunggu konfirmasi skenario.'
            : 'Dilanjutkan untuk penyesuaian cakupan uji transaksi.',
          continuation: ContinuationStatus.CONTINUE,
          continuationReason: 'Menunggu finalisasi daftar skenario UAT.',
          noBeforeEvidenceDeclared: true,
        },
        {
          sequenceNo: 2,
          taskText: `Eksekusi regression test modul autentikasi & profil (${dayKey})`,
          projectCode: 'PRJ-PORTAL',
          initialRisk: CommitmentRisk.GREEN,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
      ],
      additionalWorks:
        dayKey === h1Key
          ? [
              {
                taskText: 'Verifikasi cepat perbaikan tampilan mobile halaman laporan',
                reason: AdditionalWorkReason.NEWLY_ASSIGNED,
                assignedByUserId: dimas.id,
                outcome: CommitmentOutcome.COMPLETED,
                noBeforeEvidenceDeclared: true,
              },
            ]
          : [],
    });
    nadiaPrevOriginId = nadiaRec.commitments[0].id;
    if (isToday) {
      nadiaTodayCommitment1Id = nadiaRec.commitments[0].id;
    }
  }

  for (const dayKey of [h2Key, h1Key, todayKey]) {
    for (const member of [
      { user: dimas, title: 'Project Manager 1' },
      { user: bagas, title: 'Product Manager' },
      { user: headDelivery, title: 'Head of Delivery' },
    ]) {
      await createDailyRecordBypassTrigger({
        userId: member.user.id,
        workDateKey: dayKey,
        todayKey,
        department: 'Delivery',
        jobTitle: member.title,
        initialDailyStatus: DailyRiskStatus.GREEN,
        finalDailyStatus: DailyRiskStatus.GREEN,
        morningSubmittedAt: wibDateTime(dayKey, '08:50'),
        eodSubmittedAt: wibDateTime(dayKey, '17:05'),
        commitments: [
          {
            sequenceNo: 1,
            taskText: `Pemantauan milestone & jadwal rilis PRJ-PORTAL (${dayKey})`,
            projectCode: 'PRJ-PORTAL',
            initialRisk: CommitmentRisk.GREEN,
            outcome: CommitmentOutcome.COMPLETED,
            noBeforeEvidenceDeclared: true,
          },
          {
            sequenceNo: 2,
            taskText: `Koordinasi umpan balik UAT bersama tim klien (${dayKey})`,
            projectCode: 'PRJ-PORTAL',
            initialRisk: CommitmentRisk.GREEN,
            outcome: CommitmentOutcome.COMPLETED,
            noBeforeEvidenceDeclared: true,
          },
        ],
      });
    }
  }

  // 11. Tanam Data Divisi Finance (Ratna, Intan, Nisa -> Beban Kerja Rendah / Longgar)
  for (const dayKey of [h2Key, h1Key, todayKey]) {
    for (const member of [
      { user: ratna, title: 'Finance Lead' },
      { user: intan, title: 'Finance Staff' },
      { user: nisa, title: 'Finance Operations Associate' },
    ]) {
      await createDailyRecordBypassTrigger({
        userId: member.user.id,
        workDateKey: dayKey,
        todayKey,
        department: 'Finance',
        jobTitle: member.title,
        initialDailyStatus: DailyRiskStatus.GREEN,
        finalDailyStatus: DailyRiskStatus.GREEN,
        morningSubmittedAt: wibDateTime(dayKey, '08:55'),
        eodSubmittedAt: wibDateTime(dayKey, '16:45'),
        commitments: [
          {
            sequenceNo: 1,
            taskText: `Rekapitulasi kas harian & verifikasi bukti pengeluaran rutin (${dayKey})`,
            initialRisk: CommitmentRisk.GREEN,
            outcome: CommitmentOutcome.COMPLETED,
            noBeforeEvidenceDeclared: true,
          },
        ],
      });
    }
  }
  console.log('- Menanam rekam kerja multi-hari: Engineering (Padat), Delivery (Normal), Finance (Longgar), Bayu & Eko (Belum Submit).');

  // 12. Tanam 12 Tiket Blocker Komprehensif (Gelombang 1, 2B, & 3)
  const minusMinutes = (mins: number) => new Date(now.getTime() - mins * 60 * 1000);
  const plusMinutes = (mins: number) => new Date(now.getTime() + mins * 60 * 1000);
  const calc = new OperatingHoursCalculator();
  const slaPolicyCfg = {
    operatingHoursStart: '09:00',
    operatingHoursEnd: '17:00',
    operatingDays: [1, 2, 3, 4, 5],
  };

  // T1 — Akar Masalah INFRA (PAUSED menunggu Vendor Midtrans)
  const t1PausedAt = minusMinutes(65);
  const t1ExpectedResume = plusMinutes(120);
  await prisma.blockerTicket.create({
    data: {
      id: TEST_IDS.T1_GATEWAY_PAUSED,
      raisedByUserId: siti.id,
      type: 'INFRA',
      severity: BlockerSeverity.HIGH,
      impact: 'PRODUCTION',
      impacts: ['PRODUCTION', 'TEAM'],
      description:
        '[Server Gateway Staging Error 502] Layanan API gateway staging gagal meneruskan transaksi karena IP server belum terdaftar di sisi vendor pembayaran. (Ekspektasi: Pembukaan akses IP oleh vendor dan uji ulang gateway)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: reza.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.PAUSED,
      raisedAt: minusMinutes(95),
      targetResolutionAt: plusMinutes(145),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
      isPaused: true,
      pausedAt: t1PausedAt,
      pauseCategory: BlockerPauseCategory.EXTERNAL_DEPENDENCY,
      pauseExternalParty: 'Vendor Midtrans',
      pauseReason: 'Menunggu tim teknis Vendor Midtrans memasukkan IP server staging ke daftar izin akses.',
      pauseExpectedResumeAt: t1ExpectedResume,
      pausedByUserId: reza.id,
      previousStatusBeforePause: BlockerStatus.OPEN,
      totalPausedSeconds: 0,
    },
  });
  await prisma.blockerPauseLog.create({
    data: {
      blockerId: TEST_IDS.T1_GATEWAY_PAUSED,
      category: BlockerPauseCategory.EXTERNAL_DEPENDENCY,
      externalPartyName: 'Vendor Midtrans',
      reason: 'Menunggu tim teknis Vendor Midtrans memasukkan IP server staging ke daftar izin akses.',
      evidenceNote: 'Tim internal sementara memakai data simulasi lokal agar pengembangan UI tetap jalan.',
      expectedResumeAt: t1ExpectedResume,
      pausedByUserId: reza.id,
      pausedAt: t1PausedAt,
    },
  });
  await prisma.supportContribution.create({
    data: {
      blockerId: TEST_IDS.T1_GATEWAY_PAUSED,
      supporterUserId: reza.id,
      actionTaken: `${TICKET_PAUSED_ACTION_PREFIX} Menunggu Pihak Eksternal`,
      resultNote: `Pihak Eksternal: Vendor Midtrans\nEstimasi Lanjut: ${formatWibDateTime(t1ExpectedResume)}`,
      createdAt: t1PausedAt,
    },
  });

  // T2 — Tengah TECHNICAL (PAUSED menunggu T1 -> siap Auto-Resume!)
  const t2PausedAt = minusMinutes(50);
  const t2ExpectedResume = plusMinutes(150);
  await prisma.blockerTicket.create({
    data: {
      id: TEST_IDS.T2_API_PAUSED,
      raisedByUserId: siti.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.HIGH,
      impact: 'PROJECT',
      impacts: ['PROJECT', 'MILESTONE'],
      description:
        '[API Pembayaran Staging Gagal Merespons] Endpoint integrasi pembayaran mengembalikan kode 502 setiap kali uji transaksi dijalankan. (Ekspektasi: Verifikasi ulang endpoint setelah gateway staging pulih)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.PAUSED,
      raisedAt: minusMinutes(80),
      acknowledgedAt: minusMinutes(55),
      targetResolutionAt: plusMinutes(160),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
      isPaused: true,
      pausedAt: t2PausedAt,
      pauseCategory: BlockerPauseCategory.DEPENDENCY_WAIT,
      pauseReason: 'Menunggu perbaikan Server Gateway Staging Error 502 selesai oleh tim Infrastruktur.',
      pauseExpectedResumeAt: t2ExpectedResume,
      pausedByUserId: bambang.id,
      previousStatusBeforePause: BlockerStatus.ACKNOWLEDGED,
      totalPausedSeconds: 0,
    },
  });
  await prisma.blockerPauseLog.create({
    data: {
      blockerId: TEST_IDS.T2_API_PAUSED,
      category: BlockerPauseCategory.DEPENDENCY_WAIT,
      reason: 'Menunggu perbaikan Server Gateway Staging Error 502 selesai oleh tim Infrastruktur.',
      evidenceNote: 'Skenario pengujian otomatis API siap dijalankan begitu gateway aktif.',
      expectedResumeAt: t2ExpectedResume,
      pausedByUserId: bambang.id,
      pausedAt: t2PausedAt,
    },
  });
  await prisma.blockerDependency.create({
    data: {
      blockerId: TEST_IDS.T2_API_PAUSED,
      dependsOnBlockerId: TEST_IDS.T1_GATEWAY_PAUSED,
      relationType: BlockerDependencyType.BLOCKS,
      note: 'Endpoint API pembayaran staging baru dapat diuji setelah jalur gateway pulih.',
      createdByUserId: bambang.id,
    },
  });

  // T3 — Terkait QA (OPEN, terhubung ke carry-over Nadia hari ini)
  await prisma.blockerTicket.create({
    data: {
      id: TEST_IDS.T3_QA_OPEN,
      raisedByUserId: nadia.id,
      linkedCommitmentId: nadiaTodayCommitment1Id,
      type: 'REQUIREMENT',
      severity: BlockerSeverity.MEDIUM,
      impact: 'TEAM',
      impacts: ['TEAM', 'PROJECT'],
      description:
        '[Skenario Uji Transaksi QA Portal Pembayaran] Tim QA memerlukan konfirmasi daftar skenario pengujian metode pembayaran klien agar validasi UAT seragam. (Ekspektasi: Penyelarasan daftar skenario uji)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.OPEN,
      raisedAt: minusMinutes(40),
      targetResolutionAt: calc.calculateTargetTime(minusMinutes(40), 480, SlaClockMode.BUSINESS_HOURS, holidaySet, slaPolicyCfg),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });

  // T4 — Bantuan Lintas Divisi #1 (Reza Ops -> Siti Eng, INFRA RESOLVED)
  await prisma.blockerTicket.create({
    data: {
      id: TEST_IDS.T4_INFRA_RESOLVED,
      raisedByUserId: siti.id,
      type: 'INFRA',
      severity: BlockerSeverity.HIGH,
      impact: 'PROJECT',
      impacts: ['PROJECT', 'TEAM'],
      description:
        '[Pipeline Deploy Server Staging Terhenti] Proses deploy otomatis terhenti akibat kapasitas disk kontainer penuh. (Ekspektasi: Pembersihan ruang disk dan restart runner)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: reza.id,
      projectCodeReference: 'PRJ-CORE',
      status: BlockerStatus.RESOLVED,
      raisedAt: minusMinutes(26 * 60),
      acknowledgedAt: minusMinutes(25 * 60),
      resolvedAt: minusMinutes(22 * 60),
      targetResolutionAt: minusMinutes(20 * 60),
      resolutionNote: 'Ruang disk staging dibersihkan 18 GB dan runner deploy kembali normal.',
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });
  await prisma.supportContribution.create({
    data: {
      blockerId: TEST_IDS.T4_INFRA_RESOLVED,
      supporterUserId: reza.id,
      actionTaken: 'Membersihkan volume log Docker lama dan menambah kuota penyimpanan runner CI/CD staging',
      resultNote: 'Pipeline deploy kembali berjalan lancar dalam 3 menit dengan ruang kosong 45%.',
      createdAt: minusMinutes(22 * 60),
    },
  });

  // T5 — Bantuan Lintas Divisi #2 (Bambang Eng -> Nadia Delivery, TECHNICAL CLOSED)
  await prisma.blockerTicket.create({
    data: {
      id: TEST_IDS.T5_DELIVERY_CLOSED,
      raisedByUserId: nadia.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.MEDIUM,
      impact: 'MILESTONE',
      impacts: ['MILESTONE', 'TEAM'],
      description:
        '[Skrip Data Dummy UAT Gagal Muat Akun Klien] Data akun uji tidak muncul di lingkungan QA setelah pembaruan skema. (Ekspektasi: Penyesuaian skrip reset data UAT)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.CLOSED,
      raisedAt: minusMinutes(30 * 60),
      acknowledgedAt: minusMinutes(29 * 60),
      resolvedAt: minusMinutes(26 * 60),
      closedAt: minusMinutes(25 * 60),
      targetResolutionAt: minusMinutes(20 * 60),
      resolutionNote: 'Skrip generator akun UAT sudah diperbarui sesuai skema kolom terbaru.',
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });
  await prisma.supportContribution.create({
    data: {
      blockerId: TEST_IDS.T5_DELIVERY_CLOSED,
      supporterUserId: bambang.id,
      actionTaken: 'Memperbarui relasi seed akun uji UAT dan menjalankan sinkronisasi lingkungan QA bersama tim Delivery',
      resultNote: 'Seluruh 12 skenario akun UAT berhasil termuat dan tim QA langsung melanjutkan pengujian.',
      createdAt: minusMinutes(26 * 60),
    },
  });

  // T6 — Bantuan Lintas Divisi #3 (Gilang Ops -> Bayu Commercial, HOSTING_DOMAIN IN_PROGRESS -> Membantu Sebagian)
  await prisma.blockerTicket.create({
    data: {
      id: TEST_IDS.T6_HOSTING_OPEN,
      raisedByUserId: bayu.id,
      type: 'HOSTING_DOMAIN',
      severity: BlockerSeverity.HIGH,
      impact: 'CLIENT',
      impacts: ['CLIENT', 'MILESTONE'],
      description:
        '[Sertifikat SSL Subdomain Demo Calon Klien Akan Habis] Tautan demo proposal untuk presentasi klien memunculkan peringatan keamanan browser. (Ekspektasi: Pembaruan sertifikat SSL subdomain demo)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: gilang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.IN_PROGRESS,
      raisedAt: minusMinutes(180),
      acknowledgedAt: minusMinutes(150),
      targetResolutionAt: calc.calculateTargetTime(minusMinutes(180), 240, SlaClockMode.BUSINESS_HOURS, holidaySet, slaPolicyCfg),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });
  await prisma.supportContribution.create({
    data: {
      blockerId: TEST_IDS.T6_HOSTING_OPEN,
      supporterUserId: gilang.id,
      actionTaken: 'Menerbitkan sertifikat SSL pengganti di Cloudflare dan memulai propagasi DNS subdomain demo',
      resultNote: 'Sertifikat aktif di server utama, tinggal menunggu verifikasi propagasi penuh di jaringan klien.',
      createdAt: minusMinutes(90),
    },
  });

  // T7 — Bantuan Sesama Divisi (Bambang Eng -> Aditya Eng, TECHNICAL RESOLVED)
  await prisma.blockerTicket.create({
    data: {
      id: TEST_IDS.T7_TECH_PEER,
      raisedByUserId: aditya.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.MEDIUM,
      impact: 'TASK',
      impacts: ['TASK', 'TEAM'],
      description:
        '[Optimasi Memori Ekspor Laporan Excel] Proses unduh laporan berhenti saat baris melebihi sepuluh ribu. (Ekspektasi: Arahan pola streaming ekspor)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.RESOLVED,
      raisedAt: minusMinutes(20 * 60),
      acknowledgedAt: minusMinutes(19 * 60),
      resolvedAt: minusMinutes(17 * 60),
      targetResolutionAt: minusMinutes(12 * 60),
      resolutionNote: 'Konversi ekspor menjadi mode streaming per 1.000 baris berhasil menurunkan memori di bawah 150 MB.',
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });
  await prisma.supportContribution.create({
    data: {
      blockerId: TEST_IDS.T7_TECH_PEER,
      supporterUserId: bambang.id,
      actionTaken: 'Membantu refactoring mekanisme ekspor Excel ke mode streaming bertahap per seribu baris',
      resultNote: 'Uji coba 20.000 baris selesai dalam 4 detik tanpa kendala memori.',
      createdAt: minusMinutes(17 * 60),
    },
  });

  // T8 — Gelombang 3: Eskalasi Otomatis Lv. 1 + Lewat SLA + Log Sistem [SLA_MODE_CHANGED] (uji anti-bocor!)
  await prisma.blockerTicket.create({
    data: {
      id: TEST_IDS.T8_ESCALATED_L1,
      raisedByUserId: siti.id,
      type: 'INFRA',
      severity: BlockerSeverity.HIGH,
      impact: 'TEAM',
      impacts: ['TEAM', 'PROJECT'],
      description:
        '[Sinkronisasi Replika Database Staging Tertunda] Replika database baca staging tertinggal 4 jam sehingga hasil pengujian tim backend tidak akurat. (Ekspektasi: Resinkronisasi replika staging)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: reza.id,
      projectCodeReference: 'PRJ-CORE',
      status: BlockerStatus.OPEN,
      raisedAt: minusMinutes(7 * 60),
      targetResolutionAt: minusMinutes(2 * 60),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
      slaClockModeNote: 'Disesuaikan ke Mode Jam Kerja karena merupakan lingkungan staging non-produksi.',
      autoEscalationLevel: 1,
      lastEscalatedAt: minusMinutes(35),
    },
  });
  await prisma.supportContribution.create({
    data: {
      blockerId: TEST_IDS.T8_ESCALATED_L1,
      supporterUserId: headOps.id,
      actionTaken: `${SLA_MODE_CHANGED_ACTION_PREFIX} Diubah ke Jam Kerja Kantor`,
      resultNote: 'Alasan: Disesuaikan ke Mode Jam Kerja karena merupakan lingkungan staging non-produksi.',
      createdAt: minusMinutes(200),
    },
  });

  // Notifikasi eskalasi awal agar Head Ops & Head Eng bisa langsung cek /notifications
  await prisma.notification.createMany({
    data: [
      {
        recipientUserId: headOps.id,
        triggerType: 'BLOCKER_SLA_AUTO_ESCALATED',
        channel: NotificationChannel.IN_APP_CENTER,
        title: 'Eskalasi Otomatis Level 1: Sinkronisasi Replika Database Staging Tertunda',
        message:
          'Tiket kendala telah melewati ambang batas respons jam kerja dan otomatis dieskalasikan ke Level 1 untuk tindak lanjut segera.',
        actionUrl: `/blockers?ticketId=${TEST_IDS.T8_ESCALATED_L1}`,
        relatedEntityType: 'BlockerTicket',
        relatedEntityId: TEST_IDS.T8_ESCALATED_L1,
        status: NotificationStatus.SENT,
        sentAt: minusMinutes(35),
      },
      {
        recipientUserId: headEng.id,
        triggerType: 'BLOCKER_SLA_AUTO_ESCALATED',
        channel: NotificationChannel.IN_APP_CENTER,
        title: 'Eskalasi Otomatis Level 1: Sinkronisasi Replika Database Staging Tertunda',
        message:
          'Kendala pelapor Siti Rahma (Divisi Engineering) pada kategori Server & Rilis Sistem telah naik ke Eskalasi Otomatis Level 1.',
        actionUrl: `/blockers?ticketId=${TEST_IDS.T8_ESCALATED_L1}`,
        relatedEntityType: 'BlockerTicket',
        relatedEntityId: TEST_IDS.T8_ESCALATED_L1,
        status: NotificationStatus.SENT,
        sentAt: minusMinutes(35),
      },
    ],
  });

  // T9 — Gelombang 3: Acknowledge-and-Stall DARURAT 24/7 (siap tereskalasi otomatis oleh worker ke Lv. 2!)
  await prisma.blockerTicket.create({
    data: {
      id: TEST_IDS.T9_STALLED_247,
      raisedByUserId: siti.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.CRITICAL,
      impact: 'PRODUCTION',
      impacts: ['PRODUCTION', 'CLIENT'],
      description:
        '[Layanan Callback Pembayaran Produksi Timeout] Notifikasi status lunas pelanggan pada aplikasi live terlambat masuk dan gagal verifikasi. (Ekspektasi: Penanganan darurat jalur antrean callback produksi)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.ACKNOWLEDGED,
      raisedAt: minusMinutes(150),
      acknowledgedAt: minusMinutes(125),
      targetResolutionAt: minusMinutes(30),
      slaClockMode: SlaClockMode.EMERGENCY_24_7,
      autoEscalationLevel: 0,
    },
  });

  // T10 & T11 — Kategori Berulang di Luar Engineering (CLIENT di Commercial -> Uji RBAC Head Eng vs Direktur!)
  await prisma.blockerTicket.create({
    data: {
      id: TEST_IDS.T10_CLIENT_OPEN_26H,
      raisedByUserId: bayu.id,
      type: 'CLIENT',
      severity: BlockerSeverity.HIGH,
      impact: 'CLIENT',
      impacts: ['CLIENT', 'FINANCIAL'],
      description:
        '[Calon Klien Belum Kirim Revisi Dokumen Ruang Lingkup] Finalisasi penawaran kontrak tertahan lebih dari satu hari kerja. (Ekspektasi: Eskalasi tindak lanjut langsung ke pengambil keputusan klien)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: headSales.id,
      status: BlockerStatus.OPEN,
      raisedAt: minusMinutes(26 * 60),
      targetResolutionAt: minusMinutes(3 * 60),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });

  await prisma.blockerTicket.create({
    data: {
      id: TEST_IDS.T11_CLIENT_RESOLVED,
      raisedByUserId: bayu.id,
      type: 'CLIENT',
      severity: BlockerSeverity.MEDIUM,
      impact: 'MILESTONE',
      impacts: ['MILESTONE'],
      description:
        '[Penjadwalan Ulang Demo Proposal Klien Enterprise] Klien meminta perubahan jadwal presentasi teknis pekan ini. (Ekspektasi: Penetapan jadwal baru bersama presales)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: headSales.id,
      status: BlockerStatus.RESOLVED,
      raisedAt: minusMinutes(30 * 60),
      acknowledgedAt: minusMinutes(29 * 60),
      resolvedAt: minusMinutes(24 * 60),
      targetResolutionAt: minusMinutes(20 * 60),
      resolutionNote: 'Jadwal demo disepakati ulang dan undangan kalender telah dikirim.',
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });

  // T12 — Gelombang 3: Kontras Kritis Mode Jam Kerja (siap uji tombol "Ubah Mode Waktu"!)
  const t12RaisedAt = minusMinutes(20);
  const t12TargetAt = calc.calculateTargetTime(
    t12RaisedAt,
    120,
    SlaClockMode.BUSINESS_HOURS,
    holidaySet,
    slaPolicyCfg,
  );
  await prisma.blockerTicket.create({
    data: {
      id: TEST_IDS.T12_CRIT_BUSINESS,
      raisedByUserId: siti.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.CRITICAL,
      impact: 'MILESTONE',
      impacts: ['MILESTONE', 'PROJECT'],
      description:
        '[Validasi Skema Laporan Tutup Buku Bulanan Gagal] Modul penarikan laporan bulanan internal gagal validasi menjelang batas pelaporan manajemen. (Ekspektasi: Perbaikan validasi pada jam kerja operasional)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-CORE',
      status: BlockerStatus.OPEN,
      raisedAt: t12RaisedAt,
      targetResolutionAt: t12TargetAt,
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });

  const totalTicketsInDb = await prisma.blockerTicket.count();
  const totalHolidaysInDb = await prisma.companyHoliday.count();
  const activeLeavesToday = await prisma.leaveRequest.count({
    where: {
      status: LeaveStatus.APPROVED,
      startDate: { lte: todayDate },
      endDate: { gte: todayDate },
    },
  });

  console.log('- Menanam 12 tiket Blocker komprehensif (Dependensi, Bantuan Lintas Tim, Kategori Berulang, Mode Jam Kerja vs Darurat 24/7, Eskalasi Lv. 1, & Acknowledge-and-Stall 24/7).');
  console.log(`  · Target T12 (Kritis Jam Kerja): ${formatWibDateTime(t12TargetAt)}`);
  console.log(`  · Target T9  (Kritis Darurat 24/7 - Lewat SLA): ${formatWibDateTime(minusMinutes(30))}`);
  console.log(`- Ringkasan DB: ${totalTicketsInDb} total tiket blocker, ${totalHolidaysInDb} hari libur kantor, ${activeLeavesToday} cuti disetujui aktif hari ini.`);
  console.log('');
  console.log('✅ Seluruh data seed Pengujian Mandiri Gelombang 1–3 berhasil disiapkan!');
}

main()
  .catch((err) => {
    console.error('❌ Gagal menjalankan seeder Pengujian Mandiri Gelombang 1–3:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
