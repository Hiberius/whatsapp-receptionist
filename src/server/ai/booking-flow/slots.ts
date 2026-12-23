import {
  filterSlotsByBookingRequest,
  type StructuredBookingRequest,
} from '@/server/ai/booking-extractor';
import { zonedParts } from '@/server/ai/booking-language/zoned-time';
import type { CustomerAnswer } from '@/server/ai/booking-flow/customer-answer';
import type { PendingBookingSlot } from '@/server/ai/booking-flow/state';
import type { AppointmentBookingService, BookingSlot } from '@/server/appointments/booking';

const PROPOSED_SLOTS = 3;
/**
 * Filtering by time happens after the search, so the search must see the whole
 * window. With a limit of 20 and a slot every 15 minutes, "next week after 5pm"
 * only ever looked at Monday morning and answered that nothing was free.
 */
const SEARCH_LIMIT = 2_000;
const MIN_GAP_MS = 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

type SlotSearch = Parameters<AppointmentBookingService['getAvailableSlots']>[0];

export async function findSlotsToPropose(input: {
  bookingService: Pick<AppointmentBookingService, 'getAvailableSlots'>;
  tenantId: string;
  serviceId: string;
  request: StructuredBookingRequest;
  now: Date;
  /** Set when moving an appointment: its own time must not count as busy. */
  moving?: { appointmentId: string; durationMinutes: number };
}): Promise<PendingBookingSlot[]> {
  const search: SlotSearch = {
    tenantId: input.tenantId,
    serviceId: input.serviceId,
    ...searchWindow(input.request, input.now),
    now: input.now,
    maxSlots: SEARCH_LIMIT,
    ...(input.moving
      ? {
          durationMinutes: input.moving.durationMinutes,
          excludeAppointmentId: input.moving.appointmentId,
        }
      : {}),
  };
  const slots = await input.bookingService.getAvailableSlots(search);

  return spreadOut(filterSlotsByBookingRequest(slots, input.request)).map(toPendingSlot);
}

/**
 * Which proposed slot the customer means: by number, or by naming its time
 * ("ok 3pm"). Anything that could be a question returns `null`.
 */
export function chosenSlotIndex(input: {
  answer: CustomerAnswer;
  slots: readonly PendingBookingSlot[];
  request: StructuredBookingRequest;
  text: string;
}): number | null {
  const { answer, slots, request } = input;

  if (answer.kind === 'yes') {
    return slots.length === 1 ? 0 : null;
  }

  if (answer.kind === 'number') {
    return answer.value >= 1 && answer.value <= slots.length
      ? answer.value - 1
      : onlyIndex(slots, (start) => start.minute === 0 && isHour(start.hour, answer.value));
  }

  if (request.timePreference.dayPart !== 'exact_hour' || input.text.includes('?')) {
    return null;
  }

  const wanted = Math.round((request.timePreference.startHour ?? 0) * 60);

  return onlyIndex(
    slots,
    (start, slot) =>
      start.hour * 60 + start.minute === wanted &&
      (!request.datePreference || isWithin(slot.start, request.datePreference)),
  );
}

function searchWindow(request: StructuredBookingRequest, now: Date): { from: Date; to: Date } {
  if (request.datePreference) {
    return { from: request.datePreference.from, to: request.datePreference.to };
  }

  return {
    from: now,
    to: new Date(now.getTime() + (request.urgency === 'urgent' ? 3 : 7) * DAY_MS),
  };
}

/** 9:00, 9:15 and 9:30 are one choice, not three: prefer slots at least an hour apart. */
function spreadOut(slots: readonly BookingSlot[]): BookingSlot[] {
  const apart = slots.reduce<BookingSlot[]>((picked, slot) => {
    const last = picked.at(-1);
    const isFarEnough =
      !last || new Date(slot.start).getTime() - new Date(last.start).getTime() >= MIN_GAP_MS;

    return picked.length < PROPOSED_SLOTS && isFarEnough ? [...picked, slot] : picked;
  }, []);
  const rest = slots.filter((slot) => !apart.includes(slot));

  return [...apart, ...rest.slice(0, PROPOSED_SLOTS - apart.length)].sort((left, right) =>
    left.start.localeCompare(right.start),
  );
}

function onlyIndex(
  slots: readonly PendingBookingSlot[],
  matches: (start: { hour: number; minute: number }, slot: PendingBookingSlot) => boolean,
): number | null {
  const indexes = slots.flatMap((slot, index) =>
    matches(zonedParts(new Date(slot.start), slot.timezone), slot) ? [index] : [],
  );

  return indexes.length === 1 ? (indexes[0] ?? null) : null;
}

function isHour(hour: number, spoken: number): boolean {
  return hour === spoken || (spoken < 12 && hour === spoken + 12);
}

function isWithin(isoDate: string, window: { from: Date; to: Date }): boolean {
  const time = new Date(isoDate).getTime();

  return time >= window.from.getTime() && time < window.to.getTime();
}

function toPendingSlot(slot: BookingSlot): PendingBookingSlot {
  return {
    serviceId: slot.serviceId,
    serviceName: slot.serviceName,
    start: slot.start,
    end: slot.end,
    durationMinutes: slot.durationMinutes,
    timezone: slot.timezone,
  };
}
