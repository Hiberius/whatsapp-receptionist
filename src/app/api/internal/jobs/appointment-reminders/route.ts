import { z } from 'zod';
import { type NextRequest, type NextResponse } from 'next/server';

import { jsonHandler } from '@/lib/api/json';
import { AppError } from '@/lib/errors/app-error';
import { assertInternalJobAuth } from '@/lib/security/internal-job-auth';
import { createAppointmentNotificationService } from '@/server/appointments/notifications';

export const runtime = 'nodejs';

const ProcessAppointmentRemindersBodySchema = z.object({
  tenantId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  return jsonHandler(async () => {
    assertInternalJobAuth(request.headers);

    const body = ProcessAppointmentRemindersBodySchema.parse(await readOptionalJson(request));
    const service = createAppointmentNotificationService();

    return service.processDueReminders({
      ...(body.tenantId !== undefined ? { tenantId: body.tenantId } : {}),
      ...(body.limit !== undefined ? { limit: body.limit } : {}),
    });
  }, request);
}

async function readOptionalJson(request: NextRequest): Promise<unknown> {
  const rawBody = await request.text();

  if (!rawBody.trim()) {
    return {};
  }

  try {
    return JSON.parse(rawBody);
  } catch (error) {
    throw new AppError('bad_request', 'Invalid JSON body', {
      cause: error,
      expose: true,
    });
  }
}

/** Vercel Cron calls jobs with GET. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  return POST(request);
}
