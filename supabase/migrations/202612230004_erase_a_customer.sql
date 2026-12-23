-- 1. An appointment outlives the conversation it came from. As plain references
--    these two made every deletion of such a conversation fail: the erasure of a
--    customer stopped halfway, and the daily cleanup stopped at the same row
--    every night.
alter table public.appointments
  drop constraint if exists appointments_conversation_id_fkey;

alter table public.appointments
  drop constraint if exists appointments_tenant_conversation_fkey;

-- Only conversation_id is cleared: the appointment still belongs to its business.
alter table public.appointments
  add constraint appointments_tenant_conversation_fkey
  foreign key (tenant_id, conversation_id)
  references public.conversations (tenant_id, id)
  on delete set null (conversation_id)
  not valid;

-- 2. WhatsApp writes numbers as digits only. Numbers typed by hand kept their
--    "+" and spaces, and no longer matched the conversation or the opt-out.
update public.appointments
set customer_identifier = regexp_replace(customer_identifier, '\D', '', 'g')
where customer_identifier ~ '^\+?[0-9 ().-]{8,}$' and customer_identifier ~ '\D';

update public.appointments
set customer_phone = regexp_replace(customer_phone, '\D', '', 'g')
where customer_phone ~ '^\+?[0-9 ().-]{8,}$' and customer_phone ~ '\D';

-- 3. GDPR art. 17. One transaction: either everything about this customer is
--    gone, or nothing has changed and the request can be made again. Recordings
--    are files, so the server erases them first.
create or replace function public.erase_customer(p_tenant_id uuid, p_customer text)
returns table (conversations integer, messages integer, appointments integer, opt_outs integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer text := regexp_replace(coalesce(p_customer, ''), '\D', '', 'g');
  v_conversations uuid[];
  v_deleted_conversations integer;
  v_deleted_messages integer;
  v_deleted_appointments integer;
  v_deleted_opt_outs integer;
begin
  if p_tenant_id is null or length(v_customer) < 8 then
    raise exception 'invalid_customer';
  end if;

  select coalesce(array_agg(conversation.id), '{}')
  into v_conversations
  from public.conversations conversation
  where conversation.tenant_id = p_tenant_id
    and conversation.customer_identifier = v_customer;

  -- Before the messages: the link to them is cleared when they go.
  delete from public.voice_events voice
  using public.messages message
  where voice.tenant_id = p_tenant_id
    and message.tenant_id = p_tenant_id
    and message.id = voice.message_id
    and message.conversation_id = any (v_conversations);

  -- What the provider sent us, word for word: the number, the name, the text.
  delete from public.webhook_events event
  where event.tenant_id = p_tenant_id
    and strpos(event.payload::text, '"' || v_customer || '"') > 0;

  delete from public.appointments appointment
  where appointment.tenant_id = p_tenant_id
    and v_customer in (
      regexp_replace(appointment.customer_identifier, '\D', '', 'g'),
      regexp_replace(coalesce(appointment.customer_phone, ''), '\D', '', 'g')
    );
  get diagnostics v_deleted_appointments = row_count;

  delete from public.messages message
  where message.tenant_id = p_tenant_id
    and message.conversation_id = any (v_conversations);
  get diagnostics v_deleted_messages = row_count;

  delete from public.conversations conversation
  where conversation.tenant_id = p_tenant_id
    and conversation.id = any (v_conversations);
  get diagnostics v_deleted_conversations = row_count;

  -- The log stays, because it says who did what. The number does not.
  update public.audit_log entry
  set metadata = replace(
    entry.metadata::text,
    '"' || v_customer || '"',
    '"***' || right(v_customer, 4) || '"'
  )::jsonb
  where entry.tenant_id = p_tenant_id
    and strpos(entry.metadata::text, '"' || v_customer || '"') > 0;

  delete from public.opt_outs opt_out
  where opt_out.tenant_id = p_tenant_id
    and opt_out.customer_identifier = v_customer;
  get diagnostics v_deleted_opt_outs = row_count;

  return query
  select v_deleted_conversations, v_deleted_messages, v_deleted_appointments, v_deleted_opt_outs;
end;
$$;

revoke execute on function public.erase_customer(uuid, text) from public, anon, authenticated;
grant execute on function public.erase_customer(uuid, text) to service_role;

-- 4. The log of exports and of revoked opt-outs kept the whole number, also
--    after an erasure.
update public.audit_log
set metadata = (metadata - 'customerPhone' - 'customerIdentifier')
  || jsonb_build_object(
    'customerMasked',
    '***' || right(coalesce(metadata ->> 'customerPhone', metadata ->> 'customerIdentifier'), 4)
  )
where metadata ?| array['customerPhone', 'customerIdentifier'];

-- 5. Events for a number that belongs to no business. No customer of ours can
--    ask to erase them, so what they say is not kept.
update public.webhook_events
set payload = '{}'
where tenant_id is null
  and provider = 'whatsapp_360dialog'
  and payload <> '{}';
