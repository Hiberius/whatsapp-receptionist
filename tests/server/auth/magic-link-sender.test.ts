// The link in the email has to come back with `?code=`, which the server can
// read. The other flow puts the session after the `#`, and nobody could sign in.

import { createHash } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const cookieJar = vi.hoisted(() => new Map<string, { value: string; options: unknown }>());

vi.mock('next/headers', () => ({
  cookies: async () => ({
    getAll: () => [...cookieJar].map(([name, { value }]) => ({ name, value })),
    set: (name: string, value: string, options: unknown) => cookieJar.set(name, { value, options }),
  }),
}));

vi.mock('@/lib/env', async (original) => {
  const actual = await original<{ env: Record<string, unknown> }>();

  return {
    ...actual,
    env: {
      ...actual.env,
      NEXT_PUBLIC_SUPABASE_URL: 'https://project.supabase.test',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
    },
  };
});

const { createSupabaseMagicLinkSender } = await import('@/server/auth/magic-link');

describe('createSupabaseMagicLinkSender', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    cookieJar.clear();
    fetchMock.mockReset().mockResolvedValue(Response.json({}));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks for a link that comes back with a code, and keeps the proof in a cookie', async () => {
    const { error } = await createSupabaseMagicLinkSender().send({
      email: 'owner@example.test',
      redirectTo: 'https://app.example.test/auth/callback',
      profile: { business_name: 'Harbor Dental' },
    });

    expect(error).toBeNull();

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;

    expect(String(url)).toContain('/auth/v1/otp?redirect_to=');
    expect(body).toMatchObject({
      email: 'owner@example.test',
      data: { business_name: 'Harbor Dental' },
      code_challenge_method: 's256',
    });

    const [verifier] = [...cookieJar].filter(([name]) => name.includes('code-verifier'));
    expect(verifier).toBeDefined();
    expect(verifier?.[1].options).toMatchObject({ httpOnly: true, sameSite: 'lax' });
    expect(body['code_challenge']).toBe(challengeOf(verifier?.[1].value ?? ''));
  });

  it('never sends the service role key along with an address typed by a visitor', async () => {
    await createSupabaseMagicLinkSender().send({
      email: 'owner@example.test',
      redirectTo: 'https://app.example.test/auth/callback',
    });

    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);

    expect(headers.get('apikey')).toBe('anon-key');
    expect(headers.get('authorization')).not.toContain('service-role-key');
  });
});

/** The cookie holds the verifier as a JSON string in base64url, as @supabase/ssr writes it. */
function challengeOf(cookieValue: string): string {
  const json = Buffer.from(cookieValue.replace(/^base64-/, ''), 'base64url').toString('utf8');

  return createHash('sha256')
    .update(JSON.parse(json) as string)
    .digest('base64url');
}
