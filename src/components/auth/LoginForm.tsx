'use client';

import { FormFeedback } from '@/components/forms/FormFeedback';
import { useApiForm } from '@/components/forms/useApiForm';

export function LoginForm() {
  // The same sentence whether or not the account exists, so nobody can use this
  // form to find out who has one.
  const { state, onSubmit } = useApiForm({
    endpoint: '/api/auth/magic-link',
    successMessage:
      'If that address has an account, the link is on its way. Check the spam folder too.',
  });
  const isSending = state.status === 'submitting';

  return (
    <form onSubmit={onSubmit} className="stack" noValidate>
      <FormFeedback state={state} id="login-feedback" />
      <div className="field">
        <label htmlFor="email" className="label">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          className="input"
          aria-describedby="email-help"
          disabled={isSending}
        />
        <p className="help" id="email-help">
          We email you a link. There is no password to remember.
        </p>
      </div>
      <div>
        <button type="submit" className="button" disabled={isSending}>
          {isSending ? 'Sending' : 'Email me a link'}
        </button>
      </div>
    </form>
  );
}
