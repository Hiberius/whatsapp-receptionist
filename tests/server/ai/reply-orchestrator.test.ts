// The orchestrator with fakes and no network: fixed rules, the reply written by
// the model, what happens when something fails, and the AI disclosure.

import { describe, expect, it, vi } from 'vitest';

import { ReplyOrchestrator, type ReplyOrchestratorInput } from '@/server/ai/reply-orchestrator';
import type { IntentClassification, IntentClassifier } from '@/server/ai/intent-router';
import type { DomainReplyGenerator } from '@/server/ai/domain-reply';
import {
  emptyAiRuntimeContext,
  type AiContextProvider,
  type AiRuntimeContext,
} from '@/server/ai/context';

// The class has private fields these tests do not need.
function fakeContextProvider(load: AiContextProvider['load']): AiContextProvider {
  // eslint-disable-next-line no-restricted-syntax -- Test fixture, runtime validation not required
  return { load } as unknown as AiContextProvider;
}

const baseInput: ReplyOrchestratorInput = {
  text: 'Vorrei prenotare domani',
  assistantName: 'Ava',
  aiDisclosureEnabled: true,
  locale: 'it-IT',
};

function fakeClassifier(intent: IntentClassification['intent']): IntentClassifier {
  return {
    classify: vi.fn(async () => ({
      intent,
      confidence: 0.9,
      matchedSignals: ['signal'],
    })),
  };
}

describe('ReplyOrchestrator.createReply (rule-based fallback)', () => {
  it('happy path: returns booking reply with AI disclosure prefix', async () => {
    // Arrange
    const classifier = fakeClassifier('booking_request');
    const orchestrator = new ReplyOrchestrator(classifier);

    // Act
    const plan = await orchestrator.createReply(baseInput);

    // Assert: classified, answered, with the disclosure
    expect(plan.shouldReply).toBe(true);
    expect(plan.classification.intent).toBe('booking_request');
    expect(plan.replyText).toContain('sono Ava');
    expect(plan.replyText).toContain('prenotare');
    expect(plan.metadata).toMatchObject({
      aiEngine: { provider: 'rule_based' },
      aiContext: null,
    });
  });

  it('omits disclosure prefix when aiDisclosureEnabled=false', async () => {
    // Arrange
    const classifier = fakeClassifier('pricing_question');
    const orchestrator = new ReplyOrchestrator(classifier);

    // Act
    const plan = await orchestrator.createReply({ ...baseInput, aiDisclosureEnabled: false });

    // Assert: no disclosure in front
    expect(plan.replyText).not.toContain('sono Ava');
    expect(plan.replyText).toBeTruthy();
    expect(plan.shouldReply).toBe(true);
  });

  it('passes locale through to the classifier when provided', async () => {
    // Arrange
    const classifier = fakeClassifier('other');
    const orchestrator = new ReplyOrchestrator(classifier);

    // Act
    await orchestrator.createReply({ ...baseInput, locale: 'en-US' });

    // Assert
    expect(classifier.classify).toHaveBeenCalledWith(
      expect.objectContaining({ text: baseInput.text, locale: 'en-US' }),
    );
  });

  it('does not pass locale when undefined (avoids exactOptionalPropertyTypes mismatch)', async () => {
    // Arrange
    const classifier = fakeClassifier('other');
    const orchestrator = new ReplyOrchestrator(classifier);
    const inputNoLocale: ReplyOrchestratorInput = {
      text: 'ciao',
      assistantName: 'Ava',
      aiDisclosureEnabled: false,
    };

    // Act
    await orchestrator.createReply(inputNoLocale);

    // `locale` must not be there at all.
    expect(classifier.classify).toHaveBeenCalledTimes(1);
    const call = (classifier.classify as ReturnType<typeof vi.fn>).mock.calls[0]?.[0];
    expect(call).toEqual({ text: 'ciao' });
  });
});

describe('ReplyOrchestrator.createReply (domain reply generator)', () => {
  it('uses domain reply generator output when available', async () => {
    // Arrange
    const classifier = fakeClassifier('booking_request');
    const generator: DomainReplyGenerator = {
      generate: vi.fn(async () => ({
        shouldReply: true,
        replyText: 'Ti propongo martedi alle 10.',
        metadata: { aiEngine: { provider: 'anthropic' } },
      })),
    };
    const orchestrator = new ReplyOrchestrator(classifier, generator);

    // Act
    const plan = await orchestrator.createReply(baseInput);

    // The text of the generator, after the disclosure.
    expect(plan.replyText).toContain('sono Ava');
    expect(plan.replyText).toContain('martedi');
    expect(plan.metadata).toEqual({ aiEngine: { provider: 'anthropic' } });
    expect(generator.generate).toHaveBeenCalledTimes(1);
  });

  it('falls back to rule-based body when domain generator throws', async () => {
    // Arrange
    const classifier = fakeClassifier('cancellation_request');
    const generator: DomainReplyGenerator = {
      generate: vi.fn(async () => {
        throw new Error('boom');
      }),
    };
    const orchestrator = new ReplyOrchestrator(classifier, generator);

    // Act
    const plan = await orchestrator.createReply(baseInput);

    // The fixed reply, marked as a fallback.
    expect(plan.shouldReply).toBe(true);
    expect(plan.replyText).toContain('annullare');
    expect(plan.metadata).toEqual({
      aiEngine: { provider: 'rule_based', fallbackReason: 'domain_reply_failed' },
      aiContext: null,
    });
  });

  it('handles generator returning replyText=null without disclosure injection', async () => {
    // Arrange
    const classifier = fakeClassifier('other');
    const generator: DomainReplyGenerator = {
      generate: vi.fn(async () => ({
        shouldReply: false,
        replyText: null,
        metadata: { reason: 'low_confidence' },
      })),
    };
    const orchestrator = new ReplyOrchestrator(classifier, generator);

    // Act
    const plan = await orchestrator.createReply(baseInput);

    // Assert: no disclosure without a reply
    expect(plan.replyText).toBeNull();
    expect(plan.shouldReply).toBe(false);
  });
});

