import { describe, expect, it, vi } from 'vitest';

import { conversationReplyState } from '../../helpers/conversation-reply-state';

import {
  WhatsAppAutoReplyService,
  type WhatsAppAutoReplyRepository,
} from '@/server/whatsapp/auto-reply';
import { ReplyOrchestrator } from '@/server/ai/reply-orchestrator';
import type { IntentClassifier } from '@/server/ai/intent-router';
import type {
  ConversationReplyState,
  InsertOutboundMessageInput,
} from '@/server/whatsapp/repository';

const NOW = new Date('2026-12-22T21:04:00.000Z');
const HOUR = 60 * 60 * 1000;

function createChat(state: Partial<ConversationReplyState>) {
  const repository = {
    getConversationReplyState: vi.fn(async () => conversationReplyState(state)),
    getTenantMessagingConfig: vi.fn(async () => ({
      assistantName: 'Ava',
      aiDisclosureEnabled: true,
      autoReplyEnabled: true,
      defaultLocale: 'en-US',
    })),
    updateInboundMessageAnalysis: vi.fn(async () => undefined),
    isCustomerOptedOut: vi.fn(async () => false),
    insertOutboundMessage: vi.fn(async (message: InsertOutboundMessageInput) => ({
      messageId: 'reply_1',
      created: true,
      content: message.content,
    })),
    enqueueOutboundMessage: vi.fn(async () => ({ jobId: 'job_1', created: true })),
    incrementUsage: vi.fn(async () => undefined),
  } satisfies WhatsAppAutoReplyRepository;
  const classifier = {
    classify: vi.fn(async () => ({
      intent: 'opening_hours_question' as const,
      confidence: 0.9,
      matchedSignals: [],
    })),
  } satisfies IntentClassifier;
  const service = new WhatsAppAutoReplyService(repository, {
    autoReplyEnabled: true,
    replyOrchestrator: new ReplyOrchestrator(classifier),
  });

  return {
    repository,
    classifier,
    say: (text: string) =>
      service.handleInboundMessage({
        tenantId: 'tenant_1',
        conversationId: 'conversation_1',
        inboundMessageId: 'message_1',
        inboundExternalId: 'message:wamid.1',
        customerIdentifier: '12025550144',
        text,
        occurredAt: NOW,
        source: 'text',
        provider: 'whatsapp_360dialog',
        whatsappMessageId: 'wamid.1',
        phoneNumberId: 'phone_123',
        displayPhoneNumber: '12025550100',
      }),
    replies: () => repository.insertOutboundMessage.mock.calls.length,
    lastReply: () => repository.insertOutboundMessage.mock.lastCall?.[0].content ?? '',
  };
}

describe('when the assistant stays silent', () => {
  it.each([
    ['a person is needed', { status: 'escalated' as const }],
    ['a person is replying', { aiEnabled: false }],
    ['the conversation is spam', { status: 'spam' as const }],
  ])('does not answer while %s, and spends nothing on a model', async (_reason, state) => {
    const chat = createChat(state);

    const result = await chat.say('Are you open tomorrow?');

    expect(result).toMatchObject({ queued: false, skippedReason: 'ai_paused' });
    expect(chat.replies()).toBe(0);
    expect(chat.classifier.classify).not.toHaveBeenCalled();
  });

  it('answers again once the conversation is handed back', async () => {
    const chat = createChat({ status: 'active', aiEnabled: true });

    await expect(chat.say('Are you open tomorrow?')).resolves.toMatchObject({ queued: true });
  });
});

describe('when the assistant says that it is an AI', () => {
  it('says it in its first reply', async () => {
    const chat = createChat({ lastAiReplyAt: null });

    await chat.say('Are you open tomorrow?');

    expect(chat.lastReply()).toMatch(/^Hi, I'm Ava, the AI assistant here\./);
  });

  it('does not repeat it within a day', async () => {
    const chat = createChat({ lastAiReplyAt: new Date(NOW.getTime() - 23 * HOUR) });

    await chat.say('Are you open tomorrow?');

    expect(chat.replies()).toBe(1);
    expect(chat.lastReply()).not.toContain('Ava');
  });

  it('says it again after a day of silence', async () => {
    const chat = createChat({ lastAiReplyAt: new Date(NOW.getTime() - 25 * HOUR) });

    await chat.say('Are you open tomorrow?');

    expect(chat.lastReply()).toContain("I'm Ava, the AI assistant");
  });
});
