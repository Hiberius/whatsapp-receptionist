import { messageForCode } from '@/components/forms/api-messages';
import { isApiError } from '@/lib/api-client';

/**
 * Between `apiFetch` and the settings screens: `apiFetch` throws errors written
 * for developers, the screens need an outcome with a sentence they can show.
 */
export type ApiResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly message: string };

export async function runRequest<T>(action: () => Promise<T>): Promise<ApiResult<T>> {
  try {
    return { ok: true, data: await action() };
  } catch (error) {
    return { ok: false, message: messageForCode(isApiError(error) ? error.code : null) };
  }
}
