import { z } from 'zod';

import { supportedLanguages } from '@/lib/i18n/language';
import type { ConversationBookingState } from '@/server/ai/booking-flow/state';
import type { AnsweredMessage } from '@/server/ai/booking-flow/types';

/** Enough for a customer who keeps writing while an old message is sent again. */
const REMEMBERED_ANSWERS = 5;

/**
 * What one message changes in the conversation. It is written once, at the end
 * and together with the answer: a message that arrives twice finds its answer,
 * or finds everything as it was before.
 */
export class TurnMemory {
  private change: { state: ConversationBookingState | null } | null = null;

  set(state: ConversationBookingState | null): void {
    this.change = { state };
  }

  /** `null` when this message left the conversation as it was. */
  get changed(): { state: ConversationBookingState | null } | null {
    return this.change;
  }
}

const answeredMessagesSchema = z.array(
  z.object({
    messageId: z.string(),
    reply: z.object({
      handled: z.boolean(),
      replyText: z.string().nullable(),
      language: z.enum(supportedLanguages),
      handoffReason: z.string().exactOptional(),
      metadata: z.record(z.string(), z.unknown()),
    }),
  }),
);

/** Anything we cannot read counts as no answers: the message is handled as new. */
export function parseAnsweredMessages(value: unknown): AnsweredMessage[] {
  const parsed = answeredMessagesSchema.safeParse(value);

  return parsed.success ? parsed.data : [];
}

export function withAnswer(
  earlier: readonly AnsweredMessage[],
  answered: AnsweredMessage,
): AnsweredMessage[] {
  return [...earlier, answered].slice(-REMEMBERED_ANSWERS);
}
