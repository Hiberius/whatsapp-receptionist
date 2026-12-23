/**
 * One panel for each section of the README: what somebody writes, as large as a title,
 * and next to it what happens then.
 */
import {
  arrives,
  awning,
  bell,
  COLOR,
  generationL,
  rings,
  says,
  sounds,
  soundWaves,
  svg,
} from './shapes.mjs';
import { measure, text } from './type.mjs';

const WIDTH = 1280;
const HEIGHT = 360;
const MARGIN = 72;
const WHITE = '#fffdfb';

function panel({ label, background, css, defs = '', body }) {
  return svg({
    width: WIDTH,
    height: HEIGHT,
    label,
    css,
    defs: `<clipPath id="frame"><rect width="${WIDTH}" height="${HEIGHT}" rx="28"/></clipPath>${defs}`,
    body: `<g clip-path="url(#frame)"><rect width="${WIDTH}" height="${HEIGHT}" fill="${background}"/>${body}</g>`,
  });
}

/** The words of the panel, in the middle of its height. */
function speech(rows, { side = 'left', size = 66, fill, color }) {
  const options = {
    size,
    fill,
    color,
    side,
    font: 'title',
    leading: size * 1.08,
    padX: size * 0.72,
  };
  const { height } = says(rows, { ...options, x: 0, y: 0 });

  return says(rows, {
    ...options,
    x: side === 'left' ? MARGIN : WIDTH - MARGIN,
    y: (HEIGHT - height) / 2 - 12,
  }).svg;
}

const card = ({ x, y, width, height, radius = 18, fill = COLOR.cream }) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}"/>`;
const tick = ({ x, y, size, color }) =>
  `<path d="M${x} ${y}l${size * 0.35} ${size * 0.35} ${size * 0.65}-${size * 0.7}" fill="none" stroke="${color}" stroke-width="${size * 0.22}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** A week with one free place, until it is not free any more. */
function booking() {
  const left = 716;
  const top = 44;
  const column = 160;
  const day = (index, name, number) =>
    text(name, { x: left + 24 + index * column, y: top + 46, size: 23, fill: '#6b6169' }) +
    text(number, {
      x: left + 24 + index * column,
      y: top + 88,
      size: 38,
      font: 'title',
      fill: COLOR.ink,
    });
  const taken = (index, row, rows = 1) =>
    `<rect x="${left + 16 + index * column}" y="${top + 112 + row * 58}" width="${column - 24}" height="${rows * 58 - 10}" rx="9" fill="${COLOR.mint}"/>`;
  const x = left + 16 + 2 * column;

  return panel({
    label:
      'A customer asks: Saturday morning? A calendar where the free place on Saturday becomes the appointment of Sofia, at ten.',
    background: COLOR.green,
    css: arrives('new', {
      at: 1.4,
      length: 9,
      from: 'translateY(-60px) rotate(-5deg) scale(1.06)',
    }),
    body: `${speech(['Saturday', 'morning?'], { fill: COLOR.cream, color: COLOR.ink, size: 78 })}
${card({ x: left, y: top, width: column * 3, height: 420 })}
<path stroke="#e2d4bf" stroke-width="2" d="M${left + column} ${top + 20}v400M${left + column * 2} ${top + 20}v400"/>
${day(0, 'Thu', '7')}${day(1, 'Fri', '8')}${day(2, 'Sat', '9')}
${taken(0, 0, 2)}${taken(0, 3)}${taken(1, 1)}${taken(1, 2, 2)}${taken(2, 2, 2)}
<rect x="${x}" y="${top + 112}" width="${column - 24}" height="106" rx="9" fill="none" stroke="${COLOR.green}" stroke-width="2.5" stroke-dasharray="7 7"/>
<g class="new"><rect x="${x}" y="${top + 112}" width="${column - 24}" height="106" rx="9" fill="${COLOR.apricot}"/>${text('10:00', { x: x + 14, y: top + 148, size: 26, font: 'title', fill: COLOR.ink })}${text('Sofia', { x: x + 14, y: top + 180, size: 24, fill: COLOR.ink })}${tick({ x: x + 96, y: top + 190, size: 26, color: COLOR.green })}</g>`,
  });
}

/** The bell again, for the moment it was made for. */
function handoff() {
  const x = 262;
  const counter = 292;
  return panel({
    label:
      'A customer writes: my tooth is bleeding! The bell rings and Maya, a person, answers: come straight in.',
    background: COLOR.berry,
    css: [
      rings('ring', { at: [0.6, 2], length: 8 }),
      sounds('sound', { at: [0.6, 2], length: 8 }),
      arrives('person', { at: 3, length: 8 }),
    ].join('\n'),
    body: `<rect y="${counter}" width="${WIDTH}" height="80" fill="#a51d52"/>
