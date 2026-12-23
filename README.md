<h1 align="center">WhatsApp Receptionist</h1>

<p align="center">
  <strong>An open-source AI receptionist for WhatsApp.</strong><br>
  It answers your customers, books their appointments and calls you when a person is needed.
</p>

<p align="center">
  <a href="#upgraded-with-claude-opus-56"><img alt="Upgraded with Claude Opus 5.6" src="https://img.shields.io/badge/upgraded_with-Claude_Opus_5.6-d12d6c?style=flat-square&logo=claude&logoColor=white&labelColor=1d1a1e"></a>
  <a href="https://github.com/Hiberius/whatsapp-receptionist/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/Hiberius/whatsapp-receptionist?style=flat-square&color=1d1a1e&labelColor=1d1a1e"></a>
  <a href="https://github.com/Hiberius/whatsapp-receptionist/actions/workflows/ci.yml"><img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/Hiberius/whatsapp-receptionist/ci.yml?branch=main&style=flat-square&label=tests&labelColor=1d1a1e"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-1d1a1e?style=flat-square&labelColor=1d1a1e"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#compared-with-n8n-and-meta-business-agent">Comparison</a> ·
  <a href="docs/FAQ.md">FAQ</a> ·
  <a href="docs/DEPLOYMENT.md">Going live</a> ·
  <a href="#work-with-us"><strong>Work with us</strong></a>
</p>

<p>
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/booking-still.webp">
  <img src="docs/media/booking.webp" width="100%" alt="On WhatsApp, Sofia asks for teeth whitening on Saturday, gets three free times and picks the first. The appointment appears in the calendar, marked as booked by the assistant.">
</picture>
</p>

<p align="center"><em>Real screens of the app, running without a Claude key. The dental practice is made up: <code>npm run demo</code> creates it.</em></p>

