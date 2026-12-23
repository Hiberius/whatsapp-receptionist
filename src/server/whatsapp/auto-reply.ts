import { env } from '@/lib/env';
import type { BookingBridgeService } from '@/server/ai/booking-bridge';
import {
  createEscalationService,
  type ConversationEscalator,
  type EscalationReason,
} from '@/server/conversations/escalation';
import {
  createReplyOrchestrator,
  type DirectReply,
  type ReplyOrchestrator,
  type ReplyPlan,
} from '@/server/ai/reply-orchestrator';
import type { IntentClassification } from '@/server/ai/intent-router';
import { containsSensitiveSignal } from '@/server/ai/sensitive-signals';
import { sumAiUsageCostCents, sumAiUsageTokens, type AiUsageMetadata } from '@/server/ai/costs';
import type { UsageLimitsService } from '@/server/usage/limits';
import type { WhatsAppProvider } from '@/server/whatsapp/webhook-events';
import type {
  ConversationReplyState,
  EnqueueOutboundMessageInput,
  EnqueueOutboundMessageResult,
  InsertOutboundMessageInput,
  InsertOutboundMessageResult,
  TenantMessagingConfig,
  UpdateInboundMessageAnalysisInput,
} from '@/server/whatsapp/repository';

export type WhatsAppAutoReplySource = 'text' | 'voice_transcript';

export type WhatsAppAutoReplyInput = {
  tenantId: string;
  conversationId: string;
  inboundMessageId: string;
  inboundExternalId: string;
  customerIdentifier: string;
  text: string;
  occurredAt: Date;
  source: WhatsAppAutoReplySource;
  provider: WhatsAppProvider;
  whatsappMessageId: string | null;
  phoneNumberId: string | null;
  displayPhoneNumber: string | null;
  existingMetadata?: Record<string, unknown>;
  transcriptLanguage?: string | null;
  transcriptLanguageProbability?: number | null;
};

export type WhatsAppAutoReplyResult = {
  analyzed: boolean;
  queued: boolean;
  skippedReason:
    | 'global_gate_disabled'
    | 'tenant_gate_disabled'
    | 'no_reply_plan'
    | 'opted_out'
    | 'guardrail'
    | 'usage_limit_reached'
    /** A person took over, the AI was switched off, or the thread is spam. */
    | 'ai_paused'
    | null;
  classification: IntentClassification;
  /** The model asked for a person even though the intent was something else. */
  handoffReason?: string | null;
};

export interface WhatsAppAutoReplyRepository {
  getConversationReplyState(input: {
    tenantId: string;
    conversationId: string;
  }): Promise<ConversationReplyState>;
  getTenantMessagingConfig(tenantId: string): Promise<TenantMessagingConfig>;
  updateInboundMessageAnalysis(input: UpdateInboundMessageAnalysisInput): Promise<void>;
  isCustomerOptedOut(input: {
    tenantId: string;
    channel: 'whatsapp';
    customerIdentifier: string;
  }): Promise<boolean>;
  insertOutboundMessage(input: InsertOutboundMessageInput): Promise<InsertOutboundMessageResult>;
  enqueueOutboundMessage(input: EnqueueOutboundMessageInput): Promise<EnqueueOutboundMessageResult>;
  incrementUsage(input: {
    tenantId: string;
    metricMonth: string;
    messagesDelta: number;
    aiCostCentsDelta?: number;
  }): Promise<void>;
}

export interface WhatsAppAutoReplyHandler {
  handleInboundMessage(input: WhatsAppAutoReplyInput): Promise<WhatsAppAutoReplyResult>;
}

/** Everything that decides whether we answer, and how. */
type ReplySituation = {
  config: TenantMessagingConfig;
  conversation: ConversationReplyState;
  guardrail: AutoReplyGuardrail | null;
  blockedBy: WhatsAppAutoReplyResult['skippedReason'];
};

const pausedClassification: IntentClassification = {
  intent: 'other',
  confidence: 1,
  matchedSignals: ['ai_paused'],
};

