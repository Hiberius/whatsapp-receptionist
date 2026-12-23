-- Messages from the public contact form (POST /api/contact). Whoever writes has
-- no account, so a row belongs to no business.
--
-- Only the service role reads and writes here: the rows hold the email addresses
-- of people who are not customers of any business. `processed_at` stays NULL
-- until somebody has dealt with the message.

create table if not exists public.contact_submissions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  company text,
  topic text not null check (topic in ('sales', 'support', 'agency', 'press', 'other')),
  message text not null,
  ip_address inet,
  user_agent text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists contact_submissions_created_idx
  on public.contact_submissions(created_at desc);

create index if not exists contact_submissions_unprocessed_idx
  on public.contact_submissions(created_at desc)
  where processed_at is null;

alter table public.contact_submissions enable row level security;

-- No policy for anon and authenticated: with row level security on, Postgres
-- refuses whatever no policy allows.
create policy contact_submissions_service_role_all on public.contact_submissions
  for all using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');
