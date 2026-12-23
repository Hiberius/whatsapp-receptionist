import { DEFAULT_TIMEZONE } from '@/lib/i18n/language';
import type {
  PendingAppointmentReference,
  PendingBookingSlot,
} from '@/server/ai/booking-flow/state';
import type { CustomerMessages } from '@/server/messages/types';

export function formatWhen(isoDate: string, timezone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: timezone || DEFAULT_TIMEZONE,
  }).format(new Date(isoDate));
}

export function numberedList(lines: readonly string[]): string {
  return lines.map((line, index) => `${index + 1}. ${line}`).join('\n');
}

export function slotList(slots: readonly PendingBookingSlot[], locale: string): string {
  return numberedList(slots.map((slot) => formatWhen(slot.start, slot.timezone, locale)));
}

export function appointmentLabel(
  appointment: PendingAppointmentReference,
  messages: CustomerMessages,
  locale: string,
): string {
  return messages.appointmentLabel({
    service: appointment.serviceName ?? messages.booking.appointment,
    customer: appointment.customerName,
    when: formatWhen(appointment.scheduledAt, appointment.timezone, locale),
  });
}

export function appointmentList(
  appointments: readonly PendingAppointmentReference[],
  messages: CustomerMessages,
  locale: string,
): string {
  return numberedList(
    appointments.map((appointment) => appointmentLabel(appointment, messages, locale)),
  );
}
