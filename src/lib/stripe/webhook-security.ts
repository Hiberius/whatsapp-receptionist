// Checks the webhook signature with stripe.webhooks.constructEvent. Failures
// become AppError('webhook_rejected'), without details for the caller.

import type Stripe from 'stripe';

import { env } from '@/lib/env';
import { AppError } from '@/lib/errors/app-error';

import { getStripeClient } from './client';

export const STRIPE_SIGNATURE_HEADER = 'stripe-signature';

export function constructStripeEvent(rawBody: string, signature: string | null): Stripe.Event {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new AppError('internal', 'Stripe webhook secret is not configured', {
      expose: false,
    });
  }

  if (!signature) {
    throw new AppError('webhook_rejected', 'Missing Stripe signature header');
  }

  try {
    return getStripeClient().webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch (error) {
    throw new AppError('webhook_rejected', 'Invalid Stripe webhook signature', {
      cause: error,
      expose: true,
    });
  }
}
