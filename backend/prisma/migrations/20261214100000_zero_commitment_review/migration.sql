-- Fase 1.4 (R-01, K-04, K-06): Pemeriksaan 0 Komitmen oleh Atasan (Non-Destruktif)
DO $$
BEGIN
    CREATE TYPE "zero_commitment_review_status_enum" AS ENUM (
        'PENDING',
        'APPROVED',
        'REJECTED_REOPENED',
        'REJECTED_VIOLATION'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "daily_accountability_records"
    ADD COLUMN IF NOT EXISTS "zero_commitment_review_status" "zero_commitment_review_status_enum",
    ADD COLUMN IF NOT EXISTS "zero_commitment_reviewed_by_id" UUID,
    ADD COLUMN IF NOT EXISTS "zero_commitment_reviewed_at" TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS "zero_commitment_review_note" TEXT,
    ADD COLUMN IF NOT EXISTS "morning_reopened_until" TIMESTAMPTZ;

DO $$
BEGIN
    ALTER TABLE "daily_accountability_records"
        ADD CONSTRAINT "daily_accountability_records_zero_commitment_reviewed_by_id_fkey"
        FOREIGN KEY ("zero_commitment_reviewed_by_id") REFERENCES "users"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "idx_dar_zero_review_status"
    ON "daily_accountability_records"("zero_commitment_review_status", "work_date");
