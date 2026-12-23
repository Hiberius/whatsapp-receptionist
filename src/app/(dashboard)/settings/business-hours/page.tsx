import type { Metadata } from 'next';

import { BackToSettings } from '@/components/settings/BackToSettings';
import { BusinessHoursForm } from '@/components/settings/BusinessHoursForm';
import { PageHead } from '@/components/ui/PageHead';
import { getWorkspace } from '@/server/workspace/workspace';

export const metadata: Metadata = { title: 'Opening hours' };

export default async function BusinessHoursPage() {
  const { canManage, settings } = await getWorkspace();

  return (
    <>
      <BackToSettings />
      <PageHead title="Opening hours">
        Appointments are only offered inside these hours,{' '}
        {settings.tenant.timezone.replaceAll('_', ' ')} time.
      </PageHead>
      <BusinessHoursForm
        hours={settings.businessHours}
        canManage={canManage}
        assistantName={settings.config.assistantName}
      />
    </>
  );
}
