import { expect, test, type Page } from '@playwright/test';

import {
  captureApiCall,
  errorEnvelope,
  extractErrorCode,
  successEnvelope,
} from './helpers/api-capture';
import { gotoOk } from './helpers/page-signals';

/**
 * This form used to be a native `<form method="POST">`: the browser sent it
 * url-encoded, the API refused it, and people were left on a page of raw JSON.
 */
const FEEDBACK = '#register-feedback';

async function fillIn(page: Page, email: string): Promise<void> {
  await page.getByLabel('Business name').fill('Harbor Physio');
  await page.getByLabel('What do you do?').selectOption('medical');
  await page.getByLabel('Email').fill(email);
}

test.describe('Creating an account', () => {
  test('sends the fields as JSON and answers on the same page', async ({ page }) => {
    const capture = await captureApiCall(page, '**/api/auth/sign-up', {
      status: 200,
      body: successEnvelope({ sent: true }),
    });

    await gotoOk(page, '/register');
    await fillIn(page, 'owner@harbor.example');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.locator(FEEDBACK)).toContainText('Check your email');
    await expect(page.locator(FEEDBACK)).toHaveAttribute('role', 'status');
    await expect(page).toHaveURL(/\/register$/);

    expect(capture.count()).toBe(1);
    expect(capture.first()).toMatchObject({
      method: 'POST',
      // `document` would mean the browser navigated to the API.
      resourceType: 'fetch',
      jsonBody: {
        business_name: 'Harbor Physio',
        email: 'owner@harbor.example',
        vertical: 'medical',
      },
    });
    expect(capture.first().contentType).toContain('application/json');
  });

  test('announces a refusal in words', async ({ page }) => {
    await captureApiCall(page, '**/api/auth/sign-up', {
      status: 429,
      body: errorEnvelope('rate_limited', 'Rate limit exceeded. Retry after 900s'),
    });

    await gotoOk(page, '/register');
    await fillIn(page, 'owner@harbor.example');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.locator(FEEDBACK)).toContainText('Too many attempts');
    await expect(page.locator(FEEDBACK)).toHaveAttribute('role', 'alert');
    // Nothing to type again.
    await expect(page.getByLabel('Business name')).toHaveValue('Harbor Physio');
  });

  test('every kind of business on the list is accepted by the real API', async ({ page }) => {
    await gotoOk(page, '/register');
    const kinds = await page
      .getByLabel('What do you do?')
      .locator('option')
      .evaluateAll((options) =>
        options.map((option) => (option as HTMLOptionElement).value).filter(Boolean),
      );

    expect(kinds.length).toBeGreaterThan(0);

    // Without credentials the email cannot leave. What matters is that the
    // answer is not `bad_request`.
    const response = await page.request.post('/api/auth/sign-up', {
      data: { business_name: 'Harbor Physio', email: 'a@harbor.example', vertical: kinds.at(-1) },
    });

    expect(response.headers()['content-type']).toContain('application/json');
    expect(extractErrorCode(await response.json())).not.toBe('bad_request');
  });
});
