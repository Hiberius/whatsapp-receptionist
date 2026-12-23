import { env } from '@/lib/env';
import { detectLanguage, languageFromLocale, type SupportedLanguage } from '@/lib/i18n/language';
import { logger } from '@/lib/logging/logger';
import { createAnthropicClientForModel } from '@/server/ai/anthropic-adapter';
import {
  createAiContextProvider,
  emptyAiRuntimeContext,
  type AiContextProvider,
  type AiRuntimeContext,
} from '@/server/ai/context';
import {
  LlmDomainReplyGenerator,
  type DomainReplyGenerator,
  type DomainReplyResult,
} from '@/server/ai/domain-reply';
import {
  RuleBasedIntentClassifier,
  type IntentClassification,
  type IntentClassifier,
} from '@/server/ai/intent-router';
import { FallbackIntentClassifier, LlmIntentClassifier } from '@/server/ai/llm-intent-classifier';
import { answerFromBusinessFacts } from '@/server/ai/business-answers';
import { mentionsUnknownPrice } from '@/server/ai/price-check';
import { fallbackReplyFor, withDisclosure } from '@/server/messages';

export type ReplyOrchestratorInput = {
  tenantId?: string;
  conversationId?: string;
  text: string;
  assistantName: string;
  aiDisclosureEnabled: boolean;
  locale?: string;
};

export type ReplyPlan = {
  shouldReply: boolean;
  replyText: string | null;
  classification: IntentClassification;
  /** Set when the model asked for a person, whatever the intent was. */
  handoffReason?: string | null;
  metadata?: Record<string, unknown>;
};

/** An answer that needs no model, such as a step of the booking flow. */
export type DirectReply = {
  replyText: string;
  language: SupportedLanguage;
  handoffReason?: string;
  metadata: Record<string, unknown>;
};

/** Returns `null` to let the model answer. */
export type DirectReplyProvider = (
  classification: IntentClassification,
) => Promise<DirectReply | null>;

export class ReplyOrchestrator {
  constructor(
    private readonly classifier: IntentClassifier = new RuleBasedIntentClassifier(),
    private readonly domainReplyGenerator: DomainReplyGenerator | null = null,
    private readonly contextProvider: AiContextProvider | null = null,
  ) {}

  /** Intent only: for messages we file without answering. */
  async classify(input: { text: string; locale?: string }): Promise<IntentClassification> {
    return this.classifier.classify({
      text: input.text,
      ...(input.locale !== undefined ? { locale: input.locale } : {}),
    });
  }

  async createReply(
    input: ReplyOrchestratorInput,
    provideDirectReply: DirectReplyProvider = async () => null,
  ): Promise<ReplyPlan> {
    const language = detectLanguage(input.text) ?? languageFromLocale(input.locale);
    const classification = await this.classify(input);
    const direct = await provideDirectReply(classification);

    if (direct) {
      return {
        shouldReply: true,
        replyText: withDisclosure(direct.replyText, {
          assistantName: input.assistantName,
          enabled: input.aiDisclosureEnabled,
          language: direct.language,
        }),
        classification,
        handoffReason: direct.handoffReason ?? null,
        metadata: { aiEngine: { provider: 'booking_flow' }, ...direct.metadata },
      };
    }

    const context = await this.loadContextSafely(input);
    const reply =
      (await this.generateReply(input, classification, context)) ??
      ruleBasedReply(input, classification, language, context);

    return {
      ...reply,
      replyText: reply.replyText
        ? withDisclosure(reply.replyText, {
            assistantName: input.assistantName,
            enabled: input.aiDisclosureEnabled,
            language,
          })
        : null,
      classification,
    };
  }

