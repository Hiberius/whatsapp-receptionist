import type { Metadata } from 'next';

import { LoadFailed } from '@/components/ui/LoadFailed';
import { PageHead } from '@/components/ui/PageHead';
import type { AuthSession } from '@/lib/auth/session';
import type { DisplayFormatter } from '@/lib/i18n/format';
import { logger } from '@/lib/logging/logger';
import {
  createStripeBillingService,
  type BillingPlan,
  type BillingStatus,
} from '@/server/billing/stripe-billing';
import { createUsageLimitsService, type UsageSnapshot } from '@/server/usage/limits';
import { getWorkspace } from '@/server/workspace/workspace';

import { openBillingPortal, startCheckout } from './actions';

export const metadata: Metadata = { title: 'Billing' };

const PLAN_NAMES: Readonly<Record<BillingPlan, string>> = {
  trial: 'Free trial',
  starter: 'Starter',
  professional: 'Professional',
  agency: 'Agency',
};

const PAYMENT_PROBLEMS: Readonly<Record<string, string>> = {
  past_due: 'The last payment did not go through. Update your card to keep the assistant replying.',
  unpaid: 'An invoice is still open. Pay it to keep the assistant replying.',
  incomplete: 'The first payment is still to be completed.',
  paused: 'The subscription is paused.',
};

export default async function BillingPage() {
  const { session, canManage, format } = await getWorkspace();
  const billing = await loadBilling(session);

  if (billing === null) {
    return <LoadFailed what="your plan" retryHref="/billing" />;
  }

  const { status, usage } = billing;
  const problem = status.subscriptionStatus
    ? PAYMENT_PROBLEMS[status.subscriptionStatus]
    : undefined;

  return (
    <>
      <PageHead
        title={PLAN_NAMES[status.plan]}
        action={
          status.canManageBilling && status.hasStripeCustomer ? (
            <form action={openBillingPortal}>
              <button type="submit" className="button button-quiet">
                Invoices and card
              </button>
            </form>
          ) : null
        }
      >
        {describePlan(status, format)}
      </PageHead>

      {problem ? (
        <p className="notice notice-call" style={{ marginBottom: '2rem' }}>
          {problem}
        </p>
      ) : null}

      {usage ? <Usage usage={usage} format={format} /> : null}

      {status.canCheckout && status.availablePlans.length > 0 ? (
        <section className="section" aria-labelledby="plans-title">
          <div className="section-head">
            <h2 id="plans-title">Choose a plan</h2>
          </div>
          <p className="muted measure">
            You pay on Stripe, and can change or cancel at any time from the same place.
          </p>
          <div className="row" style={{ marginTop: '1rem' }}>
            {status.availablePlans.map((plan) => (
              <form key={plan} action={startCheckout.bind(null, plan)}>
                <button type="submit" className="button">
                  {PLAN_NAMES[plan]}
                </button>
              </form>
            ))}
          </div>
        </section>
      ) : null}

      {canManage ? null : (
        <p className="muted section">Only an owner or an admin can change the plan.</p>
      )}
    </>
  );
}

function Usage({
  usage,
  format,
}: {
  readonly usage: UsageSnapshot;
  readonly format: DisplayFormatter;
}) {
  return (
    <section className="section" aria-labelledby="usage-title" style={{ maxWidth: '36rem' }}>
      <div className="section-head">
        <h2 id="usage-title">Used this month</h2>
      </div>
      <dl className="facts">
        <Meter name="Conversations" metric={usage.conversations} format={format} />
        <Meter name="Voice notes" metric={usage.voiceMessages} format={format} />
        <div>
          <dt>Messages, in and out</dt>
          <dd className="numbers">{format.number(usage.messages.used)}</dd>
        </div>
      </dl>
      <p className="help" style={{ marginTop: '0.75rem' }}>
        {usage.autoReplyAllowed
          ? 'At the limit, automatic replies stop until next month. Messages keep arriving.'
          : 'The limit has been reached: automatic replies start again next month, or on a bigger plan.'}
      </p>
    </section>
  );
}

function Meter({
  name,
  metric,
  format,
}: {
  readonly name: string;
  readonly metric: UsageSnapshot['conversations'];
  readonly format: DisplayFormatter;
}) {
  const percent = Math.min(100, Math.max(0, metric.percent));

  return (
    <div style={{ display: 'block' }}>
      <div className="row-between">
        <dt>{name}</dt>
        <dd className="numbers">
          {format.number(metric.used)} of {format.number(metric.limit)}
        </dd>
      </div>
      <div className={metric.exceeded ? 'meter meter-full' : 'meter'} aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function describePlan(status: BillingStatus, format: DisplayFormatter): string {
  if (status.status === 'cancelled') {
    return 'This subscription has ended.';
  }

  if (status.plan === 'trial') {
    const ended = status.status === 'expired';

    return status.trialEndsAt
      ? `${ended ? 'It ended' : 'It ends'} on ${format.date(status.trialEndsAt)}.`
      : 'No card needed.';
  }

  if (!status.currentPeriodEnd) {
    return 'Your subscription is active.';
  }

  return status.cancelAtPeriodEnd
    ? `Cancelled: it stops on ${format.date(status.currentPeriodEnd)}.`
    : `Renews on ${format.date(status.currentPeriodEnd)}.`;
}

async function loadBilling(
  session: AuthSession,
): Promise<{ status: BillingStatus; usage: UsageSnapshot | null } | null> {
  try {
    const [status, usage] = await Promise.all([
      createStripeBillingService().getStatus({ session }),
      createUsageLimitsService().getDashboardSnapshot({ session }),
    ]);

    return { status, usage };
  } catch (error) {
    logger.error({ err: error, tenantId: session.tenantId }, 'Billing: plan not loaded');
    return null;
  }
}
