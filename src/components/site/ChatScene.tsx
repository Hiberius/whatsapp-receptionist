import type { CSSProperties } from 'react';

interface Line {
  readonly from: 'customer' | 'ai';
  readonly text: string;
}

/** Word for word what the engine answers: see `src/server/messages/en.ts`. */
const LINES: readonly Line[] = [
  { from: 'customer', text: 'Hi, how much is teeth whitening?' },
  {
    from: 'ai',
    text: "Hi, I'm Ava, the AI assistant here. Teeth whitening is $290 and takes 60 minutes. To book it, tell me the service and the day.",
  },
  { from: 'customer', text: 'ok can I book a whitening on Saturday?' },
  {
    from: 'ai',
    text: 'Here is what is free for Teeth whitening:\n\n1. Saturday, December 26 at 9:00 AM\n2. Saturday, December 26 at 10:00 AM\n3. Saturday, December 26 at 11:00 AM\n\nReply 1, 2 or 3 to confirm.',
  },
  { from: 'customer', text: '1' },
  { from: 'ai', text: 'Booked: Teeth whitening on Saturday, December 26 at 9:00 AM.' },
];

/** A booking from the first message to the calendar. It plays once. */
export function ChatScene({ still = false }: { readonly still?: boolean }) {
  const step = (index: number) => ({
    className: still ? undefined : 'scene-step',
    style: { '--step': index } as CSSProperties,
  });

  return (
    <figure className="scene">
      <figcaption className="scene-head">
        <strong>Northlight Dental</strong>
        <div className="muted small">A made-up practice, with real answers from the app</div>
      </figcaption>
      <ol className="thread">
        {LINES.map((line, index) => {
          const { className, style } = step(index);

          return (
            <li
              key={line.text}
              className={`message message-${line.from} message-turn ${className ?? ''}`}
              style={style}
            >
              <div className="bubble">{line.text}</div>
            </li>
          );
        })}
      </ol>
      <div {...step(LINES.length)} className={`scene-result ${still ? '' : 'scene-step'}`}>
        <strong>Sat 26, 9:00 AM</strong>
        <span>Sofia Marin, teeth whitening</span>
      </div>
    </figure>
  );
}
