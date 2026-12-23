import { normalizeText } from '@/lib/i18n/language';
import {
  hasTimingPreference,
  startsWithinTimePreference,
  type StructuredBookingRequest,
} from '@/server/ai/booking-extractor';
import type { PendingAppointmentReference } from '@/server/ai/booking-flow/state';

/** True when the customer said something that tells one appointment from another. */
export function describesAppointment(request: StructuredBookingRequest): boolean {
  return (
    hasTimingPreference(request) || request.customerName !== null || request.serviceQuery !== null
  );
}

/** The appointments that agree with everything the customer said, soonest first. */
export function matchingAppointments(
  appointments: readonly PendingAppointmentReference[],
  request: StructuredBookingRequest,
): PendingAppointmentReference[] {
  return appointments
    .filter(
      (appointment) =>
        matchesDate(appointment, request) &&
        startsWithinTimePreference(
          appointment.scheduledAt,
          appointment.timezone,
          request.timePreference,
        ) &&
        matchesText(appointment.customerName, request.customerName) &&
        matchesText(appointment.serviceName, request.serviceQuery),
    )
    .sort((left, right) => left.scheduledAt.localeCompare(right.scheduledAt));
}

function matchesDate(
  appointment: PendingAppointmentReference,
  { datePreference }: StructuredBookingRequest,
): boolean {
  if (!datePreference) {
    return true;
  }

  const scheduledAt = new Date(appointment.scheduledAt).getTime();

  return scheduledAt >= datePreference.from.getTime() && scheduledAt < datePreference.to.getTime();
}

function matchesText(actual: string | null, wanted: string | null): boolean {
  if (!wanted) {
    return true;
  }

  if (!actual) {
    return false;
  }

  const left = normalizeText(actual);
  const right = normalizeText(wanted);

  return left.includes(right) || right.includes(left);
}
