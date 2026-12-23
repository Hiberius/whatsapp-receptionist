/**
 * The cover: nine in the evening, a practice that has closed, and somebody who writes.
 * The bell on the counter rings, the assistant answers, the appointment is made.
 */
import {
  arrives,
  awning,
  bell,
  COLOR,
  mark,
  pill,
  rings,
  says,
  sounds,
  soundWaves,
  svg,
} from './shapes.mjs';
import { lines, measure, text } from './type.mjs';

const LABEL =
  'WhatsApp Receptionist. You close at six. It does not. The practice is closed and a customer asks for Saturday: the bell on the counter rings, the assistant offers three times and books the first.';
const LENGTH = 12;
const SCENE = { width: 540, ground: 612 };

const CSS = [
  arrives('m1', { at: 0.5, length: LENGTH }),
  arrives('m2', { at: 2.6, length: LENGTH }),
  arrives('m3', { at: 4.6, length: LENGTH }),
  arrives('m4', { at: 6.6, length: LENGTH }),
  arrives('t1', { at: 1.5, until: 2.3, length: LENGTH }),
  arrives('t2', { at: 5.5, until: 6.3, length: LENGTH }),
  rings('ring', { at: [0.7, 4.8], length: LENGTH }),
  sounds('sound', { at: [0.7, 4.8], length: LENGTH }),
  '.m2,.m4,.t1,.t2{transform-origin:100% 100%}.t1,.t2{opacity:0}',
].join('\n');

function typing({ x, y, className }) {
  const dots = [0, 1, 2].map(
    (dot) => `<circle cx="${x - 62 + dot * 18}" cy="${y + 23}" r="5" fill="${COLOR.cream}"/>`,
  );
  return `<g class="${className}"><rect x="${x - 88}" y="${y}" width="88" height="46" rx="16" fill="${COLOR.berry}"/>${dots.join('')}</g>`;
}

