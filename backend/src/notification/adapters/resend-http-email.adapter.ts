import {
  EmailProviderAdapter,
  OutboundEmailPayload,
  OutboundSendResult,
} from './email-provider.adapter.interface';

export interface ResendHttpEmailAdapterOptions {
  apiKey: string;
  timeoutMs?: number;
  endpointUrl?: string;
}

export class ResendHttpEmailAdapter implements EmailProviderAdapter {
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly endpointUrl: string;

  constructor(options: ResendHttpEmailAdapterOptions) {
    this.apiKey = options.apiKey;
    this.timeoutMs = Math.max(3000, Math.min(20000, options.timeoutMs ?? 8000));
    this.endpointUrl = options.endpointUrl || 'https://api.resend.com/emails';
  }

  async sendEmail(payload: OutboundEmailPayload): Promise<OutboundSendResult> {
    const startedAt = Date.now();
    try {
      const fromHeader = payload.fromName
        ? `${payload.fromName.replace(/[<>]/g, '')} <${payload.fromAddress}>`
        : payload.fromAddress;

      const body: Record<string, any> = {
        from: fromHeader,
        to: [payload.to],
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      };
      if (payload.replyTo) {
        body.reply_to = payload.replyTo;
      }

      const res = await fetch(this.endpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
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
          errorCode: `RESEND_HTTP_${res.status}`,
          errorMessage: `Resend API menolak pengiriman (HTTP ${res.status})${rawErr ? `: ${rawErr.slice(0, 180)}` : ''}`,
        };
      }

      const json = (await res.json().catch(() => ({}))) as { id?: string };
      return {
        ok: true,
        latencyMs,
        httpStatus: res.status,
        messageId: json?.id,
      };
    } catch (err: any) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        errorCode: err?.name === 'TimeoutError' ? 'RESEND_TIMEOUT' : 'RESEND_NETWORK_ERROR',
        errorMessage: String(err?.message || 'Gagal menghubungi layanan Resend HTTP API.').slice(
          0,
          260,
        ),
      };
    }
  }
}
