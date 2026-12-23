import type { Metadata } from 'next';
import Link from 'next/link';

import { LoginForm } from '@/components/auth/LoginForm';

export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false, follow: false },
};

/** Codes set by `/auth/callback` when a link does not work. */
const LINK_PROBLEMS: Readonly<Record<string, string>> = {
  invalid_link:
    'That link has expired, was already used, or was opened in a different browser. Ask for a new one here.',
  incomplete_link: 'That link is incomplete. Open it from the email, or ask for a new one.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { error } = await searchParams;
  const problem = typeof error === 'string' ? LINK_PROBLEMS[error] : undefined;

  return (
    <div className="stack stack-loose">
      <h1>Sign in</h1>
      {problem ? (
        <p className="notice notice-call" role="alert">
          {problem}
        </p>
      ) : null}
      <LoginForm />
      <p>
        No account yet? <Link href="/register">Create one</Link>
      </p>
    </div>
  );
}
