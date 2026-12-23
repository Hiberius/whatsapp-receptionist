import type { Metadata } from 'next';

import { AiPromptForm, type AiPromptSettingsView } from '@/components/settings/AiPromptForm';
import { BackToSettings } from '@/components/settings/BackToSettings';
import { LoadFailed } from '@/components/ui/LoadFailed';
import { PageHead } from '@/components/ui/PageHead';
import { logger } from '@/lib/logging/logger';
import { createAiPromptSettingsService } from '@/server/ai/prompt-settings';
import { getWorkspace } from '@/server/workspace/workspace';

export const metadata: Metadata = { title: 'How the assistant writes' };

export default async function AiSettingsPage() {
  const { session, canManage, format } = await getWorkspace();
  let settings: AiPromptSettingsView;

  try {
    settings = await createAiPromptSettingsService().getSettings({ session });
  } catch (error) {
    logger.error({ err: error, tenantId: session.tenantId }, 'Assistant text not loaded');

    return <LoadFailed what="the instructions" retryHref="/settings/ai" />;
  }

  return (
    <>
      <BackToSettings />
      <PageHead title={`How ${settings.assistantName} writes`}>
        Prices, hours and notes come from their own pages. This is about tone, and about what to
        always mention.
      </PageHead>
      <AiPromptForm
        settings={settings}
        canManage={canManage}
        locale={format.locale}
        timezone={format.timezone}
      />
    </>
  );
}
