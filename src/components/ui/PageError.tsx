'use client';

interface PageErrorProps {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}

export function PageError({ error, reset }: PageErrorProps) {
  return (
    <div className="empty" role="alert">
      <h1>This page did not load</h1>
      <p style={{ marginTop: '0.5rem' }}>
        The fault is ours, and nothing you did was lost. Try again in a moment.
      </p>
      <div className="row">
        <button type="button" onClick={reset} className="button">
          Try again
        </button>
        <a href="/status">System status</a>
      </div>
      {error.digest ? (
        <p className="small" style={{ marginTop: '1.5rem' }}>
          If you write to support, include this code: {error.digest}
        </p>
      ) : null}
    </div>
  );
}
