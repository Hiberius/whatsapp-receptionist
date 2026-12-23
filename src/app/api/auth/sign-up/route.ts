import { type NextRequest } from 'next/server';
import { z } from 'zod';

import { readJsonBody } from '@/lib/api/body';
import { jsonHandler } from '@/lib/api/json';
import { BUSINESS_TYPE_VALUES } from '@/lib/business-types';
import { applyRateLimit } from '@/lib/rate-limit/apply';
import { normalizeEmail } from '@/server/auth/magic-link';
import { createSignUpService } from '@/server/auth/sign-up';

export const runtime = 'nodejs';

const SignUpBodySchema = z
  .object({
    business_name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    vertical: z.enum(BUSINESS_TYPE_VALUES),
  })
  .strict();

export async function POST(request: NextRequest): Promise<Response> {
  return jsonHandler(async (context) => {
    await applyRateLimit('authLogin', { kind: 'ip', value: context.ipAddress });

    const parsed = SignUpBodySchema.parse(await readJsonBody(request));

    // This sends an email too, so it shares the count of the sign-in link: many
    // addresses together cannot fill one person's inbox.
    await applyRateLimit('authMagicLink', {
      kind: 'email',
      value: normalizeEmail(parsed.email) ?? parsed.email,
    });

    return createSignUpService().signUp({
      businessName: parsed.business_name,
      email: parsed.email,
      vertical: parsed.vertical,
      requestId: context.requestId,
    });
  }, request);
}
