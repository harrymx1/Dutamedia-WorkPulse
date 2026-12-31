import {
  CanonicalRole,
  EmploymentStatus,
  PointTargetTier,
  PolicyCategory,
} from '@prisma/client';

/**
 * Data Master Produksi Resmi — CV CIPTA DUTA TEKNOLOGI (DUTAMEDIA)
 *
 * Sumber: Formulir-Data-Perusahaan-Divisi-dan-Karyawan-v2-TERISI.xlsx + Bagan Struktur Organisasi
 * + Keputusan Stakeholder (Fase 7).
 *
 * Catatan penting:
 * - Baris bertanda `[MENUNGGU HRGA]` atau `[DIISI HARRY]` akan otomatis terdeteksi oleh
 *   Pre-Flight Validator di `seed-production-company.ts` sehingga mencegah penulisan tidak lengkap
 *   ke database produksi sebelum data final dikonfirmasi di Siklus 7.6.
 * - `nik` disimpan sebagai metadata referensi perusahaan (tabel `users` tidak menyimpan kolom NIK).
 * - Seluruh tanggal kontrak/masa percobaan/magang disimpan pada `OrganizationalAssignment.endDate`.
 */

export interface CompanyProfileData {
  legalName: string;
  shortName: string;
  industry: string;
  address: string;
  phone: string;
  officialEmail: string;
  website: string;
  timezone: string;
  workingDaysNote: string;
}

export interface ProductionPositionEntry {
  code: string;
  title: string;
  divisionCode: string;
  defaultRole: CanonicalRole;
  parentCode: string | null;
  sortOrder: number;
}

export interface ProductionUserSeedEntry {
  no: string;
  nik: string | null;
  fullName: string;
  email: string;
  personalEmail?: string | null;
  positionCode?: string | null;
  jobTitle: string;
  role: CanonicalRole;
  function: string;
  employmentStatus: EmploymentStatus;
  pointTargetTier?: PointTargetTier;
  directManagerEmail: string | null;
  assignmentEndDate?: string | null; // YYYY-MM-DD (wajib untuk INTERN, opsional untuk CONTRACT/PROBATION)
  initialAccountMode: 'ACTIVE_CORE' | 'INVITED';
  permanentExemptionReason?: string | null;
  assignmentReason: string;
  pendingConfirmationNote?: string | null;
}

export interface ProductionTempReviewerEntry {
  delegateEmail: string;
  targetFunction: string;
  delegationReason: string;
  durationDays: number;
}

export interface ProductionCategoryOwnerEntry {
  blockerType: string;
  ownerEmail: string;
  assignmentReason: string;
}

export interface ProductionProjectEntry {
  projectCode: string;
  projectName: string;
  projectManagerEmail: string;
  escalationReviewerEmail: string;
  involvedFunctions: string[];
  assignmentReason: string;
}

export interface ProductionHolidayEntry {
  date: string; // YYYY-MM-DD
  name: string;
}

export interface ProductionPolicyOverridesData {
  pointsEffectiveStartDate: string; // YYYY-MM-DD (dikunci tepat ke Hari ke-1 Go-Live)
  checkinTiming: {
    morningOnTimeCutoff: string;
    morningLockCutoff: string;
    eodOnTimeCutoff: string;
    eodLockCutoff: string;
  };
  blockerSlaOperatingHours: {
    start: string;
    end: string;
  };
  pointValidationMode: 'MODE_1_MANUAL' | 'MODE_1_SHADOW_AI' | 'MODE_2_AI';
}

export interface CompanyProductionDataset {
  companyProfile: CompanyProfileData;
  positions?: ProductionPositionEntry[];
  users: ProductionUserSeedEntry[];
  tempReviewers: ProductionTempReviewerEntry[];
  categoryOwners: ProductionCategoryOwnerEntry[];
  projects: ProductionProjectEntry[];
  holidays: ProductionHolidayEntry[];
  policyOverrides: ProductionPolicyOverridesData;
  policyOwnerCategories: Array<{
    policyCategory: PolicyCategory;
    ownerRole: 'CEO' | 'HRGA' | 'ADMIN';
  }>;
}

