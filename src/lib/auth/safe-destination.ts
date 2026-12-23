export const DEFAULT_AUTH_DESTINATION = '/dashboard';

/**
 * Checks the `next` parameter used after sign-in.
 *
 * It comes from the query string, so it is untrusted: unchecked, it would be an
 * open redirect at the best possible moment for a phishing page, right after a
 * genuine sign-in.
 *
 * Only paths on our own origin are accepted. The rejected cases are real:
 * browsers read `//host` as an absolute URL, and some turn `\` into `/`, so
 * `/\evil.example` becomes `//evil.example`.
 *
 * A separate module because Next.js only lets `route.ts` files export handlers.
 */
export function safeDestination(candidate: string | null): string {
  if (!candidate) return DEFAULT_AUTH_DESTINATION;
  if (!candidate.startsWith('/')) return DEFAULT_AUTH_DESTINATION;
  if (candidate.startsWith('//')) return DEFAULT_AUTH_DESTINATION;
  if (candidate.includes('\\')) return DEFAULT_AUTH_DESTINATION;
  return candidate;
}
