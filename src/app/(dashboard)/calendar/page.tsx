import type { Metadata } from 'next';
import Link from 'next/link';

import { VisitList } from '@/components/dashboard/VisitList';
import { LoadFailed } from '@/components/ui/LoadFailed';
import { PageHead } from '@/components/ui/PageHead';
import { dayKey } from '@/lib/i18n/format';
import { logger } from '@/lib/logging/logger';
import { addDays, readAgenda, type AgendaDay } from '@/server/appointments/agenda';
import { getWorkspace } from '@/server/workspace/workspace';

export const metadata: Metadata = { title: 'Calendar' };

const DAYS_AHEAD = 30;

export default async function CalendarPage() {
  const { session, settings, format } = await getWorkspace();
  let agenda: readonly AgendaDay[];

  try {
    agenda = await readAgenda({
      tenantId: session.tenantId,
      timezone: format.timezone,
      days: DAYS_AHEAD,
    });
  } catch (error) {
    logger.error({ err: error, tenantId: session.tenantId }, 'Calendar: appointments not loaded');

    return <LoadFailed what="the calendar" retryHref="/calendar" />;
  }

  if (agenda.length === 0) {
    const isReady = settings.services.length > 0 && settings.businessHours.length > 0;

    return (
      <>
        <PageHead title="Calendar" />
        <div className="empty">
          <h2>Nothing booked in the next {DAYS_AHEAD} days</h2>
          {isReady ? (
            <p>Appointments made on WhatsApp appear here by themselves.</p>
          ) : (
            <>
              <p>
                The assistant can only offer times once it knows your services and your opening
                hours.
              </p>
              <div className="row">
                <Link href="/settings/services" className="button">
                  Add services
                </Link>
                <Link href="/settings/business-hours">Set opening hours</Link>
              </div>
            </>
          )}
        </div>
      </>
    );
  }

  const today = dayKey(new Date(), format.timezone);
  const count = agenda.reduce(
    (total, day) => total + day.appointments.filter((item) => item.status !== 'cancelled').length,
    0,
  );

  return (
    <>
      <PageHead
        title="Calendar"
        action={<Link href="/settings/calendar">Connect Google Calendar</Link>}
      >
        {count === 1 ? '1 appointment' : `${count} appointments`} in the next {DAYS_AHEAD} days.
        Times are in {format.timezone.replaceAll('_', ' ')}.
      </PageHead>

      {agenda.map((day) => {
        const noon = new Date(`${day.key}T12:00:00Z`);

        return (
          <section key={day.key} className="day" aria-label={dayName(noon, format.locale)}>
            <h2 className="day-date">
              <span className="day-number">{Number(day.key.slice(8))}</span>
              {relativeDay(day.key, today) ?? dayName(noon, format.locale)}
            </h2>
            <VisitList appointments={day.appointments} format={format} />
          </section>
        );
      })}
    </>
  );
}

/** `Monday, December`: the number next to it is set apart. */
function dayName(date: Date, locale: string): string {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(date);

  return `${part({ weekday: 'long' })}, ${part({ month: 'long' })}`;
}

function relativeDay(key: string, today: string): string | null {
  if (key === today) return 'Today';
  if (key === addDays(today, 1)) return 'Tomorrow';

  return null;
}