export const COMPANY_PROFILE: CompanyProfileData = {
  legalName: 'CV CIPTA DUTA TEKNOLOGI',
  shortName: 'DUTAMEDIA',
  industry: 'Pengembangan Perangkat Lunak (Software)',
  address:
    'Ruko Permata Tunggulwulung, Jl. Akordion No. Kav. 10-11, Tunggulwulung, Lowokwaru, Kota Malang, Jawa Timur 65143',
  phone: '031 - 30004000',
  officialEmail: 'admin@dutamedia.com',
  website: 'dutamedia.com',
  timezone: 'Asia/Jakarta',
  workingDaysNote:
    'Mayoritas Senin-Jumat; Security & OB Senin-Sabtu; Ops & Infra jadwal shift (libur pengganti dicatat HRGA di Manajemen Dispensasi kategori Libur Pengganti Jadwal Shift).',
};

/**
 * 30 Akun Produksi Resmi CV CIPTA DUTA TEKNOLOGI (29 Personel + 1 Admin Sistem).
 * Catatan Stakeholder: Farid Ghoni (perusahaan berbeda) tidak dimasukkan;
 * Sugito (Security) & Erik Fajar (OB & Messenger) tetap dimasukkan.
 */
export const PRODUCTION_USERS: ProductionUserSeedEntry[] = [
  {
    no: '0A',
    nik: null,
    fullName: 'Sistem Administrator WorkPulse',
    email: 'admin@dutamedia.com',
    jobTitle: 'Administrator Sistem WorkPulse',
    role: CanonicalRole.SYSTEM_ADMIN,
    function: 'Management',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.EXEMPT,
    directManagerEmail: null,
    initialAccountMode: 'ACTIVE_CORE',
    assignmentReason: 'Akun pengelolaan sistem dan infrastruktur WorkPulse CV CIPTA DUTA TEKNOLOGI',
  },
  {
    no: '0B',
    nik: null,
    fullName: 'Eka Budi Mahardhika Putra',
    email: 'dhika@dutamedia.com',
    jobTitle: 'Direktur',
    role: CanonicalRole.CEO_MANAGEMENT,
    function: 'Management',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.EXEMPT,
    directManagerEmail: null,
    initialAccountMode: 'ACTIVE_CORE',
    assignmentReason:
      'Pimpinan Tertinggi CV CIPTA DUTA TEKNOLOGI (referensi kontak: HP +62 818-383-155, Telegram @dcikul)',
  },
  {
    no: '1',
    nik: '2017010902',
    fullName: 'Mohammad Annas Al-Hariri',
    email: 'annas@dutamedia.com',
    jobTitle: 'Research and Development',
    role: CanonicalRole.HEAD,
    function: 'RnD',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.LEAD_MANAGEMENT,
    directManagerEmail: 'dhika@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Kepala Divisi R&D & Technical Advisory',
  },
  {
    no: '2',
    nik: '2019010203',
    fullName: 'Thoriqul Aziz',
    email: 'thoriq@dutamedia.com',
    jobTitle: 'Senior Software Engineer',
    role: CanonicalRole.EMPLOYEE,
    function: 'Engineering',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'adisetiawan@gmail.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Senior Software Engineer Divisi Engineering',
  },
  {
    no: '3',
    nik: '2019011105',
    fullName: 'Moch. Nasrulloh',
    email: 'nasrul@dutamedia.com',
    jobTitle: 'Head of Operations & Infrastructure',
    role: CanonicalRole.HEAD,
    function: 'OperationsInfrastructure',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.LEAD_MANAGEMENT,
    directManagerEmail: 'dhika@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Kepala Divisi Operations & Infrastructure',
  },
  {
    no: '4',
    nik: '2020010806',
    fullName: 'Ikhsan Maulana Yusup',
    email: 'ikhsan@dutamedia.com',
    jobTitle: 'Presales and Marketing Support',
    role: CanonicalRole.EMPLOYEE,
    function: 'Delivery',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'adisetiawan@gmail.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Presales and Marketing Support pada Divisi Delivery di bawah Adi Setiawan',
  },
  {
    no: '5',
    nik: '2021010107',
    fullName: 'Fakhrizal Asshiddiq',
    email: 'fakhrizal.asshiddiq@dutamedia.com',
    jobTitle: 'Network and Infrastructure',
    role: CanonicalRole.EMPLOYEE,
    function: 'OperationsInfrastructure',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'nasrul@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Network and Infrastructure Divisi Operations & Infrastructure',
  },
  {
    no: '6',
    nik: '2022010308',
    fullName: 'Achmad Noer Wahid Eka Putra',
    email: 'achmad@dutamedia.com',
    jobTitle: 'IT Specialist',
    role: CanonicalRole.EMPLOYEE,
    function: 'OperationsInfrastructure',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'nasrul@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'IT Specialist Divisi Operations & Infrastructure',
  },
  {
    no: '7',
    nik: '2022011012',
    fullName: 'Oivi Deasepta Riyani',
    email: 'oivi@dutamedia.com',
    jobTitle: 'Finance',
    role: CanonicalRole.EMPLOYEE,
    function: 'Finance',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'lisa@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason:
      'Staf Divisi Finance di bawah Lisa Yusti Innah (akan dinonaktifkan HRGA setelah selesai masa resign)',
  },
  {
    no: '8',
    nik: '2023010113',
    fullName: 'Rahian M. Suari',
    email: 'rahianfatih@dutamedia.com',
    jobTitle: 'Technical Support',
    role: CanonicalRole.EMPLOYEE,
    function: 'OperationsInfrastructure',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'nasrul@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Technical Support Divisi Operations & Infrastructure',
  },
  {
    no: '9',
    nik: '2023010814',
    fullName: 'Nicko Yan Utama',
    email: 'nickoyanutama@dutamedia.com',
    jobTitle: 'Technical Lead',
    role: CanonicalRole.SUPERVISOR,
    function: 'Engineering',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.LEAD_MANAGEMENT,
    directManagerEmail: 'adisetiawan@gmail.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Technical Lead Divisi Engineering',
  },
  {
    no: '10',
    nik: '2024010620',
    fullName: 'Sugito',
    email: 'sugito@dutamedia.com',
    personalEmail: 'gita@dutamedia.com',
    jobTitle: 'General Affairs (Security)',
    role: CanonicalRole.EMPLOYEE,
    function: 'HRGA',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'gita@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason:
      'General Affairs (Security) Divisi HR & GA — jadwal kerja Senin-Sabtu; undangan/reset diarahkan ke email HRGA (gita@dutamedia.com) & pengisian harian didampingi tim HR & GA',
  },
  {
    no: '11',
    nik: '2024010723',
    fullName: 'M. Rifqi Aulia Rochman',
    email: 'm.rifqi@dutamedia.com',
    jobTitle: 'Fullstack Developer',
    role: CanonicalRole.EMPLOYEE,
    function: 'Engineering',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'adisetiawan@gmail.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Fullstack Developer Divisi Engineering',
  },
  {
    no: '12',
    nik: '2025010126',
    fullName: 'Abdur Rohman',
    email: 'rohman@dutamedia.com',
    jobTitle: 'Fullstack Mobile Developer',
    role: CanonicalRole.EMPLOYEE,
    function: 'Engineering',
    employmentStatus: EmploymentStatus.CONTRACT,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'adisetiawan@gmail.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Fullstack Mobile Developer Divisi Engineering',
  },
  {
    no: '13',
    nik: '2025010427',
    fullName: 'Bintang Setiawan',
    email: 'bintang@dutamedia.com',
    jobTitle: 'IT Support',
    role: CanonicalRole.EMPLOYEE,
    function: 'OperationsInfrastructure',
    employmentStatus: EmploymentStatus.CONTRACT,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'nasrul@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'IT Support Divisi Operations & Infrastructure',
  },
  {
    no: '14',
    nik: '2025010431',
    fullName: 'Dio Bayu Bagaskara',
    email: 'diobayu@dutamedia.com',
    jobTitle: 'Product Manager',
    role: CanonicalRole.PROJECT_MANAGER,
    function: 'Delivery',
    employmentStatus: EmploymentStatus.CONTRACT,
    pointTargetTier: PointTargetTier.LEAD_MANAGEMENT,
    directManagerEmail: 'adisetiawan@gmail.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Product Manager Divisi Delivery',
  },
  {
    no: '15',
    nik: '2025010629',
    fullName: 'Pranata Dito Fitriyansyah',
    email: 'pranatadito@dutamedia.com',
    jobTitle: 'IT Support',
    role: CanonicalRole.EMPLOYEE,
    function: 'OperationsInfrastructure',
    employmentStatus: EmploymentStatus.PERMANENT,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'nasrul@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'IT Support Divisi Operations & Infrastructure',
  },
  {
    no: '16',
    nik: '2025021232',
    fullName: 'Fatchur Rozi',
    email: 'fatchurrozi@dutamedia.com',
    jobTitle: 'Head Sales',
    role: CanonicalRole.HEAD,
    function: 'Sales',
    employmentStatus: EmploymentStatus.CONTRACT,
    pointTargetTier: PointTargetTier.LEAD_MANAGEMENT,
    directManagerEmail: 'dhika@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Kepala Divisi Sales',
  },
  {
    no: '17',
    nik: '2026010838',
    fullName: 'Erik Fajar Setya Budi',
    email: 'eerikfajar1@gmail.com',
    jobTitle: 'General Affairs (Office Boy & Messenger)',
    role: CanonicalRole.EMPLOYEE,
    function: 'HRGA',
    employmentStatus: EmploymentStatus.CONTRACT,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'gita@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'General Affairs (Office Boy & Messenger) Divisi HR & GA — jadwal kerja Senin-Sabtu',
  },
  {
    no: '18',
    nik: '2026010839',
    fullName: 'Sagita Wulandari',
    email: 'gita@dutamedia.com',
    jobTitle: 'HRGA and Corporate Legal',
    role: CanonicalRole.HRGA,
    function: 'HRGA',
    employmentStatus: EmploymentStatus.CONTRACT,
    pointTargetTier: PointTargetTier.LEAD_MANAGEMENT,
    directManagerEmail: 'dhika@dutamedia.com',
    initialAccountMode: 'ACTIVE_CORE',
    assignmentReason: 'HRGA and Corporate Legal CV CIPTA DUTA TEKNOLOGI',
  },
  {
    no: '19',
    nik: '2026010840',
    fullName: 'Adi Setiawan',
    email: 'adisetiawan@gmail.com',
    jobTitle: 'Head of Engineering',
    role: CanonicalRole.HEAD,
    function: 'Engineering',
    employmentStatus: EmploymentStatus.CONTRACT,
    pointTargetTier: PointTargetTier.LEAD_MANAGEMENT,
    directManagerEmail: 'dhika@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Kepala Divisi Engineering (merangkap Reviewer Sementara Divisi Delivery)',
  },
  {
    no: '20',
    nik: '2026010841',
    fullName: 'Gunawan',
    email: 'gunawan@dutamedia.com',
    jobTitle: 'Front End Developer',
    role: CanonicalRole.EMPLOYEE,
    function: 'Engineering',
    employmentStatus: EmploymentStatus.PROBATION,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'adisetiawan@gmail.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Front End Developer (Masa Percobaan) Divisi Engineering',
  },
  {
    no: '21',
    nik: '2026010842',
    fullName: 'Lisa Yusti Innah Eka Wulan Ratna Ningsih',
    email: 'lisa@dutamedia.com',
    jobTitle: 'Finance',
    role: CanonicalRole.HEAD,
    function: 'Finance',
    employmentStatus: EmploymentStatus.PROBATION,
    pointTargetTier: PointTargetTier.LEAD_MANAGEMENT,
    directManagerEmail: 'dhika@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Kepala Divisi Finance (Masa Percobaan) & Penanggung Jawab Kategori FINANCE',
  },
  {
    no: '22',
    nik: '2026010844',
    fullName: 'Aisyaharani Nuriyanto',
    email: 'aisyaharani@dutamedia.com',
    jobTitle: 'Project Manager',
    role: CanonicalRole.PROJECT_MANAGER,
    function: 'Delivery',
    employmentStatus: EmploymentStatus.CONTRACT,
    pointTargetTier: PointTargetTier.LEAD_MANAGEMENT,
    directManagerEmail: 'adisetiawan@gmail.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Project Manager Divisi Delivery',
  },
  {
    no: '23',
    nik: '2026011143',
    fullName: 'Lailatul Fadhilla Nur Hidayatulla',
    email: 'dila@dutamedia.com',
    jobTitle: 'IT Support',
    role: CanonicalRole.EMPLOYEE,
    function: 'OperationsInfrastructure',
    employmentStatus: EmploymentStatus.PROBATION,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'nasrul@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason: 'IT Support (Masa Percobaan) Divisi Operations & Infrastructure',
  },
  {
    no: '24',
    nik: '2026020636',
    fullName: 'Hari Wibowo',
    email: 'hari.wibowo@dutamedia.com',
    jobTitle: 'Business Development Executive',
    role: CanonicalRole.EMPLOYEE,
    function: 'Sales',
    employmentStatus: EmploymentStatus.CONTRACT,
    pointTargetTier: PointTargetTier.STAFF_SENIOR,
    directManagerEmail: 'dhika@dutamedia.com',
    initialAccountMode: 'INVITED',
    assignmentReason:
      'Business Development Executive Divisi Sales — melapor langsung ke Direktur (sejajar Head Sales; poin & coaching dinilai Direktur)',
  },
  {
    no: '25',
    nik: null,
    fullName: 'Dinda Fajar Anggraini',
    email: 'dindafjr.04@gmail.com',
    jobTitle: 'Intern Admin HR',
    role: CanonicalRole.EMPLOYEE,
    function: 'HRGA',
    employmentStatus: EmploymentStatus.INTERN,
    pointTargetTier: PointTargetTier.JUNIOR_INTERN,
    directManagerEmail: 'gita@dutamedia.com',
    assignmentEndDate: '2027-01-27',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Magang Admin HR Divisi HR & GA (27/07/2026 - 27/01/2027)',
  },
  {
    no: '26',
    nik: null,
    fullName: 'Harry Phalosa Telumbanua',
    email: 'ryyphalosa@gmail.com',
    jobTitle: 'Intern Web Developer',
    role: CanonicalRole.EMPLOYEE,
    function: 'Engineering',
    employmentStatus: EmploymentStatus.INTERN,
    pointTargetTier: PointTargetTier.JUNIOR_INTERN,
    directManagerEmail: 'adisetiawan@gmail.com',
    assignmentEndDate: '2027-03-07',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Magang Web Developer Divisi Engineering (31/08/2026 - 07/03/2027)',
  },
  {
    no: '27',
    nik: null,
    fullName: 'Srikandini Wahyuningratri Putri',
    email: 'rikanwswp@gmail.com',
    jobTitle: 'Intern Employer Branding & Marketing',
    role: CanonicalRole.EMPLOYEE,
    function: 'Sales',
    employmentStatus: EmploymentStatus.INTERN,
    pointTargetTier: PointTargetTier.JUNIOR_INTERN,
    directManagerEmail: 'fatchurrozi@dutamedia.com',
    assignmentEndDate: '2027-05-31',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Magang Employer Branding & Marketing Divisi Sales (01/12/2026 - 31/05/2027)',
  },
  {
    no: '28',
    nik: null,
    fullName: 'Adyatma Irfananda Baskara Yudha',
    email: 'adyatmaaiby2101@gmail.com',
    jobTitle: 'Intern Employer Branding & Marketing',
    role: CanonicalRole.EMPLOYEE,
    function: 'Sales',
    employmentStatus: EmploymentStatus.INTERN,
    pointTargetTier: PointTargetTier.JUNIOR_INTERN,
    directManagerEmail: 'fatchurrozi@dutamedia.com',
    assignmentEndDate: '2027-04-30',
    initialAccountMode: 'INVITED',
    assignmentReason: 'Magang Employer Branding & Marketing Divisi Sales (16/12/2026 - 30/04/2027)',
  },
];

