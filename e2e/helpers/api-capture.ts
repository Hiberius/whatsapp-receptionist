import { type Page, type Request } from '@playwright/test';

/**
 * Records what the browser really sends to an API route, so a test can check
 * the form and not the stub that answers it.
 */
export interface CapturedRequest {
  readonly method: string;
  /** `fetch` for a call from code, `document` when the browser navigates. */
  readonly resourceType: string;
  readonly contentType: string | null;
  readonly rawBody: string | null;
  /** `null` when the body was not valid JSON. */
  readonly jsonBody: unknown;
}

export interface StubbedResponse {
  readonly status: number;
  /** Sent back in place of the real answer. */
  readonly body: unknown;
}

export interface ApiCapture {
  readonly count: () => number;
  readonly all: () => readonly CapturedRequest[];
  /** Throws when nothing was sent. */
  readonly first: () => CapturedRequest;
}

function describeRequest(request: Request): CapturedRequest {
  const rawBody = request.postData();
  const headers = request.headers();

  let jsonBody: unknown = null;
  if (rawBody !== null) {
    try {
      jsonBody = JSON.parse(rawBody);
    } catch {
      jsonBody = null;
    }
  }

  return {
    method: request.method(),
    resourceType: request.resourceType(),
    contentType: headers['content-type'] ?? null,
    rawBody,
    jsonBody,
  };
}

/** Answers `urlPattern` with `stub` and records the calls. Set it up before `goto`. */
export async function captureApiCall(
  page: Page,
  urlPattern: string,
  stub: StubbedResponse,
): Promise<ApiCapture> {
  const captured: CapturedRequest[] = [];

  await page.route(urlPattern, async (route, request) => {
    captured.push(describeRequest(request));
    await route.fulfill({
      status: stub.status,
      contentType: 'application/json',
      body: JSON.stringify(stub.body),
    });
  });

  return {
    count: () => captured.length,
    all: () => [...captured],
    first: () => {
      const request = captured[0];
      if (request === undefined) {
        throw new Error(`No request was sent to "${urlPattern}"`);
      }
      return request;
    },
  };
}

/** What `jsonHandler` (`src/lib/api/json.ts`) answers when all is well. */
export function successEnvelope(data: unknown): unknown {
  return { ok: true, data };
}

/** What `jsonHandler` answers when it is not. */
export function errorEnvelope(code: string, message: string): unknown {
  return { ok: false, error: { code, message } };
}

/** The `error.code` of an answer, or `null` when there is none. */
export function extractErrorCode(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null || !('error' in payload)) {
    return null;
  }

  const { error } = payload as { error: unknown };
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return null;
  }

  const { code } = error as { code: unknown };
  return typeof code === 'string' ? code : null;
}
