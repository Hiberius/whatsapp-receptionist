import { formatPhoneNumber, type DisplayFormatter } from '@/lib/i18n/format';
import type { AgendaAppointment } from '@/server/appointments/agenda';

const STATUS_TAGS: Readonly<Partial<Record<AgendaAppointment['status'], string>>> = {
  cancelled: 'Cancelled',
  completed: 'Done',
  no_show: 'Did not show up',
};

const SOURCES: Readonly<Record<AgendaAppointment['bookingSource'], string>> = {
  whatsapp_ai: 'Booked by the assistant',
  manual: 'Added by hand',
  dashboard: 'Added by hand',
  api: 'Added through the API',
};

interface VisitListProps {
  readonly appointments: readonly AgendaAppointment[];
  readonly format: DisplayFormatter;
  /** Next to a conversation: the service is the title, the customer is known. */
  readonly compact?: boolean;
}

export function VisitList({ appointments, format, compact = false }: VisitListProps) {
  return (
    <ul className="visits">
      {appointments.map((appointment) => {
        const status = STATUS_TAGS[appointment.status];
        const phone = formatPhoneNumber(appointment.customerIdentifier);
        const duration = appointment.durationMinutes ? `${appointment.durationMinutes} min` : null;
        const title = compact ? appointment.serviceName : appointment.customerName;
        const details = compact ? [duration] : [appointment.serviceName, duration];

        return (
          <li
            key={appointment.id}
            className={appointment.status === 'cancelled' ? 'visit visit-cancelled' : 'visit'}
          >
            <time dateTime={appointment.scheduledAt}>{format.time(appointment.scheduledAt)}</time>
            <div>
              <strong>{title ?? (compact ? 'Appointment' : phone)}</strong>
              <div className="muted small">{details.filter(Boolean).join(', ')}</div>
              {!compact && title ? <div className="muted small nowrap">{phone}</div> : null}
            </div>
            {status ? (
              <span className="tag">{status}</span>
            ) : compact ? null : (
              <span className="muted small">{SOURCES[appointment.bookingSource]}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
