import { NextResponse } from 'next/server';

import { type HealthCheck, overallStatus, runHealthChecks } from '@/lib/health/checks';
import { logger } from '@/lib/logging/logger';
import { APP_VERSION, SERVICE_NAME } from '@/lib/version';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type PublicCheck = Omit<HealthCheck, 'details'>;

interface DeepHealthResponse {
  ok: boolean;
  service: string;
  version: string;
  timestamp: string;
  checks: readonly PublicCheck[];
}

export async function GET(): Promise<NextResponse<DeepHealthResponse>> {
  const checks = await runHealthChecks();
  const ok = overallStatus(checks) === 'ok';

  if (!ok) {
    // The reasons stay here: this endpoint is public and they can name internal hosts.
    logger.warn({ checks }, 'Health check: a dependency is not answering');
  }

  return NextResponse.json(
    {
      ok,
      service: SERVICE_NAME,
      version: APP_VERSION,
      timestamp: new Date().toISOString(),
      checks: checks.map(({ details: _details, ...check }) => check),
    },
    { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}
