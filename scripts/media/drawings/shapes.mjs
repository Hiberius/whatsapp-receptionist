/** The pieces that come back in every drawing: colors, the bell, the bubbles, the shop. */
import { measure, text } from './type.mjs';

/** Nine in the evening: ink, the last light on the horizon, and the green of a booking made. */
export const COLOR = {
  ink: '#1d1a1e',
  plum: '#3a1730',
  wine: '#6b1c45',
  berry: '#d12d6c',
  coral: '#f0745a',
  apricot: '#f8b57f',
  cream: '#fbeeda',
  paper: '#f6f4f1',
  green: '#1f6a4b',
  mint: '#cfe6d8',
};

const EASE_OUT = 'cubic-bezier(.23,1,.32,1)';

/** The same drawing without its animations. */
export const still = (drawing) =>
  drawing.replace('</style>', '*{animation:none!important}</style>');

export function svg({ width, height, label, defs = '', css = '', body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${label}">
<title>${label}</title>
<style>${css}</style>
<defs>${defs}</defs>
${body}
</svg>
`;
}

const percent = (moment, length) => `${Math.round((moment / length) * 10_000) / 100}%`;

/**
 * Something that arrives, stays, and leaves before the story starts again. Without
 * animations it is simply there.
 */
export function arrives(name, { at, until, length, from = 'translateY(16px) scale(.96)' }) {
  const leaving = until ?? length - 0.7;
  return `@keyframes ${name}{0%,${percent(at, length)}{opacity:0;transform:${from};animation-timing-function:${EASE_OUT}}${percent(at + 0.45, length)},${percent(leaving, length)}{opacity:1;transform:none}${percent(leaving + 0.3, length)},100%{opacity:0;transform:none}}
.${name}{animation:${name} ${length}s infinite;transform-box:fill-box;transform-origin:0 100%}`;
}

/** The bell swings around its handle at each of these moments, a little less every time. */
export function rings(name, { at, length }) {
  const swings = [0, 11, -9, 7, -5, 3, 0];
  const steps = at.flatMap((moment) =>
    swings.map(
      (angle, index) => `${percent(moment + index * 0.11, length)}{transform:rotate(${angle}deg)}`,
    ),
  );
  return `@keyframes ${name}{0%{transform:none}${steps.join('')}100%{transform:none}}
.${name}{animation:${name} ${length}s infinite;transform-box:fill-box;transform-origin:50% 100%}`;
}

/** The sound of the bell: visible only while it rings. */
export function sounds(name, { at, length }) {
  const steps = at.map(
    (moment) =>
      `${percent(moment, length)}{opacity:0;transform:scale(.8);animation-timing-function:${EASE_OUT}}${percent(moment + 0.25, length)}{opacity:1}${percent(moment + 0.9, length)}{opacity:0;transform:scale(1.12)}`,
  );
  return `@keyframes ${name}{0%{opacity:0}${steps.join('')}100%{opacity:0}}
.${name}{animation:${name} ${length}s infinite;transform-box:fill-box;transform-origin:50% 50%}`;
}

/** The desk bell of the logo. `x` is its middle, `y` the counter it stands on. */
export function bell({ x, y, size, fill = COLOR.cream, knob = COLOR.berry, className = '' }) {
  const scale = size / 36;
  return `<g transform="translate(${x - 32 * scale} ${y - 43 * scale}) scale(${scale})"><g${className ? ` class="${className}"` : ''}><path fill="${fill}" d="M17 36a15 15 0 0 1 30 0zM14 39h36v4H14z"/><path fill="${knob}" d="M27 13h10v4h-3v4h-4v-4h-3z"/></g></g>`;
}

export function soundWaves({ x, y, size, color, className }) {
  const arc = (radius, side) => {
    const reach = radius * 0.72;
    const rise = radius * 0.7;
    return `M${x + side * reach} ${y - rise}A${radius} ${radius} 0 0 ${side > 0 ? 1 : 0} ${x + side * reach} ${y + rise}`;
  };
  const paths = [size, size * 1.32].flatMap((radius) => [arc(radius, 1), arc(radius, -1)]).join('');
  return `<path class="${className}" d="${paths}" fill="none" stroke="${color}" stroke-width="${size * 0.09}" stroke-linecap="round"/>`;
}

/** The logo: the bell inside a message. */
export function mark({ x, y, size, fill = COLOR.cream, inside = COLOR.ink, className = '' }) {
  const scale = size / 64;
  return `<g transform="translate(${x} ${y}) scale(${scale})"><path fill="${fill}" d="M12 6h40a8 8 0 0 1 8 8v30a8 8 0 0 1-8 8H30L16 62V52h-4a8 8 0 0 1-8-8V14a8 8 0 0 1 8-8z"/><g${className ? ` class="${className}"` : ''}><path fill="${inside}" d="M17 36a15 15 0 0 1 30 0zM14 39h36v4H14z"/><path fill="${COLOR.berry}" d="M27 13h10v4h-3v4h-4v-4h-3z"/></g></g>`;
}

export const generationL = ({ x, y, size, fill }) =>
  `<path transform="translate(${x} ${y}) scale(${size / 53}) translate(-14 -8)" fill="${fill}" d="M17 8h11a3 3 0 0 1 3 3v31h18a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3z"/>`;

/** A message, with the tail of the logo. `x` is the side the message comes from. */
export function bubble({ x, y, width, height, radius, fill, side = 'left', tail = 0.34 }) {
  const drop = height * tail > 34 ? 34 : height * tail;
  const left = side === 'left' ? x : x - width;
  const right = left + width;
  const bottom = y + height;
  const start = radius + drop * 0.35;
  const point =
    side === 'left'
      ? `H${left + start + drop * 1.15}L${left + start} ${bottom + drop}V${bottom}H${left + radius}`
      : `H${right - start}V${bottom + drop}L${right - start - drop * 1.15} ${bottom}H${left + radius}`;
  const corner = (dx, dy) => `a${radius} ${radius} 0 0 1 ${dx} ${dy}`;

  return `<path fill="${fill}" d="M${left + radius} ${y}H${right - radius}${corner(radius, radius)}V${bottom - radius}${corner(-radius, radius)}${point}${corner(-radius, -radius)}V${y + radius}${corner(radius, -radius)}z"/>`;
}

/** A message with words in it. */
export function says(rows, options) {
  const { x, y, size, font = 'strong', fill, color, side = 'left', className, tail } = options;
  const {
    padX = size * 0.8,
    padY = size * 0.52,
    leading = size * 1.12,
    radius = size * 0.6,
  } = options;
  const width = Math.max(...rows.map((row) => measure(row, size, font))) + padX * 2;
  const height = (rows.length - 1) * leading + size * 0.74 + padY * 2;
  const left = side === 'left' ? x : x - width;
  const words = rows.map((row, index) =>
    text(row, {
      x: left + padX,
      y: y + padY + size * 0.72 + index * leading,
      size,
      font,
      fill: color,
    }),
  );
  const shape = bubble({ x, y, width, height, radius, fill, side, tail });

  return {
    width,
    height,
    svg: `<g${className ? ` class="${className}"` : ''}>${shape}${words.join('')}</g>`,
  };
}

export function pill(words, { x, y, size, fill = 'none', color, line = color, font = 'strong' }) {
  const width = measure(words, size, font) + size * 1.6;
  const height = size * 2;
  return {
    width,
    svg: `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${height / 2}" fill="${fill}" stroke="${line}" stroke-width="2"/>${text(words, { x: x + size * 0.8, y: y + size * 1.35, size, font, fill: color })}`,
  };
}

/** The striped awning over a shop window. */
export function awning({ x, y, width, height, stripes, colors }) {
  const step = width / stripes;
  return Array.from({ length: stripes }, (_, index) => {
    const left = x + index * step;
    return `<path fill="${colors[index % colors.length]}" d="M${left} ${y}h${step}v${height}a${step / 2} ${step / 2} 0 0 1 ${-step} 0z"/>`;
  }).join('');
}
