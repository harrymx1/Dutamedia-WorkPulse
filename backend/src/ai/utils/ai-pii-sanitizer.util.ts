/**
 * Membersihkan salinan teks tugas dari pola data sensitif sebelum dikirim ke layanan AI pihak luar.
 * Teks asli di basis data WorkPulse tidak pernah diubah.
 */
export function sanitizeTaskTextForAi(rawText: string): string {
  if (!rawText) return '';
  let text = String(rawText);

  // 1. Token / Kunci API / Bearer / JWT
  text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [RAHASIA]');
  text = text.replace(
    /\b(?:sk-[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{20,}|xkeysib-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{20,}|glpat-[A-Za-z0-9_-]{16,})\b/g,
    '[RAHASIA]',
  );
  text = text.replace(
    /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    '[RAHASIA]',
  );

  // 2. Alamat tautan lengkap (https://... / http://...)
  text = text.replace(/https?:\/\/[^\s"'<>)\]]+/gi, '[TAUTAN]');

  // 3. Alamat email
  text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[EMAIL]');

  // 4. Nomor HP / WhatsApp / Rekening / NIK (deret angka panjang >= 10 digit)
  text = text.replace(/(?:\+?\d[\d\s.-]{8,}\d)/g, (match) => {
    const digitsOnly = match.replace(/\D/g, '');
    if (digitsOnly.length >= 10) {
      return '[NOMOR]';
    }
    return match;
  });

  return text.replace(/\s+/g, ' ').trim();
}
