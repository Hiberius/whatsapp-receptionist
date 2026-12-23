import { AppError } from '@/lib/errors/app-error';
import { logger } from '@/lib/logging/logger';

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/**
 * 10 seconds: below the 20 or so that Meta waits for a webhook before it
 * retries, and below the time limit of serverless functions, while leaving
 * room for a slow generation.
 */
export const DEFAULT_TIMEOUT_MS = 10_000;

const DEFAULT_RETRY_BASE_DELAY_MS = 250;

/**
 * PUT and DELETE are idempotent by definition, POST and PATCH are not: an
 * automatic retry could send a message or a charge twice.
 */
const IDEMPOTENT_METHODS: ReadonlySet<string> = new Set([
  'GET',
  'HEAD',
  'OPTIONS',
  'PUT',
  'DELETE',
]);

export type FetchWithTimeoutOptions = {
  /** Timeout of one request in ms. Default: {@link DEFAULT_TIMEOUT_MS}. */
  timeoutMs?: number;
  /**
   * Extra attempts after the first, for timeouts and network errors only.
   * Zero by default: retrying is always the caller's decision.
   */
  retries?: number;
  /** Ritardo base del backoff esponenziale (base * 2^(tentativo-1)). */
  retryBaseDelayMs?: number;
  /**
   * Declares a POST or PATCH safe to repeat, for example a Stripe call with an
   * Idempotency-Key. Needed to use `retries` on them.
   */
  idempotent?: boolean;
  /** Name used in error messages instead of method and URL. */
  label?: string;
  /** Implementazione di fetch iniettabile (test). Default: `globalThis.fetch`. */
  fetchImpl?: FetchLike;
  /** Replaces the wait between attempts, for tests. */
  sleep?: (ms: number) => Promise<void>;
};

/**
 * A fetch that always has a timeout, combined with the caller's own `signal`.
 *
 * Timeouts and network errors become `AppError('upstream_error')`, which the
 * outbox already retries. An abort asked for by the caller is thrown as it is:
 * it was intended, so it must not end up in the retry queue.
 */
export async function fetchWithTimeout(
  input: string | URL | Request,
  init: RequestInit = {},
  options: FetchWithTimeoutOptions = {},
): Promise<Response> {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retries = 0,
    retryBaseDelayMs = DEFAULT_RETRY_BASE_DELAY_MS,
    label,
    fetchImpl = globalThis.fetch,
    sleep = defaultSleep,
  } = options;

  const target = label ?? describeTarget(input, init);
  const callerSignal = init.signal ?? null;

  assertRetryIsSafe({ retries, input, init, idempotent: options.idempotent === true, target });

  const attempts = Math.max(1, Math.floor(retries) + 1);
  let lastError: AppError | undefined;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);

    try {
      return await fetchImpl(input, {
        ...init,
        signal: combineSignals(timeoutSignal, callerSignal),
      });
    } catch (error) {
      if (callerSignal?.aborted === true) {
        throw error;
      }

      lastError = timeoutSignal.aborted
        ? new AppError('upstream_error', `${target} timed out after ${timeoutMs}ms`, {
            cause: error,
            expose: false,
          })
        : new AppError('upstream_error', `${target} failed with a network error`, {
            cause: error,
            expose: false,
          });

      logger.warn(
        { target, attempt, attempts, timeoutMs, timedOut: timeoutSignal.aborted },
        'Outbound HTTP request failed',
      );

      if (attempt >= attempts) {
        break;
      }

      await sleep(retryBaseDelayMs * 2 ** (attempt - 1));
    }
  }

  throw lastError ?? new AppError('upstream_error', `${target} failed`, { expose: false });
}

function assertRetryIsSafe(params: {
  retries: number;
  input: string | URL | Request;
  init: RequestInit;
  idempotent: boolean;
  target: string;
}): void {
  if (params.retries <= 0) {
    return;
  }

  const method = resolveMethod(params.input, params.init);

  if (!params.idempotent && !IDEMPOTENT_METHODS.has(method)) {
    throw new AppError(
      'internal',
      `Refusing to retry non-idempotent ${method} (${params.target}); pass idempotent: true only when the request carries an idempotency key`,
      { expose: false },
    );
  }

  // A stream is consumed by the first attempt: a retry would send an empty body.
  if (isStreamBody(params.init.body)) {
    throw new AppError('internal', `Cannot retry ${params.target}: request body is a stream`, {
      expose: false,
    });
  }
}

function combineSignals(timeoutSignal: AbortSignal, callerSignal: AbortSignal | null): AbortSignal {
  if (callerSignal === null) {
    return timeoutSignal;
  }

  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([callerSignal, timeoutSignal]);
  }

  // For runtimes without AbortSignal.any (Node before 20.3).
  const controller = new AbortController();

  for (const source of [callerSignal, timeoutSignal]) {
    if (source.aborted) {
      controller.abort(source.reason);
      return controller.signal;
    }

    source.addEventListener('abort', () => controller.abort(source.reason), { once: true });
  }

  return controller.signal;
}

function resolveMethod(input: string | URL | Request, init: RequestInit): string {
  if (typeof init.method === 'string') {
    return init.method.toUpperCase();
  }

  if (isRequest(input)) {
    return input.method.toUpperCase();
  }

  return 'GET';
}

function describeTarget(input: string | URL | Request, init: RequestInit): string {
  return `${resolveMethod(input, init)} ${redactUrl(resolveUrl(input))}`;
}

function resolveUrl(input: string | URL | Request): string {
  if (typeof input === 'string') {
    return input;
  }

  return isRequest(input) ? input.url : input.href;
}

/** Query strings can carry OAuth tokens: logs and messages get origin and path only. */
function redactUrl(raw: string): string {
  try {
    const url = new URL(raw);

    return `${url.origin}${url.pathname}`;
  } catch {
    return '[invalid-url]';
  }
}

function isRequest(input: string | URL | Request): input is Request {
  return typeof Request !== 'undefined' && input instanceof Request;
}

function isStreamBody(body: RequestInit['body']): boolean {
  return typeof ReadableStream !== 'undefined' && body instanceof ReadableStream;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
