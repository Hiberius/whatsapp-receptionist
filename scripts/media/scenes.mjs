/**
 * The two animations of the README and the share card. They are put together from
 * the markup of the running app, with its styles: the messages, the calendar and
 * the panel of people waiting are the real ones, moved next to each other.
 *
 * `buildScene` runs inside the browser. It lays everything out as it is at the end
 * and returns when things move, so that a frame can be drawn for any moment.
 */
export const STAGE = { width: 900, height: 520 };

export const STAGE_CSS = `
  html, body { height: 100%; margin: 0; overflow: hidden; background: var(--ink); }
  .stage { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; height: 100%; padding: 28px; box-sizing: border-box; }
  .stage .card { display: flex; flex-direction: column; min-height: 0; overflow: hidden; border-radius: 14px; background: var(--paper); color: var(--text); }
  .stage .card > header { position: relative; z-index: 1; display: flex; align-items: center; justify-content: space-between; min-height: 60px; padding: 0 20px; border-bottom: 1px solid var(--line); background: var(--paper); }
  .stage .card > header strong { font-family: var(--font-display); font-size: 19px; font-weight: 600; letter-spacing: -0.01em; }
  .stage .states { display: grid; justify-items: end; }
  .stage .states > * { grid-area: 1 / 1; }
  .stage .view { position: relative; flex: 1; min-height: 0; overflow: hidden; mask-image: linear-gradient(transparent, #000 18px calc(100% - 18px), transparent); }
  .stage .thread { position: absolute; inset: 0 20px auto; padding: 18px 0; }
  .stage .message { max-width: 94%; }
  .stage .message-meta span:first-child, .stage .message-meta span:last-child:not(:first-child) { display: none; }
  .stage .side { padding: 0 20px; }
  .stage .day { grid-template-columns: 66px minmax(0, 1fr); gap: 0 14px; padding: 18px 0; }
  .stage .day:first-child { border-top: 0; }
  .stage .day-date { font-size: 13px; }
  .stage .visit { grid-template-columns: 70px minmax(0, 1fr); gap: 4px 12px; padding: 9px 0; }
  .stage .visit .nowrap, .stage .visit > span { display: none; }
  .stage .visit.is-new > span { display: block; grid-column: 2; color: var(--good); font-weight: 600; }
  .stage .today h1 { margin: 20px 0 4px; font-size: 24px; }
  .stage .today .day { grid-template-columns: minmax(0, 1fr); padding: 8px 0; }
  .stage .today .day-date { margin: 4px 0 0; color: var(--text-muted); }
  .stage .today h2 { font-size: 17px; }
  .stage .waiting { margin: 16px 0 0; padding: 16px 18px 6px; }
  .stage .waiting h2 { font-size: 18px; }
  .stage .person { grid-template-columns: minmax(0, 1fr) auto; }
  .stage .person-text { grid-row: 2; grid-column: 1 / -1; }
  .stage .person-detail { display: none !important; }
`;

/**
 * @typedef {object} Scene
 * @property {'booking' | 'handoff'} kind
 * @property {string} name        Who is writing.
 * @property {string} thread      The conversation.
 * @property {string} side        The calendar, or the page of the day.
 * @property {{ html: string, at: number }[]} states  Who is answering, and since when.
 * @property {number[]} messagesAt  When each line of the conversation arrives. 0: it is there from the start.
 * @property {number} openAt      When the block marked `data-opens` appears.
 * @property {number} [closeAt]   When it leaves, if it does.
 * @property {{ html: string, at: number }} [bar]  The line that holds the place of the last message until it arrives.
 */

