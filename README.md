<p align="center">
<picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="docs/media/still/cover-tall.svg">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/still/cover.svg">
  <source media="(max-width: 600px)" srcset="docs/media/cover-tall.svg">
  <img src="docs/media/cover.svg" width="100%" alt="WhatsApp Receptionist, by Generation L. You close at six. It does not. Outside a closed dental practice, a customer asks to come in on Saturday: the bell on the counter rings, the assistant offers three times and books the first.">
</picture>
</p>

<h1 align="center">The open-source AI receptionist for WhatsApp</h1>

<p align="center">
  It answers your customers, books their appointments and calls you when a person is needed.<br>
  For clinics, salons, studios, and everybody else who works by appointment.
</p>

<p align="center">
  <a href="#upgraded-with-claude-opus-56"><img alt="Upgraded with Claude Opus 5.6" src="https://img.shields.io/badge/upgraded_with-Claude_Opus_5.6-d12d6c?style=flat-square&logo=claude&logoColor=white&labelColor=1d1a1e"></a>
  <a href="https://github.com/Hiberius/whatsapp-receptionist/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/Hiberius/whatsapp-receptionist?style=flat-square&color=f0745a&labelColor=1d1a1e"></a>
  <a href="https://github.com/Hiberius/whatsapp-receptionist/actions/workflows/ci.yml"><img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/Hiberius/whatsapp-receptionist/ci.yml?branch=main&style=flat-square&label=tests&labelColor=1d1a1e"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-1f6a4b?style=flat-square&labelColor=1d1a1e"></a>
  <a href="https://github.com/Hiberius/whatsapp-receptionist"><img alt="Stars" src="https://img.shields.io/github/stars/Hiberius/whatsapp-receptionist?style=flat-square&color=f8b57f&labelColor=1d1a1e"></a>
  <a href="https://github.com/Hiberius/whatsapp-receptionist/forks"><img alt="Forks" src="https://img.shields.io/github/forks/Hiberius/whatsapp-receptionist?style=flat-square&color=f8b57f&labelColor=1d1a1e"></a>
  <a href="https://github.com/Hiberius/whatsapp-receptionist/commits/main"><img alt="Last commit" src="https://img.shields.io/github/last-commit/Hiberius/whatsapp-receptionist?style=flat-square&color=6168b3&labelColor=1d1a1e"></a>
  <a href="CONTRIBUTING.md"><img alt="Contributions welcome" src="https://img.shields.io/badge/contributions-welcome-1f6a4b?style=flat-square&labelColor=1d1a1e"></a>
</p>

