-- Fase 4: Modul Layanan AI Rekomendasi Bobot Pekerjaan (Mode 2 & Uji Belakang Layar)
-- Non-destruktif: murni penambahan enum, tabel baru, indeks, dan kolom opsional/default aman.

DO $$ BEGIN
  CREATE TYPE "ai_adapter_type_enum" AS ENUM (
    'OPENAI_COMPATIBLE',
    'GEMINI',
    'ANTHROPIC'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "ai_evaluation_status_enum" AS ENUM (
    'OK',
    'FALLBACK_UNCONFIGURED',
    'FALLBACK_DISABLED',
    'FALLBACK_CIRCUIT_OPEN',
    'FALLBACK_QUOTA_EXCEEDED',
    'FALLBACK_TIMEOUT',
    'FALLBACK_PROVIDER_ERROR',
    'FALLBACK_INVALID_RESPONSE'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "ai_provider_configs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "singleton_key" VARCHAR(32) NOT NULL UNIQUE DEFAULT 'DEFAULT',
  "preset_code" VARCHAR(40) NOT NULL DEFAULT 'CUSTOM',
  "adapter_type" "ai_adapter_type_enum" NOT NULL DEFAULT 'OPENAI_COMPATIBLE',
  "base_url" VARCHAR(500) NOT NULL,
  "model_name" VARCHAR(150) NOT NULL,
  "encrypted_api_key" TEXT NULL,
  "api_key_last4" VARCHAR(8) NULL,
  "encryption_key_fingerprint" VARCHAR(32) NULL,
  "timeout_ms" INTEGER NOT NULL DEFAULT 8000,
  "daily_global_quota" INTEGER NOT NULL DEFAULT 500,
  "use_strict_json_mode" BOOLEAN NOT NULL DEFAULT TRUE,
  "use_zero_temperature" BOOLEAN NOT NULL DEFAULT TRUE,
  "is_enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "last_test_status" VARCHAR(20) NULL,
  "last_test_message" VARCHAR(300) NULL,
  "last_test_latency_ms" INTEGER NULL,
  "last_test_accuracy_percent" INTEGER NULL,
  "last_tested_at" TIMESTAMPTZ NULL,
  "consecutive_failures" INTEGER NOT NULL DEFAULT 0,
  "circuit_open_until" TIMESTAMPTZ NULL,
  "last_circuit_alert_at" TIMESTAMPTZ NULL,
  "updated_by_user_id" UUID NULL REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "ai_weight_evaluations" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "input_hash" VARCHAR(64) NOT NULL,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "work_date" DATE NOT NULL,
  "division" "canonical_function_enum" NOT NULL,
  "job_title" VARCHAR(120) NULL,
  "source_stage" VARCHAR(30) NOT NULL,
  "provider_preset" VARCHAR(40) NOT NULL,
  "model_name" VARCHAR(150) NOT NULL,
  "examples_version" VARCHAR(64) NOT NULL,
  "recommended_weight" "work_weight_enum" NULL,
  "confidence" SMALLINT NULL,
  "reason" TEXT NULL,
  "analysis_json" JSONB NULL,
  "status" "ai_evaluation_status_enum" NOT NULL,
  "latency_ms" INTEGER NULL,
  "from_cache" BOOLEAN NOT NULL DEFAULT FALSE,
  "entity_type" VARCHAR(40) NULL,
  "entity_id" UUID NULL,
  "employee_chosen_weight" "work_weight_enum" NULL,
  "manager_final_weight" "work_weight_enum" NULL,
  "matched_manager_decision" BOOLEAN NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_ai_weight_eval_cache_lookup"
  ON "ai_weight_evaluations"("input_hash", "status", "expires_at");
CREATE INDEX IF NOT EXISTS "idx_ai_weight_eval_user_quota"
  ON "ai_weight_evaluations"("user_id", "work_date", "from_cache", "source_stage");
CREATE INDEX IF NOT EXISTS "idx_ai_weight_eval_global_quota"
  ON "ai_weight_evaluations"("work_date", "from_cache");
CREATE INDEX IF NOT EXISTS "idx_ai_weight_eval_entity"
  ON "ai_weight_evaluations"("entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "idx_ai_weight_eval_created_at"
  ON "ai_weight_evaluations"("created_at");

ALTER TABLE "commitments"
  ADD COLUMN IF NOT EXISTS "weight_auto_approved_by_ai" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "ai_review_triggers" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "additional_works"
  ADD COLUMN IF NOT EXISTS "weight_auto_approved_by_ai" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "ai_review_triggers" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "overtime_reports"
  ADD COLUMN IF NOT EXISTS "ai_recommended_weight" "work_weight_enum" NULL,
  ADD COLUMN IF NOT EXISTS "ai_confidence" SMALLINT NULL,
  ADD COLUMN IF NOT EXISTS "ai_reason" TEXT NULL;
