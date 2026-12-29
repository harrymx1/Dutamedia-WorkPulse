export interface TelegramBotInfo {
  id: number;
  username: string;
  firstName: string;
}

export interface TelegramSendResult {
  ok: boolean;
  latencyMs: number;
  messageId?: number;
  httpStatus?: number;
  errorCode?: string;
  errorMessage?: string;
  botBlocked?: boolean;
  retryAfterSeconds?: number;
}

export interface TelegramUpdateItem {
  update_id: number;
  message?: {
    message_id: number;
    text?: string;
    chat?: { id: number | string; type?: string; username?: string };
    from?: { id: number | string; username?: string; first_name?: string };
  };
}

export class TelegramBotClient {
  private readonly botToken: string;
  private readonly timeoutMs: number;
  private readonly baseApiUrl: string;

  constructor(options: { botToken: string; timeoutMs?: number; baseApiUrl?: string }) {
    this.botToken = options.botToken;
    this.timeoutMs = Math.max(3000, Math.min(20000, options.timeoutMs ?? 8000));
    this.baseApiUrl = (options.baseApiUrl || 'https://api.telegram.org').replace(/\/+$/, '');
  }

  private buildMethodUrl(method: string): string {
    return `${this.baseApiUrl}/bot${encodeURIComponent(this.botToken)}/${method}`;
  }

  async getMe(overrideTimeoutMs?: number): Promise<{
    ok: boolean;
    latencyMs: number;
    bot?: TelegramBotInfo;
    errorMessage?: string;
  }> {
    const startedAt = Date.now();
    const timeout = overrideTimeoutMs ?? this.timeoutMs;
    try {
      const res = await fetch(this.buildMethodUrl('getMe'), {
        method: 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(timeout),
      });
      const latencyMs = Date.now() - startedAt;
      const json = (await res.json().catch(() => null)) as any;
      if (!res.ok || !json?.ok || !json?.result) {
        return {
          ok: false,
          latencyMs,
          errorMessage: String(
            json?.description || `Telegram menolak Token Bot (HTTP ${res.status}).`,
          ).slice(0, 240),
        };
      }
      return {
        ok: true,
        latencyMs,
        bot: {
          id: Number(json.result.id),
          username: String(json.result.username || ''),
          firstName: String(json.result.first_name || 'WorkPulse Bot'),
        },
      };
    } catch (err: any) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        errorMessage: String(err?.message || 'Gagal menghubungi Telegram API (getMe).').slice(
          0,
          240,
        ),
      };
    }
  }

  async sendMessage(params: {
    chatId: string;
    html: string;
    disableWebPagePreview?: boolean;
  }): Promise<TelegramSendResult> {
    const startedAt = Date.now();
    try {
      const res = await fetch(this.buildMethodUrl('sendMessage'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: params.chatId,
          text: params.html,
          parse_mode: 'HTML',
          disable_web_page_preview: params.disableWebPagePreview ?? true,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      const latencyMs = Date.now() - startedAt;
      const json = (await res.json().catch(() => null)) as any;

      if (!res.ok || !json?.ok) {
        const desc = String(json?.description || `Telegram API error (HTTP ${res.status})`).slice(
          0,
          260,
        );
        const lower = desc.toLowerCase();
        const botBlocked =
          res.status === 403 ||
          lower.includes('bot was blocked') ||
          lower.includes('user is deactivated') ||
          lower.includes('chat not found');
        const retryAfter = Number(json?.parameters?.retry_after || 0) || undefined;
        return {
          ok: false,
          latencyMs,
          httpStatus: res.status,
          errorCode: botBlocked
            ? 'TELEGRAM_BOT_BLOCKED'
            : res.status === 429
              ? 'TELEGRAM_RATE_LIMITED'
              : `TELEGRAM_HTTP_${res.status}`,
          errorMessage: desc,
          botBlocked,
          retryAfterSeconds: retryAfter,
        };
      }

      return {
        ok: true,
        latencyMs,
        httpStatus: res.status,
        messageId: json?.result?.message_id,
      };
    } catch (err: any) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        errorCode: err?.name === 'TimeoutError' ? 'TELEGRAM_TIMEOUT' : 'TELEGRAM_NETWORK_ERROR',
        errorMessage: String(err?.message || 'Gagal menghubungi Telegram API.').slice(0, 260),
      };
    }
  }

  async setWebhook(params: {
    webhookUrl: string;
    secretToken: string;
  }): Promise<{ ok: boolean; latencyMs: number; errorMessage?: string }> {
    const startedAt = Date.now();
    try {
      const res = await fetch(this.buildMethodUrl('setWebhook'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: params.webhookUrl,
          secret_token: params.secretToken,
          allowed_updates: ['message'],
          drop_pending_updates: false,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const latencyMs = Date.now() - startedAt;
      const json = (await res.json().catch(() => null)) as any;
      if (!res.ok || !json?.ok) {
        return {
          ok: false,
          latencyMs,
          errorMessage: String(
            json?.description || `Gagal mendaftarkan Webhook Telegram (HTTP ${res.status}).`,
          ).slice(0, 240),
        };
      }
      return { ok: true, latencyMs };
    } catch (err: any) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        errorMessage: String(err?.message || 'Gagal mendaftarkan Webhook ke Telegram.').slice(
          0,
          240,
        ),
      };
    }
  }

  async deleteWebhook(): Promise<{ ok: boolean; latencyMs: number; errorMessage?: string }> {
    const startedAt = Date.now();
    try {
      const res = await fetch(this.buildMethodUrl('deleteWebhook'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ drop_pending_updates: false }),
        redirect: 'error',
        signal: AbortSignal.timeout(Math.min(this.timeoutMs, 6000)),
      });
      const latencyMs = Date.now() - startedAt;
      const json = (await res.json().catch(() => null)) as any;
      if (!res.ok || !json?.ok) {
        return {
          ok: false,
          latencyMs,
          errorMessage: String(
            json?.description || `Gagal menghapus Webhook Telegram (HTTP ${res.status}).`,
          ).slice(0, 240),
        };
      }
      return { ok: true, latencyMs };
    } catch (err: any) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        errorMessage: String(err?.message || 'Gagal menghapus Webhook Telegram.').slice(0, 240),
      };
    }
  }

  async getUpdates(offset?: number): Promise<{
    ok: boolean;
    updates: TelegramUpdateItem[];
    errorMessage?: string;
  }> {
    try {
      const res = await fetch(this.buildMethodUrl('getUpdates'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(offset !== undefined ? { offset } : {}),
          limit: 50,
          timeout: 0,
          allowed_updates: ['message'],
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const json = (await res.json().catch(() => null)) as any;
      if (!res.ok || !json?.ok || !Array.isArray(json?.result)) {
        return {
          ok: false,
          updates: [],
          errorMessage: String(
            json?.description || `Gagal membaca pesan bot Telegram (HTTP ${res.status}).`,
          ).slice(0, 240),
        };
      }
      return { ok: true, updates: json.result as TelegramUpdateItem[] };
    } catch (err: any) {
      return {
        ok: false,
        updates: [],
        errorMessage: String(err?.message || 'Gagal membaca pesan bot Telegram.').slice(0, 240),
      };
    }
  }
}
