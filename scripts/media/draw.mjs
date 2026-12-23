/**
 * Draws the cover, the panels and the diagram of the README, and the card that other
 * sites show with a link. The drawings are SVG files that move on their own, and stand
 * still for people who asked their computer for less motion.
 *
 *   npm run draw
 *
 * The pictures of the app are made by `npm run media`.
 */
import { mkdir, writeFile } from 'node:fs/promises';

import { chromium } from '@playwright/test';

import { cover, tallCover } from './drawings/cover.mjs';
import { flow, tallFlow } from './drawings/flow.mjs';
import { panels } from './drawings/panels.mjs';

const OUTPUT = 'docs/media';
const drawings = {
  cover: cover(),
  'cover-tall': tallCover(),
  flow: flow(),
  'flow-tall': tallFlow(),
  ...panels(),
};
const cards = [
  { path: `${OUTPUT}/social-preview.png`, width: 1280, height: 640 },
  { path: 'src/app/opengraph-image.png', width: 1200, height: 630 },
];

/** The cover as it is at the end of its story. */
async function photograph(browser, { path, width, height }) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
  const drawing = cover({ height: Math.round((1280 * height) / width), radius: 0 });
  await page.setContent(
    `<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${drawing}`,
  );
  await page.screenshot({ path });
}

await mkdir(OUTPUT, { recursive: true });
await Promise.all(
  Object.entries(drawings).map(([name, drawing]) => writeFile(`${OUTPUT}/${name}.svg`, drawing)),
);
const browser = await chromium.launch();
try {
  await Promise.all(cards.map((card) => photograph(browser, card)));
} finally {
  await browser.close();
}
console.log(`Drew ${Object.keys(drawings).length} pictures and ${cards.length} cards`);
