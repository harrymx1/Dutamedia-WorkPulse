-- Fase 1.5 (R-04): Override opsional kelompok diwajarkan masuk per tanggal libur resmi (Non-Destruktif)
ALTER TABLE "company_holidays"
    ADD COLUMN IF NOT EXISTS "expected_work_override" JSONB;
