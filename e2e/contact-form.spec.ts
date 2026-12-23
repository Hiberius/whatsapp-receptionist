import { expect, test, type Page } from '@playwright/test';

import {
  captureApiCall,
  errorEnvelope,
  extractErrorCode,
  successEnvelope,
} from './helpers/api-capture';
import { gotoOk } from './helpers/page-signals';

const FEEDBACK = '#contact-feedback';
const MESSAGE = 'Can you set this up for two clinics?';

async function fillIn(page: Page, company = ''): Promise<void> {
  await page.getByLabel('Name', { exact: true }).fill('Anna Reed');
  await page.getByLabel('Email').fill('anna@example.com');
  await page.getByLabel('Business, if you have one').fill(company);
  await page.getByLabel('What is it about?').selectOption('sales');
  await page.getByLabel('Message').fill(MESSAGE);
  await page.getByRole('checkbox').check();
}

test.describe('Writing to us', () => {
  test('sends what the API expects and answers on the same page', async ({ page }) => {
    const capture = await captureApiCall(page, '**/api/contact', {
      status: 200,
      body: successEnvelope({ submissionId: 'submission_1' }),
    });

    await gotoOk(page, '/contact');
    await fillIn(page);
    await page.getByRole('button', { name: 'Send' }).click();

    await expect(page.locator(FEEDBACK)).toContainText('Sent.');
    await expect(page).toHaveURL(/\/contact$/);
    expect(capture.first()).toMatchObject({
      method: 'POST',
      resourceType: 'fetch',
      jsonBody: {
        name: 'Anna Reed',
        email: 'anna@example.com',
        // Left empty: the API takes `null`, not an empty string.
        company: null,
        topic: 'sales',
        message: MESSAGE,
        // A native form would send the string "on".
        consent: true,
      },
    });
  });

  test('announces a failure and keeps the message', async ({ page }) => {
    await captureApiCall(page, '**/api/contact', {
      status: 500,
      body: errorEnvelope('internal', 'Internal server error'),
    });

    await gotoOk(page, '/contact');
    await fillIn(page);
    await page.getByRole('button', { name: 'Send' }).click();

    await expect(page.locator(FEEDBACK)).toHaveAttribute('role', 'alert');
    await expect(page.locator(FEEDBACK)).toContainText('Something went wrong');
    await expect(page.getByLabel('Message')).toHaveValue(MESSAGE);
  });

  test('the real API accepts the form', async ({ page }) => {
    await gotoOk(page, '/contact');
    const answer = page.waitForResponse((response) => response.url().endsWith('/api/contact'));

    await fillIn(page, 'Reed Clinics');
    await page.getByRole('button', { name: 'Send' }).click();

    // Without a database it cannot be saved. What matters is that the fields
    // were accepted and that the page says what happened.
    expect(extractErrorCode(await (await answer).json())).not.toBe('bad_request');
    await expect(page.locator(FEEDBACK)).not.toBeEmpty();
  });
});
