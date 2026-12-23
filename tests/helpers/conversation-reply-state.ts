import type { ConversationReplyState } from '@/server/whatsapp/repository';

/** A conversation the AI is free to answer and has never answered before. */
export function conversationReplyState(
  overrides: Partial<ConversationReplyState> = {},
): ConversationReplyState {
  return {
    status: 'active',
    aiEnabled: true,
    customerName: null,
    lastAiReplyAt: null,
    ...overrides,
  };
}
