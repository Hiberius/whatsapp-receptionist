'use server';

import { redirect } from 'next/navigation';

import { logger } from '@/lib/logging/logger';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut({ scope: 'local' });

  if (error) {
    logger.warn({ err: error }, 'Sign-out: the provider returned an error');
  }

  redirect('/login');
}
