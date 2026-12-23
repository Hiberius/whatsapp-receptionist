import { redirect } from 'next/navigation';

import {
  requireAuthenticatedUser,
  requireSession,
  type AuthenticatedUser,
  type AuthSession,
} from '@/lib/auth/session';
import { isSuperAdmin } from '@/lib/auth/super-admin';

/**
 * Guards for layouts and pages.
 *
 * `requireSession` and `requireSuperAdmin` throw, which is right in a route
 * handler: it becomes a 401 or a 403. In a page the same throw would show an
 * error screen to someone who only needs to sign in, so here we redirect.
 *
 * `redirect()` works by throwing, so it must be called outside the `try`: a
 * generic `catch` would swallow it.
 */
export async function requireSessionOrRedirect(): Promise<AuthSession> {
  try {
    return await requireSession();
  } catch {
    // Signed in, but the business is not there yet: signing in again would only
    // lead back here. Onboarding checks the sign-in on its own.
    redirect((await isSignedIn()) ? '/onboarding' : '/login');
  }
}

async function isSignedIn(): Promise<boolean> {
  try {
    await requireAuthenticatedUser();
    return true;
  } catch {
    return false;
  }
}

export async function requireSuperAdminOrRedirect(): Promise<AuthenticatedUser> {
  let user: AuthenticatedUser;

  try {
    user = await requireAuthenticatedUser();
  } catch {
    redirect('/login');
  }

  if (!isSuperAdmin(user)) {
    // Someone who is signed in but not a super admin should not even learn
    // that this panel exists.
    redirect('/dashboard');
  }

  return user;
}
