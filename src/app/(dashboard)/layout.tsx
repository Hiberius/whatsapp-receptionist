import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { DashboardShell } from '@/components/dashboard/DashboardShell';
import { PRODUCT_NAME } from '@/lib/brand';
import { requireSessionOrRedirect } from '@/lib/auth/guards';
import type { AuthSession } from '@/lib/auth/session';
import { logger } from '@/lib/logging/logger';
import { createConversationInboxService } from '@/server/conversations/inbox';
import { getWorkspace } from '@/server/workspace/workspace';

export const metadata: Metadata = {
  title: { template: `%s · ${PRODUCT_NAME}`, default: PRODUCT_NAME },
  robots: { index: false, follow: false },
};

/**
 * Every page below goes through this check, so a new screen is protected from
 * the day it is written. The middleware cannot do it: it only sets security
 * headers and knows nothing about sessions.
 */
export default async function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  const session = await requireSessionOrRedirect();
  const [businessName, waitingCount] = await Promise.all([
    readBusinessName(),
    readWaiting(session),
  ]);

  return (
    <DashboardShell businessName={businessName} waitingCount={waitingCount}>
      {children}
    </DashboardShell>
  );
}

// The frame must survive a slow database: the page inside says what went wrong.
async function readBusinessName(): Promise<string> {
  try {
    return (await getWorkspace()).businessName;
  } catch (error) {
    logger.error({ err: error }, 'Dashboard frame: the business could not be read');
    return 'Your business';
  }
}

async function readWaiting(session: AuthSession): Promise<number> {
  try {
    return await createConversationInboxService().countWaiting({ session });
  } catch (error) {
    logger.error({ err: error }, 'Dashboard frame: waiting conversations could not be counted');
    return 0;
  }
}
