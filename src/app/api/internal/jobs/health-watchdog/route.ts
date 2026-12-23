import { type NextRequest, type NextResponse } from 'next/server';

import { jsonHandler } from '@/lib/api/json';
import { assertInternalJobAuth } from '@/lib/security/internal-job-auth';
import { createHealthWatchdogService } from '@/server/monitoring/health-watchdog';

export const runtime = 'nodejs';

/**
 * Watches the outgoing queue and raises the alarm when it stops draining.
 *
 * A job of its own on purpose: if it ran inside the outbox worker, a stopped
 * worker would also stop the alarm about the stopped worker.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  return jsonHandler(async () => {
    assertInternalJobAuth(request.headers);

    const service = createHealthWatchdogService();

    return service.check();
  }, request);
}

/** Vercel Cron calls jobs with GET. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  return POST(request);
}
