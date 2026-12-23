import type { Metadata } from 'next';

import { BackToSettings } from '@/components/settings/BackToSettings';
import {
  WhatsAppConnectionForm,
  type WhatsAppConnectionView,
} from '@/components/settings/WhatsAppConnectionForm';
import { LoadFailed } from '@/components/ui/LoadFailed';
import { PageHead } from '@/components/ui/PageHead';
import { SITE_URL } from '@/lib/brand';
import { logger } from '@/lib/logging/logger';
import { createWhatsAppProvisioningService } from '@/server/whatsapp/provisioning';
import { getWorkspace } from '@/server/workspace/workspace';

export const metadata: Metadata = { title: 'WhatsApp number' };

export default async function WhatsAppSettingsPage() {
  const { session, canManage, settings } = await getWorkspace();
  let status: WhatsAppConnectionView;

  try {
    status = await createWhatsAppProvisioningService().getStatus(session.tenantId);
  } catch (error) {
    logger.error({ err: error, tenantId: session.tenantId }, 'WhatsApp settings not loaded');

    return <LoadFailed what="the WhatsApp connection" retryHref="/settings/whatsapp" />;
  }

  return (
    <>
      <BackToSettings />
      <PageHead title="WhatsApp number" />
      <WhatsAppConnectionForm
        status={status}
        canManage={canManage}
        assistantName={settings.config.assistantName}
        webhookUrl={`${SITE_URL}/api/webhook/whatsapp`}
      />
    </>
  );
}