export const PRODUCTION_TEMP_REVIEWERS: ProductionTempReviewerEntry[] = [
  {
    delegateEmail: 'adisetiawan@gmail.com',
    targetFunction: 'Delivery',
    delegationReason:
      'Penunjukan resmi Adi Setiawan sebagai Reviewer Sementara Divisi Delivery selama posisi Head of Delivery belum terisi penuh.',
    durationDays: 180,
  },
];

/**
 * Draf 11 Penanggung Jawab Kategori Blocker resmi (5 kategori umum lainnya — APPROVAL,
 * CROSS_TEAM, RESOURCE, VENDOR, OTHER — sengaja tidak dipatok 1 orang agar otomatis mengikuti
 * atasan langsung pelapor atau divisi rekan yang dituju).
 */
export const PRODUCTION_CATEGORY_OWNERS: ProductionCategoryOwnerEntry[] = [
  {
    blockerType: 'TECHNICAL',
    ownerEmail: 'nickoyanutama@dutamedia.com',
    assignmentReason: 'Technical Lead menangani kendala teknis & kode program (DEC-017)',
  },
  {
    blockerType: 'INFRA',
    ownerEmail: 'achmad@dutamedia.com',
    assignmentReason: 'IT Specialist menangani kendala server & rilis sistem',
  },
  {
    blockerType: 'HOSTING_DOMAIN',
    ownerEmail: 'achmad@dutamedia.com',
    assignmentReason: 'IT Specialist memegang akses hosting, cloud, & domain perusahaan',
  },
  {
    blockerType: 'ACCESS_SECURITY',
    ownerEmail: 'bintang@dutamedia.com',
    assignmentReason: 'IT Support menangani akses akun & keamanan digital harian',
  },
  {
    blockerType: 'NETWORK',
    ownerEmail: 'fakhrizal.asshiddiq@dutamedia.com',
    assignmentReason: 'Network and Infrastructure menangani kendala jaringan & koneksi',
  },
  {
    blockerType: 'WORK_DEVICE',
    ownerEmail: 'rahianfatih@dutamedia.com',
    assignmentReason: 'Technical Support menangani kendala perangkat kerja harian',
  },
  {
    blockerType: 'OFFICE_FACILITY',
    ownerEmail: 'gita@dutamedia.com',
    assignmentReason: 'HRGA and Corporate Legal menangani fasilitas & sarana kantor',
  },
  {
    blockerType: 'REQUIREMENT',
    ownerEmail: 'diobayu@dutamedia.com',
    assignmentReason: 'Product Manager menangani kejelasan kebutuhan & arahan produk',
  },
  {
    blockerType: 'CLIENT',
    ownerEmail: 'fatchurrozi@dutamedia.com',
    assignmentReason: 'Head Sales menangani tindak lanjut calon klien & penawaran non-proyek',
  },
  {
    blockerType: 'FINANCE',
    ownerEmail: 'lisa@dutamedia.com',
    assignmentReason:
      'Kepala Divisi Finance (Lisa Yusti Innah) menangani pencairan operasional, tagihan vendor, & pembayaran agar alur tiket tidak terputus saat Oivi resign',
  },
  {
    blockerType: 'LEGAL',
    ownerEmail: 'gita@dutamedia.com',
    assignmentReason: 'HRGA and Corporate Legal menangani kontrak, NDA, & kepatuhan hukum',
  },
];

