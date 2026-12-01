import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config();
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: path.resolve(__dirname, '../../.env.production') });
}

import {
  PrismaClient,
  AuthorityContext,
  BlockerDependencyType,
  BlockerPauseCategory,
  BlockerSeverity,
  BlockerStatus,
} from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import {
  TICKET_PAUSED_ACTION_PREFIX,
  formatWibDateTime,
} from '../src/daily/services/blocker-dependency-sla.service';

/**
 * WorkPulse Stakeholder Demo Seeder — Paket Revisi Pasca-Demo (Gelombang 1, 2, & 3)
 *
 * Idempoten & dapat dijalankan ulang kapan saja sebelum gladi resik maupun sebelum presentasi:
 * 1. Membersihkan tiket sampah uji coba lama dan reset data demo sebelumnya.
 * 2. Mengosongkan catatan harian HARI INI khusus untuk Aditya Nugroho (dev.frontend@dutamedia.com)
 *    agar Babak 1 (Morning Commitment YELLOW + Bukti Before-After + Tugas Tambahan + EOD) siap live.
 * 3. Memastikan tidak ada sisa kategori uji coba (KEAMANAN_DATA_PRIVASI) agar Babak 2 siap live.
 * 4. Menyiapkan 5 tiket latar belakang yang saling terhubung logis (Cerita Rilis Portal Pembayaran Klien PRJ-PORTAL),
 *    sementara Tiket A ("Halaman Checkout Klien Gagal Uji") sengaja TIDAK ditanam agar dibuat LIVE saat demo
 *    oleh Aditya di /raise-blockers dan ditautkan langsung ke Tiket B & Tiket D di depan stakeholder:
 *    - Tiket C (Akar Masalah INFRA -> Reza): PAUSED (Menunggu Pihak Eksternal: Vendor Midtrans, sudah 65 menit)
 *    - Tiket B (Tengah TECHNICAL -> Bambang): PAUSED (Menunggu Blocker Lain -> Tiket C) — siap Auto-Resume!
 *    - Tiket D (QA REQUIREMENT -> Bambang): OPEN, siap ditautkan RELATED dari Tiket A saat demo
 *    - Tiket E (Pengawasan Anti-Mangkrak): PAUSED (Kondisi Internal) dengan Estimasi Lanjut SUDAH LEWAT 1 jam
 *    - Tiket F (Bantuan Rekan & Tutup/Kembalikan Tiket): ACKNOWLEDGED (Aditya -> Bambang)
 */

const DEMO_IDS = {
  TICKET_C_GATEWAY: 'd3000000-0000-4000-a000-000000000001',
  TICKET_B_API: 'd3000000-0000-4000-a000-000000000002',
  TICKET_D_QA: 'd3000000-0000-4000-a000-000000000004',
  TICKET_E_OVERDUE_PAUSE: 'd3000000-0000-4000-a000-000000000005',
  TICKET_F_SUPPORT_FLOW: 'd3000000-0000-4000-a000-000000000006',
};

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL tidak ditemukan. Pastikan .env atau .env.production tersedia.');
}

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