type AutoReplyGuardrail = {
  code: 'empty_voice_transcript' | 'low_voice_transcript_confidence' | 'sensitive_handoff';
  intent: IntentClassification['intent'];
  confidence: number;
  reason: string;
};

export class WhatsAppAutoReplyService implements WhatsAppAutoReplyHandler {
  private readonly autoReplyEnabled: boolean;
  private readonly replyOrchestrator: ReplyOrchestrator;
  private readonly bookingBridge: BookingBridgeService | null;
  private readonly voiceTranscriptMinConfidence: number;
  private readonly usageLimits: UsageLimitsService | null;
  private readonly escalation: ConversationEscalator | null;

  constructor(
    private readonly repository: WhatsAppAutoReplyRepository,
    options: {
      autoReplyEnabled?: boolean;
      replyOrchestrator?: ReplyOrchestrator;
      bookingBridge?: BookingBridgeService;
      voiceTranscriptMinConfidence?: number;
      usageLimits?: UsageLimitsService;
      escalation?: ConversationEscalator;
    } = {},
  ) {
    this.autoReplyEnabled = options.autoReplyEnabled ?? env.AI_AUTOREPLY_ENABLED;
    this.replyOrchestrator = options.replyOrchestrator ?? createReplyOrchestrator();
    this.bookingBridge = options.bookingBridge ?? null;
    this.voiceTranscriptMinConfidence =
      options.voiceTranscriptMinConfidence ?? env.VOICE_STT_MIN_CONFIDENCE;
    this.usageLimits = options.usageLimits ?? null;
    this.escalation = options.escalation ?? createDefaultEscalation(repository);
  }

  async handleInboundMessage(input: WhatsAppAutoReplyInput): Promise<WhatsAppAutoReplyResult> {
    const [config, conversation] = await Promise.all([
      this.repository.getTenantMessagingConfig(input.tenantId),
      this.repository.getConversationReplyState({
        tenantId: input.tenantId,
        conversationId: input.conversationId,
      }),
    ]);

    if (conversation.status === 'spam') {
      return this.recordWithoutReply(input, pausedClassification, { skippedReason: 'ai_paused' });
    }

    const guardrail = evaluateAutoReplyGuardrail(input, {
      voiceTranscriptMinConfidence: this.voiceTranscriptMinConfidence,
    });
    const silencedBy = isAiPaused(conversation)
      ? 'ai_paused'
      : await this.reasonToStaySilent(input, config);
    const situation: ReplySituation = {
      config,
      conversation,
      guardrail,
      // An emergency gets its notice even when the plan has run out.
      blockedBy: silencedBy ?? (guardrail ? null : await this.planLimit(input)),
    };
    const result = await this.analyzeAndReply(input, situation);
    await this.escalateIfNeeded(input, situation, result);

    return result;
  }

  /**
   * An error here reaches the provider, which sends the message again. That is
   * safe, because no step writes to the customer twice, and it is better than an
   * emergency that nobody was told about. A failed email or notice is not an
   * error: the conversation is already marked in the inbox.
   */
  private async escalateIfNeeded(
    input: WhatsAppAutoReplyInput,
    { config, conversation, guardrail, blockedBy }: ReplySituation,
    result: WhatsAppAutoReplyResult,
  ): Promise<void> {
    const needsPerson =
      result.classification.intent === 'human_handoff' || Boolean(result.handoffReason);

    if (!this.escalation || !needsPerson) {
      return;
    }

    const mustIntroduceItself =
      config.aiDisclosureEnabled && needsDisclosure(conversation, input.occurredAt);

    await this.escalation.escalate({
      tenantId: input.tenantId,
      conversationId: input.conversationId,
      customerIdentifier: input.customerIdentifier,
      inboundExternalId: input.inboundExternalId,
      messageText: input.text,
      occurredAt: input.occurredAt,
      reason: toEscalationReason(guardrail, result),
      aiReplied: result.queued,
      // Staff hear about an emergency in any case. The customer gets no automatic
      // message when the business, or the customer, turned them off.
      mayWriteToCustomer: blockedBy === null || blockedBy === 'usage_limit_reached',
      locale: config.defaultLocale,
      introduceAs: mustIntroduceItself ? config.assistantName : null,
      ...(result.handoffReason ? { detail: result.handoffReason } : {}),
    });
  }