/** @param {Scene} scene */
export function buildScene(scene) {
  document.body.innerHTML = `
    <div class="stage">
      <section class="card">
        <header><strong>${scene.name}</strong><div class="states">${scene.states.map(({ html }) => html).join('')}</div></header>
        <div class="view">${scene.thread}</div>
      </section>
      <section class="card">
        ${scene.kind === 'booking' ? '<header><strong>Calendar</strong></header>' : ''}
        <div class="view"><div class="side ${scene.kind === 'handoff' ? 'today' : ''}">${scene.side}</div></div>
      </section>
    </div>`;

  const ENTER = { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' };
  const MOVE = { duration: 420, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' };
  const moves = [];
  const play = (element, keyframes, { at, ...timing }) => {
    const animation = element.animate(keyframes, { ...timing, delay: at, fill: 'both' });
    animation.pause();
    if (at + timing.duration > 0) moves.push([Math.max(0, at), at + timing.duration]);
  };

  // The conversation: every message arrives from below and pushes the others up.
  const thread = document.querySelector('.thread');
  const view = thread.parentElement.clientHeight;
  const messages = [...thread.children];
  const top = thread.getBoundingClientRect().top;
  const shiftFor = (element) =>
    Math.min(0, view - (element.getBoundingClientRect().bottom - top) - 18);
  const arrivals = messages.map((message, index) => ({
    at: scene.messagesAt[index],
    shift: shiftFor(message),
  }));

  messages.forEach((message, index) => {
    const at = scene.messagesAt[index];
    if (at === 0) return;
    play(
      message,
      [
        { opacity: 0, transform: 'translateY(12px)' },
        { opacity: 1, transform: 'none' },
      ],
      { ...ENTER, at },
    );
  });
  if (scene.bar) {
    const last = messages.at(-1);
    const until = scene.messagesAt.at(-1);
    thread.insertAdjacentHTML('beforeend', scene.bar.html);
    const bar = thread.lastElementChild;
    bar.style.cssText = `position:absolute;left:0;right:0;top:${last.offsetTop}px;margin:0`;
    arrivals.splice(-1, 0, { at: scene.bar.at, shift: shiftFor(bar) });
    const total = until + 160;
    bar
      .animate(
        [
          { offset: 0, opacity: 0, transform: 'translateY(12px)' },
          {
            offset: scene.bar.at / total,
            opacity: 0,
            transform: 'translateY(12px)',
            easing: ENTER.easing,
          },
          { offset: (scene.bar.at + ENTER.duration) / total, opacity: 1, transform: 'none' },
          { offset: until / total, opacity: 1, transform: 'none' },
          { offset: 1, opacity: 0, transform: 'none' },
        ],
        { duration: total, fill: 'both' },
      )
      .pause();
    moves.push([scene.bar.at, scene.bar.at + ENTER.duration], [until, total]);
  }
  // One animation per shift would override the others, so it is a single one.
  const last = Math.max(...scene.messagesAt) + ENTER.duration;
  const steps = arrivals.flatMap(({ at, shift }, index) => {
    const before = arrivals[index - 1]?.shift ?? shift;
    return at === 0
      ? []
      : [
          { offset: at / last, transform: `translateY(${before}px)`, easing: ENTER.easing },
          { offset: (at + ENTER.duration) / last, transform: `translateY(${shift}px)` },
        ];
  });
  thread
    .animate([{ offset: 0, transform: `translateY(${arrivals[0].shift}px)` }, ...steps], {
      duration: last,
      fill: 'both',
    })
    .pause();

  // The other side: a block opens, and what is below makes room for it.
  const block = document.querySelector('[data-opens]');
  const below = [];
  for (let next = block.nextElementSibling; next; next = next.nextElementSibling) below.push(next);
  const room = below.length
    ? below[0].getBoundingClientRect().top - block.getBoundingClientRect().top
    : 0;
  const closed = { opacity: 0, transform: 'translateY(-8px)' };
  const open = { opacity: 1, transform: 'none' };
  const close = scene.closeAt;
  const total = (close ?? scene.openAt) + MOVE.duration;
  const phases = (from, to) => [
    { offset: 0, ...from },
    { offset: scene.openAt / total, ...from, easing: MOVE.easing },
    { offset: (scene.openAt + MOVE.duration) / total, ...to },
    ...(close
      ? [
          { offset: close / total, ...to, easing: MOVE.easing },
          { offset: 1, ...from },
        ]
      : []),
  ];

  for (const [element, from, to] of [
    [block, closed, open],
    ...below.map((element) => [
      element,
      { transform: `translateY(${-room}px)` },
      { transform: 'none' },
    ]),
  ]) {
    element.animate(phases(from, to), { duration: total, fill: 'both' }).pause();
  }
  moves.push([scene.openAt, scene.openAt + MOVE.duration]);
  if (close) moves.push([close, close + MOVE.duration]);

  // The label next to the name: who is answering right now.
  const labels = [...document.querySelector('.states').children];
  labels.forEach((label, index) => {
    const next = scene.states[index + 1];
    if (index > 0)
      play(label, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, at: scene.states[index].at });
    if (next) {
      const wrapper = document.createElement('div');
      label.replaceWith(wrapper);
      wrapper.append(label);
      play(wrapper, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, at: next.at });
    }
  });

  return moves;
}

