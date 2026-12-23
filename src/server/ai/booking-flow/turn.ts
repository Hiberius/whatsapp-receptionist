import { AppError } from '@/lib/errors/app-error';
import type { SupportedLanguage } from '@/lib/i18n/language';
import type {
  BookingRequestExtractor,
  StructuredBookingRequest,
} from '@/server/ai/booking-extractor';
import {
  describesAppointment,
  matchingAppointments,
} from '@/server/ai/booking-flow/appointment-lookup';
import {
  mentionsExistingAppointment,
  namesOnlyAChoice,
  readCustomerAnswer,
  type CustomerAnswer,
  type Question,
} from '@/server/ai/booking-flow/customer-answer';
import { appointmentLabel } from '@/server/ai/booking-flow/format';
import type { TurnMemory } from '@/server/ai/booking-flow/memory';
import { chosenSlotIndex } from '@/server/ai/booking-flow/slots';
import {
  storeBookingRequest,
  type ConversationBookingState,
  type PendingAppointmentReference,
  type PendingBookingSlot,
} from '@/server/ai/booking-flow/state';
import type { BookingBridgeInput, BookingBridgeReply } from '@/server/ai/booking-flow/types';
import { refusesToCancel } from '@/server/ai/booking-language/refusals';
import type { CustomerMessages } from '@/server/messages/types';

/** One customer message, with everything the flow needs to answer it. */
export type Turn = {
  input: BookingBridgeInput;
  timezone: string;
  language: SupportedLanguage;
  locale: string;
  messages: CustomerMessages;
  /** What the customer would like. */
  request: StructuredBookingRequest;
  /**
   * The same, with the times they ruled out. "I can't make Friday" asks for no
   * time, and still says which appointment it is about.
   */
  mentioned: StructuredBookingRequest;
  /** Collects what this message changes, to be written together with the answer. */
  memory: TurnMemory;
};

export type FlowReply = Omit<BookingBridgeReply, 'language'>;

export type StateDraft<State = ConversationBookingState> = State extends ConversationBookingState
  ? Omit<State, 'language' | 'proposedAt' | 'expiresAt'>
  : never;

/** How long we remember what we asked. */
const STATE_TTL_MS = 30 * 60_000;

export const notHandled: FlowReply = { handled: false, replyText: null, metadata: {} };

export function conversationKey(input: BookingBridgeInput): {
  tenantId: string;
  conversationId: string;
} {
  return { tenantId: input.tenantId, conversationId: input.conversationId };
}

export function reply(
  replyText: string,
  action: string,
  details: Record<string, unknown> = {},
): FlowReply {
  return { handled: true, replyText, metadata: bridgeMetadata(action, details) };
}

export function bridgeMetadata(
  action: string,
  details: Record<string, unknown>,
): Record<string, unknown> {
  return { bookingBridge: { action, ...details } };
}

/** What we asked, for when the customer answers. */
export function saveState(turn: Turn, draft: StateDraft): void {
  const proposedAt = turn.input.occurredAt;

  turn.memory.set({
    ...draft,
    language: turn.language,
    proposedAt: proposedAt.toISOString(),
    expiresAt: new Date(proposedAt.getTime() + STATE_TTL_MS).toISOString(),
  });
}

export function clearState(turn: Turn): void {
  turn.memory.set(null);
}

export function dropFlow(turn: Turn): FlowReply {
  clearState(turn);

  return reply(turn.messages.dropped, 'flow_dropped');
}

export function appointmentNotFound(turn: Turn, action: string): FlowReply {
  clearState(turn);

  return {
    ...reply(turn.messages.appointmentNotFound, action, { request: describeRequest(turn.request) }),
    handoffReason: 'The customer mentions an appointment that is not linked to this number.',
  };
}

export function extractRequest(
  extractor: BookingRequestExtractor,
  input: BookingBridgeInput,
  timezone: string,
  language: SupportedLanguage,
  text: string,
  options: { includeRefused?: boolean } = {},
): Promise<StructuredBookingRequest> {
  return extractor.extract({
    ...options,
    text,
    now: input.occurredAt,
    timezone,
    language,
    ...(input.locale !== undefined ? { locale: input.locale } : {}),
  });
}

