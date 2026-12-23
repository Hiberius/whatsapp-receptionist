import { type NextRequest, NextResponse } from 'next/server';

import { logger } from '@/lib/logging/logger';
import { safeDestination } from '@/lib/auth/safe-destination';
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
  const { searchParams, origin } = request.nextUrl;

  const next = safeDestination(searchParams.get('next'));

  // Expired or used links come back as an error in the query string.
  const providerError = searchParams.get('error_description') ?? searchParams.get('error');
  if (providerError) {
    logger.warn({ providerError }, 'Sign-in link refused by the provider');
    return NextResponse.redirect(new URL(loginWithError('invalid_link'), origin));
  }

  const supabase = await createSupabaseServerClient();

  const code = searchParams.get('code');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      logger.warn({ err: error }, 'Sign-in code could not be exchanged for a session');
      return NextResponse.redirect(new URL(loginWithError('invalid_link'), origin));
    }
    return NextResponse.redirect(new URL(next, origin));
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
      return NextResponse.redirect(new URL(loginWithError('invalid_link'), origin));
    }
    return NextResponse.redirect(new URL(next, origin));
  }

  logger.warn('Sign-in link without code or token');
  return NextResponse.redirect(new URL(loginWithError('incomplete_link'), origin));
}

function loginWithError(reason: string): string {
  return `/login?error=${encodeURIComponent(reason)}`;
}