**Want it on your number without installing anything?** We are [Generation L](https://generationl.agency/?utm_source=github&utm_campaign=whatsapp-receptionist), we made it, and we set it up for businesses. [Get a proposal](https://generationl.agency/get-a-proposal?utm_source=github&utm_campaign=whatsapp-receptionist) or write to [christian@generationl.agency](mailto:christian@generationl.agency?subject=WhatsApp%20Receptionist).

## It is 9 pm and someone wants to book

The practice closed at six. At 9:04 Sofia asks what teeth whitening costs, then if she can have it on Saturday. At 9:06 she knows the price and has an appointment, and nobody on the team has touched a phone.

This is a WhatsApp AI receptionist and appointment bot for clinics, salons, studios and anyone else who works by appointment. You run it on your own server, with your own data, under the MIT license.

## What it does

### Books appointments in the chat

Customers write the way they always do: "Saturday morning?", "next week after 5pm", "venerdì pomeriggio". The app reads the date, checks your opening hours, the length of the service and what is already taken, Google Calendar included, and offers up to three times. They move or cancel in the same chat.

A language model never decides whether 3 pm is free. That part is code, and the database refuses two appointments in the same slot.

### Calls a person when one is needed

<p>
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/handoff-still.webp">
  <img src="docs/media/handoff.webp" width="100%" alt="Marcus writes that his tooth is bleeding. The assistant tells him that someone has been alerted, the page of the day shows that one customer is waiting, and Maya from the practice replies in person.">
</picture>
</p>

An emergency, a legal threat, a customer who asks for someone: the conversation goes to the top of your screen, your team gets an email if you have connected an email service, and the customer hears that somebody is coming. From then on the assistant is silent in that chat until you hand it back.

A list of warning signs is checked before any AI reads the message, and the model is told to call a person too. No list catches every way of describing an emergency, so try it with the words your customers use.

### Knows your prices and your house rules

Prices, services and opening hours come from your settings. For everything else, from parking to aftercare, you write notes in plain words and the assistant answers from those.

<table>
  <tr>
    <td width="50%"><img src="docs/media/services.webp" alt="Services and prices: an aligner consultation is free, a check-up and cleaning is $120, an emergency visit is $95"></td>
    <td width="50%"><img src="docs/media/knowledge.webp" alt="What Ava knows: notes in plain words about parking, insurance and what to do before a whitening session"></td>
  </tr>
</table>

### Listens to voice notes, sends reminders, stops when asked

With an ElevenLabs key, voice notes are transcribed and answered in writing. Once Meta has approved your templates, reminders leave 24 hours and one hour before the appointment. A customer who writes STOP gets no more messages.

### Works for one business or for all your clients

One installation can host many businesses. Each has its own number, settings, notes and conversations, kept apart from the others. If you want to sell it as a service, monthly plans with Stripe are already in.

## One page tells you who is waiting

<img src="docs/media/today.webp" width="100%" alt="The page of the day: two customers are waiting for a person, with what they wrote and when, and the next appointments below">

<table>
  <tr>
    <td width="50%"><img src="docs/media/conversations.webp" alt="All the conversations, with the last message and who is answering: the assistant or a person"></td>
    <td width="50%"><img src="docs/media/calendar.webp" alt="The calendar, day by day, with who booked each appointment"></td>
  </tr>
</table>

On a phone it is the same app, because that is where you will be when Marcus writes.

<p align="center">
  <img src="docs/media/phone-today.webp" width="31%" alt="The page of the day on a phone">
  <img src="docs/media/phone-conversation.webp" width="31%" alt="A conversation on a phone, with the box to reply in person">
  <img src="docs/media/phone-calendar.webp" width="31%" alt="The calendar on a phone">
</p>

## Upgraded with Claude Opus 5.6

For version 0.3 we went through the whole code with Claude Opus 5.6, ran the app against a real database and fixed what did not work. The same model now writes the replies, with Haiku 5.5 sorting the messages before it.

| Until 0.2 | Now |
| --- | --- |
| It understood Italian only | English and Italian, in the language of the customer. The app and the docs are in English |
| A reply could wait a minute before leaving | It leaves as soon as it is written |
| The assistant did not know your prices or opening hours | It reads them from your settings |
| The customer's next message undid a handoff | It lasts until you give the conversation back |
| The tables could not be created in an empty database | They can, and a test does it on every change |
| With Docker, no message was ever sent | A scheduler runs next to the app |

The full list, including the bugs we would rather not talk about, is in the [changelog](CHANGELOG.md).

## Quick start

You need Node.js 22 and a free [Supabase](https://supabase.com) project. To try it you do not need a WhatsApp number or a Claude key.

```bash
git clone https://github.com/Hiberius/whatsapp-receptionist.git
cd whatsapp-receptionist
./scripts/setup.sh           # asks for your keys, installs the rest

npx supabase login
npx supabase link --project-ref <your project>   # asks for the database password
npx supabase db push         # creates the tables
```

Set `AI_AUTOREPLY_ENABLED="true"` in `.env.local`, then start the app and the demo in two terminals:

```bash
npm run dev                  # http://localhost:3000
npm run demo                 # seven customers write to a made-up practice
```

The demo prints a link that signs you in. Its replies come from the real engine: Opus 5.6 if you have set a Claude key, fixed rules if you have not.

When you want it on a real number, [Going live](docs/DEPLOYMENT.md) covers Supabase, 360dialog, and running it on Vercel or with Docker.

## How it works

```mermaid
flowchart LR
    A[WhatsApp] --> B{Fixed rules}
    B -- emergency --> P[A person]
    B --> C[Haiku 5.5<br/>what do they want?]
    C -- an appointment --> D[Booking code<br/>real free times]
    C -- a question --> E[Opus 5.6<br/>your settings and notes]
    C -- a person --> P
    D --> F[Reply]
    E --> F
```

It is one Next.js app and one Postgres database on Supabase, in TypeScript. Messages travel through the official WhatsApp Business API with [360dialog](https://360dialog.com), voice notes through ElevenLabs, appointments through Google Calendar, payments through Stripe. Everything but the database is optional while you try it.

If Claude is slow or down, the customer still gets an answer, written by rules from your settings.

[ARCHITECTURE.md](docs/ARCHITECTURE.md) follows a message from the webhook to the reply. There are also pages on the [database](docs/DATABASE.md) and the [API](docs/API.md).

## Compared with n8n and Meta Business Agent

| | WhatsApp Receptionist | An n8n workflow | Meta Business Agent |
| --- | --- | --- | --- |
| What it is | An app you run | A flow you draw | A feature of WhatsApp Business |
| Appointments | Built in | You build them | [With a calendar connected](https://faq.whatsapp.com/1474886260686868) |
| It runs | On your server | On your n8n, or on theirs | At Meta |
| You can change | Everything, it is your code | The flow | The settings Meta gives you |
| Cost of the AI | About 1 US cent a reply, our estimate | Depends on the model | [About 4 to 5 US cents a message](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) on the API, Meta's estimate |
| License | MIT | [Fair-code](https://docs.n8n.io/n8n-community-license/sustainable-use-license) | Closed |

Take Meta's if you have one shop and want something today. Take n8n if you already live in it and the bot is one step of a longer flow. Take this one if you want to own the rules and the data, or if you are building it for clients.

## What it costs to run

The software is free. The largest fixed cost is usually the WhatsApp number, from [€49 a month](https://360dialog.com/pricing) with 360dialog. Claude adds about one US cent for each reply. Meta gives you 1,000 replies a month for each number and charges for the ones after that, since October 2026. The [deployment guide](docs/DEPLOYMENT.md#what-you-need) has the whole list.

## What is missing

There is one calendar for each business, so three dentists with three agendas do not fit yet. It speaks English and Italian. It does not answer the phone, and it is not on Instagram or Telegram. You cannot invite a colleague from the app.

We tested this version against a local database and a stand-in for WhatsApp, without live calls to Claude, 360dialog, Google or Stripe. [What works, and what does not yet](docs/PROJECT-STATUS.md) says how each part was checked.

## Questions

### Is there an open-source WhatsApp bot that books appointments?

This one. It is MIT, so you can use it, change it and offer it to your clients.

### Are WhatsApp bots allowed?

Through the official Business API, yes, and this uses nothing else. Since January 2026 Meta bars general-purpose assistants from it. A business answering its own customers [is not what that rule is about](docs/FAQ.md#are-whatsapp-bots-allowed).

### Can it invent a price?

When the model writes an amount of money that is not in your settings or notes, code throws the answer away and sends your price list instead. Free times are computed, never written by a model. It can still get other things wrong, so read the conversations of the first weeks.

### Does it work without AI?

Yes, with fixed rules. It still books and answers about prices and hours, and understands fewer ways of asking.

More in the [FAQ](docs/FAQ.md): your current number, GDPR, emergencies, other models, other languages.

## Work with us

<a href="https://generationl.agency/get-a-proposal?utm_source=github&utm_campaign=whatsapp-receptionist"><img src="docs/media/work-with-us.webp" width="100%" alt="You do not have to install it yourself. We set it up on your number, connect it to the tools you use, or build you something new. Generation L, christian@generationl.agency"></a>

We are Generation L. This repository is a fair sample of how we work: we build things, and we tell you what does not work yet. We take on:

| What | In practice |
| --- | --- |
| **This receptionist, for you** | On your number, with your calendar, your prices and your tone |
| **Code** | Websites, internal tools, CRMs, automations, AI that does a job |
| **Lead generation** | Campaigns, forms, checks and delivery, paid per lead or per booking |
| **Paid media** | Meta and Google accounts, run by us and checked every hour |
| **Design** | Brand, interface, motion |
| **Information security** | Reviews and hardening of sites, forms and APIs |

Tell us what you need in two lines: [christian@generationl.agency](mailto:christian@generationl.agency?subject=WhatsApp%20Receptionist), or [ask for a proposal](https://generationl.agency/get-a-proposal?utm_source=github&utm_campaign=whatsapp-receptionist). Christian answers.

You can see how we made our own site and film in [generation-l-making-of](https://github.com/Hiberius/generation-l-making-of).

## Contributing

Bug reports, languages and code are welcome: [CONTRIBUTING.md](CONTRIBUTING.md) has what you need. For security problems, [write to us](SECURITY.md) first.

Thanks to [Murata](https://github.com/murantsu), who proved on a real Postgres that two businesses cannot read each other's data, and found two bugs in our migrations on the way ([#11](https://github.com/Hiberius/whatsapp-receptionist/pull/11)).

Building your own instead? What we learned is also a skill for coding agents:

```bash
npx skills add Hiberius/whatsapp-receptionist-builder
```

If this is useful to you, a star helps other people find it.

## License

[MIT](LICENSE). Made by [Generation L](https://generationl.agency/?utm_source=github&utm_campaign=whatsapp-receptionist). Not affiliated with WhatsApp, Meta or Anthropic.
