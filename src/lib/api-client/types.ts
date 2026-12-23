// The JSON envelope written by `src/lib/api/json.ts`:
// { ok: true, data } | { ok: false, error: { code, message } }.

import { z } from 'zod';

export type ApiErrorCode =
  | 'bad_request'
  | 'conflict'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'rate_limited'
  | 'upstream_error'
  | 'webhook_rejected'
  | 'internal'
  | 'network_error'
  | 'invalid_response';

export const ApiErrorEnvelopeSchema = z.object({
  ok: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

/** What `apiFetch` throws. The status tells a user mistake from a server fault. */
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  override readonly cause: unknown;

  constructor(input: { code: ApiErrorCode; message: string; status: number; cause?: unknown }) {
    super(input.message);
    this.name = 'ApiError';
    this.code = input.code;
    this.status = input.status;
    this.cause = input.cause;
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}
