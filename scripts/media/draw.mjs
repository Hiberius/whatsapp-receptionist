/**
 * Draws the cover, the panels and the diagram of the README, and the card that other
 * sites show with a link. The drawings are SVG files that move on their own. A picture
 * cannot know that somebody asked their computer for less motion, so each one has a twin
 * that stands still, in `docs/media/still`.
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
import { still } from './drawings/shapes.mjs';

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
  const page = await browser.newPage({ viewport: { width, height } });
  const drawing = still(cover({ height: Math.round((1280 * height) / width), radius: 0 }));
  await page.setContent(
    `<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${drawing}`,
  );
  await page.screenshot({ path });
}

await mkdir(`${OUTPUT}/still`, { recursive: true });
await Promise.all(
  Object.entries(drawings).flatMap(([name, drawing]) => [
    writeFile(`${OUTPUT}/${name}.svg`, drawing),
    drawing.includes('@keyframes') && writeFile(`${OUTPUT}/still/${name}.svg`, still(drawing)),
  ]),
);
const browser = await chromium.launch();
try {
  await Promise.all(cards.map((card) => photograph(browser, card)));
} finally {
  await browser.close();
}
console.log(`Drew ${Object.keys(drawings).length} pictures and ${cards.length} cards`);
