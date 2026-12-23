import type { Metadata } from 'next';

import { BackToSettings } from '@/components/settings/BackToSettings';
import { ServicesManager } from '@/components/settings/ServicesManager';
import { PageHead } from '@/components/ui/PageHead';
import { getWorkspace } from '@/server/workspace/workspace';

export const metadata: Metadata = { title: 'Services and prices' };

export default async function ServicesSettingsPage() {
  const { canManage, settings, format } = await getWorkspace();
  const { assistantName, currency } = settings.config;

  return (
    <>
      <BackToSettings />
      <PageHead title="Services and prices">
        {assistantName} quotes these prices as they are, and never makes one up.
      </PageHead>
      <ServicesManager
        services={settings.services}
        canManage={canManage}
        assistantName={assistantName}
        locale={format.locale}
        currency={currency}
      />
    </>
  );
}
