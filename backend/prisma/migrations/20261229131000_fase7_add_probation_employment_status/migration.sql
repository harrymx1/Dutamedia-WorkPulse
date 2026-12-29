-- Fase 7 (Siklus 7.1): Penambahan status kepegawaian resmi PROBATION (Masa Percobaan) secara non-destruktif
ALTER TYPE "employment_status_enum" ADD VALUE IF NOT EXISTS 'PROBATION';
