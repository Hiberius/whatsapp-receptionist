/**
 * Calls the background jobs of `vercel.json` on their schedule, for installs
 * outside Vercel. Without it no message leaves the queue.
 *
 *   APP_URL=http://localhost:3000 INTERNAL_JOB_SECRET=... node scripts/scheduler.mjs
 *
 * Times are in UTC, as on Vercel.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MINUTE = 60_000;
const TIMEOUT = 5 * MINUTE;

/** Understands what `vercel.json` needs: any value, every n, a number, a list. */
function fieldMatches(field, value) {
  if (field === '*') return true;
  if (/^\*\/[1-9]\d*$/.test(field)) return value % Number(field.slice(2)) === 0;
  if (/^\d+(,\d+)*$/.test(field)) return field.split(',').map(Number).includes(value);

  throw new Error(`Unsupported schedule field: ${field}`);
}

/**
 * @param {string} schedule Five cron fields.
 * @param {Date} date
 * @returns {boolean} Whether the job starts in that minute.
 */
export function isDue(schedule, date) {
  const fields = schedule.trim().split(/\s+/);
  if (fields.length !== 5) throw new Error(`Not a schedule: ${schedule}`);

  const now = [
    date.getUTCMinutes(),
    date.getUTCHours(),
    date.getUTCDate(),
    date.getUTCMonth() + 1,
    date.getUTCDay(),
  ];

  // Every field is read, so a typo in the last one shows at once.
  return fields.map((field, index) => fieldMatches(field, now[index])).every(Boolean);
}

const running = new Set();

async function runJob(path, { appUrl, secret }) {
  // A slow run is not started twice.
  if (running.has(path)) return;
  running.add(path);

  try {
    const response = await fetch(new URL(path, appUrl), {
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (!response.ok) console.error(`${path}: ${response.status} ${await response.text()}`);
  } catch (error) {
    console.error(`${path}: ${error.message}`);
  } finally {
    running.delete(path);
  }
}

function start() {
  const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
  const secret = process.env.CRON_SECRET || process.env.INTERNAL_JOB_SECRET;

  if (!secret) {
    console.error('Set INTERNAL_JOB_SECRET to the same value the app has.');
    process.exit(1);
  }

  const { crons } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  console.log(`${crons.length} jobs scheduled on ${appUrl}`);

  const waitForNextMinute = () => setTimeout(tick, MINUTE - (Date.now() % MINUTE));

  function tick() {
    const now = new Date();
    for (const { path, schedule } of crons) {
      if (isDue(schedule, now)) void runJob(path, { appUrl, secret });
    }
    waitForNextMinute();
  }

  waitForNextMinute();
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(0));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) start();
