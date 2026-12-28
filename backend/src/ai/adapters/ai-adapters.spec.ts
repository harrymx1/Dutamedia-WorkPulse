import { WorkWeight } from '@prisma/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnthropicAiAdapter } from './anthropic.adapter';
import { GeminiAiAdapter } from './gemini.adapter';
import { OpenAiCompatibleAdapter } from './openai-compatible.adapter';

describe('AI Provider Adapters (OpenAI-Compatible, Gemini, Anthropic)', () => {
  const validJson = JSON.stringify({
    analysis: { complexity: 'Menengah', dependencies: 'Tim internal', impact: 'Fitur proyek' },
    closestExample: 'Implementasi validasi form',
    recommendedWeight: 'MEDIUM',
    confidence: 84,
    reason: 'Pekerjaan standar pengembangan fitur dengan cakupan satu modul.',
  });

  const baseInput = {
    modelName: 'test-model',
    apiKey: 'secret-api-key-1234',
    timeoutMs: 5000,
    useStrictJsonMode: true,
    useZeroTemperature: true,
    systemPrompt: 'System prompt',
    userPrompt: 'User prompt',
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('OpenAiCompatibleAdapter mengirim Bearer token, redirect error, dan mengurai JSON valid', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: validJson } }] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const adapter = new OpenAiCompatibleAdapter();
    const res = await adapter.invoke({ ...baseInput, baseUrl: 'https://api.deepseek.com/v1' });

    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.recommendedWeight).toBe(WorkWeight.MEDIUM);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(init.redirect).toBe('error');
    expect(init.headers.Authorization).toBe('Bearer secret-api-key-1234');
    const body = JSON.parse(init.body);
    expect(body.temperature).toBe(0);
    expect(body.response_format).toEqual({ type: 'json_object' });
  });

  it('GeminiAiAdapter mengirim Kunci API lewat header x-goog-api-key (BUKAN di URL)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: validJson }] } }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const adapter = new GeminiAiAdapter();
    const res = await adapter.invoke({
      ...baseInput,
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      modelName: 'gemini-flash-lite-latest',
    });

    expect(res.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent',
    );
    expect(url).not.toContain('key=');
    expect(url).not.toContain('secret-api-key');
    expect(init.headers['x-goog-api-key']).toBe('secret-api-key-1234');
    expect(init.redirect).toBe('error');
  });

  it('GeminiAiAdapter mengabaikan blok pemikiran internal (thought: true) saat mengurai JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                { text: 'Pertimbangan internal panjang {bukan json valid', thought: true },
                { text: validJson },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const adapter = new GeminiAiAdapter();
    const res = await adapter.invoke({
      ...baseInput,
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      modelName: 'gemini-flash-lite-latest',
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.recommendedWeight).toBe(WorkWeight.MEDIUM);
      expect(res.data.confidence).toBe(84);
    }
  });

  it('GeminiAiAdapter menyertakan detail error 404/400 secara aman tanpa membocorkan Kunci API', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({
          error: {
            code: 404,
            message:
              'models/gemini-2.5-flash is not found for API version v1beta (key=secret-api-key-1234).',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({
          error: {
            code: 401,
            message: 'RAW_UNAUTHORIZED_SECRET_DETAIL',
          },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const adapter = new GeminiAiAdapter();
    const res404 = await adapter.invoke({
      ...baseInput,
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      modelName: 'gemini-2.5-flash',
    });

    expect(res404.ok).toBe(false);
    if (!res404.ok) {
      expect(res404.httpStatus).toBe(404);
      expect(res404.errorSummary).toContain('Detail penyedia:');
      expect(res404.errorSummary).toContain('models/gemini-2.5-flash is not found');
      expect(res404.errorSummary).not.toContain('secret-api-key-1234');
      expect(res404.errorSummary).toContain('[REDACTED]');
    }

    const res401 = await adapter.invoke({
      ...baseInput,
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      modelName: 'gemini-flash-lite-latest',
    });

    expect(res401.ok).toBe(false);
    if (!res401.ok) {
      expect(res401.httpStatus).toBe(401);
      expect(res401.errorSummary).not.toContain('RAW_UNAUTHORIZED_SECRET_DETAIL');
    }
  });

  it('AnthropicAiAdapter mengirim x-api-key dan memetakan error HTTP/timeout dengan aman', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ content: [{ type: 'text', text: validJson }] }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: async () => 'SENSITIVE_RAW_UPSTREAM_BODY',
      })
      .mockRejectedValueOnce(Object.assign(new Error('timeout'), { name: 'TimeoutError' }));
    vi.stubGlobal('fetch', fetchMock);

    const adapter = new AnthropicAiAdapter();
    const okRes = await adapter.invoke({ ...baseInput, baseUrl: 'https://api.anthropic.com/v1' });
    expect(okRes.ok).toBe(true);

    const errRes = await adapter.invoke({ ...baseInput, baseUrl: 'https://api.anthropic.com/v1' });
    expect(errRes.ok).toBe(false);
    if (!errRes.ok) {
      expect(errRes.status).toBe('FALLBACK_PROVIDER_ERROR');
      expect(errRes.errorSummary).not.toContain('SENSITIVE_RAW_UPSTREAM_BODY');
    }

    const timeoutRes = await adapter.invoke({ ...baseInput, baseUrl: 'https://api.anthropic.com/v1' });
    expect(timeoutRes.ok).toBe(false);
    if (!timeoutRes.ok) expect(timeoutRes.status).toBe('FALLBACK_TIMEOUT');
  });
});
