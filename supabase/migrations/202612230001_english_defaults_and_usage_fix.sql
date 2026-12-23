-- v0.3.0

-- 1. Usage counter -----------------------------------------------------------
-- 202604270002 meant to replace increment_usage_metrics() with a version that
-- also counts voice notes. A new parameter makes a new function, so both stayed
-- in place, and PostgREST refuses to choose between the two (PGRST203, HTTP
-- 300). Every inbound message was saved and then failed here, before the reply.
drop function if exists public.increment_usage_metrics(uuid, date, integer, integer, integer);
drop function if exists public.increment_usage_metrics(
  uuid, date, integer, integer, integer, integer
);

-- One reply costs a fraction of a cent: whole cents counted a classification as
-- a hundred times its price.
alter table public.usage_metrics alter column ai_cost_cents type numeric(14, 4);
alter table public.messages alter column cost_cents type numeric(14, 4);

create function public.increment_usage_metrics(
  p_tenant_id uuid,
  p_metric_month date,
  p_messages_delta integer default 0,
  p_conversations_delta integer default 0,
  p_ai_cost_cents_delta numeric default 0,
  p_voice_messages_delta integer default 0
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.usage_metrics (
    tenant_id,
    metric_month,
    messages_count,
    conversations_count,
    ai_cost_cents,
    voice_messages_count
  )
  values (
    p_tenant_id,
    p_metric_month,
    greatest(p_messages_delta, 0),
    greatest(p_conversations_delta, 0),
    greatest(p_ai_cost_cents_delta, 0),
    greatest(p_voice_messages_delta, 0)
  )
  on conflict (tenant_id, metric_month)
  do update set
    messages_count = public.usage_metrics.messages_count + excluded.messages_count,
    conversations_count =
      public.usage_metrics.conversations_count + excluded.conversations_count,
    ai_cost_cents = public.usage_metrics.ai_cost_cents + excluded.ai_cost_cents,
    voice_messages_count =
      public.usage_metrics.voice_messages_count + excluded.voice_messages_count,
    updated_at = now();
end;
$$;

revoke execute on function public.increment_usage_metrics(
  uuid, date, integer, integer, numeric, integer
) from public, anon, authenticated;
grant execute on function public.increment_usage_metrics(
  uuid, date, integer, integer, numeric, integer
) to service_role;

-- 2. Defaults for new businesses ----------------------------------------------
-- Existing rows keep what they have.
alter table public.tenant_config
  add column if not exists currency text not null default 'EUR'
  check (currency ~ '^[A-Z]{3}$');
alter table public.tenant_config alter column assistant_name set default 'Ava';
alter table public.tenant_config alter column default_locale set default 'en-US';
alter table public.tenants alter column timezone set default 'UTC';
alter table public.tenants alter column country set default 'US';

-- 3. Onboarding --------------------------------------------------------------
-- Postgres rejected every call, so no business could sign up: "returning ...
-- trial_ends_at" is also the name of an output column, and the IP address was
-- inserted as text into an inet column.

create or replace function public.create_tenant_onboarding(
  p_user_id uuid,
  p_user_email text,
  p_full_name text,
  p_tenant jsonb,
  p_config jsonb,
  p_services jsonb,
  p_business_hours jsonb,
  p_audit jsonb
)
returns table (
  tenant_id uuid,
  tenant_slug text,
  tenant_name text,
  trial_ends_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id uuid;
  v_tenant_slug text;
  v_tenant_name text;
  v_trial_ends_at timestamptz;
begin
  if auth.role() <> 'service_role' then
    raise insufficient_privilege using message = 'service_role required';
  end if;

  if exists (select 1 from public.users where id = p_user_id) then
    raise unique_violation using message = 'user already has a tenant membership';
  end if;

  if p_services is null or jsonb_typeof(p_services) <> 'array' then
    raise exception 'p_services must be a JSON array';
  end if;

  if p_business_hours is null or jsonb_typeof(p_business_hours) <> 'array' then
    raise exception 'p_business_hours must be a JSON array';
  end if;

  insert into public.tenants (
    name,
    slug,
    plan,
    status,
    billing_email,
    country,
    timezone,
    business_type,
    trial_ends_at
  )
  values (
    p_tenant ->> 'name',
    p_tenant ->> 'slug',
    'trial',
    'active',
    p_tenant ->> 'billingEmail',
    coalesce(p_tenant ->> 'country', 'US'),
    coalesce(p_tenant ->> 'timezone', 'UTC'),
    nullif(p_tenant ->> 'businessType', ''),
    (p_tenant ->> 'trialEndsAt')::timestamptz
  )
  returning tenants.id, tenants.slug, tenants.name, tenants.trial_ends_at
  into v_tenant_id, v_tenant_slug, v_tenant_name, v_trial_ends_at;

  insert into public.users (
    id,
    tenant_id,
    role,
    full_name,
    phone
  )
  values (
    p_user_id,
    v_tenant_id,
    'owner',
    nullif(p_full_name, ''),
    nullif(p_config ->> 'phone', '')
  );

  insert into public.tenant_config (
    tenant_id,
    studio_name,
    assistant_name,
    city,
    address,
    phone,
    email,
    default_locale,
    currency,
    ai_disclosure_enabled,
    auto_reply_enabled,
    voice_messages_enabled,
    voice_replies_enabled,
    booking_min_lead_minutes,
    booking_slot_step_minutes,
    booking_buffer_minutes,
    booking_max_days_ahead,
    elevenlabs_voice_id,
    elevenlabs_stt_model,
    elevenlabs_tts_model,
    human_escalation_email
  )
  values (
    v_tenant_id,
    p_config ->> 'studioName',
    coalesce(p_config ->> 'assistantName', 'Ava'),
    nullif(p_config ->> 'city', ''),
    nullif(p_config ->> 'address', ''),
    nullif(p_config ->> 'phone', ''),
    nullif(p_config ->> 'email', ''),
    coalesce(p_config ->> 'defaultLocale', 'en-US'),
    coalesce(p_config ->> 'currency', 'EUR'),
    coalesce((p_config ->> 'aiDisclosureEnabled')::boolean, true),
    coalesce((p_config ->> 'autoReplyEnabled')::boolean, false),
    coalesce((p_config ->> 'voiceMessagesEnabled')::boolean, true),
    coalesce((p_config ->> 'voiceRepliesEnabled')::boolean, false),
    coalesce((p_config ->> 'bookingMinLeadMinutes')::integer, 120),
    coalesce((p_config ->> 'bookingSlotStepMinutes')::integer, 15),
    coalesce((p_config ->> 'bookingBufferMinutes')::integer, 0),
    coalesce((p_config ->> 'bookingMaxDaysAhead')::integer, 30),
    nullif(p_config ->> 'elevenlabsVoiceId', ''),
    coalesce(p_config ->> 'elevenlabsSttModel', 'scribe_v2'),
    coalesce(p_config ->> 'elevenlabsTtsModel', 'eleven_flash_v2_5'),
    nullif(p_config ->> 'humanEscalationEmail', '')
  );

  insert into public.services (
    tenant_id,
    name,
    description,
    duration_minutes,
    price_cents,
    active
  )
  select
    v_tenant_id,
    service ->> 'name',
    nullif(service ->> 'description', ''),
    coalesce((service ->> 'durationMinutes')::integer, 30),
    nullif(service ->> 'priceCents', '')::integer,
    coalesce((service ->> 'active')::boolean, true)
  from jsonb_array_elements(p_services) as service;

  insert into public.business_hours (
    tenant_id,
    weekday,
    opens_at,
    closes_at,
    active
  )
  select
    v_tenant_id,
    (hour ->> 'weekday')::integer,
    (hour ->> 'opensAt')::time,
    (hour ->> 'closesAt')::time,
    coalesce((hour ->> 'active')::boolean, true)
  from jsonb_array_elements(p_business_hours) as hour;

  insert into public.audit_log (
    tenant_id,
    user_id,
    action,
    resource_type,
    resource_id,
    ip_address,
    user_agent,
    metadata
  )
  values (
    v_tenant_id,
    p_user_id,
    'onboarding.tenant.created',
    'tenant',
    v_tenant_id,
    nullif(p_audit ->> 'ipAddress', '')::inet,
    nullif(p_audit ->> 'userAgent', ''),
    jsonb_build_object(
      'source', 'api',
      'billingEmail', p_tenant ->> 'billingEmail',
      'servicesCount', jsonb_array_length(p_services),
      'businessHoursCount', jsonb_array_length(p_business_hours)
    )
  );

  return query
  select v_tenant_id, v_tenant_slug, v_tenant_name, v_trial_ends_at;
end;
$$;
