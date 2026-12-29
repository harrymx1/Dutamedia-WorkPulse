import * as nodemailer from 'nodemailer';
import {
  EmailProviderAdapter,
  OutboundEmailPayload,
  OutboundSendResult,
} from './email-provider.adapter.interface';

export interface SmtpEmailAdapterOptions {
  host: string;
  port: number;
  secure: boolean;
  username?: string | null;
  password: string;
  timeoutMs?: number;
  transporterOverride?: {
    sendMail: (mailOptions: Record<string, any>) => Promise<{ messageId?: string }>;
    close?: () => void;
  };
}

export class SmtpEmailAdapter implements EmailProviderAdapter {
  private readonly options: SmtpEmailAdapterOptions;

  constructor(options: SmtpEmailAdapterOptions) {
    this.options = options;
  }

  async sendEmail(payload: OutboundEmailPayload): Promise<OutboundSendResult> {
    const startedAt = Date.now();
    const timeoutMs = Math.max(3000, Math.min(20000, this.options.timeoutMs ?? 8000));
    const transporter =
      this.options.transporterOverride ||
      nodemailer.createTransport({
        host: this.options.host,
        port: this.options.port,
        secure: this.options.secure,
        auth: this.options.username
          ? {
              user: this.options.username,
              pass: this.options.password,
            }
          : undefined,
        connectionTimeout: timeoutMs,
        greetingTimeout: timeoutMs,
        socketTimeout: timeoutMs,
        tls: {
          minVersion: 'TLSv1.2',
        },
      });

    try {
      const fromHeader = payload.fromName
        ? `"${payload.fromName.replace(/"/g, '')}" <${payload.fromAddress}>`
        : payload.fromAddress;

      const info = await transporter.sendMail({
        from: fromHeader,
        to: payload.to,
        replyTo: payload.replyTo || undefined,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      });

      return {
        ok: true,
        latencyMs: Date.now() - startedAt,
        messageId: info?.messageId,
      };
    } catch (err: any) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        errorCode: String(err?.code || 'SMTP_ERROR'),
        errorMessage: String(err?.message || 'Gagal mengirim email melalui SMTP.').slice(0, 260),
      };
    } finally {
      if (!this.options.transporterOverride && typeof transporter.close === 'function') {
        transporter.close();
      }
    }
  }
}
