export const DEFAULT_AUTH_DESTINATION = '/dashboard';

/** Any origin does: it only has to be the one the candidate is resolved against. */
const OWN_ORIGIN = 'https://own-origin.invalid';

/**
 * Checks where to go next: `next` after sign-in, `returnTo` after Google Calendar.
 *
 * It comes from the query string, so it is untrusted: unchecked, it would be an
 * open redirect at the best possible moment for a phishing page, right after a
 * genuine sign-in.
 *
 * Only paths on our own origin are accepted. The text alone cannot tell: browsers
 * read `//host` as a full address, turn `\` into `/`, and drop tabs and newlines,
 * so `/<tab>/evil.example` becomes `//evil.example`. The candidate is therefore
 * parsed the way a browser does, and what comes out is what gets used.
 *
 * A separate module because Next.js only lets `route.ts` files export handlers.
 */
export function safeDestination(
  candidate: string | null | undefined,
  fallback: string = DEFAULT_AUTH_DESTINATION,
): string {
  if (!candidate?.startsWith('/') || !URL.canParse(candidate, OWN_ORIGIN)) {
    return fallback;
  }

  const { origin, pathname, search, hash } = new URL(candidate, OWN_ORIGIN);

  // A path such as `/.//evil.example` resolves to `//evil.example` on our origin.
  if (origin !== OWN_ORIGIN || pathname.startsWith('//')) {
    return fallback;
  }

  return `${pathname}${search}${hash}`;
}