export const PRODUCTION_PROJECTS: ProductionProjectEntry[] = [];

/**
 * Daftar Hari Libur Nasional Indonesia 2027 (dapat disinkronkan / ditambah dari menu Kebijakan).
 */
export const PRODUCTION_HOLIDAYS_2027: ProductionHolidayEntry[] = [
  { date: '2027-01-01', name: 'Tahun Baru 2027 Masehi' },
  { date: '2027-01-05', name: 'Isra Mikraj Nabi Muhammad SAW' },
  { date: '2027-02-06', name: 'Tahun Baru Imlek 2578 Kongzili' },
  { date: '2027-03-09', name: 'Hari Suci Nyepi Tahun Baru Saka 1949' },
  { date: '2027-03-10', name: 'Hari Raya Idulfitri 1448 Hijriah (Hari ke-1)' },
  { date: '2027-03-11', name: 'Hari Raya Idulfitri 1448 Hijriah (Hari ke-2)' },
  { date: '2027-03-26', name: 'Wafat Yesus Kristus' },
  { date: '2027-03-28', name: 'Kebangkitan Yesus Kristus (Paskah)' },
  { date: '2027-05-01', name: 'Hari Buruh Internasional' },
  { date: '2027-05-06', name: 'Kenaikan Yesus Kristus' },
  { date: '2027-05-17', name: 'Hari Raya Iduladha 1448 Hijriah' },
  { date: '2027-05-20', name: 'Hari Raya Waisak 2571 BE' },
  { date: '2027-06-01', name: 'Hari Lahir Pancasila' },
  { date: '2027-06-06', name: 'Tahun Baru Islam 1449 Hijriah' },
  { date: '2027-08-15', name: 'Maulid Nabi Muhammad SAW' },
  { date: '2027-08-17', name: 'Hari Kemerdekaan Republik Indonesia' },
  { date: '2027-12-25', name: 'Hari Raya Natal' },
];

