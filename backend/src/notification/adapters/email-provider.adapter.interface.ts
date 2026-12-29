export interface OutboundEmailPayload {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text: string;
  fromName: string;
  fromAddress: string;
  replyTo?: string | null;
}

export interface OutboundSendResult {
  ok: boolean;
  latencyMs: number;
  messageId?: string;
  errorCode?: string;
  errorMessage?: string;
  httpStatus?: number;
}

export interface EmailProviderAdapter {
  sendEmail(payload: OutboundEmailPayload): Promise<OutboundSendResult>;
}
