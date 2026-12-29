-- Fase 6 (Migrasi B): Konfigurasi Saluran Notifikasi (Email & Telegram), Tautan Telegram 1 Klik, & Email Pribadi Undangan

CREATE TYPE "email_transport_type_enum" AS ENUM ('SMTP', 'BREVO_API', 'RESEND_API');
CREATE TYPE "telegram_link_status_enum" AS ENUM ('UNLINKED', 'CONNECTED', 'BLOCKED');

-- 1. Kolom kontak & status Telegram pada tabel users (nullable / aman terhadap data eksisting)
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "personal_email" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "telegram_chat_id" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "telegram_username" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "telegram_status" "telegram_link_status_enum" NOT NULL DEFAULT 'UNLINKED',
  ADD COLUMN IF NOT EXISTS "telegram_connected_at" TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS "users_telegram_chat_id_key" ON "users"("telegram_chat_id");

-- 2. Kolom pelacakan pengiriman & idempotensi pada tabel notifications
ALTER TABLE "notifications"
  ADD COLUMN IF NOT EXISTS "recipient_address" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "error_message" VARCHAR(300),
  ADD COLUMN IF NOT EXISTS "latency_ms" INTEGER,
  ADD COLUMN IF NOT EXISTS "idempotency_key" VARCHAR(180);

CREATE UNIQUE INDEX IF NOT EXISTS "notifications_idempotency_key_key" ON "notifications"("idempotency_key");
CREATE INDEX IF NOT EXISTS "idx_notifications_recipient_channel_read" ON "notifications"("recipient_user_id", "channel", "read_at");
CREATE INDEX IF NOT EXISTS "idx_notifications_channel_created_at" ON "notifications"("channel", "created_at");

-- 3. Tabel konfigurasi saluran notifikasi (singleton DEFAULT, kredensial terenkripsi AES-256-GCM)
CREATE TABLE IF NOT EXISTS "notification_channel_configs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "singleton_key" VARCHAR(32) NOT NULL DEFAULT 'DEFAULT',
  "email_enabled" BOOLEAN NOT NULL DEFAULT false,
  "email_transport" "email_transport_type_enum" NOT NULL DEFAULT 'SMTP',
  "email_preset_code" VARCHAR(40) NOT NULL DEFAULT 'CUSTOM_SMTP',
  "smtp_host" VARCHAR(255),
  "smtp_port" INTEGER NOT NULL DEFAULT 587,
  "smtp_secure" BOOLEAN NOT NULL DEFAULT false,
  "smtp_username" VARCHAR(255),
  "encrypted_email_secret" TEXT,
  "email_secret_last4" VARCHAR(8),
  "email_from_name" VARCHAR(150) NOT NULL DEFAULT 'WorkPulse',
  "email_from_address" VARCHAR(255),
  "email_reply_to" VARCHAR(255),
  "email_timeout_ms" INTEGER NOT NULL DEFAULT 8000,
  "email_last_test_status" VARCHAR(32),
  "email_last_test_message" VARCHAR(300),
  "email_last_test_latency_ms" INTEGER,
  "email_last_tested_at" TIMESTAMPTZ,
  "email_consecutive_failures" INTEGER NOT NULL DEFAULT 0,
  "email_circuit_open_until" TIMESTAMPTZ,
  "email_last_circuit_alert_at" TIMESTAMPTZ,
  "telegram_enabled" BOOLEAN NOT NULL DEFAULT false,
  "encrypted_telegram_bot_token" TEXT,
  "telegram_bot_token_last4" VARCHAR(8),
  "telegram_bot_username" VARCHAR(100),
  "encrypted_webhook_secret" TEXT,
  "telegram_webhook_active" BOOLEAN NOT NULL DEFAULT false,
  "telegram_webhook_url" VARCHAR(500),
  "telegram_timeout_ms" INTEGER NOT NULL DEFAULT 8000,
  "telegram_last_test_status" VARCHAR(32),
  "telegram_last_test_message" VARCHAR(300),
  "telegram_last_test_latency_ms" INTEGER,
  "telegram_last_tested_at" TIMESTAMPTZ,
  "telegram_consecutive_failures" INTEGER NOT NULL DEFAULT 0,
  "telegram_circuit_open_until" TIMESTAMPTZ,
  "telegram_last_circuit_alert_at" TIMESTAMPTZ,
  "encryption_key_fingerprint" VARCHAR(64),
  "trigger_matrix_json" JSONB,
  "updated_by_user_id" UUID,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notification_channel_configs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_channel_configs_singleton_key_key" UNIQUE ("singleton_key"),
  CONSTRAINT "notification_channel_configs_updated_by_user_id_fkey"
    FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- 4. Tabel token tautan 1 klik Telegram (hash SHA-256, berlaku 15 menit, sekali pakai)
CREATE TABLE IF NOT EXISTS "telegram_link_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "token_hash" VARCHAR(64) NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "used_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "telegram_link_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "telegram_link_tokens_token_hash_key" UNIQUE ("token_hash"),
  CONSTRAINT "telegram_link_tokens_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_telegram_link_tokens_user_created" ON "telegram_link_tokens"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "idx_telegram_link_tokens_expires" ON "telegram_link_tokens"("expires_at");
