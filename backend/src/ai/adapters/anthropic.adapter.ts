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
export class AnthropicAiAdapter implements AiWeightProviderAdapter {
  readonly adapterType = AiAdapterType.ANTHROPIC;

  async invoke(input: AiAdapterInvocationInput): Promise<AiAdapterInvocationResult> {
    const started = Date.now();
    const base = input.baseUrl.replace(/\/+$/, '');
    const endpoint = base.endsWith('/messages') ? base : `${base}/messages`;

    const body: Record<string, any> = {
      model: input.modelName,
      max_tokens: 512,
      system: input.systemPrompt,
      messages: [{ role: 'user', content: input.userPrompt }],
    };

    if (input.useZeroTemperature) {
      body.temperature = 0;
    }

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': input.apiKey,
          'anthropic-version': '2023-06-01',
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
      const blocks = payload?.content;
      const contentText = Array.isArray(blocks)
        ? blocks
            .filter((b: any) => b?.type === 'text' && typeof b?.text === 'string')
            .map((b: any) => b.text)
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
          errorSummary: `Layanan Anthropic Claude tidak merespons dalam batas waktu ${Math.round(input.timeoutMs / 1000)} detik.`,
          latencyMs,
        };
      }
      return {
        ok: false,
        status: 'FALLBACK_PROVIDER_ERROR',
        errorSummary: 'Gagal terhubung ke layanan Anthropic Claude. Periksa alamat URL dan jaringan server.',
        latencyMs,
      };
    }
  }
}
