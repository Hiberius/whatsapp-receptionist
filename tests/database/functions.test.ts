import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTenantTestDatabase, ids, useServiceRole } from './pglite-test-database';

const month = '2030-03-01';

describe('database functions', () => {
  let db: PGlite;

  beforeAll(async () => {
    db = await createTenantTestDatabase();
    await useServiceRole(db);
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  it('has one version of every function', async () => {
    // PostgREST answers HTTP 300 when two versions accept the same arguments.
    // It happened to increment_usage_metrics, and no message was ever answered.
    const { rows } = await db.query<{ name: string }>(`
      select p.proname as name
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and not exists (
          select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e'
        )
      group by p.proname
      having count(*) > 1
    `);

    expect(rows).toEqual([]);
  });

  it('adds up messages, voice notes and fractions of a cent', async () => {
    const increment = `select public.increment_usage_metrics(
      p_tenant_id => $1, p_metric_month => $2, p_messages_delta => 1,
      p_conversations_delta => 0, p_ai_cost_cents_delta => $3
    )`;
    await db.query(increment, [ids.tenantA, month, 0.0128]);
    await db.query(increment, [ids.tenantA, month, 0.4]);
    await db.query(
      `select public.increment_usage_metrics(
        p_tenant_id => $1, p_metric_month => $2, p_voice_messages_delta => 1
      )`,
      [ids.tenantA, month],
    );

    const { rows } = await db.query(
      `select messages_count, voice_messages_count, ai_cost_cents::float8 as cost
       from public.usage_metrics where tenant_id = $1 and metric_month = $2`,
      [ids.tenantA, month],
    );

    expect(rows).toEqual([{ messages_count: 2, voice_messages_count: 1, cost: 0.4128 }]);
  });

  it('starts a new business in English, with its own currency', async () => {
    const userId = '20000000-0000-4000-8000-000000000009';
    await db.exec('reset role');
    await db.query('insert into auth.users (id) values ($1)', [userId]);
    await db.query("select set_config('request.jwt.claims', $1, false)", [
      JSON.stringify({ role: 'service_role' }),
    ]);

    const created = await db.query<{ tenant_id: string }>(
      `select tenant_id from public.create_tenant_onboarding(
        $1, 'owner@example.com', 'Owner', $2, $3, '[]', '[]', '{}'
      )`,
      [
        userId,
        { name: 'Bright Smile', slug: 'bright-smile', billingEmail: 'owner@example.com' },
        { studioName: 'Bright Smile', currency: 'USD' },
      ],
    );
    const { rows } = await db.query(
      `select assistant_name, default_locale, currency
       from public.tenant_config where tenant_id = $1`,
      [created.rows[0]?.tenant_id],
    );

    expect(rows).toEqual([{ assistant_name: 'Ava', default_locale: 'en-US', currency: 'USD' }]);
  });
});
