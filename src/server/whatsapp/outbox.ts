import { z } from 'zod';

import { type AppError, toAppError } from '@/lib/errors/app-error';
import { logger } from '@/lib/logging/logger';
import {
  createWhatsAppMessageSenderResolver,
  type WhatsAppMessageSender,
  type WhatsAppMessageSenderResolver,
} from '@/server/whatsapp/client';
import {
  SupabaseWhatsAppOutboxRepository,
  type ClaimedWhatsAppOutboxJob,
  type WhatsAppOutboxRepository,
} from '@/server/whatsapp/outbox-repository';

const WhatsAppTemplateParameterSchema = z.object({
  type: z.literal('text'),
  text: z.string().min(1).max(1024),
});

const WhatsAppTemplateComponentSchema = z.object({
  type: z.enum(['header', 'body', 'button']),
  subType: z.enum(['quick_reply', 'url']).optional(),
  index: z.union([z.string(), z.number()]).optional(),
  parameters: z.array(WhatsAppTemplateParameterSchema).optional().default([]),
});

const WhatsAppOutboxTextPayloadSchema = z.object({
  type: z.literal('text'),
  text: z.object({
    body: z.string().min(1).max(4096),
    previewUrl: z.boolean().optional().default(false),
  }),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});

const WhatsAppOutboxTemplatePayloadSchema = z.object({
  type: z.literal('template'),
  template: z.object({
    name: z.string().min(1).max(512),
    languageCode: z.string().min(2).max(35),
    components: z.array(WhatsAppTemplateComponentSchema).optional().default([]),
  }),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});

const WhatsAppOutboxPayloadSchema = z.discriminatedUnion('type', [
  WhatsAppOutboxTextPayloadSchema,
  WhatsAppOutboxTemplatePayloadSchema,
]);

export type WhatsAppOutboxPayload = z.infer<typeof WhatsAppOutboxPayloadSchema>;

/** Waits between the attempts to record a message that has already left. */
const RECORD_RETRY_DELAYS_MS: readonly number[] = [250, 1_000];

/** `interrupted`: left as it is. The queue takes it back when the lock expires. */
type JobOutcome = 'sent' | 'retry' | 'dead_letter' | 'interrupted';

/** The part of Pino used here, small enough to fake in tests. */
export interface OutboxLogger {
  error(obj: Record<string, unknown>, msg: string): void;
}

export type ProcessWhatsAppOutboxResult = {
  claimedJobs: number;
  sentJobs: number;
  retriedJobs: number;
  deadLetterJobs: number;
};

/**
 * Accepts a sender, or a function that finds one for each business. A fixed
 * sender is fine in tests; in production the key depends on the job's business.
 */
export type WhatsAppOutboxSender = WhatsAppMessageSender | WhatsAppMessageSenderResolver;

export class WhatsAppOutboxWorker {
  private readonly log: OutboxLogger;

  constructor(
    private readonly repository: WhatsAppOutboxRepository,
    private readonly messageSender: WhatsAppOutboxSender,
    private readonly options: {
      defaultLimit?: number;
      lockTtlSeconds?: number;
      recordRetryDelaysMs?: readonly number[];
      log?: OutboxLogger;
    } = {},
  ) {
    this.log = options.log ?? logger;
  }

  async processReadyJobs(
    input: {
      limit?: number;
      lockId?: string;
      now?: Date;
    } = {},
  ): Promise<ProcessWhatsAppOutboxResult> {
    const lockId = input.lockId ?? `outbox-${crypto.randomUUID()}`;
    const jobs = await this.repository.claimReadyJobs({
      limit: input.limit ?? this.options.defaultLimit ?? 10,
      lockId,
      lockTtlSeconds: this.options.lockTtlSeconds ?? 300,
    });
    const result: ProcessWhatsAppOutboxResult = {
      claimedJobs: jobs.length,
      sentJobs: 0,
      retriedJobs: 0,
      deadLetterJobs: 0,
    };

    for (const job of jobs) {
      const jobResult = await this.processSafely(job, lockId, input.now ?? new Date());

      result.sentJobs += jobResult === 'sent' ? 1 : 0;
      result.retriedJobs += jobResult === 'retry' ? 1 : 0;
      result.deadLetterJobs += jobResult === 'dead_letter' ? 1 : 0;
    }

    return result;
  }

  /** One job that cannot be saved must not stop the others. Its lock expires and it comes back. */
  private async processSafely(
    job: ClaimedWhatsAppOutboxJob,
    lockId: string,
    now: Date,
  ): Promise<JobOutcome> {
    try {
      return await this.processJob(job, lockId, now);
    } catch (error) {
      this.log.error({ err: error, jobId: job.id }, 'WhatsApp outbox job could not be saved');

      return 'interrupted';
    }
  }

  private async processJob(
    job: ClaimedWhatsAppOutboxJob,
    lockId: string,
    now: Date,
  ): Promise<JobOutcome> {
    const payload = WhatsAppOutboxPayloadSchema.safeParse(job.payload);

    if (!payload.success) {
      return this.giveUp(job, {}, 'bad_request', 'Invalid WhatsApp outbox payload');
    }

    const { metadata } = payload.data;

    if (job.attemptCount > job.maxAttempts) {
      return this.giveUp(job, metadata, 'internal', 'The worker stopped at every attempt');
    }

    const windowPolicy = evaluateWhatsAppWindowPolicy(job, payload.data, now);

    if (!windowPolicy.allowed) {
      return this.giveUp(
        job,
        { ...metadata, customerServiceWindow: windowPolicy.metadata },
        windowPolicy.code,
        windowPolicy.message,
      );
    }

    let sent: { providerMessageId: string; rawResponse: unknown };

    try {
      const sender = await this.senderFor(job.tenantId);

      if (!(await this.repository.markSendStarted({ jobId: job.id, lockId }))) {
        return 'interrupted';
      }

      sent = await deliver(sender, job.recipientIdentifier, payload.data);
    } catch (error) {
      return this.handleSendError(job, metadata, toAppError(error), now);
    }

    // From here on the customer has the message: whatever fails, it is not sent again.
    await this.recordSent({
      jobId: job.id,
      providerMessageId: sent.providerMessageId,
      providerResponse: sent.rawResponse,
      messageMetadata: { ...metadata, providerResponse: sent.rawResponse },
    });

    return 'sent';
  }

