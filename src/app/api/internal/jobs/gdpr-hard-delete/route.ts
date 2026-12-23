import { type NextRequest, type NextResponse } from 'next/server';
import { z } from 'zod';

import { jsonHandler } from '@/lib/api/json';
import { readJsonBody } from '@/lib/api/body';
import { logger } from '@/lib/logging/logger';
import { assertInternalJobAuth } from '@/lib/security/internal-job-auth';
import { createGdprDeleteService } from '@/server/gdpr/data-delete';

export const runtime = 'nodejs';

/** Deletes the businesses whose 30 day grace period is over. */
const ProcessHardDeleteBodySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
  dryRun: z.boolean().optional(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  return jsonHandler(async () => {
    assertInternalJobAuth(request.headers);

    const body = ProcessHardDeleteBodySchema.parse(await readJsonBody(request));
    const limit = body.limit ?? 50;
    const dryRun = body.dryRun ?? false;
    const service = createGdprDeleteService();
    const now = new Date();
    const candidates = await service.listScheduledHardDeletes(now);
    const slice = candidates.slice(0, limit);
    const results: Array<{
      tenantId: string;
      scheduledHardDeleteAt: string;
      status: 'executed' | 'skipped_dry_run' | 'failed';
      error?: string;
    }> = [];

    for (const candidate of slice) {
      if (dryRun) {
        results.push({
          tenantId: candidate.tenantId,
          scheduledHardDeleteAt: candidate.scheduledHardDeleteAt,
          status: 'skipped_dry_run',
        });
        continue;
      }

      try {
        await service.executeTenantHardDelete({
          tenantId: candidate.tenantId,
          now,
        });
        results.push({
          tenantId: candidate.tenantId,
          scheduledHardDeleteAt: candidate.scheduledHardDeleteAt,
          status: 'executed',
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'unknown error';
        logger.error(
          { tenantId: candidate.tenantId, cause: error },
          'GDPR hard delete failed for tenant',
        );
        results.push({
          tenantId: candidate.tenantId,
          scheduledHardDeleteAt: candidate.scheduledHardDeleteAt,
          status: 'failed',
          error: message,
        });
      }
    }

    return {
      processedAt: now.toISOString(),
      candidates: candidates.length,
      processed: results.length,
      results,
      dryRun,
    };
  }, request);
}

/** Vercel Cron calls jobs with GET. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  return POST(request);
}