<p align="center">
  <a href="#what-it-is-made-of"><img alt="TypeScript 5.9, strict" src="https://img.shields.io/badge/TypeScript-5.9_strict-3178c6?style=flat-square&labelColor=1d1a1e&logo=typescript&logoColor=white"></a>
  <a href="#what-it-is-made-of"><img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-4a4a4a?style=flat-square&labelColor=1d1a1e&logo=nextdotjs&logoColor=white"></a>
  <a href="#what-it-is-made-of"><img alt="React 19" src="https://img.shields.io/badge/React-19-087ea4?style=flat-square&labelColor=1d1a1e&logo=react&logoColor=white"></a>
  <a href="#what-it-is-made-of"><img alt="Node.js 22" src="https://img.shields.io/badge/Node.js-22-3c873a?style=flat-square&labelColor=1d1a1e&logo=nodedotjs&logoColor=white"></a>
  <a href="#what-it-is-made-of"><img alt="PostgreSQL on Supabase" src="https://img.shields.io/badge/PostgreSQL-on_Supabase-336791?style=flat-square&labelColor=1d1a1e&logo=postgresql&logoColor=white"></a>
  <a href="#what-it-is-made-of"><img alt="Claude Opus 5.6 and Haiku 5.5" src="https://img.shields.io/badge/Claude-Opus_5.6_%2B_Haiku_5.5-d97757?style=flat-square&labelColor=1d1a1e&logo=claude&logoColor=white"></a>
  <a href="#what-it-is-made-of"><img alt="WhatsApp Business API" src="https://img.shields.io/badge/WhatsApp-Business_API-128c4b?style=flat-square&labelColor=1d1a1e&logo=whatsapp&logoColor=white"></a>
  <a href="#what-it-is-made-of"><img alt="Google Calendar" src="https://img.shields.io/badge/Google_Calendar-sync-3367d6?style=flat-square&labelColor=1d1a1e&logo=googlecalendar&logoColor=white"></a>
  <a href="#what-it-is-made-of"><img alt="ElevenLabs voice notes" src="https://img.shields.io/badge/ElevenLabs-voice_notes-6b1c45?style=flat-square&labelColor=1d1a1e&logo=elevenlabs&logoColor=white"></a>
  <a href="#what-it-is-made-of"><img alt="Stripe" src="https://img.shields.io/badge/Stripe-plans-635bff?style=flat-square&labelColor=1d1a1e&logo=stripe&logoColor=white"></a>
  <a href="#what-it-is-made-of"><img alt="Docker" src="https://img.shields.io/badge/Docker-ready-1d63ed?style=flat-square&labelColor=1d1a1e&logo=docker&logoColor=white"></a>
  <a href="#what-it-is-made-of"><img alt="Vercel" src="https://img.shields.io/badge/Vercel-ready-4a4a4a?style=flat-square&labelColor=1d1a1e&logo=vercel&logoColor=white"></a>
</p>

<p align="center">
  <a href="#see-it-work">See it work</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#compared-with-n8n-and-meta-business-agent">Comparison</a> ·
  <a href="docs/FAQ.md">FAQ</a> ·
  <a href="#work-with-us"><strong>Work with us</strong></a>
</p>

