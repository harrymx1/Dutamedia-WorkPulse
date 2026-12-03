DO $$ BEGIN
  CREATE TYPE "sla_clock_mode_enum" AS ENUM ('BUSINESS_HOURS', 'EMERGENCY_24_7');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "blocker_tickets"
  ADD COLUMN IF NOT EXISTS "sla_clock_mode" "sla_clock_mode_enum" NOT NULL DEFAULT 'BUSINESS_HOURS',
  ADD COLUMN IF NOT EXISTS "sla_clock_mode_note" TEXT;
