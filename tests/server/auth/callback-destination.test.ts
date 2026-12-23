/**
 * Where to go after signing in comes from the query string, so nobody can trust
 * it. Without this check `/auth/callback?next=https://evil.example` would send
 * people to another site right after a real sign-in, when they least expect it.
 */

import { describe, expect, it } from 'vitest';

import { safeDestination } from '@/lib/auth/safe-destination';

describe('safeDestination', () => {
  it('accepts a relative path', () => {
    expect(safeDestination('/onboarding')).toBe('/onboarding');
    expect(safeDestination('/dashboard/settings?tab=whatsapp')).toBe(
      '/dashboard/settings?tab=whatsapp',
    );
  });

  it('refuses the full address of another site', () => {
    expect(safeDestination('https://evil.example')).toBe('/dashboard');
    expect(safeDestination('http://evil.example/login')).toBe('/dashboard');
  });

  it('refuses //host, which browsers read as a full address', () => {
    expect(safeDestination('//evil.example')).toBe('/dashboard');
  });

  it('refuses backslashes, which some browsers turn into slashes', () => {
    expect(safeDestination('/\\evil.example')).toBe('/dashboard');
    expect(safeDestination('\\\\evil.example')).toBe('/dashboard');
  });

  it.each(['/\t/evil.example', '/\n/evil.example', '/\r/evil.example', '\t//evil.example'])(
    'refuses %j: URL parsers drop tabs and newlines, and //host is left',
    (candidate) => {
      expect(safeDestination(candidate)).toBe('/dashboard');
    },
  );

  it('refuses dots that resolve to //host', () => {
    expect(safeDestination('/.//evil.example')).toBe('/dashboard');
    expect(safeDestination('/a/..//evil.example')).toBe('/dashboard');
  });

  it('refuses schemes other than http', () => {
    expect(safeDestination('javascript:alert(1)')).toBe('/dashboard');
    expect(safeDestination('data:text/html,<script>')).toBe('/dashboard');
  });

  it('uses the default when next is missing or empty', () => {
    expect(safeDestination(null)).toBe('/dashboard');
    expect(safeDestination('')).toBe('/dashboard');
  });
});
