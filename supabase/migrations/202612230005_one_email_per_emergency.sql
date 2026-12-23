-- An emergency in a conversation that already waits for a person sends a second
-- email. This is when the last one left, so that ten messages about the same
-- emergency do not send ten.
alter table public.conversations
  add column if not exists emergency_alerted_at timestamptz;
