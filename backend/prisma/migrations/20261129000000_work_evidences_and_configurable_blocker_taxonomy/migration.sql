-- Gelombang 2: Bukti Pekerjaan Sebelum & Sesudah (work_evidences) + Master Data Kategori & Dampak Blocker Dinamis.

-- ============================================================================
-- 1. Bukti Pekerjaan Sebelum & Sesudah (Before-After Evidence)
-- ============================================================================
DO $$ BEGIN
  CREATE TYPE "evidence_stage_enum" AS ENUM ('BEFORE', 'AFTER');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "evidence_type_enum" AS ENUM ('FILE', 'LINK');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "commitments"
  ADD COLUMN IF NOT EXISTS "no_before_evidence_declared" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE "additional_works"
  ADD COLUMN IF NOT EXISTS "no_before_evidence_declared" BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS "work_evidences" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "uploaded_by_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "commitment_id" UUID NULL REFERENCES "commitments"("id") ON DELETE CASCADE,
  "additional_work_id" UUID NULL REFERENCES "additional_works"("id") ON DELETE CASCADE,
  "stage" "evidence_stage_enum" NOT NULL,
  "evidence_type" "evidence_type_enum" NOT NULL,
  "file_name" VARCHAR(255) NULL,
  "mime_type" VARCHAR(120) NULL,
  "file_size" INTEGER NULL,
  "file_data" BYTEA NULL,
  "external_url" VARCHAR(1000) NULL,
  "caption" TEXT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_work_evidences_commitment_stage"
  ON "work_evidences"("commitment_id", "stage");

CREATE INDEX IF NOT EXISTS "idx_work_evidences_additional_stage"
  ON "work_evidences"("additional_work_id", "stage");

CREATE INDEX IF NOT EXISTS "idx_work_evidences_uploader"
  ON "work_evidences"("uploaded_by_user_id", "created_at");

-- ============================================================================
-- 2. Master Data Kategori & Dampak Blocker Dinamis (Configurable)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "blocker_categories" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "code" VARCHAR(64) NOT NULL UNIQUE,
  "group_name" VARCHAR(120) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "examples" TEXT NOT NULL,
  "default_division" "canonical_function_enum" NULL,
  "default_division_label" VARCHAR(120) NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 100,
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "is_system_default" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_by_user_id" UUID NULL,
  "updated_by_user_id" UUID NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_blocker_categories_active_sort"
  ON "blocker_categories"("is_active", "sort_order");

CREATE TABLE IF NOT EXISTS "blocker_impacts" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "code" VARCHAR(64) NOT NULL UNIQUE,
  "name" VARCHAR(150) NOT NULL,
  "meaning" TEXT NOT NULL,
  "examples" TEXT NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 100,
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "is_system_default" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_by_user_id" UUID NULL,
  "updated_by_user_id" UUID NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_blocker_impacts_active_sort"
  ON "blocker_impacts"("is_active", "sort_order");

-- Migrasi aman kolom blocker_tickets dan blocker_category_owners dari ENUM statis ke VARCHAR(64)
ALTER TABLE "blocker_tickets"
  ALTER COLUMN "type" TYPE VARCHAR(64) USING "type"::text,
  ALTER COLUMN "impact" TYPE VARCHAR(64) USING "impact"::text,
  ALTER COLUMN "impacts" DROP DEFAULT,
  ALTER COLUMN "impacts" TYPE VARCHAR(64)[] USING "impacts"::text[],
  ALTER COLUMN "impacts" SET DEFAULT '{}'::VARCHAR(64)[];

ALTER TABLE "blocker_category_owners"
  ALTER COLUMN "blocker_type" TYPE VARCHAR(64) USING "blocker_type"::text;

