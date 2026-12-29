import {
  resolveConfiguredSupabaseUrl,
  resolveStorageDriverFromEnv,
} from '../storage/storage.service';
import { EvidenceStorageProvider } from '@prisma/client';

export const DEV_FALLBACK_JWT_SECRET =
  'workpulse-default-dev-jwt-secret-key-at-least-32-chars-long!';

export const DEV_FALLBACK_DATABASE_URL =
  'postgresql://workpulse_app:workpulse_dev_password@localhost:5432/workpulse_dev';

const PLACEHOLDER_PREFIXES = ['ganti-dengan-', 'your-', 'placeholder-', 'changeme'];

function isPlaceholderValue(val: string): boolean {
  const lower = val.trim().toLowerCase();
  return PLACEHOLDER_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

export function resolveJwtSecret(env: NodeJS.ProcessEnv = process.env): string {
  const raw = (env.JWT_SECRET || '').trim();
  const isProd = env.NODE_ENV === 'production';

  if (isProd) {
    if (!raw || raw.length < 32 || raw === DEV_FALLBACK_JWT_SECRET || isPlaceholderValue(raw)) {
      throw new Error(
        'KONFIGURASI PRODUKSI TIDAK SAH: JWT_SECRET wajib diisi minimal 32 karakter acak dan tidak boleh memakai nilai bawaan/contoh.',
      );
    }
    return raw;
  }

  return raw || DEV_FALLBACK_JWT_SECRET;
}

export function resolveDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = (env.DATABASE_URL || '').trim();
  const isProd = env.NODE_ENV === 'production';

  if (isProd) {
    if (!raw || raw === DEV_FALLBACK_DATABASE_URL || isPlaceholderValue(raw)) {
      throw new Error(
        'KONFIGURASI PRODUKSI TIDAK SAH: DATABASE_URL wajib diisi dengan alamat PostgreSQL produksi yang sah.',
      );
    }
    return raw;
  }

  return raw || DEV_FALLBACK_DATABASE_URL;
}

/**
 * Memvalidasi variabel lingkungan wajib sebelum NestJS menyala di lingkungan produksi (fail-fast).
 * Pada pengembangan lokal atau unit test (NODE_ENV !== 'production'), validasi dilewati.
 */
export function validateProductionEnvironment(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV !== 'production') {
    return;
  }

  const errors: string[] = [];

  const jwtSecret = (env.JWT_SECRET || '').trim();
  if (
    !jwtSecret ||
    jwtSecret.length < 32 ||
    jwtSecret === DEV_FALLBACK_JWT_SECRET ||
    isPlaceholderValue(jwtSecret)
  ) {
    errors.push(
      'JWT_SECRET wajib diisi minimal 32 karakter acak dan tidak boleh memakai nilai contoh/bawaan.',
    );
  }

  const dbUrl = (env.DATABASE_URL || '').trim();
  if (!dbUrl || dbUrl === DEV_FALLBACK_DATABASE_URL || isPlaceholderValue(dbUrl)) {
    errors.push('DATABASE_URL wajib diisi dengan koneksi PostgreSQL produksi yang sah.');
  }

  const frontendUrls = (env.FRONTEND_URL || '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  if (frontendUrls.length === 0) {
    errors.push(
      'FRONTEND_URL wajib diisi minimal 1 alamat asal frontend resmi (contoh: https://workpulse.perusahaan.com).',
    );
  } else {
    for (const url of frontendUrls) {
      if (!/^https?:\/\/[^/\s]+/i.test(url)) {
        errors.push(`FRONTEND_URL mengandung alamat tidak valid: "${url}".`);
      }
    }
  }

  const rawDriver = (env.STORAGE_DRIVER || '').trim().toUpperCase();
  if (rawDriver && !['SUPABASE', 'LOCAL_DISK', 'LOCAL', 'S3'].includes(rawDriver)) {
    errors.push(
      `STORAGE_DRIVER "${rawDriver}" tidak dikenal. Gunakan salah satu: LOCAL_DISK, SUPABASE, atau S3.`,
    );
  }

  for (const urlEnvName of ['APP_PUBLIC_URL', 'BACKEND_PUBLIC_URL'] as const) {
    const rawPublicUrl = (env[urlEnvName] || '').trim();
    if (rawPublicUrl) {
      if (
        rawPublicUrl.includes(',') ||
        isPlaceholderValue(rawPublicUrl) ||
        !/^https:\/\/[^/\s]+/i.test(rawPublicUrl)
      ) {
        errors.push(
          `${urlEnvName} di produksi harus berupa satu alamat https:// yang sah tanpa koma (contoh: https://workpulse.perusahaan.com).`,
        );
      }
    }
  }

  const activeDriver = resolveStorageDriverFromEnv(env);
  if (activeDriver === EvidenceStorageProvider.SUPABASE) {
    if (!resolveConfiguredSupabaseUrl(env)) {
      errors.push(
        'STORAGE_DRIVER=SUPABASE memerlukan SUPABASE_URL atau SUPABASE_PROJECT_REF yang sah.',
      );
    }
    const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!serviceKey || isPlaceholderValue(serviceKey)) {
      errors.push('STORAGE_DRIVER=SUPABASE memerlukan SUPABASE_SERVICE_ROLE_KEY yang sah.');
    }
  } else if (activeDriver === EvidenceStorageProvider.S3) {
    for (const key of ['STORAGE_ENDPOINT', 'STORAGE_ACCESS_KEY', 'STORAGE_SECRET_KEY', 'STORAGE_BUCKET']) {
      const val = (env[key] || '').trim();
      if (!val || isPlaceholderValue(val)) {
        errors.push(`STORAGE_DRIVER=S3 memerlukan variabel ${key} yang sah.`);
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `Konfigurasi produksi tidak lengkap / tidak aman (${errors.length} temuan):\n- ${errors.join('\n- ')}`,
    );
  }
}

/**
 * Menentukan apakah sebuah Origin HTTP diizinkan oleh CORS.
 * Di NODE_ENV=production:
 * - localhost & *.vercel.app DITOLAK secara bawaan (kecuali ALLOW_VERCEL_PREVIEW_CORS=true).
 * - Hanya daftar origin resmi pada FRONTEND_URL yang diizinkan.
 */
export function isCorsOriginAllowed(
  origin: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  // Request server-to-server / healthcheck / curl tanpa header Origin selalu diizinkan
  if (!origin) return true;

  const normalizedOrigin = origin.trim().replace(/\/+$/, '');
  const configuredFrontendUrls = (env.FRONTEND_URL || '')
    .split(',')
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (configuredFrontendUrls.includes(normalizedOrigin)) {
    return true;
  }

  const isProd = env.NODE_ENV === 'production';
  if (!isProd) {
    const devOrigins = [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ];
    if (devOrigins.includes(normalizedOrigin) || normalizedOrigin.endsWith('.vercel.app')) {
      return true;
    }
  }

  const allowVercelPreview =
    String(env.ALLOW_VERCEL_PREVIEW_CORS || '').trim().toLowerCase() === 'true';
  if (allowVercelPreview && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalizedOrigin)) {
    return true;
  }

  return false;
}
