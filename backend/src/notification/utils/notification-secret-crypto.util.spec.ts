import { describe, expect, it } from 'vitest';
import {
  computeNotificationEncryptionKeyFingerprint,
  decryptNotificationSecret,
  encryptNotificationSecret,
  formatMaskedSecret,
  safeTimingEqual,
} from './notification-secret-crypto.util';

describe('notification-secret-crypto.util (Fase 6)', () => {
  const keyA = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2';
  const keyB = '9999999999999999999999999999999999999999999999999999999999999999';

  it('mengenkripsi dan mendekripsi kredensial SMTP/Telegram dengan AES-256-GCM dan menyamarkan 4 karakter akhir', () => {
    const enc = encryptNotificationSecret('123456:ABC-DEF-secret-9876', keyA);
    expect(enc.ok).toBe(true);
    if (!enc.ok) return;

    expect(enc.last4).toBe('9876');
    expect(formatMaskedSecret(enc.last4)).toBe('****9876');
    expect(enc.fingerprint).toBe(computeNotificationEncryptionKeyFingerprint(keyA));

    const dec = decryptNotificationSecret(enc.encrypted, keyA);
    expect(dec).toEqual({ ok: true, secret: '123456:ABC-DEF-secret-9876' });
  });

  it('mengembalikan ENCRYPTION_KEY_MISMATCH jika kunci server berubah (NEEDS_REKEY)', () => {
    const enc = encryptNotificationSecret('smtp-pass-rahasia', keyA);
    expect(enc.ok).toBe(true);
    if (!enc.ok) return;

    const dec = decryptNotificationSecret(enc.encrypted, keyB);
    expect(dec.ok).toBe(false);
    if (!dec.ok) expect(dec.code).toBe('ENCRYPTION_KEY_MISMATCH');
  });

  it('menolak enkripsi jika kunci server belum diatur atau terlalu pendek', () => {
    const enc = encryptNotificationSecret('abc', 'pendek');
    expect(enc.ok).toBe(false);
    if (!enc.ok) expect(enc.code).toBe('ENCRYPTION_KEY_MISSING');
  });

  it('safeTimingEqual membandingkan secret secara aman', () => {
    expect(safeTimingEqual('secret-abc', 'secret-abc')).toBe(true);
    expect(safeTimingEqual('secret-abc', 'secret-xyz')).toBe(false);
    expect(safeTimingEqual('', '')).toBe(false);
  });
});
