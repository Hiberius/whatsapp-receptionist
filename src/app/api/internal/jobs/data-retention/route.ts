import { type NextRequest, type NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody } from '@/lib/api/body';
import { jsonHandler } from '@/lib/api/json';
import { assertInternalJobAuth } from '@/lib/security/internal-job-auth';
import { createDataRetentionService } from '@/server/gdpr/data-retention';

export const runtime = 'nodejs';

const RetentionBodySchema = z
  .object({
    dryRun: z.boolean().optional(),
    limit: z.coerce.number().int().min(1).max(50_000).optional(),
  })
  .strict();

/**
 * Deletes what the privacy policy says is no longer kept. There is no way back:
 * the first time, call it with `dryRun` and read the numbers.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  return jsonHandler(async () => {
    assertInternalJobAuth(request.headers);

    const body = RetentionBodySchema.parse(await readJsonBody(request));
    const service = createDataRetentionService();

    return service.sweep({
      ...(body.dryRun !== undefined ? { dryRun: body.dryRun } : {}),
      ...(body.limit !== undefined ? { limit: body.limit } : {}),
    });
  }, request);
}

/** Vercel Cron calls jobs with GET. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  return POST(request);
}
