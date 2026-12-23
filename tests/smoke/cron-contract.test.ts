/**
 * `vercel.json` and the job routes must agree. Vercel Cron calls with GET: when
 * the routes only exported POST, every run got a 405, no message ever left the
 * queue, and nothing said so.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

/** Loading the routes one by one is slow on a busy machine. */
const LOADING_TIMEOUT_MS = 30_000;

const PROJECT_ROOT = fileURLToPath(new URL('../..', import.meta.url));

interface VercelConfig {
  crons?: Array<{ path: string; schedule: string }>;
}

let crons: Array<{ path: string; schedule: string }>;

beforeAll(async () => {
  const raw = await readFile(join(PROJECT_ROOT, 'vercel.json'), 'utf8');
  crons = (JSON.parse(raw) as VercelConfig).crons ?? [];
});

/** The route file of a scheduled path. */
function routeFileFor(cronPath: string): string {
  return join(PROJECT_ROOT, 'src/app', `${cronPath}/route.ts`);
}

describe('the jobs in vercel.json', () => {
  it('has at least one job', () => {
    expect(crons.length).toBeGreaterThan(0);
  });

  it(
    'has a route that exports GET for every scheduled path',
    async () => {
      const failures: string[] = [];

      for (const cron of crons) {
        const routeFile = routeFileFor(cron.path);

        let mod: Record<string, unknown>;
        try {
          mod = (await import(routeFile)) as Record<string, unknown>;
        } catch (error) {
          failures.push(`${cron.path} → the route does not load: ${(error as Error).message}`);
          continue;
        }

        // Vercel Cron only sends GET: a route with POST alone never runs.
        if (typeof mod['GET'] !== 'function') {
          failures.push(`${cron.path} → no GET handler, and Vercel Cron only sends GET`);
        }
      }

      expect(failures).toEqual([]);
    },
    LOADING_TIMEOUT_MS,
  );

  it('has a schedule for every job', () => {
    for (const cron of crons) {
      expect(cron.schedule.trim().length).toBeGreaterThan(0);
    }
  });
});