  private async analyzeAndReply(
    input: WhatsAppAutoReplyInput,
    { config, conversation, guardrail, blockedBy }: ReplySituation,
  ): Promise<WhatsAppAutoReplyResult> {
    if (guardrail) {
      return this.recordWithoutReply(input, guardrailToClassification(guardrail), {
        skippedReason: 'guardrail',
        guardrail,
      });
    }

    // A person is handling the thread: no answer, and no tokens spent either.
    if (blockedBy === 'ai_paused') {
      return this.recordWithoutReply(input, pausedClassification, { skippedReason: blockedBy });
    }

    // Checked before the booking flow runs: it must not book an appointment
    // that the customer will never hear about.
    if (blockedBy) {
      const classification = await this.replyOrchestrator.classify({
        text: input.text,
        locale: config.defaultLocale,
      });

      return this.recordWithoutReply(input, classification, { skippedReason: blockedBy });
    }

    const replyPlan = await this.replyOrchestrator.createReply(
      {
        tenantId: input.tenantId,
        conversationId: input.conversationId,
        text: input.text,
        assistantName: config.assistantName,
        aiDisclosureEnabled:
          config.aiDisclosureEnabled && needsDisclosure(conversation, input.occurredAt),
        locale: config.defaultLocale,
      },
      (classification) => this.bookingReply(input, config, conversation, classification),
    );
    await this.recordAnalysis(input, replyPlan.classification, null, replyPlan.metadata);

    return this.queueReply(input, replyPlan);
  }

  /** Automatic messages are off, for this business or for this customer. */
  private async reasonToStaySilent(
    input: WhatsAppAutoReplyInput,
    config: TenantMessagingConfig,
  ): Promise<WhatsAppAutoReplyResult['skippedReason']> {
    if (!this.autoReplyEnabled) {
      return 'global_gate_disabled';
    }

    if (!config.autoReplyEnabled) {
      return 'tenant_gate_disabled';
    }

    const optedOut = await this.repository.isCustomerOptedOut({
      tenantId: input.tenantId,
      channel: 'whatsapp',
      customerIdentifier: input.customerIdentifier,
    });

    return optedOut ? 'opted_out' : null;
  }

  private async planLimit(
    input: WhatsAppAutoReplyInput,
  ): Promise<WhatsAppAutoReplyResult['skippedReason']> {
    const usage = await this.usageLimits?.checkAutoReplyAllowed({
      tenantId: input.tenantId,
      requireVoiceQuota: input.source === 'voice_transcript',
      now: input.occurredAt,
    });

    return usage && !usage.allowed ? 'usage_limit_reached' : null;
  }

  private async bookingReply(
    input: WhatsAppAutoReplyInput,
    config: TenantMessagingConfig,
    conversation: ConversationReplyState,
    classification: IntentClassification,
  ): Promise<DirectReply | null> {
    const reply = await this.bookingBridge?.createBookingReply({
      tenantId: input.tenantId,
      conversationId: input.conversationId,
      messageId: input.inboundMessageId,
      customerIdentifier: input.customerIdentifier,
      customerName: conversation.customerName,
      text: input.text,
      locale: config.defaultLocale,
      intent: classification.intent,
      occurredAt: input.occurredAt,
    });

    return reply?.handled && reply.replyText ? { ...reply, replyText: reply.replyText } : null;
  }

