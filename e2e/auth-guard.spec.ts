import { expect, test } from '@playwright/test';

/**
 * No private page without a session. The check lives in the layouts, so each
 * path listed here has to end on `/login`. The browser starts without cookies.
 */
const DASHBOARD_PATHS = [
  '/dashboard',
  '/conversations',
  '/calendar',
  '/knowledge',
  '/settings',
  '/settings/business',
  '/settings/whatsapp',
  '/billing',
] as const;

const ADMIN_PATHS = ['/admin', '/admin/system'] as const;

/** Present in the HTML only when a private layout was rendered. */
const PRIVATE_MARKUP = ['class="shell"', 'aria-label="Administration"'] as const;

test.describe('Private pages without a session', () => {
  for (const path of [...DASHBOARD_PATHS, ...ADMIN_PATHS, '/onboarding']) {
    test(`${path} leads to sign in`, async ({ page }) => {
      await page.goto(path);

      await expect(page).toHaveURL(/\/login(\?.*)?$/);
      await expect(page.getByRole('button', { name: 'Email me a link' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Dashboard' })).toHaveCount(0);
    });
  }

  /**
   * Next can answer 200 with the redirect inside the payload, which only a
   * browser follows. So this one reads the raw answer: the private markup must
   * never leave the server.
   */
  for (const path of [...DASHBOARD_PATHS, ...ADMIN_PATHS]) {
    test(`${path} sends no private markup`, async ({ request }) => {
      const html = await (await request.get(path)).text();

      for (const marker of PRIVATE_MARKUP) {
        expect(html).not.toContain(marker);
      }
    });
  }
});
