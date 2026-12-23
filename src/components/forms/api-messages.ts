/**
 * What people read when a request fails. The API answers with codes and with
 * messages written for developers: neither belongs on a screen.
 */
const MESSAGE_BY_CODE: Readonly<Record<string, string>> = {
  rate_limited: 'Too many attempts. Try again in a few minutes.',
  bad_request: 'Some of this is not valid. Check the fields and try again.',
  unauthorized: 'Your session has ended. Sign in again.',
  forbidden: 'Only an owner or an admin can do this.',
  not_found: 'This is no longer here. Reload the page.',
  conflict: 'This already exists.',
  network_error: 'No connection. Check your network and try again.',
  upstream_error: 'The service is not answering. Try again in a moment.',
};

export const UNEXPECTED_ERROR = 'Something went wrong on our side. Try again in a moment.';

export function messageForCode(code: string | null | undefined): string {
  return (code ? MESSAGE_BY_CODE[code] : undefined) ?? UNEXPECTED_ERROR;
}

/** Reads the error code from the `{ ok: false, error: { code } }` envelope. */
export function readErrorCode(payload: unknown): string | null {
  const error = (payload as { error?: { code?: unknown } } | null)?.error;

  return typeof error?.code === 'string' ? error.code : null;
}
