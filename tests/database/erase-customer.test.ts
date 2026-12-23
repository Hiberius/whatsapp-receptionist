import type { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createTenantTestDatabase, ids, useServiceRole } from './pglite-test-database';

const phone = '12025550177';
const conversationId = '40000000-0000-4000-8000-000000000077';
const messageId = '50000000-0000-4000-8000-000000000077';

describe('personal data that has to go', () => {
  let db: PGlite;

  beforeEach(async () => {
    db = await createTenantTestDatabase();
    await useServiceRole(db);
    await db.query(
      `insert into public.conversations (id, tenant_id, channel, customer_identifier, last_message_at)
       values ($1, $2, 'whatsapp', $3, '2020-01-01')`,
      [conversationId, ids.tenantA, phone],
    );
    await db.query(
      `insert into public.messages (id, tenant_id, conversation_id, direction, sender_type, content)
       values ($1, $2, $3, 'inbound', 'customer', 'My tooth hurts')`,
      [messageId, ids.tenantA, conversationId],
    );
    await db.query(
      `insert into public.voice_events (tenant_id, message_id, direction, model, metadata)
       values ($1, $2, 'stt', 'test', $3)`,
      [ids.tenantA, messageId, { payload: { customerIdentifier: phone } }],
    );
    await db.query(
      `insert into public.webhook_events
         (tenant_id, provider, event_type, external_id, idempotency_key, payload)
       values ($1, 'whatsapp_360dialog', 'message', 'event-77', 'key-77', $2)`,
      [ids.tenantA, { from: phone, text: { body: 'My tooth hurts' } }],
    );
    // Typed by hand, and booked from the conversation.
    await db.query(
      `insert into public.appointments
         (tenant_id, conversation_id, customer_identifier, customer_name, customer_phone, scheduled_at)
       values ($1, $2, 'walk-in', 'Tom Baker', '+1 (202) 555-0177', '2030-02-01 15:00+00')`,
      [ids.tenantA, conversationId],
    );
    await db.query(
      `insert into public.opt_outs (tenant_id, channel, customer_identifier)
       values ($1, 'whatsapp', $2)`,
      [ids.tenantA, phone],
    );
  }, 60_000);

  afterEach(async () => {
    await db?.close();
  });

  const count = async (table: string): Promise<number> => {
    const { rows } = await db.query<{ total: number }>(
      `select count(*)::int as total from public.${table}`,
    );

    return rows[0]?.total ?? -1;
  };
  const tables = ['conversations', 'messages', 'voice_events', 'webhook_events', 'appointments'];
  const countAll = (): Promise<number[]> => Promise.all([...tables, 'opt_outs'].map(count));

  it('erases one customer everywhere, and nobody else', async () => {
    const before = await countAll();

    const { rows } = await db.query('select * from public.erase_customer($1, $2)', [
      ids.tenantA,
      '+1 202 555 0177',
    ]);

    expect(rows).toEqual([{ conversations: 1, messages: 1, appointments: 1, opt_outs: 1 }]);
    expect(await countAll()).toEqual(before.map((total) => total - 1));
  });

  it('does not reach into another business', async () => {
    const before = await countAll();

    await db.query('select * from public.erase_customer($1, $2)', [ids.tenantB, phone]);

    expect(await countAll()).toEqual(before);
  });

  it('takes the number out of the log, and keeps the log', async () => {
    await db.query(
      `insert into public.audit_log (tenant_id, action, resource_type, metadata)
       values ($1, 'whatsapp.opt_out.revoked', 'opt_out', $2)`,
      [ids.tenantA, { customerIdentifier: phone, revoked: true }],
    );

    await db.query('select * from public.erase_customer($1, $2)', [ids.tenantA, phone]);

    const { rows } = await db.query(
      `select metadata from public.audit_log where action = 'whatsapp.opt_out.revoked'`,
    );
    expect(rows).toEqual([{ metadata: { customerIdentifier: '***0177', revoked: true } }]);
  });

  it('refuses a number too short to be one', async () => {
    await expect(
      db.query('select * from public.erase_customer($1, $2)', [ids.tenantA, '12']),
    ).rejects.toThrow('invalid_customer');
  });

  it('lets an old conversation go and keeps the appointment', async () => {
    // What the daily cleanup does. It used to stop here, every night.
    await db.query('delete from public.conversations where id = $1', [conversationId]);

    const { rows } = await db.query(
      `select conversation_id, tenant_id from public.appointments where customer_name = 'Tom Baker'`,
    );
    expect(rows).toEqual([{ conversation_id: null, tenant_id: ids.tenantA }]);
  });
});
