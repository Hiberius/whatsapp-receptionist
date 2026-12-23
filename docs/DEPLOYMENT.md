# Going live

From an empty folder to a receptionist that answers on your own WhatsApp number. To try it on your computer first, the [README](../README.md#quick-start) is enough.

## What you need

| Service | For | Cost |
| --- | --- | --- |
| [Supabase](https://supabase.com) | database, sign-in, recordings | there is a free plan |
| [Claude API](https://platform.claude.com) | the replies | about one US cent per reply, our estimate: 1,500 tokens at list prices |
| [360dialog](https://360dialog.com/pricing) | the WhatsApp Business API | from €49 a month per number |
| WhatsApp, by Meta | the messages | the first 1,000 replies a month per number are free, then [a rate for each country](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) |
| Somewhere to run it | the app | Vercel Pro, or any server with Docker |

Optional: [ElevenLabs](https://elevenlabs.io) for voice notes, [Resend](https://resend.com) for emails to the team, Google Calendar, Stripe if you sell plans, OpenAI to search the notes by meaning, Upstash Redis if you run more than one server.

Prices checked in December 2026.

## 1. Prepare Supabase

Create a project, then create the tables:

```bash
npx supabase login
npx supabase link --project-ref <your project>   # asks for the database password
npx supabase db push
```

In the dashboard, set four things.

**The address.** Authentication > URL Configuration: put your public address in *Site URL*, and `https://your-address/auth/callback**` in *Redirect URLs*.

**The email sender.** Authentication > SMTP. The sender that comes with Supabase [only writes to people in your Supabase team](https://supabase.com/docs/guides/auth/auth-smtp), so nobody else can sign in until you add your own. Resend and most email services work.

**The sign-in link.** Authentication > Email Templates. The standard link works only in the browser that asked for it. To open it on another device as well, use this address in the templates *Magic Link* and *Confirm signup*:

```html
<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email">Sign in</a>
```

**The recordings**, if you want voice notes. Storage > New bucket: call it `whatsapp-media` and leave it private.

## 2. Fill in the settings

[`.env.example`](../.env.example) lists every setting with a line on what it does. The first section is needed to start, the rest can wait.

`./scripts/setup.sh` creates `.env.local`, generates the secrets and asks for the keys. For Docker, copy the result to `.env.docker` and set `NEXT_PUBLIC_APP_URL` to the public address.

Keep `INTEGRATION_CREDENTIALS_ENCRYPTION_KEY` somewhere safe. If you lose it, every business has to connect WhatsApp and Google again.

## 3a. Run it on Vercel

Import the repository, paste the settings, deploy. Two things to know:

- Set `CRON_SECRET` to the same value as `INTERNAL_JOB_SECRET`. Vercel uses it to call the jobs.
- The jobs run every minute, and the Hobby plan [refuses to deploy](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) anything more frequent than once a day. You need Pro, or Docker.

`vercel.json` puts the functions in Frankfurt. Change `regions` if your database is somewhere else: the two should be close.

## 3b. Run it with Docker

```bash
cp .env.local .env.docker        # and check NEXT_PUBLIC_APP_URL
docker compose --env-file .env.docker up -d --build
docker compose --env-file .env.docker logs -f
```

Two containers start: the app, and a scheduler that runs the jobs. Without the scheduler there are no reminders and nothing is tried again.

The app listens on `127.0.0.1:3000` only. Put a proxy with HTTPS in front of it: WhatsApp and Stripe need a public `https` address, and the rate limits read the visitor's address from `X-Forwarded-For`. With [Caddy](https://caddyserver.com) this is the whole file:

```text
your-address {
    reverse_proxy 127.0.0.1:3000
}
```

`NEXT_PUBLIC_` settings are written into the pages when the image is built. After changing one, build again.

## 4. Connect WhatsApp

1. Get a number on 360dialog and generate its API key.
2. Open the app, create your business, and go to Settings > WhatsApp. Enter the phone number ID and the key. The ID is also in every message 360dialog delivers, as `metadata.phone_number_id`.
3. Tell 360dialog where to deliver the messages, with the secret from `WHATSAPP_WEBHOOK_HEADER_SECRET`:

```bash
curl -X POST https://waba-v2.360dialog.io/v1/configs/webhook \
  -H "D360-API-KEY: $WHATSAPP_API_KEY" \
  -H 'content-type: application/json' \
  -d '{
    "url": "https://your-address/api/webhook/whatsapp",
    "headers": { "x-webhook-secret": "<WHATSAPP_WEBHOOK_HEADER_SECRET>" }
  }'
```

The same form is in the 360dialog Hub, under API Settings.

### Templates for the reminders

WhatsApp lets a business write freely only within 24 hours of the customer's last message. A reminder usually falls outside, so it needs a template approved by Meta. Create these four, category *Utility*, in English (`en`) or Italian (`it`) to match the language of the business. The variables must be in this order:

| Template name | {{1}} | {{2}} | {{3}} | {{4}} |
| --- | --- | --- | --- | --- |
| `appointment_confirmation` | customer | service | date and time | business |
| `appointment_reminder_24h` | customer | date and time | business | |
| `appointment_reminder_1h` | customer | date and time | business | |
| `appointment_cancellation` | customer | date and time | business | |

For example, `appointment_reminder_24h`: "Hi {{1}}, a reminder of your appointment on {{2}} at {{3}}."

The app reads the approved ones every morning at 06:00 UTC. To read them now:

```bash
curl -X POST "https://your-address/api/internal/jobs/whatsapp-template-sync" \
  -H "x-job-secret: $INTERNAL_JOB_SECRET"
```

Until they are approved, bookings work and are confirmed in the chat, and reminders are not sent.

## 5. Switch it on

There are two switches, both off until you say so: `AI_AUTOREPLY_ENABLED="true"` for the whole installation, and Settings > Business for each business.

Then write to your number from another phone:

- "How much is a check-up?" should get your price, not an invented one.
- "Can I come in on Friday?" should get times that are really free.
- "I want to talk to a person" should put the conversation at the top of the screen and send an email.

`https://your-address/status` shows what is connected. `/api/health/deep` says the same to a monitor, and answers 503 when something in use is down.

## Optional services

**Voice notes.** Set `ELEVENLABS_API_KEY` and create the bucket of step 1.

**Google Calendar.** Create an OAuth client in the [Google Cloud console](https://console.cloud.google.com/apis/credentials) with `https://your-address/api/integrations/google-calendar/callback` as redirect address, and fill in the three `GOOGLE_OAUTH_` settings. Each business then connects its own calendar.

**Emails to the team.** Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL`. `OPS_ALERT_EMAIL` is who hears about a stuck queue and about the contact form.

**Plans with Stripe.** Create two monthly prices and set their IDs. Point a webhook at `https://your-address/api/webhook/stripe` with these events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_succeeded`, `invoice.payment_failed`.

**The admin page.** `/admin` lists the businesses and their state, for whoever runs the installation. Give yourself access from the SQL editor of Supabase, then sign in again:

```sql
update auth.users
set raw_app_meta_data = raw_app_meta_data || '{"is_super_admin": true}'
where email = 'you@example.com';
```

## Before real customers write

- Replace the parts in [brackets] in [`src/app/legal/`](../src/app/legal/): who you are and where you are. They are templates, not legal advice.
- Leave the AI disclosure on. The first reply says that it comes from an assistant.
- Check that Supabase makes backups on your plan.
- The home page of your installation presents the software and us, Generation L. If your customers may see it, change [`src/app/page.tsx`](../src/app/page.tsx).
- Write to it as your customers would in an emergency, and check that a person is called. Missing words go in [`sensitive-signals.ts`](../src/server/ai/sensitive-signals.ts).
- Know the [rules of WhatsApp](FAQ.md#are-whatsapp-bots-allowed) on bots.

## When something is wrong

| What you see | Look at |
| --- | --- |
| Messages arrive, nobody answers | Both switches. Then Settings > WhatsApp, and the monthly limit under Billing |
| Nothing arrives | The webhook address and its header. A wrong secret answers 401 |
| "That link has expired…" when signing in | The link was opened in another browser: change the email template, step 1 |
| The sign-in email never comes | The email sender, step 1 |
| Replies are plain and short | The Claude key. Without it, or when it fails, fixed rules answer. The reason is in the logs |
| No reminders | The four templates, and whether the jobs run |
| Everybody shares the same rate limit | The proxy does not send `X-Forwarded-For` |

Coming from version 0.2? Read [Upgrading](../CHANGELOG.md#upgrading-from-02) first.

Rather have somebody do all this? [We do that](../README.md#work-with-us).
