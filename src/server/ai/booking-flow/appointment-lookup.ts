import { normalizeText } from '@/lib/i18n/language';
import {
  hasTimingPreference,
  startsWithinTimePreference,
  type StructuredBookingRequest,
} from '@/server/ai/booking-extractor';
import type {
  PendingAppointmentReference,
  PendingBookingSlot,
} from '@/server/ai/booking-flow/state';
import type { Turn } from '@/server/ai/booking-flow/turn';
import type { BookingBridgeRepository } from '@/server/ai/booking-flow/types';

const APPOINTMENT_LOOKBACK_MS = 15 * 60_000;
const APPOINTMENT_LOOKAHEAD_MS = 90 * 24 * 60 * 60_000;
const MAX_LISTED_APPOINTMENTS = 5;

/** True when the customer said something that tells one appointment from another. */
export function describesAppointment(request: StructuredBookingRequest): boolean {
  return (
    hasTimingPreference(request) || request.customerName !== null || request.serviceQuery !== null
  );
}

/**
 * The upcoming appointments of a customer that fit the description, or every
 * upcoming one when none does: then `isExact` is false and we have to ask.
 */
export async function findCustomerAppointments(
  repository: BookingBridgeRepository,
  { input, timezone }: Pick<Turn, 'input' | 'timezone'>,
  request: StructuredBookingRequest,
): Promise<{ matches: PendingAppointmentReference[]; isExact: boolean }> {
  const now = input.occurredAt.getTime();
  const appointments = await repository.listCustomerAppointments({
    tenantId: input.tenantId,
    customerIdentifier: input.customerIdentifier,
    from: new Date(now - APPOINTMENT_LOOKBACK_MS),
    to: new Date(now + APPOINTMENT_LOOKAHEAD_MS),
    limit: MAX_LISTED_APPOINTMENTS,
  });
  const upcoming = appointments.map((appointment) => ({
    ...appointment,
    scheduledAt: appointment.scheduledAt.toISOString(),
    timezone,
  }));
  const matches = matchingAppointments(upcoming, request);

  return matches.length > 0
    ? { matches, isExact: true }
    : { matches: upcoming, isExact: !describesAppointment(request) };
}

/**
 * The time is taken. By this same message, perhaps: the server can stop after
 * the appointment is saved and before the customer hears about it.
 */
export async function isBookedByThisMessage(
  repository: BookingBridgeRepository,
  { input }: Pick<Turn, 'input'>,
  slot: PendingBookingSlot,
): Promise<boolean> {
  const appointments = await repository.listCustomerAppointments({
    tenantId: input.tenantId,
    customerIdentifier: input.customerIdentifier,
    from: new Date(slot.start),
    to: new Date(slot.end),
    limit: MAX_LISTED_APPOINTMENTS,
  });

  return appointments.some(({ appointmentId }) => appointmentId === input.messageId);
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
