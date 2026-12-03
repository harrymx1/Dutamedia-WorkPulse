-- Revisi Presentasi #2 — Gelombang 1:
-- Urutan 2 Tingkat pada Master Kategori Blocker (Kelompok dulu via group_order, lalu kategori di dalam kelompok via sort_order).

ALTER TABLE "blocker_categories"
  ADD COLUMN IF NOT EXISTS "group_order" INTEGER NOT NULL DEFAULT 100;

-- Backfill urutan baku 5 kelompok utama; kelompok kustom di luar 5 kelompok diletakkan di urutan 50 (sebelum 5. Lainnya = 999).
UPDATE "blocker_categories"
SET "group_order" = CASE
  WHEN "code" = 'OTHER' OR "group_name" = '5. Lainnya' THEN 999
  WHEN "group_name" = '1. Teknis & Sistem' THEN 10
  WHEN "group_name" = '2. Kantor & Perangkat' THEN 20
  WHEN "group_name" = '3. Orang & Keputusan' THEN 30
  WHEN "group_name" = '4. Pihak Luar, Uang & Hukum' THEN 40
  ELSE 50
END;

-- Normalisasi sort_order per kelompok untuk 16 kategori bawaan agar setiap kelompok dimulai rapi dari 10, 20, 30, 40 (kecuali OTHER = 999).
UPDATE "blocker_categories"
SET "sort_order" = CASE "code"
  WHEN 'TECHNICAL' THEN 10
  WHEN 'INFRA' THEN 20
  WHEN 'HOSTING_DOMAIN' THEN 30
  WHEN 'ACCESS_SECURITY' THEN 40
  WHEN 'NETWORK' THEN 10
  WHEN 'WORK_DEVICE' THEN 20
  WHEN 'OFFICE_FACILITY' THEN 30
  WHEN 'REQUIREMENT' THEN 10
  WHEN 'APPROVAL' THEN 20
  WHEN 'CROSS_TEAM' THEN 30
  WHEN 'RESOURCE' THEN 40
  WHEN 'CLIENT' THEN 10
  WHEN 'VENDOR' THEN 20
  WHEN 'FINANCE' THEN 30
  WHEN 'LEGAL' THEN 40
  WHEN 'OTHER' THEN 999
  ELSE "sort_order"
END
WHERE "code" IN (
  'TECHNICAL', 'INFRA', 'HOSTING_DOMAIN', 'ACCESS_SECURITY',
  'NETWORK', 'WORK_DEVICE', 'OFFICE_FACILITY',
  'REQUIREMENT', 'APPROVAL', 'CROSS_TEAM', 'RESOURCE',
  'CLIENT', 'VENDOR', 'FINANCE', 'LEGAL', 'OTHER'
);

CREATE INDEX IF NOT EXISTS "idx_blocker_categories_active_group_sort"
  ON "blocker_categories"("is_active", "group_order", "sort_order");
