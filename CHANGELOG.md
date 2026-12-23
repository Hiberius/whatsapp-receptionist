# Changelog

All notable changes to **WhatsApp Receptionist** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- An illustrated README, with a cover that moves, a panel for each section, and what the project is made of.
- `npm run draw`: draws those pictures. Each one has a twin that stands still, for people who asked for less motion.
- A [page about the project](https://hiberius.github.io/whatsapp-receptionist/).

## [0.3.0] · Upgraded with Claude Opus 5.6 · 2026-12-23

We went through the whole code with Claude Opus 5.6, ran the app against a real database instead of fakes, and fixed what did not work. The product is now in English, made by [Generation L](https://generationl.agency/?utm_source=github&utm_campaign=whatsapp-receptionist), and called what the repository is called: WhatsApp Receptionist. The Ambrogio name is gone.

### Upgrading from 0.2

1. Update the database before the app: `npx supabase db push`. The tables can no longer be read from the browser with the public key. If you added a page that does, move that read to the server.
2. The two header names have new defaults. Send `x-webhook-secret` from 360dialog instead of `x-ambrogio-webhook-secret`, and `x-job-secret` to the jobs. To keep the old names, set `WHATSAPP_WEBHOOK_HEADER_NAME` and `INTERNAL_JOB_HEADER_NAME`.
3. Recordings go to a bucket called `whatsapp-media`. To keep the ones you have, set `SUPABASE_MEDIA_BUCKET="ambrogio-media"`.
4. Set `NEXT_PUBLIC_APP_URL` to the public address: the redirects after signing in use it.
5. With Docker, put a proxy with HTTPS in front: the app now listens on `127.0.0.1` only, and a second container runs the jobs. Redis is gone from the compose file.
6. If you named the models in your settings, change them to `claude-opus-5-6` and `claude-haiku-5-5`, or leave the lines empty.

`AMBROGIO_AI_AUTOREPLY_ENABLED` and `AMBROGIO_VOICE_STT_MIN_CONFIDENCE` lost their prefix, and the old names still work. [`.env.example`](.env.example) lists every setting that exists: the others can be deleted. [Going live](docs/DEPLOYMENT.md) has the whole procedure.

### Added

- English, next to Italian. Intents, dates, times, emergencies, STOP and every sentence exist in both, and the assistant answers in the language of the customer.
- Claude Opus 5.6 for the replies and Haiku 5.5 to sort the messages, by default.
- Prices, services, opening hours and notes of the business in what the model reads.
- A check on every amount of money the model writes. If it is not in the settings or the notes, the answer is thrown away and the real prices go out.
- A question before every cancellation. Only a yes cancels.
- A new interface, on computers and phones, that starts from who is waiting for a person.
- Screens for what only had an API: business and reply settings, Google Calendar, editing a note, taking a conversation and handing it back, signing out.
- `npm run demo`: a made-up dental practice with seven customers, through the real engine.
- `npm run media`: the pictures and the animations of the README, taken from the running app.
- `npm run jobs`: the scheduled jobs outside Vercel. Docker Compose starts it.
- Tests on a real Postgres, from [pull request #11](https://github.com/Hiberius/whatsapp-receptionist/pull/11) by [Murata](https://github.com/murantsu), and more after it.

### Fixed: replies

- Every request to Claude was refused, because it carried fields the API no longer accepts. The error was hidden and plain rules answered in its place.
- On a real database no message got a reply: a function existed in two versions and every call to it failed.
- A reply waited up to a minute in the queue. It now leaves as soon as it is written.
- After a handoff, the customer's next message switched the assistant back on. After a person replied, the assistant answered as well.
- "I have told the team" was sent without telling anybody.
- "Can I stop by tomorrow?" unsubscribed the customer.
- Customers who refused the times on offer were stuck for 30 minutes.
- "Next week after 5pm" looked only at the first 20 free times.
- The assistant introduced itself in every message, and confirmed every booking twice.
- Every appointment was saved under the name "WhatsApp customer".
- Voice notes were always transcribed as Italian, and reminders always written in it.
- "Not Monday" offered Monday, and "please don't cancel" canceled.
- The list of warning signs missed most ways of describing an emergency: 62 of the 78 we tried. It now catches all of them, in English and Italian, also when the assistant is switched off. No list is complete, so try it with your customers' words.
- A second emergency in a conversation already waiting for a person sent no email. It now sends one, every 15 minutes at most.
- Without a Claude key, "I need a check-up" was not a booking and "I was charged twice" did not reach a person.

### Fixed: installing and signing in

- The tables could not be created in an empty database, and the first setup of a business failed on every attempt.
- On a standard Supabase project the sign-in link did not work. Behind a proxy it led to `localhost`.
- In production every form of the public pages was blocked by our own security policy.
- With Docker nothing ran the jobs, so no message was ever sent.
- Signing up created two businesses, and people who had not finished were sent in circles.
- The script with the example data wrote to columns that do not exist.

### Fixed: lost and repeated messages

- If the server stopped halfway through a message, the retry from WhatsApp was taken for a duplicate and the customer got no answer.
- When the answer to "1" or "yes" got lost, the retry could say that the time was taken, or cancel another appointment. The same message now gets the same answer and changes nothing.
- Messages and voice notes left in the queue by a worker that died stayed there for good.
- A reply already sent could leave a second time when saving the result failed.
- A voice note that could not be read was set aside without telling anybody. It now goes to a person.
- A reminder could be saved and never sent.
- The contact form saved the message and notified nobody. It now writes to `OPS_ALERT_EMAIL`.

### Fixed: data

- An appointment could not be moved or canceled after its service had been switched off.
- Erasing a customer failed when an appointment was linked to a conversation, and the daily cleanup stopped at the same row every night. An erasure is now one transaction, and includes transcriptions and webhook events.
- Phone numbers typed with a `+` or spaces did not match the conversation or the opt-out.
- The logs of exports and of revoked opt-outs kept the full phone number, messages for a number of no business were kept, and an email that could not be sent was written to the log with its text.
- Recordings were never deleted, and the retention job stopped at the first error.
- The log of deletions kept the full phone number of the person who had been deleted.
- Exports stopped at 1,000 rows for each table without saying so, and included stored credentials.
- The daily reading of the WhatsApp templates always failed, so no reminder could be sent.
- The monthly count of conversations was always zero, and each AI call was counted as a whole cent.
- Saving the opening hours deleted lunch breaks.
- Long conversations showed the oldest messages instead of the newest.

### Security

- The tables can be reached only from the server. A signed-in user could otherwise have written to their own plan and role.
- An address after `next` or `returnTo` can no longer lead to another site.
- Sign-up emails are limited for each address, and the visitor's address is read from the part of `X-Forwarded-For` that a visitor cannot write.
- `/api/health/deep` no longer shows internal errors.
- `npm audit` reports no vulnerabilities, development tools included.

### Removed

- The Italian marketing site with its blog, prices and pages for each trade, and three legal pages that promised things we could not check. Privacy and terms are templates to fill in.
- The admin pages that were only a promise. One real page is left.
- Settings nobody read, and the Anthropic SDK, which nothing used.

---

## [0.2.1] · Isolation, monitoring and retention · 2026-07-27

Closes three of the gaps that 0.2.0 documented as open. Produced with **Claude Opus 5**.

### Added

- **Tenant isolation regression tests.** The in-memory Supabase fakes now record every `.eq()` argument, and dedicated suites assert that each tenant-scoped read carries its own `tenant_id` filter. Verified the only way that counts: by deleting a filter from production code and confirming a test turns red. **Before this change, removing a tenant filter left all 521 tests green** — the isolation that the whole multi-tenant model rests on was covered by nothing.
- **Health watchdog** (`/api/internal/jobs/health-watchdog`, every 15 minutes). Raises an email alert when the outbound queue stops draining: jobs ready but untouched past a threshold, a growing backlog, or messages that exhausted their retries. This is the exact failure that already happened here and went unnoticed — it is silent by construction, because every endpoint returns 200 while nothing is delivered. Deliberately a separate job from the outbox worker: if it were the same job, a stalled worker would also block the alert about the stalled worker.
- **Data retention job** (`/api/internal/jobs/data-retention`, daily). Enforces exactly the thresholds the public privacy policy states — 24 months for conversations, 90 days for voice data, 12 months for technical logs — with a dry-run mode, because the first pass over real data is irreversible. A test reads the privacy policy page and fails if code and public promise ever diverge.

### Fixed

- Voice media downloads now pass `tenantId`, so a tenant's audio is fetched with its own provider credentials rather than the global key.
- `WhatsAppProvisioningService` invalidates the per-tenant credential cache on connect and disconnect: a freshly rotated key would otherwise stay unused for up to five minutes while outbound messages failed with the old one.

### Changed

- Test suite: 521 → **544**.
- Five superseded Dependabot pull requests closed; GitHub security alerts on the default branch are at zero.

### Still open

Tenant isolation is now covered at the application level but **still not proven against the database**: RLS policies exist on all 22 tables and are never exercised at runtime. That remains the top item. Sentry is still absent, so individual unhandled exceptions are logged but not aggregated — wiring an SDK needs a real DSN to verify against, so it was not added blind.

---

## [0.2.0] · Production hardening · 2026-07-27

The release that turns a well-built backend into a product a customer can actually use.

Produced with **Claude Opus 5 in ultracode mode**: an eight-dimension audit in which every auditor
was followed by an adversarial verifier instructed to refute its findings, then two parallel
implementation workflows — 31 agents in total. The six gravest findings were additionally verified
by hand before any code was written. Full audit, including findings deliberately *not* acted on:
[`docs/audit/2026-07-27-audit-prodotto.md`](https://github.com/Hiberius/whatsapp-receptionist/blob/v0.2.1/docs/audit/2026-07-27-audit-prodotto.md).

### Fixed — the product did not work end to end

- **Vercel cron jobs never executed.** `vercel.json` scheduled five jobs while the routes exported only `POST`; Vercel Cron invokes with `GET`, so every run returned 405. The WhatsApp outbox was never drained and the product was silently mute in production. Added `GET` handlers plus shared auth accepting both Vercel's `Authorization: Bearer` and the self-hosted custom header, with timing-safe comparison on both.
- **Nobody could sign up or log in.** All four public forms posted `application/x-www-form-urlencoded` to routes that `JSON.parse` the raw body. Converted to JSON submission with real inline error feedback.
- **`/auth/callback` did not exist**, despite already being configured as the magic-link `emailRedirectTo` — every login email led to a 404. Implemented, handling both the PKCE and token-hash flows, with open-redirect validation on `next`.
- **The authenticated area had no auth guard.** `(dashboard)/layout.tsx` was 12 lines without `requireSession`; middleware only handled CSP. Guards now live in the layouts.
- **No tenant could receive messages.** `whatsapp_360dialog` had seven reads and zero writes: no code path created the `integrations` row the webhook resolves tenants by. Added a provisioning service and UI.
- **The dashboard displayed no real data.** Fifteen pages were static mocks; no component called any of the API routes. Now wired to the existing, already-tested services.
- **Onboarding field names did not match the API schema** (`business_name` vs `tenantName`), so submissions would have failed validation even in JSON.
- **`checkStripe` queried `api.stripe.com/v1`**, which returns 404 for any key, and therefore reported a revoked key as healthy. Now uses the authenticated `/v1/balance`.

### Fixed — security

- **Cross-tenant WhatsApp hijack.** The schema has no unique constraint on `(provider, external_account_id)`, so a tenant could claim another tenant's `phone_number_id` and receive their conversations. Ownership is now verified before write, with a deliberately generic error that does not disclose the owning tenant.
- **Single global WhatsApp API key for all tenants.** Every customer would have replied from the same number, sharing brand identity, quota and ban risk. Credentials are now resolved per tenant, cached with a TTL, and invalidated on auth failure and on connect/disconnect.
- **Tenant prompts could delete the safety rules.** A custom persona *replaced* the system prompt, silently removing the prohibitions on medical diagnosis and unkeepable promises. Composition is now `[safety, persona, output]` with immutable sections.
- **Open redirect** on the post-login `next` parameter.
- **Seven high-severity dependency vulnerabilities → zero in production.** Next.js 15.5.18 → 15.5.22 (SSRF in Server Actions on custom servers, App Router DoS), plus overrides for postcss, sharp, ws, js-yaml and vite. One dev-only advisory is accepted with a written reopening condition in [`docs/SECURITY-AUDIT-NOTES.md`](https://github.com/Hiberius/whatsapp-receptionist/blob/v0.2.1/docs/SECURITY-AUDIT-NOTES.md).

### Removed — unverifiable public claims

The site published invented data as if measured. All of it is gone:

- A hardcoded `aggregateRating` of 4.9/5 over 24 reviews in the `SoftwareApplication` JSON-LD, plus the placeholder reviews that backed it — a Google structured-data policy violation as well as a consumer-protection one
- A case study crediting €12,400 in recovered revenue, and the blog post that narrated it
- The `/about` origin story built on the same numbers
- Fabricated outcome metrics on all four vertical pages and their OG images
- Fabricated uptime percentages and incident history on `/status`, now replaced by real dependency probes
- Fabricated MRR, paying-customer counts, tenant and user lists, and **audit log entries** in the admin panel — the last being the gravest, since an audit log exists to evidence what actually happened

### Added

- **Human escalation.** `escalated` previously existed only as a type and was never written; `human_escalation_email` was stored and never read. A message saying "severe pain" received silence. Now: status change, operator email with context and deep link, and a reply telling the customer a human is coming.
- **Transactional email.** `email-templates.ts` was 223 lines of dead code. Added a Resend sender and a no-op sender that logs instead of delivering, so development does not break without an API key.
- **`fetchWithTimeout`.** No server-side HTTP call had a timeout; inside the WhatsApp webhook a slow dependency delayed the response to Meta until retry. Composes with the caller's existing signal instead of discarding it.
- **Tenant-editable AI persona**, versioned on the existing `ai_prompts` table.
- **Business hours and services configuration** — the data the AI computes availability from.
- **Knowledge base management.** Without it the pgvector RAG stayed empty by construction, leaving the AI with no source of truth about the tenant's business.
- **Conversations inbox with operator reply**, respecting WhatsApp's 24-hour service window and opt-out state.
- **56 Playwright E2E tests** covering exactly the flows that broke here: authenticated-area redirects, forms posting JSON without navigating, public pages free of console errors. They run without production secrets — an E2E suite that needs real credentials never runs.
- `loading.tsx` and `error.tsx` for the dashboard and admin segments.
- CI: a `dependency-audit` job, and `continue-on-error` removed from the gitleaks scan — a gate that cannot fail is not a gate.

### Changed

- **Italian date and time understanding.** "alle 3 del pomeriggio" parsed as 03:00, "il 15 maggio" was ignored, captured minutes were discarded. Time-of-day markers are now evaluated before the exact hour, and the evaluation set covers colloquial phrasings plus inputs containing no date at all, which must return nothing rather than guess.
- Voice media downloads now pass `tenantId`, instead of using the global key.
- README and roadmap claimed "Meta WhatsApp Cloud API" while the code uses 360dialog (`waba-v2.360dialog.io`). 360dialog is an official Meta BSP, so the substance held, but the name did not.
- Test suite: 369 → **521**.

---

## [0.1.0] · Public open-source release · 2026-05-09

First public-ready release. The codebase has been sanitized of business-specific branding (formerly `ambrogio-ai`) and rebranded to the generic **WhatsApp Receptionist** under the MIT license. All 369 tests pass, production build is verified, and the repo is ready to be self-hosted in 30 minutes.

> Rolls up 10 internal development commits (listed below in reverse chronological order) into one public 0.1.0 milestone.

### Added

- **MIT license** + open-source ready `package.json` (keywords, repo, homepage, bugs, author)
- **English-first `README.md`** with hero banner, badge cluster, feature grid, tech stack table, architecture map, GDPR & security section, roadmap, acknowledgments
- **Italian `README.it.md`** with dedicated SDI/GDPR Italian compliance section
- **Logo assets** (`public/icon.svg` + `public/logo.svg`) — chat bubble + AI listening dot pattern
- **Hero banner SVG** (`docs/screenshots/hero-banner.svg`) — split editorial layout, OKLCH palette
- **Screenshot placeholders** for landing, pricing, dental vertical, dashboard, admin, onboarding (1280×800 + 375×812 mobile)
- **`CHANGELOG.md`** following Keep a Changelog conventions
- **`docs/screenshots/README.md`** with Playwright capture instructions

### Changed

- Project renamed in `package.json`: `ambrogio-ai` → `whatsapp-receptionist`
- `package.json` `private: false` (was `true`) — open-source distribution

### Notes

- This release rolls up the full development history into one public-facing 0.1.0 tag.
- Future releases will follow strict SemVer with one entry per release.

---

## Development history (pre-public)

These entries document the engineering work that produced the codebase before it was open-sourced. They are kept here for transparency and reproducibility, in reverse chronological order.

### 2026-05-09 · Phase 10 — SEO PERFECT (`fc632d1`)

3-agent swarm (`searchfit-seo`) raises Lighthouse SEO score to 95–98/100. Schema markup audited and tightened (Organization, SoftwareApplication, FAQ, Breadcrumb), meta tags reviewed across all 35 pages, AI-visibility heuristics applied, internal linking strategy refined.

### 2026-05-09 · Phase 9 — Quality swarm (`160e852`)

4-agent swarm covering SEO (87), accessibility (95), TypeScript type quality, and design polish. Fraunces becomes the canonical display font (paired with Inter for body), tokens normalized to OKLCH, focus states audited, alt text verified.

### 2026-05-08 · Phase 8 — Visual audit (`27571b9`)

Visual audit swarm: a11y fixes (focus rings, ARIA labels, contrast), SEO fixes (canonical URLs, sitemap, robots.ts), UX polish (form validation messages, loading states), design polish (consistent spacing, typography rhythm).

### 2026-05-08 · Phase 7 — API + admin (`b675093`)

`POST /api/contact` (with rate-limit + Resend email), auth API hardening, full super-admin panel (overview, tenants, users, billing, audit, system, single-tenant detail), transactional email templates, Open Graph image generation (`opengraph-image.tsx`), dev-tools page (`/dev/components` for visual QA).

### 2026-05-08 · Phase 6 — Auxiliary pages + hardening (`000b655`)

Auxiliary pages (about, blog, blog/[slug], case-studies, changelog, contact, docs, help, help/articles/[slug], status), `/api/health` deep-check (DB, Redis, Stripe, WhatsApp, Anthropic), build hardening (CSP nonce strict, security headers tightened), test coverage thresholds (60% v8), API contract docs (`docs/api-contract.md`, `docs/api-quick-reference.md`).

### 2026-05-08 · Phase 5 — Testing infrastructure (`56fc7be`)

Vitest 4 with v8 coverage, fixtures for tenants/conversations/appointments/billing, integration tests for all API routes, smoke tests for critical flows. 251 tests at this point (final count: 369).

### 2026-05-08 · Phases 3.6 + 4 — Onboarding + calendar + billing + admin + SDI (`eca4ed7`)

4-step onboarding wizard, Google Calendar OAuth provider with encrypted token storage and conflict detection, Stripe Subscriptions + Customer Portal, super-admin foundation, **Italian SDI electronic invoicing** via Fatture in Cloud (`src/server/billing/sdi-invoicing.ts`).

### 2026-05-08 · Phase 3 — Frontend (`70c6641`)

Design system (OKLCH tokens, fluid typography, Fraunces + Inter), landing page, auth pages (login + register), tenant dashboard with sidebar (5 sections), legal pages (privacy, terms, DPA, cookie, security).

### 2026-05-08 · Phase 2 — Security & GDPR (`54a5845`)

CSP nonce-based middleware per request, GDPR Art. 15 (export) + Art. 17 (delete) endpoints with audit log, automatic PII redact in Pino logs (email, phone, fiscal_code, IBAN, OAuth tokens), Upstash Redis rate-limit policies (auth, onboarding, settings, GDPR export, contact), timing-safe webhook signature verification (Stripe + WhatsApp).

### 2026-05-08 · Phase 1 — Backend MVP baseline (`4f86b80`)

Initial baseline: Next.js 15.5 App Router, React 19, TypeScript 5.9 strict, Supabase Postgres EU + Drizzle ORM with RLS on all tables, Anthropic Claude SDK with prompt caching, ElevenLabs STT/TTS, Meta WhatsApp Cloud API integration, Pino logging, ESLint 9 flat + Prettier 3 + Husky.

---

[0.3.0]: https://github.com/Hiberius/whatsapp-receptionist/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/Hiberius/whatsapp-receptionist/releases/tag/v0.2.1
[0.2.0]: https://github.com/Hiberius/whatsapp-receptionist/releases/tag/v0.2.0
[0.1.0]: https://github.com/Hiberius/whatsapp-receptionist/releases/tag/v0.1.0
