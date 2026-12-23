/**
 * Every rate limit of the app, named after what it protects. `window` is in
 * seconds, `limit` is how many requests fit in it.
 */
export type RateLimitPolicy = {
  /** In seconds. */
  readonly window: number;
  /** Requests allowed in the window. */
  readonly limit: number;
};

const SECOND = 1;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const RATE_LIMIT_POLICIES = {
  /** Creating an account, per IP address. */
  authLogin: { window: 15 * MINUTE, limit: 5 },
  /** Asking for a sign-in link, per email address. */
  authMagicLink: { window: 1 * HOUR, limit: 3 },
  /** Setting up a business, per user. */
  onboarding: { window: 1 * HOUR, limit: 10 },
  /** Saving settings, per business. */
  settingsWrite: { window: 1 * MINUTE, limit: 30 },
  /** Exporting everything a business owns, per business. */
  gdprExport: { window: 1 * DAY, limit: 1 },
  /** Deleting or restoring a business, per user. */
  gdprDelete: { window: 1 * DAY, limit: 1 },
  /** The public contact form, per IP address. */
  contactForm: { window: 1 * MINUTE, limit: 5 },
} as const satisfies Record<string, RateLimitPolicy>;

export type RateLimitPolicyKey = keyof typeof RATE_LIMIT_POLICIES;
