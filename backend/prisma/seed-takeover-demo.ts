import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';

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
  ManagerNoteType,
  NoteVisibility,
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
 * WorkPulse Unified Takeover Presentation Seeder (`npm run seed:takeover`)
 *
 * Menyiapkan kondisi basis data 100% bersih, idempoten, dan logis secara bisnis untuk
 * Rapat Presentasi Gabungan (Presentasi 1 + Presentasi 2 + Revisi Gelombang 1, 2A, 2B, & 3)
 * serta Serah Terima Proyek (Take Over):
 * 1. Menjalankan baseline `seed.ts` lebih dulu untuk memulihkan 25 akun resmi, struktur organisasi,
 *    kebijakan standar (09:00/09:30 & 17:00/21:00, jam operasional 09:00-17:00 WIB), 16 hari libur,
 *    kewenangan proyek, dan penanggung jawab kategori resmi (DEC-017), sekaligus menghapus akun
 *    latihan tambahan (mis. budi.santoso@dutamedia.com).
 * 2. Memulihkan urutan 5 kelompok master kategori & dampak kendala dan menghapus sisa kategori/dampak
 *    maupun hari libur uji sementara.
 * 3. Mengatur Cuti Resmi secara logis:
 *    - Gilang Ramadhan (Specialist IT, Karyawan Tetap, PIC Hosting & Domain) = Cuti Tahunan APPROVED hari ini
 *      (membuktikan spanduk bebas check-in, pengecualian Belum Submit, & aturan cuti vertikal DEC-014 naik ke Gunawan).
 *    - Raka Pratama (Frontend Developer Magang) = Izin Resmi Kampus (PERMIT) pada H+5, hari ini kosong siap demo 0 Komitmen.
 *    - Intan Permata (Finance Staff) = hari ini kosong siap demo Cuti Sakit, Dispensasi Dinas Luar, & Pengecualian Permanen.
 * 4. Menanam riwayat kerja multi-hari yang selaras 100% dengan jabatan & gambar bukti Before-After nyata:
 *    - Aditya Nugroho (Jendela 4): H-3, H-2, H-1 siap Copy-Forward (Carry-Over Hari ke-1 & Berulang Hari ke-3) +
 *      Prioritas Kemarin Sore; Hari Ini DIKOSONGKAN agar siklus pagi-siang-sore & koreksi siap didemokan LIVE.
 *    - Siti Rahma: H-2 & H-1 GREEN tanpa kendala -> Hari Ini Belum Selesai / RED (memicu Indikasi Risiko Disembunyikan &
 *      Carry-Over Tanpa Blocker) + bukti PNG Before-After endpoint ringkasan pembayaran (HTTP 500 -> HTTP 200 OK).
 *    - Beban Kerja Tim: Engineering = Tinggi/Padat, Delivery = Normal/Seimbang (Nadia Carry-Over tertahan Blocker sah),
 *      Finance = Rendah/Longgar, Bayu & Eko = Belum Submit.
 * 5. Menanam 15 tiket Blocker yang 100% selaras antara judul, kategori, dampak, tingkat keparahan, mode jam kerja,
 *    dan penanggung jawab (tanpa awalan [UJI-...] atau ketidaksesuaian staging vs produksi).
 */

const TAKEOVER_IDS = {
  TK01_SANDBOX_INFRA_PAUSED: 'd2600001-0000-4000-a000-000000000001',
  TK02_BACKEND_TECH_PAUSED: 'd2600002-0000-4000-a000-000000000002',
  TK03_QA_CROSS_OPEN: 'd2600003-0000-4000-a000-000000000003',
  TK04_INTERNAL_PAUSE_OVERDUE: 'd2600004-0000-4000-a000-000000000004',
  TK05_ASSIST_READY_ADITYA: 'd2600005-0000-4000-a000-000000000005',
  TK05B_MITIGATION_READY: 'd2600015-0000-4000-a000-000000000015',
  TK06_EDIT_CROSS_ADITYA: 'd2600006-0000-4000-a000-000000000006',
  TK07_DELETE_DEVICE_ADITYA: 'd2600007-0000-4000-a000-000000000007',
  TK08_ESCALATED_L1_INFRA: 'd2600008-0000-4000-a000-000000000008',
  TK09_STALLED_247_PROD: 'd2600009-0000-4000-a000-000000000009',
  TK10_CRIT_BUSINESS_HOURS: 'd2600010-0000-4000-a000-000000000010',
  TK11_HELP_OPS_TO_ENG: 'd2600011-0000-4000-a000-000000000011',
  TK12_HELP_OPS_TO_SALES: 'd2600012-0000-4000-a000-000000000012',
  TK13_CLIENT_RECURRING_OPEN: 'd2600013-0000-4000-a000-000000000013',
  TK14_CLIENT_RECURRING_RESOLVED: 'd2600014-0000-4000-a000-000000000014',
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
  while (result.length < count && safety < 45) {
    safety += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    const dow = cursor.getUTCDay();
    const key = cursor.toISOString().slice(0, 10);
    if (dow !== 0 && dow !== 6 && !holidaySet.has(key)) {
      result.push(key);
    }
  }
  return result;
}

function getNextWorkdays(todayKey: string, count: number, holidaySet: Set<string>): string[] {
  const result: string[] = [];
  const cursor = dateKeyToUtcMidnight(todayKey);
  let safety = 0;
  while (result.length < count && safety < 45) {
    safety += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const dow = cursor.getUTCDay();
    const key = cursor.toISOString().slice(0, 10);
    if (dow !== 0 && dow !== 6 && !holidaySet.has(key)) {
      result.push(key);
    }
  }
  return result;
}

