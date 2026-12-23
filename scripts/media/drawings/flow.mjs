/** How a message becomes a reply, wide for a computer and tall for a phone. */
import { bubble, COLOR, svg } from './shapes.mjs';
import { lines, text } from './type.mjs';

const LABEL =
  'How it works. A WhatsApp message meets the fixed rules first: an emergency goes straight to a person. Then Claude Haiku 5.5 works out what the customer wants. For an appointment, booking code finds the real free times. For a question, Claude Opus 5.6 answers from your settings and notes. If they ask for a person, a person is called. The reply leaves on WhatsApp.';
const WHITE = '#fffdfb';
const LINE = '#b9a9a0';

const CSS = `@keyframes run{from{stroke-dashoffset:106}to{stroke-dashoffset:0}}.run{animation:run 3.2s linear infinite}`;
const ARROW = `<marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto"><path d="M0 0L10 5L0 10z" fill="${LINE}"/></marker>`;

function box({ x, y, width, height, title, notes, fill, size = 32, small = 22 }) {
  const leading = small * 1.25;
  const block = size * 0.72 + small * 0.75 + leading * notes.length;
  const first = y + (height - block) / 2 + size * 0.72 + 4;
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="18" fill="${fill}"/>${text(title, { x: x + width / 2, y: first, size, font: 'title', fill: WHITE, anchor: 'middle' })}${lines(notes, { x: x + width / 2, y: first + small * 1.6, leading, size: small, fill: WHITE, anchor: 'middle' })}`;
}

function message({ x, y, width, height, words, fill, color, side, size = 32 }) {
  const middle = side === 'right' ? x - width / 2 : x + width / 2;
  return `${bubble({ x, y, width, height, radius: 20, fill, side })}${text(words, { x: middle, y: y + height / 2 + size * 0.35, size, font: 'title', fill: color, anchor: 'middle' })}`;
}

/** A line, and a light that runs along it. */
function link(path, { color, delay = 0 }) {
  return `<path d="${path}" fill="none" stroke="${LINE}" stroke-width="4" marker-end="url(#arrow)"/><path class="run" style="animation-delay:${-delay}s" d="${path}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" pathLength="100" stroke-dasharray="6 100" stroke-dashoffset="106"/>`;
}

const label = (words, x, y, size = 21, anchor = 'middle') =>
  text(words, { x, y, size, fill: '#6b6169', anchor });

const sheet = ({ width, height, body }) =>
  svg({
    width,
    height,
    label: LABEL,
    css: CSS,
    defs: ARROW,
    body: `<rect width="${width}" height="${height}" rx="28" fill="${COLOR.cream}"/>${body}`,
  });

export function flow() {
  return sheet({
    width: 1280,
    height: 540,
    body: `
${link('M198 270H262', { color: COLOR.ink })}
${link('M472 270H536', { color: COLOR.ink, delay: 0.5 })}
${link('M370 212V120Q370 94 396 94H820', { color: COLOR.berry, delay: 1 })}
${link('M746 246Q786 246 786 206V140Q786 118 808 118H820', { color: COLOR.berry, delay: 1.6 })}
${link('M746 270H820', { color: COLOR.green, delay: 1.2 })}
${link('M746 294Q786 294 786 334V420Q786 446 812 446H820', { color: COLOR.wine, delay: 2 })}
${link('M1066 270H1106', { color: COLOR.green, delay: 2.2 })}
${link('M1066 446H1146Q1172 446 1172 420V340', { color: COLOR.wine, delay: 2.6 })}
${label('emergency', 560, 80)}
${message({ x: 44, y: 226, width: 150, height: 88, words: 'Message', fill: COLOR.ink, color: COLOR.cream, side: 'left', size: 29 })}
${box({ x: 268, y: 212, width: 204, height: 116, title: 'Fixed rules', notes: ['emergencies first'], fill: COLOR.ink, size: 31 })}
${box({ x: 542, y: 212, width: 204, height: 116, title: 'Haiku 5.5', notes: ['what is it about?'], fill: '#6168b3', size: 31 })}
${box({ x: 826, y: 44, width: 240, height: 116, title: 'A person', notes: ['your team is called'], fill: COLOR.berry })}
${box({ x: 826, y: 212, width: 240, height: 116, title: 'Booking code', notes: ['only real free times'], fill: COLOR.green })}
${box({ x: 826, y: 388, width: 240, height: 116, title: 'Opus 5.6', notes: ['your prices and notes'], fill: COLOR.wine })}
${message({ x: 1238, y: 226, width: 126, height: 88, words: 'Reply', fill: COLOR.ink, color: COLOR.cream, side: 'right', size: 31 })}`,
  });
}

export function tallFlow() {
  const third = 184;
  const [first, second, last] = [28, 228, 428];
  return sheet({
    width: 640,
    height: 900,
    body: `
${link('M328 148V186', { color: COLOR.ink })}
${link('M328 296V346', { color: COLOR.ink, delay: 0.5 })}
${link('M178 242H98Q72 242 72 268V548', { color: COLOR.berry, delay: 1 })}
${link('M178 408H158Q132 408 132 434V548', { color: COLOR.berry, delay: 1.6 })}
${link('M320 456V548', { color: COLOR.green, delay: 1.2 })}
${link('M468 408H494Q520 408 520 434V548', { color: COLOR.wine, delay: 2 })}
${link('M320 702V762', { color: COLOR.green, delay: 2.2 })}
${link('M520 702V784Q520 810 494 810H424', { color: COLOR.wine, delay: 2.6 })}
${label('emergency', 86, 330, 22, 'start')}
${message({ x: 208, y: 40, width: 232, height: 88, words: 'Message', fill: COLOR.ink, color: COLOR.cream, side: 'left', size: 36 })}
${box({ x: 184, y: 192, width: 284, height: 104, title: 'Fixed rules', notes: ['emergencies first'], fill: COLOR.ink, size: 35, small: 24 })}
${box({ x: 184, y: 352, width: 284, height: 104, title: 'Haiku 5.5', notes: ['what is it about?'], fill: '#6168b3', size: 35, small: 24 })}
${box({ x: first, y: 554, width: third, height: 148, title: 'A person', notes: ['your team', 'is called'], fill: COLOR.berry, size: 30, small: 23 })}
${box({ x: second, y: 554, width: third, height: 148, title: 'Booking', notes: ['only real', 'free times'], fill: COLOR.green, size: 30, small: 23 })}
${box({ x: last, y: 554, width: third, height: 148, title: 'Opus 5.6', notes: ['your prices', 'and notes'], fill: COLOR.wine, size: 30, small: 23 })}
${message({ x: 418, y: 768, width: 196, height: 84, words: 'Reply', fill: COLOR.ink, color: COLOR.cream, side: 'right', size: 36 })}`,
  });
}