/** Puts every animation of the page at the same moment. */
export function goTo(moment) {
  for (const animation of document.getAnimations()) animation.currentTime = moment;
}

/** The picture shown when somebody shares the link. */
export const CARD_CSS = `
  html, body { height: 100%; margin: 0; overflow: hidden; background: var(--ink); color: var(--text-on-ink); }
  .share { display: grid; grid-template-columns: 1fr 1.04fr; gap: 44px; align-items: center; height: 100%; padding: 0 64px; box-sizing: border-box; }
  .share .name { display: flex; align-items: center; gap: 14px; font-family: var(--font-display); font-size: 28px; font-weight: 600; letter-spacing: -0.01em; }
  .share .name svg { --mark-bell: var(--ink); width: 40px; height: 40px; }
  .share h1 { margin: 36px 0 32px; font-size: 74px; line-height: 1; letter-spacing: -0.03em; white-space: nowrap; }
  .share p { margin: 0; color: var(--text-on-ink-muted); font-size: 24px; line-height: 1.45; }
  .share p svg { display: inline-block; width: auto; height: 0.82em; margin-right: 0.3em; vertical-align: -0.04em; }
  .share .chat { display: flex; flex-direction: column; gap: 22px; padding: 36px 32px; border-radius: 22px; background: var(--paper); color: var(--text); font-size: 24px; line-height: 1.38; }
  .share .bubble { max-width: 92%; padding: 16px 22px; border-radius: 22px; }
  .share .message-customer .bubble { text-wrap: balance; }
  .share .message-meta { font-size: 18px; margin-top: 8px; }
  .share .message-meta span { display: none; }
  .share .message { max-width: none; margin: 0; }
`;

/** The invitation to work with us. */
export const HIRE_CSS = `
  html, body { height: 100%; margin: 0; overflow: hidden; background: var(--call); color: var(--on-call); }
  .hire { display: grid; grid-template-columns: 1.35fr 1fr; grid-template-rows: 1fr auto; column-gap: 72px; align-items: center; height: 100%; padding: 48px 64px 40px; box-sizing: border-box; }
  .hire h2 { margin: 0; color: inherit; font-size: 66px; line-height: 1.02; letter-spacing: -0.03em; white-space: nowrap; }
  .hire p { margin: 0 0 24px; font-size: 24px; line-height: 1.4; }
  .hire .button { min-height: 60px; padding: 0 28px; border: 0; border-radius: 10px; font-size: 24px; }
  .hire footer { grid-column: 1 / -1; display: flex; align-items: center; gap: 12px; font-size: 22px; }
  .hire footer svg { width: auto; height: 22px; }
  .hire footer strong { font-family: var(--font-display); font-weight: 600; }
  .hire footer span { margin-left: auto; }
`;
