import { z } from 'zod';
import { type NextRequest, type NextResponse } from 'next/server';

import { readJsonBody } from '@/lib/api/body';
import { jsonHandler } from '@/lib/api/json';
import { assertInternalJobAuth } from '@/lib/security/internal-job-auth';
import { createWhatsAppTemplateSyncService } from '@/server/whatsapp/template-sync';

export const runtime = 'nodejs';

/** Without a business id, which is how the cron calls it, every business is synced. */
const SyncTemplatesBodySchema = z.object({
  tenantId: z.string().uuid().optional(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  return jsonHandler(async () => {
    assertInternalJobAuth(request.headers);

    const { tenantId } = SyncTemplatesBodySchema.parse(await readJsonBody(request));
    const service = createWhatsAppTemplateSyncService();

    return tenantId ? service.syncTenantTemplates({ tenantId }) : service.syncAllTenants();
  }, request);
}

/** Vercel Cron calls jobs with GET. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  return POST(request);
}
