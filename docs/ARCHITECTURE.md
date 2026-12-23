# How it works

One Next.js app, one Postgres database on Supabase, and seven jobs on a timer. There is no message broker and no second service to keep alive: the queues are tables.

## From a message to a reply

```mermaid
flowchart TD
    A[Customer writes on WhatsApp] --> B[360dialog calls /api/webhook/whatsapp]
    B --> C{Known sender of webhooks?}
    C -- no --> X[401]
    C -- yes --> D[(Message saved once)]
    D --> E{Voice note?}
    E -- yes --> F[ElevenLabs writes it down]
    E -- no --> G
    F --> G{Emergency, violence, legal threat,<br/>or unclear recording?}
    G -- yes --> H[A person is called.<br/>No AI involved]
    G -- no --> I{May the assistant answer?}
    I -- no --> J[Saved in the inbox, no reply]
    I -- yes --> K[Haiku 5.5 reads what the customer wants]
    K -- book, move, cancel --> L[Booking rules offer real free times]
    K -- anything else --> M[Opus 5.6 writes the reply<br/>from the settings and notes of the business]
    K -- wants a person --> H
    L --> N[(Queue)]
    M --> N
    N --> O[Sent at once, tried again if it fails]
```

1. **The webhook** ([`route.ts`](../src/app/api/webhook/whatsapp/route.ts)) checks a shared secret and a rate limit, finds the business by the number the message was sent to, and saves the message. WhatsApp may deliver the same event twice: the second time only what is missing gets done, so a customer never reads the same answer twice and a failure halfway is made good. A booking takes the id of the message that asked for it, so it cannot be made twice.
2. **Fixed rules come first** ([`sensitive-signals.ts`](../src/server/ai/sensitive-signals.ts)). Emergencies, severe symptoms, self-harm, violence and legal threats go to a person before any model sees them, in both languages, on every message.
3. **Then the reasons to stay quiet** ([`auto-reply.ts`](../src/server/whatsapp/auto-reply.ts)): a person has taken over this conversation, the assistant is switched off, the customer wrote STOP, or the plan has run out for the month. The message still lands in the inbox, and an emergency still alerts your team.
4. **Haiku 5.5 sorts the message** ([`llm-intent-classifier.ts`](../src/server/ai/llm-intent-classifier.ts)): booking, price, hours, a request for a person and so on. If it does not answer within 5 seconds, a list of rules does the job.
5. **Bookings do not go through a model** ([`booking-flow/`](../src/server/ai/booking-flow/)). Code reads the date, looks at opening hours, existing appointments and Google Calendar, and offers up to three free times. A language model never decides whether 3 pm is free. "Not Monday" rules Monday out, and nothing is canceled before the customer says yes.
6. **Opus 5.6 writes everything else** ([`domain-reply.ts`](../src/server/ai/domain-reply.ts)), in three sentences at most, from what the business has written in its settings and notes. It can also decide that a person is needed. Then [`price-check.ts`](../src/server/ai/price-check.ts) reads every amount of money in the answer: if one is not in the settings or the notes, the answer is thrown away and the prices from the settings go out. If the model does not answer within 13 seconds, a plain reply goes out from the settings.
7. **The reply goes into a queue and leaves at once** ([`work-soon.ts`](../src/server/whatsapp/work-soon.ts)). The same queue is swept every minute, for whatever failed: five attempts, then the message is set aside and the watchdog sends an email. A message that may already have left is never sent again.

The two time limits add up to 18 seconds because WhatsApp waits about 20 for the webhook to answer.

## When a person takes over

[`escalation.ts`](../src/server/conversations/escalation.ts) does three things, most important first: it marks the conversation, tells the customer that someone is coming, and emails the team. If the last two fail, the first one stands and the conversation waits at the top of the inbox. An emergency in a conversation that is already waiting sends another email, one every 15 minutes at most.

From then on the assistant is silent in that conversation. It comes back when somebody in the team hands it back.

## Where things are

