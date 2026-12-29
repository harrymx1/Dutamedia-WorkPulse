import { resolveCompanyDisplayName } from '../constants/notification-presets';

const TELEGRAM_MAX_MESSAGE_LENGTH = 3900;

export function escapeEmailHtml(raw?: string | null): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeTelegramHtml(raw?: string | null): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function truncateTelegramHtmlSafe(html: string): string {
  if (html.length <= TELEGRAM_MAX_MESSAGE_LENGTH) return html;
  return `${html.slice(0, TELEGRAM_MAX_MESSAGE_LENGTH - 32)}\n\n<i>... (pesan dipersingkat)</i>`;
}

export function formatWibDateTimeLabel(date: Date): string {
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date) + ' WIB'
  );
}

export interface RenderedOutboundMessage {
  subject: string;
  emailHtml: string;
  emailText: string;
  telegramHtml: string;
}

export function renderAccountInvitationMessage(params: {
  fullName: string;
  companyEmail: string;
  division?: string | null;
  jobTitle?: string | null;
  rawToken: string;
  activationUrl: string;
  expiresAt: Date;
  companyName?: string;
}): RenderedOutboundMessage {
  const companyName = params.companyName || resolveCompanyDisplayName();
  const expiresLabel = formatWibDateTimeLabel(params.expiresAt);
  const roleDetail = [params.jobTitle, params.division].filter(Boolean).join(' — ');
  const subject = `Undangan Aktivasi Akun WorkPulse — ${companyName}`;

  const emailHtml = `
<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:24px;background:#f4f7f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
    <div style="background:#0f766e;color:#ffffff;padding:20px 24px;">
      <div style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;opacity:0.9;">WorkPulse · ${escapeEmailHtml(companyName)}</div>
      <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;">Undangan Aktivasi Akun WorkPulse</h1>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;">
      <p style="margin-top:0;">Halo <strong>${escapeEmailHtml(params.fullName)}</strong>,</p>
      <p>Anda diundang untuk bergabung ke aplikasi <strong>WorkPulse ${escapeEmailHtml(companyName)}</strong>${roleDetail ? ` (${escapeEmailHtml(roleDetail)})` : ''}.</p>

      <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:8px;padding:14px 16px;margin:18px 0;">
        <div style="font-size:12px;font-weight:bold;color:#0f766e;text-transform:uppercase;">Akun Email Perusahaan Anda</div>
        <div style="font-size:16px;font-weight:bold;color:#111827;margin:4px 0;">${escapeEmailHtml(params.companyEmail)}</div>
        <div style="font-size:12px;color:#374151;">Gunakan alamat email perusahaan ini untuk masuk (login) ke WorkPulse setelah aktivasi selesai.</div>
      </div>

      <p style="text-align:center;margin:24px 0;">
        <a href="${escapeEmailHtml(params.activationUrl)}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:8px;font-size:14px;">
          Aktifkan Akun WorkPulse
        </a>
      </p>

      <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:14px 16px;margin:18px 0;">
        <div style="font-size:12px;font-weight:bold;color:#374151;margin-bottom:6px;">Token Undangan / Aktivasi (Cadangan)</div>
        <div style="font-family:Consolas,monospace;font-size:13px;word-break:break-all;background:#ffffff;border:1px solid #d1d5db;border-radius:6px;padding:8px 10px;color:#111827;">${escapeEmailHtml(params.rawToken)}</div>
        <div style="font-size:12px;color:#6b7280;margin-top:8px;word-break:break-all;">
          Tautan langsung: <a href="${escapeEmailHtml(params.activationUrl)}" style="color:#0f766e;">${escapeEmailHtml(params.activationUrl)}</a>
        </div>
      </div>

      <p style="font-size:13px;color:#4b5563;">
        <strong>Batas Masa Berlaku:</strong> Undangan ini berlaku selama <strong>72 jam</strong> hingga <strong>${escapeEmailHtml(expiresLabel)}</strong> dan hanya dapat digunakan satu kali untuk membuat kata sandi akun Anda.
      </p>
      <p style="font-size:12px;color:#6b7280;margin-bottom:0;">
        Demi keamanan akun, jangan membagikan tautan atau token undangan ini kepada pihak lain. Jika ada kendala, hubungi HRGA atau Admin Sistem.
      </p>
    </div>
  </div>
</body>
</html>`.trim();

  const emailText = [
    `Undangan Aktivasi Akun WorkPulse — ${companyName}`,
    '',
    `Halo ${params.fullName},`,
    `Anda diundang bergabung ke WorkPulse ${companyName}${roleDetail ? ` (${roleDetail})` : ''}.`,
    '',
    `Akun Email Perusahaan Anda (untuk masuk/login): ${params.companyEmail}`,
    `Tautan Aktivasi: ${params.activationUrl}`,
    `Kode Token Aktivasi: ${params.rawToken}`,
    `Berlaku selama 72 jam hingga: ${expiresLabel}`,
    '',
    'Jangan membagikan tautan atau token ini kepada pihak lain.',
  ].join('\n');

  const telegramHtml = truncateTelegramHtmlSafe(
    [
      `<b>Undangan Aktivasi Akun WorkPulse</b>`,
      `<i>${escapeTelegramHtml(companyName)}</i>`,
      '',
      `Halo <b>${escapeTelegramHtml(params.fullName)}</b>, akun WorkPulse Anda telah disiapkan.`,
      `<b>Email Perusahaan (Login):</b> <code>${escapeTelegramHtml(params.companyEmail)}</code>`,
      `<b>Token Aktivasi:</b> <code>${escapeTelegramHtml(params.rawToken)}</code>`,
      `<b>Berlaku hingga:</b> ${escapeTelegramHtml(expiresLabel)} (72 jam)`,
      '',
      `<a href="${escapeTelegramHtml(params.activationUrl)}">Klik di sini untuk Aktifkan Akun WorkPulse</a>`,
    ].join('\n'),
  );

  return { subject, emailHtml, emailText, telegramHtml };
}

