import Link from 'next/link';

export function BackToSettings() {
  return (
    <p style={{ marginBottom: '1rem' }}>
      <Link href="/settings">All settings</Link>
    </p>
  );
}
