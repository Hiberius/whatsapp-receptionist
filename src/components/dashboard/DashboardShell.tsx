import Link from 'next/link';
import type { ReactNode } from 'react';

import { MAKER, PRODUCT_NAME } from '@/lib/brand';
import { signOut } from '@/server/auth/sign-out';

import { DashboardNav } from './DashboardNav';

interface DashboardShellProps {
  readonly businessName: string;
  readonly waitingCount: number;
  readonly children: ReactNode;
}

export function DashboardShell({ businessName, waitingCount, children }: DashboardShellProps) {
  return (
    <div className="shell">
      <div className="shell-side">
        <Link href="/dashboard" className="shell-business" style={{ textDecoration: 'none' }}>
          <strong>{businessName}</strong>
          <span>{PRODUCT_NAME}</span>
        </Link>

        <DashboardNav waitingCount={waitingCount} />

        <div className="shell-foot">
          <form action={signOut}>
            <button type="submit" className="button-text">
              Sign out
            </button>
          </form>
          <p>
            By <a href={MAKER.url}>{MAKER.name}</a>
          </p>
        </div>
      </div>

      <main id="main" className="shell-main">
        {children}
      </main>
    </div>
  );
}
