'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { FormFeedback } from '@/components/forms/FormFeedback';
import { useApiForm } from '@/components/forms/useApiForm';

export interface BusinessView {
  readonly studioName: string;
  readonly assistantName: string;
  readonly address: string;
  readonly city: string;
  readonly phone: string;
  readonly email: string;
  readonly timezone: string;
  readonly defaultLocale: string;
  readonly currency: string;
  readonly humanEscalationEmail: string;
  readonly autoReplyEnabled: boolean;
  readonly aiDisclosureEnabled: boolean;
  readonly voiceMessagesEnabled: boolean;
  readonly bookingMinLeadMinutes: number;
  readonly bookingMaxDaysAhead: number;
  readonly bookingBufferMinutes: number;
}

export interface Choice {
  readonly value: string;
  readonly label: string;
}

interface BusinessFormProps {
  readonly business: BusinessView;
  readonly canManage: boolean;
  readonly timezones: readonly string[];
  readonly locales: readonly Choice[];
  readonly currencies: readonly Choice[];
}

const SWITCHES = [
  {
    name: 'autoReplyEnabled',
    label: 'Reply to customers automatically',
    help: 'Off: messages arrive and are filed, and nobody answers until you do.',
  },
  {
    name: 'aiDisclosureEnabled',
    label: 'Say that it is an assistant',
    help: 'Once at the start of each conversation. Several countries require it.',
  },
  {
    name: 'voiceMessagesEnabled',
    label: 'Listen to voice notes',
    help: 'They are transcribed with ElevenLabs, then answered in writing.',
  },
] as const;

export function BusinessForm({
  business,
  canManage,
  timezones,
  locales,
  currencies,
}: BusinessFormProps) {
  const router = useRouter();
  const { state, onSubmit } = useApiForm({
    endpoint: '/api/settings/tenant',
    method: 'PATCH',
    successMessage: 'Saved. It applies from the next message.',
    keepValues: true,
    buildBody: toPatch,
  });
  const isSaving = state.status === 'submitting';

  useEffect(() => {
    if (state.status === 'success') {
      router.refresh();
    }
  }, [state.status, router]);

  return (
    <form onSubmit={onSubmit} style={{ maxWidth: '44rem' }}>
      <fieldset disabled={!canManage || isSaving} className="stack stack-loose">
        <FormFeedback state={state} id="business-feedback" />

        <section className="stack" aria-labelledby="replies-title">
          <h2 id="replies-title">Replies</h2>
          {SWITCHES.map((item) => (
            <label key={item.name} className="choice">
              <input type="checkbox" name={item.name} defaultChecked={business[item.name]} />
              <span>
                <span className="label">{item.label}</span>
                <span className="help" style={{ display: 'block' }}>
                  {item.help}
                </span>
              </span>
            </label>
          ))}
          <div className="field-pair">
            <TextField
              name="assistantName"
              label="Name of the assistant"
              value={business.assistantName}
              required
            />
            <TextField
              name="humanEscalationEmail"
              type="email"
              label="Who to email when a person is needed"
              value={business.humanEscalationEmail}
            />
          </div>
        </section>

        <section className="stack" aria-labelledby="business-title">
          <h2 id="business-title">Your business</h2>
          <p className="muted">Customers who ask get exactly what you write here.</p>
          <TextField name="studioName" label="Name" value={business.studioName} required />
          <div className="field-pair">
            <TextField name="address" label="Address" value={business.address} />
            <TextField name="city" label="City" value={business.city} />
          </div>
          <div className="field-pair">
            <TextField name="phone" type="tel" label="Phone" value={business.phone} />
            <TextField name="email" type="email" label="Email" value={business.email} />
          </div>
        </section>

        <section className="stack" aria-labelledby="booking-title">
          <h2 id="booking-title">Appointments</h2>
          <div className="field-pair">
            <NumberField
              name="bookingMinLeadMinutes"
              label="Minutes of notice"
              value={business.bookingMinLeadMinutes}
              max={10080}
            />
            <NumberField
              name="bookingBufferMinutes"
              label="Minutes between two"
              value={business.bookingBufferMinutes}
              max={240}
            />
            <NumberField
              name="bookingMaxDaysAhead"
              label="Days people can book ahead"
              value={business.bookingMaxDaysAhead}
              min={1}
              max={365}
            />
          </div>
        </section>

        <section className="stack" aria-labelledby="region-title">
          <h2 id="region-title">Language and region</h2>
          <div className="field-pair">
            <SelectField
              name="defaultLocale"
              label="Language"
              value={business.defaultLocale}
              choices={locales}
            />
            <SelectField
              name="currency"
              label="Currency"
              value={business.currency}
              choices={currencies}
            />
            <SelectField
              name="timezone"
              label="Time zone"
              value={business.timezone}
              choices={timezones.map((value) => ({ value, label: value.replaceAll('_', ' ') }))}
            />
          </div>
        </section>

        {canManage ? (
          <div>
            <button type="submit" className="button">
              {isSaving ? 'Saving' : 'Save'}
            </button>
          </div>
        ) : (
          <p className="help">Only an owner or an admin can change these.</p>
        )}
      </fieldset>
    </form>
  );
}

/** Empty optional fields are cleared, not saved as empty text. */
function toPatch(formData: FormData): Record<string, unknown> {
  const text = (name: string) => String(formData.get(name) ?? '').trim();
  const optional = (name: string) => text(name) || null;
  const whole = (name: string) => Math.trunc(Number(text(name)));

  return {
    studioName: text('studioName'),
    name: text('studioName'),
    assistantName: text('assistantName'),
    address: optional('address'),
    city: optional('city'),
    phone: optional('phone'),
    email: optional('email'),
    humanEscalationEmail: optional('humanEscalationEmail'),
    timezone: text('timezone'),
    defaultLocale: text('defaultLocale'),
    currency: text('currency'),
    bookingMinLeadMinutes: whole('bookingMinLeadMinutes'),
    bookingBufferMinutes: whole('bookingBufferMinutes'),
    bookingMaxDaysAhead: whole('bookingMaxDaysAhead'),
    ...Object.fromEntries(SWITCHES.map((item) => [item.name, formData.get(item.name) === 'on'])),
  };
}

interface FieldProps {
  readonly name: string;
  readonly label: string;
}

function TextField({
  name,
  label,
  value,
  type = 'text',
  required = false,
}: FieldProps & {
  readonly value: string;
  readonly type?: 'text' | 'email' | 'tel';
  readonly required?: boolean;
}) {
  return (
    <div className="field">
      <label htmlFor={name} className="label">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        className="input"
        defaultValue={value}
        required={required}
        minLength={required ? 2 : undefined}
        maxLength={120}
      />
    </div>
  );
}

function NumberField({
  name,
  label,
  value,
  min = 0,
  max,
}: FieldProps & { readonly value: number; readonly min?: number; readonly max: number }) {
  return (
    <div className="field">
      <label htmlFor={name} className="label">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type="number"
        inputMode="numeric"
        className="input"
        defaultValue={value}
        min={min}
        max={max}
        required
      />
    </div>
  );
}

function SelectField({
  name,
  label,
  value,
  choices,
}: FieldProps & { readonly value: string; readonly choices: readonly Choice[] }) {
  const isListed = choices.some((choice) => choice.value === value);

  return (
    <div className="field">
      <label htmlFor={name} className="label">
        {label}
      </label>
      <select id={name} name={name} className="select" defaultValue={value}>
        {isListed ? null : <option value={value}>{value}</option>}
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
    </div>
  );
}
