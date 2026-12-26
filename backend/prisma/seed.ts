import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config();
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: path.resolve(__dirname, '../../.env.production') });
}

import {
  DEFAULT_BLOCKER_CATEGORIES,
  DEFAULT_BLOCKER_IMPACTS,
} from '../src/daily/constants/blocker-taxonomy.defaults';
import { CANONICAL_POLICY_FALLBACKS } from '../src/policy/policy.constants';
import { resolveDefaultPointTargetTier } from '../src/organization/utils/point-target-tier.util';
import { STARTER_WORK_WEIGHT_EXAMPLES } from '../src/points/constants/starter-work-weight-examples';
import {
  PrismaClient,
  CanonicalRole,
  CanonicalFunction,
  EmploymentStatus,
  PolicyCategory,
  BlockerSeverity,
  BlockerType,
  BlockerImpact,
  AuthorityContext,
  CommitmentRisk,
  CommitmentOutcome,
  ContinuationStatus,
  TimingStatus,
  DailyRiskStatus,
  UserStatus,
  NotificationChannel,
  NotificationStatus,
  ManagerNoteType,
  NoteVisibility,
  ComplianceEventStage,
  WorkWeight,
  TaskPriorityLevel,
  PointSourceType,
  PointLedgerStatus,
  IntegrityAlertType,
  IntegrityAlertStatus,
} from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';

/**
 * WorkPulse Master Database Seeder (Selaras Bagan Resmi PT Dutamedia Mandiri Pratama — CR-013)
 *
 * Menginisialisasi dan menyinkronkan data fondasi perusahaan Dutamedia secara deterministik & idempoten:
 * 1. Akun Pimpinan, Head Divisi, Project Manager, Technical Lead, dan Staf Operasional
 * 2. Struktur Organisasi & Hierarki Pelaporan (Tech Lead & Developer sejajar di bawah Head of Engineering)
 * 3. Pemetaan Kewenangan Tim Proyek (ProjectAuthorityMapping: WP-CORE, PRJ-CORE, PRJ-PORTAL, PRJ-MOBILE)
 * 4. Master Kebijakan Operasional & Kalender Libur Nasional 2026
 * 5. Data Uji Coba Simulasi (Komitmen berproyek, Blocker Aktif, Pengajuan Cuti Lintas Divisi)
 */
const connectionString =
  process.env.DATABASE_URL ||
  'postgresql://postgres:test_password_secure@localhost:54332/workpulse_test';

const isSslRequired =
  connectionString.includes('supabase.co') ||
  connectionString.includes('sslmode=require');

