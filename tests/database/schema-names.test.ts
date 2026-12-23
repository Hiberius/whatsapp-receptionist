import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EXPIRING_TABLES } from '@/server/gdpr/data-retention';
import { TENANT_SCOPED_TABLES } from '@/server/gdpr/data-export';

import { createTenantTestDatabase } from './pglite-test-database';

/** Names of tables and columns are strings in the code: only a database can tell a typo. */
describe('names the code uses exist in the schema', () => {
  let db: PGlite;

  beforeAll(async () => {
    db = await createTenantTestDatabase();
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  it.each(Object.entries(EXPIRING_TABLES))(
    'retention can sweep %s by %s',
    async (table, column) => {
      await expect(
        db.query(`select id from public.${table} where ${column} < now() order by ${column}`),
      ).resolves.toBeDefined();
    },
  );

  it('exports every table that holds data of a business', async () => {
    const { rows } = await db.query<{ table_name: string }>(`
      select table_name from information_schema.columns
      where table_schema = 'public' and column_name = 'tenant_id'
    `);

    expect([...TENANT_SCOPED_TABLES].sort()).toEqual(
      ['tenants', ...rows.map((row) => row.table_name)].sort(),
    );
  });
});
