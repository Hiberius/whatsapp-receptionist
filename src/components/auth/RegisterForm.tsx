'use client';

import { FormFeedback } from '@/components/forms/FormFeedback';
import { useApiForm } from '@/components/forms/useApiForm';
import { BUSINESS_TYPES } from '@/lib/business-types';

export function RegisterForm() {
  const { state, onSubmit } = useApiForm({
    endpoint: '/api/auth/sign-up',
    successMessage: 'Check your email: the link we sent opens your new account.',
  });
  const isSending = state.status === 'submitting';

  return (
    <form onSubmit={onSubmit} className="stack" noValidate>
      <FormFeedback state={state} id="register-feedback" />

      <div className="field">
        <label htmlFor="business_name" className="label">
          Business name
        </label>
        <input
          id="business_name"
          name="business_name"
          type="text"
          autoComplete="organization"
          required
          minLength={2}
          maxLength={120}
          className="input"
          disabled={isSending}
        />
      </div>

      <div className="field">
        <label htmlFor="vertical" className="label">
          What do you do?
        </label>
        <select
          id="vertical"
          name="vertical"
          required
          className="select"
          defaultValue=""
          disabled={isSending}
        >
          <option value="" disabled>
            Choose one
          </option>
          {BUSINESS_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>
      </div>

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
          maxLength={254}
          className="input"
          aria-describedby="email-help"
          disabled={isSending}
        />
        <p className="help" id="email-help">
          You sign in with this address, through a link. No password.
        </p>
      </div>

      <div>
        <button type="submit" className="button" disabled={isSending}>
          {isSending ? 'Sending' : 'Create account'}
        </button>
      </div>
      <p className="help">
        By creating an account you accept the <a href="/legal/terms">terms</a> and the{' '}
        <a href="/legal/privacy">privacy policy</a>.
      </p>
    </form>
  );
}