  private async queueReply(
    input: WhatsAppAutoReplyInput,
    replyPlan: ReplyPlan,
  ): Promise<WhatsAppAutoReplyResult> {
    const { classification, replyText } = replyPlan;
    const outcome = {
      analyzed: true,
      classification,
      handoffReason: replyPlan.handoffReason ?? null,
    };

    if (!replyPlan.shouldReply || !replyText) {
      return { ...outcome, queued: false, skippedReason: 'no_reply_plan' };
    }

    const metadata = {
      source: 'ai_auto_reply',
      inboundSource: input.source,
      intent: classification,
      inboundMessageId: input.inboundMessageId,
      inboundExternalId: input.inboundExternalId,
      ...(replyPlan.metadata ?? {}),
    };
    const outbound = await this.repository.insertOutboundMessage({
      tenantId: input.tenantId,
      conversationId: input.conversationId,
      externalId: `auto-reply:${input.inboundExternalId}`,
      content: replyText,
      createdAt: new Date(),
      metadata,
    });

    if (outbound.created) {
      await this.repository.incrementUsage({
        tenantId: input.tenantId,
        metricMonth: toMetricMonth(input.occurredAt),
        messagesDelta: 1,
        aiCostCentsDelta: 0,
      });
    }

    // One message never gets two jobs, so this also completes an attempt that
    // stopped halfway. It sends the text that was saved, not the new one.
    await this.repository.enqueueOutboundMessage({
      tenantId: input.tenantId,
      messageId: outbound.messageId,
      recipientIdentifier: input.customerIdentifier,
      payload: {
        type: 'text',
        text: { body: outbound.content, previewUrl: false },
        metadata,
      },
    });

    return { ...outcome, queued: true, skippedReason: null };
  }

  private async recordWithoutReply(
    input: WhatsAppAutoReplyInput,
    classification: IntentClassification,
    outcome: {
      skippedReason: WhatsAppAutoReplyResult['skippedReason'];
      guardrail?: AutoReplyGuardrail;
    },
  ): Promise<WhatsAppAutoReplyResult> {
    await this.recordAnalysis(input, classification, outcome.guardrail ?? null, undefined);

    return {
      analyzed: true,
      queued: false,
      skippedReason: outcome.skippedReason,
      classification,
    };
  }

  private async recordAnalysis(
    input: WhatsAppAutoReplyInput,
    classification: IntentClassification,
    guardrail: AutoReplyGuardrail | null,
    replyMetadata: Record<string, unknown> | undefined,
  ): Promise<void> {
    const usage = collectAiUsage(classification, replyMetadata);

    await this.repository.updateInboundMessageAnalysis({
      tenantId: input.tenantId,
      messageId: input.inboundMessageId,
      intent: classification.intent,
      confidence: classification.confidence,
      tokensUsed: usage.totalTokens,
      costCents: usage.costCents,
      metadata: buildAnalysisMetadata(input, classification, guardrail, replyMetadata),
    });

    if (usage.costCents > 0) {
      await this.repository.incrementUsage({
        tenantId: input.tenantId,
        metricMonth: toMetricMonth(input.occurredAt),
        messagesDelta: 0,
        aiCostCentsDelta: usage.costCents,
      });
    }
  }
}

function evaluateAutoReplyGuardrail(
  input: WhatsAppAutoReplyInput,
  options: {
    voiceTranscriptMinConfidence: number;
  },
): AutoReplyGuardrail | null {
  const text = input.text.trim();

  if (input.source === 'voice_transcript' && text.length === 0) {
    return {
      code: 'empty_voice_transcript',
      intent: 'human_handoff',
      confidence: 0.99,
      reason: 'ElevenLabs returned an empty transcript for a WhatsApp voice note.',
    };
  }

  if (
    input.source === 'voice_transcript' &&
    typeof input.transcriptLanguageProbability === 'number' &&
    input.transcriptLanguageProbability < options.voiceTranscriptMinConfidence
  ) {
    return {
      code: 'low_voice_transcript_confidence',
      intent: 'human_handoff',
      confidence: 0.98,
      reason: 'Voice transcript confidence is below the tenant-safe threshold.',
    };
  }

  if (containsSensitiveSignal(text)) {
    return {
      code: 'sensitive_handoff',
      intent: 'human_handoff',
      confidence: 0.97,
      reason: 'Message contains emergency, medical severity, legal, or safety-sensitive signals.',
    };
  }

  return null;
}

/**
 * Turns the handoff on without touching the workers: the WhatsApp repository can
 * already write to the customer. Without Supabase credentials (tests, build) it
 * stays null, like the AI context provider.
 */
function createDefaultEscalation(
  repository: WhatsAppAutoReplyRepository,
): ConversationEscalator | null {
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }

  return createEscalationService({ customerNotifier: repository });
}