-- Seed awal idempoten 16 Kategori Kendala baku (Tahap 1)
INSERT INTO "blocker_categories" ("code", "group_name", "name", "examples", "default_division", "default_division_label", "sort_order", "is_active", "is_system_default")
VALUES
  ('TECHNICAL', '1. Teknis & Sistem', 'Teknis & Kode Program', 'Bug aplikasi, error kode, query database lambat, skenario tes gagal', NULL, NULL, 10, TRUE, TRUE),
  ('INFRA', '1. Teknis & Sistem', 'Server & Rilis Sistem', 'Server (kantor/cloud) bermasalah, server staging mati, proses rilis/deploy gagal', 'Operations & Infrastructure', 'Operations & Infrastructure', 20, TRUE, TRUE),
  ('HOSTING_DOMAIN', '1. Teknis & Sistem', 'Hosting, Cloud & Domain', 'Layanan hosting/cloud gangguan, domain mati, sertifikat SSL habis', 'Operations & Infrastructure', 'Operations & Infrastructure', 30, TRUE, TRUE),
  ('ACCESS_SECURITY', '1. Teknis & Sistem', 'Akses & Keamanan Digital', 'Tidak bisa login akun kerja, belum punya hak akses folder/aplikasi, email mencurigakan/diretas', 'Operations & Infrastructure', 'Operations & Infrastructure', 40, TRUE, TRUE),
  ('NETWORK', '2. Kantor & Perangkat', 'Jaringan & Koneksi', 'Internet kantor mati, gangguan provider internet, WiFi lemah, VPN gagal konek', 'Operations & Infrastructure', 'Operations & Infrastructure', 50, TRUE, TRUE),
  ('WORK_DEVICE', '2. Kantor & Perangkat', 'Perangkat Kerja', 'Laptop/komputer error, HP operasional rusak, printer macet, butuh mouse/kabel/alat kerja', 'Operations & Infrastructure', 'Operations & Infrastructure', 60, TRUE, TRUE),
  ('OFFICE_FACILITY', '2. Kantor & Perangkat', 'Fasilitas & Sarana Kantor', 'Listrik mati, AC rusak, ruang rapat penuh, ATK habis, kendaraan kantor mogok, urusan gedung', 'HRGA', 'HRGA & General Affairs', 70, TRUE, TRUE),
  ('REQUIREMENT', '3. Orang & Keputusan', 'Kebutuhan & Arahan Kerja', 'Instruksi tugas belum jelas, spesifikasi produk berubah, anak magang butuh arahan kerja', NULL, NULL, 80, TRUE, TRUE),
  ('APPROVAL', '3. Orang & Keputusan', 'Persetujuan & Tanda Tangan', 'Menunggu ACC atau tanda tangan atasan untuk dokumen, penawaran, pengajuan, atau rilis', NULL, NULL, 90, TRUE, TRUE),
  ('CROSS_TEAM', '3. Orang & Keputusan', 'Menunggu Tim / Rekan Lain', 'Menunggu data dari divisi lain, menunggu review kode, menunggu materi desain/konten', NULL, NULL, 100, TRUE, TRUE),
  ('RESOURCE', '3. Orang & Keputusan', 'Tenaga & Kapasitas Tim', 'Beban kerja menumpuk (kurang orang), rekan satu tim sakit/cuti mendadak, butuh bantuan keahlian khusus', NULL, NULL, 110, TRUE, TRUE),
  ('CLIENT', '4. Pihak Luar, Uang & Hukum', 'Klien & Calon Klien', 'Klien lambat kirim data/umpan balik, jadwal demo/UAT diundur klien, calon klien belum balas penawaran', 'Sales Enablement & Presales', 'Sales & Commercial', 120, TRUE, TRUE),
  ('VENDOR', '4. Pihak Luar, Uang & Hukum', 'Vendor & Pihak Ketiga', 'Layanan pihak luar bermasalah (API/payment gateway error, lisensi habis, vendor cetak/jasa telat)', NULL, NULL, 130, TRUE, TRUE),
  ('FINANCE', '4. Pihak Luar, Uang & Hukum', 'Keuangan & Pembayaran', 'Pencairan dana operasional tertahan, tagihan vendor/server belum dibayar, kendala pajak/invoicing klien', 'Finance', 'Finance', 140, TRUE, TRUE),
  ('LEGAL', '4. Pihak Luar, Uang & Hukum', 'Hukum, Kontrak & Perizinan', 'Menunggu surat perjanjian (kontrak/MoU), surat kerahasiaan data, atau izin resmi selesai diurus', 'HRGA', 'HRGA & Legal', 150, TRUE, TRUE),
  ('OTHER', '5. Lainnya', 'Kendala Lainnya', 'Kendala pekerjaan di luar kategori di atas (bukan untuk keluhan pribadi seperti gaji atau cuti)', NULL, NULL, 999, TRUE, TRUE)
