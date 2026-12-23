import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/lib/errors/app-error';

const session = {
  requireSession: vi.fn(),
  requireAuthenticatedUser: vi.fn(),
};
const isSuperAdmin = vi.fn();

vi.mock('@/lib/auth/session', () => session);
vi.mock('@/lib/auth/super-admin', () => ({ isSuperAdmin }));
// The real one stops the render by throwing, and the guards rely on that.
vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));

const { requireSessionOrRedirect, requireSuperAdminOrRedirect } = await import('@/lib/auth/guards');

const SESSION = { userId: 'user_1', tenantId: 'tenant_1', role: 'owner' };
const USER = { id: 'user_1', email: 'owner@northlight.example' };
const SIGNED_OUT = new AppError('unauthorized', 'Authentication required');

beforeEach(() => {
  vi.resetAllMocks();
});

describe('requireSessionOrRedirect', () => {
  it('lets a member of a business in', async () => {
    session.requireSession.mockResolvedValue(SESSION);

    await expect(requireSessionOrRedirect()).resolves.toEqual(SESSION);
  });

  it('sends visitors to sign in', async () => {
    session.requireSession.mockRejectedValue(SIGNED_OUT);
    session.requireAuthenticatedUser.mockRejectedValue(SIGNED_OUT);

    await expect(requireSessionOrRedirect()).rejects.toThrow('redirect:/login');
  });

  /** They used to be sent to sign in, which sent them back here, forever. */
  it('sends people without a business yet to set it up', async () => {
    session.requireSession.mockRejectedValue(new AppError('forbidden', 'No tenant'));
    session.requireAuthenticatedUser.mockResolvedValue(USER);

    await expect(requireSessionOrRedirect()).rejects.toThrow('redirect:/onboarding');
  });
});

describe('requireSuperAdminOrRedirect', () => {
  it('lets a super admin in', async () => {
    session.requireAuthenticatedUser.mockResolvedValue(USER);
    isSuperAdmin.mockReturnValue(true);

    await expect(requireSuperAdminOrRedirect()).resolves.toEqual(USER);
  });

  it('sends visitors to sign in', async () => {
    session.requireAuthenticatedUser.mockRejectedValue(SIGNED_OUT);

    await expect(requireSuperAdminOrRedirect()).rejects.toThrow('redirect:/login');
  });

  it('sends everyone else to their own dashboard', async () => {
    session.requireAuthenticatedUser.mockResolvedValue(USER);
    isSuperAdmin.mockReturnValue(false);

    await expect(requireSuperAdminOrRedirect()).rejects.toThrow('redirect:/dashboard');
  });
});
