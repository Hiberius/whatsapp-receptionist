import type { MetadataRoute } from 'next';

import { SITE_URL } from '@/lib/brand';

const PUBLIC_PATHS = ['/', '/contact', '/legal/privacy', '/legal/terms'];

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.map((path) => ({ url: new URL(path, SITE_URL).toString() }));
}
