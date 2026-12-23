import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests. They run without real credentials, so that anybody can run
 * them: they check redirects, what the forms send and what people read, never
 * the outcome of a call to an outside service.
 */

const PORT = Number(process.env['E2E_PORT'] ?? 3100);

/** Set it to test an instance that is already running. */
const EXTERNAL_BASE_URL = process.env['E2E_BASE_URL'];
const BASE_URL = EXTERNAL_BASE_URL ?? `http://127.0.0.1:${PORT}`;

const isCI = process.env['CI'] !== undefined && process.env['CI'] !== '';

/**
 * The placeholders of the `build` job in `.github/workflows/ci.yml`, without
 * Upstash: with it every form would wait for a host that does not exist. Without
 * it, rate limiting counts in memory with the same policy.
 */
const PLACEHOLDER_ENV: Record<string, string> = {
  NEXT_TELEMETRY_DISABLED: '1',
  NEXT_PUBLIC_APP_URL: BASE_URL,
  NEXT_PUBLIC_SITE_URL: BASE_URL,
  NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'placeholder',
  SUPABASE_SERVICE_ROLE_KEY: 'placeholder',
  ANTHROPIC_API_KEY: 'placeholder',
  STRIPE_SECRET_KEY: 'placeholder',
  STRIPE_WEBHOOK_SECRET: 'placeholder',
  WHATSAPP_VERIFY_TOKEN: 'placeholder',
  WHATSAPP_APP_SECRET: 'placeholder',
  WHATSAPP_ACCESS_TOKEN: 'placeholder',
  WHATSAPP_WEBHOOK_HEADER_SECRET: 'placeholder',
  ELEVENLABS_API_KEY: 'placeholder',
  INTERNAL_JOB_SECRET: 'placeholder',
};

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: isCI,
  // One retry covers a slow start, not a flaky test. Two runs also stay under the
  // rate limit of the public routes.
  retries: isCI ? 1 : 0,
  // The rate limiter counts in memory, so in CI the tests take turns.
  ...(isCI ? { workers: 1 } : {}),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: isCI
    ? [['github'], ['list'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    locale: 'en-US',
    timezoneId: 'America/New_York',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  // Against a production build: `next dev` has a looser CSP and other redirects.
  ...(EXTERNAL_BASE_URL === undefined
    ? {
        webServer: {
          command: `npm run build && npm run start -- --port ${PORT}`,
          url: BASE_URL,
          env: PLACEHOLDER_ENV,
          reuseExistingServer: !isCI,
          // Enough for `next build` on a CI runner.
          timeout: 420_000,
          stdout: 'pipe' as const,
          stderr: 'pipe' as const,
        },
      }
    : {}),
});
