# Security

## Reporting a problem

Please do not open a public issue. Write to **[christian@generationl.agency](mailto:christian@generationl.agency?subject=Security)** with "security" in the subject.

Tell us what an attacker could do and how to reproduce it: the file or the endpoint, the steps, and the version or commit. A proof of concept helps.

We answer within two working days, and tell you what we found within a week. When the fix is out we publish what happened, with your name if you want it there. Please give us that time before you write about it.

## Versions

| Version | Fixes |
| --- | --- |
| 0.3 | yes |
| 0.2 and earlier | no: update, [several of the fixes in 0.3](CHANGELOG.md) are about security |

## What we want to hear about

- Reading or changing the data of another business.
- Getting in without an account, or doing more than your role allows.
- Making the app accept a fake message or a fake payment.
- Secrets that end up in a page, a log or the repository.
- Making the assistant break its fixed rules, or reveal what it should not, with a message.
- Getting around a rate limit on sign-in, exports or deletions.

Attacks on people, on the services we depend on, or that need somebody's unlocked computer are out of scope. So is flooding a server with traffic.

## If you run it yourself

- Keep it behind HTTPS and a proxy that writes `X-Forwarded-For`.
- Keep `SUPABASE_SERVICE_ROLE_KEY`, `INTERNAL_JOB_SECRET` and `INTEGRATION_CREDENTIALS_ENCRYPTION_KEY` on the server. Whoever has the first one reads everything.
- Update. We say in the [changelog](CHANGELOG.md) when a version fixes a security problem.

[How the app protects data](docs/ARCHITECTURE.md#security), and [who can read what in the database](docs/DATABASE.md#who-can-read-what).
