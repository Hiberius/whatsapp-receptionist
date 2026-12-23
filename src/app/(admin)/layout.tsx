import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Wordmark } from '@/components/ui/Wordmark';
import { requireSuperAdminOrRedirect } from '@/lib/auth/guards';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The check lives here so that every page added below is protected too. */
export default async function AdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  await requireSuperAdminOrRedirect();

  return (
    <>
      <header className="site-head">
        <div className="site-width">
          <Wordmark href="/admin" />
          <nav className="site-nav" aria-label="Administration">
            <Link href="/admin">Businesses</Link>
            <Link href="/admin/system">System</Link>
            <Link href="/dashboard" className="site-nav-extra">
              My dashboard
            </Link>
          </nav>
        </div>
      </header>
      <main id="main" className="site-width" style={{ paddingBlock: '2.5rem 6rem' }}>
        {children}
      </main>
    </>
  );
}
