import type { Metadata } from 'next';

import { BackToSettings } from '@/components/settings/BackToSettings';
import { BusinessForm } from '@/components/settings/BusinessForm';
import { PageHead } from '@/components/ui/PageHead';
import { CURRENCY_CHOICES, LOCALE_CHOICES, listTimezones } from '@/lib/i18n/regions';
import { getWorkspace } from '@/server/workspace/workspace';

export const metadata: Metadata = { title: 'Business and replies' };

export default async function BusinessSettingsPage() {
  const { canManage, businessName, settings } = await getWorkspace();
  const { config, tenant } = settings;

  return (
    <>
      <BackToSettings />
      <PageHead title="Business and replies" />
      <BusinessForm
        canManage={canManage}
        timezones={listTimezones()}
        locales={LOCALE_CHOICES}
        currencies={CURRENCY_CHOICES}
        business={{
          studioName: businessName,
          assistantName: config.assistantName,
          address: config.address ?? '',
          city: config.city ?? '',
          phone: config.phone ?? '',
          email: config.email ?? '',
          timezone: tenant.timezone,
          defaultLocale: config.defaultLocale,
          currency: config.currency,
          humanEscalationEmail: config.humanEscalationEmail ?? '',
          autoReplyEnabled: config.autoReplyEnabled,
          aiDisclosureEnabled: config.aiDisclosureEnabled,
          voiceMessagesEnabled: config.voiceMessagesEnabled,
          bookingMinLeadMinutes: config.bookingMinLeadMinutes,
          bookingMaxDaysAhead: config.bookingMaxDaysAhead,
          bookingBufferMinutes: config.bookingBufferMinutes,
        }}
      />
    </>
  );
}
