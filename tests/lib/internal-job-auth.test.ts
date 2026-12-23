import { describe, expect, it } from 'vitest';

import {
  assertInternalJobAuth,
  type InternalJobAuthConfig,
} from '@/lib/security/internal-job-auth';

const CONFIG: InternalJobAuthConfig = {
  headerName: 'x-job-secret',
  headerSecret: 'header_secret_value',
  cronSecret: 'cron_secret_value',
};

describe('assertInternalJobAuth', () => {
  it('accepts Vercel Cron, which sends Authorization: Bearer', () => {
    const headers = new Headers({ authorization: 'Bearer cron_secret_value' });

    expect(() => assertInternalJobAuth(headers, CONFIG)).not.toThrow();
  });

  it('accepts your own scheduler, which sends the custom header', () => {
    const headers = new Headers({ 'x-job-secret': 'header_secret_value' });

    expect(() => assertInternalJobAuth(headers, CONFIG)).not.toThrow();
  });

  it('refuses a request without credentials', () => {
    expect(() => assertInternalJobAuth(new Headers(), CONFIG)).toThrow(
      'Invalid internal job secret',
    );
  });

  it('refuses a wrong bearer token', () => {
    const headers = new Headers({ authorization: 'Bearer wrong_value___' });

    expect(() => assertInternalJobAuth(headers, CONFIG)).toThrow('Invalid internal job secret');
  });

  it('refuses the right secret without the Bearer scheme', () => {
    const headers = new Headers({ authorization: 'cron_secret_value' });

    expect(() => assertInternalJobAuth(headers, CONFIG)).toThrow('Invalid internal job secret');
  });

  it('does not accept one secret in the place of the other', () => {
    expect(() =>
      assertInternalJobAuth(new Headers({ 'x-job-secret': 'cron_secret_value' }), CONFIG),
    ).toThrow('Invalid internal job secret');

    expect(() =>
      assertInternalJobAuth(new Headers({ authorization: 'Bearer header_secret_value' }), CONFIG),
    ).toThrow('Invalid internal job secret');
  });

  it('uses the header secret when CRON_SECRET is not set', () => {
    const singleSecret: InternalJobAuthConfig = {
      headerName: 'x-job-secret',
      headerSecret: 'only_secret_value',
      cronSecret: 'only_secret_value',
    };

    expect(() =>
      assertInternalJobAuth(
        new Headers({ authorization: 'Bearer only_secret_value' }),
        singleSecret,
      ),
    ).not.toThrow();
  });

  it('says so when no secret is configured', () => {
    const unconfigured: InternalJobAuthConfig = {
      headerName: 'x-job-secret',
      headerSecret: '',
      cronSecret: '',
    };

    expect(() => assertInternalJobAuth(new Headers(), unconfigured)).toThrow(
      'Internal job secret is not configured',
    );
  });
});
