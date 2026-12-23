import type { Metadata } from 'next';

import { SitePage } from '@/components/site/SitePage';
import { TemplateNotice } from '@/components/site/TemplateNotice';
import { REPOSITORY_URL } from '@/lib/brand';

export const metadata: Metadata = {
  title: 'Terms of service',
  alternates: { canonical: '/legal/terms' },
};

export default function TermsPage() {
  return (
    <SitePage title="Terms of service">
      <div className="prose">
        <TemplateNotice />

        <h2>What this is</h2>
        <p>
          [Company name] runs this service, which answers WhatsApp messages and takes appointments
          on behalf of a business. The software is open source: the{' '}
          <a href={`${REPOSITORY_URL}/blob/main/LICENSE`}>MIT licence</a> covers the code, these
          terms cover the service.
        </p>

        <h2>Your account</h2>
        <p>
          You sign in with your email. You are responsible for who can read that mailbox, and for
          the prices, hours and notes you enter: the assistant repeats them to your customers.
        </p>

        <h2>The assistant can be wrong</h2>
        <p>
          Replies are written by an AI model. It is told to stay within what you entered and to call
          a person for emergencies and delicate matters, but it can misunderstand. Do not use it for
          medical, legal or financial advice, and read the conversations it hands over.
        </p>

        <h2>WhatsApp rules</h2>
        <p>
          You must follow the WhatsApp Business policies, write only to people who expect it, and
          respect those who ask to stop. We may suspend an account that does not.
        </p>

        <h2>Prices and payments</h2>
        <p>[Your prices, how they change, and how refunds work.] Payments go through Stripe.</p>

        <h2>Leaving</h2>
        <p>
          You can cancel at any time and ask for a copy of your data. After a request to delete the
          account there are 30 days to change your mind, then everything is erased.
        </p>

        <h2>Responsibility and law</h2>
        <p>[Your limits of liability, the law that applies and the competent court.]</p>
      </div>
    </SitePage>
  );
}
