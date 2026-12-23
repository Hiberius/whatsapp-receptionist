import type { MetadataRoute } from 'next';

import { SITE_URL } from '@/lib/brand';

/** Everything behind a sign-in. The rest is public. */
const PRIVATE_PATHS = [
  '/api/',
  '/admin',
  '/auth/',
  '/billing',
  '/calendar',
  '/conversations',
  '/dashboard',
  '/knowledge',
  '/onboarding',
  '/settings',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: PRIVATE_PATHS },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
