import Link from 'next/link';

import { MAKER, PRODUCT_NAME, REPOSITORY_URL } from '@/lib/brand';

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="site-width">
        <p>
          {PRODUCT_NAME}, by <a href={MAKER.url}>{MAKER.name}</a>
        </p>
        <nav aria-label="Footer">
          <a href={REPOSITORY_URL}>GitHub</a>
          <Link href="/contact">Contact</Link>
          <Link href="/status">Status</Link>
          <Link href="/legal/privacy">Privacy</Link>
          <Link href="/legal/terms">Terms</Link>
        </nav>
      </div>
    </footer>
  );
}