export const PRODUCTION_POLICY_OVERRIDES: ProductionPolicyOverridesData = {
  pointsEffectiveStartDate: '2027-01-04',
  checkinTiming: {
    morningOnTimeCutoff: '09:00',
    morningLockCutoff: '09:30',
    eodOnTimeCutoff: '18:00',
    eodLockCutoff: '21:00',
  },
  blockerSlaOperatingHours: {
    start: '08:00',
    end: '17:00',
  },
  pointValidationMode: 'MODE_1_MANUAL',
};

export const PRODUCTION_POLICY_OWNERS: Array<{
  policyCategory: PolicyCategory;
  ownerRole: 'CEO' | 'HRGA' | 'ADMIN';
}> = [
  { policyCategory: PolicyCategory.CHECKIN_TIMING, ownerRole: 'HRGA' },
  { policyCategory: PolicyCategory.HOLIDAY_WORK_POLICY, ownerRole: 'HRGA' },
  { policyCategory: PolicyCategory.BLOCKER_SLA, ownerRole: 'CEO' },
  { policyCategory: PolicyCategory.COMPLIANCE_THRESHOLD, ownerRole: 'HRGA' },
  { policyCategory: PolicyCategory.COMMITMENT_QUOTA, ownerRole: 'CEO' },
  { policyCategory: PolicyCategory.CORRECTION_WINDOW, ownerRole: 'HRGA' },
  { policyCategory: PolicyCategory.NOTIFICATION_REMINDER_THRESHOLD, ownerRole: 'ADMIN' },
  { policyCategory: PolicyCategory.POINT_SYSTEM, ownerRole: 'CEO' },
];

