'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { requireSession } from '@/lib/auth/session';
import { getClientIp } from '@/lib/http/request';
import { createStripeBillingService, type CheckoutPlan } from '@/server/billing/stripe-billing';

/** Stripe keeps invoices, cards and cancellations: we send people there. */
export async function openBillingPortal(): Promise<void> {
  const { url } = await createStripeBillingService().createPortalSession(await actionContext());

  redirect(url);
}

export async function startCheckout(plan: CheckoutPlan): Promise<void> {
  const { url } = await createStripeBillingService().createCheckoutSession({
    ...(await actionContext()),
    plan,
  });

  redirect(url);
}

async function actionContext() {
  const [session, requestHeaders] = await Promise.all([requireSession(), headers()]);

  return {
    session,
    ipAddress: getClientIp(requestHeaders),
    userAgent: requestHeaders.get('user-agent'),
  };
}
