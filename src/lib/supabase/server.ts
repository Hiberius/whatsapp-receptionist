import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';

import { getSecureCookieOptions } from '@/lib/auth/cookie-options';
import { env } from '@/lib/env';

/**
 * Supabase client for the server, with our cookie defaults.
 *
 * `@supabase/ssr` writes cookies with `httpOnly: false`, so a script in the
 * page could read the refresh token. Our options are spread last and win.
 */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          const supabaseOptions = (options ?? {}) as CookieOptions;
          // I default sicuri vincono sui valori passati da Supabase per
          // evitare downgrade di httpOnly/secure/sameSite.
          const merged: CookieOptions = {
            ...supabaseOptions,
            ...getSecureCookieOptions(),
          };
          cookieStore.set(name, value, merged);
        });
      },
    },
  });
}