export function questionFor(status: ConversationBookingState['status']): Question {
  if (status === 'cancellation_selection') {
    return 'cancel';
  }

  return status.startsWith('reschedule') ? 'move' : 'pick';
}

export function readAnswer(turn: Turn, question: Question): CustomerAnswer {
  return readCustomerAnswer(turn.input.text, turn.language, question);
}

export function pickSlot(
  turn: Turn,
  answer: CustomerAnswer,
  slots: readonly PendingBookingSlot[],
): PendingBookingSlot | null {
  const index = chosenSlotIndex({
    answer,
    slots,
    request: turn.request,
    namesOnlyAChoice: namesOnlyAChoice(
      turn.input.text,
      turn.language,
      'pick',
      slots.map(({ serviceName }) => serviceName),
    ),
  });

  return index === null ? null : (slots[index] ?? null);
}

export function pickAppointment(
  turn: Turn,
  answer: CustomerAnswer,
  appointments: readonly PendingAppointmentReference[],
  question: Question,
): PendingAppointmentReference | null {
  if (answer.kind === 'number') {
    return appointments[answer.value - 1] ?? null;
  }

  if (answer.kind === 'yes') {
    return appointments.length === 1 ? (appointments[0] ?? null) : null;
  }

  const known = appointments.flatMap(({ serviceName, customerName }) => [
    serviceName,
    customerName,
  ]);

  if (
    !describesAppointment(turn.request) ||
    !namesOnlyAChoice(turn.input.text, turn.language, question, known)
  ) {
    return null;
  }

  const [match, ...others] = matchingAppointments(appointments, turn.request);

  return match && others.length === 0 ? match : null;
}

/** "Please don't cancel my appointment" talks about canceling, and asks for the opposite. */
export function asksToKeepAppointment(
  turn: Turn,
  state: Pick<ConversationBookingState, 'status'> | null,
): boolean {
  const isAboutCanceling =
    turn.input.intent === 'cancellation_request' || state?.status === 'cancellation_selection';

  return isAboutCanceling && refusesToCancel(turn.input.text, turn.language);
}

/** One appointment needs a yes, more than one need a choice. */
export function cancellationQuestion(
  { messages, locale }: Turn,
  appointments: readonly PendingAppointmentReference[],
): string {
  const [appointment, ...others] = appointments;

  return appointment && others.length === 0
    ? messages.cancellation.confirm(appointmentLabel(appointment, messages, locale))
    : messages.cancellation.pickAppointment;
}

export function changesAppointment(intent: BookingBridgeInput['intent']): boolean {
  return intent === 'reschedule_request' || intent === 'cancellation_request';
}

/**
 * While we are offering new times, "can we move it to Friday?" is about the
 * offer. Only an explicit "my appointment" is about one already booked.
 */
export function changesExistingAppointment(turn: Turn): boolean {
  return (
    changesAppointment(turn.input.intent) &&
    mentionsExistingAppointment(turn.input.text, turn.language)
  );
}

/** "Not the Friday one" is still about the list we sent. "Is there parking?" is not. */
export function isAboutTheList(
  turn: Turn,
  answer: CustomerAnswer,
  ownIntent: BookingBridgeInput['intent'],
): boolean {
  return (
    answer.kind !== 'none' ||
    turn.input.intent === ownIntent ||
    describesAppointment(turn.mentioned)
  );
}

export function isSideQuestion(turn: Turn): boolean {
  const { intent } = turn.input;

  return intent === 'pricing_question' || intent === 'opening_hours_question';
}

export function isConflict(error: unknown): boolean {
  return error instanceof AppError && error.code === 'conflict';
}

/** Already canceled, by an earlier attempt at this message or by the staff. */
export function isNoLongerConfirmed(error: unknown): boolean {
  return error instanceof AppError && error.code === 'bad_request';
}

/** What goes into the message metadata: no name and no phone number. */
export function describeRequest(request: StructuredBookingRequest): Record<string, unknown> {
  const { customerName: _name, customerPhone: _phone, ...rest } = storeBookingRequest(request);

  return rest;
}
