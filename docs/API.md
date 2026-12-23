# API

The endpoints behind the dashboard, plus the ones you can call from outside: bookings and jobs.

## Basics

Every answer has the same shape, and an `x-request-id` header that you will find in the logs.

```json
{ "ok": true, "data": {} }
```

```json
{ "ok": false, "error": { "code": "rate_limited", "message": "Too many requests" } }
```

| Code | Status | |
| --- | --- | --- |
| `bad_request` | 400 | the body or the query does not match |
| `unauthorized` | 401 | no session, or the wrong secret |
| `webhook_rejected` | 401 | a webhook with the wrong secret or signature |
| `forbidden` | 403 | the role is not enough |
| `not_found` | 404 | also for something that belongs to another business |
| `conflict` | 409 | the slot is taken, the number is already connected |
| `rate_limited` | 429 | wait for the seconds in `Retry-After` |
| `internal` | 500 | our fault: the reason is in the logs |
| `upstream_error` | 502 | WhatsApp, Google, Stripe or the database did not answer |

Bodies are JSON, checked field by field. The schema is at the top of each `route.ts` in [`src/app/api/`](../src/app/api/).

There are three ways in:

- **Session**: the cookie of a signed-in person. The business comes from the session, never from the request.
- **Secret**: the header `x-job-secret` with `INTERNAL_JOB_SECRET`. The jobs also take `Authorization: Bearer`, which is what Vercel sends.
- **Webhook**: checked in the way its sender signs it.

## Bookings, from your own systems

With the secret, a website or a phone system can read free times and book. Use it from a server: whoever has the secret can act for every business.

### Free times

`POST /api/internal/booking/availability`

```bash
curl -X POST https://your-address/api/internal/booking/availability \
  -H "x-job-secret: $INTERNAL_JOB_SECRET" \
  -H 'content-type: application/json' \
  -d '{
    "tenantId": "<business>",
    "serviceId": "<service>",
    "from": "2027-01-11T00:00:00Z",
    "to": "2027-01-15T23:59:59Z",
    "maxSlots": 10
  }'
```

It respects opening hours, existing appointments, the busy times of Google Calendar and the notice the business asks for. Optional: `durationMinutes`, `maxSlots` up to 50, `slotStepMinutes`.

### Book, move, cancel

| | Needed | Optional |
| --- | --- | --- |
| `POST /api/internal/booking/appointments` | `tenantId`, `serviceId`, `customerIdentifier`, `customerName`, `scheduledAt` | `conversationId`, `customerPhone`, `customerEmail`, `durationMinutes`, `notes`, `sendConfirmation`, `requireCalendarSync` |
| `PATCH` on the same address | `tenantId`, `appointmentId`, `scheduledAt` | `durationMinutes`, `notes`, `customerEmail`, `sendConfirmation`, `requireCalendarSync` |
| `DELETE` on the same address | `tenantId`, `appointmentId` | `sendCancellation`, `requireCalendarSync` |

A time that is no longer free answers `conflict`. If the business has connected Google Calendar and Google does not answer, the appointment is saved, marked as not in sync, and the call answers `upstream_error`. With `"requireCalendarSync": false` the call succeeds and `calendarSyncStatus` says `failed`.

A confirmation is a WhatsApp template, so it needs a conversation and an approved template.

## Webhooks

| | |
| --- | --- |
| `POST /api/webhook/whatsapp` | messages and delivery statuses from 360dialog, with your secret in `x-webhook-secret` |
| `GET /api/webhook/whatsapp` | the address check of Meta, with `WHATSAPP_WEBHOOK_VERIFY_TOKEN` |
| `POST /api/webhook/stripe` | subscriptions and invoices, with the signature of Stripe |

## Jobs

