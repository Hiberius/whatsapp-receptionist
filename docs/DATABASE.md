# Database

Postgres on Supabase: 22 tables, 15 migrations, row level security on every table. The schema is written by hand in [`supabase/migrations/`](../supabase/migrations/), and there is no ORM.

## Tables

| What | Tables |
| --- | --- |
| The business | `tenants`, `users`, `tenant_config`, `services`, `business_hours` |
| Conversations | `conversations`, `messages`, `opt_outs` |
| Appointments | `appointments` |
| What the assistant knows | `knowledge_base`, `ai_prompts` |
| WhatsApp | `integrations`, `whatsapp_message_templates`, `whatsapp_outbox_jobs`, `whatsapp_voice_jobs`, `voice_events`, `webhook_events` |
| Plans | `usage_metrics`, `billing_events`, `invoices` |
| Records | `audit_log`, `contact_submissions` |

`tenants` is a business. Everything else points to it with `tenant_id`, except `contact_submissions`, which holds the messages of the public contact form.

`integrations` keeps the WhatsApp and Google connections of each business. The keys inside are encrypted by the app before they get there.

## Who can read what

Only the server. [One migration](../supabase/migrations/202612230002_server_only_tables.sql) takes every right on every table away from `anon` and `authenticated`, the two roles a browser can have. Before that, an owner who called the REST API of Supabase directly could change their own plan.

The server uses the service role, which row level security does not stop. The filter on the business is in the code of each query, and the tests check that it is there.

The policies are a second barrier, and the one you build on if you want the browser to read a table: grant that table, and nothing more. They read the business and the role from the signed session, through `current_tenant_id()` and `current_tenant_role()`. The roles are `owner`, `admin` and `member`. Members read, owners and admins also answer customers and change settings, and only the owner can close the account.

`npm run db:lint` reads the migrations and fails if a table is created without row level security.

## Two appointments at the same time

The app checks before it books. Two customers can still pick the same slot in the same second, so the database has the last word: an `exclude` constraint refuses an appointment that overlaps a confirmed one of the same business. The second customer is offered other times.

## Queues

`whatsapp_outbox_jobs` and `whatsapp_voice_jobs` are the queues. `claim_whatsapp_outbox_jobs()` takes a batch with `for update skip locked`, so two workers never take the same row. A job is tried five times before it is set aside as `dead_letter`.

A worker can die halfway. `send_started_at` says whether it had already called WhatsApp: if not, the job is taken again. If so, nobody can know whether the message arrived, and it is set aside with the error `delivery_unknown` rather than sent twice.

## Searching the notes

`knowledge_base` has a `vector` column. With an OpenAI key, notes are searched by meaning through `match_knowledge_base()`. Without one, they are searched by word.

## Changing the schema

```bash
npx supabase migration new add_something
npm run db:lint
npm run test:db
npx supabase db push
```

Write a new file every time. A migration that has already run somewhere must not change.

A new table needs a `tenant_id`, row level security, a policy, and a line in the export of [`data-export.ts`](../src/server/gdpr/data-export.ts). A test compares that list with the schema and fails when a table is missing.

`npm run test:db` runs all the migrations on [PGlite](https://pglite.dev), a Postgres that lives inside the test, so it needs no Docker. In CI the same isolation tests also run on a real Supabase.

## How long data is kept

| Data | Kept for |
| --- | --- |
| Conversations and messages | 24 months after the last message |
| Voice recordings and transcription records | 90 days |
| Webhook logs | 12 months |
| A closed account | 30 days, then erased |

The numbers are in [`data-retention.ts`](../src/server/gdpr/data-retention.ts) and in the privacy page. A test fails if the two disagree.

One customer is erased by `erase_customer()`, in a single transaction: conversations, messages, transcriptions, appointments, opt-outs and the webhook events that carry their number. The log of who did what stays, without the number. If anything fails nothing has changed, and the request can be made again.

An appointment outlives its conversation: when the conversation goes, the link is cleared and the appointment stays.

The first run on an old installation can delete a lot. Ask for the numbers before you let it:

```bash
curl -X POST "$APP_URL/api/internal/jobs/data-retention" \
  -H "x-job-secret: $INTERNAL_JOB_SECRET" \
  -H 'content-type: application/json' -d '{"dryRun": true}'
```
