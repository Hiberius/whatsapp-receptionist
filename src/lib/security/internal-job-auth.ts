import { timingSafeEqual } from 'node:crypto';

import { env } from '@/lib/env';
import { AppError } from '@/lib/errors/app-error';

/**
 * Who may run an internal job. Two callers are legitimate:
 *
 * - Vercel Cron, which only sends `GET` with `Authorization: Bearer
 *   <CRON_SECRET>` and cannot add headers of its own.
 * - A manual call or your own scheduler, with the secret in the header named by
 *   `INTERNAL_JOB_HEADER_NAME`.
 *
 * Both comparisons are timing-safe.
 */
export interface InternalJobAuthConfig {
  readonly headerName: string;
  readonly headerSecret: string;
  /** Falls back to `headerSecret` when empty, so self-hosting needs one variable. */
  readonly cronSecret: string;
}

function configFromEnv(): InternalJobAuthConfig {
  return {
    headerName: env.INTERNAL_JOB_HEADER_NAME,
    headerSecret: env.INTERNAL_JOB_SECRET,
    cronSecret: env.CRON_SECRET || env.INTERNAL_JOB_SECRET,
  };
}

export function assertInternalJobAuth(
  headers: Headers,
  config: InternalJobAuthConfig = configFromEnv(),
): void {
  if (!config.headerSecret && !config.cronSecret) {
    throw new AppError('internal', 'Internal job secret is not configured', {
      expose: false,
    });
  }

  if (config.headerSecret) {
    const received = headers.get(config.headerName.toLowerCase());
    if (received && safeEqual(received, config.headerSecret)) {
      return;
    }
  }

  if (config.cronSecret) {
    const authorization = headers.get('authorization');
    const bearer = authorization?.startsWith('Bearer ') ? authorization.slice(7) : null;
    if (bearer && safeEqual(bearer, config.cronSecret)) {
      return;
    }
  }

  throw new AppError('forbidden', 'Invalid internal job secret');
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  // `timingSafeEqual` needs equal lengths. Comparing them first reveals the
  // length of the secret and nothing else.
  if (leftBuffer.byteLength !== rightBuffer.byteLength) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}
