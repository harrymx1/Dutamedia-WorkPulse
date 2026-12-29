import * as crypto from 'crypto';

const CIPHER_PREFIX = 'v1';
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH_BYTES = 12;
const MIN_ENV_KEY_LENGTH = 32;

export type NotificationCryptoErrorCode =
  | 'ENCRYPTION_KEY_MISSING'
  | 'ENCRYPTION_KEY_MISMATCH'
  | 'EMPTY_SECRET'
  | 'INVALID_CIPHERTEXT';

export type EncryptSecretResult =
  | { ok: true; encrypted: string; last4: string; fingerprint: string }
  | { ok: false; code: NotificationCryptoErrorCode; message: string };

export type DecryptSecretResult =
  | { ok: true; secret: string }
  | { ok: false; code: NotificationCryptoErrorCode; message: string };

function resolveRawNotificationEnvKey(overrideKey?: string): string {
  if (overrideKey !== undefined) {
    return String(overrideKey).trim();
  }
  const dedicated = String(process.env.NOTIFICATION_ENCRYPTION_KEY || '').trim();
  if (dedicated) return dedicated;
  return String(process.env.AI_CONFIG_ENCRYPTION_KEY || '').trim();
}

export function isNotificationEncryptionKeyConfigured(overrideKey?: string): boolean {
  return resolveRawNotificationEnvKey(overrideKey).length >= MIN_ENV_KEY_LENGTH;
}

export function computeNotificationEncryptionKeyFingerprint(overrideKey?: string): string | null {
  const raw = resolveRawNotificationEnvKey(overrideKey);
  if (raw.length < MIN_ENV_KEY_LENGTH) return null;
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex').slice(0, 32);
}

function deriveAesKey(rawEnvKey: string): Buffer {
  return crypto.createHash('sha256').update(rawEnvKey, 'utf8').digest();
}

export function extractSecretLast4(plain: string): string {
  const cleaned = String(plain || '').trim();
  if (cleaned.length <= 4) return cleaned;
  return cleaned.slice(-4);
}

export function formatMaskedSecret(last4?: string | null): string | null {
  if (!last4) return null;
  return `****${last4}`;
}

export function encryptNotificationSecret(
  plainSecret: string,
  overrideKey?: string,
): EncryptSecretResult {
  const cleaned = String(plainSecret || '').trim();
  if (!cleaned) {
    return {
      ok: false,
      code: 'EMPTY_SECRET',
      message: 'Kredensial rahasia tidak boleh kosong.',
    };
  }

  const rawEnv = resolveRawNotificationEnvKey(overrideKey);
  if (rawEnv.length < MIN_ENV_KEY_LENGTH) {
    return {
      ok: false,
      code: 'ENCRYPTION_KEY_MISSING',
      message:
        'Kunci enkripsi server (NOTIFICATION_ENCRYPTION_KEY atau AI_CONFIG_ENCRYPTION_KEY) belum diatur minimal 32 karakter.',
    };
  }

  const aesKey = deriveAesKey(rawEnv);
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, aesKey, iv);
  const encryptedBuf = Buffer.concat([cipher.update(cleaned, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ok: true,
    encrypted: `${CIPHER_PREFIX}:${iv.toString('hex')}:${authTag.toString('hex')}:${encryptedBuf.toString('hex')}`,
    last4: extractSecretLast4(cleaned),
    fingerprint: computeNotificationEncryptionKeyFingerprint(rawEnv)!,
  };
}

export function decryptNotificationSecret(
  encryptedValue: string | null | undefined,
  overrideKey?: string,
): DecryptSecretResult {
  const rawCipher = String(encryptedValue || '').trim();
  if (!rawCipher) {
    return {
      ok: false,
      code: 'INVALID_CIPHERTEXT',
      message: 'Kredensial terenkripsi tidak tersedia.',
    };
  }

  const rawEnv = resolveRawNotificationEnvKey(overrideKey);
  if (rawEnv.length < MIN_ENV_KEY_LENGTH) {
    return {
      ok: false,
      code: 'ENCRYPTION_KEY_MISSING',
      message:
        'Kunci enkripsi server (NOTIFICATION_ENCRYPTION_KEY atau AI_CONFIG_ENCRYPTION_KEY) belum diatur.',
    };
  }

  const parts = rawCipher.split(':');
  if (parts.length !== 4 || parts[0] !== CIPHER_PREFIX) {
    return {
      ok: false,
      code: 'INVALID_CIPHERTEXT',
      message: 'Format kredensial terenkripsi tidak dikenali.',
    };
  }

  try {
    const iv = Buffer.from(parts[1], 'hex');
    const authTag = Buffer.from(parts[2], 'hex');
    const ciphertext = Buffer.from(parts[3], 'hex');
    const aesKey = deriveAesKey(rawEnv);
    const decipher = crypto.createDecipheriv(ALGORITHM, aesKey, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
      'utf8',
    );
    if (!decrypted) {
      return {
        ok: false,
        code: 'INVALID_CIPHERTEXT',
        message: 'Hasil dekripsi kredensial kosong.',
      };
    }
    return { ok: true, secret: decrypted };
  } catch {
    return {
      ok: false,
      code: 'ENCRYPTION_KEY_MISMATCH',
      message:
        'Kredensial tersimpan tidak dapat dibuka karena kunci enkripsi server telah berubah. Masukkan ulang kredensial pada halaman Saluran Notifikasi.',
    };
  }
}

export function generateRandomSecretToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function hashSha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

export function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}
