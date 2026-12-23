import Link from 'next/link';

import { Wordmark } from '@/components/ui/Wordmark';
import { REPOSITORY_URL } from '@/lib/brand';

export function SiteHeader() {
  return (
    <header className="site-head">
      <div className="site-width">
        <Wordmark />
        <nav className="site-nav" aria-label="Main">
          <a href={REPOSITORY_URL} className="site-nav-extra">
            GitHub
          </a>
          <Link href="/#hire" className="site-nav-extra">
            Hire us
          </Link>
          <Link href="/login" className="button button-quiet button-small">
            Sign in
          </Link>
        </nav>
      </div>
    </header>
  );
}
