import { CanonicalFunction } from '@prisma/client';

export interface DefaultBlockerCategorySeed {
  code: string;
  groupName: string;
  groupOrder: number;
  name: string;
  examples: string;
  defaultDivision: CanonicalFunction | null;
  defaultDivisionLabel: string | null;
  sortOrder: number;
  isSystemDefault: boolean;
}

export interface DefaultBlockerImpactSeed {
  code: string;
  name: string;
  meaning: string;
  examples: string;
  sortOrder: number;
  isSystemDefault: boolean;
}

export const DEFAULT_BLOCKER_CATEGORIES: readonly DefaultBlockerCategorySeed[] = [
  {
    code: 'TECHNICAL',
    groupName: '1. Teknis & Sistem',
    groupOrder: 10,
    name: 'Teknis & Kode Program',
    examples: 'Bug aplikasi, error kode, query database lambat, skenario tes gagal',
    defaultDivision: null,
    defaultDivisionLabel: null,
    sortOrder: 10,
    isSystemDefault: true,
  },
  {
    code: 'INFRA',
    groupName: '1. Teknis & Sistem',
    groupOrder: 10,
    name: 'Server & Rilis Sistem',
    examples: 'Server (kantor/cloud) bermasalah, server staging mati, proses rilis/deploy gagal',
    defaultDivision: CanonicalFunction.OperationsInfrastructure,
    defaultDivisionLabel: 'Operations & Infrastructure',
    sortOrder: 20,
    isSystemDefault: true,
  },
  {
    code: 'HOSTING_DOMAIN',
    groupName: '1. Teknis & Sistem',
    groupOrder: 10,
    name: 'Hosting, Cloud & Domain',
    examples: 'Layanan hosting/cloud gangguan, domain mati, sertifikat SSL habis',
    defaultDivision: CanonicalFunction.OperationsInfrastructure,
    defaultDivisionLabel: 'Operations & Infrastructure',
    sortOrder: 30,
    isSystemDefault: true,
  },
  {
    code: 'ACCESS_SECURITY',
    groupName: '1. Teknis & Sistem',
    groupOrder: 10,
    name: 'Akses & Keamanan Digital',
    examples: 'Tidak bisa login akun kerja, belum punya hak akses folder/aplikasi, email mencurigakan/diretas',
    defaultDivision: CanonicalFunction.OperationsInfrastructure,
    defaultDivisionLabel: 'Operations & Infrastructure',
    sortOrder: 40,
    isSystemDefault: true,
  },
  {
    code: 'NETWORK',
    groupName: '2. Kantor & Perangkat',
    groupOrder: 20,
    name: 'Jaringan & Koneksi',
    examples: 'Internet kantor mati, gangguan provider internet, WiFi lemah, VPN gagal konek',
    defaultDivision: CanonicalFunction.OperationsInfrastructure,
    defaultDivisionLabel: 'Operations & Infrastructure',
    sortOrder: 10,
    isSystemDefault: true,
  },
  {
    code: 'WORK_DEVICE',
    groupName: '2. Kantor & Perangkat',
    groupOrder: 20,
    name: 'Perangkat Kerja',
    examples: 'Laptop/komputer error, HP operasional rusak, printer macet, butuh mouse/kabel/alat kerja',
    defaultDivision: CanonicalFunction.OperationsInfrastructure,
    defaultDivisionLabel: 'Operations & Infrastructure',
    sortOrder: 20,
    isSystemDefault: true,
  },
  {
    code: 'OFFICE_FACILITY',
    groupName: '2. Kantor & Perangkat',
    groupOrder: 20,
    name: 'Fasilitas & Sarana Kantor',
    examples: 'Listrik mati, AC rusak, ruang rapat penuh, ATK habis, kendaraan kantor mogok, urusan gedung',
    defaultDivision: CanonicalFunction.HRGA,
    defaultDivisionLabel: 'HRGA & General Affairs',
    sortOrder: 30,
    isSystemDefault: true,
  },
  {
    code: 'REQUIREMENT',
    groupName: '3. Orang & Keputusan',
    groupOrder: 30,
    name: 'Kebutuhan & Arahan Kerja',
    examples: 'Instruksi tugas belum jelas, spesifikasi produk berubah, anak magang butuh arahan kerja',
    defaultDivision: null,
    defaultDivisionLabel: null,
    sortOrder: 10,
    isSystemDefault: true,
  },
  {
    code: 'APPROVAL',
    groupName: '3. Orang & Keputusan',
    groupOrder: 30,
    name: 'Persetujuan & Tanda Tangan',
    examples: 'Menunggu ACC atau tanda tangan atasan untuk dokumen, penawaran, pengajuan, atau rilis',
    defaultDivision: null,
    defaultDivisionLabel: null,
    sortOrder: 20,
    isSystemDefault: true,
  },
  {
    code: 'CROSS_TEAM',
    groupName: '3. Orang & Keputusan',
    groupOrder: 30,
    name: 'Menunggu Tim / Rekan Lain',
    examples: 'Menunggu data dari divisi lain, menunggu review kode, menunggu materi desain/konten',
    defaultDivision: null,
    defaultDivisionLabel: null,
    sortOrder: 30,
    isSystemDefault: true,
  },
  {
    code: 'RESOURCE',
    groupName: '3. Orang & Keputusan',
    groupOrder: 30,
    name: 'Tenaga & Kapasitas Tim',
    examples: 'Beban kerja menumpuk (kurang orang), rekan satu tim sakit/cuti mendadak, butuh bantuan keahlian khusus',
    defaultDivision: null,
    defaultDivisionLabel: null,
    sortOrder: 40,
    isSystemDefault: true,
  },
  {
    code: 'CLIENT',
    groupName: '4. Pihak Luar, Uang & Hukum',
    groupOrder: 40,
    name: 'Klien & Calon Klien',
    examples: 'Klien lambat kirim data/umpan balik, jadwal demo/UAT diundur klien, calon klien belum balas penawaran',
    defaultDivision: CanonicalFunction.SalesEnablementPresales,
    defaultDivisionLabel: 'Sales & Commercial',
    sortOrder: 10,
    isSystemDefault: true,
  },
  {
    code: 'VENDOR',
    groupName: '4. Pihak Luar, Uang & Hukum',
    groupOrder: 40,
    name: 'Vendor & Pihak Ketiga',
    examples: 'Layanan pihak luar bermasalah (API/payment gateway error, lisensi habis, vendor cetak/jasa telat)',
    defaultDivision: null,
    defaultDivisionLabel: null,
    sortOrder: 20,
    isSystemDefault: true,
  },
  {
    code: 'FINANCE',
    groupName: '4. Pihak Luar, Uang & Hukum',
    groupOrder: 40,
    name: 'Keuangan & Pembayaran',
    examples: 'Pencairan dana operasional tertahan, tagihan vendor/server belum dibayar, kendala pajak/invoicing klien',
    defaultDivision: CanonicalFunction.Finance,
    defaultDivisionLabel: 'Finance',
    sortOrder: 30,
    isSystemDefault: true,
  },
  {
    code: 'LEGAL',
    groupName: '4. Pihak Luar, Uang & Hukum',
    groupOrder: 40,
    name: 'Hukum, Kontrak & Perizinan',
    examples: 'Menunggu surat perjanjian (kontrak/MoU), surat kerahasiaan data, atau izin resmi selesai diurus',
    defaultDivision: CanonicalFunction.HRGA,
    defaultDivisionLabel: 'HRGA & Legal',
    sortOrder: 40,
    isSystemDefault: true,
  },
  {
    code: 'OTHER',
    groupName: '5. Lainnya',
    groupOrder: 999,
    name: 'Kendala Lainnya',
    examples: 'Kendala pekerjaan di luar kategori di atas (bukan untuk keluhan pribadi seperti gaji atau cuti)',
    defaultDivision: null,
    defaultDivisionLabel: null,
    sortOrder: 999,
    isSystemDefault: true,
  },
];