  /** Returns `null` when there is no model to ask. */
  private async generateReply(
    input: ReplyOrchestratorInput,
    classification: IntentClassification,
    context: AiRuntimeContext | null,
  ): Promise<DomainReplyResult | null> {
    if (!this.domainReplyGenerator) {
      return null;
    }

    try {
      const reply = await this.domainReplyGenerator.generate({
        text: input.text,
        assistantName: input.assistantName,
        ...(input.locale !== undefined ? { locale: input.locale } : {}),
        classification,
        ...(context !== null ? { context } : {}),
      });

      return withKnownPrices(reply, input, classification, context);
    } catch (error) {
      logger.error(
        { err: error, tenantId: input.tenantId, conversationId: input.conversationId },
        'AI reply failed, sending the rule-based one',
      );
      const language = detectLanguage(input.text) ?? languageFromLocale(input.locale);

      return ruleBasedReply(input, classification, language, context, 'domain_reply_failed');
    }
  }

  private async loadContextSafely(input: ReplyOrchestratorInput): Promise<AiRuntimeContext | null> {
    if (!this.contextProvider || !input.tenantId || !input.conversationId) {
      return null;
    }

    try {
      return await this.contextProvider.load({
        tenantId: input.tenantId,
        conversationId: input.conversationId,
        query: input.text,
      });
    } catch (error) {
      logger.error(
        { err: error, tenantId: input.tenantId, conversationId: input.conversationId },
        'AI context could not be loaded, replying without it',
      );

      return emptyAiRuntimeContext({ fallbackReason: 'context_load_failed' });
    }
  }
}

export function createReplyOrchestrator(): ReplyOrchestrator {
  const fastClient = createAnthropicClientForModel(env.ANTHROPIC_MODEL_FAST);
  const primaryClient = createAnthropicClientForModel(env.ANTHROPIC_MODEL_PRIMARY);

  return new ReplyOrchestrator(
    fastClient
      ? new FallbackIntentClassifier(new LlmIntentClassifier(fastClient))
      : new RuleBasedIntentClassifier(),
    primaryClient ? new LlmDomainReplyGenerator(primaryClient) : null,
    env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
      ? createAiContextProvider()
      : null,
  );
}

/**
 * A price that the business never set must not reach a customer: the answer is
 * thrown away, and the prices from the settings go out instead.
 */
function withKnownPrices(
  reply: DomainReplyResult,
  input: ReplyOrchestratorInput,
  classification: IntentClassification,
  context: AiRuntimeContext | null,
): DomainReplyResult {
  const known = [
    ...(context?.business?.services ?? []).map(({ price }) => price ?? ''),
    ...(context?.knowledgeBase ?? []).map(({ content }) => content),
    context?.activePrompt?.promptText ?? '',
  ];

  if (!reply.replyText || !mentionsUnknownPrice(reply.replyText, known)) {
    return reply;
  }

  logger.warn(
    { tenantId: input.tenantId, conversationId: input.conversationId },
    'AI reply discarded: it mentions a price that is not in the settings or notes',
  );
  const language = detectLanguage(input.text) ?? languageFromLocale(input.locale);
  const { replyText } = ruleBasedReply(
    input,
    { ...classification, intent: 'pricing_question' },
    language,
    context,
  );

  // The rest stays: the call has been paid for, and it may have asked for a person.
  return {
    ...reply,
    replyText,
    metadata: { ...reply.metadata, discardedReply: 'price_not_in_settings' },
  };
}

function ruleBasedReply(
  input: ReplyOrchestratorInput,
  classification: IntentClassification,
  language: SupportedLanguage,
  context: AiRuntimeContext | null,
  fallbackReason?: string,
): DomainReplyResult {
  const { intent } = classification;
  const fromSettings = context?.business
    ? answerFromBusinessFacts({
        intent,
        text: input.text,
        language,
        locale: input.locale,
        business: context.business,
      })
    : null;

  return {
    shouldReply: true,
    replyText: fromSettings ?? fallbackReplyFor(intent, language),
    metadata: {
      aiEngine: {
        provider: 'rule_based',
        ...(fallbackReason ? { fallbackReason } : {}),
      },
      aiContext: context?.metadata ?? null,
    },
  };
}
