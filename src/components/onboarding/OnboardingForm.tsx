'use client';

import { useEffect, useState } from 'react';

import { FormFeedback } from '@/components/forms/FormFeedback';
import { useApiForm } from '@/components/forms/useApiForm';
import { BUSINESS_TYPES } from '@/lib/business-types';
import { currencyForLocale, type RegionChoice } from '@/lib/i18n/regions';

interface OnboardingFormProps {
  readonly businessName: string;
  readonly businessType: string;
  readonly locales: readonly RegionChoice[];
  readonly currencies: readonly RegionChoice[];
  readonly timezones: readonly string[];
}

export function OnboardingForm({
  businessName,
  businessType,
  locales,
  currencies,
  timezones,
}: OnboardingFormProps) {
  const [locale, setLocale] = useState('en-US');
  const [currency, setCurrency] = useState(currencyForLocale(locale));
  const [timezone, setTimezone] = useState('UTC');
  const { state, onSubmit } = useApiForm({
    endpoint: '/api/onboarding/tenant',
    successMessage: 'Done.',
    redirectTo: '/dashboard',
    keepValues: true,
    buildBody: (formData) => {
      const language = String(formData.get('locale'));

      return {
        tenantName: String(formData.get('business_name') ?? ''),
        businessType: String(formData.get('business_type') ?? '') || null,
        defaultLocale: language,
        country: language.slice(-2),
        currency: String(formData.get('currency')),
        timezone: String(formData.get('timezone')),
      };
    },
  });
  const isSaving = state.status === 'submitting';

  // The browser already knows both. Read after loading, as the server does not.
  useEffect(() => {
    const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const browserLocale = navigator.language;

    if (timezones.includes(browserZone)) setTimezone(browserZone);
    if (locales.some((choice) => choice.value === browserLocale)) {
      setLocale(browserLocale);
      setCurrency(currencyForLocale(browserLocale));
    }
  }, [locales, timezones]);

  return (
    <form onSubmit={onSubmit} className="stack" noValidate>
      <FormFeedback state={state} id="onboarding-feedback" />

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
          defaultValue={businessName}
          disabled={isSaving}
        />
      </div>

      <div className="field">
        <label htmlFor="business_type" className="label">
          What do you do?
        </label>
        <select
          id="business_type"
          name="business_type"
          className="select"
          defaultValue={businessType}
          disabled={isSaving}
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
        <label htmlFor="locale" className="label">
          Language of your customers
        </label>
        <select
          id="locale"
          name="locale"
          className="select"
          value={locale}
          onChange={(event) => {
            setLocale(event.target.value);
            setCurrency(currencyForLocale(event.target.value));
          }}
          aria-describedby="locale-help"
          disabled={isSaving}
        >
          {locales.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
        <p className="help" id="locale-help">
          Someone who writes in the other language is answered in theirs.
        </p>
      </div>

      <div className="field-pair">
        <div className="field">
          <label htmlFor="currency" className="label">
            Currency
          </label>
          <select
            id="currency"
            name="currency"
            className="select"
            value={currency}
            onChange={(event) => setCurrency(event.target.value)}
            disabled={isSaving}
          >
            {currencies.map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="timezone" className="label">
            Time zone
          </label>
          <select
            id="timezone"
            name="timezone"
            className="select"
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
            disabled={isSaving}
          >
            {timezones.map((zone) => (
              <option key={zone} value={zone}>
                {zone.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <button type="submit" className="button" disabled={isSaving}>
          {isSaving ? 'Saving' : 'Continue'}
        </button>
      </div>
    </form>
  );
}
