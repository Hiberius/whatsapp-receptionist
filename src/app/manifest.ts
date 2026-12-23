import type { MetadataRoute } from 'next';

import { PRODUCT_NAME } from '@/lib/brand';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: PRODUCT_NAME,
    short_name: 'Receptionist',
    description: 'An open-source AI receptionist for WhatsApp.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#f6f4f1',
    theme_color: '#1d1a1e',
    lang: 'en',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
