# Contributing

Bug reports, ideas, documentation and code are all welcome. By taking part you agree to our [code of conduct](CODE_OF_CONDUCT.md).

Found a security problem? Do not open an issue: write to us as described in [SECURITY.md](SECURITY.md).

## Set up

You need Node.js 22 and a free [Supabase](https://supabase.com) project.

```bash
git clone https://github.com/<you>/whatsapp-receptionist.git
cd whatsapp-receptionist
./scripts/setup.sh
npx supabase login
npx supabase link --project-ref <your project>   # asks for the database password
npx supabase db push
npm run dev
```

With `AI_AUTOREPLY_ENABLED="true"` in `.env.local`, `npm run demo` opens a made-up dental practice with seven customers. No WhatsApp number and no Claude key needed.

## Before you open a pull request

```bash
npm run verify       # types, linter, unit tests, database tests, row level security
npm run build
npm run test:e2e     # in a browser, on the build you have just made
```

The browser tests need Chromium: `npx playwright install chromium`, once.

CI runs the same checks, and also builds the Docker image, looks for secrets and audits the dependencies.

Keep a pull request to one subject. Say what was wrong or missing, and how you checked it. If you changed something people see, add a picture.

Commits follow [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `ci:`, `chore:`.

## How the code is written

[ARCHITECTURE.md](docs/ARCHITECTURE.md) explains where things are. The rules that matter in a review:

- A route checks its input with Zod, calls a service and answers. No logic in `src/app/api/`.
- A service receives what it depends on, so a test can hand it a fake.
- Every query made with the service role filters by `tenant_id`. The tests fail if it does not.
- A new table has row level security and a new migration file. Never edit a migration that has already run.
- A fix comes with a test that fails without it.
- Every sentence sent to a customer is in [`src/server/messages/`](src/server/messages/), in all the languages.
- Settings go through [`src/lib/env.ts`](src/lib/env.ts) and into `.env.example`.
- No `any`, no `console.log` in `src/`.

These paths decide who gets in and who reads what: `src/middleware.ts`, `src/lib/security/`, `src/lib/auth/`, the two `webhook-security.ts` and `supabase/migrations/`. Changes there need an explanation of why they are safe, besides a test.

## Adding a language

It is the contribution we would like most. English is the example to follow:

1. [`src/server/messages/en.ts`](src/server/messages/en.ts), the sentences.
2. [`src/server/ai/booking-language/english.ts`](src/server/ai/booking-language/english.ts), dates and times as people write them.
3. The words for emergencies and legal threats in [`sensitive-signals.ts`](src/server/ai/sensitive-signals.ts), and for STOP in [`opt-out.ts`](src/server/whatsapp/opt-out.ts).
4. The intents in [`intent-router.ts`](src/server/ai/intent-router.ts), used when there is no model.

You should speak it: a wrong date is worse than a missing language.

## Working with Claude Code

The repository has a [`CLAUDE.md`](CLAUDE.md) with commands, structure and rules, and much of this version was written that way. Code written with an assistant is welcome. You answer for it like for any other: read it, run it, and be ready to explain it.
