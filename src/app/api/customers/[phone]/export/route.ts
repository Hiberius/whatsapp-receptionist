// GDPR Art. 15: a business exports everything it holds about one customer.

import { type NextRequest } from 'next/server';
import { z } from 'zod';

import { jsonHandler } from '@/lib/api/json';
import { requireSession } from '@/lib/auth/session';
import { createGdprExportService } from '@/server/gdpr/data-export';

export const runtime = 'nodejs';

// Digits, with or without a leading '+'. The service normalizes them.
const PhoneParamSchema = z
  .string()
  .min(8)
  .max(64)
  .regex(/^\+?\d[\d\s().-]+$/, 'Invalid phone format');

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ phone: string }> },
): Promise<Response> {
  return jsonHandler(async (apiContext) => {
    const session = await requireSession();
    const { phone } = await context.params;
    const validatedPhone = PhoneParamSchema.parse(decodeURIComponent(phone));
    const service = createGdprExportService();

    return service.exportCustomerData({
      session,
      customerPhone: validatedPhone,
      actor: {
        ipAddress: apiContext.ipAddress,
        userAgent: request.headers.get('user-agent'),
      },
    });
  }, request);
}
