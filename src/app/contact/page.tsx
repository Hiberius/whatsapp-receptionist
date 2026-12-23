import type { Metadata } from 'next';

import { ContactForm } from '@/components/forms/ContactForm';
import { SitePage } from '@/components/site/SitePage';
import { MAKER, REPOSITORY_URL } from '@/lib/brand';

export const metadata: Metadata = {
  title: 'Contact',
  description: 'Write to the people who run this installation.',
  alternates: { canonical: '/contact' },
};

export default function ContactPage() {
  return (
    <SitePage title="Write to us">
      <div className="columns">
        <ContactForm />
        <aside className="stack stack-loose">
          <div>
            <h2>About the software</h2>
            <p className="muted" style={{ marginTop: '0.25rem' }}>
              Bugs and ideas are best on <a href={`${REPOSITORY_URL}/issues`}>GitHub</a>, where
              everyone can see the answer.
            </p>
          </div>
          <div>
            <h2>Want one like this?</h2>
            <p className="muted" style={{ marginTop: '0.25rem' }}>
              {MAKER.name} builds and installs them. <a href={MAKER.proposalUrl}>Get a proposal</a>{' '}
              or write to <a href={`mailto:${MAKER.email}`}>{MAKER.email}</a>.
            </p>
          </div>
        </aside>
      </div>
    </SitePage>
  );
}