export function renderPasswordResetMessage(params: {
  fullName: string;
  companyEmail: string;
  resetUrl: string;
  expiresAt: Date;
  companyName?: string;
}): RenderedOutboundMessage {
  const companyName = params.companyName || resolveCompanyDisplayName();
  const expiresLabel = formatWibDateTimeLabel(params.expiresAt);
  const subject = `Atur Ulang Kata Sandi WorkPulse — ${companyName}`;

  const emailHtml = `
<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:24px;background:#f4f7f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
    <div style="background:#0f766e;color:#ffffff;padding:20px 24px;">
      <div style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;opacity:0.9;">WorkPulse · ${escapeEmailHtml(companyName)}</div>
      <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;">Atur Ulang Kata Sandi Akun</h1>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;">
      <p style="margin-top:0;">Halo <strong>${escapeEmailHtml(params.fullName)}</strong>,</p>
      <p>HRGA / Admin Sistem telah menerbitkan tautan atur ulang kata sandi untuk akun WorkPulse Anda (<strong>${escapeEmailHtml(params.companyEmail)}</strong>). Seluruh sesi masuk sebelumnya telah dihentikan demi keamanan.</p>
      <p style="text-align:center;margin:24px 0;">
        <a href="${escapeEmailHtml(params.resetUrl)}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:8px;font-size:14px;">
          Atur Kata Sandi Baru
        </a>
      </p>
      <p style="font-size:12px;color:#6b7280;word-break:break-all;">
        Jika tombol tidak terbuka, salin tautan berikut:<br/>
        <a href="${escapeEmailHtml(params.resetUrl)}" style="color:#0f766e;">${escapeEmailHtml(params.resetUrl)}</a>
      </p>
      <p style="font-size:13px;color:#4b5563;">
        <strong>Batas Masa Berlaku:</strong> Tautan ini berlaku <strong>72 jam</strong> hingga <strong>${escapeEmailHtml(expiresLabel)}</strong> dan hanya dapat digunakan satu kali.
      </p>
      <p style="font-size:12px;color:#6b7280;margin-bottom:0;">
        Jangan membagikan tautan ini kepada siapa pun. Jika Anda tidak merasa meminta atur ulang kata sandi, segera hubungi HRGA atau Admin Sistem.
      </p>
    </div>
  </div>
</body>
</html>`.trim();

  const emailText = [
    `Atur Ulang Kata Sandi WorkPulse — ${companyName}`,
    '',
    `Halo ${params.fullName},`,
    `Tautan atur ulang kata sandi untuk akun ${params.companyEmail}:`,
    params.resetUrl,
    `Berlaku selama 72 jam hingga: ${expiresLabel}`,
    '',
    'Jangan membagikan tautan ini kepada pihak lain.',
  ].join('\n');

  const telegramHtml = truncateTelegramHtmlSafe(
    [
      `<b>Atur Ulang Kata Sandi WorkPulse</b>`,
      `<i>${escapeTelegramHtml(companyName)}</i>`,
      '',
      `Halo <b>${escapeTelegramHtml(params.fullName)}</b>, tautan atur ulang kata sandi telah diterbitkan untuk akun <code>${escapeTelegramHtml(params.companyEmail)}</code>.`,
      `<b>Berlaku hingga:</b> ${escapeTelegramHtml(expiresLabel)} (72 jam)`,
      '',
      `<a href="${escapeTelegramHtml(params.resetUrl)}">Klik di sini untuk Atur Kata Sandi Baru</a>`,
      '',
      `<i>Jangan bagikan tautan ini kepada pihak lain.</i>`,
    ].join('\n'),
  );

  return { subject, emailHtml, emailText, telegramHtml };
}