function getWibTodayDateOnly(now: Date): Date {
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  return new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`);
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

async function main() {
  const now = new Date();
  const todayWib = getWibTodayDateOnly(now);

  console.log('=== WorkPulse Stakeholder Demo Seeder (Gelombang 1, 2, & 3) ===');
  console.log(`Waktu eksekusi (WIB): ${formatWibDateTime(now)}`);

  // 1. Verifikasi akun-akun demo yang diperlukan
  const aditya = await requireUser('dev.frontend@dutamedia.com');
  const siti = await requireUser('dev.backend@dutamedia.com');
  const nadia = await requireUser('qa@dutamedia.com');
  const reza = await requireUser('network.infra@dutamedia.com');
  const bambang = await requireUser('lead.tech@dutamedia.com');

  const demoTicketIdList = [
    ...Object.values(DEMO_IDS),
    'd3000000-0000-4000-a000-000000000003', // Bersihkan Tiket A lama bila sempat ditanam versi sebelumnya
  ];

  // 2. Bersihkan tiket sampah uji coba lama & sisa demo sebelumnya
  const junkTickets = await prisma.blockerTicket.findMany({
    where: {
      OR: [
        { id: { in: demoTicketIdList } },
        { description: { contains: 'SMOKE-G3', mode: 'insensitive' } },
        { description: { contains: 'Uji Cepat Polesan', mode: 'insensitive' } },
        { description: { contains: 'adsddddddd', mode: 'insensitive' } },
        { description: { contains: 'ssssssssssssss', mode: 'insensitive' } },
        { description: { startsWith: '[Halaman Checkout Klien Gagal Uji]' } },
        { description: { startsWith: '[API Pembayaran Staging Error 502]' } },
      ],
    },
    select: { id: true },
  });

  const idsToDelete = junkTickets.map((t) => t.id);
  if (idsToDelete.length > 0) {
    await prisma.notification.deleteMany({
      where: { relatedEntityId: { in: idsToDelete } },
    });
    await prisma.blockerTicket.deleteMany({
      where: { id: { in: idsToDelete } },
    });
    console.log(`- Membersihkan ${idsToDelete.length} tiket uji/demo lama.`);
  }

  // 3. Reset kategori & dampak kustom sisa demo Babak 2 (jika sempat dibuat saat gladi resik)
  const deletedCustomCats = await prisma.blockerCategory.deleteMany({
    where: {
      isSystemDefault: false,
      OR: [
        { code: { in: ['KEAMANAN_DATA_PRIVASI', 'PRIVASI_DATA_KLIEN', 'KEAMANAN_DATA_KLIEN', 'SMOKE_TEST_LOGISTIK'] } },
        { name: { equals: 'Keamanan Data & Privasi', mode: 'insensitive' } },
      ],
    },
  });
  if (deletedCustomCats.count > 0) {
    console.log(`- Membersihkan ${deletedCustomCats.count} kategori kustom sisa gladi resik.`);
  }

  const deletedCustomImpacts = await prisma.blockerImpactConfig.deleteMany({
    where: {
      isSystemDefault: false,
      OR: [
        { code: { in: ['REPUTASI_PUBLIKASI_MEDIA', 'REPUTASI_DAN_PUBLIKASI_MEDIA', 'REPUTASI_PUBLIK'] } },
        { name: { equals: 'Reputasi & Publikasi Media', mode: 'insensitive' } },
      ],
    },
  });
  if (deletedCustomImpacts.count > 0) {
    console.log(`- Membersihkan ${deletedCustomImpacts.count} dampak kustom sisa gladi resik.`);
  }

  // 4. Kosongkan catatan harian HARI INI khusus Aditya agar Babak 1 (Morning/Before-After/EOD) siap live
  const deletedToday = await prisma.dailyAccountabilityRecord.deleteMany({
    where: {
      userId: aditya.id,
      workDate: todayWib,
    },
  });
  if (deletedToday.count > 0) {
    console.log('- Mengosongkan catatan harian hari ini milik Aditya (siap demo Babak 1).');
  }

  const deletedOrphanEvidences = await prisma.workEvidence.deleteMany({
    where: {
      uploadedByUserId: aditya.id,
      commitmentId: null,
      additionalWorkId: null,
    },
  });
  if (deletedOrphanEvidences.count > 0) {
    console.log(`- Membersihkan ${deletedOrphanEvidences.count} berkas draf bukti sisa latihan Aditya.`);
  }

  // Helper waktu relatif terhadap waktu saat ini
  const minusMinutes = (mins: number) => new Date(now.getTime() - mins * 60 * 1000);
  const plusMinutes = (mins: number) => new Date(now.getTime() + mins * 60 * 1000);

  // 5. Tanam 5 Tiket Latar Belakang Demo Terstruktur (PRJ-PORTAL)
  //    (Tiket A "Halaman Checkout Klien Gagal Uji" sengaja dibuat LIVE saat demo oleh Aditya!)

  // 5A. Tiket C — Akar Masalah INFRA (PIC: Reza Mahendra), PAUSED menunggu Vendor Midtrans selama 65 menit
  const ticketCPausedAt = minusMinutes(65);
  const ticketCExpectedResume = plusMinutes(120);
  await prisma.blockerTicket.create({
    data: {
      id: DEMO_IDS.TICKET_C_GATEWAY,
      raisedByUserId: siti.id,
      type: 'INFRA',
      severity: BlockerSeverity.HIGH,
      impact: 'PRODUCTION',
      impacts: ['PRODUCTION', 'TEAM'],
      description:
        '[Server Gateway Staging Error 502] Layanan API gateway pada server staging gagal meneruskan transaksi karena IP server staging belum masuk daftar izin vendor pembayaran. (Ekspektasi: Koordinasi pembukaan akses IP dengan vendor dan pastikan gateway normal)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: reza.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.PAUSED,
      raisedAt: minusMinutes(95),
      targetResolutionAt: plusMinutes(145),
      isPaused: true,
      pausedAt: ticketCPausedAt,
      pauseCategory: BlockerPauseCategory.EXTERNAL_DEPENDENCY,
      pauseExternalParty: 'Vendor Midtrans',
      pauseReason: 'Menunggu tim teknis Vendor Midtrans memasukkan IP server staging ke daftar izin akses.',
      pauseExpectedResumeAt: ticketCExpectedResume,
      pausedByUserId: reza.id,
      previousStatusBeforePause: BlockerStatus.OPEN,
      totalPausedSeconds: 0,
    },
  });

  await (prisma as any).blockerPauseLog.create({
    data: {
      blockerId: DEMO_IDS.TICKET_C_GATEWAY,
      category: BlockerPauseCategory.EXTERNAL_DEPENDENCY,
      externalPartyName: 'Vendor Midtrans',
      reason: 'Menunggu tim teknis Vendor Midtrans memasukkan IP server staging ke daftar izin akses.',
      evidenceNote: 'Tim internal sementara memakai data simulasi lokal agar pengembangan antarmuka tidak berhenti.',
      expectedResumeAt: ticketCExpectedResume,
      pausedByUserId: reza.id,
      pausedAt: ticketCPausedAt,
    },
  });

  await prisma.supportContribution.create({
    data: {
      blockerId: DEMO_IDS.TICKET_C_GATEWAY,
      supporterUserId: reza.id,
      actionTaken: `${TICKET_PAUSED_ACTION_PREFIX} Menunggu Pihak Eksternal`,
      resultNote: [
        'Pihak Eksternal: Vendor Midtrans',
        'Alasan: Menunggu tim teknis Vendor Midtrans memasukkan IP server staging ke daftar izin akses.',
        'Langkah Sementara Selama Menunggu: Tim internal sementara memakai data simulasi lokal agar pengembangan antarmuka tidak berhenti.',
        `Estimasi Lanjut: ${formatWibDateTime(ticketCExpectedResume)}`,
      ].join('\n'),
      createdAt: ticketCPausedAt,
    },
  });

  // 5B. Tiket B — Tengah TECHNICAL (PIC: Bambang Pratama), PAUSED menunggu Tiket C (siap Auto-Resume!)
  const ticketBPausedAt = minusMinutes(50);
  const ticketBExpectedResume = plusMinutes(150);
  await prisma.blockerTicket.create({
    data: {
      id: DEMO_IDS.TICKET_B_API,
      raisedByUserId: siti.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.HIGH,
      impact: 'PROJECT',
      impacts: ['PROJECT', 'MILESTONE'],
      description:
        '[API Pembayaran Staging Gagal Merespons] Endpoint integrasi pembayaran mengembalikan kode 502 setiap kali uji transaksi dijalankan karena jalur gateway staging belum tersambung. (Ekspektasi: Verifikasi ulang endpoint setelah gateway staging pulih)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.PAUSED,
      raisedAt: minusMinutes(80),
      acknowledgedAt: minusMinutes(55),
      targetResolutionAt: plusMinutes(160),
      isPaused: true,
      pausedAt: ticketBPausedAt,
      pauseCategory: BlockerPauseCategory.DEPENDENCY_WAIT,
      pauseReason: 'Menunggu perbaikan Server Gateway Staging Error 502 selesai ditangani oleh tim Infrastruktur.',
      pauseExpectedResumeAt: ticketBExpectedResume,
      pausedByUserId: bambang.id,
      previousStatusBeforePause: BlockerStatus.ACKNOWLEDGED,
      totalPausedSeconds: 0,
    },
  });

  await (prisma as any).blockerPauseLog.create({
    data: {
      blockerId: DEMO_IDS.TICKET_B_API,
      category: BlockerPauseCategory.DEPENDENCY_WAIT,
      reason: 'Menunggu perbaikan Server Gateway Staging Error 502 selesai ditangani oleh tim Infrastruktur.',
      evidenceNote: 'Skenario pengujian otomatis API sudah disiapkan dan langsung dijalankan begitu gateway aktif.',
      expectedResumeAt: ticketBExpectedResume,
      pausedByUserId: bambang.id,
      pausedAt: ticketBPausedAt,
    },
  });

  await prisma.supportContribution.create({
    data: {
      blockerId: DEMO_IDS.TICKET_B_API,
      supporterUserId: bambang.id,
      actionTaken: `${TICKET_PAUSED_ACTION_PREFIX} Menunggu Blocker Lain`,
      resultNote: [
        'Alasan: Menunggu perbaikan Server Gateway Staging Error 502 selesai ditangani oleh tim Infrastruktur.',
        'Langkah Sementara Selama Menunggu: Skenario pengujian otomatis API sudah disiapkan dan langsung dijalankan begitu gateway aktif.',
        `Estimasi Lanjut: ${formatWibDateTime(ticketBExpectedResume)}`,
      ].join('\n'),
      createdAt: ticketBPausedAt,
    },
  });

  // 5C. Tiket D — Terkait Lintas Tim (Pelapor: Nadia QA, PIC: Bambang), OPEN
  // (Tiket A "Halaman Checkout Klien Gagal Uji" dibuat LIVE oleh Aditya saat demo!)
  await prisma.blockerTicket.create({
    data: {
      id: DEMO_IDS.TICKET_D_QA,
      raisedByUserId: nadia.id,
      type: 'REQUIREMENT',
      severity: BlockerSeverity.MEDIUM,
      impact: 'TEAM',
      impacts: ['TEAM', 'PROJECT'],
      description:
        '[Skenario Uji Transaksi QA Portal Pembayaran] Tim QA memerlukan konfirmasi daftar skenario pengujian metode pembayaran klien agar validasi UAT seragam dengan modul checkout. (Ekspektasi: Penyelarasan daftar skenario uji pembayaran)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.OPEN,
      raisedAt: minusMinutes(40),
      targetResolutionAt: plusMinutes(300),
      isPaused: false,
      totalPausedSeconds: 0,
    },
  });

  // 5E. Tiket E — Pengaman Anti-Mangkrak: PAUSED (Kondisi Internal) dengan Estimasi Lanjut SUDAH LEWAT 1 jam!
  const ticketEPausedAt = minusMinutes(210);
  const ticketEExpectedResume = minusMinutes(60); // Sudah lewat 1 jam -> ESTIMASI JEDA LEWAT!
  await prisma.blockerTicket.create({
    data: {
      id: DEMO_IDS.TICKET_E_OVERDUE_PAUSE,
      raisedByUserId: siti.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.MEDIUM,
      impact: 'TEAM',
      impacts: ['TEAM'],
      description:
        '[Migrasi Indeks Laporan Transaksi Lambat] Pembuatan indeks baru pada tabel riwayat transaksi perlu dijalankan di luar jam sibuk agar operasional tidak melambat. (Ekspektasi: Penjadwalan dan eksekusi migrasi indeks tabel)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.PAUSED,
      raisedAt: minusMinutes(260),
      acknowledgedAt: minusMinutes(230),
      targetResolutionAt: plusMinutes(120),
      isPaused: true,
      pausedAt: ticketEPausedAt,
      pauseCategory: BlockerPauseCategory.INTERNAL_JUSTIFIED,
      pauseReason: 'Eksekusi pembuatan indeks tabel transaksi harus dijadwalkan di luar jam operasional padat.',
      pauseExpectedResumeAt: ticketEExpectedResume,
      pausedByUserId: bambang.id,
      previousStatusBeforePause: BlockerStatus.ACKNOWLEDGED,
      totalPausedSeconds: 0,
    },
  });

  await (prisma as any).blockerPauseLog.create({
    data: {
      blockerId: DEMO_IDS.TICKET_E_OVERDUE_PAUSE,
      category: BlockerPauseCategory.INTERNAL_JUSTIFIED,
      reason: 'Eksekusi pembuatan indeks tabel transaksi harus dijadwalkan di luar jam operasional padat.',
      evidenceNote: 'Skrip pembuatan indeks sudah diuji pada salinan database staging tanpa kendala.',
      expectedResumeAt: ticketEExpectedResume,
      pausedByUserId: bambang.id,
      pausedAt: ticketEPausedAt,
    },
  });

  await prisma.supportContribution.create({
    data: {
      blockerId: DEMO_IDS.TICKET_E_OVERDUE_PAUSE,
      supporterUserId: bambang.id,
      actionTaken: `${TICKET_PAUSED_ACTION_PREFIX} Kondisi Internal`,
      resultNote: [
        'Alasan: Eksekusi pembuatan indeks tabel transaksi harus dijadwalkan di luar jam operasional padat.',
        'Langkah Sementara Selama Menunggu: Skrip pembuatan indeks sudah diuji pada salinan database staging tanpa kendala.',
        `Estimasi Lanjut: ${formatWibDateTime(ticketEExpectedResume)}`,
      ].join('\n'),
      createdAt: ticketEPausedAt,
    },
  });

  // 5F. Tiket F — Siap Demo Beri Bantuan -> Tutup Tiket / Kembalikan Tiket & Feed Dashboard
  await prisma.blockerTicket.create({
    data: {
      id: DEMO_IDS.TICKET_F_SUPPORT_FLOW,
      raisedByUserId: aditya.id,
      type: 'TECHNICAL',
      severity: BlockerSeverity.MEDIUM,
      impact: 'TASK',
      impacts: ['TASK', 'TEAM'],
      description:
        '[Optimasi Memori Ekspor Laporan Excel] Proses unduh laporan rekap bulanan berhenti saat jumlah data melebihi sepuluh ribu baris. (Ekspektasi: Arahan optimasi streaming ekspor agar tidak kehabisan memori)',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: bambang.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: BlockerStatus.ACKNOWLEDGED,
      raisedAt: minusMinutes(60),
      acknowledgedAt: minusMinutes(35),
      targetResolutionAt: plusMinutes(240),
      isPaused: false,
      totalPausedSeconds: 0,
    },
  });

  // 6. Rangkai Keterkaitan Latar Belakang (Tiket B -> Tiket C)
  // Saat demo, Aditya membuat Tiket A LIVE dan menautkannya ke Tiket B (BLOCKS) + Tiket D (RELATED) -> membentuk rantai 3 tingkat A -> B -> C!
  await (prisma as any).blockerDependency.createMany({
    data: [
      {
        blockerId: DEMO_IDS.TICKET_B_API,
        dependsOnBlockerId: DEMO_IDS.TICKET_C_GATEWAY,
        relationType: BlockerDependencyType.BLOCKS,
        note: 'API pembayaran baru bisa diuji setelah IP server gateway dibuka vendor.',
        createdByUserId: bambang.id,
      },
    ],
  });

  console.log('\n✅ Data Demo Stakeholder berhasil disiapkan!');
  console.log('   • Latar belakang rantai  : Tiket B (API, Dijeda) → Tiket C (Gateway, Dijeda Vendor 65 mnt)');
  console.log('   • Siap dibuat LIVE demo  : Tiket A (Checkout) dibuat Aditya & ditautkan ke Tiket B + Tiket D (QA)');
  console.log('   • Pengawasan anti-molor  : Tiket E (Dijeda Internal, Estimasi Jeda Lewat 1 jam)');
  console.log('   • Alur Bantuan & Tutup   : Tiket F (Optimasi Ekspor Excel, siap Beri Bantuan)');
  console.log('   • Harian Aditya hari ini : Bersih (siap demo Morning YELLOW + Before-After + EOD)');
}

main()
  .catch((err) => {
    console.error('❌ Gagal menjalankan Stakeholder Demo Seeder:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