export const DEFAULT_BLOCKER_IMPACTS: readonly DefaultBlockerImpactSeed[] = [
  {
    code: 'TASK',
    name: 'Tugas Pribadi',
    meaning: 'Hanya menghambat 1 tugas milik pelapor sendiri. Rekan lain tidak terganggu.',
    examples: 'Laptop pelapor hang, akun pribadi pelapor belum aktif, materi ketikan sendiri belum selesai.',
    sortOrder: 10,
    isSystemDefault: true,
  },
  {
    code: 'TEAM',
    name: 'Satu Tim / Divisi',
    meaning: 'Menghambat pekerjaan beberapa rekan kerja dalam satu tim yang sama.',
    examples: 'Form rekap tim Finance error bersamaan, printer tim Admin/GA macet saat mau cetak berkas tim.',
    sortOrder: 20,
    isSystemDefault: true,
  },
  {
    code: 'MILESTONE',
    name: 'Target & Tenggat Waktu',
    meaning: 'Mengancam jadwal tenggat penting yang sudah disepakati (deadline rilis, tutup buku bulanan, target kirim laporan).',
    examples: 'Dokumen penawaran belum selesai padahal sore ini harus dikirim, laporan audit pajak belum beres jelang batas akhir.',
    sortOrder: 30,
    isSystemDefault: true,
  },
  {
    code: 'PROJECT',
    name: 'Jadwal Proyek Lintas Tim',
    meaning: 'Menghambat jadwal proyek besar yang melibatkan kerja sama beberapa tim sekaligus.',
    examples: 'Bagian desain telat kirim gambar sehingga tim programmer dan tim penguji tidak bisa lanjut kerja.',
    sortOrder: 40,
    isSystemDefault: true,
  },
  {
    code: 'COMPANY_OPS',
    name: 'Operasional Kantor',
    meaning: 'Mengganggu aktivitas kerja banyak orang di kantor di luar urusan proyek.',
    examples: 'Internet kantor mati total, listrik gedung padam, air/AC kantor mati, kendaraan operasional mogok saat mau antar dokumen.',
    sortOrder: 50,
    isSystemDefault: true,
  },
  {
    code: 'PRODUCTION',
    name: 'Layanan Langsung Pengguna',
    meaning: 'Aplikasi, website, atau sistem yang sedang aktif dipakai klien/publik mengalami gangguan atau mati.',
    examples: 'Server website aplikasi klien tiba-tiba mati, tombol pembayaran di aplikasi error saat dipakai belanja.',
    sortOrder: 60,
    isSystemDefault: true,
  },
  {
    code: 'CLIENT',
    name: 'Kepuasan & Hubungan Klien',
    meaning: 'Berisiko membuat klien komplain, membatalkan kerja sama, atau merusak citra perusahaan.',
    examples: 'Klien kecewa karena jadwal pelatihan diundur sepihak, calon klien batal tanda tangan karena penawaran lambat dikirim.',
    sortOrder: 70,
    isSystemDefault: true,
  },
  {
    code: 'FINANCIAL',
    name: 'Keuangan & Kerugian Uang',
    meaning: 'Berpotensi menimbulkan kerugian uang tunai, denda keterlambatan, atau pemborosan anggaran.',
    examples: 'Tagihan server telat dibayar sehingga kena denda, salah hitung nominal faktur, uang kas operasional hilang.',
    sortOrder: 80,
    isSystemDefault: true,
  },
  {
    code: 'COMPLIANCE',
    name: 'Hukum & Keamanan Data',
    meaning: 'Berisiko melanggar undang-undang, perjanjian kontrak resmi, atau bahaya kebocoran data rahasia.',
    examples: 'Menjalankan proyek tanpa izin tertulis klien, dokumen rahasia kantor tersebar, keterlambatan lapor pajak resmi.',
    sortOrder: 90,
    isSystemDefault: true,
  },
];

