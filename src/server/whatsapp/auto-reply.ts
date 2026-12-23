import { env } from '@/lib/env';
import { logger } from '@/lib/logging/logger';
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
    | 'duplicate_outbound'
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

type AutoReplyGuardrail = {
  code: 'empty_voice_transcript' | 'low_voice_transcript_confidence' | 'sensitive_handoff';
  intent: IntentClassification['intent'];
  confidence: number;
  reason: string;
};

/** Sottoinsieme di Pino usato qui, iniettabile nei test. */
export interface AutoReplyLogger {
  error(obj: Record<string, unknown>, msg: string): void;
}

export class WhatsAppAutoReplyService implements WhatsAppAutoReplyHandler {
  private readonly autoReplyEnabled: boolean;
  private readonly replyOrchestrator: ReplyOrchestrator;
  private readonly bookingBridge: BookingBridgeService | null;
  private readonly voiceTranscriptMinConfidence: number;
  private readonly usageLimits: UsageLimitsService | null;
  private readonly escalation: ConversationEscalator | null;
  private readonly log: AutoReplyLogger;

  constructor(
    private readonly repository: WhatsAppAutoReplyRepository,
    options: {
      autoReplyEnabled?: boolean;
      replyOrchestrator?: ReplyOrchestrator;
      bookingBridge?: BookingBridgeService;
      voiceTranscriptMinConfidence?: number;
      usageLimits?: UsageLimitsService;
      escalation?: ConversationEscalator;
      log?: AutoReplyLogger;
    } = {},
  ) {
    this.autoReplyEnabled = options.autoReplyEnabled ?? env.AMBROGIO_AI_AUTOREPLY_ENABLED;
    this.replyOrchestrator = options.replyOrchestrator ?? createReplyOrchestrator();
    this.bookingBridge = options.bookingBridge ?? null;
    this.voiceTranscriptMinConfidence =
      options.voiceTranscriptMinConfidence ?? env.AMBROGIO_VOICE_STT_MIN_CONFIDENCE;
    this.usageLimits = options.usageLimits ?? null;
    this.escalation = options.escalation ?? createDefaultEscalation(repository);
    this.log = options.log ?? logger;
  }

  async handleInboundMessage(input: WhatsAppAutoReplyInput): Promise<WhatsAppAutoReplyResult> {
    const guardrail = evaluateAutoReplyGuardrail(input, {
      voiceTranscriptMinConfidence: this.voiceTranscriptMinConfidence,
    });
    const result = await this.analyzeAndReply(input, guardrail);
    await this.escalateIfNeeded(input, guardrail, result);

    return result;
  }

  /**
   * L'escalation non e' nel percorso critico del webhook: se fallisce, il
   * messaggio resta analizzato e l'eventuale risposta gia' accodata. Rilanciare
   * qui farebbe ritentare l'intero inbound per un errore di notifica.
   */
  private async escalateIfNeeded(
    input: WhatsAppAutoReplyInput,
    guardrail: AutoReplyGuardrail | null,
    result: WhatsAppAutoReplyResult,
  ): Promise<void> {
    const needsPerson =
      result.classification.intent === 'human_handoff' || Boolean(result.handoffReason);

    if (!this.escalation || !needsPerson) {
      return;
    }

    try {
      await this.escalation.escalate({
        tenantId: input.tenantId,
        conversationId: input.conversationId,
        customerIdentifier: input.customerIdentifier,
        inboundExternalId: input.inboundExternalId,
        messageText: input.text,
        occurredAt: input.occurredAt,
        reason: toEscalationReason(guardrail, result),
        aiReplied: result.queued,
        ...(result.handoffReason ? { detail: result.handoffReason } : {}),
      });
    } catch (error) {
      this.log.error(
        {
          err: error,
          tenantId: input.tenantId,
          conversationId: input.conversationId,
        },
        'Escalation failed for inbound WhatsApp message',
      );
    }
  }

  private async analyzeAndReply(
    input: WhatsAppAutoReplyInput,
    guardrail: AutoReplyGuardrail | null,
  ): Promise<WhatsAppAutoReplyResult> {
    if (guardrail) {
      return this.recordWithoutReply(input, guardrailToClassification(guardrail), {
        skippedReason: 'guardrail',
        guardrail,
      });
    }

    const [config, conversation] = await Promise.all([
      this.repository.getTenantMessagingConfig(input.tenantId),
      this.repository.getConversationReplyState({
        tenantId: input.tenantId,
        conversationId: input.conversationId,
      }),
    ]);

    // A person is handling the thread: no answer, and no tokens spent either.
    if (isAiPaused(conversation)) {
      return this.recordWithoutReply(
        input,
        { intent: 'other', confidence: 1, matchedSignals: ['ai_paused'] },
        { skippedReason: 'ai_paused' },
      );
    }

    // Checked before the booking flow runs: it must not book an appointment
    // that the customer will never hear about.
    const blockedBy = await this.reasonNotToReply(input, config);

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

  private async reasonNotToReply(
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

    if (optedOut) {
      return 'opted_out';
    }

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

    if (!outbound.created || !outbound.messageId) {
      return { ...outcome, queued: false, skippedReason: 'duplicate_outbound' };
    }

    await this.repository.incrementUsage({
      tenantId: input.tenantId,
      metricMonth: toMetricMonth(input.occurredAt),
      messagesDelta: 1,
      aiCostCentsDelta: 0,
    });
    await this.repository.enqueueOutboundMessage({
      tenantId: input.tenantId,
      messageId: outbound.messageId,
      recipientIdentifier: input.customerIdentifier,
      payload: {
        type: 'text',
        text: { body: replyText, previewUrl: false },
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
 * Attiva l'escalation senza dover toccare le factory dei worker: il repository
 * WhatsApp e' gia' il notificatore WhatsApp del cliente. Senza credenziali
 * Supabase (test, build) resta null, come per l'AI context provider.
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
 * Senza guardrail l'intent `human_handoff` arriva dal classificatore: e' il
 * cliente che ha chiesto esplicitamente una persona.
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
