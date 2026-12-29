import { describe, expect, it } from 'vitest';
import {
  buildFrontendAbsoluteUrl,
  resolveBackendWebhookBaseUrl,
  resolveFrontendPublicUrl,
} from './public-app-url.util';

describe('public-app-url.util (Fase 6)', () => {
  it('mengambil URL tunggal bersih dari APP_PUBLIC_URL atau entri pertama FRONTEND_URL berkoma', () => {
    expect(
      resolveFrontendPublicUrl({
        APP_PUBLIC_URL: 'https://dutamedia-workpulse.vercel.app/',
      }),
    ).toBe('https://dutamedia-workpulse.vercel.app');

    expect(
      resolveFrontendPublicUrl({
        FRONTEND_URL: 'https://app.perusahaan.com/, https://staging.perusahaan.com',
      }),
    ).toBe('https://app.perusahaan.com');

    expect(
      buildFrontendAbsoluteUrl('/activate?token=abc', {
        FRONTEND_URL: 'https://app.perusahaan.com,https://lain.com',
      }),
    ).toBe('https://app.perusahaan.com/activate?token=abc');
  });

  it('memisahkan BACKEND_PUBLIC_URL untuk Webhook Telegram dan mendukung cadangan APP_PUBLIC_URL untuk Docker 1 domain', () => {
    expect(
      resolveBackendWebhookBaseUrl({
        APP_PUBLIC_URL: 'https://dutamedia-workpulse.vercel.app',
        BACKEND_PUBLIC_URL: 'https://dutamedia-workpulse-backend.onrender.com/',
      }),
    ).toEqual({
      baseUrl: 'https://dutamedia-workpulse-backend.onrender.com',
      source: 'BACKEND_PUBLIC_URL',
      webhookUrl: 'https://dutamedia-workpulse-backend.onrender.com/api/v1/webhooks/telegram',
      isHttps: true,
    });

    expect(
      resolveBackendWebhookBaseUrl({
        APP_PUBLIC_URL: 'https://workpulse.perusahaan.com',
      }),
    ).toEqual({
      baseUrl: 'https://workpulse.perusahaan.com',
      source: 'APP_PUBLIC_URL_FALLBACK',
      webhookUrl: 'https://workpulse.perusahaan.com/api/v1/webhooks/telegram',
      isHttps: true,
    });
  });
});