export const CANONICAL_FUNCTION_LABELS: Record<string, string> = {
  Engineering: 'Engineering',
  Quality: 'Quality Assurance',
  OperationsInfrastructure: 'Operations & Infrastructure',
  RnD: 'R&D & Technical Advisory',
  Delivery: 'Delivery & Project Management',
  BusinessDevelopment: 'Business Development',
  SalesEnablementPresales: 'Sales & Commercial',
  Finance: 'Finance',
  HRGA: 'HRGA & Legal',
  Management: 'Executive Management',
};

export const DYNAMIC_BLOCKER_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  DEFAULT_BLOCKER_CATEGORIES.map((c) => [c.code, c.name]),
);

export const DYNAMIC_BLOCKER_IMPACT_LABELS: Record<string, string> = Object.fromEntries(
  DEFAULT_BLOCKER_IMPACTS.map((i) => [i.code, `${i.name} (${i.meaning})`]),
);

export const DYNAMIC_BLOCKER_DIVISION_ROUTING: Record<
  string,
  { function: CanonicalFunction; label: string }
> = Object.fromEntries(
  DEFAULT_BLOCKER_CATEGORIES.filter((c) => c.defaultDivision).map((c) => [
    c.code,
    {
      function: c.defaultDivision!,
      label: c.defaultDivisionLabel || CANONICAL_FUNCTION_LABELS[c.defaultDivision!] || String(c.defaultDivision!),
    },
  ]),
);

export function syncDynamicBlockerTaxonomyRegistry(payload: {
  typeLabels?: Record<string, string>;
  impactLabels?: Record<string, string>;
  divisionRouting?: Record<string, { function: CanonicalFunction; label: string }>;
}): void {
  if (payload.typeLabels) {
    Object.assign(DYNAMIC_BLOCKER_TYPE_LABELS, payload.typeLabels);
  }
  if (payload.impactLabels) {
    Object.assign(DYNAMIC_BLOCKER_IMPACT_LABELS, payload.impactLabels);
  }
  if (payload.divisionRouting) {
    for (const key of Object.keys(DYNAMIC_BLOCKER_DIVISION_ROUTING)) {
      delete DYNAMIC_BLOCKER_DIVISION_ROUTING[key];
    }
    Object.assign(DYNAMIC_BLOCKER_DIVISION_ROUTING, payload.divisionRouting);
  }
}

