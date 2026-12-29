import { describe, expect, it } from 'vitest';
import {
  DEV_FALLBACK_JWT_SECRET,
  isCorsOriginAllowed,
  validateProductionEnvironment,
} from './production-env.validator';

describe('production-env.validator (Fase 5 — Keamanan Startup & CORS Produksi)', () => {
  const validProdEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'production',
    JWT_SECRET: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2',
    DATABASE_URL: 'postgresql://user:pass@db.internal:5432/workpulse_prod',
    FRONTEND_URL: 'https://workpulse.perusahaan.com',
    STORAGE_DRIVER: 'LOCAL_DISK',
  };

  it('lulus validasi produksi saat seluruh variabel wajib valid', () => {
    expect(() => validateProductionEnvironment(validProdEnv)).not.toThrow();
  });

  it('menolak startup produksi jika JWT_SECRET kosong, lemah, atau masih nilai bawaan kode', () => {
    expect(() =>
      validateProductionEnvironment({ ...validProdEnv, JWT_SECRET: '' }),
    ).toThrow(/JWT_SECRET/i);
    expect(() =>
      validateProductionEnvironment({ ...validProdEnv, JWT_SECRET: 'pendek-123' }),
    ).toThrow(/JWT_SECRET/i);
    expect(() =>
      validateProductionEnvironment({ ...validProdEnv, JWT_SECRET: DEV_FALLBACK_JWT_SECRET }),
    ).toThrow(/JWT_SECRET/i);
  });

  it('menolak startup produksi jika FRONTEND_URL atau DATABASE_URL kosong', () => {
    expect(() =>
      validateProductionEnvironment({ ...validProdEnv, FRONTEND_URL: '' }),
    ).toThrow(/FRONTEND_URL/i);
    expect(() =>
      validateProductionEnvironment({ ...validProdEnv, DATABASE_URL: '' }),
    ).toThrow(/DATABASE_URL/i);
  });

  it('menolak startup produksi jika STORAGE_DRIVER=SUPABASE atau S3 belum lengkap kredensialnya', () => {
    expect(() =>
      validateProductionEnvironment({
        ...validProdEnv,
        STORAGE_DRIVER: 'SUPABASE',
        SUPABASE_URL: 'https://ref.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: '',
      }),
    ).toThrow(/SUPABASE_SERVICE_ROLE_KEY/i);

    expect(() =>
      validateProductionEnvironment({
        ...validProdEnv,
        STORAGE_DRIVER: 'S3',
        STORAGE_ENDPOINT: 'https://r2.example.com',
        STORAGE_ACCESS_KEY: 'ak',
        STORAGE_SECRET_KEY: '',
        STORAGE_BUCKET: 'bucket-prod',
      }),
    ).toThrow(/STORAGE_SECRET_KEY/i);
  });

  it('mengunci CORS di produksi hanya ke FRONTEND_URL dan menolak localhost serta *.vercel.app secara bawaan', () => {
    expect(isCorsOriginAllowed('https://workpulse.perusahaan.com', validProdEnv)).toBe(true);
    expect(isCorsOriginAllowed('https://workpulse.perusahaan.com/', validProdEnv)).toBe(true);
    expect(isCorsOriginAllowed(undefined, validProdEnv)).toBe(true);
    expect(isCorsOriginAllowed('http://localhost:5173', validProdEnv)).toBe(false);
    expect(isCorsOriginAllowed('https://situs-palsu.vercel.app', validProdEnv)).toBe(false);

    // Hanya mengizinkan preview vercel bila sakelar eksplisit diaktifkan
    expect(
      isCorsOriginAllowed('https://preview-branch.vercel.app', {
        ...validProdEnv,
        ALLOW_VERCEL_PREVIEW_CORS: 'true',
      }),
    ).toBe(true);

    // Di non-produksi, localhost tetap diizinkan
    expect(isCorsOriginAllowed('http://localhost:5173', { NODE_ENV: 'development' })).toBe(true);
  });

  it('memvalidasi APP_PUBLIC_URL dan BACKEND_PUBLIC_URL saat diisi di produksi', () => {
    expect(() =>
      validateProductionEnvironment({
        ...validProdEnv,
        APP_PUBLIC_URL: 'https://workpulse.perusahaan.com',
        BACKEND_PUBLIC_URL: 'https://api.workpulse.perusahaan.com',
      }),
    ).not.toThrow();

    expect(() =>
      validateProductionEnvironment({
        ...validProdEnv,
        APP_PUBLIC_URL: 'https://a.com,https://b.com',
      }),
    ).toThrow(/APP_PUBLIC_URL/i);

    expect(() =>
      validateProductionEnvironment({
        ...validProdEnv,
        BACKEND_PUBLIC_URL: 'http://insecure.example.com',
      }),
    ).toThrow(/BACKEND_PUBLIC_URL/i);
  });
});