/**
 * Without a safety signal, `human_handoff` comes from the classifier: the
 * customer asked for a person.
 */
function toEscalationReason(
  guardrail: AutoReplyGuardrail | null,
  result: WhatsAppAutoReplyResult,
): EscalationReason {
  if (guardrail) {
    return guardrail.code;
  }

  return result.classification.intent === 'human_handoff'
    ? 'human_handoff_intent'
    : 'ai_requested_handoff';
}

function guardrailToClassification(guardrail: AutoReplyGuardrail): IntentClassification {
  return {
    intent: guardrail.intent,
    confidence: guardrail.confidence,
    matchedSignals: [guardrail.code],
  };
}

function buildAnalysisMetadata(
  input: WhatsAppAutoReplyInput,
  classification: IntentClassification,
  guardrail: AutoReplyGuardrail | null,
  replyMetadata: Record<string, unknown> | undefined,
): Record<string, unknown> {
  return {
    ...(input.existingMetadata ?? {}),
    provider: input.provider,
    whatsappMessageId: input.whatsappMessageId,
    phoneNumberId: input.phoneNumberId,
    displayPhoneNumber: input.displayPhoneNumber,
    intent: classification,
    ...(replyMetadata ?? {}),
    autoReply: {
      source: input.source,
      guardrail: guardrail
        ? {
            code: guardrail.code,
            reason: guardrail.reason,
          }
        : null,
      transcript:
        input.source === 'voice_transcript'
          ? {
              language: input.transcriptLanguage ?? null,
              languageProbability: input.transcriptLanguageProbability ?? null,
            }
          : null,
    },
  };
}

function collectAiUsage(
  classification: IntentClassification,
  replyMetadata: Record<string, unknown> | undefined,
): {
  totalTokens: number | null;
  costCents: number;
} {
  const usages = [classification.aiUsage, aiUsageFromMetadata(replyMetadata?.aiEngine)];

  return {
    totalTokens: sumAiUsageTokens(usages),
    costCents: sumAiUsageCostCents(usages),
  };
}

function aiUsageFromMetadata(value: unknown): AiUsageMetadata | null {
  if (!isRecord(value) || value.provider !== 'anthropic') {
    return null;
  }

  const costCents = numberFromRecord(value, 'costCents');
  const inputTokens = nullableNumberFromRecord(value, 'inputTokens');
  const outputTokens = nullableNumberFromRecord(value, 'outputTokens');
  const totalTokens =
    nullableNumberFromRecord(value, 'totalTokens') ??
    (inputTokens === null && outputTokens === null
      ? null
      : (inputTokens ?? 0) + (outputTokens ?? 0));

  return {
    provider: 'anthropic',
    feature: value.feature === 'domain_reply' ? 'domain_reply' : 'intent_classifier',
    model: typeof value.model === 'string' && value.model.trim() ? value.model : 'unknown',
    inputTokens,
    outputTokens,
    totalTokens,
    costCents: costCents ?? 0,
    estimated: value.estimated !== false,
    pricingSource:
      value.pricingSource === 'model_family_estimate' ? 'model_family_estimate' : 'unknown_model',
    stopReason: typeof value.stopReason === 'string' ? value.stopReason : null,
  };
}

const DISCLOSURE_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * The AI introduces itself once per 24 hours, the length of a WhatsApp service
 * window, and not in front of every message.
 */
function needsDisclosure(conversation: ConversationReplyState, now: Date): boolean {
  return (
    conversation.lastAiReplyAt === null ||
    now.getTime() - conversation.lastAiReplyAt.getTime() > DISCLOSURE_WINDOW_MS
  );
}

function isAiPaused(conversation: ConversationReplyState): boolean {
  return (
    !conversation.aiEnabled || conversation.status === 'escalated' || conversation.status === 'spam'
  );
}

function toMetricMonth(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');

  return `${year}-${month}-01`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function numberFromRecord(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];

  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function nullableNumberFromRecord(record: Record<string, unknown>, key: string): number | null {
  const value = numberFromRecord(record, key);

  return value === null ? null : Math.max(0, Math.floor(value));
}
