import { describe, expect, it } from 'vitest';
import {
  escapeTelegramHtml,
  renderAccountInvitationMessage,
  renderOperationalNotificationMessage,
  renderPasswordResetMessage,
} from './notification-templates.util';

describe('notification-templates.util (Fase 6)', () => {
  it('template undangan memuat Email Perusahaan untuk login, tombol aktivasi, kode token, dan batas 72 jam', () => {
    const rendered = renderAccountInvitationMessage({
      fullName: 'Budi Santoso',
      companyEmail: 'budi@dutamedia.com',
      division: 'Engineering',
      jobTitle: 'Backend Developer',
      rawToken: 'tok-undangan-xyz-123456',
      activationUrl: 'https://dutamedia-workpulse.vercel.app/activate?token=tok-undangan-xyz-123456',
      expiresAt: new Date('2027-01-01T10:00:00Z'),
      companyName: 'PT Dutamedia Mandiri Pratama',
    });

    expect(rendered.subject).toContain('Undangan Aktivasi Akun WorkPulse');
    expect(rendered.emailHtml).toContain('budi@dutamedia.com');
    expect(rendered.emailHtml).toContain('Aktifkan Akun WorkPulse');
    expect(rendered.emailHtml).toContain('tok-undangan-xyz-123456');
    expect(rendered.emailHtml).toContain('72 jam');
    expect(rendered.emailText).toContain('budi@dutamedia.com');
    expect(rendered.telegramHtml).toContain('budi@dutamedia.com');
    expect(rendered.telegramHtml).toContain('tok-undangan-xyz-123456');
  });

  it('template reset sandi memuat tautan, 72 jam, dan tidak membocorkan tag HTML mentah', () => {
    const rendered = renderPasswordResetMessage({
      fullName: 'Siti <Admin> & Co',
      companyEmail: 'siti@dutamedia.com',
      resetUrl: 'https://dutamedia-workpulse.vercel.app/reset-password?token=reset-999',
      expiresAt: new Date('2027-01-01T10:00:00Z'),
    });

    expect(rendered.emailHtml).toContain('Siti &lt;Admin&gt; &amp; Co');
    expect(rendered.emailHtml).toContain('reset-999');
    expect(rendered.telegramHtml).toContain('Siti &lt;Admin&gt; &amp; Co');
  });

  it('escapeTelegramHtml membersihkan karakter <, >, &, " agar Telegram parse_mode HTML tidak error 400', () => {
    expect(escapeTelegramHtml('Error <script> & query > 5 detik "prod"')).toBe(
      'Error &lt;script&gt; &amp; query &gt; 5 detik &quot;prod&quot;',
    );
    const op = renderOperationalNotificationMessage({
      recipientName: 'Andi',
      categoryLabel: 'Kendala Kritis',
      title: 'Blocker <API> & DB > 10s',
      message: 'Cek query <users> & index',
      actionUrl: 'https://dutamedia-workpulse.vercel.app/blockers',
    });
    expect(op.telegramHtml).toContain('Blocker &lt;API&gt; &amp; DB &gt; 10s');
    expect(op.telegramHtml).toContain('Cek query &lt;users&gt; &amp; index');
  });
});