${speech(['My tooth', 'is bleeding!'], { side: 'right', fill: COLOR.cream, color: COLOR.ink, size: 78 })}
${bell({ x, y: counter, size: 232, knob: COLOR.ink, className: 'ring' })}
${soundWaves({ x, y: 168, size: 128, color: COLOR.apricot, className: 'sound' })}
${says(['Maya: come straight in, I will see you now.'], { x: 408, y: 299, size: 29, fill: COLOR.ink, color: COLOR.cream, className: 'person', tail: 0 }).svg}`,
  });
}

/** Price tags on their strings. */
function prices() {
  const tag = ({ x, drop, size, name, price, fill, color, className }) => {
    const width = Math.max(measure(price, size, 'title'), measure(name, size * 0.42)) + size;
    const height = size * 2.35;
    return `<g class="${className}"><path d="M${x} -40V${drop + 14}" stroke="${COLOR.ink}" stroke-width="3"/><path fill="${fill}" d="M${x - width / 2} ${drop + size * 0.62}L${x - size * 0.4} ${drop}h${size * 0.8}L${x + width / 2} ${drop + size * 0.62}V${drop + height - 14}a14 14 0 0 1-14 14H${x - width / 2 + 14}a14 14 0 0 1-14-14z"/><circle cx="${x}" cy="${drop + size * 0.36}" r="${size * 0.14}" fill="${COLOR.apricot}"/>${text(price, { x, y: drop + size * 1.5, size, font: 'title', fill: color, anchor: 'middle' })}${text(name, { x, y: drop + size * 2.02, size: size * 0.42, fill: color, anchor: 'middle' })}</g>`;
  };
  const sway = [2.6, -2, 2.2]
    .map(
      (angle, index) =>
        `@keyframes sway${index}{0%,100%{transform:rotate(${angle}deg)}50%{transform:rotate(${-angle}deg)}}.sway${index}{animation:sway${index} ${5 + index * 0.7}s ease-in-out infinite;transform-origin:${[790, 975, 1140][index]}px -40px}`,
    )
    .join('');

  return panel({
    label:
      'A customer asks: how much is whitening? Three price tags: whitening 290 dollars, a filling 180 dollars, an aligner consultation free.',
    background: COLOR.apricot,
    css: sway,
    body: `${speech(['How much is', 'whitening?'], { fill: COLOR.ink, color: COLOR.cream, size: 78 })}
${tag({ x: 790, drop: 44, size: 46, name: 'Filling', price: '$180', fill: COLOR.cream, color: COLOR.ink, className: 'sway0' })}
${tag({ x: 1140, drop: 24, size: 46, name: 'Consultation', price: 'Free', fill: COLOR.green, color: COLOR.cream, className: 'sway2' })}
${tag({ x: 975, drop: 92, size: 82, name: 'Whitening', price: '$290', fill: COLOR.berry, color: WHITE, className: 'sway1' })}`,
  });
}

/** A voice note becomes words. */
function voice() {
  const heights = [26, 48, 82, 60, 104, 74, 38, 90, 118, 66, 44, 96, 72, 110, 54, 30, 78, 50, 24];
  const left = 700;
  const bars = heights
    .map(
      (height, index) =>
        `<rect class="bar" style="animation-delay:${-(index * 0.37) % 1.4}s" x="${left + 128 + index * 17}" y="${160 - height / 2}" width="9" height="${height}" rx="4.5" fill="${COLOR.berry}"/>`,
    )
    .join('');
  const rows = ['Hi, can I move', 'my appointment', 'to Thursday?'];
  const written = rows
    .map(
      (row, index) =>
        `<g class="row${index}">${text(row, { x: MARGIN, y: 146 + index * 68, size: 62, font: 'title', fill: COLOR.apricot })}</g>`,
    )
    .join('');

  return panel({
    label:
      'A voice note of fourteen seconds becomes text: hi, can I move my appointment to Thursday?',
    background: COLOR.plum,
    css: `@keyframes bar{0%,100%{transform:scaleY(1)}50%{transform:scaleY(.45)}}.bar{animation:bar 1.4s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 50%}
${[1, 2].map((row) => arrives(`row${row}`, { at: row * 0.9, length: 9, from: 'translateX(28px)' })).join('\n')}`,
    body: `${written}
