import {
  EmailProviderAdapter,
  OutboundEmailPayload,
  OutboundSendResult,
} from './email-provider.adapter.interface';

export interface BrevoHttpEmailAdapterOptions {
  apiKey: string;
  timeoutMs?: number;
  endpointUrl?: string;
}

export class BrevoHttpEmailAdapter implements EmailProviderAdapter {
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly endpointUrl: string;

  constructor(options: BrevoHttpEmailAdapterOptions) {
    this.apiKey = options.apiKey;
    this.timeoutMs = Math.max(3000, Math.min(20000, options.timeoutMs ?? 8000));
    this.endpointUrl = options.endpointUrl || 'https://api.brevo.com/v3/smtp/email';
  }

  async sendEmail(payload: OutboundEmailPayload): Promise<OutboundSendResult> {
    const startedAt = Date.now();
    try {
      const body: Record<string, any> = {
        sender: {
          name: payload.fromName || 'WorkPulse',
          email: payload.fromAddress,
        },
        to: [
          {
            email: payload.to,
            ...(payload.toName ? { name: payload.toName } : {}),
          },
        ],
        subject: payload.subject,
        htmlContent: payload.html,
        textContent: payload.text,
      };
      if (payload.replyTo) {
        body.replyTo = { email: payload.replyTo };
      }

      const res = await fetch(this.endpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'api-key': this.apiKey,
        },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      const latencyMs = Date.now() - startedAt;
      if (!res.ok) {
        const rawErr = await res.text().catch(() => '');
        return {
          ok: false,
          latencyMs,
          httpStatus: res.status,
          errorCode: `BREVO_HTTP_${res.status}`,
          errorMessage: `Brevo API menolak pengiriman (HTTP ${res.status})${rawErr ? `: ${rawErr.slice(0, 180)}` : ''}`,
        };
      }

      const json = (await res.json().catch(() => ({}))) as { messageId?: string };
      return {
        ok: true,
        latencyMs,
        httpStatus: res.status,
        messageId: json?.messageId,
      };
    } catch (err: any) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        errorCode: err?.name === 'TimeoutError' ? 'BREVO_TIMEOUT' : 'BREVO_NETWORK_ERROR',
        errorMessage: String(err?.message || 'Gagal menghubungi layanan Brevo HTTP API.').slice(
          0,
          260,
        ),
      };
    }
  }
}
