'use client';

import { PageError } from '@/components/ui/PageError';

export default function RootError(props: {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}) {
  return (
    <main id="main" className="site-width" style={{ paddingTop: '5rem' }}>
      <PageError {...props} />
    </main>
  );
}