/** The conversation in the sky over the shop. */
function conversation() {
  const customer = { x: 0, size: 26, fill: COLOR.cream, color: COLOR.ink };
  const assistant = {
    x: SCENE.width,
    side: 'right',
    size: 26,
    fill: COLOR.berry,
    color: '#fffdfb',
  };
  const check = `<path d="M${SCENE.width - 41} 207l7 7 13-14" fill="none" stroke="${COLOR.cream}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  const booked = says(['Booked: Saturday, 10:00 AM'], {
    ...assistant,
    y: 184,
    fill: COLOR.green,
    padX: 20,
    tail: 0,
  });
  const wide = `<rect x="${SCENE.width - booked.width - 34}" y="184" width="${booked.width + 34}" height="${booked.height}" rx="15.6" fill="${COLOR.green}"/>`;

  return [
    says(['Can I come in on Saturday?'], { ...customer, y: 0, className: 'm1' }).svg,
    typing({ x: SCENE.width, y: 62, className: 't1' }),
    says(['10:00, 11:30 or 3:00 PM?'], { ...assistant, y: 62, className: 'm2' }).svg,
    says(['The first one, please'], { ...customer, y: 123, className: 'm3' }).svg,
    typing({ x: SCENE.width, y: 184, className: 't2' }),
    `<g class="m4">${wide}<g transform="translate(-34 0)">${booked.svg}</g>${check}</g>`,
  ].join('');
}

function shop() {
  const { width, ground } = SCENE;
  const top = 270;
  const counter = 546;
  const middle = 178;
  const sign = 'Northlight Dental';

  return `
<path fill="#28111f" d="M14 ${top + 30}h${width - 28}v${ground - top - 28}H14z"/>
<rect x="0" y="${top}" width="${width}" height="46" rx="6" fill="#48203a"/>
${text(sign, { x: width / 2, y: top + 32, size: 25, font: 'heading', fill: COLOR.apricot, anchor: 'middle' })}
<rect x="40" y="392" width="${middle * 2 - 80}" height="188" rx="6" fill="#140b12"/>
<rect x="40" y="392" width="${middle * 2 - 80}" height="188" rx="6" fill="url(#lamp)"/>
<rect x="40" y="${counter}" width="${middle * 2 - 80}" height="34" fill="#7c3652"/>
${bell({ x: middle, y: counter, size: 138, className: 'ring' })}
${soundWaves({ x: middle, y: 474, size: 74, color: COLOR.apricot, className: 'sound' })}
<rect x="352" y="392" width="136" height="${ground - 392}" rx="6" fill="#5a2844"/>
<rect x="368" y="408" width="104" height="124" rx="4" fill="#140b12"/>
<path d="M394 440l26-24 26 24" fill="none" stroke="${COLOR.apricot}" stroke-width="2.5"/>
<g transform="rotate(-3 420 458)"><rect x="372" y="438" width="96" height="40" rx="6" fill="${COLOR.cream}"/>${text('Closed', { x: 420, y: 466, size: 25, font: 'title', fill: COLOR.berry, anchor: 'middle' })}</g>
<circle cx="472" cy="556" r="6" fill="${COLOR.apricot}"/>
${awning({ x: 14, y: top + 46, width: width - 28, height: 34, stripes: 10, colors: [COLOR.berry, COLOR.cream] })}`;
}

/** The town behind, with a few people still up. */
function town({ width, ground, houses }) {
  const roofs = houses
    .map(
      ([x, houseWidth, height]) =>
        `M${x} ${ground + 4}v${-height - 4}h${houseWidth}v${height + 4}z`,
    )
    .join('');
  const lights = houses
    .filter(([, , height], index) => index % 2 === 0 && height > 40)
    .map(
      ([x, houseWidth, height]) => `M${x + houseWidth * 0.55} ${ground - height + 24}h12v16h-12z`,
    )
    .join('');
  return `<path fill="#2a1023" d="${roofs}"/><path fill="${COLOR.apricot}" opacity=".85" d="${lights}"/><path fill="${COLOR.ink}" d="M0 ${ground}h${width}v400H0z"/>`;
}

const sky = `
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${COLOR.ink}"/><stop offset=".42" stop-color="${COLOR.plum}"/><stop offset=".74" stop-color="#8e2450"/><stop offset="1" stop-color="${COLOR.coral}"/></linearGradient>
<radialGradient id="dusk"><stop offset="0" stop-color="${COLOR.apricot}" stop-opacity=".95"/><stop offset=".5" stop-color="${COLOR.coral}" stop-opacity=".55"/><stop offset="1" stop-color="${COLOR.coral}" stop-opacity="0"/></radialGradient>
<radialGradient id="lamp" cy=".62"><stop offset="0" stop-color="${COLOR.apricot}" stop-opacity=".8"/><stop offset="1" stop-color="${COLOR.coral}" stop-opacity=".12"/></radialGradient>`;

const stars = (points) =>
  `<path fill="${COLOR.cream}" opacity=".7" d="${points.map(([x, y]) => `M${x} ${y}h3v3h-3z`).join('')}"/>`;
const moon = (x, y) =>
  `<path fill="${COLOR.cream}" d="M${x} ${y}a24 24 0 1 0 26 33a20 20 0 0 1-26-33z"/>`;

function pills({ x, y, size, words, gap = 12, limit = Infinity }) {
  let left = x;
  let top = y;
  return words
    .map((word, index) => {
      const width = measure(word, size, 'strong') + size * 1.6;
      if (left + width > limit) {
        left = x;
        top += size * 2 + gap;
      }
      const isFirst = index === 0;
      const { svg: shape } = pill(word, {
        x: left,
        y: top,
        size,
        fill: isFirst ? COLOR.cream : 'none',
        color: isFirst ? COLOR.ink : COLOR.cream,
        line: COLOR.cream,
      });
      left += width + gap;
      return shape;
    })
    .join('');
}

const WORDS = ['Claude Opus 5.6', 'English and Italian', 'Self-hosted'];
const NIGHT_WIDE = [
  [420, 70],
  [560, 150],
  [470, 118],
  [520, 40],
  [652, 200],
  [1256, 60],
  [1246, 226],
  [40, 40],
  [250, 30],
  [30, 230],
];
const NIGHT_TALL = [
  [420, 70],
  [676, 160],
  [520, 40],
  [560, 120],
  [30, 420],
  [690, 424],
  [30, 30],
];

/** `radius` is zero for the pictures that other sites cut to their own shape. */
export function cover({ height = 720, radius = 28 } = {}) {
  const width = 1280;
  const ground = height - 44;
  const scale = (ground - 44) / SCENE.ground;
  const x = 72;
  const houses = [
    [-10, 94, 50],
    [84, 72, 30],
    [156, 100, 58],
    [256, 84, 38],
    [340, 104, 56],
    [444, 80, 34],
    [524, 96, 60],
    [620, 190, 44],
    [1200, 100, 130],
  ].map(([left, houseWidth, tall]) => [left, houseWidth, height < 700 ? tall * 0.55 : tall]);
  const start = Math.max(32, height - 660);

  return svg({
    width,
    height,
    label: LABEL,
    css: CSS,
    defs: `${sky}<clipPath id="frame"><rect width="${width}" height="${height}" rx="${radius}"/></clipPath>`,
    body: `<g clip-path="url(#frame)"><rect width="${width}" height="${height}" fill="url(#sky)"/><ellipse cx="960" cy="${ground}" rx="560" ry="330" fill="url(#dusk)"/>
${stars(NIGHT_WIDE)}${moon(606, 66)}
${town({ width, ground, houses })}
${mark({ x: x - 5, y: start, size: 96, className: 'ring' })}
${text('by Generation L', { x: x + 112, y: start + 56, size: 24, fill: COLOR.apricot })}
${text('WhatsApp', { x: x - 4, y: start + 200, size: 95, font: 'title', fill: COLOR.cream })}
${text('Receptionist', { x: x - 4, y: start + 294, size: 95, font: 'title', fill: COLOR.cream })}
${text('You close at six. It does not.', { x, y: start + 358, size: 38, font: 'heading', fill: COLOR.apricot })}
${lines(['An open-source AI receptionist. It answers, books,', 'and calls you when a person is needed.'], { x, y: start + 408, leading: 34, size: 25, fill: COLOR.cream })}
${pills({ x, y: start + 472, size: 22, words: WORDS })}
<g transform="translate(${1236 - SCENE.width * scale} 44) scale(${scale})">${conversation()}${shop()}</g></g>`,
  });
}

/** The same evening on a phone, where the wide one would be too small to read. */
export function tallCover() {
  const width = 720;
  const height = 1200;
  const ground = height - 50;
  const x = 48;
  const scale = (width - 96) / SCENE.width;
  const top = ground - SCENE.ground * scale;
  const houses = [
    [-20, 90, 220],
    [640, 100, 300],
    [50, 60, 120],
  ];

  return svg({
    width,
    height,
    label: LABEL,
    css: CSS,
    defs: `${sky}<clipPath id="frame"><rect width="${width}" height="${height}" rx="28"/></clipPath>`,
    body: `<g clip-path="url(#frame)"><rect width="${width}" height="${height}" fill="url(#sky)"/><ellipse cx="360" cy="${ground}" rx="520" ry="420" fill="url(#dusk)"/>
${stars(NIGHT_TALL)}${moon(620, 60)}
${town({ width, ground, houses })}
${mark({ x: x - 5, y: 44, size: 92, className: 'ring' })}
${text('by Generation L', { x: x + 106, y: 98, size: 27, fill: COLOR.apricot })}
${text('WhatsApp', { x: x - 4, y: 236, size: 102, font: 'title', fill: COLOR.cream })}
${text('Receptionist', { x: x - 4, y: 334, size: 102, font: 'title', fill: COLOR.cream })}
${text('You close at six. It does not.', { x, y: 398, size: 42, font: 'heading', fill: COLOR.apricot })}
<g transform="translate(${x} ${top}) scale(${scale})">${conversation()}${shop()}</g></g>`,
  });
}
