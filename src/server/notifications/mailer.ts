/**
 * Sends transactional email.
 *
 * - `ResendEmailSender` calls the Resend API.
 * - `NoopEmailSender` writes the message to the logs instead, when
 *   RESEND_API_KEY is missing.
 */

import { z } from 'zod';

import { env } from '@/lib/env';
import { AppError } from '@/lib/errors/app-error';
import { logger } from '@/lib/logging/logger';

// ---------- Contratto ----------

export const emailMessageSchema = z
  .object({
    to: z.string().email(),
    subject: z.string().min(1).max(200),
    text: z.string().min(1),
    html: z.string().min(1),
    replyTo: z.string().email().optional(),
  })
  .strict();

export type EmailMessage = z.infer<typeof emailMessageSchema>;

/** `failed` only comes from `sendEmailQuietly`, when it absorbed an error. */
export type EmailProvider = 'resend' | 'noop' | 'failed';

export interface EmailSendResult {
  /**
   * `false` when the message was only logged. "The call worked" and "the email
   * left" must not look the same to whoever reads this.
   */
  delivered: boolean;
  provider: EmailProvider;
  providerMessageId: string | null;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<EmailSendResult>;
}

/** The part of Pino used here, small enough to fake in tests. */
export interface MailerLogger {
  info(obj: Record<string, unknown>, msg: string): void;
  warn(obj: Record<string, unknown>, msg: string): void;
  error(obj: Record<string, unknown>, msg: string): void;
}

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export interface EmailSenderConfig {
  apiKey: string;
  from: string;
  apiUrl: string;
  fetchFn: FetchLike;
  log: MailerLogger;
}

const NOOP_LOG_MESSAGE = 'EMAIL NON SPEDITA — trasporto email non configurato (NoopEmailSender)';
const NOOP_TEXT_PREVIEW_CHARS = 500;

// ---------- Utilità ----------

function parseMessage(message: EmailMessage): EmailMessage {
  const parsed = emailMessageSchema.safeParse(message);

  if (!parsed.success) {
    throw new AppError('bad_request', 'Invalid email message payload', {
      cause: parsed.error,
      expose: false,
    });
  }

  return parsed.data;
}

/**
 * The log redaction covers `email`, not a field called `to`: mask it here so
 * full addresses never reach the logs.
 */
export function maskRecipient(address: string): string {
  const atIndex = address.lastIndexOf('@');

  if (atIndex <= 0) {
    return '***';
  }

  return `${address.slice(0, 1)}***${address.slice(atIndex)}`;
}

// ---------- Resend ----------

const resendSuccessSchema = z.object({ id: z.string().min(1) });

export class ResendEmailSender implements EmailSender {
  constructor(private readonly config: EmailSenderConfig) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const parsed = parseMessage(message);

    const payload = {
      from: this.config.from,
      to: [parsed.to],
      subject: parsed.subject,
      text: parsed.text,
      html: parsed.html,
      ...(parsed.replyTo !== undefined ? { reply_to: parsed.replyTo } : {}),
    };

    const response = await this.config.fetchFn(this.config.apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      this.config.log.error(
        {
          status: response.status,
          recipientMasked: maskRecipient(parsed.to),
          subject: parsed.subject,
        },
        'Resend email delivery failed',
      );
      throw new AppError('upstream_error', `Resend API error: ${response.status} ${errorText}`, {
        expose: false,
      });
    }

    const body: unknown = await response.json();
    const result = resendSuccessSchema.safeParse(body);

    if (!result.success) {
      throw new AppError('upstream_error', 'Unexpected Resend API response shape', {
        cause: result.error,
        expose: false,
      });
    }

    return {
      delivered: true,
      provider: 'resend',
      providerMessageId: result.data.id,
    };
  }
}

// ---------- Noop ----------

export class NoopEmailSender implements EmailSender {
  constructor(
    private readonly log: MailerLogger,
    private readonly reason: string,
  ) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const parsed = parseMessage(message);

    this.log.warn(
      {
        reason: this.reason,
        delivered: false,
        recipientMasked: maskRecipient(parsed.to),
        subject: parsed.subject,
        textPreview: parsed.text.slice(0, NOOP_TEXT_PREVIEW_CHARS),
      },
      NOOP_LOG_MESSAGE,
    );

    return {
      delivered: false,
      provider: 'noop',
      providerMessageId: null,
    };
  }
}

// ---------- Factory ----------

export function createEmailSender(overrides: Partial<EmailSenderConfig> = {}): EmailSender {
  const log = overrides.log ?? logger;
  const apiKey = overrides.apiKey ?? env.RESEND_API_KEY;
  const from = overrides.from ?? env.RESEND_FROM_EMAIL;

  if (apiKey === '') {
    return new NoopEmailSender(log, 'resend_api_key_missing');
  }

  if (from === '') {
    return new NoopEmailSender(log, 'resend_from_email_missing');
  }

  return new ResendEmailSender({
    apiKey,
    from,
    apiUrl: overrides.apiUrl ?? env.RESEND_API_URL,
    fetchFn: overrides.fetchFn ?? ((input, init) => fetch(input, init)),
    log,
  });
}

// ---------- Error boundary ----------

/**
 * Sends an email whose failure must not undo what already happened: a handoff, a
 * contact request, a closed account. The failure is logged.
 *
 * Not inside `ResendEmailSender.send`, which has to stay honest: a retry job, or
 * a route that wants to answer 502, needs to see the error.
 */
export async function sendEmailQuietly(
  message: EmailMessage,
  sender: EmailSender = createEmailSender(),
  log: MailerLogger = logger,
): Promise<EmailSendResult> {
  try {
    return await sender.send(message);
  } catch (error) {
    log.error(
      {
        err: error,
        recipientMasked: maskRecipient(message.to),
        subject: message.subject,
      },
      'Email delivery failed, continuing without it',
    );

    return {
      delivered: false,
      provider: 'failed',
      providerMessageId: null,
    };
  }
}
