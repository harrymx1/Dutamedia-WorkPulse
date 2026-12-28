-- Fase 5 (L-03 & L-04):
-- 1. Metadata penyimpanan berkas bukti di Object Storage / Disk Persisten (kompatibel mundur dengan file_data lama)
-- 2. Tabel pengunci atomik penjadwal 24 jam (aman untuk Supabase PgBouncer Transaction Pooler & PostgreSQL kantor)

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'evidence_storage_provider_enum') THEN
    CREATE TYPE "evidence_storage_provider_enum" AS ENUM (
      'DATABASE_LEGACY',
      'LOCAL_DISK',
      'SUPABASE',
      'S3'
    );
  END IF;
END $$;

ALTER TABLE "work_evidences"
  ADD COLUMN IF NOT EXISTS "storage_provider" "evidence_storage_provider_enum",
  ADD COLUMN IF NOT EXISTS "storage_bucket" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "storage_key" VARCHAR(500);

CREATE INDEX IF NOT EXISTS "idx_work_evidences_storage_key"
  ON "work_evidences"("storage_key");

CREATE INDEX IF NOT EXISTS "idx_work_evidences_created_at"
  ON "work_evidences"("created_at");

CREATE TABLE IF NOT EXISTS "system_job_locks" (
  "job_name" VARCHAR(80) NOT NULL,
  "locked_by" VARCHAR(120),
  "locked_until" TIMESTAMPTZ,
  "last_success_run_date" VARCHAR(10),
  "last_success_at" TIMESTAMPTZ,
  "last_run_summary" JSONB,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "system_job_locks_pkey" PRIMARY KEY ("job_name")
);