```text
src/
├── app/
│   ├── page.tsx, contact, status, legal    the public site
│   ├── (auth), onboarding                  sign in, sign up, first setup
│   ├── (dashboard)/                        today, conversations, calendar, knowledge, billing, settings
│   ├── (admin)/                            for whoever runs the installation
│   └── api/                                thin routes: check, call a service, answer
├── components/                             by area: site, dashboard, onboarding, settings, forms, ui
├── lib/                                    env, session, rate limits, CSP, logs, language
└── server/
    ├── whatsapp/                           webhook, queues, voice notes, templates, opt-outs
    ├── ai/                                 intents, booking conversation, replies, costs
    ├── appointments/, calendar/            bookings, reminders, Google Calendar
    ├── conversations/                      inbox, replies by a person, handing over
    ├── messages/                           every sentence the code sends, in English and Italian
    ├── gdpr/, monitoring/, usage/          exports, deletions, retention, watchdog, limits
    └── billing/, onboarding/, settings/    plans, first setup, settings
supabase/migrations/                        the schema
scripts/                                    setup, demo, pictures, scheduler, schema check
```

A route parses its input with Zod and calls a service. A service holds the rules and receives what it needs from outside. A repository talks to Supabase. That is why almost everything can be tested without a network.

## Keeping businesses apart

One installation can serve many businesses, so every row carries a `tenant_id`.

The browser signs in with Supabase and never touches a table: signed-in people have no rights on them. Every read and every write goes through the server, which checks the session, the role and the plan. The server connects with the service role, so every query carries its own `tenant_id` filter, and the tests fail if one goes missing.

Row level security is on for all the tables all the same. If you ever give the browser direct access to one, its policy is already there.

[`tests/database/`](../tests/database/) opens two businesses on a real Postgres and tries to read one from the other. [DATABASE.md](DATABASE.md) has the details.

## What the model sees

For each reply: the settings of the business, its services with prices, its opening hours, the three notes closest to the question, the last twelve messages of that conversation, and the tone the business has chosen. Nothing from other customers.

The safety rules wrap the tone and win over it, so a business can make its assistant cheerful and still cannot make it give a diagnosis. Instructions written by a customer are treated as text to answer, not as orders.

Every answer must fit a JSON schema. The app stores the tokens and the estimated cost of each call.

## Jobs

[`vercel.json`](../vercel.json) is the only schedule. Vercel reads it, and so does [`scripts/scheduler.mjs`](../scripts/scheduler.mjs) everywhere else. Times are in UTC.

| Job | When | What it does |
| --- | --- | --- |
| `whatsapp-outbox` | every minute | sends what is still in the queue |
| `whatsapp-voice` | every minute | transcribes voice notes that failed the first time |
| `appointment-reminders` | every 5 minutes | reminders, 24 hours and 1 hour before |
| `health-watchdog` | every 15 minutes | emails you when messages stop leaving |
| `gdpr-hard-delete` | 03:00 | erases accounts closed 30 days ago |
| `data-retention` | 03:30 | deletes old conversations, recordings and logs |
| `whatsapp-template-sync` | 06:00 | reads which templates Meta has approved |

Two runs never pick the same message: a run locks the rows it takes, and the others skip them.

## Security

- API keys for WhatsApp and Google are stored encrypted, with AES-256-GCM.
- Pages are served with a Content Security Policy and a new nonce for every request.
- Webhooks are checked before anything is read: a shared secret for WhatsApp, a signature for Stripe.
- Session cookies cannot be read by scripts.
- Phone numbers, emails and message text are removed from the logs.
- Every endpoint a stranger can reach has a limit.

To report a problem, see [SECURITY.md](../SECURITY.md).

## Choices with a price

The reply is written while WhatsApp waits for the webhook. It keeps the design to one process, and it means that a slow model falls back to a plain reply. A separate worker would remove the time limit and add a service to run.

There is one calendar for each business. A practice with three dentists and three agendas cannot be described yet.

Appointments live in our database and are copied to Google Calendar. Busy times in Google are respected when offering a slot. An appointment moved by hand in Google is not moved here.
