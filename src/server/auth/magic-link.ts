import { env } from '@/lib/env';
import { logger } from '@/lib/logging/logger';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export interface MagicLinkInput {
  readonly email: string;
  readonly requestId: string;
  /** Saved on the auth user when the address signs in for the first time. */
  readonly profile?: object;
}

export interface MagicLinkMessage {
  readonly email: string;
  readonly redirectTo: string;
  readonly profile?: object;
}

export interface MagicLinkSender {
  send(message: MagicLinkMessage): Promise<{ error: Error | null }>;
}

/**
 * Passwordless sign-in. The answer is always `{ ok: true }`, whether or not the
 * address has an account: a different answer would let anyone test who is a
 * customer. What went wrong is in the logs.
 */
export class MagicLinkService {
  constructor(
    private readonly sender: MagicLinkSender,
    private readonly redirectTo: string,
  ) {}

  async request(input: MagicLinkInput): Promise<{ ok: true }> {
    const { requestId, profile } = input;
    const email = normalizeEmail(input.email);

    if (!email) {
      logger.info({ requestId }, 'Magic link not sent: invalid email format');
      return { ok: true };
    }

    const { error } = await this.sender.send({
      email,
      redirectTo: this.redirectTo,
      ...(profile !== undefined ? { profile } : {}),
    });

    if (error) {
      logger.error(
        { requestId, err: error },
        'Magic link not sent: the provider returned an error',
      );
    } else {
      logger.info({ requestId }, 'Magic link sent');
    }

    return { ok: true };
  }
}

/**
 * Asks with the visitor's own client and not with the admin one: it uses PKCE,
 * so the link comes back with `?code=`, and the proof waits in a cookie. The
 * admin client gets the session after the `#`, where the server cannot read it.
 */
export function createSupabaseMagicLinkSender(): MagicLinkSender {
  return {
    async send({ email, redirectTo, profile }) {
      const supabase = await createSupabaseServerClient();
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: redirectTo,
          ...(profile !== undefined ? { data: profile } : {}),
        },
      });

      return { error: error ?? null };
    },
  };
}

export function createMagicLinkService(): MagicLinkService {
  return new MagicLinkService(
    createSupabaseMagicLinkSender(),
    `${env.NEXT_PUBLIC_APP_URL}/auth/callback`,
  );
}

export function normalizeEmail(value: string): string | null {
  const trimmed = value.trim().toLowerCase();

  return trimmed.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : null;
}
