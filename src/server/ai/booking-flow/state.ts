import { z } from 'zod';

import { supportedLanguages } from '@/lib/i18n/language';
import type { StructuredBookingRequest } from '@/server/ai/booking-extractor';

/** What the customer asked for, in a shape that survives a round trip through JSON. */
const storedRequestSchema = z.object({
  serviceQuery: z.string().nullable(),
  datePreference: z
    .object({ from: z.iso.datetime(), to: z.iso.datetime(), label: z.string() })
    .nullable(),
  timePreference: z.object({
    dayPart: z.enum([
      'any',
      'morning',
      'afternoon',
      'evening',
      'after_hour',
      'before_hour',
      'between_hours',
      'exact_hour',
    ]),
    startHour: z.number().nullable(),
    endHour: z.number().nullable(),
  }),
  urgency: z.enum(['normal', 'urgent']),
  customerName: z.string().nullable(),
  customerPhone: z.string().nullable(),
  confidence: z.number(),
  signals: z.array(z.string()),
});

const pendingSlotSchema = z.object({
  serviceId: z.string(),
  serviceName: z.string(),
  start: z.string(),
  end: z.string(),
  durationMinutes: z.number(),
  timezone: z.string(),
});

const pendingAppointmentSchema = z.object({
  appointmentId: z.string(),
  serviceId: z.string().nullable(),
  serviceName: z.string().nullable(),
  customerName: z.string().nullable(),
  scheduledAt: z.string(),
  durationMinutes: z.number(),
  timezone: z.string(),
});

const commonFields = {
  language: z.enum(supportedLanguages).optional(),
  proposedAt: z.string(),
  expiresAt: z.string(),
};

/** Where a booking conversation stopped, waiting for the customer to answer. */
const conversationBookingStateSchema = z.discriminatedUnion('status', [
  z.object({
    ...commonFields,
    status: z.literal('service_requested'),
    services: z.array(z.object({ id: z.string(), name: z.string() })),
    request: storedRequestSchema.nullish(),
  }),
  z.object({
    ...commonFields,
    status: z.literal('slots_proposed'),
    serviceId: z.string(),
    serviceName: z.string(),
    /** Empty when nothing was free and we asked for another day. */
    slots: z.array(pendingSlotSchema),
    request: storedRequestSchema.nullish(),
  }),
  z.object({
    ...commonFields,
    status: z.literal('reschedule_appointment_selection'),
    appointments: z.array(pendingAppointmentSchema),
    request: storedRequestSchema.nullish(),
  }),
  z.object({
    ...commonFields,
    status: z.literal('reschedule_date_requested'),
    appointment: pendingAppointmentSchema,
  }),
  z.object({
    ...commonFields,
    status: z.literal('reschedule_slots_proposed'),
    appointment: pendingAppointmentSchema,
    slots: z.array(pendingSlotSchema),
    request: storedRequestSchema.nullish(),
  }),
  z.object({
    ...commonFields,
    status: z.literal('cancellation_selection'),
    appointments: z.array(pendingAppointmentSchema),
  }),
]);

export type StoredBookingRequest = z.infer<typeof storedRequestSchema>;
export type PendingBookingSlot = z.infer<typeof pendingSlotSchema>;
export type PendingAppointmentReference = z.infer<typeof pendingAppointmentSchema>;
export type ConversationBookingState = z.infer<typeof conversationBookingStateSchema>;
export type BookingStateOf<Status extends ConversationBookingState['status']> = Extract<
  ConversationBookingState,
  { status: Status }
>;

/** A state written by an older version, or edited by hand, counts as no state at all. */
export function parseConversationBookingState(value: unknown): ConversationBookingState | null {
  const parsed = conversationBookingStateSchema.safeParse(value);

  return parsed.success ? parsed.data : null;
}

export function storeBookingRequest(request: StructuredBookingRequest): StoredBookingRequest {
  return {
    ...request,
    datePreference: request.datePreference
      ? {
          from: request.datePreference.from.toISOString(),
          to: request.datePreference.to.toISOString(),
          label: request.datePreference.label,
        }
      : null,
  };
}

export function restoreBookingRequest(
  stored: StoredBookingRequest | null | undefined,
): StructuredBookingRequest | null {
  if (!stored) {
    return null;
  }

  return {
    ...stored,
    datePreference: stored.datePreference
      ? {
          from: new Date(stored.datePreference.from),
          to: new Date(stored.datePreference.to),
          label: stored.datePreference.label,
        }
      : null,
  };
}
