import { describe, expect, it } from 'vitest';

import { getClientIp } from '@/lib/http/request';

describe('getClientIp', () => {
  it('believes the proxy and not what the visitor wrote before it', () => {
    const headers = new Headers({ 'x-forwarded-for': '10.0.0.1, 203.0.113.7' });

    expect(getClientIp(headers)).toBe('203.0.113.7');
  });

  it.each([
    ['one address', { 'x-forwarded-for': '203.0.113.7' }, '203.0.113.7'],
    ['no forwarded address', { 'x-real-ip': '203.0.113.8' }, '203.0.113.8'],
    ['nothing at all', {}, 'unknown'],
  ])('reads %s', (_case, headers, expected) => {
    expect(getClientIp(new Headers(headers))).toBe(expected);
  });
});
