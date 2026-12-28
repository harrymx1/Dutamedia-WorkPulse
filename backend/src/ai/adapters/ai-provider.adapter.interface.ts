import { AiAdapterType } from '@prisma/client';
import { ParsedAiWeightResponse } from '../utils/ai-json-parser.util';

export interface AiAdapterInvocationInput {
  baseUrl: string;
  modelName: string;
  apiKey: string;
  timeoutMs: number;
  useStrictJsonMode: boolean;
  useZeroTemperature: boolean;
  systemPrompt: string;
  userPrompt: string;
}

export type AiAdapterFallbackStatus =
  | 'FALLBACK_TIMEOUT'
  | 'FALLBACK_PROVIDER_ERROR'
  | 'FALLBACK_INVALID_RESPONSE';

export type AiAdapterInvocationResult =
  | {
      ok: true;
      data: ParsedAiWeightResponse;
      latencyMs: number;
    }
  | {
      ok: false;
      status: AiAdapterFallbackStatus;
      errorSummary: string;
      httpStatus?: number;
      latencyMs: number;
    };

export interface AiWeightProviderAdapter {
  readonly adapterType: AiAdapterType;
  invoke(input: AiAdapterInvocationInput): Promise<AiAdapterInvocationResult>;
}

export function mapHttpStatusToSafeSummary(status: number): string {
  if (status === 401 || status === 403) {
    return `Kunci API ditolak oleh penyedia layanan AI (HTTP ${status}). Periksa keabsahan Kunci API.`;
  }
  if (status === 402) {
    return 'Saldo atau kuota berbayar pada akun layanan AI habis (HTTP 402).';
  }
  if (status === 404) {
    return 'Alamat URL atau nama model tidak ditemukan di penyedia layanan AI (HTTP 404).';
  }
  if (status === 429) {
    return 'Batas permintaan layanan AI sedang penuh (HTTP 429). Coba lagi beberapa saat.';
  }
  if (status >= 500) {
    return `Server penyedia layanan AI sedang mengalami gangguan sementara (HTTP ${status}).`;
  }
  return `Permintaan ke layanan AI ditolak (HTTP ${status}). Periksa nama model dan opsi kompatibilitas.`;
}

export function extractSafeProviderErrorDetail(
  payload: unknown,
  apiKey?: string,
): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const rawMessage = (payload as any)?.error?.message;
  if (typeof rawMessage !== 'string') return null;

  let cleaned = rawMessage.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;

  if (apiKey && apiKey.length >= 4) {
    cleaned = cleaned.split(apiKey).join('[REDACTED]');
  }
  cleaned = cleaned
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[REDACTED]')
    .replace(/sk-[0-9A-Za-z\-_]{10,}/g, '[REDACTED]')
    .replace(/(key|token|apikey)=[^&\s]+/gi, '$1=[REDACTED]');

  if (cleaned.length > 160) {
    cleaned = `${cleaned.slice(0, 157).trimEnd()}...`;
  }
  return cleaned;
}

export function isAbortOrTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = String((err as any).name || '');
  const code = String((err as any).code || '');
  return (
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    code === 'ABORT_ERR' ||
    code === 'UND_ERR_CONNECT_TIMEOUT' ||
    code === 'UND_ERR_HEADERS_TIMEOUT'
  );
}
