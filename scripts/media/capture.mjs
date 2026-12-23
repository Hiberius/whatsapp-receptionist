/**
 * Takes every picture in the README from the running app: the screenshots, the two
 * animations, the share card and the invitation to work with us. Nothing is drawn by
 * hand, so when the interface changes the pictures change with it.
 *
 *   npm run dev      in one terminal
 *   npm run demo     in another, to put something in it
 *   npm run media    right after
 *   npm run media -- booking card    only some: screenshots, booking, handoff, card, hire
 *
 * It ends by answering a demo customer, so run `npm run demo` again before a new round.
 */
import { mkdir } from 'node:fs/promises';

import { chromium } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';

import { createSignInLink } from '../demo/business.mjs';
import { buildScene, CARD_CSS, goTo, HIRE_CSS, STAGE, STAGE_CSS } from './scenes.mjs';

const OUTPUT = 'docs/media';
const DESKTOP = { width: 1280, height: 800 };
/** Shown two in a row in the README, where a whole desktop window would be too small to read. */
const DETAIL = { width: 720, height: 760 };
const DETAIL_HEIGHT = 560;
const PHONE = { width: 390, height: 844 };
const FRAME_MS = 1000 / 30;
/** The pages are flat color and small text, which lossy compression ruins first. */
const LOSSLESS = { lossless: true, effort: 4 };
const GENERATION_L =
  '<svg viewBox="11 5 44 53" aria-hidden="true"><path fill="currentColor" d="M17 8h11a3 3 0 0 1 3 3v31h18a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3z"/></svg>';
const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

/** Pictures are written while the next ones are taken. */
const writing = [];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const htmlOf = (locator) => locator.evaluate((element) => element.outerHTML);

async function open(page, path) {
  const response = await page.goto(new URL(path, appUrl).href, { waitUntil: 'networkidle' });
  if (!response?.ok()) throw new Error(`${path} answered ${response?.status()}`);
  await page.evaluate(() => document.fonts.ready);
}

async function openConversation(page, name) {
  await open(page, '/conversations');
  await page.getByRole('link', { name: new RegExp(name) }).click();
  await page.getByRole('heading', { level: 1, name }).waitFor();
  await wait(400);
}

async function save(page, name, options = {}) {
  const picture = await page.screenshot({ animations: 'disabled', ...options });
  writing.push(sharp(picture).webp(LOSSLESS).toFile(`${OUTPUT}/${name}.webp`));
}

async function takeScreenshots(page) {
  await page.setViewportSize(DESKTOP);
  await open(page, '/dashboard');
  await save(page, 'today');

  await page.setViewportSize(DETAIL);
  for (const [path, name] of [
    ['/conversations', 'conversations'],
    ['/calendar', 'calendar'],
    ['/knowledge', 'knowledge'],
    ['/settings/services', 'services'],
  ]) {
    await open(page, path);
    const { y } = await page.locator('main').boundingBox();
    await save(page, name, { clip: { x: 0, y, width: DETAIL.width, height: DETAIL_HEIGHT } });
  }
  await page.setViewportSize(PHONE);
  await open(page, '/dashboard');
  await save(page, 'phone-today');
  await openConversation(page, 'Marcus Bell');
  await save(page, 'phone-conversation');
  await open(page, '/calendar');
  await save(page, 'phone-calendar');
  await page.setViewportSize(DESKTOP);
}

/** The markup of a customer who books on their own. */
async function readBooking(page) {
  await openConversation(page, 'Sofia Marin');
  const thread = await htmlOf(page.locator('.thread'));
  const state = await htmlOf(page.locator('main .tag').first());
  const messages = await page.locator('.thread > li').count();

  await open(page, '/calendar');
  const side = await page.locator('.day').evaluateAll((days) => {
    const booked = days.findIndex((day) => day.textContent.includes('Sofia Marin'));
    const shown = days.slice(booked - 1, booked + 2);
    shown[1].dataset.opens = '';
    // Sofia wrote yesterday: "Today" and "Tomorrow" are not the ones of that evening.
    for (const day of shown) {
      day.querySelector('.day-number').nextSibling.textContent = day.getAttribute('aria-label');
    }
    for (const visit of shown[1].querySelectorAll('.visit')) {
      if (visit.textContent.includes('Sofia Marin')) visit.classList.add('is-new');
    }
    return shown.map((day) => day.outerHTML).join('');
  });

  return {
    kind: 'booking',
    name: 'Sofia Marin',
    thread,
    side,
    states: [{ html: state, at: 0 }],
    messagesAt: [0, 0, 900, 2900, 3700, 6100, 6900].slice(0, messages),
    openAt: 7300,
    length: 11_500,
    stillAt: 11_000,
  };
}

/** The markup of a customer who needs a person, before and after the person writes. */
async function readHandoff(page) {
  await openConversation(page, 'Leo Grant');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByText('Closed', { exact: true }).first().waitFor();

  await open(page, '/dashboard');
  const side = await page.locator('main').evaluate((main) => {
    main.querySelector('.waiting').dataset.opens = '';
    const recent = main.querySelector('[aria-labelledby="recent-title"]');
    recent?.remove();
    const root = main.querySelector('.waiting').parentElement;
    return root.innerHTML;
  });

  await openConversation(page, 'Marcus Bell');
  const waiting = await htmlOf(page.locator('main .tag').first());
  const bar = await htmlOf(page.locator('.handoff'));

  await page
    .getByLabel('Your reply')
    .fill(
      'Marcus, this is Maya at Northlight. Come straight in, I will see you as soon as you arrive.',
    );
  await page.getByRole('button', { name: 'Send reply' }).click();
  await page.locator('.message-human').waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  const thread = await page.locator('.thread').evaluate((element) => {
    element.querySelector('.handoff')?.remove();
    return element.outerHTML;
  });

  return {
    kind: 'handoff',
    name: 'Marcus Bell',
    thread,
    side,
    bar: { html: bar, at: 2500 },
    states: [
      { html: '<span class="tag tag-good">Assistant replying</span>', at: 0 },
      { html: waiting, at: 2500 },
      { html: await htmlOf(page.locator('main .tag').first()), at: 6600 },
    ],
    messagesAt: [0, 0, 1100, 6600],
    openAt: 2900,
    closeAt: 7000,
    length: 10_800,
    stillAt: 5000,
  };
}

