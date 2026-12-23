-- A worker can stop halfway: a function reaches its time limit, a server
-- restarts. Its jobs stayed in 'processing' for good, and the customer got no
-- answer. Now a job goes back in the queue when its lock has expired.
--
-- A voice note can be transcribed twice without harm. A message cannot be sent
-- twice, so the worker writes down the moment before it calls WhatsApp:
--   * stopped before that moment: nothing was sent, and the job starts again;
--   * stopped after it: nobody knows. The message is marked as failed, so that a
--     person can check, and it never leaves a second time.
alter table public.whatsapp_outbox_jobs
  add column if not exists send_started_at timestamptz;

create or replace function public.claim_whatsapp_outbox_jobs(
  p_limit integer default 10,
  p_lock_id text default null,
  p_lock_ttl_seconds integer default 300
)
returns table (
  id uuid,
  tenant_id uuid,
  message_id uuid,
  recipient_identifier text,
  customer_service_window_expires_at timestamptz,
  payload jsonb,
  attempt_count integer,
  max_attempts integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lock_expired_before timestamptz :=
    now() - make_interval(secs => greatest(p_lock_ttl_seconds, 1));
begin
  with unknown_outcome as (
    update public.whatsapp_outbox_jobs job
    set
      status = 'dead_letter',
      last_error_code = 'delivery_unknown',
      last_error_message = 'The worker stopped while it was sending this message.',
      locked_at = null,
      locked_by = null,
      updated_at = now()
    where job.status = 'processing'
      and job.send_started_at is not null
      and job.locked_at < v_lock_expired_before
    returning job.message_id, job.tenant_id
  )
  update public.messages message
  set
    status = 'failed',
    metadata = coalesce(message.metadata, '{}'::jsonb) || jsonb_build_object(
      'sendError', jsonb_build_object(
        'code', 'delivery_unknown',
        'message', 'The worker stopped while it was sending this message.'
      )
    ),
    updated_at = now()
  from unknown_outcome
  where message.id = unknown_outcome.message_id
    and message.tenant_id = unknown_outcome.tenant_id
    and message.status = 'pending';

  return query
  with candidates as (
    select
      job.id,
      conversation.last_message_at + interval '24 hours' as customer_service_window_expires_at
    from public.whatsapp_outbox_jobs job
    join public.messages message
      on message.id = job.message_id
      and message.tenant_id = job.tenant_id
      and message.direction = 'outbound'
    join public.conversations conversation
      on conversation.id = message.conversation_id
      and conversation.tenant_id = job.tenant_id
    where (
        job.status in ('pending', 'retry')
        and job.next_attempt_at <= now()
        and (job.locked_at is null or job.locked_at < v_lock_expired_before)
      )
      or (
        job.status = 'processing'
        and job.send_started_at is null
        and job.locked_at < v_lock_expired_before
      )
    order by job.next_attempt_at asc, job.created_at asc
    limit greatest(least(p_limit, 50), 1)
    for update of job skip locked
  )
  update public.whatsapp_outbox_jobs job
  set
    status = 'processing',
    locked_at = now(),
    locked_by = coalesce(nullif(p_lock_id, ''), gen_random_uuid()::text),
    attempt_count = job.attempt_count + 1,
    last_attempt_at = now(),
    send_started_at = null,
    updated_at = now()
  from candidates
  where job.id = candidates.id
  returning
    job.id,
    job.tenant_id,
    job.message_id,
    job.recipient_identifier,
    candidates.customer_service_window_expires_at,
    job.payload,
    job.attempt_count,
    job.max_attempts;
end;
$$;

revoke execute on function public.claim_whatsapp_outbox_jobs(integer, text, integer)
  from public, anon, authenticated;
grant execute on function public.claim_whatsapp_outbox_jobs(integer, text, integer)
  to service_role;

create or replace function public.claim_whatsapp_voice_jobs(
  p_limit integer default 10,
  p_lock_id text default null,
  p_lock_ttl_seconds integer default 300
)
returns table (
  id uuid,
  tenant_id uuid,
  message_id uuid,
  media_id text,
  media_mime_type text,
  media_sha256 text,
  payload jsonb,
  attempt_count integer,
  max_attempts integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lock_expired_before timestamptz :=
    now() - make_interval(secs => greatest(p_lock_ttl_seconds, 1));
begin
  return query
  with candidates as (
    select job.id
    from public.whatsapp_voice_jobs job
    where (
        job.status in ('pending', 'retry')
        and job.next_attempt_at <= now()
        and (job.locked_at is null or job.locked_at < v_lock_expired_before)
      )
      or (job.status = 'processing' and job.locked_at < v_lock_expired_before)
    order by job.next_attempt_at asc, job.created_at asc
    limit greatest(least(p_limit, 50), 1)
    for update skip locked
  )
  update public.whatsapp_voice_jobs job
  set
    status = 'processing',
    locked_at = now(),
    locked_by = coalesce(nullif(p_lock_id, ''), gen_random_uuid()::text),
    attempt_count = job.attempt_count + 1,
    last_attempt_at = now(),
    updated_at = now()
  from candidates
  where job.id = candidates.id
  returning
    job.id,
    job.tenant_id,
    job.message_id,
    job.media_id,
    job.media_mime_type,
    job.media_sha256,
    job.payload,
    job.attempt_count,
    job.max_attempts;
end;
$$;

revoke execute on function public.claim_whatsapp_voice_jobs(integer, text, integer)
  from public, anon, authenticated;
grant execute on function public.claim_whatsapp_voice_jobs(integer, text, integer)
  to service_role;
