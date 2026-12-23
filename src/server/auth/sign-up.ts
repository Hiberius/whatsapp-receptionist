import type { BusinessTypeValue } from '@/lib/business-types';
import { env } from '@/lib/env';
import { AppError } from '@/lib/errors/app-error';
import {
  createSupabaseMagicLinkSender,
  type MagicLinkSender,
  MagicLinkService,
  normalizeEmail,
} from '@/server/auth/magic-link';

export interface SignUpInput {
  readonly businessName: string;
  readonly email: string;
  readonly vertical: BusinessTypeValue;
  readonly requestId: string;
}

/** What the visitor typed, kept on the auth user so onboarding can prefill it. */
export interface SignUpProfile {
  readonly business_name: string;
  readonly business_type: BusinessTypeValue;
}

/**
 * Sign-up only emails a link. The business itself is created by onboarding,
 * once the owner has proved the address is theirs: writing a row here would let
 * anyone reserve somebody else's email, and tell them whether it has an account.
 */
export class SignUpService {
  constructor(private readonly magicLinkService: MagicLinkService) {}

  async signUp(input: SignUpInput): Promise<{ sent: true }> {
    const businessName = input.businessName.trim();
    const email = normalizeEmail(input.email);

    if (businessName.length < 2 || businessName.length > 120) {
      throw new AppError('bad_request', 'Business name must be between 2 and 120 characters');
    }

    if (!email) {
      throw new AppError('bad_request', 'A valid email is required');
    }

    const profile: SignUpProfile = { business_name: businessName, business_type: input.vertical };

    await this.magicLinkService.request({ email, requestId: input.requestId, profile });

    return { sent: true };
  }
}

export function createSignUpService(
  sender: MagicLinkSender = createSupabaseMagicLinkSender(),
): SignUpService {
  const redirectTo = `${env.NEXT_PUBLIC_APP_URL}/auth/callback?next=%2Fonboarding`;

  return new SignUpService(new MagicLinkService(sender, redirectTo));
}