/** Frames only while something moves: a still moment is one frame that lasts longer. */
function momentsOf(moves, length) {
  const moments = new Set([0]);
  for (const [from, to] of moves) {
    for (let moment = from; moment < to; moment += FRAME_MS) moments.add(Math.round(moment));
    moments.add(to);
  }
  const sorted = [...moments].filter((moment) => moment < length).sort((a, b) => a - b);

  return sorted.map((moment, index) => ({ moment, lasts: (sorted[index + 1] ?? length) - moment }));
}

/** A public page of the app, for its styles and fonts. Without scripts, so nothing redraws it. */
async function openStage(browser, { viewport, scale, css }) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale, bypassCSP: true });
  await page.route('**/*', (route) =>
    route.request().resourceType() === 'script' ? route.abort() : route.continue(),
  );
  await open(page, '/login');
  await page.addStyleTag({ content: css });

  return page;
}

/** `stillAt`: the moment shown to people who asked their computer for less motion. */
async function animate(browser, name, { length, stillAt, ...scene }) {
  const page = await openStage(browser, { viewport: STAGE, scale: 2, css: STAGE_CSS });
  const moves = await page.evaluate(buildScene, scene);
  await wait(200);

  const frames = momentsOf(moves, length);
  const pictures = [];
  for (const { moment } of frames) {
    await page.evaluate(goTo, moment);
    pictures.push(await page.screenshot());
  }

  await page.evaluate(goTo, stillAt);
  const still = await page.screenshot();

  const delay = frames.map(({ lasts }) => Math.round(lasts));
  writing.push(
    sharp(pictures, { join: { animated: true } })
      .webp({ ...LOSSLESS, loop: 0, delay })
      .toFile(`${OUTPUT}/${name}.webp`),
    sharp(still).webp(LOSSLESS).toFile(`${OUTPUT}/${name}-still.webp`),
  );
}

async function drawShareCard(browser, { thread }) {
  const page = await openStage(browser, {
    viewport: { width: 1280, height: 640 },
    scale: 1,
    css: CARD_CSS,
  });
  const mark = await page
    .locator('.wordmark svg')
    .first()
    .evaluate((svg) => svg.outerHTML);
  await page.evaluate(
    ({ thread, mark, logo }) => {
      const source = document.createElement('ol');
      source.innerHTML = thread;
      const messages = [...source.querySelectorAll('.message')];
      const request = messages.at(-4);
      const booking = messages.at(-1);
      document.body.innerHTML = `
        <div class="share">
          <div>
            <div class="name">${mark}<span>WhatsApp Receptionist</span></div>
            <h1>It is 9 pm<br />and someone<br />wants to book.</h1>
            <p>Open source. Runs on Claude Opus 5.6.<br />${logo}Made by Generation L.</p>
          </div>
          <ol class="chat">${request.outerHTML}${booking.outerHTML}</ol>
        </div>`;
    },
    { thread, mark, logo: GENERATION_L },
  );
  await wait(200);
  await page.screenshot({ path: `${OUTPUT}/social-preview.png` });
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.screenshot({ path: 'src/app/opengraph-image.png' });
}

/** The way to us, in the README. The whole picture is a link, so the button only has to look like one. */
async function drawInvitation(browser) {
  const page = await openStage(browser, {
    viewport: { width: 1280, height: 400 },
    scale: 2,
    css: HIRE_CSS,
  });
  await page.evaluate((logo) => {
    document.body.innerHTML = `
      <div class="hire">
        <h2>You do not have to<br />install it yourself.</h2>
        <div>
          <p>We set it up on your number, connect it to the tools you use, or build you something new.</p>
          <span class="button">Get a proposal</span>
        </div>
        <footer>${logo}<strong>Generation L</strong><span>christian@generationl.agency</span></footer>
      </div>`;
  }, GENERATION_L);
  await wait(200);
  await save(page, 'work-with-us');
}

const parts = process.argv.slice(2);
const wants = (part) => parts.length === 0 || parts.includes(part);

const { NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!NEXT_PUBLIC_SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.');
  process.exit(1);
}

await mkdir(OUTPUT, { recursive: true });
const browser = await chromium.launch();
try {
  const supabase = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const context = await browser.newContext({ deviceScaleFactor: 2, bypassCSP: true });
  const page = await context.newPage();
  await page.goto(await createSignInLink(supabase, appUrl), { waitUntil: 'networkidle' });

  if (wants('screenshots')) await takeScreenshots(page);
  const booking = wants('booking') || wants('card') ? await readBooking(page) : null;
  const handoff = wants('handoff') ? await readHandoff(page) : null;

  if (wants('booking')) await animate(browser, 'booking', booking);
  if (wants('handoff')) await animate(browser, 'handoff', handoff);
  if (wants('card')) await drawShareCard(browser, booking);
  if (wants('hire')) await drawInvitation(browser);
  await Promise.all(writing);
  console.log(`Done: ${OUTPUT} and src/app/opengraph-image.png`);
} finally {
  await browser.close();
}