**Want it on your number without installing anything?** We are [Generation L](https://generationl.agency/?utm_source=github&utm_campaign=whatsapp-receptionist), we made it, and we set it up for businesses. [Get a proposal](https://generationl.agency/get-a-proposal?utm_source=github&utm_campaign=whatsapp-receptionist) or write to [christian@generationl.agency](mailto:christian@generationl.agency?subject=WhatsApp%20Receptionist).

## See it work

The practice closed at six. At 9:04 pm Sofia asks what teeth whitening costs, then if she can have it on Saturday. At 9:06 she knows the price and has an appointment, and nobody on the team has touched a phone.

<p>
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/booking-still.webp">
  <img src="docs/media/booking.webp" width="100%" alt="On WhatsApp, Sofia asks for teeth whitening on Saturday, gets three free times and picks the first. The appointment appears in the calendar, marked as booked by the assistant.">
</picture>
</p>

<p align="center"><em>Real screens of the app, running without a Claude key. The dental practice is made up: <code>npm run demo</code> creates it.</em></p>

You run it on your own server, with your own data, under the MIT license.

## What it does

### Books appointments in the chat

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/media/still/panel-booking.svg"><img src="docs/media/panel-booking.svg" width="100%" alt="A customer asks: Saturday morning? The free place on Saturday in the calendar becomes the appointment of Sofia, at ten."></picture>

Customers write the way they always do: "Saturday morning?", "next week after 5pm", "venerdì pomeriggio". The app reads the date, checks your opening hours, the length of the service and what is already taken, Google Calendar included, and offers up to three times. They move or cancel in the same chat.

A language model never decides whether 3 pm is free. That part is code, and the database refuses two appointments in the same slot.

### Calls a person when one is needed

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/media/still/panel-handoff.svg"><img src="docs/media/panel-handoff.svg" width="100%" alt="A customer writes: my tooth is bleeding! The bell rings, and Maya from the practice answers: come straight in, I will see you now."></picture>

An emergency, a legal threat, a customer who asks for someone: the conversation goes to the top of your screen, your team gets an email if you have connected an email service, and the customer hears that somebody is coming. From then on the assistant is silent in that chat until you hand it back.

A list of warning signs is checked before any AI reads the message, and the model is told to call a person too. No list catches every way of describing an emergency, so try it with the words your customers use.

<p>
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/handoff-still.webp">
  <img src="docs/media/handoff.webp" width="100%" alt="Marcus writes that his tooth is bleeding. The assistant tells him that someone has been alerted, the page of the day shows that one customer is waiting, and Maya from the practice replies in person.">
</picture>
</p>

### Knows your prices and your house rules

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/media/still/panel-prices.svg"><img src="docs/media/panel-prices.svg" width="100%" alt="A customer asks: how much is whitening? Three price tags: whitening 290 dollars, a filling 180 dollars, an aligner consultation free."></picture>

Prices, services and opening hours come from your settings. For everything else, from parking to aftercare, you write notes in plain words and the assistant answers from those.

<table>
  <tr>
    <td width="50%"><img src="docs/media/services.webp" alt="Services and prices: an aligner consultation is free, a check-up and cleaning is $120, an emergency visit is $95"></td>
    <td width="50%"><img src="docs/media/knowledge.webp" alt="What Ava knows: notes in plain words about parking, insurance and what to do before a whitening session"></td>
  </tr>
</table>

### Listens to voice notes, sends reminders, stops when asked

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/media/still/panel-voice.svg"><img src="docs/media/panel-voice.svg" width="100%" alt="A voice note of fourteen seconds becomes text: hi, can I move my appointment to Thursday?"></picture>

With an ElevenLabs key, voice notes are transcribed and answered in writing. Once Meta has approved your templates, reminders leave 24 hours and one hour before the appointment. A customer who writes STOP gets no more messages.

### Works for one business or for all your clients

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/media/still/panel-shops.svg"><img src="docs/media/panel-shops.svg" width="100%" alt="A customer asks: is this the barber? Three shops in a row, a dentist, a barber and a garage, each with its own bell."></picture>

One installation can host many businesses. Each has its own number, settings, notes and conversations, kept apart from the others. If you want to sell it as a service, monthly plans with Stripe are already in.

## One page tells you who is waiting

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/media/still/panel-today.svg"><img src="docs/media/panel-today.svg" width="100%" alt="You ask: who needs me? Marcus is at the top of the list because he needs a person. Sofia is booked, and the assistant is replying to Leo."></picture>

The first screen of the app is the people who need you, with what they wrote and since when. Under them, the appointments of the day.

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

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/media/still/panel-opus.svg"><img src="docs/media/panel-opus.svg" width="100%" alt="Upgraded with Claude Opus 5.6: the whole code, read again line by line."></picture>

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

<p>
<picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="docs/media/still/flow-tall.svg">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/still/flow.svg">
  <source media="(max-width: 600px)" srcset="docs/media/flow-tall.svg">
  <img src="docs/media/flow.svg" width="100%" alt="A WhatsApp message meets the fixed rules first: an emergency goes straight to a person. Then Claude Haiku 5.5 works out what the customer wants. For an appointment, booking code finds the real free times. For a question, Claude Opus 5.6 answers from your settings and notes. If they ask for a person, a person is called.">
</picture>
</p>

1. **Fixed rules read the message first.** Emergencies, legal threats, STOP and requests for a person are caught here, in English and Italian, before any AI.
2. **Haiku 5.5 sorts what is left.** Is it an appointment, a question, or somebody who wants a human?
3. **Appointments go to code.** It reads the date, looks for free times and books. No model decides if 3 pm is free.
4. **Questions go to Opus 5.6**, with your prices, your opening hours and your notes in front of it. If the answer has an amount of money that is not in them, code throws it away.
5. **The reply leaves at once**, and a job checks every minute that nothing was left behind.

If Claude is slow or down, the customer still gets an answer, written by rules from your settings.

[ARCHITECTURE.md](docs/ARCHITECTURE.md) follows a message from the webhook to the reply. There are also pages on the [database](docs/DATABASE.md) and the [API](docs/API.md).

## What it is made of

One app and one database, in **TypeScript** from the page to the webhook. The database rules are in **SQL**, written by hand so that you can read them. The style is plain **CSS**, without a component library.

<p>
  <a href="https://github.com/Hiberius/whatsapp-receptionist/search?l=typescript"><img alt="Share of TypeScript in the code" src="https://img.shields.io/github/languages/top/Hiberius/whatsapp-receptionist?style=for-the-badge&logo=typescript&logoColor=white&color=3178c6&labelColor=1d1a1e"></a>
  <a href="docs/PROJECT-STATUS.md"><img alt="1,057 unit tests" src="https://img.shields.io/badge/unit_tests-1%2C057-1f6a4b?style=for-the-badge&logo=vitest&logoColor=white&labelColor=1d1a1e"></a>
  <a href="docs/PROJECT-STATUS.md"><img alt="62 database tests" src="https://img.shields.io/badge/database_tests-62-1f6a4b?style=for-the-badge&logo=postgresql&logoColor=white&labelColor=1d1a1e"></a>
  <a href="docs/PROJECT-STATUS.md"><img alt="48 browser tests" src="https://img.shields.io/badge/browser_tests-48-1f6a4b?style=for-the-badge&logo=googlechrome&logoColor=white&labelColor=1d1a1e"></a>
  <a href="docs/DATABASE.md"><img alt="22 tables, all with row level security" src="https://img.shields.io/badge/tables-22%2C_all_with_RLS-6168b3?style=for-the-badge&logo=supabase&logoColor=white&labelColor=1d1a1e"></a>
</p>

| Part | Made with | Good to know |
| --- | --- | --- |
| App and API | Next.js 15, React 19, Node.js 22 | Eleven packages at runtime, so there is little to keep up to date |
| Language | TypeScript 5.9, strict | No `any` in the source, and Zod checks everything that comes in |
| Database | PostgreSQL on Supabase | Row level security on all 22 tables, tested in CI |
| AI | Claude Opus 5.6 and Haiku 5.5 | Change the models with two settings, or run without AI |
| WhatsApp | The official Business API, with [360dialog](https://360dialog.com) | No unofficial clients, which can get a number banned |
| Voice notes | ElevenLabs | Optional |
| Calendar | Google Calendar | Optional: the app has its own |
| Payments | Stripe | Only if you sell it as a service |
| Tests | Vitest, PGlite, Playwright | The database tests need no Docker |
| Where it runs | Vercel or Docker | [Both are explained](docs/DEPLOYMENT.md) |

## Who it is for

| You run | They write | It does |
| --- | --- | --- |
| A dental practice or a clinic | "My crown came off, can you see me today?" | Offers the next free visit, or calls you if it sounds urgent |
| A salon or a barber | "How much is a color, and is Friday free?" | Answers with your price list and three times |
| A studio, for physio, pilates or tattoos | "Can I move tomorrow to next week?" | Finds the appointment and moves it |
| A garage | "Do you do tires? Are you open now?" | Answers from your services, hours and notes |
| An agency | "Can you set this up for my clients?" | Gives each client a number and a separate space |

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

<a href="https://generationl.agency/get-a-proposal?utm_source=github&utm_campaign=whatsapp-receptionist"><img src="docs/media/panel-hire.svg" width="100%" alt="Want this on your number? We set it up, connect it to the tools you use, or build you something new. Generation L, christian@generationl.agency"></a>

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

[MIT](LICENSE). There is also a [page about the project](https://hiberius.github.io/whatsapp-receptionist/). Made by [Generation L](https://generationl.agency/?utm_source=github&utm_campaign=whatsapp-receptionist). Not affiliated with WhatsApp, Meta or Anthropic.
