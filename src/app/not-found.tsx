import type { Metadata } from 'next';
import Link from 'next/link';

import { SitePage } from '@/components/site/SitePage';

export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <SitePage title="There is nothing at this address" intro="The link may be old, or mistyped.">
      <div className="row">
        <Link href="/dashboard" className="button">
          Open the dashboard
        </Link>
        <Link href="/">Go to the home page</Link>
      </div>
    </SitePage>
  );
}
