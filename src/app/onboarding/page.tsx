import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { OnboardingForm } from '@/components/onboarding/OnboardingForm';
import { Wordmark } from '@/components/ui/Wordmark';
import { requireAuthenticatedUser, type AuthenticatedUser } from '@/lib/auth/session';
import { isBusinessType } from '@/lib/business-types';
import { CURRENCY_CHOICES, LOCALE_CHOICES, listTimezones } from '@/lib/i18n/regions';
import { createTenantOnboardingService } from '@/server/onboarding/tenant-onboarding';

export const metadata: Metadata = {
  title: 'Set up your business',
  robots: { index: false, follow: false },
};

export default async function OnboardingPage() {
  const user = await readUser();

  if (user === null) {
    redirect('/login');
  }

  const status = await createTenantOnboardingService().getStatus({ user });

  if (status.onboarded) {
    redirect('/dashboard');
  }

  // What was typed when signing up, so nobody types it twice.
  const name = user.userMetadata['business_name'];
  const type = user.userMetadata['business_type'];

  return (
    <div className="site-width" style={{ paddingBlock: '1.5rem 5rem' }}>
      <Wordmark />
      <main
        id="main"
        className="stack stack-loose"
        style={{ maxWidth: '34rem', marginTop: '4rem' }}
      >
        <div>
          <h1>Set up your business</h1>
          <p className="muted" style={{ marginTop: '0.5rem' }}>
            Services, hours and the WhatsApp number come next, from the dashboard.
          </p>
        </div>
        <OnboardingForm
          businessName={typeof name === 'string' ? name : ''}
          businessType={isBusinessType(type) ? type : ''}
          locales={LOCALE_CHOICES}
          currencies={CURRENCY_CHOICES}
          timezones={listTimezones()}
        />
      </main>
    </div>
  );
}

async function readUser(): Promise<AuthenticatedUser | null> {
  try {
    return await requireAuthenticatedUser();
  } catch {
    return null;
  }
}
