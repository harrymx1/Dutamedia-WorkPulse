-- Pemisahan Laporan Lembur Terpisah (DEC-020 / Fase 3 Penyempurnaan)
-- Non-destruktif: seluruh kolom lama pada commitments & additional_works tetap dipertahankan.

DO $$ BEGIN
  CREATE TYPE "overtime_report_type_enum" AS ENUM (
    'CONTINUE_COMMITMENT',
    'CONTINUE_ADDITIONAL_WORK',
    'NEW_OVERTIME_TASK'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "overtime_outcome_enum" AS ENUM (
    'COMPLETED',
    'ADDITIONAL_PROGRESS',
    'UNRESOLVED_ATTEMPT'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "commitments"
  ADD COLUMN IF NOT EXISTS "origin_overtime_report_id" UUID NULL;

CREATE TABLE IF NOT EXISTS "overtime_reports" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "daily_record_id" UUID NOT NULL REFERENCES "daily_accountability_records"("id") ON DELETE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "work_date" DATE NOT NULL,
  "report_type" "overtime_report_type_enum" NOT NULL,
  "source_commitment_id" UUID NULL REFERENCES "commitments"("id") ON DELETE SET NULL,
  "source_additional_work_id" UUID NULL REFERENCES "additional_works"("id") ON DELETE SET NULL,
  "chain_root_id" UUID NULL,
  "task_text" TEXT NOT NULL,
  "project_code" VARCHAR(50) NULL,
  "linked_blocker_id" UUID NULL REFERENCES "blocker_tickets"("id") ON DELETE SET NULL,
  "is_operational_incident" BOOLEAN NOT NULL DEFAULT FALSE,
  "start_time" VARCHAR(5) NOT NULL,
  "end_time" VARCHAR(5) NOT NULL,
  "duration_minutes" INTEGER NOT NULL,
  "outcome" "overtime_outcome_enum" NOT NULL,
  "continuation" "continuation_status_enum" NOT NULL DEFAULT 'DO_NOT_CONTINUE',
  "overtime_note" TEXT NOT NULL,
  "no_before_evidence_declared" BOOLEAN NOT NULL DEFAULT FALSE,
  "weight" "work_weight_enum" NOT NULL DEFAULT 'MEDIUM',
  "approved_weight" "work_weight_enum" NULL,
  "weight_approval_status" "point_approval_status_enum" NOT NULL DEFAULT 'NOT_REQUIRED',
  "weight_reviewed_by_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
  "weight_reviewed_at" TIMESTAMPTZ NULL,
  "weight_review_note" TEXT NULL,
  "priority_level" "task_priority_level_enum" NOT NULL DEFAULT 'NORMAL',
  "overtime_approval_status" "point_approval_status_enum" NOT NULL DEFAULT 'PENDING',
  "time_bonus_reviewed_by_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
  "time_bonus_reviewed_at" TIMESTAMPTZ NULL,
  "time_bonus_review_note" TEXT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_overtime_reports_daily_record"
  ON "overtime_reports"("daily_record_id");
CREATE INDEX IF NOT EXISTS "idx_overtime_reports_user_date"
  ON "overtime_reports"("user_id", "work_date");
CREATE INDEX IF NOT EXISTS "idx_overtime_reports_chain_root"
  ON "overtime_reports"("chain_root_id");
CREATE INDEX IF NOT EXISTS "idx_overtime_reports_source_commitment"
  ON "overtime_reports"("source_commitment_id");
CREATE INDEX IF NOT EXISTS "idx_overtime_reports_source_additional"
  ON "overtime_reports"("source_additional_work_id");

ALTER TABLE "work_evidences"
  ADD COLUMN IF NOT EXISTS "overtime_report_id" UUID NULL REFERENCES "overtime_reports"("id") ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS "idx_work_evidences_overtime_stage"
  ON "work_evidences"("overtime_report_id", "stage");
