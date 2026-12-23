import { messageForCode, readErrorCode } from './api-messages';

export type SendResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: string | null; readonly message: string };

/** Sends JSON to one of our routes and turns any failure into a readable message. */
export async function sendJson(
  url: string,
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  body?: unknown,
): Promise<SendResult> {
  let response: Response;

  try {
    response = await fetch(url, {
      method,
      ...(body === undefined
        ? {}
        : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    return { ok: false, code: 'network_error', message: messageForCode('network_error') };
  }

  if (response.ok) {
    return { ok: true };
  }

  const code = readErrorCode(await response.json().catch(() => null));

  return { ok: false, code, message: messageForCode(code) };
}
