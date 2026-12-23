-- The browser signs in with Supabase and does nothing else: every read and
-- write goes through the server, which checks the role and the plan first.
--
-- Supabase grants every table to signed-in users by default and leaves the rest
-- to row level security. That protects one business from another. It does not
-- stop an owner from calling the REST API directly to change their own plan,
-- or an admin from making themselves an owner.
--
-- The policies stay as a second barrier, and are what you build on if you want
-- the browser to read a table: grant that table, and only what it needs.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
