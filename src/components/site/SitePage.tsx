import type { ReactNode } from 'react';

import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

interface SitePageProps {
  readonly title: string;
  readonly intro?: ReactNode;
  readonly children: ReactNode;
}

/** A plain public page: header, one column of text, footer. */
export function SitePage({ title, intro, children }: SitePageProps) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="site-width" style={{ paddingTop: 'clamp(2.5rem, 6vw, 5rem)' }}>
        <header style={{ marginBottom: '2.5rem' }}>
          <h1 style={{ fontSize: 'clamp(2.125rem, 1.4rem + 2.6vw, 3.25rem)' }}>{title}</h1>
          {intro ? (
            <p className="lead" style={{ marginTop: '1rem' }}>
              {intro}
            </p>
          ) : null}
        </header>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
