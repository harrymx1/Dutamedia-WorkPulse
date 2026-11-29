-- Gelombang 3: Keterkaitan/Dependensi Antar-Blocker (DAG), Pause/Resume Internal & Eksternal, serta SLA Adaptif.

-- 1. Tambahkan status PAUSED pada blocker_status_enum
ALTER TYPE "blocker_status_enum" ADD VALUE IF NOT EXISTS 'PAUSED';

-- 2. Enum jenis keterkaitan dan kategori jeda tiket
DO $$ BEGIN
  CREATE TYPE "blocker_dependency_type_enum" AS ENUM ('BLOCKS', 'RELATED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "blocker_pause_category_enum" AS ENUM ('EXTERNAL_DEPENDENCY', 'DEPENDENCY_WAIT', 'INTERNAL_JUSTIFIED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 3. Tambahkan kolom jeda & SLA adaptif pada blocker_tickets
ALTER TABLE "blocker_tickets"
  ADD COLUMN IF NOT EXISTS "is_paused" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "paused_at" TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS "pause_category" "blocker_pause_category_enum" NULL,
  ADD COLUMN IF NOT EXISTS "pause_reason" TEXT NULL,
  ADD COLUMN IF NOT EXISTS "pause_external_party" VARCHAR(150) NULL,
  ADD COLUMN IF NOT EXISTS "pause_expected_resume_at" TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS "paused_by_user_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "previous_status_before_pause" "blocker_status_enum" NULL,
  ADD COLUMN IF NOT EXISTS "total_paused_seconds" INTEGER NOT NULL DEFAULT 0;

-- 4. Tabel Keterkaitan / Dependensi Antar-Blocker (Cycle-Free DAG untuk BLOCKS, bebas untuk RELATED)
CREATE TABLE IF NOT EXISTS "blocker_dependencies" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "blocker_id" UUID NOT NULL REFERENCES "blocker_tickets"("id") ON DELETE CASCADE,
  "depends_on_blocker_id" UUID NOT NULL REFERENCES "blocker_tickets"("id") ON DELETE CASCADE,
  "relation_type" "blocker_dependency_type_enum" NOT NULL DEFAULT 'BLOCKS',
  "note" TEXT NULL,
  "created_by_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chk_blocker_dep_not_self" CHECK ("blocker_id" <> "depends_on_blocker_id"),
  CONSTRAINT "uq_blocker_dependency_pair" UNIQUE ("blocker_id", "depends_on_blocker_id")
);

CREATE INDEX IF NOT EXISTS "idx_blocker_dep_blocker" ON "blocker_dependencies"("blocker_id");
CREATE INDEX IF NOT EXISTS "idx_blocker_dep_target" ON "blocker_dependencies"("depends_on_blocker_id");

-- 5. Tabel Riwayat Audit Jeda & Lanjutkan Tiket (Pause/Resume Log)
CREATE TABLE IF NOT EXISTS "blocker_pause_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "blocker_id" UUID NOT NULL REFERENCES "blocker_tickets"("id") ON DELETE CASCADE,
  "category" "blocker_pause_category_enum" NOT NULL,
  "reason" TEXT NOT NULL,
  "external_party_name" VARCHAR(150) NULL,
  "evidence_note" TEXT NULL,
  "expected_resume_at" TIMESTAMPTZ NULL,
  "paused_by_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "paused_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resumed_by_user_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
  "resumed_at" TIMESTAMPTZ NULL,
  "resume_note" TEXT NULL,
  "duration_seconds" INTEGER NULL,
  "is_auto_resumed" BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS "idx_blocker_pause_logs_blocker" ON "blocker_pause_logs"("blocker_id", "paused_at");
