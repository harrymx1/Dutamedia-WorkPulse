import { AiAdapterType } from '@prisma/client';

export interface AiProviderPresetDefinition {
  code: string;
  label: string;
  adapterType: AiAdapterType;
  defaultBaseUrl: string;
  defaultModelName: string;
  recommendedNote: string;
  supportsStrictJsonMode: boolean;
  supportsZeroTemperature: boolean;
}

export const AI_PROVIDER_PRESETS: AiProviderPresetDefinition[] = [
  {
    code: 'GEMINI',
    label: 'Google Gemini (AI Studio)',
    adapterType: AiAdapterType.GEMINI,
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModelName: 'gemini-flash-lite-latest',
    recommendedNote:
      'Cepat dan paham Bahasa Indonesia kerja dengan baik. Gunakan seri Flash-Lite (seperti gemini-flash-lite-latest) agar respons cepat dan stabil.',
    supportsStrictJsonMode: true,
    supportsZeroTemperature: true,
  },
  {
    code: 'DEEPSEEK',
    label: 'DeepSeek API',
    adapterType: AiAdapterType.OPENAI_COMPATIBLE,
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModelName: 'deepseek-chat',
    recommendedNote:
      'Biaya hemat dan stabil. Gunakan deepseek-chat (jangan deepseek-reasoner yang butuh waktu lama).',
    supportsStrictJsonMode: true,
    supportsZeroTemperature: true,
  },
  {
    code: 'OPENAI',
    label: 'OpenAI API',
    adapterType: AiAdapterType.OPENAI_COMPATIBLE,
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModelName: 'gpt-4o-mini',
    recommendedNote:
      'Format JSON sangat stabil dan respons cepat. Gunakan kelas mini/standar yang cepat.',
    supportsStrictJsonMode: true,
    supportsZeroTemperature: true,
  },
  {
    code: 'GROQ',
    label: 'Groq Cloud (Cepat / Uji Gratis)',
    adapterType: AiAdapterType.OPENAI_COMPATIBLE,
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    defaultModelName: 'llama-3.3-70b-versatile',
    recommendedNote:
      'Respons sangat cepat dan menyediakan kuota uji gratis. Cocok untuk pengujian maupun produksi ringan.',
    supportsStrictJsonMode: true,
    supportsZeroTemperature: true,
  },
  {
    code: 'OPENROUTER',
    label: 'OpenRouter (Multi-Model)',
    adapterType: AiAdapterType.OPENAI_COMPATIBLE,
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModelName: 'google/gemini-2.5-flash',
    recommendedNote:
      'Satu gerbang untuk berganti banyak model lintas merek tanpa membuat akun baru.',
    supportsStrictJsonMode: true,
    supportsZeroTemperature: true,
  },
  {
    code: 'ANTHROPIC',
    label: 'Anthropic Claude',
    adapterType: AiAdapterType.ANTHROPIC,
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    defaultModelName: 'claude-3-5-haiku-latest',
    recommendedNote:
      'Penalaran Bahasa Indonesia rapi dan kritis. Gunakan seri Haiku agar cepat.',
    supportsStrictJsonMode: false,
    supportsZeroTemperature: true,
  },
  {
    code: 'CUSTOM',
    label: 'Penyedia Kustom / Server Lokal',
    adapterType: AiAdapterType.OPENAI_COMPATIBLE,
    defaultBaseUrl: '',
    defaultModelName: '',
    recommendedNote:
      'Untuk penyedia OpenAI-Compatible lain atau server AI internal (host internal wajib didaftarkan di AI_ALLOWED_PRIVATE_HOSTS server).',
    supportsStrictJsonMode: true,
    supportsZeroTemperature: true,
  },
];

export const AI_PROVIDER_PRESET_MAP = new Map<string, AiProviderPresetDefinition>(
  AI_PROVIDER_PRESETS.map((p) => [p.code, p]),
);
