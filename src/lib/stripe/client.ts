// The API version is the one the installed stripe package was typed for (see
// node_modules/stripe/types/apiVersion.d.ts), so types and answers agree.

import Stripe from 'stripe';

import { env } from '@/lib/env';
import { AppError } from '@/lib/errors/app-error';

export const STRIPE_API_VERSION: Stripe.LatestApiVersion = '2026-02-25.clover';

let cachedClient: Stripe | null = null;

export function getStripeClient(): Stripe {
  if (cachedClient) {
    return cachedClient;
  }

  if (!env.STRIPE_SECRET_KEY) {
    throw new AppError('internal', 'Stripe secret key is not configured', {
      expose: false,
    });
  }

  cachedClient = new Stripe(env.STRIPE_SECRET_KEY, {
    apiVersion: STRIPE_API_VERSION,
    typescript: true,
    appInfo: {
      name: 'whatsapp-receptionist',
      version: '1.0.0',
    },
  });

  return cachedClient;
}

export function resetStripeClientForTests(): void {
  cachedClient = null;
}
