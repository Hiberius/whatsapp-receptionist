import { expect, test } from '@playwright/test';

import { gotoOk } from './helpers/page-signals';

test.describe('Finding the way around', () => {
  test('the home page says what this is and where to get it', async ({ page }) => {
    await gotoOk(page, '/');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Get it on GitHub' })).toHaveAttribute(
      'href',
      /^https:\/\/github\.com\/Hiberius\/whatsapp-receptionist/,
    );
  });

  test('"Hire us" leads to the part about us, from any page', async ({ page }) => {
    await gotoOk(page, '/contact');
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Hire us' })
      .click();

    await expect(page).toHaveURL(/\/#hire$/);
    await expect(page.locator('#hire')).toBeInViewport();
    await expect(page.locator('#hire').getByRole('link', { name: 'Get a proposal' })).toBeVisible();
  });

  test('sign in and sign up lead to each other', async ({ page }) => {
    await gotoOk(page, '/');
    await page.getByRole('banner').getByRole('link', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByRole('link', { name: 'Create one' }).click();
    await expect(page).toHaveURL(/\/register$/);

    await page.getByRole('link', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('the logo goes home', async ({ page }) => {
    await gotoOk(page, '/contact');
    await page.getByRole('banner').getByRole('link', { name: 'WhatsApp Receptionist' }).click();

    await expect(page).toHaveURL(/\/$/);
  });

  test('an old sign-in link explains itself', async ({ page }) => {
    await gotoOk(page, '/login?error=invalid_link');

    await expect(page.getByRole('alert').first()).toContainText('expired');
  });
});
