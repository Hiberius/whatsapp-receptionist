import Link from 'next/link';

interface LoadFailedProps {
  /** What could not be read, as in "the calendar". */
  readonly what: string;
  readonly retryHref: string;
}

/** A read failed. Says that nothing was lost, and where to look. */
export function LoadFailed({ what, retryHref }: LoadFailedProps) {
  return (
    <section className="empty" role="alert">
      <h2>We could not load {what}</h2>
      <p>Nothing was changed or lost: the database did not answer. Try again in a moment.</p>
      <div className="row">
        <a href={retryHref} className="button">
          Try again
        </a>
        <Link href="/status">System status</Link>
      </div>
    </section>
  );
}
