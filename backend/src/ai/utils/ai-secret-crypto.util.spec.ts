import { describe, expect, it } from 'vitest';
import {
  computeEncryptionKeyFingerprint,
  decryptAiApiKey,
  encryptAiApiKey,
  extractApiKeyLast4,
  formatMaskedApiKey,
  isAiEncryptionKeyConfigured,
} from './ai-secret-crypto.util';

describe('ai-secret-crypto.util', () => {
  const VALID_KEY_A = 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2';
  const VALID_KEY_B = 'f9e8d7c6b5a4f9e8d7c6b5a4f9e8d7c6b5a4f9e8d7c6b5a4f9e8d7c6b5a4f9e8';

  it('mengenkripsi dan mendekripsi Kunci API secara aman dengan AES-256-GCM', () => {
    expect(isAiEncryptionKeyConfigured(VALID_KEY_A)).toBe(true);
    expect(isAiEncryptionKeyConfigured('pendek')).toBe(false);

    const enc = encryptAiApiKey('sk-live-secret-9a2f', VALID_KEY_A);
    expect(enc.ok).toBe(true);
    if (!enc.ok) return;

    expect(enc.encrypted.startsWith('v1:')).toBe(true);
    expect(enc.encrypted).not.toContain('sk-live-secret-9a2f');
    expect(enc.last4).toBe('9a2f');
    expect(formatMaskedApiKey(enc.last4)).toBe('****9a2f');
    expect(enc.fingerprint).toBe(computeEncryptionKeyFingerprint(VALID_KEY_A));

    const dec = decryptAiApiKey(enc.encrypted, VALID_KEY_A);
    expect(dec).toEqual({ ok: true, apiKey: 'sk-live-secret-9a2f' });
  });

  it('mengembalikan ENCRYPTION_KEY_MISSING tanpa crash jika kunci env belum diisi', () => {
    const enc = encryptAiApiKey('sk-abc-1234', '');
    expect(enc.ok).toBe(false);
    if (!enc.ok) expect(enc.code).toBe('ENCRYPTION_KEY_MISSING');

    const dec = decryptAiApiKey('v1:aa:bb:cc', '');
    expect(dec.ok).toBe(false);
    if (!dec.ok) expect(dec.code).toBe('ENCRYPTION_KEY_MISSING');
  });

  it('mengembalikan ENCRYPTION_KEY_MISMATCH jika kunci enkripsi server berubah (NEEDS_REKEY)', () => {
    const enc = encryptAiApiKey('AIzaSyTestKey1234567890', VALID_KEY_A);
    expect(enc.ok).toBe(true);
    if (!enc.ok) return;

    const decWrong = decryptAiApiKey(enc.encrypted, VALID_KEY_B);
    expect(decWrong.ok).toBe(false);
    if (!decWrong.ok) expect(decWrong.code).toBe('ENCRYPTION_KEY_MISMATCH');
  });

  it('menolak Kunci API kosong dan ciphertext rusak dengan rapi', () => {
    expect(encryptAiApiKey('   ', VALID_KEY_A).ok).toBe(false);
    const bad = decryptAiApiKey('not-valid-format', VALID_KEY_A);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.code).toBe('INVALID_CIPHERTEXT');
    expect(extractApiKeyLast4('abcd')).toBe('abcd');
  });
});
