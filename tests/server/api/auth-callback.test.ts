// Behind a proxy the request reaches the app as https://localhost:3000, so the
// redirect after sign-in has to use the public address from the settings.

import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ exchangeCodeForSession: vi.fn(), verifyOtp: vi.fn() }));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({ auth }),
}));

vi.mock('@/lib/env', async (original) => {
  const actual = await original<{ env: Record<string, unknown> }>();

  return {
    ...actual,
    env: { ...actual.env, NEXT_PUBLIC_APP_URL: 'https://reception.example.test' },
  };
});

const { GET } = await import('@/app/auth/callback/route');

describe('GET /auth/callback', () => {
  beforeEach(() => {
    auth.exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
    auth.verifyOtp.mockReset().mockResolvedValue({ error: null });
  });

  it('signs in with the code and stays on the public address', async () => {
    const response = await follow('?code=abc&next=%2Fonboarding');

    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('abc');
    expect(response).toBe('https://reception.example.test/onboarding');
  });

  it('signs in with a token hash, for links opened on another device', async () => {
    const response = await follow('?token_hash=hash&type=email');

    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'hash', type: 'email' });
    expect(response).toBe('https://reception.example.test/dashboard');
  });

  it('goes back to the login page when the code is refused', async () => {
    auth.exchangeCodeForSession.mockResolvedValue({ error: new Error('no verifier') });

    expect(await follow('?code=abc')).toBe(
      'https://reception.example.test/login?error=invalid_link',
    );
  });

  it('says so when the link is refused by the provider or incomplete', async () => {
    expect(await follow('?error=access_denied')).toBe(
      'https://reception.example.test/login?error=invalid_link',
    );
    expect(await follow('')).toBe('https://reception.example.test/login?error=incomplete_link');
  });

  it.each(['https%3A%2F%2Fevil.example', '%2F%2Fevil.example', '%2F%09%2Fevil.example'])(
    'ignores a destination on another site: %s',
    async (next) => {
      expect(await follow(`?code=abc&next=${next}`)).toBe(
        'https://reception.example.test/dashboard',
      );
    },
  );
});

async function follow(query: string): Promise<string | null> {
  const response = await GET(new NextRequest(`https://localhost:3000/auth/callback${query}`));

  return response.headers.get('location');
}
