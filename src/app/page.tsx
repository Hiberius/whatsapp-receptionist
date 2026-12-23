import type { Metadata } from 'next';
import { headers } from 'next/headers';

import { ChatScene } from '@/components/site/ChatScene';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { MAKER, PRODUCT_NAME, REPOSITORY_URL, SITE_URL } from '@/lib/brand';

export const metadata: Metadata = {
  title: { absolute: `${PRODUCT_NAME}: open-source AI receptionist that books appointments` },
  description:
    'An open-source AI receptionist for WhatsApp. It answers customers, quotes your prices, books appointments and hands over to a person when it should.',
  alternates: { canonical: '/' },
};

const JOBS = [
  {
    title: 'Books, moves and cancels',
    text: 'It looks at your hours, your calendar and how long the service takes, then offers times that are really free.',
  },
  {
    title: 'Quotes your prices, not its own',
    text: 'They come from your settings and your notes. An answer with any other amount in it is thrown away before the customer sees it.',
  },
  {
    title: 'Listens to voice notes',
    text: 'They are transcribed and answered in writing. If the recording is unclear, it calls a person in instead of guessing.',
  },
  {
    title: 'Sends the reminder',
    text: 'One the day before and one in the last hour, with a WhatsApp template you have had approved.',
  },
  {
    title: 'Speaks English and Italian',
    text: 'It answers in the language of the message, whatever the language of the business.',
  },
  {
    title: 'Stops when told to',
    text: 'Someone who writes STOP gets no more messages, reminders included.',
  },
] as const;

const ANSWERS = [
  {
    question: 'Is it really open source?',
    answer:
      'Yes, under the MIT license. You can run it for your own business, change it, or run it for your clients.',
  },
  {
    question: 'Can customers book without leaving WhatsApp?',
    answer:
      'Yes. They write as they normally would, choose one of the times offered, and get a confirmation in the same chat.',
  },
  {
    question: 'Are WhatsApp bots allowed?',
    answer:
      'Through the official WhatsApp Business API, yes, and that is what this uses. It never automates a personal account, which is what gets numbers blocked.',
  },
  {
    question: 'Which AI does it run on?',
    answer:
      'Claude, by Anthropic. Opus 5.6 writes the replies and Haiku 5.5 works out what the customer wants. Without an API key it still books, using fixed rules.',
  },
  {
    question: 'What does it cost to run?',
    answer:
      'The software is free. You pay for what it uses: WhatsApp through 360dialog, a Supabase database, the AI, and hosting.',
  },
] as const;

export default async function HomePage() {
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  return (
    <>
      <StructuredData nonce={nonce} />
      <SiteHeader />
      <main id="main">
        <section className="hero site-width">
          <div className="stack stack-loose">
            <h1>It is 9 pm and someone wants to book.</h1>
            <p className="lead">
              {PRODUCT_NAME} answers them. It knows your prices, your hours and your calendar, and
              it hands over to you when a person is needed. Open source, on Claude Opus 5.6.
            </p>
            <div className="row">
              <a href={REPOSITORY_URL} className="button button-large">
                Get it on GitHub
              </a>
              <a href="#hire" className="button button-quiet button-large">
                Have us set it up
              </a>
            </div>
          </div>
          <ChatScene />
        </section>

        <section className="chapter" aria-labelledby="jobs-title">
          <div className="site-width">
            <h2 id="jobs-title">What it does on its own</h2>
            <ul className="jobs">
              {JOBS.map((job) => (
                <li key={job.title}>
                  <h3>{job.title}</h3>
                  <p>{job.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="chapter handover" aria-labelledby="handover-title">
          <div className="site-width handover-grid">
            <h2 id="handover-title" className="chapter-title">
              “My tooth is bleeding and it won’t stop.”
            </h2>
            <div className="stack">
              <p className="lead">
                That one it does not answer alone. Emergencies, legal threats and anyone who asks
                for a person go straight to you: the assistant goes quiet, you get an email, and the
                conversation waits at the top of your screen.
              </p>
              <p className="lead">You reply from there. It comes back when you hand it back.</p>
            </div>
          </div>
        </section>

        <section className="chapter" aria-labelledby="answers-title">
          <div className="site-width">
            <h2 id="answers-title">Before you ask</h2>
            <dl className="answers">
              {ANSWERS.map((item) => (
                <div key={item.question}>
                  <dt>{item.question}</dt>
                  <dd>{item.answer}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="hire" className="chapter maker" aria-labelledby="hire-title">
          <div className="site-width stack stack-loose">
            <h2 id="hire-title">You do not have to install it yourself.</h2>
            <p className="lead">
              We are {MAKER.name}, and we built this. We can set it up on your number, connect it to
              the tools you already use, or build you something that does not exist yet.
            </p>
            <div className="row">
              <a href={MAKER.proposalUrl} className="button button-large">
                Get a proposal
              </a>
              <a href={`mailto:${MAKER.email}`}>{MAKER.email}</a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function StructuredData({ nonce }: { readonly nonce: string | undefined }) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: PRODUCT_NAME,
    url: SITE_URL,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    license: 'https://opensource.org/license/mit',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    author: { '@type': 'Organization', name: MAKER.name, url: 'https://generationl.agency' },
  };

  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      // Browsers hide the nonce from scripts, so React would see a difference.
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}
