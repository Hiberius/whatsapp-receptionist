import type { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createTenantTestDatabase, ids, useServiceRole } from './pglite-test-database';

const LOCK_SECONDS = 300;

/** A function can reach its time limit, or a server restart, with jobs in its hands. */
describe('jobs of a worker that stopped halfway', () => {
  let db: PGlite;
  let messageId: string;

  beforeEach(async () => {
    db = await createTenantTestDatabase();
    await useServiceRole(db);
    await db.exec(
      'delete from public.whatsapp_outbox_jobs; delete from public.whatsapp_voice_jobs',
    );
    await db.query(`update public.conversations set last_message_at = now() where id = $1`, [
      ids.conversationA,
    ]);
    const { rows } = await db.query<{ id: string }>(
      `insert into public.messages (tenant_id, conversation_id, direction, sender_type, content, status)
       values ($1, $2, 'outbound', 'ai', 'Booked!', 'pending') returning id`,
      [ids.tenantA, ids.conversationA],
    );
    messageId = rows[0]?.id ?? '';
  }, 60_000);

  afterEach(async () => {
    await db?.close();
  });

  const addOutboxJob = (lockedFor: string, sendStarted: boolean): Promise<unknown> =>
    db.query(
      `insert into public.whatsapp_outbox_jobs
         (tenant_id, message_id, recipient_identifier, payload, status, attempt_count, locked_by,
          locked_at, next_attempt_at, send_started_at)
       values ($1, $2, '12025550101', '{}', 'processing', 1, 'gone',
          now() - $3::interval, now() - interval '1 day', case when $4 then now() end)`,
      [ids.tenantA, messageId, lockedFor, sendStarted],
    );

  const claim = async (queue: 'outbox' | 'voice'): Promise<unknown[]> =>
    (
      await db.query(
        `select attempt_count from public.claim_whatsapp_${queue}_jobs(10, 'next', ${LOCK_SECONDS})`,
      )
    ).rows;

  it('takes back a message that was never sent', async () => {
    await addOutboxJob('10 minutes', false);

    expect(await claim('outbox')).toEqual([{ attempt_count: 2 }]);
    // The new lock holds: nobody else gets it.
    expect(await claim('outbox')).toEqual([]);
  });

  it('leaves a job alone while its worker may still be busy', async () => {
    await addOutboxJob('1 minute', false);

    expect(await claim('outbox')).toEqual([]);
  });

  it('does not send again a message that may have left, and says so', async () => {
    await addOutboxJob('10 minutes', true);

    expect(await claim('outbox')).toEqual([]);

    const { rows } = await db.query(
      `select job.status as job, job.last_error_code as error, message.status as message,
         message.metadata -> 'sendError' ->> 'code' as shown
       from public.whatsapp_outbox_jobs job
       join public.messages message on message.id = job.message_id`,
    );
    expect(rows).toEqual([
      {
        job: 'dead_letter',
        error: 'delivery_unknown',
        message: 'failed',
        shown: 'delivery_unknown',
      },
    ]);
  });

  it('takes back a voice note', async () => {
    await db.query(
      `insert into public.whatsapp_voice_jobs
         (tenant_id, message_id, media_id, status, attempt_count, locked_by, locked_at, next_attempt_at)
       values ($1, $2, 'media_1', 'processing', 1, 'gone', now() - interval '10 minutes',
         now() - interval '1 day')`,
      [ids.tenantA, ids.messageA],
    );

    expect(await claim('voice')).toEqual([{ attempt_count: 2 }]);
    expect(await claim('voice')).toEqual([]);
  });
});
