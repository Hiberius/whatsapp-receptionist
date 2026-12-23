// GDPR Art. 17: closing a business account.
//
// DELETE: the owner types the confirmation phrase. The account is marked
//   cancelled and `deleted_at` is set 30 days ahead; the daily job
//   gdpr-hard-delete erases everything once that date has passed.
// POST: cancels the deletion within those 30 days.

import { type NextRequest } from 'next/server';
import { z } from 'zod';

import { jsonHandler } from '@/lib/api/json';
import { readJsonBody } from '@/lib/api/body';
import { requireSession } from '@/lib/auth/session';
import { applyRateLimit } from '@/lib/rate-limit/apply';
import { createGdprDeleteService } from '@/server/gdpr/data-delete';

export const runtime = 'nodejs';

const DeleteAccountBodySchema = z.object({
  confirmationPhrase: z.literal('ELIMINA DEFINITIVAMENTE'),
});

const CancelDeletionBodySchema = z.object({
  action: z.literal('cancel-deletion'),
});

export async function DELETE(request: NextRequest): Promise<Response> {
  return jsonHandler(async (context) => {
    const session = await requireSession();

    // Before the body is validated, so the confirmation phrase cannot be
    // guessed by brute force.
    await applyRateLimit('gdprDelete', { kind: 'userId', value: session.userId });

    DeleteAccountBodySchema.parse(await readJsonBody(request));

    const service = createGdprDeleteService();
    const result = await service.requestTenantDeletion({
      session,
      actor: {
        ipAddress: context.ipAddress,
        userAgent: request.headers.get('user-agent'),
      },
    });

    return result;
  }, request);
}

export async function POST(request: NextRequest): Promise<Response> {
  return jsonHandler(async (context) => {
    const session = await requireSession();

    CancelDeletionBodySchema.parse(await readJsonBody(request));

    const service = createGdprDeleteService();
    await service.cancelTenantDeletion({
      session,
      actor: {
        ipAddress: context.ipAddress,
        userAgent: request.headers.get('user-agent'),
      },
    });

    return { cancelled: true };
  }, request);
}
