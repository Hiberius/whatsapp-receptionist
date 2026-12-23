import { dayKey, type DisplayFormatter } from '@/lib/i18n/format';
import type { ConversationMessage } from '@/server/conversations/inbox';

interface MessageThreadProps {
  readonly messages: readonly ConversationMessage[];
  readonly assistantName: string;
  readonly format: DisplayFormatter;
  /** The customer was handed over and nobody has answered yet. */
  readonly isWaiting: boolean;
}

const DELIVERY: Readonly<Record<ConversationMessage['status'], string | null>> = {
  received: null,
  pending: 'Sending',
  sent: 'Sent',
  delivered: 'Delivered',
  read: 'Read',
  failed: 'Not delivered',
};

export function MessageThread({ messages, assistantName, format, isWaiting }: MessageThreadProps) {
  if (messages.length === 0) {
    return <p className="muted">No messages saved in this conversation.</p>;
  }

  return (
    <ol className="thread" aria-label="Messages">
      {messages.map((message, index) => {
        const previous = messages[index - 1];
        const next = messages[index + 1];
        const startsDay =
          !previous ||
          dayKey(previous.createdAt, format.timezone) !==
            dayKey(message.createdAt, format.timezone);
        const startsTurn = startsDay || previous.senderType !== message.senderType;
        const endsTurn = !next || next.senderType !== message.senderType;

        return (
          <MessageItem
            key={message.id}
            message={message}
            day={startsDay ? format.day(message.createdAt) : null}
            author={authorOf(message, assistantName)}
            time={format.time(message.createdAt)}
            startsTurn={startsTurn}
            endsTurn={endsTurn}
          />
        );
      })}
      {isWaiting ? <li className="handoff">Waiting for a person. Your reply goes here.</li> : null}
    </ol>
  );
}

function MessageItem({
  message,
  day,
  author,
  time,
  startsTurn,
  endsTurn,
}: {
  readonly message: ConversationMessage;
  readonly day: string | null;
  readonly author: string;
  readonly time: string;
  readonly startsTurn: boolean;
  readonly endsTurn: boolean;
}) {
  const body = readBody(message);
  const delivery = message.direction === 'outbound' ? DELIVERY[message.status] : null;
  const dayRow = day ? <li className="thread-day">{day}</li> : null;

  if (message.senderType === 'system') {
    return (
      <>
        {dayRow}
        <li className="message-note">{body.text}</li>
      </>
    );
  }

  return (
    <>
      {dayRow}
      <li className={`message message-${message.senderType}${startsTurn ? ' message-turn' : ''}`}>
        <div className="bubble">
          {body.kind ? <span className="muted small">{body.kind} </span> : null}
          {body.text}
          {message.mediaUrls.map((url, index) => (
            <a key={url} href={url} target="_blank" rel="noreferrer noopener">
              {' '}
              Open attachment {message.mediaUrls.length > 1 ? index + 1 : ''}
            </a>
          ))}
        </div>
        {endsTurn || message.status === 'failed' ? (
          <div className="message-meta">
            <span>{author}</span>
            <time dateTime={message.createdAt}>{time}</time>
            {delivery ? <span>{delivery}</span> : null}
          </div>
        ) : (
          <span className="sr-only">
            {author}, {time}
          </span>
        )}
      </li>
    </>
  );
}

function authorOf(message: ConversationMessage, assistantName: string): string {
  if (message.senderType === 'customer') return 'Customer';
  if (message.senderType === 'human') return 'You';

  return assistantName;
}

function readBody(message: ConversationMessage): { kind: string | null; text: string } {
  const content = message.content?.trim();
  const transcript = message.transcriptText?.trim();

  if (message.messageType === 'audio') {
    const seconds = Math.round(message.audioDurationSecs ?? 0);
    const kind = seconds > 0 ? `Voice note, ${seconds} s.` : 'Voice note.';

    return { kind, text: transcript || content || 'Not transcribed yet.' };
  }

  if (content || transcript) {
    return { kind: null, text: content || transcript || '' };
  }

  return { kind: null, text: `Sent a ${message.messageType}.` };
}
