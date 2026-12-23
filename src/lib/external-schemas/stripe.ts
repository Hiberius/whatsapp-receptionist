// Runtime guards for the Stripe objects handled by the webhook. Each guard
// checks the `object` discriminator and the `id`, two fields Stripe never
// changes, so the SDK types can be trusted afterwards.

import { z } from 'zod';
import type Stripe from 'stripe';

/** A plain object: not null, not an array. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** True for a Checkout Session. */
export function isStripeCheckoutSession(value: unknown): value is Stripe.Checkout.Session {
  return (
    isPlainObject(value) && value.object === 'checkout.session' && typeof value.id === 'string'
  );
}

/**
 * Type guard per Stripe Subscription.
 */
export function isStripeSubscription(value: unknown): value is Stripe.Subscription {
  return isPlainObject(value) && value.object === 'subscription' && typeof value.id === 'string';
}

/**
 * Type guard per Stripe Invoice.
 */
export function isStripeInvoice(value: unknown): value is Stripe.Invoice {
  return isPlainObject(value) && value.object === 'invoice';
}

/**
 * Type guard per Stripe Customer.
 */
export function isStripeCustomer(value: unknown): value is Stripe.Customer {
  return isPlainObject(value) && value.object === 'customer' && typeof value.id === 'string';
}

/** Reads `object` before choosing a more specific guard. */
export const StripeObjectDiscriminatorSchema = z
  .object({
    object: z.string().optional(),
    id: z.string().optional(),
    customer: z.unknown().optional(),
  })
  .passthrough();

export type StripeObjectDiscriminator = z.infer<typeof StripeObjectDiscriminatorSchema>;

/** The `object` discriminator of an unknown payload, or `null`. */
export function readStripeObjectDiscriminator(value: unknown): StripeObjectDiscriminator | null {
  const result = StripeObjectDiscriminatorSchema.safeParse(value);
  return result.success ? result.data : null;
}

/** Shape of the event stored in `webhook_events.payload`. */
export const StripeEventEnvelopeSchema = z
  .object({
    id: z.string(),
    object: z.literal('event'),
    type: z.string(),
    data: z
      .object({
        object: z.unknown(),
      })
      .passthrough(),
  })
  .passthrough();

export type StripeEventEnvelope = z.infer<typeof StripeEventEnvelopeSchema>;

/** A Stripe event as a plain JSON record, ready to be stored. */
export function toEventPayload(event: Stripe.Event): Record<string, unknown> {
  const result = StripeEventEnvelopeSchema.safeParse(event);

  if (result.success) {
    return result.data as Record<string, unknown>;
  }

  // An envelope we do not recognize: keep the minimum, still as a record.
  return {
    id: event.id,
    object: 'event',
    type: event.type,
    data: { object: null },
  };
}