`GET` or `POST`, with the secret. The timetable is in [ARCHITECTURE.md](ARCHITECTURE.md#jobs). With `POST` you can send options.

| `/api/internal/jobs/…` | Options |
| --- | --- |
| `whatsapp-outbox` | `limit` up to 50 |
| `whatsapp-voice` | `limit` up to 50 |
| `whatsapp-template-sync` | `tenantId`, for one business only |
| `appointment-reminders` | `limit` up to 100 |
| `gdpr-hard-delete` | `dryRun`, `limit` up to 100 |
| `data-retention` | `dryRun`, `limit` up to 50,000 |
| `health-watchdog` | |

## Dashboard

All with a session. *Manager* means owner or admin.

### Conversations

| | Who | |
| --- | --- | --- |
| `GET /api/conversations` | anyone | filter by `status`, `channel`, `before`, `limit` |
| `GET /api/conversations/{id}` | anyone | with the newest messages, up to `messageLimit` 200 |
| `PATCH /api/conversations/{id}` | manager | `status`, `aiEnabled`, `customerName` |
| `POST /api/conversations/{id}/messages` | manager | `content`. Only within 24 hours of the customer's last message, and never to someone who wrote STOP |
| `GET /api/whatsapp/opt-outs?customerIdentifier=` | manager | whether a customer wrote STOP |
| `DELETE /api/whatsapp/opt-outs?customerIdentifier=` | manager | when they ask to be written to again |

### Settings

| | Who | |
| --- | --- | --- |
| `GET`, `PATCH /api/settings/tenant` | read: anyone, change: manager | name, language, time zone, currency, switches, booking rules |
| `GET`, `PUT /api/settings/business-hours` | same | the whole week at once, with more than one opening a day |
| `GET`, `POST /api/settings/services` | same | `name`, `durationMinutes`, `priceCents`, `description`, `active` |
| `PATCH`, `DELETE /api/settings/services/{id}` | manager | |
| `GET`, `POST /api/knowledge-base` | read: anyone, change: manager | the notes the assistant reads |
| `GET`, `PATCH`, `DELETE /api/knowledge-base/{id}` | same | |
| `GET`, `POST /api/ai-prompts` | read: anyone, change: manager | tone of the assistant: publish a new one, go back to an old one |
| `GET`, `POST`, `DELETE /api/settings/integrations/whatsapp` | same | the key goes in and never comes out |
| `GET /api/integrations/google-calendar/status` | anyone | |
| `GET /api/integrations/google-calendar/connect` | manager | sends the browser to Google |
| `GET /api/integrations/google-calendar/callback` | manager | where Google sends it back |
| `POST /api/integrations/google-calendar/disconnect` | manager | |

### Account

| | Who | |
| --- | --- | --- |
| `GET`, `POST /api/onboarding/tenant` | signed in | creates the business |
| `GET /api/usage/status` | anyone | what is left of the month |
| `GET /api/billing/status` | anyone | |
| `POST /api/billing/checkout` | manager | `plan`: `starter` or `professional` |
| `POST /api/billing/portal` | manager | the customer portal of Stripe |

### Personal data

These have no screen yet.

| | Who | |
| --- | --- | --- |
| `GET /api/tenant/export` | manager | everything the business has stored |
| `POST /api/customers/{phone}/export` | manager | everything about one customer |
| `DELETE /api/customers/{phone}` | manager | erases one customer, recordings included. Events already in Google Calendar stay there: delete those by hand |
| `DELETE /api/tenant/account` | owner | `{"confirmationPhrase": "DELETE PERMANENTLY"}`. Everything is erased after 30 days |
| `POST /api/tenant/account` | owner | `{"action": "cancel-deletion"}`, within those 30 days |

## Public

| | |
| --- | --- |
| `POST /api/auth/magic-link` | emails a sign-in link. The answer is the same whether the address is known or not |
| `POST /api/auth/sign-up` | the same, for a new business |
| `GET /auth/callback` | where the link lands |
| `POST /api/contact` | the contact form |
| `GET /api/health` | the app is up |
| `GET /api/health/deep` | its services too. 503 when one in use is down |

## Limits

| | |
| --- | --- |
| Sign-up | 5 every 15 minutes for each IP address |
| Sign-in emails, sign-up included | 3 an hour for each address |
| Creating a business | 10 an hour for each person |
| Changing settings | 30 a minute for each business |
| Exporting a whole business, closing the account | 1 a day |
| Contact form | 5 a minute for each IP address |
| Webhooks | 120 a minute, adjustable |

They are in [`policies.ts`](../src/lib/rate-limit/policies.ts). Without Upstash Redis each server counts on its own.
