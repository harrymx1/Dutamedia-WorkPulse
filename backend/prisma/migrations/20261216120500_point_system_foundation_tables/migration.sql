-- Fase 3.1 (Langkah 2): Skema Fondasi Sistem Poin Performa (Non-Destruktif)

-- 1. Pembuatan tipe enum baru secara idempoten
DO $$ BEGIN
  CREATE TYPE "point_target_tier_enum" AS ENUM ('JUNIOR_INTERN', 'STAFF_SENIOR', 'LEAD_MANAGEMENT', 'EXEMPT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "work_weight_enum" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "task_priority_level_enum" AS ENUM ('NORMAL', 'HIGH');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "point_approval_status_enum" AS ENUM ('NOT_REQUIRED', 'PENDING', 'APPROVED', 'REVISED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "support_reporter_decision_enum" AS ENUM ('PENDING', 'RESOLVE_AND_CLOSE', 'ACCEPT_AS_SUPPORT', 'REJECT_SUPPORT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "point_source_type_enum" AS ENUM (
    'OUTPUT_BASE',
    'OUTPUT_PARTIAL',
    'PRIORITY_BONUS',
    'OVERTIME_BONUS',
    'HOLIDAY_WORK_BONUS',
    'BLOCKER_PIC',
    'BLOCKER_FAST_BONUS',
    'BLOCKER_SUPPORT',
    'DISCIPLINE_ONTIME',
    'PENALTY_NOSUB',
    'PENALTY_CARRYOVER',
    'PENALTY_SLA_BREACH',
    'PENALTY_PAUSE_OVERDUE',
    'PENALTY_INTEGRITY',
    'MANUAL_ADJUSTMENT',
    'PROJECT_CONTRIBUTION',
    'CORRECTION_REVERSAL'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "point_ledger_status_enum" AS ENUM ('PENDING_MANAGER_REVIEW', 'PENDING_DIRECTOR_APPROVAL', 'APPROVED', 'REJECTED', 'REVERSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "point_dispute_status_enum" AS ENUM ('OPEN', 'RESOLVED_ACCEPTED', 'RESOLVED_REJECTED', 'ESCALATED', 'ESCALATION_ACCEPTED', 'ESCALATION_REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "integrity_alert_type_enum" AS ENUM ('HIDDEN_RISK', 'CANCELLED_AFTER_PARTIAL_3X', 'LOW_TASK_SPLITTING', 'SUPPORT_PAIR_4X', 'ABNORMAL_HEAVY_RATIO');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "integrity_alert_status_enum" AS ENUM ('OPEN', 'DISMISSED_VALID', 'PENALIZED_20', 'PENALIZED_25', 'PENDING_DIRECTOR_50', 'PENALIZED_50', 'DIRECTOR_REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Tambah kolom point_target_tier pada organizational_assignments & backfill aman
ALTER TABLE "organizational_assignments"
  ADD COLUMN IF NOT EXISTS "point_target_tier" "point_target_tier_enum" NOT NULL DEFAULT 'STAFF_SENIOR';

UPDATE "organizational_assignments"
SET "point_target_tier" = CASE
  WHEN "role" IN ('CEO_MANAGEMENT', 'SYSTEM_ADMIN') THEN 'EXEMPT'::"point_target_tier_enum"
  WHEN "employment_status" = 'INTERN' OR LOWER("job_title") LIKE '%junior%' THEN 'JUNIOR_INTERN'::"point_target_tier_enum"
  WHEN "role" IN ('SUPERVISOR', 'HEAD', 'PROJECT_MANAGER') THEN 'LEAD_MANAGEMENT'::"point_target_tier_enum"
  ELSE 'STAFF_SENIOR'::"point_target_tier_enum"
END;

-- 3. Tambah kolom sistem poin pada commitments
ALTER TABLE "commitments"
  ADD COLUMN IF NOT EXISTS "weight" "work_weight_enum" NOT NULL DEFAULT 'MEDIUM',
  ADD COLUMN IF NOT EXISTS "approved_weight" "work_weight_enum",
  ADD COLUMN IF NOT EXISTS "weight_approval_status" "point_approval_status_enum" NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN IF NOT EXISTS "weight_reviewed_by_id" UUID,
  ADD COLUMN IF NOT EXISTS "weight_reviewed_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "weight_review_note" TEXT,
  ADD COLUMN IF NOT EXISTS "priority_level" "task_priority_level_enum" NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN IF NOT EXISTS "is_overtime_claim" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "overtime_note" TEXT,
  ADD COLUMN IF NOT EXISTS "overtime_work_date" DATE,
  ADD COLUMN IF NOT EXISTS "overtime_approval_status" "point_approval_status_enum",
  ADD COLUMN IF NOT EXISTS "is_holiday_work_claim" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "holiday_work_note" TEXT,
  ADD COLUMN IF NOT EXISTS "holiday_approval_status" "point_approval_status_enum",
  ADD COLUMN IF NOT EXISTS "time_bonus_reviewed_by_id" UUID,
  ADD COLUMN IF NOT EXISTS "time_bonus_reviewed_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "time_bonus_review_note" TEXT,
  ADD COLUMN IF NOT EXISTS "ai_recommended_weight" "work_weight_enum",
  ADD COLUMN IF NOT EXISTS "ai_confidence" SMALLINT,
  ADD COLUMN IF NOT EXISTS "ai_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "origin_additional_work_id" UUID,
  ADD COLUMN IF NOT EXISTS "chain_root_id" UUID;

DO $$ BEGIN
  ALTER TABLE "commitments"
    ADD CONSTRAINT "commitments_weight_reviewed_by_id_fkey"
    FOREIGN KEY ("weight_reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "commitments"
    ADD CONSTRAINT "commitments_time_bonus_reviewed_by_id_fkey"
    FOREIGN KEY ("time_bonus_reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "idx_commitments_chain_root" ON "commitments"("chain_root_id");

-- 4. Tambah kolom sistem poin & tautan Blocker pada additional_works
ALTER TABLE "additional_works"
  ADD COLUMN IF NOT EXISTS "linked_blocker_id" UUID,
  ADD COLUMN IF NOT EXISTS "weight" "work_weight_enum" NOT NULL DEFAULT 'MEDIUM',
  ADD COLUMN IF NOT EXISTS "approved_weight" "work_weight_enum",
  ADD COLUMN IF NOT EXISTS "weight_approval_status" "point_approval_status_enum" NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN IF NOT EXISTS "weight_reviewed_by_id" UUID,
  ADD COLUMN IF NOT EXISTS "weight_reviewed_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "weight_review_note" TEXT,
  ADD COLUMN IF NOT EXISTS "priority_level" "task_priority_level_enum" NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN IF NOT EXISTS "is_overtime_claim" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "overtime_note" TEXT,
  ADD COLUMN IF NOT EXISTS "overtime_work_date" DATE,
  ADD COLUMN IF NOT EXISTS "overtime_approval_status" "point_approval_status_enum",
  ADD COLUMN IF NOT EXISTS "is_holiday_work_claim" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "holiday_work_note" TEXT,
  ADD COLUMN IF NOT EXISTS "holiday_approval_status" "point_approval_status_enum",
  ADD COLUMN IF NOT EXISTS "time_bonus_reviewed_by_id" UUID,
  ADD COLUMN IF NOT EXISTS "time_bonus_reviewed_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "time_bonus_review_note" TEXT,
  ADD COLUMN IF NOT EXISTS "ai_recommended_weight" "work_weight_enum",
  ADD COLUMN IF NOT EXISTS "ai_confidence" SMALLINT,
  ADD COLUMN IF NOT EXISTS "ai_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "chain_root_id" UUID;

DO $$ BEGIN
  ALTER TABLE "additional_works"
    ADD CONSTRAINT "additional_works_linked_blocker_id_fkey"
    FOREIGN KEY ("linked_blocker_id") REFERENCES "blocker_tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "additional_works"
    ADD CONSTRAINT "additional_works_weight_reviewed_by_id_fkey"
    FOREIGN KEY ("weight_reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "additional_works"
    ADD CONSTRAINT "additional_works_time_bonus_reviewed_by_id_fkey"
    FOREIGN KEY ("time_bonus_reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "idx_additional_works_blocker" ON "additional_works"("linked_blocker_id");
CREATE INDEX IF NOT EXISTS "idx_additional_works_chain_root" ON "additional_works"("chain_root_id");

-- 5. Tambah status keputusan pelapor pada support_contributions
ALTER TABLE "support_contributions"
  ADD COLUMN IF NOT EXISTS "reporter_decision" "support_reporter_decision_enum" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS "decided_at" TIMESTAMPTZ;

-- 6. Tabel Master Contoh Bobot Pekerjaan Divisi (work_weight_examples)
CREATE TABLE IF NOT EXISTS "work_weight_examples" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "function" "canonical_function_enum" NOT NULL,
  "role_title_scope" VARCHAR(120),
  "weight" "work_weight_enum" NOT NULL,
  "example_text" TEXT NOT NULL,
  "hint_note" TEXT,
  "sort_order" INTEGER NOT NULL DEFAULT 100,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "is_system_default" BOOLEAN NOT NULL DEFAULT false,
  "source_task_id" UUID,
  "created_by_user_id" UUID,
  "updated_by_user_id" UUID,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "work_weight_examples_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "work_weight_examples_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "work_weight_examples_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_work_weight_examples_lookup"
  ON "work_weight_examples"("function", "weight", "is_active", "sort_order");

-- 7. Tabel Catatan Riwayat Poin Permanen (point_ledger_entries)
CREATE TABLE IF NOT EXISTS "point_ledger_entries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "work_date" DATE NOT NULL,
  "period_month" VARCHAR(7) NOT NULL,
  "source_type" "point_source_type_enum" NOT NULL,
  "source_entity_type" VARCHAR(64) NOT NULL,
  "source_entity_id" UUID NOT NULL,
  "chain_root_id" UUID,
  "idempotency_key" VARCHAR(180) NOT NULL,
  "points_delta" INTEGER NOT NULL,
  "status" "point_ledger_status_enum" NOT NULL DEFAULT 'APPROVED',
  "project_code" VARCHAR(50),
  "reason_category" VARCHAR(80) NOT NULL,
  "reason_note" TEXT NOT NULL,
  "actor_user_id" UUID,
  "approved_by_user_id" UUID,
  "approved_at" TIMESTAMPTZ,
  "reversed_entry_id" UUID,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "point_ledger_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "point_ledger_entries_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "point_ledger_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "point_ledger_entries_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "point_ledger_entries_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_point_ledger_user_month" ON "point_ledger_entries"("user_id", "period_month", "status");
CREATE INDEX IF NOT EXISTS "idx_point_ledger_date_status" ON "point_ledger_entries"("work_date", "status");
CREATE INDEX IF NOT EXISTS "idx_point_ledger_chain_root" ON "point_ledger_entries"("chain_root_id");

-- 8. Tabel Klarifikasi & Banding Poin (point_disputes)
CREATE TABLE IF NOT EXISTS "point_disputes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "ledger_entry_id" UUID,
  "related_entity_type" VARCHAR(64) NOT NULL,
  "related_entity_id" UUID NOT NULL,
  "requester_user_id" UUID NOT NULL,
  "work_date" DATE NOT NULL,
  "period_month" VARCHAR(7) NOT NULL,
  "dispute_reason" TEXT NOT NULL,
  "evidence_url" VARCHAR(1000),
  "status" "point_dispute_status_enum" NOT NULL DEFAULT 'OPEN',
  "assigned_reviewer_id" UUID,
  "reviewer_note" TEXT,
  "reviewed_at" TIMESTAMPTZ,
  "escalated_to_user_id" UUID,
  "escalation_reason" TEXT,
  "escalated_at" TIMESTAMPTZ,
  "escalation_resolution_note" TEXT,
  "escalation_resolved_by_id" UUID,
  "escalation_resolved_at" TIMESTAMPTZ,
  "points_adjustment_delta" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "point_disputes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "point_disputes_requester_user_id_fkey" FOREIGN KEY ("requester_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "point_disputes_assigned_reviewer_id_fkey" FOREIGN KEY ("assigned_reviewer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "point_disputes_escalated_to_user_id_fkey" FOREIGN KEY ("escalated_to_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "point_disputes_escalation_resolved_by_id_fkey" FOREIGN KEY ("escalation_resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_point_disputes_requester_month" ON "point_disputes"("requester_user_id", "period_month");
CREATE INDEX IF NOT EXISTS "idx_point_disputes_reviewer_status" ON "point_disputes"("assigned_reviewer_id", "status");

-- 9. Tabel Peringatan Integritas & Pola Tidak Wajar (point_integrity_alerts)
CREATE TABLE IF NOT EXISTS "point_integrity_alerts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "subject_user_id" UUID NOT NULL,
  "work_date" DATE NOT NULL,
  "period_month" VARCHAR(7) NOT NULL,
  "alert_type" "integrity_alert_type_enum" NOT NULL,
  "status" "integrity_alert_status_enum" NOT NULL DEFAULT 'OPEN',
  "related_entity_type" VARCHAR(64) NOT NULL,
  "related_entity_id" UUID NOT NULL,
  "idempotency_key" VARCHAR(180) NOT NULL,
  "summary_title" VARCHAR(200) NOT NULL,
  "detail_payload" JSONB NOT NULL,
  "reviewed_by_user_id" UUID,
  "review_note" TEXT,
  "reviewed_at" TIMESTAMPTZ,
  "director_decided_by_id" UUID,
  "director_decision_note" TEXT,
  "director_decided_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "point_integrity_alerts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "point_integrity_alerts_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "point_integrity_alerts_subject_user_id_fkey" FOREIGN KEY ("subject_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "point_integrity_alerts_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "point_integrity_alerts_director_decided_by_id_fkey" FOREIGN KEY ("director_decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_point_integrity_user_month" ON "point_integrity_alerts"("subject_user_id", "period_month", "status");

-- 10. Tabel Kunci Tutup Buku Poin Bulanan (monthly_point_closings)
CREATE TABLE IF NOT EXISTS "monthly_point_closings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "period_month" VARCHAR(7) NOT NULL,
  "user_id" UUID NOT NULL,
  "target_tier_summary" VARCHAR(120) NOT NULL,
  "active_workdays" INTEGER NOT NULL,
  "monthly_target_points" INTEGER NOT NULL,
  "is_exempt" BOOLEAN NOT NULL DEFAULT false,
  "gross_positive_points" INTEGER NOT NULL DEFAULT 0,
  "total_penalty_points" INTEGER NOT NULL DEFAULT 0,
  "net_points" INTEGER NOT NULL DEFAULT 0,
  "achievement_percent" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "performance_category" VARCHAR(50) NOT NULL,
  "weight_distribution" JSONB NOT NULL,
  "locked_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "locked_by_user_id" UUID,
  CONSTRAINT "monthly_point_closings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "monthly_point_closings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "monthly_point_closings_locked_by_user_id_fkey" FOREIGN KEY ("locked_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_monthly_point_closing_period_user" ON "monthly_point_closings"("period_month", "user_id");
CREATE INDEX IF NOT EXISTS "idx_monthly_point_closing_period" ON "monthly_point_closings"("period_month");

-- 11. Backfill pemilik kebijakan kategori POINT_SYSTEM untuk Direktur, Admin, dan HRGA aktif (mematuhi trg_no_backdating)
INSERT INTO "policy_owner_assignments" ("id", "user_id", "policy_category", "effective_date", "created_by_user_id")
SELECT
  gen_random_uuid(),
  oa."user_id",
  'POINT_SYSTEM'::"policy_category_enum",
  (now() AT TIME ZONE 'Asia/Jakarta')::date,
  COALESCE(
    (SELECT oa2."user_id"
     FROM "organizational_assignments" oa2
     JOIN "users" u2 ON u2."id" = oa2."user_id"
     WHERE oa2."role" = 'SYSTEM_ADMIN'
       AND u2."status" = 'ACTIVE'
       AND oa2."effective_date" <= (now() AT TIME ZONE 'Asia/Jakarta')::date
       AND (oa2."end_date" IS NULL OR oa2."end_date" >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
     ORDER BY oa2."effective_date" DESC
     LIMIT 1),
    oa."user_id"
  )
FROM "organizational_assignments" oa
JOIN "users" u ON u."id" = oa."user_id"
WHERE oa."role" IN ('CEO_MANAGEMENT', 'SYSTEM_ADMIN', 'HRGA')
  AND u."status" = 'ACTIVE'
  AND oa."effective_date" <= (now() AT TIME ZONE 'Asia/Jakarta')::date
  AND (oa."end_date" IS NULL OR oa."end_date" >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
  AND NOT EXISTS (
    SELECT 1
    FROM "policy_owner_assignments" existing
    WHERE existing."user_id" = oa."user_id"
      AND existing."policy_category" = 'POINT_SYSTEM'::"policy_category_enum"
      AND (existing."end_date" IS NULL OR existing."end_date" >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
  );