<path fill="${COLOR.cream}" d="M${left + 40} 62H1168a40 40 0 0 1 40 40V218a40 40 0 0 1-40 40H1164V300L1112 258H${left + 40}a40 40 0 0 1-40-40V102a40 40 0 0 1 40-40z"/>
<circle cx="${left + 70}" cy="160" r="38" fill="${COLOR.ink}"/><path fill="${COLOR.cream}" d="M${left + 59} 141v38l31-19z"/>
${bars}
${text('0:14', { x: 1184, y: 236, size: 24, fill: '#6b6169', anchor: 'end' })}`,
  });
}

/** A street of shops: the same app behind every door. */
function shops() {
  const shop = ({ x, name, colors, wall, at }) => {
    const width = 178;
    const top = 112;
    return `<g><rect x="${x}" y="${top}" width="${width}" height="300" fill="${wall}"/><rect class="light${at}" x="${x + 18}" y="${top + 98}" width="86" height="92" rx="5" fill="${COLOR.apricot}"/>${bell({ x: x + 61, y: top + 190, size: 58, fill: COLOR.ink })}<rect x="${x + 118}" y="${top + 98}" width="44" height="160" rx="4" fill="${COLOR.ink}"/><rect x="${x - 6}" y="${top - 38}" width="${width + 12}" height="40" rx="5" fill="${COLOR.ink}"/>${text(name, { x: x + width / 2, y: top - 10, size: 24, font: 'heading', fill: COLOR.cream, anchor: 'middle' })}${awning({ x, y: top, width, height: 28, stripes: 6, colors })}</g>`;
  };
  /** One window at a time, and always one. */
  const light = (index) => {
    const steps = [0, 1, 2, 3].map((third) => {
      const color = third % 3 === index ? COLOR.apricot : '#4b3a40';
      const from = Math.min(100, third * 33.3 + 3);
      const until = Math.min(100, third * 33.3 + 33.3);
      return `${third === 3 ? 100 : from}%,${until}%{fill:${color}}`;
    });
    return `@keyframes light${index}{0%{fill:${index === 0 ? COLOR.apricot : '#4b3a40'}}${steps.join('')}}.light${index}{animation:light${index} 9s infinite}`;
  };

  return panel({
    label:
      'A customer asks: is this the barber? Three shops in a row, a dentist, a barber and a garage, each with its own bell.',
    background: COLOR.cream,
    css: [0, 1, 2].map(light).join(''),
    body: `${speech(['Is this', 'the barber?'], { fill: COLOR.coral, color: COLOR.ink, size: 71 })}
${shop({ x: 632, name: 'Dentist', colors: [COLOR.green, COLOR.mint], wall: '#2d8a64', at: 0 })}
${shop({ x: 832, name: 'Barber', colors: [COLOR.berry, WHITE], wall: '#8e2450', at: 1 })}
${shop({ x: 1032, name: 'Garage', colors: [COLOR.coral, COLOR.cream], wall: '#c4553d', at: 2 })}
<rect y="332" width="${WIDTH}" height="40" fill="${COLOR.ink}"/>`,
  });
}

/** The page of the day, reduced to the only thing it has to say. */
function waiting() {
  const rows = [
    ['M', 'Marcus', 'Needs a person', COLOR.berry, WHITE],
    ['S', 'Sofia', 'Booked', COLOR.mint, COLOR.green],
    ['L', 'Leo', 'Assistant replying', '#eadfce', COLOR.ink],
  ];
  const list = rows.map(([initial, name, state, fill, color], index) => {
    const y = 56 + index * 88;
    const width = measure(state, 23, 'strong') + 36;
    return `<g class="line${index}">${card({ x: MARGIN, y, width: 560, height: 76, radius: 16, fill: index === 0 ? WHITE : COLOR.cream })}<circle cx="${MARGIN + 42}" cy="${y + 38}" r="23" fill="${fill}"/>${text(initial, { x: MARGIN + 42, y: y + 47, size: 25, font: 'title', fill: color, anchor: 'middle' })}${text(name, { x: MARGIN + 80, y: y + 47, size: 28, font: 'heading', fill: COLOR.ink })}<rect x="${MARGIN + 542 - width}" y="${y + 18}" width="${width}" height="40" rx="20" fill="${fill}"/>${text(state, { x: MARGIN + 560 - width, y: y + 46, size: 23, font: 'strong', fill: color })}</g>`;
  });

  return panel({
    label:
      'You ask: who needs me? A list with Marcus at the top, who needs a person. Sofia is booked and the assistant is replying to Leo.',
    background: COLOR.ink,
    css: `@keyframes first{0%,8%{transform:translateY(176px);animation-timing-function:cubic-bezier(.77,0,.175,1)}18%,92%{transform:none;animation-timing-function:cubic-bezier(.77,0,.175,1)}100%{transform:translateY(176px)}}
