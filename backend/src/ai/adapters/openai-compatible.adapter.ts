import { Injectable } from '@nestjs/common';
import { AiAdapterType } from '@prisma/client';
import { parseAndValidateAiWeightJson } from '../utils/ai-json-parser.util';
import {
  AiAdapterInvocationInput,
  AiAdapterInvocationResult,
  AiWeightProviderAdapter,
  isAbortOrTimeoutError,
  mapHttpStatusToSafeSummary,
} from './ai-provider.adapter.interface';

@Injectable()
export class OpenAiCompatibleAdapter implements AiWeightProviderAdapter {
  readonly adapterType = AiAdapterType.OPENAI_COMPATIBLE;

  async invoke(input: AiAdapterInvocationInput): Promise<AiAdapterInvocationResult> {
    const started = Date.now();
    const base = input.baseUrl.replace(/\/+$/, '');
    const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;

    const body: Record<string, any> = {
      model: input.modelName,
      messages: [
        { role: 'system', content: input.systemPrompt },
        { role: 'user', content: input.userPrompt },
      ],
      max_tokens: 512,
    };

    if (input.useZeroTemperature) {
      body.temperature = 0;
    }
    if (input.useStrictJsonMode) {
      body.response_format = { type: 'json_object' };
    }

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${input.apiKey}`,
        },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(Math.max(1000, input.timeoutMs)),
      });

      const latencyMs = Date.now() - started;

      if (!response.ok) {
        return {
          ok: false,
          status: 'FALLBACK_PROVIDER_ERROR',
          httpStatus: response.status,
          errorSummary: mapHttpStatusToSafeSummary(response.status),
          latencyMs,
        };
      }

      const payload: any = await response.json().catch(() => null);
      const rawContent = payload?.choices?.[0]?.message?.content;
      const contentText =
        typeof rawContent === 'string'
          ? rawContent
          : Array.isArray(rawContent)
            ? rawContent.map((part: any) => part?.text || '').join('\n')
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
          errorSummary: `Layanan AI tidak merespons dalam batas waktu ${Math.round(input.timeoutMs / 1000)} detik.`,
          latencyMs,
        };
      }
      return {
        ok: false,
        status: 'FALLBACK_PROVIDER_ERROR',
        errorSummary: 'Gagal terhubung ke layanan AI. Periksa alamat URL dan jaringan server.',
        latencyMs,
      };
    }
  }
}
