import type { Metadata } from 'next';

import { BackToSettings } from '@/components/settings/BackToSettings';
import { DisconnectCalendarButton } from '@/components/settings/DisconnectCalendarButton';
import { LoadFailed } from '@/components/ui/LoadFailed';
import { PageHead } from '@/components/ui/PageHead';
import { env } from '@/lib/env';
import { logger } from '@/lib/logging/logger';
import {
  createGoogleCalendarOAuthService,
  type GoogleCalendarIntegrationStatus,
} from '@/server/integrations/google-calendar-oauth';
import { getWorkspace } from '@/server/workspace/workspace';

export const metadata: Metadata = { title: 'Google Calendar' };

const PAGE = '/settings/calendar';

export default async function CalendarSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { session, format } = await getWorkspace();
  const outcome = (await searchParams).google_calendar;
  let status: GoogleCalendarIntegrationStatus;

  try {
    status = await createGoogleCalendarOAuthService().getStatus({ session, returnTo: PAGE });
  } catch (error) {
    logger.error({ err: error, tenantId: session.tenantId }, 'Calendar connection not loaded');

    return <LoadFailed what="the calendar connection" retryHref={PAGE} />;
  }

  const isAvailable = Boolean(env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET);

  return (
    <>
      <BackToSettings />
      <PageHead title="Google Calendar">
        Times you are busy in Google are never offered, and new bookings show up there.
      </PageHead>

      <div className="stack" style={{ maxWidth: '44rem' }}>
        {outcome === 'error' ? (
          <p className="notice notice-call" role="alert">
            Google did not confirm the connection. Try again, and accept both permissions.
          </p>
        ) : null}

        {status.connected ? (
          <>
            <h2>Connected{status.externalDisplayId ? ` to ${status.externalDisplayId}` : ''}</h2>
            <p className="muted">
              {status.connectedAt ? `Since ${format.date(status.connectedAt)}. ` : ''}
              Appointments are also kept here, so nothing is lost if you disconnect.
            </p>
            {status.canManage ? <DisconnectCalendarButton endpoint={status.disconnectUrl} /> : null}
          </>
        ) : !isAvailable ? (
          <p className="notice">
            This installation has no Google credentials. Whoever runs it has to set{' '}
            <code>GOOGLE_OAUTH_CLIENT_ID</code> and <code>GOOGLE_OAUTH_CLIENT_SECRET</code>. Until
            then, appointments live in the calendar of this app.
          </p>
        ) : status.canManage ? (
          <>
            <p>
              Not connected. Appointments live in the calendar of this app, which only knows about
              its own bookings.
            </p>
            <div>
              <a href={status.connectUrl} className="button">
                Connect Google Calendar
              </a>
            </div>
          </>
        ) : (
          <p className="help">Only an owner or an admin can connect a calendar.</p>
        )}
      </div>
    </>
  );
}
