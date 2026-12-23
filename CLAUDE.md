# WhatsApp Receptionist

Open-source AI receptionist for WhatsApp, by [Generation L](https://generationl.agency). One installation serves many businesses: each has a number, and the assistant answers, books appointments and calls a person when one is needed.

Next.js 15 (App Router), React 19, TypeScript, Supabase (Postgres, sign-in, storage), Claude Opus 5.6 and Haiku 5.5, 360dialog, ElevenLabs, Google Calendar, Stripe. Node.js 22.

## Commands

```bash
./scripts/setup.sh         # .env.local, secrets, dependencies
npm run dev                # http://localhost:3000
npm run demo               # a made-up practice with seven customers (needs `npm run dev`)

npm run verify             # types, lint, unit, database, row level security: run it before a commit
npm test                   # unit tests
npm run test:db            # all migrations and policies, on PGlite. No Docker
npm run build && npm run test:e2e
npm run lint:fix && npm run format

npm run media              # takes the pictures of the app in docs/media again, from the demo
npm run draw               # draws the cover, the panels and the share card of the README
npm run jobs               # runs the scheduled jobs outside Vercel
```

`npm run typecheck` and `npm run build` write to the same folder: one at a time.

## Where things are

- `src/server/whatsapp/`: webhook, queues, voice notes, templates, opt-outs. Start from `service.ts`, then `auto-reply.ts`.
- `src/server/ai/`: `reply-orchestrator.ts` decides who answers. `booking-flow/` books without a model. `booking-language/` reads dates.
- `src/server/messages/`: every sentence the code sends, in English and Italian.
- `src/server/`, the rest: one folder for each subject.
- `src/app/api/`: thin routes. `src/lib/env.ts`: every setting.
- `supabase/migrations/`: the schema. `tests/database/`: its tests.

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) follows a message from the webhook to the reply.

## Rules

- Route, service, repository. A route parses with Zod, calls a service and answers with `jsonHandler()`. Services receive their dependencies.
- The server uses the service role, which skips row level security: every query filters by `tenant_id`.
- A new table needs `tenant_id`, row level security, a policy, and a line in `src/server/gdpr/data-export.ts`. Always a new migration file.
- A model never decides a price, an opening hour or a free time.
- Emergencies and requests for a person are caught before any model, in every language.
- Text for customers goes in `src/server/messages/`, in both languages.
- New settings: `src/lib/env.ts` and `.env.example`, in the same commit.
- Fix a bug with a test that fails first.
- No `any`, no `console.log` in `src/`, no mutation of what you were given. Lint allows no warnings.
- English everywhere, American spelling. No em dashes and no emoji in the interface.
- Conventional Commits.

## Explain why it is safe

A change here needs a reason and a test: `src/middleware.ts`, `src/lib/security/`, `src/lib/auth/`, `src/lib/stripe/webhook-security.ts`, `src/lib/whatsapp/webhook-security.ts`, `supabase/migrations/`.

## Things that look wrong and are not

- `temperature` is missing from the Claude calls on purpose: the API version in use refuses it.
- The root layout is dynamic because every page needs a new CSP nonce. A static page would lose its scripts.
- The reply is written inside the webhook, with 5 and 13 seconds of limits: WhatsApp waits about 20.
- Replies leave right after the webhook answers, and the job every minute is the safety net.
