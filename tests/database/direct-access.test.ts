import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createTenantTestDatabase,
  ids,
  tenantScopedTables,
  useServiceRole,
  useTenantClaims,
} from './pglite-test-database';

/**
 * The anon key is public and every user can read their own token, so anyone
 * signed in can call the REST API without going through the app.
 */
describe('a signed-in user calling the database directly', () => {
  let db: PGlite;

  beforeAll(async () => {
    db = await createTenantTestDatabase();
    await useTenantClaims(db, { tenantId: ids.tenantA, tenantRole: 'owner' });
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  it.each([
    ['give their business a paid plan', "update public.tenants set plan = 'agency'"],
    ['extend the trial', "update public.tenants set trial_ends_at = now() + interval '9 years'"],
    ['change their own role', "update public.users set role = 'owner'"],
    ['reset their usage', 'update public.usage_metrics set messages_count = 0'],
    ['read stored credentials', 'select credentials from public.integrations'],
  ])('cannot %s', async (_what, statement) => {
    await expect(db.query(statement)).rejects.toThrow(/permission denied/i);
  });

  it.each([...tenantScopedTables, 'contact_submissions'])('cannot read %s', async (table) => {
    await expect(db.query(`select * from public.${table}`)).rejects.toThrow(/permission denied/i);
  });

  it('leaves the server able to do its job', async () => {
    await useServiceRole(db);

    const { rows } = await db.query<{ plan: string }>(
      "update public.tenants set plan = 'starter' where id = $1 returning plan",
      [ids.tenantA],
    );

    expect(rows).toEqual([{ plan: 'starter' }]);
  });
});
