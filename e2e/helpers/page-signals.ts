import { expect, type Page, type Response } from '@playwright/test';

/** Opens a page and expects a 200. */
export async function gotoOk(page: Page, path: string): Promise<Response> {
  const response = await page.goto(path);

  if (response === null) {
    throw new Error(`no HTTP answer from ${path}`);
  }

  expect(response.status(), `${path} does not answer 200`).toBe(200);
  return response;
}

export interface ConsoleWatcher {
  /** In the order they arrived. */
  readonly errors: () => readonly string[];
}

/** Chromium asks for a favicon on its own. Any other error has to be fixed, not filtered. */
const BROWSER_INITIATED_NOISE = /favicon/i;

/** Collects uncaught exceptions and console errors. Set it up before `goto`. */
export function watchPageErrors(page: Page): ConsoleWatcher {
  const collected: string[] = [];

  page.on('pageerror', (error) => {
    collected.push(`pageerror: ${error.message}`);
  });

  page.on('console', (message) => {
    if (message.type() !== 'error') {
      return;
    }
    const text = message.text();
    if (BROWSER_INITIATED_NOISE.test(text)) {
      return;
    }
    collected.push(`console.error: ${text}`);
  });

  return { errors: () => [...collected] };
}
