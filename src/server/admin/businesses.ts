import { z } from 'zod';

import { requireSuperAdmin } from '@/lib/auth/super-admin';
import { AppError } from '@/lib/errors/app-error';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const LIST_LIMIT = 200;

const businessRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  plan: z.string(),
  status: z.string(),
  created_at: z.string(),
  deleted_at: z.string().nullable(),
});

export interface AdminBusiness {
  readonly id: string;
  readonly name: string;
  readonly plan: string;
  readonly status: string;
  readonly createdAt: string;
  /** Set while the 30 days before the final deletion run. */
  readonly deletedAt: string | null;
}

/**
 * Every business on this installation, newest first.
 *
 * It reads with the service role, which ignores row level security, so it checks
 * the caller itself instead of trusting the page. Only what identifies an
 * account: no conversations, no customers.
 */
export async function listBusinesses(): Promise<readonly AdminBusiness[]> {
  await requireSuperAdmin();

  const { data, error } = await createSupabaseAdminClient()
    .from('tenants')
    .select('id, name, plan, status, created_at, deleted_at')
    .order('created_at', { ascending: false })
    .limit(LIST_LIMIT);

  if (error) {
    throw new AppError('upstream_error', 'Failed to list businesses', {
      cause: error,
      expose: false,
    });
  }

  return z
    .array(businessRowSchema)
    .parse(data)
    .map((row) => ({
      id: row.id,
      name: row.name,
      plan: row.plan,
      status: row.status,
      createdAt: row.created_at,
      deletedAt: row.deleted_at,
    }));
}
