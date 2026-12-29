function cleanSingleUrl(raw?: string | null): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.includes(',')) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

/**
 * Menghasilkan URL publik tunggal Frontend untuk seluruh tautan tombol di Email & Telegram
 * (contoh: /activate?token=..., /reset-password?token=..., /blockers).
 * Prioritas: APP_PUBLIC_URL -> URL pertama dari FRONTEND_URL -> cadangan lokal dev.
 */
export function resolveFrontendPublicUrl(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = cleanSingleUrl(env.APP_PUBLIC_URL);
  if (explicit) return explicit;

  const firstFrontend = String(env.FRONTEND_URL || '')
    .split(',')
    .map((part) => cleanSingleUrl(part))
    .find(Boolean);
  if (firstFrontend) return firstFrontend;

  return 'http://localhost:5173';
}

/**
 * Menghasilkan URL publik dasar Backend untuk pendaftaran Webhook Telegram:
 * <base>/api/v1/webhooks/telegram.
 * Prioritas:
 * 1. BACKEND_PUBLIC_URL (wajib berbeda saat Frontend di Vercel & Backend di Render)
 * 2. Cadangan APP_PUBLIC_URL (untuk pemasangan Docker kantor 1 domain di belakang Nginx,
 *    di mana /api/ otomatis diteruskan ke backend).
 */
export function resolveBackendWebhookBaseUrl(env: NodeJS.ProcessEnv = process.env): {
  baseUrl: string | null;
  source: 'BACKEND_PUBLIC_URL' | 'APP_PUBLIC_URL_FALLBACK' | 'NONE';
  webhookUrl: string | null;
  isHttps: boolean;
} {
  const explicitBackend = cleanSingleUrl(env.BACKEND_PUBLIC_URL);
  if (explicitBackend) {
    return {
      baseUrl: explicitBackend,
      source: 'BACKEND_PUBLIC_URL',
      webhookUrl: `${explicitBackend}/api/v1/webhooks/telegram`,
      isHttps: explicitBackend.startsWith('https://'),
    };
  }

  const appUrl = cleanSingleUrl(env.APP_PUBLIC_URL);
  if (appUrl) {
    return {
      baseUrl: appUrl,
      source: 'APP_PUBLIC_URL_FALLBACK',
      webhookUrl: `${appUrl}/api/v1/webhooks/telegram`,
      isHttps: appUrl.startsWith('https://'),
    };
  }

  return {
    baseUrl: null,
    source: 'NONE',
    webhookUrl: null,
    isHttps: false,
  };
}

export function buildFrontendAbsoluteUrl(
  relativePath: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const base = resolveFrontendPublicUrl(env);
  const path = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
  return `${base}${path}`;
}
