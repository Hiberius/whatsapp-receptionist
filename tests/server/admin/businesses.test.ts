import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/lib/errors/app-error';

const requireSuperAdmin = vi.fn();
const limit = vi.fn();
const from = vi.fn(() => ({ select: () => ({ order: () => ({ limit }) }) }));

vi.mock('@/lib/auth/super-admin', () => ({ requireSuperAdmin }));
vi.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: () => ({ from }) }));

const { listBusinesses } = await import('@/server/admin/businesses');

beforeEach(() => {
  vi.clearAllMocks();
  requireSuperAdmin.mockResolvedValue({ id: 'admin_1' });
});

describe('listBusinesses', () => {
  it('lists the accounts', async () => {
    limit.mockResolvedValue({
      data: [
        {
          id: 'tenant_1',
          name: 'Northlight Dental',
          plan: 'professional',
          status: 'active',
          created_at: '2026-12-01T09:00:00.000Z',
          deleted_at: null,
        },
      ],
      error: null,
    });

    expect(await listBusinesses()).toEqual([
      {
        id: 'tenant_1',
        name: 'Northlight Dental',
        plan: 'professional',
        status: 'active',
        createdAt: '2026-12-01T09:00:00.000Z',
        deletedAt: null,
      },
    ]);
  });

  it('checks the caller before it reads anything', async () => {
    requireSuperAdmin.mockRejectedValue(new AppError('forbidden', 'Super admin only'));

    await expect(listBusinesses()).rejects.toMatchObject({ code: 'forbidden' });
    expect(from).not.toHaveBeenCalled();
  });

  it('reports a failed read instead of an empty list', async () => {
    limit.mockResolvedValue({ data: null, error: { message: 'timeout' } });

    await expect(listBusinesses()).rejects.toMatchObject({ code: 'upstream_error' });
  });
});
