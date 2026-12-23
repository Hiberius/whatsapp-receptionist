import { NextResponse } from 'next/server';

import { APP_VERSION, SERVICE_NAME } from '@/lib/version';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface HealthResponse {
  ok: boolean;
  service: string;
  version: string;
  timestamp: string;
}

/**
 * Is the app up and configured? It touches no other service: for the database,
 * the model and the providers use /api/health/deep.
 */
export function GET(): NextResponse<HealthResponse> {
  const ok = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );

  return NextResponse.json(
    { ok, service: SERVICE_NAME, version: APP_VERSION, timestamp: new Date().toISOString() },
    { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}
