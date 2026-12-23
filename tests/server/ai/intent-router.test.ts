import { describe, expect, it } from 'vitest';

import { ReplyOrchestrator } from '@/server/ai/reply-orchestrator';
import { RuleBasedIntentClassifier } from '@/server/ai/intent-router';
import type { DomainReplyGenerator, DomainReplyInput } from '@/server/ai/domain-reply';

describe('RuleBasedIntentClassifier', () => {
  it('classifies common Italian receptionist intents', async () => {
    const classifier = new RuleBasedIntentClassifier();

    await expect(
      classifier.classify({ text: 'Vorrei prenotare una visita domani' }),
    ).resolves.toMatchObject({
      intent: 'booking_request',
    });

    await expect(
      classifier.classify({ text: "Posso spostare l'appuntamento?" }),
    ).resolves.toMatchObject({
      intent: 'reschedule_request',
    });

    await expect(classifier.classify({ text: 'Annulla appuntamento' })).resolves.toMatchObject({
      intent: 'cancellation_request',
    });

    await expect(
      classifier.classify({ text: 'Quanto costa la prima consulenza?' }),
    ).resolves.toMatchObject({
      intent: 'pricing_question',
    });
  });
});

describe('asking for a person', () => {
  it.each([
    'can I talk to Sarah?',
    'is there anyone I can speak to?',
    "I'd like to speak with Dr. Moore please",
    'could you put me through to somebody?',
    'is anyone there?',
    'let me talk to a dentist',
    'I want to talk to someone',
    'posso parlare con qualcuno?',
    'vorrei parlare con un dentista',
    'mi passi il dottore?',
    "c'è qualcuno?",
    'mi richiamate per favore?',
    'voglio una persona vera',
  ])('hears it in "%s"', async (text) => {
    const { intent } = await new RuleBasedIntentClassifier().classify({ text });

    expect(intent).toBe('human_handoff');
  });

  it.each([
    'I need to talk to my wife first',
    'nice talking to you',
    'mi chiamo Luca e vorrei prenotare una visita domani',
    'Vorrei prenotare una visita per una persona domani',
    'devo parlarne con mia moglie',
  ])('does not hear it in "%s"', async (text) => {
    const { intent } = await new RuleBasedIntentClassifier().classify({ text });

    expect(intent).not.toBe('human_handoff');
  });
});

describe('ReplyOrchestrator', () => {
  it('adds AI disclosure when enabled by tenant policy', async () => {
    const orchestrator = new ReplyOrchestrator();

    const reply = await orchestrator.createReply({
      text: 'Vorrei fissare un appuntamento',
      assistantName: 'Ava',
      aiDisclosureEnabled: true,
      locale: 'it-IT',
    });

    expect(reply.shouldReply).toBe(true);
    expect(reply.classification.intent).toBe('booking_request');
    expect(reply.replyText).toContain('sono Ava');
  });

  it('uses a configured domain reply generator before falling back', async () => {
    const generator = new FakeDomainReplyGenerator(
      'Certo, posso aiutarti con informazioni e appuntamenti.',
    );
    const orchestrator = new ReplyOrchestrator(new RuleBasedIntentClassifier(), generator);

    const reply = await orchestrator.createReply({
      text: 'Ciao, vorrei qualche informazione',
      assistantName: 'Ava',
      aiDisclosureEnabled: true,
      locale: 'it-IT',
    });

    expect(generator.calls[0]).toMatchObject({
      text: 'Ciao, vorrei qualche informazione',
    });
    expect(reply.replyText).toContain('sono Ava');
    expect(reply.replyText).toContain('posso aiutarti');
    expect(reply.metadata).toMatchObject({
      aiEngine: {
        provider: 'fake',
      },
    });
  });
});

class FakeDomainReplyGenerator implements DomainReplyGenerator {
  readonly calls: DomainReplyInput[] = [];

  constructor(private readonly replyText: string) {}

  async generate(input: DomainReplyInput) {
    this.calls.push(input);

    return {
      shouldReply: true,
      replyText: this.replyText,
      metadata: {
        aiEngine: {
          provider: 'fake',
        },
      },
    };
  }
}
