import type { Metadata, Viewport } from 'next';
import { Funnel_Display, Funnel_Sans } from 'next/font/google';
import type { ReactNode } from 'react';

import { MAKER, PRODUCT_NAME, SITE_URL } from '@/lib/brand';

import '@/styles/globals.css';

const sans = Funnel_Sans({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-funnel-sans',
});

const display = Funnel_Display({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-funnel-display',
});

/**
 * The CSP allows only scripts that carry the nonce of the request. A page built
 * ahead of time has none, so the browser would block its scripts and every form
 * on it would be dead. `next dev` does not show the problem.
 */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: PRODUCT_NAME, template: `%s · ${PRODUCT_NAME}` },
  description: 'An open-source AI receptionist for WhatsApp.',
  applicationName: PRODUCT_NAME,
  authors: [{ name: MAKER.name, url: 'https://generationl.agency' }],
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: { type: 'website', siteName: PRODUCT_NAME, locale: 'en_US' },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = {
  themeColor: '#f6f4f1',
  colorScheme: 'light',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body>
        <a href="#main" className="skip-link">
          Skip to the content
        </a>
        {children}
      </body>
    </html>
  );
}
