import Link from 'next/link';

import type { DisplayFormatter } from '@/lib/i18n/format';
import { formatPhoneNumber } from '@/lib/i18n/format';
import type { ConversationSummary } from '@/server/conversations/inbox';

import { conversationState, customerLabel, describePreview } from './conversation-labels';

interface PeopleListProps {
  readonly conversations: readonly ConversationSummary[];
  readonly assistantName: string;
  readonly format: DisplayFormatter;
  readonly now: number;
  /** Off where every row is in the same state. */
  readonly showState?: boolean;
}

export function PeopleList({
  conversations,
  assistantName,
  format,
  now,
  showState = true,
}: PeopleListProps) {
  return (
    <ul className="people">
      {conversations.map((conversation) => {
        const shown =
          (conversation.status === 'escalated' ? conversation.latestCustomerMessage : null) ??
          conversation.latestMessage;
        const preview = shown ? describePreview(shown, assistantName) : null;
        const state = conversationState(conversation);
        const latestAt = conversation.latestMessage?.createdAt ?? conversation.lastMessageAt;

        return (
          <li key={conversation.id}>
            <Link href={`/conversations/${conversation.id}`} className="person">
              <span>
                <span className="person-name">{customerLabel(conversation)}</span>
                {conversation.customerName ? (
                  <span className="person-detail" style={{ display: 'block' }}>
                    {formatPhoneNumber(conversation.customerIdentifier)}
                  </span>
                ) : null}
              </span>
              <span className="person-text">
                {preview?.author ? <b>{preview.author}: </b> : null}
                {preview?.text ?? 'No messages saved yet'}
              </span>
              <span className="person-end">
                <time dateTime={latestAt}>{format.ago(latestAt, now)}</time>
                {showState ? <span className={state.className}>{state.text}</span> : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
