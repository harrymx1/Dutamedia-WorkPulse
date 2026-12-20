export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: Array<{ field?: string; issue: string }>;
  statusCode: number;
}

export class ApiError extends Error {
  public readonly code: string;
  public readonly details: Array<{ field?: string; issue: string }>;
  public readonly statusCode: number;

  constructor(payload: ApiErrorPayload) {
    super(payload.message);
    this.name = 'ApiError';
    this.code = payload.code;
    this.details = payload.details || [];
    this.statusCode = payload.statusCode;
  }
}

export function getCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export async function apiClient<T = any>(
  endpoint: string,
  options: RequestInit = {},
): Promise<{ data: T; meta?: any }> {
  const baseUrl = import.meta.env.VITE_API_BASE_URL || '/api';
  const url = endpoint.startsWith('http')
    ? endpoint
    : `${baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  // Double Submit Cookie: sematkan X-CSRF-Token pada mutasi data
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const csrf = getCsrfToken();
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
    }
  }

  const response = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: 'include', // Kirim HttpOnly access_token & csrf_token
  });

  let responseBody: any = null;
  const contentType = response.headers?.get?.('content-type') || '';
  if (contentType && contentType.includes('application/json')) {
    try {
      responseBody = await response.json();
    } catch {
      responseBody = null;
    }
  } else if (typeof response.text === 'function') {
    try {
      const rawText = await response.text();
      try {
        responseBody = JSON.parse(rawText);
      } catch {
        const trimmed = rawText.trim();
        const looksLikeHtml =
          /^<!doctype\s+html/i.test(trimmed) ||
          /^<html[\s>]/i.test(trimmed) ||
          /<(head|body|style)\b/i.test(trimmed);
        responseBody = trimmed && !looksLikeHtml ? { message: trimmed } : null;
      }
    } catch {
      responseBody = null;
    }
  } else if (typeof response.json === 'function') {
    try {
      responseBody = await response.json();
    } catch {
      responseBody = null;
    }
  }

  if (!response.ok) {
    if (response.status === 429) {
      const errCode =
        responseBody && typeof responseBody === 'object'
          ? responseBody?.error?.code
          : undefined;
      const rawMessage =
        responseBody && typeof responseBody === 'object'
          ? responseBody?.error?.message || responseBody?.message || ''
          : '';
      const isBackendRateLimit =
        errCode === 'AUTH_RATE_LIMIT_EXCEEDED' ||
        (typeof rawMessage === 'string' && rawMessage.includes('ThrottlerException'));

      if (isBackendRateLimit) {
        throw new ApiError({
          code: 'AUTH_RATE_LIMIT_EXCEEDED',
          message:
            (typeof rawMessage === 'string' && !rawMessage.includes('ThrottlerException') && rawMessage) ||
            'Terlalu banyak percobaan masuk atau permintaan dalam waktu singkat. Demi keamanan sistem, silakan tunggu 1 menit sebelum mencoba kembali.',
          details: [],
          statusCode: 429,
        });
      }

      // Status 429 tanpa format JSON resmi backend (mis. HTML/kosong dari Render saat baru deploy atau bangun tidur)
      throw new ApiError({
        code: 'SERVER_HIBERNATING',
        message:
          'Server backend sedang bangun dari mode hening atau baru selesai memuat ulang. Silakan tunggu sekitar 15-20 detik lalu coba kembali.',
        details: [],
        statusCode: 429,
      });
    }

    if (response.status === 502 || response.status === 503 || response.status === 504) {
      throw new ApiError({
        code: 'SERVER_UNAVAILABLE',
        message:
          'Server sedang memuat ulang atau sementara tidak dapat dijangkau. Tunggu beberapa detik lalu coba klik lagi.',
        details: [],
        statusCode: response.status,
      });
    }

    const errObj = responseBody?.error || {};
    throw new ApiError({
      code: errObj.code || 'UNKNOWN_ERROR',
      message: errObj.message || responseBody?.message || 'Terjadi kesalahan jaringan atau server.',
      details: errObj.details || [],
      statusCode: response.status,
    });
  }

  // Unpack Standard Success Envelope (SAD IV.2.1)
  if (responseBody && typeof responseBody === 'object' && 'success' in responseBody) {
    return {
      data: responseBody.data,
      meta: responseBody.meta,
    };
  }

  return { data: responseBody };
}

