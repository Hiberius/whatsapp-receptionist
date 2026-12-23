import { AppError, toAppError } from '@/lib/errors/app-error';
import { env } from '@/lib/env';
import { detectLanguage, languageFromLocale } from '@/lib/i18n/language';
import { logger } from '@/lib/logging/logger';
import { createBookingBridgeService } from '@/server/ai/booking-bridge';
import { type ReplyOrchestrator } from '@/server/ai/reply-orchestrator';
import { messagesFor } from '@/server/messages';
import { createUsageLimitsService, type UsageLimitsService } from '@/server/usage/limits';
import { WhatsAppAutoReplyService } from '@/server/whatsapp/auto-reply';
import { isWhatsAppOptOutCommand } from '@/server/whatsapp/opt-out';
import type { WhatsAppWebhookPayload } from '@/types/whatsapp';
import {
  extractWhatsAppWebhookEvents,
  type WhatsAppWebhookEvent,
} from '@/server/whatsapp/webhook-events';
import {
  SupabaseWhatsAppWebhookRepository,
  type WhatsAppWebhookRepository,
} from '@/server/whatsapp/repository';

export type ProcessWhatsAppWebhookContext = {
  requestId: string;
  ipAddress: string;
};

export type ProcessWhatsAppWebhookResult = {
  accepted: true;
  totalEvents: number;
  processedEvents: number;
  duplicateEvents: number;
  unresolvedTenantEvents: number;
  failedEvents: number;
};

type InboundMessageEvent = Extract<WhatsAppWebhookEvent, { kind: 'message' }>;

export class WhatsAppWebhookService {
  private readonly autoReplyService: WhatsAppAutoReplyService;
  // Optional: counts this month's conversations. Tests can pass null.
  private readonly usageLimits: UsageLimitsService | null;

  constructor(
    private readonly repository: WhatsAppWebhookRepository,
    options: {
      autoReplyEnabled?: boolean;
      replyOrchestrator?: ReplyOrchestrator;
      autoReplyService?: WhatsAppAutoReplyService;
      usageLimits?: UsageLimitsService;
    } = {},
  ) {
    this.autoReplyService =
      options.autoReplyService ??
      new WhatsAppAutoReplyService(this.repository, {
        autoReplyEnabled: options.autoReplyEnabled ?? env.AI_AUTOREPLY_ENABLED,
        ...(options.replyOrchestrator !== undefined
          ? { replyOrchestrator: options.replyOrchestrator }
          : {}),
      });
    this.usageLimits = options.usageLimits ?? null;
  }

  async processPayload(
    payload: WhatsAppWebhookPayload,
    context: ProcessWhatsAppWebhookContext,
  ): Promise<ProcessWhatsAppWebhookResult> {
    const events = extractWhatsAppWebhookEvents(payload);

    if (events.length === 0) {
      throw new AppError('bad_request', 'Webhook payload has no processable events');
    }

    const summary: ProcessWhatsAppWebhookResult = {
      accepted: true,
      totalEvents: events.length,
      processedEvents: 0,
      duplicateEvents: 0,
      unresolvedTenantEvents: 0,
      failedEvents: 0,
    };

    for (const event of events) {
      const result = await this.processEvent(event, context);
      summary.processedEvents += result === 'processed' ? 1 : 0;
      summary.duplicateEvents += result === 'duplicate' ? 1 : 0;
      summary.unresolvedTenantEvents += result === 'unresolved' ? 1 : 0;
      summary.failedEvents += result === 'failed' ? 1 : 0;
    }

    if (summary.failedEvents > 0) {
      throw new AppError(
        'upstream_error',
        'WhatsApp webhook processing failed; provider should retry',
        {
          cause: summary,
          expose: false,
        },
      );
    }

    return summary;
  }

  private async processEvent(
    event: WhatsAppWebhookEvent,
    context: ProcessWhatsAppWebhookContext,
  ): Promise<'processed' | 'duplicate' | 'unresolved' | 'failed'> {
    const tenant = await this.repository.resolveTenantByPhoneNumberId(event.phoneNumberId);
    const recorded = await this.repository.recordWebhookEvent({
      tenantId: tenant?.tenantId ?? null,
      provider: event.provider,
      eventType: event.kind,
      externalId: event.externalId,
      idempotencyKey: event.idempotencyKey,
      // Without a business nobody could ever ask us to erase it: it is not kept.
      payload: tenant ? event.payload : {},
    });

    if (recorded.duplicate || !recorded.eventId) {
      return 'duplicate';
    }

    try {
      if (!tenant) {
        await this.repository.markWebhookEventFailed(recorded.eventId, {
          code: 'tenant_not_found',
          message: `No active WhatsApp integration for phone_number_id ${event.phoneNumberId}`,
        });

        logger.warn(
          {
            requestId: context.requestId,
            phoneNumberId: event.phoneNumberId,
            externalId: event.externalId,
          },
          'WhatsApp webhook tenant not resolved',
        );

        return 'unresolved';
      }

      const { tenantId } = tenant;

      if (event.kind === 'message') {
        await this.processInboundMessage(event, tenantId);
      } else if (event.status.status) {
        await this.repository.updateOutboundMessageStatus({
          tenantId,
          providerMessageId: event.status.id,
          status: event.status.status,
        });
      }

      await this.repository.markWebhookEventProcessed(recorded.eventId, tenantId);
      return 'processed';
    } catch (error) {
      const appError = toAppError(error);

      await this.repository.markWebhookEventFailed(
        recorded.eventId,
        {
          code: appError.code,
          message: appError.message,
        },
        tenant?.tenantId,
      );

      logger.error(
        {
          requestId: context.requestId,
          externalId: event.externalId,
          cause: appError.cause,
        },
        'WhatsApp webhook event failed',
      );

      return 'failed';
    }
  }

