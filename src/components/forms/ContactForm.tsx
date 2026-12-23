'use client';

import { FormFeedback } from './FormFeedback';
import { useApiForm } from './useApiForm';

const TOPICS = [
  { value: 'support', label: 'I need help' },
  { value: 'sales', label: 'I want to use it for my business' },
  { value: 'agency', label: 'I want to offer it to my clients' },
  { value: 'press', label: 'I am writing about it' },
  { value: 'other', label: 'Something else' },
] as const;

export function ContactForm() {
  const { state, onSubmit } = useApiForm({
    endpoint: '/api/contact',
    successMessage: 'Sent. The answer will come to the address you gave us.',
    buildBody: (formData) => ({
      name: String(formData.get('name') ?? ''),
      email: String(formData.get('email') ?? ''),
      company: String(formData.get('company') ?? '').trim() || null,
      topic: String(formData.get('topic') ?? ''),
      message: String(formData.get('message') ?? ''),
      consent: formData.get('consent') === 'on',
    }),
  });
  const isSending = state.status === 'submitting';

  return (
    <form onSubmit={onSubmit} noValidate>
      <fieldset disabled={isSending} className="stack">
        <FormFeedback state={state} id="contact-feedback" />

        <div className="field-pair">
          <div className="field">
            <label htmlFor="name" className="label">
              Name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              required
              maxLength={120}
              className="input"
            />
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
              required
              maxLength={254}
              className="input"
            />
          </div>
        </div>

        <div className="field-pair">
          <div className="field">
            <label htmlFor="company" className="label">
              Business, if you have one
            </label>
            <input
              id="company"
              name="company"
              type="text"
              autoComplete="organization"
              maxLength={160}
              className="input"
            />
          </div>
          <div className="field">
            <label htmlFor="topic" className="label">
              What is it about?
            </label>
            <select id="topic" name="topic" required className="select" defaultValue="support">
              {TOPICS.map((topic) => (
                <option key={topic.value} value={topic.value}>
                  {topic.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="message" className="label">
            Message
          </label>
          <textarea
            id="message"
            name="message"
            rows={7}
            required
            maxLength={5000}
            className="textarea"
          />
        </div>

        <label className="choice">
          <input type="checkbox" name="consent" required />
          <span>
            You may keep my details to answer me, as the <a href="/legal/privacy">privacy policy</a>{' '}
            says.
          </span>
        </label>

        <div>
          <button type="submit" className="button">
            {isSending ? 'Sending' : 'Send'}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