function loadTakeoverAssetPng(fileName: string): Uint8Array<ArrayBuffer> {
  const assetPath = path.resolve(__dirname, '../../Panduan-Serah-Terima/assets', fileName);
  if (fs.existsSync(assetPath)) {
    const raw = fs.readFileSync(assetPath);
    const ab = new ArrayBuffer(raw.byteLength);
    new Uint8Array(ab).set(raw);
    return new Uint8Array(ab);
  }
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
    throw new Error(`Akun wajib "${email}" tidak ditemukan setelah baseline seed.`);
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

async function clearAllDailyRecordsAndEvidence() {
  await prisma.blockerTicket.updateMany({
    where: { linkedCommitmentId: { not: null } },
    data: { linkedCommitmentId: null },
  });
  await prisma.correctionRequest.deleteMany({});
  await prisma.workEvidence.deleteMany({});
  await prisma.additionalWork.deleteMany({});
  await prisma.commitment.updateMany({
    data: {
      originCommitmentId: null,
      isCarryOver: false,
      carryOverDaysCount: 0,
    },
  });
  await prisma.commitment.deleteMany({});
  await prisma.dailyAccountabilityRecord.deleteMany({});
}

let futureCounter = 1;

async function createDailyRecordBypassTrigger(params: {
  userId: string;
  workDateKey: string;
  todayKey: string;
  department: string;
  jobTitle: string;
  managerName?: string;
  tomorrowPriority?: string;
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

  let insertDate = targetDate;
  if (isPastDate) {
    const dayOffset = futureCounter++;
    const future = new Date('2099-03-01T00:00:00.000Z');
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
        ...(params.managerName ? { managerName: params.managerName } : {}),
        ...(params.tomorrowPriority ? { tomorrowPriority: params.tomorrowPriority } : {}),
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

    for (const ev of c.evidences || []) {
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

    for (const ev of aw.evidences || []) {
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

  return { record, commitments: createdCommitments };
}

async function main() {
  console.log('========================================================================');
  console.log('🚀 [1/5] Menjalankan Baseline Seed Organisasi & Kebijakan (seed.ts)...');
  console.log('========================================================================');

  const backendRoot = path.resolve(__dirname, '..');
  execSync('npx ts-node prisma/seed.ts', {
    cwd: backendRoot,
    stdio: 'inherit',
    env: process.env,
  });

  const now = new Date();
  const todayKey = toWibDateKey(now);
  const todayDate = dateKeyToUtcMidnight(todayKey);

  console.log('');
  console.log('========================================================================');
  console.log(`🎯 [2/5] Menyiapkan Data Serah Terima Terpadu (Tanggal WIB: ${todayKey})`);
  console.log('========================================================================');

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
    taufik,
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
    requireUser('it.support@dutamedia.com'),
    requireUser('head.sales@dutamedia.com'),
    requireUser('sales.bd@dutamedia.com'),
    requireUser('finance@dutamedia.com'),
    requireUser('staff.finance@dutamedia.com'),
    requireUser('intern.finance@dutamedia.com'),
    requireUser('ga@dutamedia.com'),
  ]);

  // Pulihkan urutan baku 5 kelompok Master Kategori & bersihkan seluruh kategori/dampak tambahan non-bawaan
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
  await prisma.blockerCategory.deleteMany({ where: { isSystemDefault: false } });
  await prisma.blockerImpactConfig.deleteMany({ where: { isSystemDefault: false } });

  // Bersihkan hari libur uji sementara di luar 16 hari libur resmi
  await prisma.companyHoliday.deleteMany({
    where: {
      OR: [
        { holidayDate: dateKeyToUtcMidnight('2026-12-26') },
        { holidayDate: dateKeyToUtcMidnight('2026-12-28') },
        { holidayName: { contains: 'Uji', mode: 'insensitive' } },
        { holidayName: { contains: 'Smoke', mode: 'insensitive' } },
        { holidayName: { contains: 'Cuti Bersama Akhir Tahun', mode: 'insensitive' } },
      ],
    },
  });

  // Pastikan kebijakan BLOCKER_SLA memiliki jam kerja operasional 09:00-17:00 WIB & autoEmergencyImpacts PRODUCTION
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

  // Perbarui teks catatan coaching rahasia Aditya agar memakai istilah YELLOW terbaru (bukan AMBER)
  await prisma.managerNote.updateMany({
    where: {
      subjectUserId: aditya.id,
      visibility: NoteVisibility.CONFIDENTIAL_MANAGER_ONLY,
    },
    data: {
      content:
        '[Rahasia Manajemen] Perlu pendampingan tambahan estimasi beban kerja ketika mengerjakan 2 modul paralel agar risiko YELLOW bisa ditekan.',
    },
  });

  const holidaysRows = await prisma.companyHoliday.findMany({ select: { holidayDate: true } });
  const holidaySet = new Set(holidaysRows.map((h) => h.holidayDate.toISOString().slice(0, 10)));
  const [h1Key, h2Key, h3Key, h4Key] = getPreviousWorkdays(todayKey, 4, holidaySet);
  const [next1Key, next2Key, next3Key, next4Key] = getNextWorkdays(todayKey, 4, holidaySet);

  // Rapikan jadwal Cuti Resmi agar 100% jatuh pada hari kerja efektif & selaras aturan sistem:
  // - Gilang Ramadhan (Specialist IT, Karyawan Tetap) = Cuti Tahunan APPROVED hari ini s.d. hari kerja berikutnya
  // - Raka Pratama (Magang Engineering) = Izin Resmi Kampus (PERMIT) pada hari kerja ke-4 ke depan (hari ini aktif untuk demo 0 Komitmen)
  // - Siti Rahma = Cuti Tahunan terjadwal pekan depan (tidak aktif hari ini)
  await prisma.leaveRequest.deleteMany({});
  await prisma.leaveRequest.createMany({
    data: [
      {
        userId: gilang.id,
        startDate: todayDate,
        endDate: dateKeyToUtcMidnight(next1Key),
        leaveType: 'ANNUAL',
        reason: 'Cuti tahunan terjadwal keperluan keluarga luar kota (disetujui Head Ops & Infra)',
        status: LeaveStatus.APPROVED,
        reviewedByUserId: headOps.id,
        reviewedAt: now,
        reviewNote: 'Disetujui. Seluruh kendala Hosting & Domain selama cuti dialihkan otomatis ke Head Ops & Infra.',
      },
      {
        userId: raka.id,
        startDate: dateKeyToUtcMidnight(next4Key),
        endDate: dateKeyToUtcMidnight(next4Key),
        leaveType: 'PERMIT',
        reason: 'Menghadiri seminar kemajuan magang wajib di kampus (surat pengantar fakultas terlampir)',
        status: LeaveStatus.APPROVED,
        reviewedByUserId: hrga.id,
        reviewedAt: now,
        reviewNote: 'Dicatat resmi sebagai izin akademik anak magang.',
      },
      {
        userId: siti.id,
        startDate: dateKeyToUtcMidnight(next2Key),
        endDate: dateKeyToUtcMidnight(next3Key),
        leaveType: 'ANNUAL',
        reason: 'Cuti tahunan keluarga terjadwal pekan depan',
        status: LeaveStatus.APPROVED,
        reviewedByUserId: hrga.id,
        reviewedAt: now,
        reviewNote: 'Dicatat resmi sesuai persetujuan Head of Engineering.',
      },
    ],
  });

  // Pastikan Dispensasi contoh Bayu Santoso jatuh pada hari kerja mendatang (H+2 s.d. H+3) sehingga hari ini Bayu tetap tampil di Belum Submit
  await prisma.boundedExemption.deleteMany({});
  await prisma.boundedExemption.create({
    data: {
      userId: bayu.id,
      startDate: dateKeyToUtcMidnight(next2Key),
      endDate: dateKeyToUtcMidnight(next3Key),
      exemptionCategory: 'Dinas Luar',
      officialReferenceNumber: 'ST/HRGA/2026/XII/104',
      reason: 'Kunjungan presentasi akhir proposal sistem terpadu di kantor klien korporasi Surabaya',
      createdByUserId: hrga.id,
    },
  });

  console.log(`- Kalender kerja sinkron: H-3=${h3Key}, H-2=${h2Key}, H-1=${h1Key}, Hari Ini=${todayKey}`);
  console.log('📋 [3/5] Menanam Riwayat Laporan Harian Multi-Divisi & Bukti Before-After...');

  // Bersihkan seluruh record harian & tiket contoh lama dari seed.ts sebelum menanam dataset terpadu
  await clearAllDailyRecordsAndEvidence();
  await prisma.notification.deleteMany({ where: { relatedEntityType: 'BlockerTicket' } });
  await prisma.blockerTicket.deleteMany({});

  const sitiBeforePng = loadTakeoverAssetPng('siti-sebelum-api-500.png');
  const sitiAfterPng = loadTakeoverAssetPng('siti-sesudah-api-200.png');

  // A. ADITYA NUGROHO (Jendela 4 — H-3, H-2, H-1 siap Copy-Forward; HARI INI KOSONG untuk demo LIVE!)
  const adityaH3 = await createDailyRecordBypassTrigger({
    userId: aditya.id,
    workDateKey: h3Key,
    todayKey,
    department: 'Engineering',
    jobTitle: 'Frontend Developer',
    managerName: 'Arif Budiman',
    initialDailyStatus: DailyRiskStatus.GREEN,
    finalDailyStatus: DailyRiskStatus.GREEN,
    morningSubmittedAt: wibDateTime(h3Key, '08:40'),
    eodSubmittedAt: wibDateTime(h3Key, '17:05'),
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Perbaikan format tampilan nominal ribuan dan ringkasan pajak pada halaman ekspor tagihan klien PRJ-PORTAL',
        projectCode: 'PRJ-PORTAL',
        initialRisk: CommitmentRisk.GREEN,
        isCarryOver: false,
        carryOverDaysCount: 0,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        outcomeReason: 'Kerangka tabel pratinjau ekspor tagihan selesai dibangun.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Dilanjutkan besok untuk penyelarasan rumus PPN 11% dan pemisah titik ribuan.',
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
    managerName: 'Arif Budiman',
    initialDailyStatus: DailyRiskStatus.GREEN,
    finalDailyStatus: DailyRiskStatus.AMBER,
    morningSubmittedAt: wibDateTime(h2Key, '08:44'),
    eodSubmittedAt: wibDateTime(h2Key, '17:12'),
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Perbaikan format tampilan nominal ribuan dan ringkasan pajak pada halaman ekspor tagihan klien PRJ-PORTAL',
        projectCode: 'PRJ-PORTAL',
        initialRisk: CommitmentRisk.GREEN,
        isCarryOver: true,
        carryOverDaysCount: 1,
        originCommitmentId: adityaH3.commitments[0].id,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        outcomeReason: 'Pemanggilan endpoint tagihan sudah jalan, tetapi nilai desimal pajak masih memicu NaN.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Dilanjutkan besok untuk perbaikan fungsi format Rupiah dan PPN 11%.',
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 2,
        taskText: 'Perapihan jarak antar kartu ringkasan pada tampilan layar tablet PRJ-PORTAL',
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
    managerName: 'Arif Budiman',
    tomorrowPriority:
      'Tuntaskan format titik ribuan Rupiah & hitungan PPN 11% di ekspor tagihan PRJ-PORTAL serta rapikan tabel katalog layar ponsel',
    initialDailyStatus: DailyRiskStatus.AMBER,
    finalDailyStatus: DailyRiskStatus.AMBER,
    morningSubmittedAt: wibDateTime(h1Key, '08:48'),
    eodSubmittedAt: wibDateTime(h1Key, '17:18'),
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Merapikan komponen tabel responsif halaman katalog layanan PRJ-PORTAL',
        projectCode: 'PRJ-PORTAL',
        initialRisk: CommitmentRisk.GREEN,
        isCarryOver: false,
        carryOverDaysCount: 0,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        outcomeReason: 'Tampilan layar desktop selesai, tersisa perapihan lebar kolom pada layar ponsel 390px.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Dilanjutkan besok untuk pengujian responsif layar ponsel.',
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 2,
        taskText: 'Perbaikan format tampilan nominal ribuan dan ringkasan pajak pada halaman ekspor tagihan klien PRJ-PORTAL',
        projectCode: 'PRJ-PORTAL',
        initialRisk: CommitmentRisk.AMBER,
        knownBlockerNote: 'Masih ditemukan tampilan Rp NaN pada kolom PPN 11% saat pratinjau ekspor dibuka.',
        isCarryOver: true,
        carryOverDaysCount: 2,
        originCommitmentId: adityaH2.commitments[0].id,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        outcomeReason: 'Filter periode tagihan sudah berjalan, tinggal merapikan pemisah titik ribuan dan PPN 11%.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Diselesaikan penuh besok beserta verifikasi unduh CSV UTF-8 bersama QA.',
        noBeforeEvidenceDeclared: true,
      },
    ],
  });

  // B. RAKA PRATAMA (Magang Engineering — H-2 & H-1 terisi; HARI INI KOSONG siap demo 0 Komitmen LIVE!)
  for (const dayKey of [h2Key, h1Key]) {
    await createDailyRecordBypassTrigger({
      userId: raka.id,
      workDateKey: dayKey,
      todayKey,
      department: 'Engineering',
      jobTitle: 'Frontend Developer',
      managerName: 'Arif Budiman',
      initialDailyStatus: DailyRiskStatus.GREEN,
      finalDailyStatus: DailyRiskStatus.GREEN,
      morningSubmittedAt: wibDateTime(dayKey, '08:50'),
      eodSubmittedAt: wibDateTime(dayKey, '16:55'),
      commitments: [
        {
          sequenceNo: 1,
          taskText: `Penyesuaian ikon dan label bantu pada komponen formulir internal WP-CORE (${dayKey})`,
          projectCode: 'WP-CORE',
          initialRisk: CommitmentRisk.GREEN,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
      ],
    });
  }

  // C-0. SITI RAHMA H-4 & H-3 (tugas selesai normal agar rata-rata 5 hari kerja Pekan Ini tetap Tinggi / Padat tanpa mengubah rantai H-2 -> Hari Ini)
  for (const earlyDayKey of [h4Key, h3Key]) {
    await createDailyRecordBypassTrigger({
      userId: siti.id,
      workDateKey: earlyDayKey,
      todayKey,
      department: 'Engineering',
      jobTitle: 'Backend Developer',
      managerName: 'Arif Budiman',
      initialDailyStatus: DailyRiskStatus.GREEN,
      finalDailyStatus: DailyRiskStatus.GREEN,
      morningSubmittedAt: wibDateTime(earlyDayKey, '08:36'),
      eodSubmittedAt: wibDateTime(earlyDayKey, '17:10'),
      commitments: [
        {
          sequenceNo: 1,
          taskText: `Penyusunan endpoint sinkronisasi faktur berkala PRJ-PORTAL (${earlyDayKey})`,
          projectCode: 'PRJ-PORTAL',
          initialRisk: CommitmentRisk.GREEN,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
        {
          sequenceNo: 2,
          taskText: `Validasi skema transaksi masuk pada layanan inti PRJ-CORE (${earlyDayKey})`,
          projectCode: 'PRJ-CORE',
          initialRisk: CommitmentRisk.GREEN,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
        {
          sequenceNo: 3,
          taskText: `Pemeliharaan pengujian integrasi otomatis backend WP-CORE (${earlyDayKey})`,
          projectCode: 'WP-CORE',
          initialRisk: CommitmentRisk.GREEN,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
      ],
      additionalWorks: [
        {
          taskText: `Penanganan cepat perbaikan data referensi uji staging (${earlyDayKey})`,
          reason: AdditionalWorkReason.OPERATIONAL_INCIDENT,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
      ],
    });
  }

  // C. SITI RAHMA (Backend Developer — Indikasi Risiko Disembunyikan + Carry-Over Tanpa Blocker + Bukti PNG Nyata)
  const sitiH2 = await createDailyRecordBypassTrigger({
    userId: siti.id,
    workDateKey: h2Key,
    todayKey,
    department: 'Engineering',
    jobTitle: 'Backend Developer',
    managerName: 'Arif Budiman',
    initialDailyStatus: DailyRiskStatus.GREEN,
    finalDailyStatus: DailyRiskStatus.GREEN,
    morningSubmittedAt: wibDateTime(h2Key, '08:38'),
    eodSubmittedAt: wibDateTime(h2Key, '17:08'),
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Optimasi query laporan rekonsiliasi transaksi harian PRJ-CORE',
        projectCode: 'PRJ-CORE',
        initialRisk: CommitmentRisk.GREEN,
        isCarryOver: false,
        carryOverDaysCount: 0,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        outcomeReason: 'Penambahan indeks dasar pada lingkungan lokal selesai.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Dilanjutkan pengujian beban data besok.',
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 2,
        taskText: 'Pembaruan validasi sesi token pada layanan otentikasi PRJ-CORE',
        projectCode: 'PRJ-CORE',
        initialRisk: CommitmentRisk.GREEN,
        outcome: CommitmentOutcome.COMPLETED,
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 3,
        taskText: 'Penambahan pencatatan log audit pada tabel mutasi saldo PRJ-CORE',
        projectCode: 'PRJ-CORE',
        initialRisk: CommitmentRisk.GREEN,
        outcome: CommitmentOutcome.COMPLETED,
        noBeforeEvidenceDeclared: true,
      },
    ],
    additionalWorks: [
      {
        taskText: 'Pemeriksaan lonjakan koneksi database staging PRJ-CORE',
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
    managerName: 'Arif Budiman',
    initialDailyStatus: DailyRiskStatus.GREEN,
    finalDailyStatus: DailyRiskStatus.GREEN,
    morningSubmittedAt: wibDateTime(h1Key, '08:41'),
    eodSubmittedAt: wibDateTime(h1Key, '17:10'),
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Optimasi query laporan rekonsiliasi transaksi harian PRJ-CORE',
        projectCode: 'PRJ-CORE',
        initialRisk: CommitmentRisk.GREEN,
        isCarryOver: true,
        carryOverDaysCount: 1,
        originCommitmentId: sitiH2.commitments[0].id,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        outcomeReason: 'Masih menyetel urutan kolom indeks gabungan.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Dilanjutkan penyelesaian akhir besok.',
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 2,
        taskText: 'Penyesuaian skema pengiriman notifikasi status faktur PRJ-PORTAL',
        projectCode: 'PRJ-PORTAL',
        initialRisk: CommitmentRisk.GREEN,
        outcome: CommitmentOutcome.COMPLETED,
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 3,
        taskText: 'Perbaikan pembagian halaman daftar riwayat tiket WP-CORE',
        projectCode: 'WP-CORE',
        initialRisk: CommitmentRisk.GREEN,
        outcome: CommitmentOutcome.COMPLETED,
        noBeforeEvidenceDeclared: true,
      },
    ],
    additionalWorks: [
      {
        taskText: 'Pembersihan karakter khusus pada fungsi unduh CSV laporan internal',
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
    managerName: 'Arif Budiman',
    initialDailyStatus: DailyRiskStatus.AMBER,
    finalDailyStatus: DailyRiskStatus.RED,
    morningSubmittedAt: wibDateTime(todayKey, '08:36'),
    eodSubmittedAt: wibDateTime(todayKey, '16:52'),
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Optimasi query laporan rekonsiliasi transaksi harian PRJ-CORE',
        projectCode: 'PRJ-CORE',
        initialRisk: CommitmentRisk.GREEN,
        supportNeeded: 'Memerlukan peninjauan struktur indeks bersama Technical Lead karena tabel melebihi 500 ribu baris.',
        isCarryOver: true,
        carryOverDaysCount: 2,
        originCommitmentId: sitiH1.commitments[0].id,
        outcome: CommitmentOutcome.NOT_COMPLETED,
        outcomeReason: 'Waktu tunggu query masih melewati batas 30 detik pada pengujian volume transaksi penuh.',
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Perlu pendampingan optimasi query bersama Technical Lead.',
        noBeforeEvidenceDeclared: true,
      },
      {
        sequenceNo: 2,
        taskText: 'Perbaikan format respons endpoint ringkasan pembayaran portal klien PRJ-PORTAL',
        projectCode: 'PRJ-PORTAL',
        initialRisk: CommitmentRisk.AMBER,
        knownBlockerNote: 'Faktur klien bebas pajak sempat memicu HTTP 500 pada pengujian pagi.',
        outcome: CommitmentOutcome.COMPLETED,
        evidences: [
          {
            stage: EvidenceStage.BEFORE,
            evidenceType: EvidenceType.FILE,
            fileName: 'siti-sebelum-api-500.png',
            mimeType: 'image/png',
            fileData: sitiBeforePng,
            caption: 'Kondisi sebelum: endpoint /api/v2/billing/summary mengembalikan HTTP 500 pada faktur bebas pajak',
          },
          {
            stage: EvidenceStage.AFTER,
            evidenceType: EvidenceType.FILE,
            fileName: 'siti-sesudah-api-200.png',
            mimeType: 'image/png',
            fileData: sitiAfterPng,
            caption: 'Kondisi sesudah: endpoint mengembalikan HTTP 200 OK lengkap dalam 38 ms',
          },
        ],
      },
      {
        sequenceNo: 3,
        taskText: 'Pencatatan log audit perubahan status dan mode waktu tiket kendala WP-CORE',
        projectCode: 'WP-CORE',
        initialRisk: CommitmentRisk.GREEN,
        outcome: CommitmentOutcome.COMPLETED,
        evidences: [
          {
            stage: EvidenceStage.BEFORE,
            evidenceType: EvidenceType.LINK,
            externalUrl: 'https://docs.dutamedia.co.id/wp-core/spesifikasi-audit-mode-waktu',
            caption: 'Dokumen spesifikasi awal pencatatan audit',
          },
          {
            stage: EvidenceStage.AFTER,
            evidenceType: EvidenceType.LINK,
            externalUrl: 'https://docs.dutamedia.co.id/wp-core/hasil-uji-audit-mode-waktu',
            caption: 'Hasil verifikasi lulus seluruh skenario audit log',
          },
        ],
      },
    ],
    additionalWorks: [
      {
        taskText: 'Perbaikan pembacaan zona waktu WIB pada rekap laporan akhir bulan',
        reason: AdditionalWorkReason.PRIORITY_CHANGE,
        outcome: CommitmentOutcome.COMPLETED,
        evidences: [
          {
            stage: EvidenceStage.BEFORE,
            evidenceType: EvidenceType.LINK,
            externalUrl: 'https://docs.dutamedia.co.id/wp-core/catatan-selisih-jam-wib',
          },
          {
            stage: EvidenceStage.AFTER,
            evidenceType: EvidenceType.LINK,
            externalUrl: 'https://docs.dutamedia.co.id/wp-core/perbaikan-wib-terverifikasi',
          },
        ],
      },
      {
        taskText: 'Pendampingan penelusuran data transaksi uji untuk tim QA Delivery',
        reason: AdditionalWorkReason.NEWLY_ASSIGNED,
        assignedByUserId: headEng.id,
        outcome: CommitmentOutcome.COMPLETED,
        noBeforeEvidenceDeclared: true,
      },
    ],
  });

  // D. BAMBANG PRATAMA & ARIF BUDIMAN (Engineering -> Beban Kerja Tinggi / Padat di seluruh 5 hari kerja Pekan Ini)
  for (const dayKey of [h4Key, h3Key, h2Key, h1Key, todayKey]) {
    const isToday = dayKey === todayKey;
    await createDailyRecordBypassTrigger({
      userId: bambang.id,
      workDateKey: dayKey,
      todayKey,
      department: 'Engineering',
      jobTitle: 'Technical Lead 1',
      managerName: 'Arif Budiman',
      initialDailyStatus: isToday ? DailyRiskStatus.AMBER : DailyRiskStatus.GREEN,
      finalDailyStatus: isToday ? null : DailyRiskStatus.GREEN,
      morningSubmittedAt: wibDateTime(dayKey, '08:30'),
      eodSubmittedAt: isToday ? null : wibDateTime(dayKey, '17:22'),
      commitments: [
        {
          sequenceNo: 1,
          taskText: `Peninjauan kode & arsitektur modul pembayaran PRJ-PORTAL (${dayKey})`,
          projectCode: 'PRJ-PORTAL',
          initialRisk: CommitmentRisk.GREEN,
          outcome: isToday ? null : CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
        {
          sequenceNo: 2,
          taskText: `Penanganan eskalasi teknis layanan transaksi inti PRJ-CORE (${dayKey})`,
          projectCode: 'PRJ-CORE',
          initialRisk: isToday ? CommitmentRisk.AMBER : CommitmentRisk.GREEN,
          knownBlockerNote: isToday ? 'Menunggu pembukaan koneksi server sandbox pembayaran bersama tim Infra.' : null,
          outcome: isToday ? null : CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
        {
          sequenceNo: 3,
          taskText: `Pemeriksaan keamanan otentikasi & kinerja endpoint laporan WP-CORE (${dayKey})`,
          projectCode: 'WP-CORE',
          initialRisk: CommitmentRisk.GREEN,
          outcome: isToday ? null : CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
      ],
      additionalWorks: [
        {
          taskText: `Penanganan cepat kendala integrasi layanan pembayaran klien (${dayKey})`,
          reason: AdditionalWorkReason.OPERATIONAL_INCIDENT,
          outcome: isToday ? null : CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
        {
          taskText: `Penyelarasan pembagian beban tugas teknis harian tim Engineering (${dayKey})`,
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
      managerName: 'Hendra Wijaya',
      initialDailyStatus: DailyRiskStatus.GREEN,
      finalDailyStatus: DailyRiskStatus.GREEN,
      morningSubmittedAt: wibDateTime(dayKey, '08:34'),
      eodSubmittedAt: wibDateTime(dayKey, '17:06'),
      commitments: [
        {
          sequenceNo: 1,
          taskText: `Evaluasi kualitas rilis mingguan dan kapasitas tim Divisi Engineering (${dayKey})`,
          projectCode: 'WP-CORE',
          initialRisk: CommitmentRisk.GREEN,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
        {
          sequenceNo: 2,
          taskText: `Koordinasi penyelesaian eskalasi teknis lintas divisi PRJ-PORTAL (${dayKey})`,
          projectCode: 'PRJ-PORTAL',
          initialRisk: CommitmentRisk.GREEN,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
        {
          sequenceNo: 3,
          taskText: `Tinjauan kemajuan arsitektur dan stabilitas produksi PRJ-CORE (${dayKey})`,
          projectCode: 'PRJ-CORE',
          initialRisk: CommitmentRisk.GREEN,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
      ],
      additionalWorks: [
        {
          taskText: `Supervisi penanganan kendala prioritas tinggi aplikasi klien (${dayKey})`,
          reason: AdditionalWorkReason.OPERATIONAL_INCIDENT,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
      ],
    });
  }

  // E. DIVISI DELIVERY (Nadia, Dimas, Bagas, Dharma -> Beban Kerja Normal / Seimbang)
  let nadiaTodayCommitment1Id: string | null = null;
  let nadiaPrevOriginId: string | null = null;
  for (const { dayKey, coDays } of [
    { dayKey: h3Key, coDays: 0 },
    { dayKey: h2Key, coDays: 1 },
    { dayKey: h1Key, coDays: 2 },
    { dayKey: todayKey, coDays: 3 },
  ]) {
    const isToday = dayKey === todayKey;
    const isCarryOver = coDays > 0 && Boolean(nadiaPrevOriginId);
    const nadiaRec = await createDailyRecordBypassTrigger({
      userId: nadia.id,
      workDateKey: dayKey,
      todayKey,
      department: 'Delivery',
      jobTitle: 'Software Quality Assurance Specialist',
      managerName: 'Dharma Putra',
      initialDailyStatus: isToday ? DailyRiskStatus.AMBER : DailyRiskStatus.GREEN,
      finalDailyStatus: DailyRiskStatus.GREEN,
      morningSubmittedAt: wibDateTime(dayKey, '08:45'),
      eodSubmittedAt: wibDateTime(dayKey, '17:02'),
      commitments: [
        {
          sequenceNo: 1,
          taskText: 'Pengujian menyeluruh skenario pembayaran UAT portal klien PRJ-PORTAL',
          projectCode: 'PRJ-PORTAL',
          linkedBlockerId: isToday ? TAKEOVER_IDS.TK03_QA_CROSS_OPEN : undefined,
          initialRisk: isToday ? CommitmentRisk.AMBER : CommitmentRisk.GREEN,
          knownBlockerNote: isToday
            ? 'Menunggu kesiapan endpoint validasi status pembayaran di lingkungan staging.'
            : null,
          isCarryOver,
          carryOverDaysCount: isCarryOver ? coDays : 0,
          originCommitmentId: isCarryOver ? nadiaPrevOriginId : null,
          outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
          outcomeReason: isToday
            ? 'Tertahan tiket kendala aktif menunggu kesiapan jalur pembayaran staging.'
            : 'Skenario non-pembayaran selesai diuji, tersisa verifikasi transaksi lunas.',
          continuation: ContinuationStatus.CONTINUE,
          continuationReason: 'Dilanjutkan segera setelah kendala pembayaran staging tuntas.',
          noBeforeEvidenceDeclared: true,
        },
        {
          sequenceNo: 2,
          taskText: `Pengujian regresi halaman login dan profil pengguna PRJ-PORTAL (${dayKey})`,
          projectCode: 'PRJ-PORTAL',
          initialRisk: CommitmentRisk.GREEN,
          outcome: CommitmentOutcome.COMPLETED,
          noBeforeEvidenceDeclared: true,
        },
      ],
    });
    nadiaPrevOriginId = nadiaRec.commitments[0].id;
    if (isToday) {
      nadiaTodayCommitment1Id = nadiaRec.commitments[0].id;
    }
  }

  for (const dayKey of [h4Key, h3Key, h2Key, h1Key, todayKey]) {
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
        morningSubmittedAt: wibDateTime(dayKey, '08:48'),
        eodSubmittedAt: wibDateTime(dayKey, '17:04'),
        commitments: [
          {
            sequenceNo: 1,
            taskText: `Pemantauan jadwal serah terima dan target mingguan PRJ-PORTAL (${dayKey})`,
            projectCode: 'PRJ-PORTAL',
            initialRisk: CommitmentRisk.GREEN,
            outcome: CommitmentOutcome.COMPLETED,
            noBeforeEvidenceDeclared: true,
          },
          {
            sequenceNo: 2,
            taskText: `Rekapitulasi berita acara pengujian UAT bersama perwakilan klien (${dayKey})`,
            projectCode: 'PRJ-PORTAL',
            initialRisk: CommitmentRisk.GREEN,
            outcome: CommitmentOutcome.COMPLETED,
            noBeforeEvidenceDeclared: true,
          },
        ],
      });
    }
  }

  // F. DIVISI FINANCE (Ratna, Intan [H-4..H-1 saja; Hari Ini kosong untuk demo Cuti/Dispensasi], Nisa -> Rendah / Longgar)
  for (const dayKey of [h4Key, h3Key, h2Key, h1Key, todayKey]) {
    for (const member of [
      { user: ratna, title: 'Senior Finance Staff', skipToday: false },
      { user: intan, title: 'Finance & Invoicing Staff', skipToday: true },
      { user: nisa, title: 'Finance Staff', skipToday: false },
    ]) {
      if (member.skipToday && dayKey === todayKey) continue;
      await createDailyRecordBypassTrigger({
        userId: member.user.id,
        workDateKey: dayKey,
        todayKey,
        department: 'Finance',
        jobTitle: member.title,
        initialDailyStatus: DailyRiskStatus.GREEN,
        finalDailyStatus: DailyRiskStatus.GREEN,
        morningSubmittedAt: wibDateTime(dayKey, '08:52'),
        eodSubmittedAt: wibDateTime(dayKey, '16:48'),
        commitments: [
          {
            sequenceNo: 1,
            taskText: `Pemeriksaan bukti kas keluar harian dan arsip faktur rutin (${dayKey})`,
            initialRisk: CommitmentRisk.GREEN,
            outcome: CommitmentOutcome.COMPLETED,
            noBeforeEvidenceDeclared: true,
          },
        ],
      });
    }
  }

  console.log('🛡️  [4/5] Menanam 15 Tiket Kendala (Blocker) yang 100% Logis & Konsisten...');

  const minusMinutes = (mins: number) => new Date(now.getTime() - mins * 60 * 1000);
  const plusMinutes = (mins: number) => new Date(now.getTime() + mins * 60 * 1000);
  const calc = new OperatingHoursCalculator();
  const slaPolicyCfg = {
    operatingHoursStart: '09:00',
    operatingHoursEnd: '17:00',
    operatingDays: [1, 2, 3, 4, 5],
  };

  // TK01 — Akar Masalah Hulu (Tiket C): INFRA di Reza Mahendra, PAUSED menunggu pihak eksternal (Payment Gateway)
  const tk01PausedAt = minusMinutes(65);
  const tk01ExpectedResume = plusMinutes(120);
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK01_SANDBOX_INFRA_PAUSED,
      raisedByUserId: siti.id,
      type: 'INFRA',
      severity: BlockerSeverity.HIGH,
      impact: 'TEAM',
      impacts: ['TEAM', 'PROJECT'],
      description:
        '[Server Sandbox Pembayaran Staging Gagal Terhubung ke Callback Gateway] Server staging gagal menerima balasan status transaksi dari sandbox payment gateway karena IP publik baru belum didaftarkan di sisi mitra pembayaran. (Ekspektasi: Pendaftaran IP server staging ke mitra payment gateway dan uji koneksi jalur callback)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: reza.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.PAUSED,
      raisedAt: minusMinutes(95),
      targetResolutionAt: plusMinutes(145),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
      isPaused: true,
      pausedAt: tk01PausedAt,
      pauseCategory: BlockerPauseCategory.EXTERNAL_DEPENDENCY,
      pauseExternalParty: 'Tim Teknis Payment Gateway Midtrans',
      pauseReason: 'Menunggu tim teknis Midtrans mengaktifkan izin akses IP baru server staging Dutamedia.',
      pauseExpectedResumeAt: tk01ExpectedResume,
      pausedByUserId: reza.id,
      previousStatusBeforePause: BlockerStatus.OPEN,
      totalPausedSeconds: 0,
    },
  });
  await prisma.blockerPauseLog.create({
    data: {
      blockerId: TAKEOVER_IDS.TK01_SANDBOX_INFRA_PAUSED,
      category: BlockerPauseCategory.EXTERNAL_DEPENDENCY,
      externalPartyName: 'Tim Teknis Payment Gateway Midtrans',
      reason: 'Menunggu tim teknis Midtrans mengaktifkan izin akses IP baru server staging Dutamedia.',
      evidenceNote: 'Selama menunggu, pengujian modul non-pembayaran di server staging tetap berjalan normal.',
      expectedResumeAt: tk01ExpectedResume,
      pausedByUserId: reza.id,
      pausedAt: tk01PausedAt,
    },
  });
  await prisma.supportContribution.create({
    data: {
      blockerId: TAKEOVER_IDS.TK01_SANDBOX_INFRA_PAUSED,
      supporterUserId: reza.id,
      actionTaken: `${TICKET_PAUSED_ACTION_PREFIX} Menunggu Pihak Eksternal`,
      resultNote: `Pihak Eksternal: Tim Teknis Payment Gateway Midtrans\nEstimasi Lanjut: ${formatWibDateTime(tk01ExpectedResume)}`,
      createdAt: tk01PausedAt,
    },
  });

  // TK02 — Tengah Rantai (Tiket B): TECHNICAL di Bambang Pratama, PAUSED menunggu TK01 -> siap Auto-Resume!
  const tk02PausedAt = minusMinutes(50);
  const tk02ExpectedResume = plusMinutes(150);
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK02_BACKEND_TECH_PAUSED,
      raisedByUserId: siti.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.HIGH,
      impact: 'PROJECT',
      impacts: ['PROJECT', 'MILESTONE'],
      description:
        '[Endpoint Validasi Status Pembayaran Backend Portal Belum Bisa Diverifikasi] Fungsi verifikasi tanda tangan digital callback pembayaran pada kode backend sudah ditulis namun belum dapat diuji end-to-end karena jalur callback sandbox belum terhubung. (Ekspektasi: Verifikasi akhir endpoint pembayaran segera setelah koneksi sandbox aktif)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.PAUSED,
      raisedAt: minusMinutes(80),
      acknowledgedAt: minusMinutes(55),
      targetResolutionAt: plusMinutes(160),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
      isPaused: true,
      pausedAt: tk02PausedAt,
      pauseCategory: BlockerPauseCategory.DEPENDENCY_WAIT,
      pauseReason: 'Menunggu koneksi Server Sandbox Pembayaran Staging selesai dipulihkan oleh tim Infrastruktur.',
      pauseExpectedResumeAt: tk02ExpectedResume,
      pausedByUserId: bambang.id,
      previousStatusBeforePause: BlockerStatus.ACKNOWLEDGED,
      totalPausedSeconds: 0,
    },
  });
  await prisma.blockerPauseLog.create({
    data: {
      blockerId: TAKEOVER_IDS.TK02_BACKEND_TECH_PAUSED,
      category: BlockerPauseCategory.DEPENDENCY_WAIT,
      reason: 'Menunggu koneksi Server Sandbox Pembayaran Staging selesai dipulihkan oleh tim Infrastruktur.',
      evidenceNote: 'Unit test lokal sudah lulus, tinggal uji integrasi callback nyata di staging.',
      expectedResumeAt: tk02ExpectedResume,
      pausedByUserId: bambang.id,
      pausedAt: tk02PausedAt,
    },
  });
  await prisma.blockerDependency.create({
    data: {
      blockerId: TAKEOVER_IDS.TK02_BACKEND_TECH_PAUSED,
      dependsOnBlockerId: TAKEOVER_IDS.TK01_SANDBOX_INFRA_PAUSED,
      relationType: BlockerDependencyType.BLOCKS,
      note: 'Verifikasi tanda tangan digital callback membutuhkan balasan langsung dari sandbox gateway.',
      createdByUserId: bambang.id,
    },
  });

  // TK03 — Tiket QA Lintas Tim (Tiket D): tertaut ke Carry-Over Nadia Kusuma + siap ditautkan "Sekadar berkaitan" oleh Aditya
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK03_QA_CROSS_OPEN,
      raisedByUserId: nadia.id,
      linkedCommitmentId: nadiaTodayCommitment1Id,
      type: 'CROSS_TEAM',
      waitingForFunction: 'Engineering',
      severity: BlockerSeverity.MEDIUM,
      impact: 'PROJECT',
      impacts: ['PROJECT', 'MILESTONE'],
      description:
        '[Pengujian Akhir Alur Pembayaran UAT Portal Klien Tertahan] Tim QA sudah menuntaskan skenario login dan katalog, namun pengujian skenario pelunasan tagihan belum dapat dijalankan menunggu kesiapan modul pembayaran dari tim Engineering. (Ekspektasi: Konfirmasi kesiapan modul pembayaran di staging untuk uji UAT)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: headEng.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.OPEN,
      raisedAt: minusMinutes(45),
      targetResolutionAt: calc.calculateTargetTime(
        minusMinutes(45),
        480,
        SlaClockMode.BUSINESS_HOURS,
        holidaySet,
        slaPolicyCfg,
      ),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });

  // TK04 — Jeda Kondisi Internal yang Estimasi Lanjutnya SUDAH LEWAT -> memunculkan tanda "Estimasi Jeda Lewat" di /blockers/aging
  const tk04PausedAt = minusMinutes(190);
  const tk04OverdueResume = minusMinutes(50);
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK04_INTERNAL_PAUSE_OVERDUE,
      raisedByUserId: siti.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.MEDIUM,
      impact: 'TEAM',
      impacts: ['TEAM'],
      description:
        '[Penyesuaian Indeks Tabel Riwayat Transaksi Staging Melambat] Pembuatan ulang indeks gabungan pada tabel transaksi uji memakan waktu lebih lama karena antrean proses pemeliharaan basis data internal. (Ekspektasi: Penyelesaian pembuatan ulang indeks tabel transaksi)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-CORE',
      status: BlockerStatus.PAUSED,
      raisedAt: minusMinutes(230),
      acknowledgedAt: minusMinutes(210),
      targetResolutionAt: plusMinutes(180),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
      isPaused: true,
      pausedAt: tk04PausedAt,
      pauseCategory: BlockerPauseCategory.INTERNAL_JUSTIFIED,
      pauseReason: 'Menunggu giliran jendela pemeliharaan basis data staging internal selesai agar tidak mengganggu sesi uji tim lain.',
      pauseExpectedResumeAt: tk04OverdueResume,
      pausedByUserId: bambang.id,
      previousStatusBeforePause: BlockerStatus.IN_PROGRESS,
      totalPausedSeconds: 0,
    },
  });
  await prisma.blockerPauseLog.create({
    data: {
      blockerId: TAKEOVER_IDS.TK04_INTERNAL_PAUSE_OVERDUE,
      category: BlockerPauseCategory.INTERNAL_JUSTIFIED,
      reason: 'Menunggu giliran jendela pemeliharaan basis data staging internal selesai agar tidak mengganggu sesi uji tim lain.',
      evidenceNote: 'Tim backend sementara menguji query menggunakan potongan data 10.000 baris.',
      expectedResumeAt: tk04OverdueResume,
      pausedByUserId: bambang.id,
      pausedAt: tk04PausedAt,
    },
  });

  // TK05 — Tiket Aktif Milik Aditya dengan Kontribusi Bantuan Masuk -> siap direspons Tutup Tiket / Terima Bantuan Sebagian di Blocker Saya
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK05_ASSIST_READY_ADITYA,
      raisedByUserId: aditya.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.MEDIUM,
      impact: 'TASK',
      impacts: ['TASK', 'MILESTONE'],
      description:
        '[Penggunaan Memori Tinggi Saat Pratinjau Ekspor Excel Lebih dari 10 Ribu Baris] Tab browser melambat ketika membuka pratinjau ekspor tagihan tahunan dengan jumlah data di atas sepuluh ribu baris. (Ekspektasi: Arahan pola pembacaan data bertahap pada komponen tabel frontend)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.IN_PROGRESS,
      raisedAt: minusMinutes(140),
      acknowledgedAt: minusMinutes(120),
      targetResolutionAt: calc.calculateTargetTime(
        minusMinutes(140),
        480,
        SlaClockMode.BUSINESS_HOURS,
        holidaySet,
        slaPolicyCfg,
      ),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });
  await prisma.supportContribution.create({
    data: {
      blockerId: TAKEOVER_IDS.TK05_ASSIST_READY_ADITYA,
      supporterUserId: bambang.id,
      actionTaken: 'Menambahkan utilitas pembacaan data bertahap per 1.000 baris pada modul ekspor frontend PRJ-PORTAL',
      resultNote: 'Pemakaian memori browser turun dari 850 MB menjadi 135 MB di lingkungan staging, silakan Aditya uji dan konfirmasi.',
      createdAt: minusMinutes(35),
    },
  });

  // TK05B — Tiket Khusus Siap Peragaan "Lanjut dengan Mitigasi" di Antrean Blocker Kepala Divisi (Arif Budiman)
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK05B_MITIGATION_READY,
      raisedByUserId: aditya.id,
      type: 'APPROVAL',
      severity: BlockerSeverity.MEDIUM,
      impact: 'MILESTONE',
      impacts: ['MILESTONE', 'TEAM'],
      description:
        '[Persetujuan Penyeragaman Format Kop PDF Faktur Versi Baru] Desain kop PDF versi baru masih menunggu keputusan final direksi pekan depan sedangkan jadwal rilis modul ekspor jatuh pada pekan ini. (Ekspektasi: Keputusan apakah rilis pekan ini memakai template kop resmi yang berlaku saat ini)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: headEng.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.ACKNOWLEDGED,
      raisedAt: minusMinutes(110),
      acknowledgedAt: minusMinutes(90),
      targetResolutionAt: calc.calculateTargetTime(
        minusMinutes(110),
        480,
        SlaClockMode.BUSINESS_HOURS,
        holidaySet,
        slaPolicyCfg,
      ),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });

  // TK06 — Tiket Milik Aditya Siap Demo "Edit Tiket" (Ubah Divisi Tujuan -> PIC Pindah Otomatis)
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK06_EDIT_CROSS_ADITYA,
      raisedByUserId: aditya.id,
      type: 'CROSS_TEAM',
      waitingForFunction: 'Delivery',
      severity: BlockerSeverity.MEDIUM,
      impact: 'TASK',
      impacts: ['TASK'],
      description:
        '[Menunggu Konfirmasi Daftar Hak Akses Menu Tagihan Portal Klien] Penyesuaian tampilan tombol unduh faktur sudah selesai, namun masih menunggu daftar peran pengguna yang diizinkan mengaksesnya. (Ekspektasi: Konfirmasi matriks akses menu tagihan)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: headDelivery.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.OPEN,
      raisedAt: minusMinutes(55),
      targetResolutionAt: calc.calculateTargetTime(
        minusMinutes(55),
        480,
        SlaClockMode.BUSINESS_HOURS,
        holidaySet,
        slaPolicyCfg,
      ),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });

  // TK07 — Tiket Milik Aditya Siap Demo "Hapus Tiket" (Alasan: Sudah Teratasi Mandiri)
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK07_DELETE_DEVICE_ADITYA,
      raisedByUserId: aditya.id,
      type: 'WORK_DEVICE',
      severity: BlockerSeverity.LOW,
      impact: 'TASK',
      impacts: ['TASK'],
      description:
        '[Adaptor Monitor Eksternal Meja Kerja Frontend Kadang Terputus] Layar monitor kedua sempat berkedip saat kabel USB-C tersenggol di meja kerja ruang Engineering. (Ekspektasi: Pemeriksaan atau penggantian kabel adaptor USB-C ke HDMI)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: taufik.id,
      status: BlockerStatus.OPEN,
      raisedAt: minusMinutes(30),
      targetResolutionAt: calc.calculateTargetTime(
        minusMinutes(30),
        960,
        SlaClockMode.BUSINESS_HOURS,
        holidaySet,
        slaPolicyCfg,
      ),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });

  // TK08 — Eskalasi Otomatis Lv. 1 (Mode Jam Kerja) + Log Sistem [SLA_MODE_CHANGED] (uji anti-bocor di laporan bantuan!)
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK08_ESCALATED_L1_INFRA,
      raisedByUserId: siti.id,
      type: 'INFRA',
      severity: BlockerSeverity.HIGH,
      impact: 'TEAM',
      impacts: ['TEAM', 'PROJECT'],
      description:
        '[Sinkronisasi Replika Database Staging Tertinggal Empat Jam] Replika basis data baca di server staging tertinggal 4 jam dari basis data utama sehingga pengujian rekonsiliasi saldo tidak akurat. (Ekspektasi: Penyelarasan ulang replika basis data staging)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: reza.id,
      projectCodeReference: 'PRJ-CORE',
      status: BlockerStatus.OPEN,
      raisedAt: minusMinutes(7 * 60),
      targetResolutionAt: minusMinutes(2 * 60),
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
      slaClockModeNote: 'Ditetapkan pada Mode Jam Kerja karena hanya berdampak pada server pengujian internal.',
      autoEscalationLevel: 1,
      lastEscalatedAt: minusMinutes(35),
    },
  });
  await prisma.supportContribution.create({
    data: {
      blockerId: TAKEOVER_IDS.TK08_ESCALATED_L1_INFRA,
      supporterUserId: headOps.id,
      actionTaken: `${SLA_MODE_CHANGED_ACTION_PREFIX} Diubah ke Jam Kerja Kantor`,
      resultNote: 'Alasan: Ditetapkan pada Mode Jam Kerja karena hanya berdampak pada server pengujian internal.',
      createdAt: minusMinutes(200),
    },
  });
  await prisma.notification.createMany({
    data: [
      {
        recipientUserId: headOps.id,
        triggerType: 'BLOCKER_SLA_AUTO_ESCALATED',
        channel: NotificationChannel.IN_APP_CENTER,
        title: 'Eskalasi Otomatis Level 1: Sinkronisasi Replika Database Staging Tertinggal Empat Jam',
        message:
          'Tiket kendala telah melewati target waktu respons jam kerja dan otomatis dieskalasikan ke Level 1 untuk tindak lanjut segera.',
        actionUrl: `/blockers?ticketId=${TAKEOVER_IDS.TK08_ESCALATED_L1_INFRA}`,
        relatedEntityType: 'BlockerTicket',
        relatedEntityId: TAKEOVER_IDS.TK08_ESCALATED_L1_INFRA,
        status: NotificationStatus.SENT,
        sentAt: minusMinutes(35),
      },
      {
        recipientUserId: headEng.id,
        triggerType: 'BLOCKER_SLA_AUTO_ESCALATED',
        channel: NotificationChannel.IN_APP_CENTER,
        title: 'Eskalasi Otomatis Level 1: Sinkronisasi Replika Database Staging Tertinggal Empat Jam',
        message:
          'Kendala pelapor Siti Rahma (Divisi Engineering) pada kategori Server & Rilis Sistem telah naik ke Eskalasi Otomatis Level 1.',
        actionUrl: `/blockers?ticketId=${TAKEOVER_IDS.TK08_ESCALATED_L1_INFRA}`,
        relatedEntityType: 'BlockerTicket',
        relatedEntityId: TAKEOVER_IDS.TK08_ESCALATED_L1_INFRA,
        status: NotificationStatus.SENT,
        sentAt: minusMinutes(35),
      },
    ],
  });

  // TK09 — Tiket Produksi Klien DARURAT 24/7 yang Macet (Acknowledge-and-Stall) -> otomatis naik ke Eskalasi Lv. 2 oleh worker
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK09_STALLED_247_PROD,
      raisedByUserId: siti.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.CRITICAL,
      impact: 'PRODUCTION',
      impacts: ['PRODUCTION', 'CLIENT'],
      description:
        '[Layanan Callback Pembayaran Aplikasi Produksi Klien Mengalami Timeout] Pembaruan status lunas otomatis pada aplikasi produksi yang sedang dipakai pelanggan mengalami timeout lebih dari 30 detik. (Ekspektasi: Penanganan darurat antrean worker pembayaran produksi)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.ACKNOWLEDGED,
      raisedAt: minusMinutes(160),
      acknowledgedAt: minusMinutes(130),
      targetResolutionAt: minusMinutes(35),
      slaClockMode: SlaClockMode.EMERGENCY_24_7,
      autoEscalationLevel: 0,
    },
  });

  // TK10 — Tiket CRITICAL Internal Mode Jam Kerja (Bukan Produksi Mati -> Siap Uji Tombol "Ubah Mode Waktu" oleh Atasan!)
  const tk10RaisedAt = minusMinutes(20);
  const tk10TargetAt = calc.calculateTargetTime(
    tk10RaisedAt,
    120,
    SlaClockMode.BUSINESS_HOURS,
    holidaySet,
    slaPolicyCfg,
  );
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK10_CRIT_BUSINESS_HOURS,
      raisedByUserId: siti.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.CRITICAL,
      impact: 'MILESTONE',
      impacts: ['MILESTONE', 'FINANCIAL'],
      description:
        '[Selisih Pembulatan Pajak PPN pada Modul Rekap Tagihan Bulanan] Ditemukan selisih pembulatan 1 rupiah pada fungsi rekap PPN gabungan menjelang jadwal penutupan laporan bulanan internal. (Ekspektasi: Penyesuaian rumus pembulatan desimal pada jam kerja operasional)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-CORE',
      status: BlockerStatus.OPEN,
      raisedAt: tk10RaisedAt,
      targetResolutionAt: tk10TargetAt,
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });

  // TK11 — Riwayat Bantuan Lintas Divisi #1 (H-1: Reza Ops & Infra -> Siti Engineering, INFRA CLOSED)
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK11_HELP_OPS_TO_ENG,
      raisedByUserId: siti.id,
      type: 'INFRA',
      severity: BlockerSeverity.HIGH,
      impact: 'TEAM',
      impacts: ['TEAM', 'PROJECT'],
      description:
        '[Ruang Penyimpanan Server Runner Build Staging Penuh] Proses kompilasi otomatis di server staging gagal karena partisi penyimpanan kontainer penuh. (Ekspektasi: Pembersihan image kontainer lama dan penambahan ruang penyimpanan)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: reza.id,
      projectCodeReference: 'PRJ-CORE',
      status: BlockerStatus.CLOSED,
      raisedAt: wibDateTime(h1Key, '10:00'),
      acknowledgedAt: wibDateTime(h1Key, '10:15'),
      resolvedAt: wibDateTime(h1Key, '11:05'),
      closedAt: wibDateTime(h1Key, '11:20'),
      targetResolutionAt: wibDateTime(h1Key, '14:00'),
      resolutionNote: 'Ruang penyimpanan dibersihkan 22 GB dan runner build kembali berjalan normal.',
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });
  await prisma.supportContribution.create({
    data: {
      blockerId: TAKEOVER_IDS.TK11_HELP_OPS_TO_ENG,
      supporterUserId: reza.id,
      actionTaken: 'Membersihkan arsip image Docker lama di server staging dan menjadwalkan pembersihan otomatis mingguan',
      resultNote: 'Kapasitas ruang kosong pulih ke 52% dan build backend selesai dalam 2 menit.',
      createdAt: wibDateTime(h1Key, '11:00'),
    },
  });

  // TK12 — Riwayat Bantuan Lintas Divisi #2 (H-2 SEBELUM Gilang Cuti: Gilang Ops & Infra -> Bayu Commercial, HOSTING_DOMAIN CLOSED)
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK12_HELP_OPS_TO_SALES,
      raisedByUserId: bayu.id,
      type: 'HOSTING_DOMAIN',
      severity: BlockerSeverity.HIGH,
      impact: 'CLIENT',
      impacts: ['CLIENT', 'MILESTONE'],
      description:
        '[Pembaruan Rekaman DNS Subdomain Portal Presentasi Calon Klien] Subdomain khusus untuk sesi presentasi proposal calon klien belum mengarah ke server demo terbaru. (Ekspektasi: Pembaruan rekaman DNS dan sertifikat SSL subdomain demo)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: gilang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.CLOSED,
      raisedAt: wibDateTime(h2Key, '09:30'),
      acknowledgedAt: wibDateTime(h2Key, '09:45'),
      resolvedAt: wibDateTime(h2Key, '10:40'),
      closedAt: wibDateTime(h2Key, '11:00'),
      targetResolutionAt: wibDateTime(h2Key, '13:30'),
      resolutionNote: 'Rekaman DNS dan SSL aktif penuh sebelum jadwal presentasi tim Sales dimulai.',
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });
  await prisma.supportContribution.create({
    data: {
      blockerId: TAKEOVER_IDS.TK12_HELP_OPS_TO_SALES,
      supporterUserId: gilang.id,
      actionTaken: 'Memperbarui rekaman A-record subdomain demo di Cloudflare dan mengaktifkan sertifikat SSL baru',
      resultNote: 'Subdomain dapat diakses aman melalui HTTPS dan sesi presentasi berjalan lancar.',
      createdAt: wibDateTime(h2Key, '10:35'),
    },
  });

  // TK13 & TK14 — Pola Kategori Berulang di Divisi Commercial (CLIENT 2x -> Uji Tab 3 Laporan & Isolasi RBAC Head Eng vs Direktur)
  await prisma.blockerTicket.create({
    data: {
      id: TAKEOVER_IDS.TK13_CLIENT_RECURRING_OPEN,
      raisedByUserId: bayu.id,
      type: 'CLIENT',
      severity: BlockerSeverity.HIGH,
      impact: 'CLIENT',
      impacts: ['CLIENT', 'MILESTONE'],
      description:
        '[Calon Klien Korporasi Belum Mengirim Revisi Dokumen Ruang Lingkup Kontrak] Penyusunan lampiran penawaran final tertahan lebih dari satu hari kerja karena daftar modul prioritas belum dikirim tim pengadaan calon klien. (Ekspektasi: Tindak lanjut langsung Head Sales ke pimpinan pengadaan calon klien)',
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
      id: TAKEOVER_IDS.TK14_CLIENT_RECURRING_RESOLVED,
      raisedByUserId: bayu.id,
      type: 'CLIENT',
      severity: BlockerSeverity.MEDIUM,
      impact: 'MILESTONE',
      impacts: ['MILESTONE'],
      description:
        '[Penjadwalan Ulang Sesi Presentasi Teknis Proposal Klien Perbankan] Klien meminta pemindahan jadwal demo teknis ke akhir pekan ini karena direktur operasional mereka sedang dinas luar kota. (Ekspektasi: Penetapan jadwal pengganti bersama tim presales)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: headSales.id,
      status: BlockerStatus.RESOLVED,
      raisedAt: wibDateTime(h1Key, '13:00'),
      acknowledgedAt: wibDateTime(h1Key, '13:20'),
      resolvedAt: wibDateTime(h1Key, '15:10'),
      targetResolutionAt: wibDateTime(h1Key, '17:00'),
      resolutionNote: 'Jadwal pengganti telah disepakati pada Jumat pukul 10:00 WIB dan undangan resmi terkirim.',
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });

  // Tambahan 1 bantuan lintas divisi lagi (Engineering -> Delivery pada H-1) agar matriks Bantuan Lintas Tim makin kaya & lengkap
  const tkHelpEngToDelId = 'd2600016-0000-4000-a000-000000000016';
  await prisma.blockerTicket.create({
    data: {
      id: tkHelpEngToDelId,
      raisedByUserId: nadia.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.MEDIUM,
      impact: 'TEAM',
      impacts: ['TEAM', 'MILESTONE'],
      description:
        '[Akun Uji Pelanggan Korporasi Tidak Muncul di Lingkungan QA] Skenario pengujian multi-cabang memerlukan akun contoh pelanggan korporasi dengan tiga cabang aktif di basis data QA. (Ekspektasi: Penambahan data akun uji korporasi di server QA)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.CLOSED,
      raisedAt: wibDateTime(h1Key, '09:15'),
      acknowledgedAt: wibDateTime(h1Key, '09:30'),
      resolvedAt: wibDateTime(h1Key, '10:20'),
      closedAt: wibDateTime(h1Key, '10:35'),
      targetResolutionAt: wibDateTime(h1Key, '17:00'),
      resolutionNote: 'Tiga akun uji korporasi multi-cabang telah ditambahkan ke basis data QA.',
      slaClockMode: SlaClockMode.BUSINESS_HOURS,
    },
  });
  await prisma.supportContribution.create({
    data: {
      blockerId: tkHelpEngToDelId,
      supporterUserId: bambang.id,
      actionTaken: 'Menambahkan skrip pembuatan akun uji korporasi multi-cabang pada lingkungan QA PRJ-PORTAL',
      resultNote: 'Tim QA berhasil login menggunakan ketiga akun cabang dan menuntaskan skenario uji hak akses.',
      createdAt: wibDateTime(h1Key, '10:15'),
    },
  });

  const [totalUsers, totalTickets, totalDailyRecords, totalHolidays, activeLeavesToday] =
    await Promise.all([
      prisma.user.count(),
      prisma.blockerTicket.count(),
      prisma.dailyAccountabilityRecord.count(),
      prisma.companyHoliday.count(),
      prisma.leaveRequest.count({
        where: {
          status: LeaveStatus.APPROVED,
          startDate: { lte: todayDate },
          endDate: { gte: todayDate },
        },
      }),
    ]);

  console.log('');
  console.log('========================================================================');
  console.log('✅ [5/5] SEED SERAH TERIMA & PRESENTASI GABUNGAN BERHASIL DISIAPKAN!');
  console.log('========================================================================');
  console.log(`• Total Akun Resmi        : ${totalUsers} akun (Password: Password123!)`);
  console.log(`• Total Rekam Kerja Harian: ${totalDailyRecords} baris (Aditya, Raka, Intan kosong hari ini siap demo LIVE)`);
  console.log(`• Total Tiket Blocker     : ${totalTickets} tiket (100% logis, 0 tag [UJI-...])`);
  console.log(`• Hari Libur Kantor 2026  : ${totalHolidays} hari libur resmi`);
  console.log(`• Cuti Resmi Aktif Hari Ini: ${activeLeavesToday} orang (Gilang Ramadhan — Cuti Tahunan)`);
  console.log('========================================================================');
}

main()
  .catch((err) => {
    console.error('❌ Gagal menjalankan seed-takeover-demo:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