  private async handleSendError(
    job: ClaimedWhatsAppOutboxJob,
    metadata: Record<string, unknown>,
    error: AppError,
    now: Date,
  ): Promise<JobOutcome> {
    if (!shouldRetryWhatsAppSend(error, job)) {
      return this.giveUp(job, metadata, error.code, error.message);
    }

    await this.repository.scheduleJobRetry({
      jobId: job.id,
      nextAttemptAt: calculateWhatsAppRetryAt(now, job.attemptCount),
      error: { code: error.code, message: error.message },
    });

    return 'retry';
  }

  private async giveUp(
    job: ClaimedWhatsAppOutboxJob,
    metadata: Record<string, unknown>,
    code: string,
    message: string,
  ): Promise<JobOutcome> {
    await this.repository.markJobDeadLetter({
      jobId: job.id,
      error: { code, message },
      messageMetadata: { ...metadata, sendError: { code, message } },
    });

    return 'dead_letter';
  }

  private async recordSent(
    input: Parameters<WhatsAppOutboxRepository['markJobSent']>[0],
  ): Promise<void> {
    for (const delayMs of this.options.recordRetryDelaysMs ?? RECORD_RETRY_DELAYS_MS) {
      try {
        await this.repository.markJobSent(input);

        return;
      } catch (error) {
        this.log.error(
          { err: error, jobId: input.jobId, providerMessageId: input.providerMessageId },
          'WhatsApp message sent, but not recorded yet',
        );
        await sleep(delayMs);
      }
    }

    await this.repository.markJobSent(input);
  }

  private async senderFor(tenantId: string): Promise<WhatsAppMessageSender> {
    return 'resolveSender' in this.messageSender
      ? this.messageSender.resolveSender(tenantId)
      : this.messageSender;
  }
}

function deliver(
  sender: WhatsAppMessageSender,
  to: string,
  payload: WhatsAppOutboxPayload,
): Promise<{ providerMessageId: string; rawResponse: unknown }> {
  if (payload.type === 'text') {
    return sender.sendText({
      to,
      body: payload.text.body,
      previewUrl: payload.text.previewUrl,
    });
  }

  return sender.sendTemplate({
    to,
    name: payload.template.name,
    languageCode: payload.template.languageCode,
    components: payload.template.components.map((component) => ({
      type: component.type,
      ...(component.subType !== undefined ? { subType: component.subType } : {}),
      ...(component.index !== undefined ? { index: component.index } : {}),
      parameters: component.parameters,
    })),
  });
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

type WhatsAppWindowPolicyResult =
  | {
      allowed: true;
    }
  | {
      allowed: false;
      code: 'whatsapp_window_closed';
      message: string;
      metadata: {
        windowExpiresAt: string | null;
        checkedAt: string;
      };
    };

function evaluateWhatsAppWindowPolicy(
  job: ClaimedWhatsAppOutboxJob,
  payload: WhatsAppOutboxPayload,
  now: Date,
): WhatsAppWindowPolicyResult {
  if (payload.type === 'template') {
    return { allowed: true };
  }

  if (isWhatsAppCustomerServiceWindowOpen(job.customerServiceWindowExpiresAt, now)) {
    return { allowed: true };
  }

  return {
    allowed: false,
    code: 'whatsapp_window_closed',
    message:
      'Free-form WhatsApp messages require an open 24h customer service window; enqueue an approved template instead.',
    metadata: {
      windowExpiresAt: job.customerServiceWindowExpiresAt?.toISOString() ?? null,
      checkedAt: now.toISOString(),
    },
  };
}

export function isWhatsAppCustomerServiceWindowOpen(
  windowExpiresAt: Date | null,
  now: Date,
): boolean {
  if (!windowExpiresAt || Number.isNaN(windowExpiresAt.getTime())) {
    return false;
  }

  return windowExpiresAt.getTime() > now.getTime();
}

export function createWhatsAppOutboxWorker(): WhatsAppOutboxWorker {
  return new WhatsAppOutboxWorker(
    new SupabaseWhatsAppOutboxRepository(),
    createWhatsAppMessageSenderResolver(),
  );
}

export function calculateWhatsAppRetryAt(now: Date, attemptCount: number): Date {
  const normalizedAttempt = Math.max(1, attemptCount);
  const delayMs = Math.min(60 * 60 * 1000, 30_000 * 2 ** Math.min(normalizedAttempt - 1, 7));

  return new Date(now.getTime() + delayMs);
}

function shouldRetryWhatsAppSend(error: AppError, job: ClaimedWhatsAppOutboxJob): boolean {
  if (job.attemptCount >= job.maxAttempts) {
    return false;
  }

  const providerStatus = getProviderStatus(error.cause);

  if (providerStatus === 429) {
    return true;
  }

  if (typeof providerStatus === 'number') {
    return providerStatus >= 500;
  }

  return error.code === 'upstream_error' || error.code === 'internal';
}

function getProviderStatus(cause: unknown): number | null {
  if (
    typeof cause === 'object' &&
    cause !== null &&
    'status' in cause &&
    typeof cause.status === 'number'
  ) {
    return cause.status;
  }

  return null;
}
