import * as crypto from 'crypto';

const CIPHER_PREFIX = 'v1';
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH_BYTES = 12;
const MIN_ENV_KEY_LENGTH = 32;

export type AiCryptoErrorCode =
  | 'ENCRYPTION_KEY_MISSING'
  | 'ENCRYPTION_KEY_MISMATCH'
  | 'EMPTY_API_KEY'
  | 'INVALID_CIPHERTEXT';

export type EncryptApiKeyResult =
  | {
      ok: true;
      encrypted: string;
      last4: string;
      fingerprint: string;
    }
  | {
      ok: false;
      code: AiCryptoErrorCode;
      message: string;
    };

export type DecryptApiKeyResult =
  | {
      ok: true;
      apiKey: string;
    }
  | {
      ok: false;
      code: AiCryptoErrorCode;
      message: string;
    };

function resolveRawEnvKey(overrideKey?: string): string {
  const val = overrideKey !== undefined ? overrideKey : process.env.AI_CONFIG_ENCRYPTION_KEY || '';
  return String(val).trim();
}

export function isAiEncryptionKeyConfigured(overrideKey?: string): boolean {
  return resolveRawEnvKey(overrideKey).length >= MIN_ENV_KEY_LENGTH;
}

export function computeEncryptionKeyFingerprint(overrideKey?: string): string | null {
  const raw = resolveRawEnvKey(overrideKey);
  if (raw.length < MIN_ENV_KEY_LENGTH) return null;
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex').slice(0, 32);
}

function deriveAesKey(rawEnvKey: string): Buffer {
  return crypto.createHash('sha256').update(rawEnvKey, 'utf8').digest();
}

export function extractApiKeyLast4(plainKey: string): string {
  const cleaned = String(plainKey || '').trim();
  if (cleaned.length <= 4) return cleaned;
  return cleaned.slice(-4);
}

export function formatMaskedApiKey(last4?: string | null): string | null {
  if (!last4) return null;
  return `****${last4}`;
}

export function encryptAiApiKey(plainKey: string, overrideKey?: string): EncryptApiKeyResult {
  const cleanedKey = String(plainKey || '').trim();
  if (!cleanedKey) {
    return {
      ok: false,
      code: 'EMPTY_API_KEY',
      message: 'Kunci API tidak boleh kosong.',
    };
  }

  const rawEnv = resolveRawEnvKey(overrideKey);
  if (rawEnv.length < MIN_ENV_KEY_LENGTH) {
    return {
      ok: false,
      code: 'ENCRYPTION_KEY_MISSING',
      message:
        'Kunci enkripsi server (AI_CONFIG_ENCRYPTION_KEY) belum diatur. Hubungi pengelola server sebelum menyimpan Kunci API.',
    };
  }

  const aesKey = deriveAesKey(rawEnv);
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, aesKey, iv);
  const encryptedBuf = Buffer.concat([cipher.update(cleanedKey, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ok: true,
    encrypted: `${CIPHER_PREFIX}:${iv.toString('hex')}:${authTag.toString('hex')}:${encryptedBuf.toString('hex')}`,
    last4: extractApiKeyLast4(cleanedKey),
    fingerprint: computeEncryptionKeyFingerprint(rawEnv)!,
  };
}

export function decryptAiApiKey(
  encryptedValue: string | null | undefined,
  overrideKey?: string,
): DecryptApiKeyResult {
  const rawCipher = String(encryptedValue || '').trim();
  if (!rawCipher) {
    return {
      ok: false,
      code: 'INVALID_CIPHERTEXT',
      message: 'Kunci API terenkripsi tidak tersedia.',
    };
  }

  const rawEnv = resolveRawEnvKey(overrideKey);
  if (rawEnv.length < MIN_ENV_KEY_LENGTH) {
    return {
      ok: false,
      code: 'ENCRYPTION_KEY_MISSING',
      message:
        'Kunci enkripsi server (AI_CONFIG_ENCRYPTION_KEY) belum diatur sehingga Kunci API tidak dapat dibaca.',
    };
  }

  const parts = rawCipher.split(':');
  if (parts.length !== 4 || parts[0] !== CIPHER_PREFIX) {
    return {
      ok: false,
      code: 'INVALID_CIPHERTEXT',
      message: 'Format Kunci API terenkripsi tidak valid. Silakan simpan ulang Kunci API.',
    };
  }

  try {
    const iv = Buffer.from(parts[1], 'hex');
    const authTag = Buffer.from(parts[2], 'hex');
    const ciphertext = Buffer.from(parts[3], 'hex');
    if (iv.length !== IV_LENGTH_BYTES || authTag.length !== 16 || ciphertext.length === 0) {
      return {
        ok: false,
        code: 'INVALID_CIPHERTEXT',
        message: 'Data Kunci API terenkripsi rusak. Silakan simpan ulang Kunci API.',
      };
    }

    const aesKey = deriveAesKey(rawEnv);
    const decipher = crypto.createDecipheriv(ALGORITHM, aesKey, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
      'utf8',
    );

    if (!decrypted.trim()) {
      return {
        ok: false,
        code: 'INVALID_CIPHERTEXT',
        message: 'Kunci API hasil dekripsi kosong. Silakan simpan ulang Kunci API.',
      };
    }

    return { ok: true, apiKey: decrypted };
  } catch {
    return {
      ok: false,
      code: 'ENCRYPTION_KEY_MISMATCH',
      message:
        'Kunci enkripsi server telah berubah sehingga Kunci API lama tidak dapat dibaca. Silakan masukkan ulang Kunci API.',
    };
  }
}
