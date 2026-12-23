'use client';

import { type ApiFormState } from './useApiForm';

/**
 * Says how sending went. The element is always in the page, because screen
 * readers only announce changes inside a region they already know.
 */
export function FormFeedback({ state, id }: { readonly state: ApiFormState; readonly id: string }) {
  const isError = state.status === 'error';
  const className =
    state.message === null ? 'sr-only' : `notice ${isError ? 'notice-call' : 'notice-good'}`;

  return (
    <div
      id={id}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={className}
    >
      {state.message}
    </div>
  );
}
