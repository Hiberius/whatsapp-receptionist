import Link from 'next/link';

import { PRODUCT_NAME } from '@/lib/brand';

import { Mark } from './Mark';

export function Wordmark({ href = '/' }: { readonly href?: string }) {
  return (
    <Link href={href} className="wordmark">
      <Mark />
      {PRODUCT_NAME}
    </Link>
  );
}
