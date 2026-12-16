-- Fase 3.1 (Langkah 1): Tambah nilai enum POINT_SYSTEM pada policy_category_enum
-- Dipisah ke migrasi tersendiri agar PostgreSQL meng-commit enum baru sebelum digunakan pada backfill.
ALTER TYPE "policy_category_enum" ADD VALUE IF NOT EXISTS 'POINT_SYSTEM';
