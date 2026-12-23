/**
 * Every sentence the product sends to a customer without asking a model.
 * A new language is one more file with this shape.
 */
export type CustomerMessages = {
  /** Who is talking. EU AI Act, art. 50: people must know they talk to an AI. */
  disclosure(assistantName: string): string;
  fallback: {
    booking: string;
    reschedule: string;
    cancellation: string;
    pricing: string;
    openingHours: string;
    handoff: string;
    other: string;
  };
  /** Answers taken from the settings of the business. */
  facts: {
    free: string;
    price(service: string, price: string, minutes: number): string;
    priceList(prices: string): string;
    openingHours(days: string): string;
    dayRange(from: string, to: string): string;
  };
  booking: {
    appointment: string;
    customerPlaceholder: string;
    noServices: string;
    whichService(options: string): string;
    noSlots(service: string): string;
    askOtherDay: string;
    slots(service: string, options: string, count: number): string;
    slotsExpired: string;
    choiceExpired: string;
    booked(service: string, when: string): string;
    slotTaken: string;
  };
  /** Added after a change, only when the written confirmation was really queued. */
  confirmationFollows: string;
  /** The customer changed their mind before anything happened. */
  dropped: string;
  appointmentNotFound: string;
  /** They have appointments, but none like the one they described. */
  appointmentMismatch(options: string): string;
  reschedule: {
    pickAppointment: string;
    pickSlot: string;
    whichAppointment(options: string): string;
    whichDay(appointment: string): string;
    askNewDay: string;
    unknownService: string;
    noSlots: string;
    slots(options: string, count: number): string;
    moved(when: string): string;
    slotTaken: string;
  };
  cancellation: {
    pickAppointment: string;
    whichAppointment(options: string): string;
    cancelled(appointment: string): string;
  };
  optedOut: string;
  escalation: {
    sensitive: string;
    voiceEmpty: string;
    voiceUnclear: string;
    askedForHuman: string;
  };
  appointmentLabel(input: { service: string; customer: string | null; when: string }): string;
};