describe('ReplyOrchestrator.createReply (context provider)', () => {
  it('passes loaded context to domain generator and surfaces context metadata', async () => {
    // Arrange
    const fakeContext: AiRuntimeContext = {
      conversationMessages: [],
      activePrompt: null,
      knowledgeBase: [],
      metadata: {
        loaded: true,
        promptKey: 'domain_reply',
        messageCount: 0,
        knowledgeBaseCount: 0,
        knowledgeBaseIds: [],
        activePromptId: null,
        activePromptVersion: null,
      },
    };
    const provider = fakeContextProvider(vi.fn(async () => fakeContext));
    const generator: DomainReplyGenerator = {
      generate: vi.fn(async () => ({
        shouldReply: true,
        replyText: 'reply',
      })),
    };
    const classifier = fakeClassifier('booking_request');
    const orchestrator = new ReplyOrchestrator(classifier, generator, provider);

    // Act
    await orchestrator.createReply({
      ...baseInput,
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
    });

    // Assert: the context was asked for with these fields
    expect(provider.load).toHaveBeenCalledWith({
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
      query: baseInput.text,
    });
    // The generator receives it.
    const generateCall = (generator.generate as ReturnType<typeof vi.fn>).mock.calls[0]?.[0];
    expect(generateCall).toMatchObject({ context: fakeContext });
  });

  it('skips context loading when tenantId or conversationId is missing', async () => {
    // Without a conversation there is no context to load.
    const provider = fakeContextProvider(vi.fn());
    const generator: DomainReplyGenerator = {
      generate: vi.fn(async () => ({ shouldReply: true, replyText: 'r' })),
    };
    const classifier = fakeClassifier('other');
    const orchestrator = new ReplyOrchestrator(classifier, generator, provider);

    // Act
    await orchestrator.createReply({ ...baseInput, tenantId: 'tenant_1' });

    // Assert
    expect(provider.load).not.toHaveBeenCalled();
  });

  it('returns fallback context with reason when context provider throws', async () => {
    // Arrange
    const provider = fakeContextProvider(
      vi.fn(async () => {
        throw new Error('rag down');
      }),
    );
    const classifier = fakeClassifier('opening_hours_question');
    const orchestrator = new ReplyOrchestrator(classifier, null, provider);

    // Act
    const plan = await orchestrator.createReply({
      ...baseInput,
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
    });

    // Assert: the fixed reply leaves, and the metadata says why
    expect(plan.shouldReply).toBe(true);
    expect(plan.replyText).toContain('orari');
    const metadata = plan.metadata as { aiContext: { fallbackReason: string } };
    expect(metadata.aiContext.fallbackReason).toBe('context_load_failed');
  });
});

describe('ReplyOrchestrator.createReply (prices)', () => {
  const context: AiRuntimeContext = {
    ...emptyAiRuntimeContext({ fallbackReason: 'test' }),
    business: {
      name: 'Harbor Dental',
      address: null,
      timezone: 'America/New_York',
      now: 'Monday, April 27, 2026 at 9:00 AM',
      services: [{ name: 'Cleaning', durationMinutes: 45, price: '$80.00' }],
      openingHours: [],
    },
  };
  const usage = { provider: 'anthropic', feature: 'domain_reply', totalTokens: 900, costCents: 1 };

  async function answerWith(replyText: string) {
    const generator: DomainReplyGenerator = {
      generate: async () => ({
        shouldReply: true,
        replyText,
        handoffReason: 'Wants a quote for a crown',
        metadata: { aiEngine: usage },
      }),
    };
    const orchestrator = new ReplyOrchestrator(
      fakeClassifier('other'),
      generator,
      fakeContextProvider(async () => context),
    );

    return orchestrator.createReply({
      text: 'And how much for a crown?',
      assistantName: 'Ava',
      aiDisclosureEnabled: false,
      tenantId: 'tenant_1',
      conversationId: 'conversation_1',
    });
  }

  it('sends an answer whose prices are in the settings', async () => {
    const plan = await answerWith('A cleaning is $80. For a crown I will ask the dentist.');

    expect(plan.replyText).toBe('A cleaning is $80. For a crown I will ask the dentist.');
  });

  it('throws away an answer with a price nobody set, and sends the real ones', async () => {
    const plan = await answerWith('A crown is usually around $900.');

    expect(plan.replyText).not.toContain('900');
    expect(plan.replyText).toContain('$80.00');
    // The call was made and paid for, and it asked for a person.
    expect(plan).toMatchObject({
      handoffReason: 'Wants a quote for a crown',
      metadata: { aiEngine: usage, discardedReply: 'price_not_in_settings' },
    });
  });
});