export function renderOperationalNotificationMessage(params: {
  recipientName: string;
  categoryLabel: string;
  title: string;
  message: string;
  actionUrl?: string | null;
  actionLabel?: string;
  companyName?: string;
}): RenderedOutboundMessage {
  const companyName = params.companyName || resolveCompanyDisplayName();
  const btnLabel = params.actionLabel || 'Buka di WorkPulse';
  const subject = `[WorkPulse] ${params.title}`;

  const actionHtml = params.actionUrl
    ? `<p style="margin:20px 0 4px;"><a href="${escapeEmailHtml(params.actionUrl)}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:bold;padding:10px 20px;border-radius:8px;font-size:13px;">${escapeEmailHtml(btnLabel)}</a></p>`
    : '';

  const emailHtml = `
<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:24px;background:#f4f7f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
    <div style="background:#0f766e;color:#ffffff;padding:16px 24px;">
      <div style="font-size:12px;opacity:0.9;">WorkPulse · ${escapeEmailHtml(companyName)} · ${escapeEmailHtml(params.categoryLabel)}</div>
      <h2 style="margin:6px 0 0;font-size:18px;line-height:1.3;">${escapeEmailHtml(params.title)}</h2>
    </div>
    <div style="padding:22px 24px;font-size:14px;line-height:1.6;">
      <p style="margin-top:0;">Halo <strong>${escapeEmailHtml(params.recipientName)}</strong>,</p>
      <p style="white-space:pre-line;">${escapeEmailHtml(params.message)}</p>
      ${actionHtml}
      <p style="font-size:12px;color:#6b7280;margin-top:20px;margin-bottom:0;">
        Pesan ini dikirim otomatis oleh sistem WorkPulse ${escapeEmailHtml(companyName)}.
      </p>
    </div>
  </div>
</body>
</html>`.trim();

  const emailText = [
    `[WorkPulse — ${companyName}] ${params.title}`,
    `Kategori: ${params.categoryLabel}`,
    '',
    `Halo ${params.recipientName},`,
    params.message,
    params.actionUrl ? `\n${btnLabel}: ${params.actionUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const tgParts = [
    `<b>${escapeTelegramHtml(params.title)}</b>`,
    `<i>${escapeTelegramHtml(params.categoryLabel)} · ${escapeTelegramHtml(companyName)}</i>`,
    '',
    `Halo <b>${escapeTelegramHtml(params.recipientName)}</b>,`,
    escapeTelegramHtml(params.message),
  ];
  if (params.actionUrl) {
    tgParts.push('', `<a href="${escapeTelegramHtml(params.actionUrl)}">${escapeTelegramHtml(btnLabel)}</a>`);
  }

  return {
    subject,
    emailHtml,
    emailText,
    telegramHtml: truncateTelegramHtmlSafe(tgParts.join('\n')),
  };
}
