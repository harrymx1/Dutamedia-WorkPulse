-- Fase 6 (Migrasi A): Tambah nilai TELEGRAM ke enum notification_channel_enum secara non-destruktif
ALTER TYPE "notification_channel_enum" ADD VALUE IF NOT EXISTS 'TELEGRAM';
