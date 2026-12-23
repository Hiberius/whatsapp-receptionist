-- The audit log outlives the business it is about: the record of a deletion must
-- not disappear with what was deleted. audit_log.tenant_id and audit_log.user_id
-- become ON DELETE SET NULL. As plain references they made the deletion fail.
--
-- Actions written by src/server/gdpr/*:
--   gdpr.tenant.export.requested      -> Art. 15, a business downloads its data
--   gdpr.tenant.deletion.requested    -> Art. 17, 30 days to change your mind
--   gdpr.tenant.deletion.cancelled    -> the business changed its mind
--   gdpr.tenant.hard_delete.executed  -> deleted for good by the daily job
--   gdpr.customer.export.requested    -> Art. 15, for one customer
--   gdpr.customer.deletion.executed   -> Art. 17, for one customer

alter table public.audit_log
  drop constraint if exists audit_log_tenant_id_fkey;

alter table public.audit_log
  add constraint audit_log_tenant_id_fkey
  foreign key (tenant_id) references public.tenants(id) on delete set null;

alter table public.audit_log
  drop constraint if exists audit_log_user_id_fkey;

alter table public.audit_log
  add constraint audit_log_user_id_fkey
  foreign key (user_id) references public.users(id) on delete set null;

create index if not exists audit_log_action_idx on public.audit_log(action, created_at desc);
