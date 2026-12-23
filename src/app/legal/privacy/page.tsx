import type { Metadata } from 'next';

import { SitePage } from '@/components/site/SitePage';
import { TemplateNotice } from '@/components/site/TemplateNotice';
import { RETENTION_POLICY } from '@/server/gdpr/data-retention';

export const metadata: Metadata = {
  title: 'Privacy policy',
  alternates: { canonical: '/legal/privacy' },
};

/** Services the code talks to. Each one only if this installation is set up for it. */
const PROCESSORS = [
  { name: 'Supabase', use: 'Database, sign-in and voice recordings' },
  { name: '360dialog and Meta', use: 'Receiving and sending WhatsApp messages' },
  { name: 'Anthropic', use: 'Understanding messages and writing replies' },
  { name: 'ElevenLabs', use: 'Transcribing voice notes' },
  { name: 'OpenAI', use: 'Searching the notes written by the business' },
  { name: 'Google Calendar', use: 'Free and busy times, and appointments' },
  { name: 'Stripe', use: 'Payments. We never see card numbers' },
  { name: 'Resend', use: 'Emails sent by this app' },
  { name: 'Upstash', use: 'Counting requests, to stop abuse' },
] as const;

export default function PrivacyPage() {
  return (
    <SitePage title="Privacy policy">
      <div className="prose">
        <TemplateNotice />

        <h2>Who is responsible</h2>
        <p>
          [Company name], [address], [privacy email], runs this installation and is responsible for
          the accounts of the businesses that use it. For the conversations between a business and
          its customers, the business is responsible, and [Company name] works on its behalf.
        </p>

        <h2>What is stored</h2>
        <ul>
          <li>Of a business: name, contact details, services, prices, hours and notes.</li>
          <li>Of the people who work there: name, email and what they change.</li>
          <li>
            Of its customers: phone number, WhatsApp name, messages, voice notes with their
            transcription, and appointments.
          </li>
          <li>Technical logs, with phone numbers, emails and tax codes removed.</li>
        </ul>

        <h2>What it is used for</h2>
        <p>
          To answer messages, take appointments and send reminders, to send invoices, and to keep
          the service safe. It is not sold and not used for advertising.
        </p>

        <h2>Who else handles it</h2>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Service</th>
              <th scope="col">What for</th>
            </tr>
          </thead>
          <tbody>
            {PROCESSORS.map((processor) => (
              <tr key={processor.name}>
                <td>{processor.name}</td>
                <td>{processor.use}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>[Say which of these you use, and in which country each one keeps the data.]</p>

        <h2 id="retention">Retention</h2>
        <ul>
          <li>
            Conversations: {RETENTION_POLICY.conversationsMonths} months from the last message.
          </li>
          <li>Voice recordings: {RETENTION_POLICY.voiceDays} days. The transcription stays.</li>
          <li>Technical logs: {RETENTION_POLICY.technicalLogsMonths} months.</li>
          <li>
            After a business asks to delete its account: 30 days, in case it changes its mind. Then
            everything is erased.
          </li>
        </ul>
        <p>A job deletes what has expired every night.</p>

        <h2>Cookies</h2>
        <p>
          Only the ones that keep you signed in. There is no analytics and no advertising, so there
          is no banner.
        </p>

        <h2>Your rights</h2>
        <p>
          You can ask to see, correct, receive or erase your data, and to object to its use. If you
          wrote to a business on WhatsApp, ask that business. Otherwise write to [privacy email].
          You can also complain to the data protection authority of your country.
        </p>
      </div>
    </SitePage>
  );
}
