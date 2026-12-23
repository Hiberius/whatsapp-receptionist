import { type CookieOptions } from '@supabase/ssr';

import { env } from '@/lib/env';

/**
 * Safe defaults for every cookie the app sets.
 *
 * - `httpOnly`: page scripts cannot read the value.
 * - `secure` in production only, so http://localhost keeps working.
 * - `sameSite: 'lax'`: 'strict' would drop the cookie on the way back from
 *   Google's consent screen and break the calendar connection.
 * - No `domain`: the browser uses the current host. Setting it would hand the
 *   cookie to every subdomain.
 */
const SECURE_DEFAULTS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/',
};

/**
 * The safe defaults with `overrides` on top, for cases such as signing out,
 * which needs `maxAge: 0`.
 */
export function getSecureCookieOptions(overrides: CookieOptions = {}): CookieOptions {
  return {
    ...SECURE_DEFAULTS,
    secure: env.NODE_ENV === 'production',
    ...overrides,
  };
}

/** Same as above for an explicit NODE_ENV, for tests. */
export function getSecureCookieOptionsForEnv(
  nodeEnv: string,
  overrides: CookieOptions = {},
): CookieOptions {
  return {
    ...SECURE_DEFAULTS,
    secure: nodeEnv === 'production',
    ...overrides,
  };
}