const pool = new Pool({
  connectionString,
  ssl: isSslRequired ? { rejectUnauthorized: false } : undefined,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function hashPassword(plainText: string): Promise<string> {
  return argon2.hash(plainText, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
}

async function main() {
  console.log('🌱 [WorkPulse Seed] Memulai sinkronisasi basis data PT Dutamedia Mandiri Pratama...');

  // Tanggal kerja hari ini dalam zona waktu Asia/Jakarta (memenuhi trigger trg_no_backdating)
  const todayStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const todayDate = new Date(todayStr);
  const currentMonthStr = todayStr.slice(0, 7);
  const monthStartStr = `${currentMonthStr}-01`;
  const [curYearNum, curMonthNum] = currentMonthStr.split('-').map(Number);
  // Awal bulan sebelumnya agar filter bulan lalu di Rekap Poin Tim juga memiliki karyawan aktif
  const monthStartDate = new Date(Date.UTC(curYearNum, curMonthNum - 2, 1));

  // Kata sandi standar untuk seluruh akun pengujian
  const defaultPasswordHash = await hashPassword('Password123!');

  // =========================================================================
  // 1. SEED USERS (Akun Resmi Sesuai Bagan Organisasi PT Dutamedia Mandiri Pratama)
  // =========================================================================
  console.log('👤 [1/6] Seeding & Sinkronisasi Akun Pengguna...');

  const usersData = [
    // Pucuk Pimpinan & System Admin
    {
      email: 'admin@dutamedia.com',
      fullName: 'Sistem Administrator',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'direktur@dutamedia.com',
      fullName: 'Hendra Wijaya',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    // Divisi Engineering
    {
      email: 'head.eng@dutamedia.com',
      fullName: 'Arif Budiman',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'lead.tech@dutamedia.com',
      fullName: 'Bambang Pratama',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'dev.frontend@dutamedia.com',
      fullName: 'Aditya Nugroho',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'dev.backend@dutamedia.com',
      fullName: 'Siti Rahma',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'calon.karyawan@dutamedia.com',
      fullName: 'Fajar Ramadhan',
      status: UserStatus.INVITED,
      passwordHash: null,
      preserveStatusOnUpdate: false, // Reset kembali ke INVITED saat seed dijalankan agar tautan undangan demo 72 jam selalu siap diuji
    },
    // Divisi Delivery
    {
      email: 'head.delivery@dutamedia.com',
      fullName: 'Dharma Putra',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'pm@dutamedia.com',
      fullName: 'Dimas Prakoso',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'qa@dutamedia.com',
      fullName: 'Nadia Kusuma',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'product@dutamedia.com',
      fullName: 'Bagas Saputra',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    // Divisi Operations & Infrastructure
    {
      email: 'head.ops@dutamedia.com',
      fullName: 'Gunawan Setiawan',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'lead.creative@dutamedia.com',
      fullName: 'Rian Kurniawan',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'network.infra@dutamedia.com',
      fullName: 'Reza Mahendra',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'specialist.it@dutamedia.com',
      fullName: 'Gilang Ramadhan',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'it.support@dutamedia.com',
      fullName: 'Taufik Hidayat',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    // Divisi R&D & Technical Advisory
    {
      email: 'designer@dutamedia.com',
      fullName: 'Maya Putri',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    // Divisi Commercial (Sales Enablement & Presales)
    {
      email: 'head.sales@dutamedia.com',
      fullName: 'Lukman Hakim',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'sales.bd@dutamedia.com',
      fullName: 'Bayu Santoso',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    // Divisi Finance
    {
      email: 'finance@dutamedia.com',
      fullName: 'Ratna Sari',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'staff.finance@dutamedia.com',
      fullName: 'Intan Permata',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    // Divisi HRGA & Corporate Legal Administration
    {
      email: 'hrga@dutamedia.com',
      fullName: 'Dewi Lestari',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'ga@dutamedia.com',
      fullName: 'Eko Prasetyo',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    // Karyawan Magang / Intern (Paket #1 — tetap masuk divisi masing-masing, jabatan bersih tanpa kata "Intern")
    {
      email: 'intern.frontend@dutamedia.com',
      fullName: 'Raka Pratama',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
    {
      email: 'intern.finance@dutamedia.com',
      fullName: 'Nisa Amelia',
      status: UserStatus.ACTIVE,
      passwordHash: defaultPasswordHash,
      preserveStatusOnUpdate: false,
    },
  ];

  const userMap: Record<string, any> = {};
  const officialEmails = usersData.map((u) => u.email);

  // Bersihkan seluruh data dinamis/latihan demo agar setiap kali seed dijalankan kondisi kembali 100% bersih
  await prisma.overtimeReport.deleteMany({});
  await prisma.pointDispute.deleteMany({});
  await prisma.pointIntegrityAlert.deleteMany({});
  await prisma.pointLedgerEntry.deleteMany({});
  await prisma.monthlyPointClosing.deleteMany({});
  await prisma.workWeightExample.deleteMany({});
  await prisma.notification.deleteMany({});
  await prisma.correctionRequest.deleteMany({});
  await prisma.blockerTicket.deleteMany({});
  await prisma.complianceEvent.deleteMany({});
  await prisma.managerNote.deleteMany({});
  await prisma.temporaryReviewerAssignment.deleteMany({});
  await prisma.leaveRequest.deleteMany({});
  await prisma.boundedExemption.deleteMany({});
  await prisma.policy.deleteMany({});
  await prisma.policyOwnerAssignment.deleteMany({});

  // Hapus akun tambahan di luar 25 akun resmi seed (mis. budi.santoso@dutamedia.com hasil latihan Babak 1)
  const extraUsers = await prisma.user.findMany({
    where: { email: { notIn: officialEmails } },
    select: { id: true },
  });
  if (extraUsers.length > 0) {
    const extraIds = extraUsers.map((u) => u.id);
    await prisma.session.deleteMany({ where: { userId: { in: extraIds } } });
    await prisma.userInvitation.deleteMany({ where: { userId: { in: extraIds } } });
    await prisma.overtimeReport.deleteMany({ where: { userId: { in: extraIds } } });
    await prisma.dailyAccountabilityRecord.deleteMany({ where: { userId: { in: extraIds } } });
    await prisma.organizationalAssignment.deleteMany({ where: { userId: { in: extraIds } } });
    await prisma.projectAuthorityMapping.deleteMany({
      where: {
        OR: [
          { projectManagerId: { in: extraIds } },
          { escalationReviewerId: { in: extraIds } },
        ],
      },
    });
    await prisma.blockerCategoryOwner.deleteMany({ where: { ownerUserId: { in: extraIds } } });
    await prisma.user.deleteMany({ where: { id: { in: extraIds } } });
  }

  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {
        fullName: u.fullName,
        ...(!u.preserveStatusOnUpdate && {
          status: u.status,
          passwordHash: u.passwordHash,
        }),
      },
      create: {
        email: u.email,
        fullName: u.fullName,
        status: u.status,
        passwordHash: u.passwordHash,
      },
    });
    userMap[u.email] = user;
  }

  const adminUser = userMap['admin@dutamedia.com'];
  const direkturUser = userMap['direktur@dutamedia.com'];
  const headEngUser = userMap['head.eng@dutamedia.com'];
  const techLeadUser = userMap['lead.tech@dutamedia.com'];
  const frontendUser = userMap['dev.frontend@dutamedia.com'];
  const backendUser = userMap['dev.backend@dutamedia.com'];
  const newHireUser = userMap['calon.karyawan@dutamedia.com'];
  const headDeliveryUser = userMap['head.delivery@dutamedia.com'];
  const pmUser = userMap['pm@dutamedia.com'];
  const qaUser = userMap['qa@dutamedia.com'];
  const productManagerUser = userMap['product@dutamedia.com'];
  const headOpsUser = userMap['head.ops@dutamedia.com'];
  const opsSupvUser = userMap['lead.creative@dutamedia.com'];
  const networkInfraUser = userMap['network.infra@dutamedia.com'];
  const specialistItUser = userMap['specialist.it@dutamedia.com'];
  const itSupportUser = userMap['it.support@dutamedia.com'];
  const rndPrincipalUser = userMap['designer@dutamedia.com'];
  const headSalesUser = userMap['head.sales@dutamedia.com'];
  const salesBdUser = userMap['sales.bd@dutamedia.com'];
  const financeUser = userMap['finance@dutamedia.com'];
  const staffFinanceUser = userMap['staff.finance@dutamedia.com'];
  const hrgaUser = userMap['hrga@dutamedia.com'];
  const gaUser = userMap['ga@dutamedia.com'];
  const internFrontendUser = userMap['intern.frontend@dutamedia.com'];
  const internFinanceUser = userMap['intern.finance@dutamedia.com'];

  const internEndDate = new Date(todayDate);
  internEndDate.setDate(internEndDate.getDate() + 90);

  // =========================================================================
  // 2. SEED ORGANIZATIONAL ASSIGNMENTS (Pohon Hierarki Resmi PT Dutamedia)
  // =========================================================================
  console.log('🏢 [2/6] Menyinkronkan Struktur Organisasi & Hierarki Pelaporan...');

  const orgAssignments = [
    // Pucuk Pimpinan & System Admin
    {
      userId: direkturUser.id,
      jobTitle: 'Chief Executive Officer (CEO)',
      role: CanonicalRole.CEO_MANAGEMENT,
      function: CanonicalFunction.Management,
      directManagerId: null,
      effectiveDate: monthStartDate,
      assignmentReason: 'Executive Leadership governance PT Dutamedia Mandiri Pratama',
      createdByUserId: adminUser.id,
    },
    {
      userId: adminUser.id,
      jobTitle: 'Infrastructure & System Administrator',
      role: CanonicalRole.SYSTEM_ADMIN,
      function: CanonicalFunction.OperationsInfrastructure,
      directManagerId: null,
      effectiveDate: monthStartDate,
      assignmentReason: 'System Administration & SecOps governance',
      createdByUserId: adminUser.id,
    },
    // 1. Divisi Engineering: Head of Engineering membawahi sejajar Tech Lead 1 & para Developer
    {
      userId: headEngUser.id,
      jobTitle: 'Head of Engineering',
      role: CanonicalRole.HEAD,
      function: CanonicalFunction.Engineering,
      directManagerId: direkturUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penetapan Kepala Divisi Engineering PT Dutamedia Mandiri Pratama',
      createdByUserId: adminUser.id,
    },
    {
      userId: techLeadUser.id,
      jobTitle: 'Technical Lead 1',
      role: CanonicalRole.SUPERVISOR,
      function: CanonicalFunction.Engineering,
      directManagerId: headEngUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan Technical Lead 1 (sejajar di bawah Head of Engineering)',
      createdByUserId: adminUser.id,
    },
    {
      userId: frontendUser.id,
      jobTitle: 'Frontend Developer',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.Engineering,
      directManagerId: headEngUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan Frontend Developer (sejajar di bawah Head of Engineering)',
      createdByUserId: hrgaUser.id,
    },
    {
      userId: backendUser.id,
      jobTitle: 'Backend Developer',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.Engineering,
      directManagerId: headEngUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan Backend Developer (sejajar di bawah Head of Engineering)',
      createdByUserId: hrgaUser.id,
    },
    {
      userId: newHireUser.id,
      jobTitle: 'Junior Developer',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.Engineering,
      directManagerId: headEngUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Onboarding Junior Developer di bawah Head of Engineering',
      createdByUserId: hrgaUser.id,
    },
    // 2. Divisi Delivery: Head of Delivery membawahi sejajar Project Manager 1 & QA Specialist
    {
      userId: headDeliveryUser.id,
      jobTitle: 'Head of Delivery',
      role: CanonicalRole.HEAD,
      function: CanonicalFunction.Delivery,
      directManagerId: direkturUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penetapan Kepala Divisi Delivery PT Dutamedia Mandiri Pratama',
      createdByUserId: adminUser.id,
    },
    {
      userId: pmUser.id,
      jobTitle: 'Project Manager 1',
      role: CanonicalRole.PROJECT_MANAGER,
      function: CanonicalFunction.Delivery,
      directManagerId: headDeliveryUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan Project Manager 1 di bawah Head of Delivery',
      createdByUserId: adminUser.id,
    },
    {
      userId: qaUser.id,
      jobTitle: 'Software Quality Assurance Specialist',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.Delivery,
      directManagerId: headDeliveryUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan Software QA Specialist di bawah Head of Delivery',
      createdByUserId: hrgaUser.id,
    },
    {
      userId: productManagerUser.id,
      jobTitle: 'Product Manager',
      role: CanonicalRole.PROJECT_MANAGER,
      function: CanonicalFunction.Delivery,
      directManagerId: headDeliveryUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan Product Manager di bawah Head of Delivery',
      createdByUserId: adminUser.id,
    },
    // 3. Divisi Operations & Infrastructure: Head of Ops membawahi Ops Supervisor & tim spesialis IT/Jaringan
    {
      userId: headOpsUser.id,
      jobTitle: 'Head of Operations & Infrastructure',
      role: CanonicalRole.HEAD,
      function: CanonicalFunction.OperationsInfrastructure,
      directManagerId: direkturUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penetapan Kepala Divisi Operations & Infrastructure',
      createdByUserId: adminUser.id,
    },
    {
      userId: opsSupvUser.id,
      jobTitle: 'Operations Supervisor',
      role: CanonicalRole.SUPERVISOR,
      function: CanonicalFunction.OperationsInfrastructure,
      directManagerId: headOpsUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan Operations Supervisor di bawah Head of Operations & Infrastructure',
      createdByUserId: adminUser.id,
    },
    {
      userId: networkInfraUser.id,
      jobTitle: 'Network & Infrastructure Engineer',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.OperationsInfrastructure,
      directManagerId: headOpsUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan Network & Infrastructure Engineer di bawah Head of Operations & Infrastructure',
      createdByUserId: hrgaUser.id,
    },
    {
      userId: specialistItUser.id,
      jobTitle: 'IT Systems & Cloud Specialist',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.OperationsInfrastructure,
      directManagerId: headOpsUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan IT Systems & Cloud Specialist di bawah Head of Operations & Infrastructure',
      createdByUserId: hrgaUser.id,
    },
    {
      userId: itSupportUser.id,
      jobTitle: 'IT Technical Support',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.OperationsInfrastructure,
      directManagerId: headOpsUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan IT Technical Support di bawah Head of Operations & Infrastructure',
      createdByUserId: hrgaUser.id,
    },
    // 4. Divisi R&D & Technical Advisory: Principal Engineer melapor ke CEO
    {
      userId: rndPrincipalUser.id,
      jobTitle: 'Principal Engineer (R&D & Technical Advisory)',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.RnD,
      directManagerId: direkturUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan Principal Engineer — R&D & Technical Advisory',
      createdByUserId: hrgaUser.id,
    },
    // 5. Divisi Commercial: Head of Sales Enablement & Presales melapor ke CEO & membawahi Business Development
    {
      userId: headSalesUser.id,
      jobTitle: 'Head of Sales Enablement & Presales',
      role: CanonicalRole.HEAD,
      function: CanonicalFunction.SalesEnablementPresales,
      directManagerId: direkturUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penetapan Head of Sales Enablement & Presales (Commercial)',
      createdByUserId: adminUser.id,
    },
    {
      userId: salesBdUser.id,
      jobTitle: 'Business Development Executive',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.SalesEnablementPresales,
      directManagerId: headSalesUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan Business Development Executive di bawah Head of Sales Enablement & Presales',
      createdByUserId: hrgaUser.id,
    },
    // 6. Divisi Finance: Senior Finance Staff melapor ke CEO & membawahi Staff Finance
    {
      userId: financeUser.id,
      jobTitle: 'Senior Finance Staff',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.Finance,
      directManagerId: direkturUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan Senior Finance Staff',
      createdByUserId: hrgaUser.id,
    },
    {
      userId: staffFinanceUser.id,
      jobTitle: 'Finance & Invoicing Staff',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.Finance,
      directManagerId: financeUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan Finance & Invoicing Staff di bawah Senior Finance Staff',
      createdByUserId: hrgaUser.id,
    },
    // 7. Divisi HRGA & Corporate Legal Administration
    {
      userId: hrgaUser.id,
      jobTitle: 'HRGA & Corporate Legal Administration',
      role: CanonicalRole.HRGA,
      function: CanonicalFunction.HRGA,
      directManagerId: direkturUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penetapan HRGA & Corporate Legal Administration',
      createdByUserId: adminUser.id,
    },
    {
      userId: gaUser.id,
      jobTitle: 'General Affairs (GA) Officer',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.HRGA,
      directManagerId: hrgaUser.id,
      effectiveDate: monthStartDate,
      assignmentReason: 'Penugasan General Affairs (GA) Officer di bawah HRGA & Corporate Legal',
      createdByUserId: hrgaUser.id,
    },
    // Karyawan Magang (Intern) — nama jabatan bersih tanpa kata "Intern", wajib memiliki endDate
    {
      userId: internFrontendUser.id,
      jobTitle: 'Frontend Developer',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.Engineering,
      employmentStatus: EmploymentStatus.INTERN,
      directManagerId: headEngUser.id,
      effectiveDate: monthStartDate,
      endDate: internEndDate,
      assignmentReason: 'Penempatan program magang Divisi Engineering (berakhir otomatis sesuai jadwal magang)',
      createdByUserId: hrgaUser.id,
    },
    {
      userId: internFinanceUser.id,
      jobTitle: 'Finance Staff',
      role: CanonicalRole.EMPLOYEE,
      function: CanonicalFunction.Finance,
      employmentStatus: EmploymentStatus.INTERN,
      directManagerId: financeUser.id,
      effectiveDate: monthStartDate,
      endDate: internEndDate,
      assignmentReason: 'Penempatan program magang Divisi Finance (berakhir otomatis sesuai jadwal magang)',
      createdByUserId: hrgaUser.id,
    },
  ];

  for (const assignment of orgAssignments) {
    const targetEmploymentStatus = (assignment as any).employmentStatus || EmploymentStatus.PERMANENT;
    const targetPointTargetTier = resolveDefaultPointTargetTier(
      assignment.role,
      targetEmploymentStatus,
      assignment.jobTitle,
    );
    const targetEndDate = (assignment as any).endDate ?? null;
    const allRows = await prisma.organizationalAssignment.findMany({
      where: { userId: assignment.userId },
      orderBy: [{ endDate: 'asc' }, { effectiveDate: 'desc' }],
    });

    if (allRows.length === 0) {
      const createdOrg = await prisma.organizationalAssignment.create({
        data: {
          ...assignment,
          effectiveDate: todayDate,
          employmentStatus: targetEmploymentStatus,
          pointTargetTier: targetPointTargetTier,
          endDate: targetEndDate,
        },
      });
      await prisma.organizationalAssignment.update({
        where: { id: createdOrg.id },
        data: { effectiveDate: assignment.effectiveDate },
      });
    } else {
      const [primaryRow, ...extraRows] = allRows;
      await prisma.organizationalAssignment.update({
        where: { id: primaryRow.id },
        data: {
          jobTitle: assignment.jobTitle,
          role: assignment.role,
          function: assignment.function,
          employmentStatus: targetEmploymentStatus,
          pointTargetTier: targetPointTargetTier,
          directManagerId: assignment.directManagerId,
          effectiveDate: assignment.effectiveDate,
          endDate: targetEndDate,
          assignmentReason: assignment.assignmentReason,
        },
      });
      if (extraRows.length > 0) {
        await prisma.organizationalAssignment.deleteMany({
          where: { id: { in: extraRows.map((r) => r.id) } },
        });
      }
    }
  }

  // Rapikan akun uji tambahan (misal karyawan.baru@dutamedia.com jika ada di DB) agar memiliki atasan Head of Engineering
  const extraTestUser = await prisma.user.findUnique({
    where: { email: 'karyawan.baru@dutamedia.com' },
  });
  if (extraTestUser) {
    await prisma.organizationalAssignment.updateMany({
      where: { userId: extraTestUser.id, endDate: null, directManagerId: null },
      data: { directManagerId: headEngUser.id },
    });
  }

  // =========================================================================
  // 3. SEED POLICIES (Master Kebijakan Resmi Perusahaan)
  // =========================================================================
  console.log('📜 [3/6] Seeding Kebijakan Operasional...');

  const policiesData = [
    {
      category: PolicyCategory.CHECKIN_TIMING,
      configurationValues: {
        morningCutoff: '09:30',
        morningGracePeriodMinutes: 5,
        eodCutoff: '21:00',
        minCommitments: 1,
        maxCommitments: 3,
        timeZone: 'Asia/Jakarta',
      },
      effectiveDate: monthStartDate,
      createdByUserId: adminUser.id,
    },
    {
      category: PolicyCategory.HOLIDAY_WORK_POLICY,
      configurationValues: {
        holidayExpectedMorningOnTimeCutoff: '12:00',
        holidayExpectedMorningLockCutoff: '12:30',
        optionalWorkdayMorningLockCutoff: '21:00',
        holidayWorkExpectations: { divisions: [], roles: [], userIds: [] },
      },
      effectiveDate: monthStartDate,
      createdByUserId: adminUser.id,
    },
    {
      category: PolicyCategory.BLOCKER_SLA,
      configurationValues: {
        l1AcknowledgeTargetMinutes: 120,
        l2AutoEscalateMinutes: 240,
        emergencyChannels: ['EMAIL', 'IN_APP_CENTER'],
      },
      effectiveDate: monthStartDate,
      createdByUserId: adminUser.id,
    },
    {
      category: PolicyCategory.COMPLIANCE_THRESHOLD,
      configurationValues: {
        consecutiveMissedThresholdDays: 3,
        escalationRecipientRole: 'HRGA',
      },
      effectiveDate: monthStartDate,
      createdByUserId: adminUser.id,
    },
    {
      category: PolicyCategory.COMMITMENT_QUOTA,
      configurationValues: {
        minCommitmentsPerDay: 0,
        maxCommitmentsPerDay: 3,
        zeroCommitmentRequiresReason: true,
        divisionCommitmentLimits: {
          Engineering: { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 },
          Quality: { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 },
          OperationsInfrastructure: { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 },
          RnD: { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 },
          Delivery: { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 },
          BusinessDevelopment: { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 },
          SalesEnablementPresales: { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 },
          Finance: { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 },
          HRGA: { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 },
          Management: { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 },
        },
      },
      effectiveDate: monthStartDate,
      createdByUserId: adminUser.id,
    },
    {
      category: PolicyCategory.CORRECTION_WINDOW,
      configurationValues: {
        morningCorrectionWindowHours: 24,
        eodCorrectionWindowHours: 48,
        requireManagerApproval: true,
      },
      effectiveDate: monthStartDate,
      createdByUserId: adminUser.id,
    },
    {
      category: PolicyCategory.NOTIFICATION_REMINDER_THRESHOLD,
      configurationValues: {
        morningReminderMinutesBefore: 60,
        eodReminderMinutesBefore: 60,
        slaWarningPercent: 75,
      },
      effectiveDate: monthStartDate,
      createdByUserId: adminUser.id,
    },
    {
      category: PolicyCategory.POINT_SYSTEM,
      configurationValues: {
        ...CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM],
        pointsEffectiveStartDate: monthStartStr,
      },
      effectiveDate: monthStartDate,
      createdByUserId: adminUser.id,
    },
  ];

  for (const pol of policiesData) {
    const existing = await prisma.policy.findFirst({
      where: { category: pol.category, endDate: null },
    });
    if (!existing) {
      const createdPol = await prisma.policy.create({
        data: {
          ...pol,
          effectiveDate: todayDate,
        },
      });
      await prisma.policy.update({
        where: { id: createdPol.id },
        data: { effectiveDate: pol.effectiveDate },
      });
    }
  }

  // =========================================================================
  // 3b. SEED POLICY OWNER ASSIGNMENTS (Baseline Authorized Policy Owners BR-15 & FR-34)
  // =========================================================================
  console.log('🛡️ [3b/6] Menugaskan Pemilik Kebijakan Resmi (Direktur, Admin, HRGA untuk 8 Kategori)...');
  const allPolicyCategories = [
    PolicyCategory.CHECKIN_TIMING,
    PolicyCategory.HOLIDAY_WORK_POLICY,
    PolicyCategory.BLOCKER_SLA,
    PolicyCategory.COMPLIANCE_THRESHOLD,
    PolicyCategory.COMMITMENT_QUOTA,
    PolicyCategory.CORRECTION_WINDOW,
    PolicyCategory.NOTIFICATION_REMINDER_THRESHOLD,
    PolicyCategory.POINT_SYSTEM,
  ];
  const initialOwnerIds = [direkturUser.id, adminUser.id, hrgaUser.id];

  for (const category of allPolicyCategories) {
    for (const ownerUserId of initialOwnerIds) {
      const existing = await prisma.policyOwnerAssignment.findFirst({
        where: {
          userId: ownerUserId,
          policyCategory: category,
          OR: [{ endDate: null }, { endDate: { gte: todayDate } }],
        },
      });
      if (!existing) {
        await prisma.policyOwnerAssignment.create({
          data: {
            userId: ownerUserId,
            policyCategory: category,
            effectiveDate: todayDate,
            createdByUserId: direkturUser.id,
          },
        });
      }
    }
  }

  // =========================================================================
  // 3c. SEED CONTOH BOBOT PEKERJAAN DIVISI (WorkWeightExample)
  // =========================================================================
  console.log('📊 [3c/6] Seeding Contoh Bobot Pekerjaan per Divisi (Low / Medium / High / Very High)...');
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

  // =========================================================================
  // 4. SEED COMPANY HOLIDAYS 2026 (Baseline Hari Libur Nasional)
  // =========================================================================
  console.log('📅 [4/6] Seeding Kalender Libur Nasional 2026...');

  const holidays2026 = [
    { date: new Date('2026-01-01'), name: 'Tahun Baru Masehi 2026' },
    { date: new Date('2026-01-16'), name: 'Isra Mi’raj Nabi Muhammad SAW' },
    { date: new Date('2026-02-17'), name: 'Tahun Baru Imlek 2577 Kongzili' },
    { date: new Date('2026-03-20'), name: 'Hari Raya Idul Fitri 1447 H (Hari Pertama)' },
    { date: new Date('2026-03-21'), name: 'Hari Raya Idul Fitri 1447 H (Hari Kedua)' },
    { date: new Date('2026-03-22'), name: 'Hari Suci Nyepi (Tahun Baru Saka 1948)' },
    { date: new Date('2026-04-03'), name: 'Wafat Yesus Kristus (Jumat Agung)' },
    { date: new Date('2026-05-01'), name: 'Hari Buruh Internasional' },
    { date: new Date('2026-05-14'), name: 'Kenaikan Yesus Kristus' },
    { date: new Date('2026-05-27'), name: 'Hari Raya Idul Adha 1447 H' },
    { date: new Date('2026-05-31'), name: 'Hari Raya Waisak 2570 BE' },
    { date: new Date('2026-06-01'), name: 'Hari Lahir Pancasila' },
    { date: new Date('2026-06-16'), name: 'Tahun Baru Islam 1448 H' },
    { date: new Date('2026-08-17'), name: 'Hari Kemerdekaan Republik Indonesia ke-81' },
    { date: new Date('2026-08-25'), name: 'Maulid Nabi Muhammad SAW' },
    { date: new Date('2026-12-25'), name: 'Hari Raya Natal' },
  ];

  for (const h of holidays2026) {
    await prisma.companyHoliday.upsert({
      where: { holidayDate: h.date },
      update: { holidayName: h.name },
      create: {
        holidayDate: h.date,
        holidayName: h.name,
        createdByUserId: adminUser.id,
      },
    });
  }

  // =========================================================================
  // 5. SEED PROJECT AUTHORITIES & INVITATION SIMULASI
  // =========================================================================
  console.log('🚀 [5/6] Seeding Pemetaan Kewenangan Proyek (Project Authority) & Token Undangan...');

  const projectsCatalog = [
    {
      projectCode: 'WP-CORE',
      projectName: 'WorkPulse Platform Core 2026',
      projectManagerId: techLeadUser.id,
      escalationReviewerId: headEngUser.id,
      involvedFunction: CanonicalFunction.Engineering,
      involvedFunctions: [CanonicalFunction.Engineering],
      assignmentReason: 'Kepemimpinan teknis proyek WorkPulse Core oleh Technical Lead 1 (Bambang Pratama)',
    },
    {
      projectCode: 'PRJ-CORE',
      projectName: 'Core Banking Settlement Engine',
      projectManagerId: techLeadUser.id,
      escalationReviewerId: headEngUser.id,
      involvedFunction: CanonicalFunction.Engineering,
      involvedFunctions: [CanonicalFunction.Engineering],
      assignmentReason: 'Kepemimpinan teknis proyek Core Banking oleh Technical Lead 1 (Bambang Pratama)',
    },
    {
      projectCode: 'PRJ-PORTAL',
      projectName: 'Dutamedia Client Portal v2.4',
      projectManagerId: pmUser.id,
      escalationReviewerId: headDeliveryUser.id,
      involvedFunction: CanonicalFunction.Delivery,
      involvedFunctions: [CanonicalFunction.Delivery, CanonicalFunction.Engineering],
      assignmentReason: 'Kepemimpinan manajemen proyek Client Portal oleh Project Manager 1 (Dimas Prakoso)',
    },
    {
      projectCode: 'PRJ-MOBILE',
      projectName: 'Customer SuperApp Mobile',
      projectManagerId: pmUser.id,
      escalationReviewerId: headDeliveryUser.id,
      involvedFunction: CanonicalFunction.Delivery,
      involvedFunctions: [CanonicalFunction.Delivery, CanonicalFunction.Engineering],
      assignmentReason: 'Kepemimpinan manajemen proyek SuperApp Mobile oleh Project Manager 1 (Dimas Prakoso)',
    },
  ];

  for (const prj of projectsCatalog) {
    const existingPa = await prisma.projectAuthorityMapping.findFirst({
      where: { projectCode: prj.projectCode, endDate: null },
    });
    if (!existingPa) {
      const createdPa = await prisma.projectAuthorityMapping.create({
        data: {
          ...prj,
          effectiveDate: todayDate,
          createdByUserId: adminUser.id,
        },
      });
      await prisma.projectAuthorityMapping.update({
        where: { id: createdPa.id },
        data: { effectiveDate: monthStartDate },
      });
    } else {
      await prisma.projectAuthorityMapping.update({
        where: { id: existingPa.id },
        data: {
          projectName: prj.projectName,
          projectManagerId: prj.projectManagerId,
          escalationReviewerId: prj.escalationReviewerId,
          involvedFunction: prj.involvedFunction,
          involvedFunctions: prj.involvedFunctions,
          effectiveDate: monthStartDate,
          assignmentReason: prj.assignmentReason,
        },
      });
    }
  }

  // =========================================================================
  // 5b-2. SEED MASTER DATA KATEGORI & DAMPAK BLOCKER DINAMIS (Gelombang 2)
  //       Menggunakan upsert dengan update: {} agar kustomisasi Admin tidak tertimpa.
  // =========================================================================
  console.log('🏷️  [5b-2/6] Menyinkronkan Master Kategori & Dampak Blocker...');

  for (const cat of DEFAULT_BLOCKER_CATEGORIES) {
    await prisma.blockerCategory.upsert({
      where: { code: cat.code },
      update: {},
      create: {
        code: cat.code,
        groupName: cat.groupName,
        groupOrder: cat.groupOrder,
        name: cat.name,
        examples: cat.examples,
        defaultDivision: cat.defaultDivision,
        defaultDivisionLabel: cat.defaultDivisionLabel,
        sortOrder: cat.sortOrder,
        isActive: true,
        isSystemDefault: cat.isSystemDefault,
        createdByUserId: adminUser.id,
      },
    });
  }

  for (const imp of DEFAULT_BLOCKER_IMPACTS) {
    await prisma.blockerImpactConfig.upsert({
      where: { code: imp.code },
      update: {},
      create: {
        code: imp.code,
        name: imp.name,
        meaning: imp.meaning,
        examples: imp.examples,
        sortOrder: imp.sortOrder,
        isActive: true,
        isSystemDefault: imp.isSystemDefault,
        createdByUserId: adminUser.id,
      },
    });
  }

  // =========================================================================
  // 5c. SEED PENANGGUNG JAWAB KATEGORI KENDALA (DEC-017 / Tahap 2B)
  //     Penunjukan resmi per kategori. Bila cuti, tiket hanya naik ke atasan (DEC-014).
  // =========================================================================
  console.log('🧭 [5c/6] Menetapkan Penanggung Jawab Kategori Kendala Resmi...');

  const categoryOwnerPlan: { type: BlockerType; owner: any; reason: string }[] = [
    { type: BlockerType.TECHNICAL, owner: techLeadUser, reason: 'Technical Lead menjadi penanggung jawab kendala Teknis & Kode Program' },
    { type: BlockerType.INFRA, owner: networkInfraUser, reason: 'Network & Infrastructure menjadi penanggung jawab kendala Server & Rilis Sistem' },
    { type: BlockerType.HOSTING_DOMAIN, owner: specialistItUser, reason: 'Specialist IT memegang akun hosting, cloud, dan domain' },
    { type: BlockerType.ACCESS_SECURITY, owner: itSupportUser, reason: 'IT Support menangani akses dan akun kerja harian' },
    { type: BlockerType.NETWORK, owner: networkInfraUser, reason: 'Network & Infrastructure menjadi penanggung jawab Jaringan & Koneksi' },
    { type: BlockerType.WORK_DEVICE, owner: itSupportUser, reason: 'IT Support menangani Perangkat Kerja' },
    { type: BlockerType.OFFICE_FACILITY, owner: gaUser, reason: 'Tim GA menangani Fasilitas & Sarana Kantor' },
    { type: BlockerType.FINANCE, owner: staffFinanceUser, reason: 'Tim Finance menangani Keuangan & Pembayaran' },
    { type: BlockerType.CLIENT, owner: salesBdUser, reason: 'Sales/Business Development menangani calon klien dan tahap penawaran (kendala proyek berjalan tetap ke pimpinan proyek)' },
  ];

  for (const plan of categoryOwnerPlan) {
    const existingOwner = await prisma.blockerCategoryOwner.findFirst({
      where: { blockerType: plan.type, endDate: null },
    });
    if (!existingOwner) {
      await prisma.blockerCategoryOwner.create({
        data: {
          blockerType: plan.type,
          ownerUserId: plan.owner.id,
          effectiveDate: todayDate,
          assignmentReason: plan.reason,
          createdByUserId: adminUser.id,
        },
      });
    } else if (existingOwner.ownerUserId !== plan.owner.id) {
      await prisma.blockerCategoryOwner.update({
        where: { id: existingOwner.id },
        data: { ownerUserId: plan.owner.id, assignmentReason: plan.reason },
      });
    }
  }

  // 5b. Token Undangan 72 Jam untuk Calon Karyawan
  if (newHireUser.status === UserStatus.INVITED) {
    await prisma.session.deleteMany({ where: { userId: newHireUser.id } });
    const rawActivationToken = 'wp_seed_invite_token_72h_demo_secret';
    const tokenHash = crypto.createHash('sha256').update(rawActivationToken).digest('hex');
    const freshExpiry = new Date(Date.now() + 72 * 60 * 60 * 1000);

    await prisma.userInvitation.upsert({
      where: { tokenHash },
      update: {
        userId: newHireUser.id,
        status: 'PENDING',
        expiresAt: freshExpiry,
        usedAt: null,
        revokedAt: null,
        revocationReason: null,
      },
      create: {
        userId: newHireUser.id,
        tokenHash,
        status: 'PENDING',
        expiresAt: freshExpiry,
        createdByUserId: hrgaUser.id,
      },
    });
  }

  // =========================================================================
  // 6. SEED REKOR AKTIVITAS HARI INI (Sample Records untuk UI & E2E)
  // =========================================================================
  console.log('📊 [6/6] Menyinkronkan Rekor Harian, Blocker Proyek & Pengajuan Cuti...');

  const workDate = todayDate;

  // Pastikan rekaman Hari H Aditya Nugroho juga di-reset ulang ke baseline awal sebelum dibuat kembali
  const existingAdityaToday = await prisma.dailyAccountabilityRecord.findUnique({
    where: {
      userId_workDate: {
        userId: frontendUser.id,
        workDate,
      },
    },
    select: { id: true },
  });
  if (existingAdityaToday) {
    await prisma.dailyAccountabilityRecord.delete({ where: { id: existingAdityaToday.id } });
  }

  // 6a. Daily Accountability Record untuk Frontend Dev (Aditya Nugroho)
  const existingDaily = await prisma.dailyAccountabilityRecord.findUnique({
    where: {
      userId_workDate: {
        userId: frontendUser.id,
        workDate,
      },
    },
    include: { commitments: true },
  });

  if (!existingDaily) {
    const daily = await prisma.dailyAccountabilityRecord.create({
      data: {
        userId: frontendUser.id,
        workDate,
        orgContextSnapshot: {
          department: 'Engineering',
          jobTitle: 'Frontend Developer',
          managerName: 'Arif Budiman',
          commitmentMeta: {
            1: { projectCode: 'WP-CORE', linkedBlockerId: null },
            2: { projectCode: 'WP-CORE', linkedBlockerId: null },
          },
        },
        policySnapshot: {
          morningCutoff: '09:30',
          maxCommitments: 3,
        },
        morningSubmittedAt: new Date(),
        morningTiming: TimingStatus.ON_TIME,
        initialDailyStatus: DailyRiskStatus.AMBER,
        commitments: {
          create: [
            {
              sequenceNo: 1,
              taskText: 'Menyelesaikan implementasi UI navigasi mobile responsive',
              initialRisk: CommitmentRisk.GREEN,
              weight: WorkWeight.MEDIUM,
              priorityLevel: TaskPriorityLevel.NORMAL,
              isMorningLocked: true,
            },
            {
              sequenceNo: 2,
              taskText: 'Investigasi kegagalan memory build runner pada pipeline frontend',
              initialRisk: CommitmentRisk.AMBER,
              knownBlockerNote: 'Runner pipeline sering OOM saat minify chunk besar',
              supportNeeded: 'Bantuan akses root SSH ke server runner CI',
              weight: WorkWeight.HIGH,
              priorityLevel: TaskPriorityLevel.HIGH,
              isMorningLocked: true,
            },
          ],
        },
      },
      include: { commitments: true },
    });

    const targetCommitment = daily.commitments.find((c) => c.sequenceNo === 2);
    await prisma.blockerTicket.create({
      data: {
        raisedByUserId: frontendUser.id,
        linkedCommitmentId: targetCommitment?.id,
        type: BlockerType.TECHNICAL,
        severity: BlockerSeverity.HIGH,
        impact: BlockerImpact.TASK,
        impacts: [BlockerImpact.TASK, BlockerImpact.MILESTONE],
        description:
          '[CI Runner Out Of Memory (OOM)] CI runner mengalami Out Of Memory (OOM) saat proses bundle minification',
        ownerNeededType: AuthorityContext.PROJECT_AUTHORITY,
        assignedOwnerId: techLeadUser.id,
        projectCodeReference: 'WP-CORE',
        status: 'OPEN',
        targetResolutionAt: new Date(Date.now() + 4 * 3600 * 1000),
      },
    });
  } else {
    // Pastikan orgContextSnapshot pada rekaman hari ini selaras dengan proyek WP-CORE & Head of Engineering
    const currentSnap = (existingDaily.orgContextSnapshot as Record<string, any>) || {};
    const existingMeta = currentSnap.commitmentMeta || {};
    const updatedMeta: Record<number, any> = { ...existingMeta };
    for (const c of existingDaily.commitments) {
      if (!updatedMeta[c.sequenceNo]?.projectCode) {
        updatedMeta[c.sequenceNo] = {
          ...(updatedMeta[c.sequenceNo] || {}),
          projectCode: 'WP-CORE',
        };
      }
    }
    await prisma.dailyAccountabilityRecord.update({
      where: { id: existingDaily.id },
      data: {
        orgContextSnapshot: {
          ...currentSnap,
          department: 'Engineering',
          jobTitle: 'Frontend Developer',
          managerName: 'Arif Budiman',
          commitmentMeta: updatedMeta,
        },
      },
    });
  }

  // =========================================================================
  // 6a-2. SEED REKOR HARI KERJA KEMARIN (H-2 & H-1) UNTUK PENGUJIAN NYATA
  //       Memastikan "Prioritas Kemarin Sore" & "Draf Pekerjaan Berlanjut"
  //       langsung muncul dan bisa diuji nyata di halaman Komitmen Pagi.
  // =========================================================================
  const holidayStrSet = new Set(holidays2026.map((h) => h.date.toISOString().split('T')[0]));
  const getPreviousWorkdayDate = (fromDate: Date): Date => {
    const scan = new Date(fromDate.getTime());
    scan.setUTCDate(scan.getUTCDate() - 1);
    for (let i = 0; i < 30; i++) {
      const day = scan.getUTCDay();
      const ds = scan.toISOString().split('T')[0];
      if (day !== 0 && day !== 6 && !holidayStrSet.has(ds)) {
        return new Date(ds);
      }
      scan.setUTCDate(scan.getUTCDate() - 1);
    }
    const fallback = new Date(fromDate.getTime());
    fallback.setUTCDate(fallback.getUTCDate() - 1);
    return new Date(fallback.toISOString().split('T')[0]);
  };

  interface PastCommitmentSeedSpec {
    sequenceNo: number;
    taskText: string;
    referenceLink?: string | null;
    initialRisk: CommitmentRisk;
    knownBlockerNote?: string | null;
    supportNeeded?: string | null;
    isCarryOver?: boolean;
    carryOverDaysCount?: number;
    originCommitmentId?: string | null;
    outcome: CommitmentOutcome;
    outcomeReason?: string | null;
    continuation: ContinuationStatus;
    continuationReason?: string | null;
    weight?: WorkWeight;
    approvedWeight?: WorkWeight | null;
    priorityLevel?: TaskPriorityLevel;
  }

  async function upsertPastDailyRecordBypassTrigger(params: {
    userId: string;
    workDate: Date;
    orgContextSnapshot: Record<string, any>;
    initialDailyStatus: DailyRiskStatus;
    finalDailyStatus: DailyRiskStatus;
    morningSubmittedAt: Date;
    eodSubmittedAt: Date;
    commitments: PastCommitmentSeedSpec[];
  }) {
    const { userId, workDate: targetWorkDate } = params;
    let record = await prisma.dailyAccountabilityRecord.findUnique({
      where: { userId_workDate: { userId, workDate: targetWorkDate } },
      include: { commitments: { orderBy: { sequenceNo: 'asc' } } },
    });

    const dummyFutureDate = new Date('2099-12-31');

    if (!record) {
      const orphanDummy = await prisma.dailyAccountabilityRecord.findUnique({
        where: { userId_workDate: { userId, workDate: dummyFutureDate } },
        select: { id: true },
      });
      if (orphanDummy) {
        await prisma.dailyAccountabilityRecord.delete({ where: { id: orphanDummy.id } });
      }

      // Insert sementara pada tanggal masa depan untuk melewati trigger anti-backdating, lalu update ke H-1/H-2
      const created = await prisma.dailyAccountabilityRecord.create({
        data: {
          userId,
          workDate: dummyFutureDate,
          orgContextSnapshot: params.orgContextSnapshot,
          policySnapshot: { morningCutoff: '09:30', maxCommitments: 3 },
          morningSubmittedAt: params.morningSubmittedAt,
          eodSubmittedAt: params.eodSubmittedAt,
          morningTiming: TimingStatus.ON_TIME,
          eodTiming: TimingStatus.ON_TIME,
          initialDailyStatus: params.initialDailyStatus,
          finalDailyStatus: params.finalDailyStatus,
          commitments: {
            create: params.commitments.map((c) => ({
              sequenceNo: c.sequenceNo,
              taskText: c.taskText,
              referenceLink: c.referenceLink ?? null,
              initialRisk: c.initialRisk,
              knownBlockerNote: c.knownBlockerNote ?? null,
              supportNeeded: c.supportNeeded ?? null,
              isCarryOver: Boolean(c.isCarryOver),
              carryOverDaysCount: c.carryOverDaysCount ?? 0,
              originCommitmentId: c.originCommitmentId ?? null,
              outcome: c.outcome,
              outcomeReason: c.outcomeReason ?? null,
              continuation: c.continuation,
              continuationReason: c.continuationReason ?? null,
              weight: c.weight ?? WorkWeight.MEDIUM,
              approvedWeight: c.approvedWeight ?? null,
              priorityLevel: c.priorityLevel ?? TaskPriorityLevel.NORMAL,
              isMorningLocked: true,
              isEodLocked: true,
            })),
          },
        },
      });

      await prisma.dailyAccountabilityRecord.update({
        where: { id: created.id },
        data: { workDate: targetWorkDate },
      });

      record = await prisma.dailyAccountabilityRecord.findUniqueOrThrow({
        where: { id: created.id },
        include: { commitments: { orderBy: { sequenceNo: 'asc' } } },
      });
    } else {
      await prisma.dailyAccountabilityRecord.update({
        where: { id: record.id },
        data: {
          orgContextSnapshot: params.orgContextSnapshot,
          morningSubmittedAt: params.morningSubmittedAt,
          eodSubmittedAt: params.eodSubmittedAt,
          morningTiming: TimingStatus.ON_TIME,
          eodTiming: TimingStatus.ON_TIME,
          initialDailyStatus: params.initialDailyStatus,
          finalDailyStatus: params.finalDailyStatus,
        },
      });

      for (const spec of params.commitments) {
        const existingC = record.commitments.find((c) => c.sequenceNo === spec.sequenceNo);
        if (existingC) {
          await prisma.commitment.update({
            where: { id: existingC.id },
            data: {
              taskText: spec.taskText,
              referenceLink: spec.referenceLink ?? null,
              initialRisk: spec.initialRisk,
              knownBlockerNote: spec.knownBlockerNote ?? null,
              supportNeeded: spec.supportNeeded ?? null,
              isCarryOver: Boolean(spec.isCarryOver),
              carryOverDaysCount: spec.carryOverDaysCount ?? 0,
              originCommitmentId: spec.originCommitmentId ?? null,
              outcome: spec.outcome,
              outcomeReason: spec.outcomeReason ?? null,
              continuation: spec.continuation,
              continuationReason: spec.continuationReason ?? null,
              weight: spec.weight ?? WorkWeight.MEDIUM,
              approvedWeight: spec.approvedWeight ?? null,
              priorityLevel: spec.priorityLevel ?? TaskPriorityLevel.NORMAL,
              isMorningLocked: true,
              isEodLocked: true,
            },
          });
        } else {
          await prisma.commitment.create({
            data: {
              dailyRecordId: record.id,
              sequenceNo: spec.sequenceNo,
              taskText: spec.taskText,
              referenceLink: spec.referenceLink ?? null,
              initialRisk: spec.initialRisk,
              knownBlockerNote: spec.knownBlockerNote ?? null,
              supportNeeded: spec.supportNeeded ?? null,
              isCarryOver: Boolean(spec.isCarryOver),
              carryOverDaysCount: spec.carryOverDaysCount ?? 0,
              originCommitmentId: spec.originCommitmentId ?? null,
              outcome: spec.outcome,
              outcomeReason: spec.outcomeReason ?? null,
              continuation: spec.continuation,
              continuationReason: spec.continuationReason ?? null,
              weight: spec.weight ?? WorkWeight.MEDIUM,
              approvedWeight: spec.approvedWeight ?? null,
              priorityLevel: spec.priorityLevel ?? TaskPriorityLevel.NORMAL,
              isMorningLocked: true,
              isEodLocked: true,
            },
          });
        }
      }

      record = await prisma.dailyAccountabilityRecord.findUniqueOrThrow({
        where: { id: record.id },
        include: { commitments: { orderBy: { sequenceNo: 'asc' } } },
      });
    }

    return record;
  }

  const prevWorkdayDate = getPreviousWorkdayDate(todayDate);
  const prev2WorkdayDate = getPreviousWorkdayDate(prevWorkdayDate);
  const h2Morning = new Date(prev2WorkdayDate.getTime() + 1.5 * 3600 * 1000); // 08:30 WIB
  const h2Eod = new Date(prev2WorkdayDate.getTime() + 10 * 3600 * 1000); // 17:00 WIB
  const h1Morning = new Date(prevWorkdayDate.getTime() + 1.5 * 3600 * 1000); // 08:30 WIB
  const h1Eod = new Date(prevWorkdayDate.getTime() + 10 * 3600 * 1000); // 17:00 WIB

  // Pastikan formulir Hari H terbuka siap diisi untuk Bagas Saputra, Raka Pratama, Siti Rahma, Nadia Kusuma, & Intan Permata
  for (const openFormUserId of [
    productManagerUser.id,
    internFrontendUser.id,
    backendUser.id,
    qaUser.id,
    staffFinanceUser.id,
  ]) {
    const todayRec = await prisma.dailyAccountabilityRecord.findUnique({
      where: { userId_workDate: { userId: openFormUserId, workDate } },
      include: { commitments: { select: { id: true } } },
    });
    if (todayRec) {
      const cIds = todayRec.commitments.map((c) => c.id);
      if (cIds.length > 0) {
        await prisma.correctionRequest.deleteMany({
          where: { targetCommitmentId: { in: cIds } },
        });
      }
      await prisma.dailyAccountabilityRecord.delete({ where: { id: todayRec.id } });
    }
  }

  // Pastikan Intan Permata (akun cabang demo cuti/dispensasi Hari H) selalu mulai dalam kondisi kerja normal
  await prisma.leaveRequest.deleteMany({
    where: {
      userId: staffFinanceUser.id,
      startDate: { lte: workDate },
      endDate: { gte: workDate },
    },
  });
  await prisma.boundedExemption.deleteMany({
    where: {
      userId: staffFinanceUser.id,
      startDate: { lte: workDate },
      OR: [{ endDate: null }, { endDate: { gte: workDate } }],
    },
  });

  // 1) Bagas Saputra (product@dutamedia.com): H-2 -> H-1 (memicu Carry-Over #2 AMBER & Carry-Over #1 + Tomorrow Priority)
  const bagasH2Record = await upsertPastDailyRecordBypassTrigger({
    userId: productManagerUser.id,
    workDate: prev2WorkdayDate,
    orgContextSnapshot: {
      department: 'Delivery',
      jobTitle: 'Product Manager',
      managerName: 'Dharma Putra',
      commitmentMeta: {
        1: { projectCode: 'PRJ-PORTAL', linkedBlockerId: null },
      },
    },
    initialDailyStatus: DailyRiskStatus.AMBER,
    finalDailyStatus: DailyRiskStatus.AMBER,
    morningSubmittedAt: h2Morning,
    eodSubmittedAt: h2Eod,
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Finalisasi spesifikasi alur penagihan otomatis modul PRJ-PORTAL',
        referenceLink: 'https://github.com/dutamedia/workpulse/issues/214',
        initialRisk: CommitmentRisk.AMBER,
        knownBlockerNote: 'Skema diskon bertingkat belum dikonfirmasi tim Finance',
        isCarryOver: false,
        carryOverDaysCount: 0,
        originCommitmentId: null,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Menunggu konfirmasi skema diskon bertingkat dari tim Finance',
        weight: WorkWeight.HIGH,
        approvedWeight: WorkWeight.HIGH,
        priorityLevel: TaskPriorityLevel.NORMAL,
      },
    ],
  });

  const bagasH2Commitment1 = bagasH2Record.commitments.find((c) => c.sequenceNo === 1);
  const bagasH1Record = await upsertPastDailyRecordBypassTrigger({
    userId: productManagerUser.id,
    workDate: prevWorkdayDate,
    orgContextSnapshot: {
      department: 'Delivery',
      jobTitle: 'Product Manager',
      managerName: 'Dharma Putra',
      tomorrowPriority:
        'Selesaikan spesifikasi penagihan PRJ-PORTAL dan validasi kriteria UAT bersama QA sebelum pukul 14:00 WIB',
      commitmentMeta: {
        1: { projectCode: 'PRJ-PORTAL', linkedBlockerId: null },
        2: { projectCode: 'PRJ-CORE', linkedBlockerId: null },
      },
    },
    initialDailyStatus: DailyRiskStatus.AMBER,
    finalDailyStatus: DailyRiskStatus.AMBER,
    morningSubmittedAt: h1Morning,
    eodSubmittedAt: h1Eod,
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Finalisasi spesifikasi alur penagihan otomatis modul PRJ-PORTAL',
        referenceLink: 'https://github.com/dutamedia/workpulse/issues/214',
        initialRisk: CommitmentRisk.AMBER,
        knownBlockerNote: 'Menunggu konfirmasi skema diskon bertingkat dari tim Finance',
        isCarryOver: true,
        carryOverDaysCount: 1,
        originCommitmentId: bagasH2Commitment1?.id ?? null,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Masih menunggu tabel tarif pajak final dari Finance, dilanjutkan pagi ini',
        weight: WorkWeight.HIGH,
        approvedWeight: WorkWeight.HIGH,
        priorityLevel: TaskPriorityLevel.NORMAL,
      },
      {
        sequenceNo: 2,
        taskText: 'Menyusun dokumen kriteria penerimaan (Acceptance Criteria) fitur SSO Enterprise',
        referenceLink: 'https://github.com/dutamedia/workpulse/pull/219',
        initialRisk: CommitmentRisk.GREEN,
        isCarryOver: false,
        carryOverDaysCount: 0,
        originCommitmentId: null,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Selesai 75%, tinggal melengkapi skenario batas sesi login paralel',
        weight: WorkWeight.MEDIUM,
        approvedWeight: WorkWeight.MEDIUM,
        priorityLevel: TaskPriorityLevel.NORMAL,
      },
    ],
  });

  // 2) Raka Pratama (intern.frontend@dutamedia.com): H-1 dengan Carry-Over #1 & Tomorrow Priority
  const rakaH1Record = await upsertPastDailyRecordBypassTrigger({
    userId: internFrontendUser.id,
    workDate: prevWorkdayDate,
    orgContextSnapshot: {
      department: 'Engineering',
      jobTitle: 'Frontend Developer',
      managerName: 'Arif Budiman',
      tomorrowPriority:
        'Merapikan komponen tabel responsif pada halaman riwayat harian dan memperbaiki batas margin layar ponsel',
      commitmentMeta: {
        1: { projectCode: 'WP-CORE', linkedBlockerId: null },
      },
    },
    initialDailyStatus: DailyRiskStatus.GREEN,
    finalDailyStatus: DailyRiskStatus.GREEN,
    morningSubmittedAt: h1Morning,
    eodSubmittedAt: h1Eod,
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Implementasi tata letak kartu responsif pada halaman riwayat cuti dan dispensasi',
        referenceLink: 'https://github.com/dutamedia/workpulse/pull/225',
        initialRisk: CommitmentRisk.GREEN,
        isCarryOver: false,
        carryOverDaysCount: 0,
        originCommitmentId: null,
        outcome: CommitmentOutcome.PARTIALLY_COMPLETED,
        continuation: ContinuationStatus.CONTINUE,
        continuationReason: 'Masih perlu menyesuaikan jarak tepi pada layar ponsel 375px',
        weight: WorkWeight.MEDIUM,
        approvedWeight: WorkWeight.MEDIUM,
        priorityLevel: TaskPriorityLevel.NORMAL,
      },
    ],
  });

  // 3) Aditya Nugroho (dev.frontend@dutamedia.com): H-1 selesai agar Prioritas Kemarin Sore tetap tampil di mode terkunci Hari H
  const adityaH1Record = await upsertPastDailyRecordBypassTrigger({
    userId: frontendUser.id,
    workDate: prevWorkdayDate,
    orgContextSnapshot: {
      department: 'Engineering',
      jobTitle: 'Frontend Developer',
      managerName: 'Arif Budiman',
      tomorrowPriority:
        'Pastikan investigasi CI runner OOM tereskalasi ke Tech Lead dan cek hasil build PR navigasi responsif',
      commitmentMeta: {
        1: { projectCode: 'WP-CORE', linkedBlockerId: null },
      },
    },
    initialDailyStatus: DailyRiskStatus.GREEN,
    finalDailyStatus: DailyRiskStatus.GREEN,
    morningSubmittedAt: h1Morning,
    eodSubmittedAt: h1Eod,
    commitments: [
      {
        sequenceNo: 1,
        taskText: 'Menyelesaikan komponen kerangka header dan sidebar navigasi responsif',
        initialRisk: CommitmentRisk.GREEN,
        isCarryOver: false,
        carryOverDaysCount: 0,
        originCommitmentId: null,
        outcome: CommitmentOutcome.COMPLETED,
        continuation: ContinuationStatus.DO_NOT_CONTINUE,
        weight: WorkWeight.HIGH,
        approvedWeight: WorkWeight.HIGH,
        priorityLevel: TaskPriorityLevel.NORMAL,
      },
    ],
  });

  // Sinkronkan tiket contoh OOM agar selalu memiliki format judul terstruktur & multi-dampak baru
  await prisma.blockerTicket.updateMany({
    where: {
      description: {
        in: [
          'CI runner mengalami Out Of Memory (OOM) saat proses bundle minification',
          '[CI Runner Out Of Memory (OOM)] CI runner mengalami Out Of Memory (OOM) saat proses bundle minification',
        ],
      },
    },
    data: {
      description:
        '[CI Runner Out Of Memory (OOM)] CI runner mengalami Out Of Memory (OOM) saat proses bundle minification',
      impacts: [BlockerImpact.TASK, BlockerImpact.MILESTONE],
    },
  });

  // Pengaman: pastikan seluruh tiket lama di DB yang kolom impacts-nya masih kosong terisi dari impact utama
  const ticketsMissingImpacts = await prisma.blockerTicket.findMany({
    where: { impacts: { equals: [] } },
    select: { id: true, impact: true },
  });
  for (const legacyTicket of ticketsMissingImpacts) {
    await prisma.blockerTicket.update({
      where: { id: legacyTicket.id },
      data: { impacts: [legacyTicket.impact] },
    });
  }

  // Contoh tiket kendala lintas kategori & multi-dampak (idempoten)
  const crossCategorySampleBlockers = [
    {
      raisedByUserId: frontendUser.id,
      type: BlockerType.NETWORK,
      severity: BlockerSeverity.HIGH,
      impact: BlockerImpact.TASK,
      impacts: [BlockerImpact.TASK, BlockerImpact.COMPANY_OPS],
      description:
        '[Koneksi WiFi & VPN Ruang Kerja Lantai 2 Terputus] Jaringan internet kantor dan akses VPN ke repositori internal tidak stabil sejak pagi.',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: networkInfraUser.id,
      projectCodeReference: null,
      status: 'OPEN' as const,
      targetResolutionAt: new Date(Date.now() + 4 * 3600 * 1000),
    },
    {
      raisedByUserId: qaUser.id,
      type: BlockerType.OFFICE_FACILITY,
      severity: BlockerSeverity.MEDIUM,
      impact: BlockerImpact.COMPANY_OPS,
      impacts: [BlockerImpact.COMPANY_OPS, BlockerImpact.TEAM],
      description:
        '[AC Ruang Rapat Utama & Area Kerja Proyek Mati] Pendingin ruangan di area kerja tim proyek tidak berfungsi sehingga suhu ruangan panas.',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: gaUser.id,
      projectCodeReference: null,
      status: 'OPEN' as const,
      targetResolutionAt: new Date(Date.now() + 8 * 3600 * 1000),
    },
    {
      raisedByUserId: backendUser.id,
      type: BlockerType.CLIENT,
      severity: BlockerSeverity.HIGH,
      impact: BlockerImpact.CLIENT,
      impacts: [BlockerImpact.CLIENT, BlockerImpact.PROJECT],
      description:
        '[Klien Belum Mengirimkan Data Umpan Balik UAT Portal] Tim klien belum memberikan konfirmasi tertulis atas hasil demo modul diskon.',
      ownerNeededType: AuthorityContext.PROJECT_AUTHORITY,
      assignedOwnerId: pmUser.id,
      projectCodeReference: 'PRJ-PORTAL',
      status: 'OPEN' as const,
      targetResolutionAt: new Date(Date.now() + 4 * 3600 * 1000),
    },
    {
      raisedByUserId: techLeadUser.id,
      type: BlockerType.APPROVAL,
      severity: BlockerSeverity.MEDIUM,
      impact: BlockerImpact.MILESTONE,
      impacts: [BlockerImpact.MILESTONE],
      description:
        '[Menunggu Persetujuan Rilis Arsitektur Database Baru] Dokumen skema migrasi tahap 2 memerlukan tanda tangan persetujuan Head of Engineering.',
      ownerNeededType: AuthorityContext.PROJECT_AUTHORITY,
      assignedOwnerId: headEngUser.id,
      projectCodeReference: 'WP-CORE',
      status: 'OPEN' as const,
      targetResolutionAt: new Date(Date.now() + 8 * 3600 * 1000),
    },
    {
      raisedByUserId: frontendUser.id,
      type: BlockerType.CROSS_TEAM,
      severity: BlockerSeverity.MEDIUM,
      impact: BlockerImpact.TASK,
      impacts: [BlockerImpact.TASK, BlockerImpact.PROJECT],
      waitingForFunction: CanonicalFunction.Delivery,
      description:
        '[Menunggu Hasil Uji QA dari Tim Delivery] Perbaikan fitur navigasi sudah selesai, tetapi belum bisa dirilis karena hasil pengujian belum diterima.',
      ownerNeededType: AuthorityContext.ORGANIZATIONAL_AUTHORITY,
      assignedOwnerId: headDeliveryUser.id,
      projectCodeReference: null,
      status: 'OPEN' as const,
      targetResolutionAt: new Date(Date.now() + 8 * 3600 * 1000),
    },
    {
      raisedByUserId: backendUser.id,
      type: BlockerType.INFRA,
      severity: BlockerSeverity.CRITICAL,
      impact: BlockerImpact.PRODUCTION,
      impacts: [BlockerImpact.PRODUCTION, BlockerImpact.MILESTONE, BlockerImpact.CLIENT],
      description:
        '[Server API Produksi WP-CORE Mengalami Lonjakan Timeout Database] Layanan sinkronisasi utama melebihi batas waktu respon sehingga menghambat jadwal rilis klien hari ini.',
      ownerNeededType: AuthorityContext.PROJECT_AUTHORITY,
      assignedOwnerId: networkInfraUser.id,
      projectCodeReference: 'WP-CORE',
      status: 'OPEN' as const,
      // Sengaja diset 2 jam yang lalu agar Radar Penuaan (/blockers/aging) & Risiko Proyek langsung menampilkan status Lewat Batas Waktu
      targetResolutionAt: new Date(Date.now() - 2 * 3600 * 1000),
    },
  ];

  for (const sampleTicket of crossCategorySampleBlockers) {
    const existingSample = await prisma.blockerTicket.findFirst({
      where: { description: sampleTicket.description },
      select: { id: true },
    });
    if (!existingSample) {
      await prisma.blockerTicket.create({ data: sampleTicket });
    } else {
      await prisma.blockerTicket.update({
        where: { id: existingSample.id },
        data: {
          type: sampleTicket.type,
          impact: sampleTicket.impact,
          impacts: sampleTicket.impacts,
          waitingForFunction: (sampleTicket as any).waitingForFunction ?? null,
          assignedOwnerId: sampleTicket.assignedOwnerId,
        },
      });
    }
  }

  // 6b. Catatan Cuti Resmi (Ter-ACC) untuk Backend Dev (Siti Rahma - Divisi Engineering)
  const existingLeaveSiti = await prisma.leaveRequest.findFirst({
    where: { userId: backendUser.id },
  });
  if (!existingLeaveSiti) {
    const tomorrow = new Date(workDate);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dayAfter = new Date(workDate);
    dayAfter.setDate(dayAfter.getDate() + 2);

    await prisma.leaveRequest.create({
      data: {
        userId: backendUser.id,
        startDate: tomorrow,
        endDate: dayAfter,
        leaveType: 'ANNUAL',
        reason: 'Cuti tahunan keperluan keluarga',
        status: 'APPROVED',
        reviewedByUserId: hrgaUser.id,
        reviewedAt: new Date(),
        reviewNote: 'Dicatat resmi sebagai cuti yang telah disetujui',
      },
    });
  }

  // 6c. Catatan Cuti Resmi (Ter-ACC) untuk Principal Engineer R&D (Maya Putri - Divisi RnD)
  const existingLeaveMaya = await prisma.leaveRequest.findFirst({
    where: { userId: rndPrincipalUser.id },
  });
  if (!existingLeaveMaya) {
    const startLeave = new Date(workDate);
    startLeave.setDate(startLeave.getDate() + 3);
    const endLeave = new Date(workDate);
    endLeave.setDate(endLeave.getDate() + 4);

    await prisma.leaveRequest.create({
      data: {
        userId: rndPrincipalUser.id,
        startDate: startLeave,
        endDate: endLeave,
        leaveType: 'ANNUAL',
        reason: 'Keperluan riset arsitektur sistem luar kota',
        status: 'APPROVED',
        reviewedByUserId: hrgaUser.id,
        reviewedAt: new Date(),
        reviewNote: 'Dicatat resmi sebagai cuti yang telah disetujui',
      },
    });
  }

  // 6c-2. Catatan Izin Resmi (PERMIT, Ter-ACC) untuk Anak Magang (Raka Pratama - Divisi Engineering) pada H+5
  const existingLeaveRaka = await prisma.leaveRequest.findFirst({
    where: { userId: internFrontendUser.id },
  });
  if (!existingLeaveRaka) {
    const internPermitDate = new Date(workDate);
    internPermitDate.setDate(internPermitDate.getDate() + 5);

    await prisma.leaveRequest.create({
      data: {
        userId: internFrontendUser.id,
        startDate: internPermitDate,
        endDate: internPermitDate,
        leaveType: 'PERMIT',
        reason: 'Menghadiri seminar tugas akhir wajib di kampus (surat keterangan terlampir)',
        status: 'APPROVED',
        reviewedByUserId: hrgaUser.id,
        reviewedAt: new Date(),
        reviewNote: 'Dicatat resmi sebagai izin yang telah disetujui',
      },
    });
  }

  // 6c-3. Cuti Resmi APPROVED Hari Ini untuk Specialist IT (Gilang Ramadhan — Penanggung Jawab Kategori HOSTING_DOMAIN)
  // Membuktikan langsung 2 fitur sekaligus: (1) Spanduk Hijau Bebas Check-In & (2) Aturan Cuti Vertikal Blocker (naik ke Gunawan Setiawan)
  const existingApprovedLeaveGilang = await prisma.leaveRequest.findFirst({
    where: { userId: specialistItUser.id, status: 'APPROVED', startDate: workDate },
  });
  if (!existingApprovedLeaveGilang) {
    const tomorrowGilang = new Date(workDate);
    tomorrowGilang.setDate(tomorrowGilang.getDate() + 1);

    await prisma.leaveRequest.create({
      data: {
        userId: specialistItUser.id,
        startDate: workDate,
        endDate: tomorrowGilang,
        leaveType: 'ANNUAL',
        reason: 'Cuti tahunan keperluan keluarga (disetujui resmi Head Ops & Infra)',
        status: 'APPROVED',
        reviewedByUserId: headOpsUser.id,
        reviewedAt: new Date(),
        reviewNote: 'Disetujui. Seluruh kendala Hosting & Domain sementara dialihkan otomatis ke Head Ops & Infra.',
      },
    });
  }

  // 6d. Catatan Pembinaan Awal (ManagerNote) — 2 Mode Kerahasiaan (Dibagikan ke Karyawan vs Rahasia Manajemen)
  const existingSharedNote = await prisma.managerNote.findFirst({
    where: {
      subjectUserId: frontendUser.id,
      visibility: NoteVisibility.SHARED_WITH_EMPLOYEE,
    },
  });
  if (!existingSharedNote) {
    await prisma.managerNote.create({
      data: {
        subjectUserId: frontendUser.id,
        authorUserId: headEngUser.id,
        noteType: ManagerNoteType.RECOGNITION,
        visibility: NoteVisibility.SHARED_WITH_EMPLOYEE,
        content:
          'Apresiasi atas inisiatif cepat menyelesaikan kerangka navigasi responsif lintas 5 ukuran layar sebelum tenggat UAT.',
      },
    });
  }

  const existingConfidentialNote = await prisma.managerNote.findFirst({
    where: {
      subjectUserId: frontendUser.id,
      visibility: NoteVisibility.CONFIDENTIAL_MANAGER_ONLY,
    },
  });
  if (!existingConfidentialNote) {
    await prisma.managerNote.create({
      data: {
        subjectUserId: frontendUser.id,
        authorUserId: headEngUser.id,
        noteType: ManagerNoteType.COACHING,
        visibility: NoteVisibility.CONFIDENTIAL_MANAGER_ONLY,
        content:
          '[Rahasia Manajemen] Perlu pendampingan tambahan estimasi beban kerja ketika mengerjakan 2 modul paralel agar risiko AMBER bisa ditekan.',
      },
    });
  }

  // 6e. Antrean Kepatuhan HRGA (ComplianceEvent) — 1 OPEN (Tindak Lanjut) & 1 ADDRESSED (Ubah Catatan)
  const existingComplianceOpen = await prisma.complianceEvent.findFirst({
    where: { userId: backendUser.id, stage: ComplianceEventStage.PATTERN_FLAG_3X },
  });
  if (!existingComplianceOpen) {
    await prisma.complianceEvent.create({
      data: {
        userId: backendUser.id,
        eventDate: prevWorkdayDate,
        stage: ComplianceEventStage.PATTERN_FLAG_3X,
        policySnapshot: { morningCutoff: '09:30', patternThreshold: 3 },
        followUpStatus: 'OPEN',
      },
    });
  }

  const existingComplianceAddressed = await prisma.complianceEvent.findFirst({
    where: { userId: qaUser.id, followUpStatus: 'ADDRESSED' },
  });
  if (!existingComplianceAddressed) {
    const hrgaFollowUpNote = await prisma.managerNote.create({
      data: {
        subjectUserId: qaUser.id,
        authorUserId: hrgaUser.id,
        noteType: ManagerNoteType.COACHING,
        visibility: NoteVisibility.SHARED_WITH_EMPLOYEE,
        content:
          'Sudah dikonfirmasi bersama Head of Delivery: keterlambatan disebabkan kendala listrik pagi hari di lokasi kerja.',
      },
    });
    await prisma.complianceEvent.create({
      data: {
        userId: qaUser.id,
        eventDate: prev2WorkdayDate,
        stage: ComplianceEventStage.NO_SUBMISSION,
        policySnapshot: { morningCutoff: '09:30' },
        followUpStatus: 'ADDRESSED',
        followUpManagerNoteId: hrgaFollowUpNote.id,
      },
    });
  }

  // 6f. Dispensasi Kepatuhan Aktif (BoundedExemption) — Dinas Luar Sales/BD (Bayu Santoso) pada H+2 s/d H+3
  const existingExemptionBayu = await prisma.boundedExemption.findFirst({
    where: { userId: salesBdUser.id, officialReferenceNumber: 'ST/HRGA/2026/XI/104' },
  });
  if (!existingExemptionBayu) {
    const exStart = new Date(workDate);
    exStart.setDate(exStart.getDate() + 2);
    const exEnd = new Date(workDate);
    exEnd.setDate(exEnd.getDate() + 3);
    await prisma.boundedExemption.create({
      data: {
        userId: salesBdUser.id,
        startDate: exStart,
        endDate: exEnd,
        exemptionCategory: 'Dinas Luar',
        officialReferenceNumber: 'ST/HRGA/2026/XI/104',
        reason: 'Kunjungan presentasi proposal solusi teknologi ke klien korporasi di Surabaya',
        createdByUserId: hrgaUser.id,
      },
    });
  } else if (existingExemptionBayu.exemptionCategory !== 'Dinas Luar') {
    await prisma.boundedExemption.update({
      where: { id: existingExemptionBayu.id },
      data: { exemptionCategory: 'Dinas Luar' },
    });
  }

  // 6g. Notifikasi In-App untuk Technical Lead 1 & Aditya Nugroho
  const existingNotif = await prisma.notification.findFirst({
    where: { recipientUserId: techLeadUser.id, triggerType: 'BLOCKER_RAISED' },
  });
  if (!existingNotif) {
    await prisma.notification.create({
      data: {
        recipientUserId: techLeadUser.id,
        triggerType: 'BLOCKER_RAISED',
        channel: NotificationChannel.IN_APP_CENTER,
        title: 'Kendala Proyek [WP-CORE] Dilaporkan',
        message: 'Aditya Nugroho melaporkan kendala teknis pada proyek WP-CORE: CI runner mengalami Out Of Memory.',
        actionUrl: '/blockers',
        status: NotificationStatus.SENT,
      },
    });
  }

  const existingNotifAditya = await prisma.notification.findFirst({
    where: { recipientUserId: frontendUser.id, triggerType: 'COACHING_NOTE_SHARED' },
  });
  if (!existingNotifAditya) {
    await prisma.notification.create({
      data: {
        recipientUserId: frontendUser.id,
        triggerType: 'COACHING_NOTE_SHARED',
        channel: NotificationChannel.IN_APP_CENTER,
        title: 'Catatan Apresiasi Baru dari Head of Engineering',
        message: 'Arif Budiman membagikan catatan apresiasi terkait penyelesaian kerangka navigasi responsif.',
        actionUrl: '/profile',
        status: NotificationStatus.SENT,
      },
    });
  }

  // =========================================================================
  // 6h. SEED DATA SIMULASI SISTEM POIN (FASE 3)
  // =========================================================================
  console.log('🏅 [6h/6] Seeding Simulasi Riwayat Poin & Peringatan Integritas (Fase 3)...');

  const seedPointDate =
    prevWorkdayDate.toISOString().slice(0, 7) === currentMonthStr
      ? prevWorkdayDate
      : todayDate;

  const adityaH1Commitment1 = adityaH1Record.commitments.find((c) => c.sequenceNo === 1);
  const bagasH1Commitment1 = bagasH1Record.commitments.find((c) => c.sequenceNo === 1);
  const rakaH1Commitment1 = rakaH1Record.commitments.find((c) => c.sequenceNo === 1);

  const nowTs = new Date();

  const seedLedgerRows = [
    // Aditya Nugroho (dev.frontend@dutamedia.com): +20 +2 +15 -5 = 32 bersih + siap uji Ajukan Klarifikasi 2 hari kerja
    {
      userId: frontendUser.id,
      workDate: seedPointDate,
      periodMonth: currentMonthStr,
      sourceType: PointSourceType.OUTPUT_BASE,
      sourceEntityType: 'commitments',
      sourceEntityId: adityaH1Commitment1?.id || adityaH1Record.id,
      chainRootId: adityaH1Commitment1?.id || null,
      idempotencyKey: `seed-aditya-output-${currentMonthStr}`,
      pointsDelta: 20,
      status: PointLedgerStatus.APPROVED,
      projectCode: 'WP-CORE',
      reasonCategory: 'TASK_OUTPUT_APPROVED',
      reasonNote: 'Menyelesaikan komponen kerangka header dan sidebar navigasi responsif (Bobot High)',
      actorUserId: frontendUser.id,
      approvedByUserId: headEngUser.id,
      approvedAt: nowTs,
    },
    {
      userId: frontendUser.id,
      workDate: seedPointDate,
      periodMonth: currentMonthStr,
      sourceType: PointSourceType.DISCIPLINE_ONTIME,
      sourceEntityType: 'daily_accountability_records',
      sourceEntityId: adityaH1Record.id,
      idempotencyKey: `seed-aditya-discipline-${currentMonthStr}`,
      pointsDelta: 2,
      status: PointLedgerStatus.APPROVED,
      reasonCategory: 'DISCIPLINE_ONTIME',
      reasonNote: 'Disiplin check-in pagi dan evaluasi sore tepat waktu',
      actorUserId: frontendUser.id,
      approvedByUserId: frontendUser.id,
      approvedAt: nowTs,
    },
    {
      userId: frontendUser.id,
      workDate: seedPointDate,
      periodMonth: currentMonthStr,
      sourceType: PointSourceType.BLOCKER_SUPPORT,
      sourceEntityType: 'blocker_tickets',
      sourceEntityId: adityaH1Commitment1?.id || adityaH1Record.id,
      idempotencyKey: `seed-aditya-support-${currentMonthStr}`,
      pointsDelta: 15,
      status: PointLedgerStatus.APPROVED,
      projectCode: 'WP-CORE',
      reasonCategory: 'BLOCKER_CROSS_DIVISION_SUPPORT',
      reasonNote: 'Membantu penyelesaian kendala teknis lintas divisi (tepat waktu + bonus lintas divisi)',
      actorUserId: techLeadUser.id,
      approvedByUserId: techLeadUser.id,
      approvedAt: nowTs,
    },
    {
      userId: frontendUser.id,
      workDate: seedPointDate,
      periodMonth: currentMonthStr,
      sourceType: PointSourceType.PENALTY_CARRYOVER,
      sourceEntityType: 'commitments',
      sourceEntityId: adityaH1Commitment1?.id || adityaH1Record.id,
      chainRootId: adityaH1Commitment1?.id || null,
      idempotencyKey: `seed-aditya-penalty-carry-${currentMonthStr}`,
      pointsDelta: -5,
      status: PointLedgerStatus.APPROVED,
      projectCode: 'WP-CORE',
      reasonCategory: 'CARRYOVER_WITHOUT_BLOCKER',
      reasonNote: 'Tugas berlanjut melampaui batas wajar tanpa tiket Blocker aktif (data simulasi untuk uji klarifikasi 2 hari kerja)',
      approvedAt: nowTs,
    },
    // Bagas Saputra (product@dutamedia.com): +6 +2 = 8 poin
    {
      userId: productManagerUser.id,
      workDate: seedPointDate,
      periodMonth: currentMonthStr,
      sourceType: PointSourceType.OUTPUT_PARTIAL,
      sourceEntityType: 'commitments',
      sourceEntityId: bagasH1Commitment1?.id || bagasH1Record.id,
      chainRootId: bagasH1Commitment1?.id || null,
      idempotencyKey: `seed-bagas-partial-${currentMonthStr}`,
      pointsDelta: 6,
      status: PointLedgerStatus.APPROVED,
      projectCode: 'PRJ-PORTAL',
      reasonCategory: 'TASK_PARTIAL_APPROVED',
      reasonNote: 'Progres sebagian spesifikasi alur penagihan otomatis modul PRJ-PORTAL (Bobot High)',
      actorUserId: productManagerUser.id,
      approvedByUserId: headDeliveryUser.id,
      approvedAt: nowTs,
    },
    {
      userId: productManagerUser.id,
      workDate: seedPointDate,
      periodMonth: currentMonthStr,
      sourceType: PointSourceType.DISCIPLINE_ONTIME,
      sourceEntityType: 'daily_accountability_records',
      sourceEntityId: bagasH1Record.id,
      idempotencyKey: `seed-bagas-discipline-${currentMonthStr}`,
      pointsDelta: 2,
      status: PointLedgerStatus.APPROVED,
      reasonCategory: 'DISCIPLINE_ONTIME',
      reasonNote: 'Disiplin check-in pagi dan evaluasi sore tepat waktu',
      actorUserId: productManagerUser.id,
      approvedByUserId: productManagerUser.id,
      approvedAt: nowTs,
    },
    // Raka Pratama (intern.frontend@dutamedia.com): +3 +2 = 5 poin
    {
      userId: internFrontendUser.id,
      workDate: seedPointDate,
      periodMonth: currentMonthStr,
      sourceType: PointSourceType.OUTPUT_PARTIAL,
      sourceEntityType: 'commitments',
      sourceEntityId: rakaH1Commitment1?.id || rakaH1Record.id,
      chainRootId: rakaH1Commitment1?.id || null,
      idempotencyKey: `seed-raka-partial-${currentMonthStr}`,
      pointsDelta: 3,
      status: PointLedgerStatus.APPROVED,
      projectCode: 'WP-CORE',
      reasonCategory: 'TASK_PARTIAL_APPROVED',
      reasonNote: 'Progres sebagian tata letak kartu responsif halaman riwayat cuti (Bobot Medium)',
      actorUserId: internFrontendUser.id,
      approvedByUserId: headEngUser.id,
      approvedAt: nowTs,
    },
    {
      userId: internFrontendUser.id,
      workDate: seedPointDate,
      periodMonth: currentMonthStr,
      sourceType: PointSourceType.DISCIPLINE_ONTIME,
      sourceEntityType: 'daily_accountability_records',
      sourceEntityId: rakaH1Record.id,
      idempotencyKey: `seed-raka-discipline-${currentMonthStr}`,
      pointsDelta: 2,
      status: PointLedgerStatus.APPROVED,
      reasonCategory: 'DISCIPLINE_ONTIME',
      reasonNote: 'Disiplin check-in pagi dan evaluasi sore tepat waktu',
      actorUserId: internFrontendUser.id,
      approvedByUserId: internFrontendUser.id,
      approvedAt: nowTs,
    },
  ];

  for (const row of seedLedgerRows) {
    await prisma.pointLedgerEntry.create({ data: row });
  }

  // Peringatan Integritas #1: Status OPEN (Bagas Saputra — untuk uji tab Peringatan & Sorotan oleh Head Delivery & HRGA)
  await prisma.pointIntegrityAlert.create({
    data: {
      subjectUserId: productManagerUser.id,
      workDate: seedPointDate,
      periodMonth: currentMonthStr,
      alertType: IntegrityAlertType.HIDDEN_RISK,
      status: IntegrityAlertStatus.OPEN,
      relatedEntityType: 'commitments',
      relatedEntityId: bagasH1Commitment1?.id || bagasH1Record.id,
      idempotencyKey: `seed-alert-bagas-open-${currentMonthStr}`,
      summaryTitle: 'Indikasi Risiko Disembunyikan pada spesifikasi penagihan PRJ-PORTAL',
      detailPayload: {
        note: 'Tugas berlanjut berulang dalam kondisi Aman lalu mendadak terkendala tanpa Blocker sejak awal.',
      },
    },
  });

  // Peringatan Integritas #2: Status PENDING_DIRECTOR_50 (Aditya Nugroho — untuk uji Tab Keputusan Direktur & pemblokiran Tutup Buku K-06)
  const directorAlert = await prisma.pointIntegrityAlert.create({
    data: {
      subjectUserId: frontendUser.id,
      workDate: seedPointDate,
      periodMonth: currentMonthStr,
      alertType: IntegrityAlertType.HIDDEN_RISK,
      status: IntegrityAlertStatus.PENDING_DIRECTOR_50,
      relatedEntityType: 'commitments',
      relatedEntityId: adityaH1Commitment1?.id || adityaH1Record.id,
      idempotencyKey: `seed-alert-aditya-dir50-${currentMonthStr}`,
      summaryTitle: 'Usulan Pengurangan -50: Risiko Keterlambatan Rilis Modul Kritis Tidak Dilaporkan',
      detailPayload: {
        note: 'Risiko keterlambatan baru dilaporkan menjelang tenggat rilis klien tanpa tiket Blocker sebelumnya.',
      },
      reviewedByUserId: headEngUser.id,
      reviewNote: 'Risiko keterlambatan baru dilaporkan menjelang tenggat rilis klien tanpa tiket Blocker sebelumnya.',
      reviewedAt: nowTs,
    },
  });

  await prisma.pointLedgerEntry.create({
    data: {
      userId: frontendUser.id,
      workDate: seedPointDate,
      periodMonth: currentMonthStr,
      sourceType: PointSourceType.PENALTY_INTEGRITY,
      sourceEntityType: 'point_integrity_alerts',
      sourceEntityId: directorAlert.id,
      idempotencyKey: `penalty-alert-50:${directorAlert.id}`,
      pointsDelta: -50,
      status: PointLedgerStatus.PENDING_DIRECTOR_APPROVAL,
      projectCode: 'WP-CORE',
      reasonCategory: 'HIDDEN_RISK_PROPOSED_50',
      reasonNote: 'Usulan pengurangan -50 poin menunggu keputusan Direktur (data simulasi uji Fase 3)',
      actorUserId: headEngUser.id,
    },
  });

  console.log('✅ [WorkPulse Seed] Sukses! Seluruh data struktur organisasi PT Dutamedia Mandiri Pratama telah sinkron.');
  console.log(`
  ════════════════════════════════════════════════════════════════════════════
  DAFTAR AKUN RESMI PT DUTAMEDIA MANDIRI PRATAMA (Password: Password123!)
  ════════════════════════════════════════════════════════════════════════════
  • CEO (Management)         : direktur@dutamedia.com       (Hendra Wijaya)
  • System Admin             : admin@dutamedia.com          (Sistem Administrator)
  • Head of Engineering      : head.eng@dutamedia.com       (Arif Budiman)     [HEAD]
  • Technical Lead 1 (Eng)   : lead.tech@dutamedia.com      (Bambang Pratama)  [SUPERVISOR / Project Lead WP-CORE & PRJ-CORE]
  • Frontend Developer (Eng) : dev.frontend@dutamedia.com   (Aditya Nugroho)   [EMPLOYEE]
  • Backend Developer (Eng)  : dev.backend@dutamedia.com    (Siti Rahma)       [EMPLOYEE]
  • Head of Delivery         : head.delivery@dutamedia.com  (Dharma Putra)        [HEAD]
  • Project Manager 1 (Del)  : pm@dutamedia.com             (Dimas Prakoso)       [PROJECT_MANAGER / Project Lead PRJ-PORTAL & PRJ-MOBILE]
  • Product Manager (Del)    : product@dutamedia.com        (Bagas Saputra)  [PROJECT_MANAGER]
  • Software QA (Del)        : qa@dutamedia.com             (Nadia Kusuma)        [EMPLOYEE]
  • Head of Ops & Infra      : head.ops@dutamedia.com       (Gunawan Setiawan)    [HEAD]
  • Operations Supervisor    : lead.creative@dutamedia.com  (Rian Kurniawan)      [SUPERVISOR]
  • Network & Infra (Ops)    : network.infra@dutamedia.com  (Reza Mahendra) [EMPLOYEE]
  • Specialist IT (Ops)      : specialist.it@dutamedia.com  (Gilang Ramadhan)   [EMPLOYEE]
  • IT Support (Ops)         : it.support@dutamedia.com     (Taufik Hidayat)     [EMPLOYEE]
  • Principal Engineer (R&D) : designer@dutamedia.com       (Maya Putri)          [EMPLOYEE]
  • Head of Sales & Presales : head.sales@dutamedia.com     (Lukman Hakim)        [HEAD]
  • Sales / BD Executive     : sales.bd@dutamedia.com       (Bayu Santoso)         [EMPLOYEE]
  • Senior Finance Staff     : finance@dutamedia.com        (Ratna Sari)          [EMPLOYEE]
  • Finance Staff            : staff.finance@dutamedia.com  (Intan Permata)       [EMPLOYEE]
  • HRGA & Legal Admin       : hrga@dutamedia.com           (Dewi Lestari)        [HRGA]
  • General Affairs (GA)     : ga@dutamedia.com             (Eko Prasetyo)   [EMPLOYEE]
  ════════════════════════════════════════════════════════════════════════════
  `);
}

main()
  .catch((e) => {
    console.error('❌ [WorkPulse Seed] Error saat seeding database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