  private async processInboundMessage(event: InboundMessageEvent, tenantId: string): Promise<void> {
    const conversation = await this.repository.upsertConversation({
      tenantId,
      channel: 'whatsapp',
      customerIdentifier: event.message.from,
      customerName: event.message.profileName,
      lastMessageAt: event.occurredAt,
      metadata: {
        provider: event.provider,
        phoneNumberId: event.phoneNumberId,
        displayPhoneNumber: event.displayPhoneNumber,
      },
    });

    const inserted = await this.repository.insertInboundMessage({
      tenantId,
      conversationId: conversation.conversationId,
      externalId: event.externalId,
      messageType: event.message.type,
      content: event.message.textBody,
      mediaUrls: [],
      createdAt: event.occurredAt,
      metadata: {
        provider: event.provider,
        whatsappMessageId: event.message.id,
        phoneNumberId: event.phoneNumberId,
        displayPhoneNumber: event.displayPhoneNumber,
        audio: event.message.audio,
      },
    });

    if (inserted.created) {
      await this.repository.incrementUsage({
        tenantId,
        metricMonth: toMetricMonth(event.occurredAt),
        messagesDelta: 1,
      });
      await this.usageLimits?.registerInboundConversation({
        tenantId,
        conversationId: conversation.conversationId,
        messageId: inserted.messageId,
        now: event.occurredAt,
      });
    }

    // The provider sends an event again when something here failed. The message
    // is saved by then, and the reply may still be missing: every step below can
    // run twice without writing to the customer twice.
    await this.answer(event, {
      tenantId,
      conversationId: conversation.conversationId,
      messageId: inserted.messageId,
    });
  }

  private async answer(
    event: InboundMessageEvent,
    saved: { tenantId: string; conversationId: string; messageId: string },
  ): Promise<void> {
    const { message } = event;
    const source = {
      provider: event.provider,
      whatsappMessageId: message.id,
      phoneNumberId: event.phoneNumberId,
      displayPhoneNumber: event.displayPhoneNumber,
    };

    if (message.audio) {
      await this.repository.enqueueVoiceProcessingJob({
        tenantId: saved.tenantId,
        messageId: saved.messageId,
        mediaId: message.audio.id,
        mediaMimeType: message.audio.mimeType,
        mediaSha256: message.audio.sha256,
        payload: { ...source, customerIdentifier: message.from, audio: message.audio },
      });
    }

    if (!message.textBody) {
      return;
    }

    if (isWhatsAppOptOutCommand(message.textBody)) {
      await this.optOut(event, saved, message.textBody);
      return;
    }

    await this.autoReplyService.handleInboundMessage({
      ...source,
      tenantId: saved.tenantId,
      conversationId: saved.conversationId,
      inboundMessageId: saved.messageId,
      inboundExternalId: event.externalId,
      customerIdentifier: message.from,
      text: message.textBody,
      occurredAt: event.occurredAt,
      source: 'text',
      existingMetadata: source,
    });
  }

  private async optOut(
    event: InboundMessageEvent,
    saved: { tenantId: string; conversationId: string; messageId: string },
    text: string,
  ): Promise<void> {
    await this.repository.upsertCustomerOptOut({
      tenantId: saved.tenantId,
      channel: 'whatsapp',
      customerIdentifier: event.message.from,
      reason: 'keyword_stop',
      optedOutAt: event.occurredAt,
    });
    await this.repository.updateInboundMessageAnalysis({
      tenantId: saved.tenantId,
      messageId: saved.messageId,
      intent: 'other',
      confidence: 1,
      tokensUsed: 0,
      costCents: 0,
      metadata: { optOut: { reason: 'keyword_stop', keyword: text } },
    });
    await this.enqueueOptOutConfirmation({
      ...saved,
      customerIdentifier: event.message.from,
      inboundExternalId: event.externalId,
      text,
      occurredAt: event.occurredAt,
    });
  }

  private async enqueueOptOutConfirmation(input: {
    tenantId: string;
    conversationId: string;
    customerIdentifier: string;
    inboundExternalId: string;
    messageId: string;
    text: string;
    occurredAt: Date;
  }): Promise<void> {
    const config = await this.repository.getTenantMessagingConfig(input.tenantId);
    const language = detectLanguage(input.text) ?? languageFromLocale(config.defaultLocale);
    const body = messagesFor(language).optedOut;
    const outbound = await this.repository.insertOutboundMessage({
      tenantId: input.tenantId,
      conversationId: input.conversationId,
      externalId: `opt-out-confirmation:${input.inboundExternalId}`,
      content: body,
      createdAt: input.occurredAt,
      metadata: {
        source: 'whatsapp_opt_out_confirmation',
        inboundMessageId: input.messageId,
        inboundExternalId: input.inboundExternalId,
      },
    });

    await this.repository.enqueueOutboundMessage({
      tenantId: input.tenantId,
      messageId: outbound.messageId,
      recipientIdentifier: input.customerIdentifier,
      payload: {
        type: 'text',
        text: { body: outbound.content, previewUrl: false },
        metadata: {
          source: 'whatsapp_opt_out_confirmation',
          inboundMessageId: input.messageId,
          inboundExternalId: input.inboundExternalId,
        },
      },
    });
  }
}

export function createWhatsAppWebhookService(): WhatsAppWebhookService {
  const repository = new SupabaseWhatsAppWebhookRepository();
  const usageLimits = createUsageLimitsService();

  return new WhatsAppWebhookService(repository, {
    autoReplyService: new WhatsAppAutoReplyService(repository, {
      bookingBridge: createBookingBridgeService(),
      usageLimits,
    }),
    usageLimits,
  });
}

function toMetricMonth(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');

  return `${year}-${month}-01`;
}
