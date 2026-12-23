import { cache } from 'react';

import { requireSession, type AuthSession } from '@/lib/auth/session';
import { createDisplayFormatter, type DisplayFormatter } from '@/lib/i18n/format';
import {
  createTenantSettingsService,
  type TenantSettingsSnapshot,
} from '@/server/settings/tenant-settings';

export interface Workspace {
  readonly session: AuthSession;
  /** Owners and admins can change things, members can read them. */
  readonly canManage: boolean;
  readonly businessName: string;
  readonly settings: TenantSettingsSnapshot;
  /** Dates, times and prices the way this business writes them. */
  readonly format: DisplayFormatter;
}

/** Read once per request, however many layouts and pages ask for it. */
export const getWorkspace = cache(async (): Promise<Workspace> => {
  const session = await requireSession();
  const settings = await createTenantSettingsService().getSnapshot({ session });

  return {
    session,
    canManage: session.role === 'owner' || session.role === 'admin',
    businessName: settings.config.studioName.trim() || settings.tenant.name,
    settings,
    format: createDisplayFormatter({
      locale: settings.config.defaultLocale,
      timezone: settings.tenant.timezone,
      currency: settings.config.currency,
    }),
  };
});
