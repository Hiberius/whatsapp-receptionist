/**
 * Letters as shapes. A picture inside a README cannot load a font, so every word is
 * turned into its outline and looks the same on every computer.
 *
 * The fonts are the ones of the app, from Google Fonts. The reader is the one that
 * Next.js carries for `next/font`: no package is added for this.
 */
import fontkit from 'next/dist/compiled/@next/font/dist/fontkit/index.js';

const FONTS = {
  title: ['Funnel Display', 800],
  heading: ['Funnel Display', 600],
  strong: ['Funnel Sans', 600],
  body: ['Funnel Sans', 500],
};

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

async function loadFont([family, weight]) {
  const query = `family=${encodeURIComponent(family)}:wght@${weight}`;
  const css = await (await download(`https://fonts.googleapis.com/css2?${query}`)).text();
  const url = css.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.ttf)\)/)?.[1];
  if (!url) throw new Error(`Google Fonts has no TrueType file for ${family} ${weight}`);

  return fontkit.default(Buffer.from(await (await download(url)).arrayBuffer()));
}

const loaded = Object.fromEntries(
  await Promise.all(
    Object.entries(FONTS).map(async ([name, font]) => [name, await loadFont(font)]),
  ),
);

const LETTERS = { M: 'M', L: 'L', Q: 'Q', C: 'C', Z: 'Z' };
const COMMANDS = {
  moveTo: LETTERS.M,
  lineTo: LETTERS.L,
  quadraticCurveTo: LETTERS.Q,
  bezierCurveTo: LETTERS.C,
  closePath: LETTERS.Z,
};
const round = (value) => Math.round(value * 10) / 10;

/** @param {keyof typeof FONTS} font */
export function measure(words, size, font = 'body') {
  const { positions } = loaded[font].layout(words);
  const units = positions.reduce((sum, { xAdvance }) => sum + xAdvance, 0);

  return (units * size) / loaded[font].unitsPerEm;
}

/**
 * One line of text.
 *
 * @param {string} words
 * @param {{ x: number, y: number, size: number, font?: keyof typeof FONTS, fill?: string,
 *   anchor?: 'start' | 'middle' | 'end', opacity?: number }} options  `y` is the baseline.
 */
export function text(words, { x, y, size, font = 'body', fill, anchor = 'start', opacity }) {
  const { glyphs, positions } = loaded[font].layout(words);
  const scale = size / loaded[font].unitsPerEm;
  const shift = { start: 0, middle: 0.5, end: 1 }[anchor] * measure(words, size, font);
  let pen = x - shift;
  let outline = '';

  glyphs.forEach((glyph, index) => {
    for (const { command, args } of glyph.path.commands) {
      const points = args.map((value, axis) =>
        round(axis % 2 === 0 ? pen + value * scale : y - value * scale),
      );
      outline += `${COMMANDS[command]}${points.join(' ')}`;
    }
    pen += positions[index].xAdvance * scale;
  });

  return `<path fill="${fill}"${opacity ? ` opacity="${opacity}"` : ''} d="${outline}"/>`;
}

/** Several lines, the first one with its baseline on `y`. */
export function lines(rows, { y, leading, ...options }) {
  return rows.map((row, index) => text(row, { ...options, y: y + index * leading })).join('');
}
