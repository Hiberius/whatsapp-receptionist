import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/health/deep/route';
import { overallStatus, runHealthChecks, type HealthCheck } from '@/lib/health/checks';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
  vi.stubEnv('ANTHROPIC_API_KEY', '');
  vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
  vi.stubEnv('STRIPE_SECRET_KEY', '');
  fetchMock.mockImplementation(async () => new Response('{}', { status: 200 }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fetchMock.mockReset();
});

async function statusOf(name: string): Promise<HealthCheck['status'] | undefined> {
  return (await runHealthChecks()).find((check) => check.name === name)?.status;
}

describe('runHealthChecks', () => {
  /** A small install without billing used to be reported as down. */
  it('does not count the services an install does not use', async () => {
    const checks = await runHealthChecks();

    expect(checks.map(({ name, status }) => [name, status])).toEqual([
      ['supabase', 'ok'],
      ['anthropic', 'off'],
      ['upstash', 'off'],
      ['stripe', 'off'],
    ]);
    expect(overallStatus(checks)).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('is down without a database', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');

    expect(overallStatus(await runHealthChecks())).toBe('down');
  });

  it.each([
    [401, 'down'],
    [529, 'degraded'],
    [200, 'ok'],
  ])('reads an answer %i from Anthropic as %s', async (httpStatus, expected) => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'a-key');
    fetchMock.mockImplementation(async (url) =>
      String(url).includes('anthropic')
        ? new Response('{}', { status: httpStatus })
        : new Response('{}'),
    );

    expect(await statusOf('anthropic')).toBe(expected);
  });
});

describe('GET /api/health/deep', () => {
  it('answers 503 and keeps internal errors to itself', async () => {
    fetchMock.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.12:5432'));

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('10.0.0.12');
  });
});
