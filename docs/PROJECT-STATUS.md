# What works, and what does not yet

Version 0.3, December 2026.

## Works

- Answering text messages in English and Italian, with prices and opening hours from the settings.
- Booking, moving and canceling an appointment in the chat, on real free times. Nothing is canceled without a yes.
- Handing over to a person, with an email, and taking the conversation back.
- Reminders and confirmations through approved templates.
- Voice notes to text, with a person called in when the recording is unclear.
- STOP: no more messages, reminders included.
- Google Calendar, both to read busy times and to write appointments.
- The dashboard, on a computer and on a phone: today, conversations, calendar, knowledge, services, hours, tone, WhatsApp, billing.
- Many businesses in one installation, with monthly plans on Stripe.
- Export and deletion of personal data, and a limit on how long it is kept.
- Docker, with its own scheduler, and Vercel.

## How it was checked

1,056 unit tests, 62 on a real Postgres and 48 in a browser run on every change, together with the types, the linter, a check on row level security, a scan for secrets and an audit of the dependencies. CI also builds the Docker image, starts it and makes the scheduler run a job.

For this version we ran the whole app against a local database and a stand-in for WhatsApp, and read every screen at three widths. The pictures in the README come from that run.

We did not make live calls to Claude, ElevenLabs, Google, Stripe or 360dialog for this version. Those requests are tested against the formats in their documentation. If something does not match when you connect a real account, [open an issue](https://github.com/Hiberius/whatsapp-receptionist/issues): it goes to the top of the list.

## Not there yet

- **One calendar for each business.** Three dentists with three agendas cannot be described.
- **Inviting colleagues.** The roles exist in the database, and there is no screen to add a person.
- **Exports and deletion have no screen.** They are [in the API](API.md#personal-data). Erasing a customer does not reach the events already written to Google Calendar.
- **Spoken replies.** A voice note is answered in writing.
- **Other channels.** Instagram, Telegram and web chat are not connected.
- **Italian electronic invoices.** A client for Fatture in Cloud is written and tested, and nothing calls it.
- **Outside error tracking.** Errors are in the logs, and the watchdog only looks at the message queue.

## What we would build next

1. More than one person or room for each business, each with a calendar.
2. Invitations for the team.
3. A screen for exports and deletions.
4. A larger set of real conversations to measure the replies with, and more languages.
5. A second provider for WhatsApp, starting with Meta's own Cloud API.

There are no dates here. If you need one of these, you can [build it with us](../CONTRIBUTING.md) or [have us build it](../README.md#work-with-us).