@keyframes down{0%,8%{transform:translateY(-88px);animation-timing-function:cubic-bezier(.77,0,.175,1)}18%,92%{transform:none;animation-timing-function:cubic-bezier(.77,0,.175,1)}100%{transform:translateY(-88px)}}
.line0{animation:first 9s infinite}.line1,.line2{animation:down 9s infinite}`,
    body: `${speech(['Who', 'needs me?'], { side: 'right', fill: COLOR.berry, color: WHITE, size: 78 })}${list[1]}${list[2]}${list[0]}`,
  });
}

/** Version 0.3: the code, read again from the first line to the last. */
function upgrade() {
  const rows = [
    [0, 210, 120],
    [1, 160, 90, 180],
    [1, 260, 70],
    [2, 120, 200],
    [2, 190],
    [1, 90, 140, 60],
    [0, 150],
    [0, 240, 100],
  ];
  const colors = [COLOR.apricot, COLOR.cream, COLOR.coral];
  const code = rows
    .map(([indent, ...words], row) => {
      let x = 740 + indent * 34;
      return words
        .map((width, index) => {
          const bar = `<rect x="${x}" y="${50 + row * 34}" width="${width * 0.8}" height="14" rx="7" fill="${colors[(row + index) % 3]}" opacity="${index ? 0.45 : 0.9}"/>`;
          x += width * 0.8 + 14;
          return bar;
        })
        .join('');
    })
    .join('');

  return panel({
    label: 'Upgraded with Claude Opus 5.6: the whole code, read again.',
    background: 'url(#evening)',
    defs: `<linearGradient id="evening" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${COLOR.ink}"/><stop offset=".55" stop-color="${COLOR.wine}"/><stop offset="1" stop-color="${COLOR.coral}"/></linearGradient>`,
    css: '@keyframes read{0%,6%{transform:translateY(0);opacity:0}12%{opacity:1}78%{transform:translateY(262px);opacity:1}86%,100%{transform:translateY(262px);opacity:0}}.read{animation:read 7s cubic-bezier(.45,0,.55,1) infinite}',
    body: `${text('Upgraded with', { x: MARGIN, y: 106, size: 40, font: 'heading', fill: COLOR.apricot })}
${text('Claude', { x: MARGIN - 4, y: 206, size: 104, font: 'title', fill: COLOR.cream })}
${text('Opus 5.6', { x: MARGIN - 4, y: 308, size: 104, font: 'title', fill: COLOR.cream })}
${code}<g class="read"><rect x="716" y="40" width="500" height="34" rx="9" fill="${COLOR.cream}" opacity=".2"/><rect x="716" y="40" width="500" height="34" rx="9" fill="none" stroke="${COLOR.cream}" stroke-width="2.5"/></g>`,
  });
}

/** The way to us. The whole picture is a link, so the button only has to look like one. */
function hire() {
  const button = 'Get a proposal';
  const width = measure(button, 30, 'strong') + 64;
  return panel({
    label:
      'Want this on your number? We set it up, connect it to your tools, or build you something new. Generation L, christian@generationl.agency',
    background: COLOR.berry,
    css: '',
    body: `${text('Want this on', { x: MARGIN - 4, y: 118, size: 82, font: 'title', fill: WHITE })}${text('your number?', { x: MARGIN - 4, y: 206, size: 82, font: 'title', fill: WHITE })}
${generationL({ x: MARGIN, y: 276, size: 34, fill: WHITE })}${text('Generation L', { x: MARGIN + 46, y: 303, size: 29, font: 'heading', fill: WHITE })}
${['We set it up, connect it to the', 'tools you use, or build you', 'something new.'].map((row, index) => text(row, { x: 724, y: 84 + index * 40, size: 31, fill: WHITE })).join('')}
<rect x="724" y="198" width="${width}" height="68" rx="14" fill="${COLOR.ink}"/>${text(button, { x: 756, y: 242, size: 30, font: 'strong', fill: COLOR.cream })}
${text('christian@generationl.agency', { x: 724, y: 306, size: 25, fill: WHITE })}`,
  });
}

export const panels = () => ({
  'panel-booking': booking(),
  'panel-handoff': handoff(),
  'panel-prices': prices(),
  'panel-voice': voice(),
  'panel-shops': shops(),
  'panel-today': waiting(),
  'panel-opus': upgrade(),
  'panel-hire': hire(),
});