export const PRODUCTION_POSITIONS: ProductionPositionEntry[] = [
  { code: 'DIR_UTAMA', title: 'Direktur', divisionCode: 'Management', defaultRole: CanonicalRole.CEO_MANAGEMENT, parentCode: null, sortOrder: 10 },
  { code: 'SYS_ADMIN', title: 'Administrator Sistem WorkPulse', divisionCode: 'Management', defaultRole: CanonicalRole.SYSTEM_ADMIN, parentCode: null, sortOrder: 20 },
  { code: 'HEAD_RND', title: 'Research and Development', divisionCode: 'RnD', defaultRole: CanonicalRole.HEAD, parentCode: 'DIR_UTAMA', sortOrder: 30 },
  { code: 'HEAD_DELIVERY', title: 'Head of Delivery', divisionCode: 'Delivery', defaultRole: CanonicalRole.HEAD, parentCode: 'DIR_UTAMA', sortOrder: 40 },
  { code: 'PRODUCT_MGR', title: 'Product Manager', divisionCode: 'Delivery', defaultRole: CanonicalRole.PROJECT_MANAGER, parentCode: 'HEAD_DELIVERY', sortOrder: 50 },
  { code: 'PROJECT_MGR', title: 'Project Manager', divisionCode: 'Delivery', defaultRole: CanonicalRole.PROJECT_MANAGER, parentCode: 'HEAD_DELIVERY', sortOrder: 60 },
  { code: 'PRESALES_MKT_SUPPORT', title: 'Presales and Marketing Support', divisionCode: 'Delivery', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HEAD_DELIVERY', sortOrder: 70 },
  { code: 'HEAD_ENG', title: 'Head of Engineering', divisionCode: 'Engineering', defaultRole: CanonicalRole.HEAD, parentCode: 'DIR_UTAMA', sortOrder: 80 },
  { code: 'TECH_LEAD', title: 'Technical Lead', divisionCode: 'Engineering', defaultRole: CanonicalRole.SUPERVISOR, parentCode: 'HEAD_ENG', sortOrder: 90 },
  { code: 'SR_SWE', title: 'Senior Software Engineer', divisionCode: 'Engineering', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HEAD_ENG', sortOrder: 100 },
  { code: 'FULLSTACK_DEV', title: 'Fullstack Developer', divisionCode: 'Engineering', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HEAD_ENG', sortOrder: 110 },
  { code: 'FULLSTACK_MOBILE_DEV', title: 'Fullstack Mobile Developer', divisionCode: 'Engineering', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HEAD_ENG', sortOrder: 120 },
  { code: 'FRONTEND_DEV', title: 'Front End Developer', divisionCode: 'Engineering', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HEAD_ENG', sortOrder: 130 },
  { code: 'INTERN_WEB_DEV', title: 'Intern Web Developer', divisionCode: 'Engineering', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HEAD_ENG', sortOrder: 140 },
  { code: 'HEAD_OPS_INFRA', title: 'Head of Operations & Infrastructure', divisionCode: 'OperationsInfrastructure', defaultRole: CanonicalRole.HEAD, parentCode: 'DIR_UTAMA', sortOrder: 150 },
  { code: 'NETWORK_INFRA', title: 'Network and Infrastructure', divisionCode: 'OperationsInfrastructure', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HEAD_OPS_INFRA', sortOrder: 160 },
  { code: 'IT_SPECIALIST', title: 'IT Specialist', divisionCode: 'OperationsInfrastructure', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HEAD_OPS_INFRA', sortOrder: 170 },
  { code: 'TECH_SUPPORT', title: 'Technical Support', divisionCode: 'OperationsInfrastructure', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HEAD_OPS_INFRA', sortOrder: 180 },
  { code: 'IT_SUPPORT', title: 'IT Support', divisionCode: 'OperationsInfrastructure', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HEAD_OPS_INFRA', sortOrder: 190 },
  { code: 'HEAD_SALES', title: 'Head Sales', divisionCode: 'Sales', defaultRole: CanonicalRole.HEAD, parentCode: 'DIR_UTAMA', sortOrder: 200 },
  { code: 'BIZ_DEV_EXEC', title: 'Business Development Executive', divisionCode: 'Sales', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'DIR_UTAMA', sortOrder: 210 },
  { code: 'INTERN_EBM', title: 'Intern Employer Branding & Marketing', divisionCode: 'Sales', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HEAD_SALES', sortOrder: 220 },
  { code: 'HEAD_FINANCE', title: 'Head of Finance', divisionCode: 'Finance', defaultRole: CanonicalRole.HEAD, parentCode: 'DIR_UTAMA', sortOrder: 230 },
  { code: 'FINANCE_STAFF', title: 'Finance Staff', divisionCode: 'Finance', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HEAD_FINANCE', sortOrder: 240 },
  { code: 'HRGA_CORP_LEGAL', title: 'HRGA and Corporate Legal', divisionCode: 'HRGA', defaultRole: CanonicalRole.HRGA, parentCode: 'DIR_UTAMA', sortOrder: 250 },
  { code: 'GA_SECURITY', title: 'General Affairs (Security)', divisionCode: 'HRGA', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HRGA_CORP_LEGAL', sortOrder: 260 },
  { code: 'GA_OB_MESSENGER', title: 'General Affairs (Office Boy & Messenger)', divisionCode: 'HRGA', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HRGA_CORP_LEGAL', sortOrder: 270 },
  { code: 'INTERN_ADMIN_HR', title: 'Intern Admin HR', divisionCode: 'HRGA', defaultRole: CanonicalRole.EMPLOYEE, parentCode: 'HRGA_CORP_LEGAL', sortOrder: 280 },
];

export const COMPANY_PRODUCTION_DATASET: CompanyProductionDataset = {
  companyProfile: COMPANY_PROFILE,
  positions: PRODUCTION_POSITIONS,
  users: PRODUCTION_USERS,
  tempReviewers: PRODUCTION_TEMP_REVIEWERS,
  categoryOwners: PRODUCTION_CATEGORY_OWNERS,
  projects: PRODUCTION_PROJECTS,
  holidays: PRODUCTION_HOLIDAYS_2027,
  policyOverrides: PRODUCTION_POLICY_OVERRIDES,
  policyOwnerCategories: PRODUCTION_POLICY_OWNERS,
};
