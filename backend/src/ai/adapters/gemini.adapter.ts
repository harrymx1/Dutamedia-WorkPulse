import { Injectable } from '@nestjs/common';
import { AiAdapterType } from '@prisma/client';
import { parseAndValidateAiWeightJson } from '../utils/ai-json-parser.util';
import {
  AiAdapterInvocationInput,
  AiAdapterInvocationResult,
  AiWeightProviderAdapter,
  extractSafeProviderErrorDetail,
  isAbortOrTimeoutError,
  mapHttpStatusToSafeSummary,
} from './ai-provider.adapter.interface';

@Injectable()
export class GeminiAiAdapter implements AiWeightProviderAdapter {
  readonly adapterType = AiAdapterType.GEMINI;

  async invoke(input: AiAdapterInvocationInput): Promise<AiAdapterInvocationResult> {
    const started = Date.now();
    const base = input.baseUrl.replace(/\/+$/, '');
    const cleanModel = input.modelName.replace(/^models\//, '');
    const endpoint = base.includes(':generateContent')
      ? base
      : `${base}/models/${encodeURIComponent(cleanModel)}:generateContent`;

    const generationConfig: Record<string, any> = {
      maxOutputTokens: 512,
    };
    if (input.useZeroTemperature) {
      generationConfig.temperature = 0;
    }
    if (input.useStrictJsonMode) {
      generationConfig.responseMimeType = 'application/json';
    }

    const body = {
      systemInstruction: {
        parts: [{ text: input.systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: input.userPrompt }],
        },
      ],
      generationConfig,
    };

    try {
      // Kunci API dikirim lewat header x-goog-api-key (bukan query string URL) agar tidak bocor ke log proxy
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': input.apiKey,
        },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(Math.max(1000, input.timeoutMs)),
      });

      const latencyMs = Date.now() - started;

      if (!response.ok) {
        const baseSummary = mapHttpStatusToSafeSummary(response.status);
        let errorSummary = baseSummary;
        if (
          (response.status === 400 || response.status === 404) &&
          typeof response.json === 'function'
        ) {
          const errPayload: any = await response.json().catch(() => null);
          const safeDetail = extractSafeProviderErrorDetail(errPayload, input.apiKey);
          if (safeDetail) {
            errorSummary = `${baseSummary} Detail penyedia: ${safeDetail}`;
          }
        }
        return {
          ok: false,
          status: 'FALLBACK_PROVIDER_ERROR',
          httpStatus: response.status,
          errorSummary,
          latencyMs,
        };
      }

      const payload: any = await response.json().catch(() => null);
      const parts = payload?.candidates?.[0]?.content?.parts;
      // Abaikan blok pemikiran internal (thought: true) agar pembacaan JSON tidak tercampur teks penalaran
      const contentText = Array.isArray(parts)
        ? parts
            .filter((p: any) => p?.thought !== true && typeof p?.text === 'string')
            .map((p: any) => p.text)
            .join('\n')
        : '';

      const parsed = parseAndValidateAiWeightJson(contentText);
      if (!parsed.ok) {
        return {
          ok: false,
          status: 'FALLBACK_INVALID_RESPONSE',
          errorSummary: parsed.error,
          latencyMs,
        };
      }

      return { ok: true, data: parsed.data, latencyMs };
    } catch (err) {
      const latencyMs = Date.now() - started;
      if (isAbortOrTimeoutError(err)) {
        return {
          ok: false,
          status: 'FALLBACK_TIMEOUT',
          errorSummary: `Layanan Google Gemini tidak merespons dalam batas waktu ${Math.round(input.timeoutMs / 1000)} detik.`,
          latencyMs,
        };
      }
      return {
        ok: false,
        status: 'FALLBACK_PROVIDER_ERROR',
        errorSummary: 'Gagal terhubung ke layanan Google Gemini. Periksa alamat URL dan jaringan server.',
        latencyMs,
      };
    }
  }
}
