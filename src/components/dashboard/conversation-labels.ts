import { formatPhoneNumber } from '@/lib/i18n/format';
import type {
  ConversationChannel,
  ConversationPreview,
  ConversationStatus,
  ConversationSummary,
} from '@/server/conversations/inbox';

export const CHANNEL_LABELS: Readonly<Record<ConversationChannel, string>> = {
  whatsapp: 'WhatsApp',
  instagram_dm: 'Instagram',
  web_chat: 'Web chat',
  sms: 'SMS',
};

export interface StateLabel {
  readonly text: string;
  readonly className: string;
}

/** What is happening with a conversation, in words the front desk uses. */
export function conversationState(input: {
  readonly status: ConversationStatus;
  readonly aiEnabled: boolean;
}): StateLabel {
  if (input.status === 'escalated') return { text: 'Needs a person', className: 'tag tag-call' };
  if (input.status === 'closed') return { text: 'Closed', className: 'tag' };
  if (input.status === 'spam') return { text: 'Spam', className: 'tag' };
  if (!input.aiEnabled) return { text: 'You are replying', className: 'tag tag-caution' };

  return { text: 'Assistant replying', className: 'tag tag-good' };
}

export function customerLabel(
  conversation: Pick<ConversationSummary, 'customerName' | 'customerIdentifier'>,
): string {
  return conversation.customerName ?? formatPhoneNumber(conversation.customerIdentifier);
}

const MEDIA_LABELS: Readonly<Record<string, string>> = {
  image: 'Photo',
  audio: 'Voice note',
  document: 'Document',
  location: 'Location',
};

/** The last message on one line. `author` is null when the customer wrote it. */
export function describePreview(
  preview: ConversationPreview,
  assistantName: string,
): { readonly author: string | null; readonly text: string } {
  const text =
    preview.content?.trim() ||
    preview.transcriptText?.trim() ||
    MEDIA_LABELS[preview.messageType] ||
    'Message without text';
  const author =
    preview.senderType === 'ai' ? assistantName : preview.senderType === 'human' ? 'You' : null;

  return { author, text: text.replace(/\s+/g, ' ') };
}
