import { type NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BUSINESS_TYPES } from '@/lib/business-types';
import { resetRateLimitCachesForTests } from '@/lib/rate-limit/apply';
import type * as SignUpModule from '@/server/auth/sign-up';

const signUp = vi.fn(async () => ({ sent: true }));

vi.mock('@/server/auth/sign-up', async () => ({
  ...(await vi.importActual<typeof SignUpModule>('@/server/auth/sign-up')),
  createSignUpService: vi.fn(() => ({ signUp })),
}));

const BODY = {
  business_name: 'Northlight Dental',
  email: 'owner@northlight.example',
  vertical: 'dental',
};

async function post(body: unknown, address = '203.0.113.50'): Promise<Response> {
  const { POST } = await import('@/app/api/auth/sign-up/route');

  return POST(
    new Request('https://app.example.com/api/auth/sign-up', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': address },
      body: JSON.stringify(body),
    }) as NextRequest,
  );
}

describe('POST /api/auth/sign-up', () => {
  beforeEach(() => {
    resetRateLimitCachesForTests();
    signUp.mockClear();
  });

  afterEach(() => {
    resetRateLimitCachesForTests();
  });

  it('asks for the link and says only that it was sent', async () => {
    const response = await post(BODY);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, data: { sent: true } });
    expect(signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        businessName: 'Northlight Dental',
        email: 'owner@northlight.example',
        vertical: 'dental',
      }),
    );
  });

  it.each([
    ['an unknown kind of business', { ...BODY, vertical: 'spaceport' }],
    ['a field nobody asked for', { ...BODY, plan: 'professional' }],
  ])('refuses %s', async (_case, body) => {
    const response = await post(body);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'bad_request' } });
    expect(signUp).not.toHaveBeenCalled();
  });

  it.each(BUSINESS_TYPES.map(({ value }) => value))(
    'accepts %s, which the form offers',
    async (vertical) => {
      expect((await post({ ...BODY, vertical })).status).toBe(200);
    },
  );

  it('does not let many addresses fill one inbox', async () => {
    const statuses: number[] = [];

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const email = attempt % 2 ? BODY.email : BODY.email.toUpperCase();
      statuses.push((await post({ ...BODY, email }, `203.0.113.${attempt}`)).status);
    }

    expect(statuses).toEqual([200, 200, 200, 429]);
    expect(signUp).toHaveBeenCalledTimes(3);
  });

  it('stops after a handful of attempts from the same address', async () => {
    const statuses: number[] = [];

    for (let attempt = 0; attempt < 12; attempt += 1) {
      statuses.push((await post(BODY)).status);
    }

    expect(statuses[0]).toBe(200);
    expect(statuses.at(-1)).toBe(429);
  });
});
