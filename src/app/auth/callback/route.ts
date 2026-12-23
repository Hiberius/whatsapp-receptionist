import { type NextRequest, NextResponse } from 'next/server';

import { safeDestination } from '@/lib/auth/safe-destination';
import { env } from '@/lib/env';
import { logger } from '@/lib/logging/logger';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Where the link in the email lands.
 *
 * Supabase delivers the session in one of two ways, depending on the settings
 * of the project: `?code=` (PKCE) or `?token_hash=&type=`. Both are handled.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams } = request.nextUrl;

  const next = safeDestination(searchParams.get('next'));

  // Expired or used links come back as an error in the query string.
  const providerError = searchParams.get('error_description') ?? searchParams.get('error');
  if (providerError) {
    logger.warn({ providerError }, 'Sign-in link refused by the provider');
    return goTo(loginWithError('invalid_link'));
  }

  const supabase = await createSupabaseServerClient();

  const code = searchParams.get('code');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      logger.warn({ err: error }, 'Sign-in code could not be exchanged for a session');
      return goTo(loginWithError('invalid_link'));
    }
    return goTo(next);
  }

  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type');
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as 'magiclink' | 'signup' | 'email' | 'recovery' | 'invite',
    });
    if (error) {
      logger.warn({ err: error }, 'Sign-in token could not be verified');
      return goTo(loginWithError('invalid_link'));
    }
    return goTo(next);
  }

  logger.warn('Sign-in link without code or token');
  return goTo(loginWithError('incomplete_link'));
}

/**
 * Redirects on the public address. The one in the request is the internal
 * address of the server when a proxy stands in front of it.
 */
function goTo(path: string): NextResponse {
  return NextResponse.redirect(new URL(path, env.NEXT_PUBLIC_APP_URL));
}

function loginWithError(reason: string): string {
  return `/login?error=${encodeURIComponent(reason)}`;
}
