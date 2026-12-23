import { expect, test } from '@playwright/test';

import { gotoOk, watchPageErrors } from './helpers/page-signals';

/**
 * `/status` is left out on purpose: it calls the real services, so without
 * credentials it would measure their absence.
 */
const PUBLIC_PATHS = [
  '/',
  '/contact',
  '/legal/privacy',
  '/legal/terms',
  '/login',
  '/register',
] as const;

test.describe('Public pages', () => {
  for (const path of PUBLIC_PATHS) {
    test(`${path} opens without errors`, async ({ page }) => {
      const watcher = watchPageErrors(page);

      await gotoOk(page, path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      // Scripts without the nonce are blocked by the CSP: it would show up here.
      await page.waitForLoadState('networkidle');

      expect(watcher.errors()).toEqual([]);
    });

    test(`${path} fits a small phone`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await gotoOk(page, path);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test('the conversation is all there for people who prefer less motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await gotoOk(page, '/');

    await expect(page.getByText('Booked: Teeth whitening on Saturday')).toBeVisible();
  });
});

test.describe('For search engines', () => {
  test('robots.txt, the sitemap and the share image answer', async ({ page, request }) => {
    expect((await request.get('/robots.txt')).status()).toBe(200);
    expect((await request.get('/sitemap.xml')).status()).toBe(200);

    await gotoOk(page, '/');
    const image = await page.locator('meta[property="og:image"]').getAttribute('content');
    const response = await request.get(new URL(image ?? '', page.url()).pathname);

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/');
  });

  test('every page in the sitemap opens', async ({ request }) => {
    const sitemap = await (await request.get('/sitemap.xml')).text();
    const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      ([, url]) => new URL(url ?? '').pathname,
    );

    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths) {
      expect((await request.get(path)).status(), path).toBe(200);
    }
  });

  test('an address that does not exist answers 404', async ({ request }) => {
    expect((await request.get('/no-such-page')).status()).toBe(404);
  });
});