ON CONFLICT ("code") DO NOTHING;

-- Seed awal idempoten 9 Dampak Kendala baku (Tahap 1)
INSERT INTO "blocker_impacts" ("code", "name", "meaning", "examples", "sort_order", "is_active", "is_system_default")
VALUES
  ('TASK', 'Tugas Pribadi', 'Hanya menghambat 1 tugas milik pelapor sendiri. Rekan lain tidak terganggu.', 'Laptop pelapor hang, akun pribadi pelapor belum aktif, materi ketikan sendiri belum selesai.', 10, TRUE, TRUE),
  ('TEAM', 'Satu Tim / Divisi', 'Menghambat pekerjaan beberapa rekan kerja dalam satu tim yang sama.', 'Form rekap tim Finance error bersamaan, printer tim Admin/GA macet saat mau cetak berkas tim.', 20, TRUE, TRUE),
  ('MILESTONE', 'Target & Tenggat Waktu', 'Mengancam jadwal tenggat penting yang sudah disepakati (deadline rilis, tutup buku bulanan, target kirim laporan).', 'Dokumen penawaran belum selesai padahal sore ini harus dikirim, laporan audit pajak belum beres jelang batas akhir.', 30, TRUE, TRUE),
  ('PROJECT', 'Jadwal Proyek Lintas Tim', 'Menghambat jadwal proyek besar yang melibatkan kerja sama beberapa tim sekaligus.', 'Bagian desain telat kirim gambar sehingga tim programmer dan tim penguji tidak bisa lanjut kerja.', 40, TRUE, TRUE),
  ('COMPANY_OPS', 'Operasional Kantor', 'Mengganggu aktivitas kerja banyak orang di kantor di luar urusan proyek.', 'Internet kantor mati total, listrik gedung padam, air/AC kantor mati, kendaraan operasional mogok saat mau antar dokumen.', 50, TRUE, TRUE),
  ('PRODUCTION', 'Layanan Langsung Pengguna', 'Aplikasi, website, atau sistem yang sedang aktif dipakai klien/publik mengalami gangguan atau mati.', 'Server website aplikasi klien tiba-tiba mati, tombol pembayaran di aplikasi error saat dipakai belanja.', 60, TRUE, TRUE),
  ('CLIENT', 'Kepuasan & Hubungan Klien', 'Berisiko membuat klien komplain, membatalkan kerja sama, atau merusak citra perusahaan.', 'Klien kecewa karena jadwal pelatihan diundur sepihak, calon klien batal tanda tangan karena penawaran lambat dikirim.', 70, TRUE, TRUE),
  ('FINANCIAL', 'Keuangan & Kerugian Uang', 'Berpotensi menimbulkan kerugian uang tunai, denda keterlambatan, atau pemborosan anggaran.', 'Tagihan server telat dibayar sehingga kena denda, salah hitung nominal faktur, uang kas operasional hilang.', 80, TRUE, TRUE),
  ('COMPLIANCE', 'Hukum & Keamanan Data', 'Berisiko melanggar undang-undang, perjanjian kontrak resmi, atau bahaya kebocoran data rahasia.', 'Menjalankan proyek tanpa izin tertulis klien, dokumen rahasia kantor tersebar, keterlambatan lapor pajak resmi.', 90, TRUE, TRUE)
ON CONFLICT ("code") DO NOTHING;
