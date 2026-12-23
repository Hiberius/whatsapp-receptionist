import { randomUUID } from 'node:crypto';

const REQUEST_ID_HEADER = 'x-request-id';

export function getRequestId(headers?: Headers | null): string {
  const incoming = headers?.get(REQUEST_ID_HEADER);

  if (incoming && incoming.length <= 128) {
    return incoming;
  }

  return randomUUID();
}

/**
 * The address the rate limits count by. A proxy adds the address it saw at the
 * end of `X-Forwarded-For`, and whatever comes before it may have been written
 * by the visitor. So the last one counts, and the app must run behind a proxy.
 */
export function getClientIp(headers?: Headers | null): string {
  const forwardedFor = headers?.get('x-forwarded-for');

  if (forwardedFor) {
    return forwardedFor.split(',').at(-1)?.trim() || 'unknown';
  }

  return headers?.get('cf-connecting-ip') ?? headers?.get('x-real-ip') ?? 'unknown';
}

export function getUserAgent(headers?: Headers | null): string | null {
  return headers?.get('user-agent') ?? null;
}
