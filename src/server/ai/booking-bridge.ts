import {
  detectLanguage,
  formattingLocale,
  languageFromLocale,
  type SupportedLanguage,
} from '@/lib/i18n/language';
import {
  hasTimingPreference,
  mergeBookingRequests,
  RuleBasedBookingRequestExtractor,
  type BookingRequestExtractor,
  type StructuredBookingRequest,
} from '@/server/ai/booking-extractor';
import {
  describesAppointment,
  matchingAppointments,
} from '@/server/ai/booking-flow/appointment-lookup';
import type { CustomerAnswer } from '@/server/ai/booking-flow/customer-answer';
import {
  appointmentLabel,
  appointmentList,
  formatWhen,
  numberedList,
  slotList,
} from '@/server/ai/booking-flow/format';
import { SupabaseBookingBridgeRepository } from '@/server/ai/booking-flow/repository';
import { readRescheduleRequest } from '@/server/ai/booking-flow/reschedule-request';
import { matchService } from '@/server/ai/booking-flow/service-match';
import { findSlotsToPropose } from '@/server/ai/booking-flow/slots';
import {
  restoreBookingRequest,
  storeBookingRequest,
  type BookingStateOf,
  type ConversationBookingState,
  type PendingAppointmentReference,
  type PendingBookingSlot,
} from '@/server/ai/booking-flow/state';
import {
  bridgeMetadata,
  changesAppointment,
  changesExistingAppointment,
  conversationKey,
  describeRequest,
  isConflict,
  isSideQuestion,
  notHandled,
  pickAppointment,
  pickSlot,
  questionFor,
  readAnswer,
  reply,
  withConfirmation,
  type FlowReply,
  type StateDraft,
  type Turn,
} from '@/server/ai/booking-flow/turn';
import type {
  BookingBridgeInput,
  BookingBridgeReply,
  BookingBridgeRepository,
  BookingServiceOption,
} from '@/server/ai/booking-flow/types';
import {
  createAppointmentBookingService,
  type AppointmentBookingService,
} from '@/server/appointments/booking';
import { messagesFor } from '@/server/messages';

export type { ConversationBookingState } from '@/server/ai/booking-flow/state';
export type {
  BookingBridgeInput,
  BookingBridgeReply,
  BookingBridgeRepository,
  BookingServiceOption,
  CustomerAppointmentForBridge,
} from '@/server/ai/booking-flow/types';

const STATE_TTL_MS = 30 * 60_000;
const APPOINTMENT_LOOKBACK_MS = 15 * 60_000;
const APPOINTMENT_LOOKAHEAD_MS = 90 * 24 * 60 * 60_000;
const MAX_LISTED_SERVICES = 10;
const MAX_LISTED_APPOINTMENTS = 5;

/**
 * Books, moves and cancels appointments over several messages. It never asks a
 * model: every time it offers comes from the calendar, and every change is
 * something the customer picked.
 */
export class BookingBridgeService {
  constructor(
    private readonly repository: BookingBridgeRepository,
    private readonly bookingService: AppointmentBookingService,
    private readonly extractor: BookingRequestExtractor = new RuleBasedBookingRequestExtractor(),
  ) {}

  async createBookingReply(input: BookingBridgeInput): Promise<BookingBridgeReply> {
    const [timezone, state] = await Promise.all([
      this.repository.getTenantTimezone(input.tenantId),
      this.repository.getConversationBookingState(conversationKey(input)),
    ]);
    const language =
      detectLanguage(input.text) ?? state?.language ?? languageFromLocale(input.locale);
    const turn: Turn = {
      input,
      timezone,
      language,
      locale: formattingLocale(language, input.locale),
      messages: messagesFor(language),
      request: await this.extract(input, timezone, language, input.text),
    };
    const reply = state ? await this.continueFlow(turn, state) : await this.startFlow(turn);

    return { ...reply, language };
  }

  private async startFlow(turn: Turn): Promise<FlowReply> {
    switch (turn.input.intent) {
      case 'reschedule_request':
        return this.startReschedule(turn);
      case 'cancellation_request':
        return this.startCancellation(turn);
      case 'booking_request':
      case undefined:
        return this.startBooking(turn);
      default:
        return notHandled;
    }
  }

  private async continueFlow(turn: Turn, state: ConversationBookingState): Promise<FlowReply> {
    if (new Date(state.expiresAt).getTime() < turn.input.occurredAt.getTime()) {
      return this.resumeAfterExpiry(turn, state);
    }

    // The customer can ask about prices or for a person at any point: the
    // booking waits, and the next message can still pick a time.
    if (turn.input.intent === 'human_handoff') {
      return notHandled;
    }

    switch (state.status) {
      case 'service_requested':
        return this.continueWithService(turn, state);
      case 'slots_proposed':
        return this.continueWithSlots(turn, state);
      case 'reschedule_appointment_selection':
        return this.continueWithRescheduleSelection(turn, state);
      case 'reschedule_date_requested':
        return this.continueWithRescheduleDate(turn, state);
      case 'reschedule_slots_proposed':
        return this.continueWithRescheduleSlots(turn, state);
      case 'cancellation_selection':
        return this.continueWithCancellationSelection(turn, state);
    }
  }

  /** Only an answer to the old list deserves "that expired". Anything else starts fresh. */
  private async resumeAfterExpiry(turn: Turn, state: ConversationBookingState): Promise<FlowReply> {
    await this.clearState(turn);
    const answer = readAnswer(turn, questionFor(state.status));

    if (answer.kind !== 'number' && answer.kind !== 'yes') {
      return this.startFlow(turn);
    }

    return state.status === 'slots_proposed'
      ? reply(turn.messages.booking.slotsExpired, 'slot_state_expired')
      : reply(turn.messages.booking.choiceExpired, 'conversation_state_expired', {
          previousStatus: state.status,
        });
  }

  // ---------- New booking ----------

  private async startBooking(turn: Turn): Promise<FlowReply> {
    const services = await this.repository.listActiveServices(turn.input.tenantId);

    if (services.length === 0) {
      return {
        ...reply(turn.messages.booking.noServices, 'no_services_configured'),
        handoffReason: 'The customer wants to book, but no services are set up.',
      };
    }

    const service =
      matchService(turn.input.text, services, turn.request.serviceQuery) ??
      (services.length === 1 ? services[0] : null);

    return service
      ? this.proposeSlots(turn, service, turn.request)
      : this.askForService(turn, services, turn.request);
  }

  private async askForService(
    turn: Turn,
    services: readonly BookingServiceOption[],
    request: StructuredBookingRequest,
  ): Promise<FlowReply> {
    const listed = services.slice(0, MAX_LISTED_SERVICES).map(({ id, name }) => ({ id, name }));
    await this.saveState(turn, {
      status: 'service_requested',
      services: listed,
      request: storeBookingRequest(request),
    });

    return reply(
      turn.messages.booking.whichService(numberedList(listed.map(({ name }) => name))),
      'service_clarification_requested',
      { serviceCount: services.length },
    );
  }

  private async continueWithService(
    turn: Turn,
    state: BookingStateOf<'service_requested'>,
  ): Promise<FlowReply> {
    const answer = readAnswer(turn, 'pick');
    const request = mergeBookingRequests(
      restoreBookingRequest(state.request),
      turn.request,
      turn.timezone,
    );
    const listed = answer.kind === 'number' ? state.services[answer.value - 1] : undefined;

    if (listed) {
      return this.proposeSlots(turn, listed, restoreBookingRequest(state.request) ?? turn.request);
    }

    if (answer.kind === 'drop') {
      return this.dropFlow(turn);
    }

    if (changesExistingAppointment(turn)) {
      return this.startFlow(turn);
    }

    const services = await this.repository.listActiveServices(turn.input.tenantId);
    const named = matchService(turn.input.text, services, turn.request.serviceQuery);

    if (named && !isSideQuestion(turn)) {
      return this.proposeSlots(turn, named, request);
    }

    return hasTimingPreference(turn.request) || turn.input.intent === 'booking_request'
      ? this.askForService(turn, services, request)
      : notHandled;
  }

  private async proposeSlots(
    turn: Turn,
    service: { id: string; name: string },
    request: StructuredBookingRequest,
  ): Promise<FlowReply> {
    const slots = await findSlotsToPropose({
      bookingService: this.bookingService,
      tenantId: turn.input.tenantId,
      serviceId: service.id,
      request,
      now: turn.input.occurredAt,
    });
    await this.saveState(turn, {
      status: 'slots_proposed',
      serviceId: service.id,
      serviceName: service.name,
      slots,
      request: storeBookingRequest(request),
    });
    const details = { serviceId: service.id, request: describeRequest(request) };

    if (slots.length === 0) {
      return reply(turn.messages.booking.noSlots(service.name), 'no_slots_available', details);
    }

    return reply(
      turn.messages.booking.slots(service.name, slotList(slots, turn.locale), slots.length),
      'slots_proposed',
      { ...details, slots },
    );
  }

  private async continueWithSlots(
    turn: Turn,
    state: BookingStateOf<'slots_proposed'>,
  ): Promise<FlowReply> {
    const { booking } = turn.messages;
    const answer = readAnswer(turn, 'pick');
    const slot = pickSlot(turn, answer, state.slots);

    if (slot) {
      return this.bookSlot(turn, state, slot);
    }

    if (changesExistingAppointment(turn)) {
      return this.startFlow(turn);
    }

    if (answer.kind === 'drop' || turn.input.intent === 'cancellation_request') {
      return this.dropFlow(turn);
    }

    if (isSideQuestion(turn)) {
      return notHandled;
    }

    const services = await this.repository.listActiveServices(turn.input.tenantId);
    const named = matchService(turn.input.text, services, turn.request.serviceQuery);
    const service = named ?? { id: state.serviceId, name: state.serviceName };

    if (hasTimingPreference(turn.request) || service.id !== state.serviceId) {
      const previous = restoreBookingRequest(state.request);

      return this.proposeSlots(
        turn,
        service,
        mergeBookingRequests(previous, turn.request, turn.timezone),
      );
    }

    if (answer.kind === 'no' || turn.input.intent === 'reschedule_request') {
      return reply(booking.askOtherDay, 'other_day_requested', { serviceId: state.serviceId });
    }

    if (answer.kind === 'none' && turn.input.intent !== 'booking_request') {
      return notHandled;
    }

    return state.slots.length === 0
      ? reply(booking.askOtherDay, 'other_day_requested', { serviceId: state.serviceId })
      : reply(
          booking.slots(state.serviceName, slotList(state.slots, turn.locale), state.slots.length),
          'slots_repeated',
          { serviceId: state.serviceId },
        );
  }

  private async bookSlot(
    turn: Turn,
    state: BookingStateOf<'slots_proposed'>,
    slot: PendingBookingSlot,
  ): Promise<FlowReply> {
    const { input, messages } = turn;

    try {
      const appointment = await this.bookingService.createAppointment({
        tenantId: input.tenantId,
        serviceId: slot.serviceId,
        conversationId: input.conversationId,
        customerIdentifier: input.customerIdentifier,
        customerName:
          turn.request.customerName ??
          state.request?.customerName ??
          (input.customerName?.trim() || messages.booking.customerPlaceholder),
        customerPhone: input.customerIdentifier,
        scheduledAt: new Date(slot.start),
        durationMinutes: slot.durationMinutes,
        bookingSource: 'whatsapp_ai',
        now: input.occurredAt,
        requireCalendarSync: false,
        sendConfirmation: true,
      });
      await this.clearState(turn);

      return reply(
        withConfirmation(
          messages.booking.booked(
            slot.serviceName,
            formatWhen(slot.start, slot.timezone, turn.locale),
          ),
          appointment.confirmationQueued,
          messages,
        ),
        'appointment_created',
        { appointmentId: appointment.appointmentId, serviceId: slot.serviceId, slot },
      );
    } catch (error) {
      if (!isConflict(error)) {
        throw error;
      }

      await this.clearState(turn);

      return reply(messages.booking.slotTaken, 'slot_conflict', { serviceId: slot.serviceId });
    }
  }

  // ---------- Moving an appointment ----------

  private async startReschedule(turn: Turn): Promise<FlowReply> {
    const { lookup, target } = await readRescheduleRequest({
      text: turn.input.text,
      language: turn.language,
      request: turn.request,
      extract: (text) => this.extract(turn.input, turn.timezone, turn.language, text),
    });
    const { matches, isExact } = await this.findAppointments(turn, lookup);
    const [appointment, ...others] = matches;

    if (!appointment) {
      return this.appointmentNotFound(turn, 'reschedule_no_appointments_found');
    }

    if (others.length > 0 || !isExact) {
      await this.saveState(turn, {
        status: 'reschedule_appointment_selection',
        appointments: matches,
        request: target ? storeBookingRequest(target) : null,
      });
      const list = appointmentList(matches, turn.messages, turn.locale);

      return reply(
        isExact
          ? turn.messages.reschedule.whichAppointment(list)
          : turn.messages.appointmentMismatch(list),
        'reschedule_appointment_selection_requested',
        { appointmentCount: matches.length },
      );
    }

    if (target) {
      return this.proposeRescheduleSlots(turn, appointment, target);
    }

    return this.askForNewDay(
      turn,
      appointment,
      turn.messages.reschedule.whichDay(appointmentLabel(appointment, turn.messages, turn.locale)),
    );
  }

  private async continueWithRescheduleSelection(
    turn: Turn,
    state: BookingStateOf<'reschedule_appointment_selection'>,
  ): Promise<FlowReply> {
    const answer = readAnswer(turn, 'move');
    const appointment = pickAppointment(turn, answer, state.appointments);

    if (appointment) {
      const target = restoreBookingRequest(state.request);

      return target
        ? this.proposeRescheduleSlots(turn, appointment, target)
        : this.askForNewDay(turn, appointment, turn.messages.reschedule.askNewDay);
    }

    return this.leaveSelection(turn, answer, {
      question: turn.messages.reschedule.pickAppointment,
      action: 'reschedule_appointment_selection_repeated',
      ownIntent: 'reschedule_request',
    });
  }

  private async continueWithRescheduleDate(
    turn: Turn,
    state: BookingStateOf<'reschedule_date_requested'>,
  ): Promise<FlowReply> {
    const answer = readAnswer(turn, 'move');

    if (turn.input.intent === 'cancellation_request') {
      return this.startCancellation(turn);
    }

    if (answer.kind === 'drop' || answer.kind === 'no') {
      return this.dropFlow(turn);
    }

    if (hasTimingPreference(turn.request)) {
      return this.proposeRescheduleSlots(turn, state.appointment, turn.request);
    }

    return isSideQuestion(turn) || turn.input.intent === 'other'
      ? notHandled
      : this.askForNewDay(turn, state.appointment, turn.messages.reschedule.askNewDay);
  }

  private async proposeRescheduleSlots(
    turn: Turn,
    appointment: PendingAppointmentReference,
    request: StructuredBookingRequest,
  ): Promise<FlowReply> {
    const { reschedule } = turn.messages;
    const details = { appointmentId: appointment.appointmentId };

    if (!appointment.serviceId) {
      await this.clearState(turn);

      return {
        ...reply(reschedule.unknownService, 'reschedule_missing_service', details),
        handoffReason: 'The appointment to move is not linked to a service.',
      };
    }

    const slots = await findSlotsToPropose({
      bookingService: this.bookingService,
      tenantId: turn.input.tenantId,
      serviceId: appointment.serviceId,
      request,
      now: turn.input.occurredAt,
      moving: {
        appointmentId: appointment.appointmentId,
        durationMinutes: appointment.durationMinutes,
      },
    });

    if (slots.length === 0) {
      await this.saveState(turn, { status: 'reschedule_date_requested', appointment });

      return reply(reschedule.noSlots, 'reschedule_no_slots_available', {
        ...details,
        request: describeRequest(request),
      });
    }

    await this.saveState(turn, {
      status: 'reschedule_slots_proposed',
      appointment,
      slots,
      request: storeBookingRequest(request),
    });

    return reply(
      reschedule.slots(slotList(slots, turn.locale), slots.length),
      'reschedule_slots_proposed',
      { ...details, slots, request: describeRequest(request) },
    );
  }

  private async continueWithRescheduleSlots(
    turn: Turn,
    state: BookingStateOf<'reschedule_slots_proposed'>,
  ): Promise<FlowReply> {
    const answer = readAnswer(turn, 'move');
    const slot = pickSlot(turn, answer, state.slots);

    if (slot) {
      return this.moveAppointment(turn, state.appointment, slot);
    }

    if (turn.input.intent === 'cancellation_request') {
      return this.startCancellation(turn);
    }

    if (answer.kind === 'drop') {
      return this.dropFlow(turn);
    }

    if (isSideQuestion(turn)) {
      return notHandled;
    }

    if (hasTimingPreference(turn.request)) {
      return this.proposeRescheduleSlots(
        turn,
        state.appointment,
        mergeBookingRequests(restoreBookingRequest(state.request), turn.request, turn.timezone),
      );
    }

    if (answer.kind === 'no') {
      return this.askForNewDay(turn, state.appointment, turn.messages.reschedule.askNewDay);
    }

    return answer.kind === 'none' && turn.input.intent === 'other'
      ? notHandled
      : reply(turn.messages.reschedule.pickSlot, 'reschedule_slot_selection_repeated');
  }

  private async moveAppointment(
    turn: Turn,
    appointment: PendingAppointmentReference,
    slot: PendingBookingSlot,
  ): Promise<FlowReply> {
    const { input, messages } = turn;

    try {
      const result = await this.bookingService.rescheduleAppointment({
        tenantId: input.tenantId,
        appointmentId: appointment.appointmentId,
        scheduledAt: new Date(slot.start),
        durationMinutes: slot.durationMinutes,
        requireCalendarSync: false,
        sendConfirmation: true,
        now: input.occurredAt,
      });
      await this.clearState(turn);

      return reply(
        withConfirmation(
          messages.reschedule.moved(formatWhen(slot.start, slot.timezone, turn.locale)),
          result.notificationQueued,
          messages,
        ),
        'appointment_rescheduled',
        { appointmentId: result.appointmentId, slot },
      );
    } catch (error) {
      if (!isConflict(error)) {
        throw error;
      }

      return {
        ...(await this.askForNewDay(turn, appointment, messages.reschedule.slotTaken)),
        metadata: bridgeMetadata('reschedule_slot_conflict', {
          appointmentId: appointment.appointmentId,
        }),
      };
    }
  }

  private async askForNewDay(
    turn: Turn,
    appointment: PendingAppointmentReference,
    question: string,
  ): Promise<FlowReply> {
    await this.saveState(turn, { status: 'reschedule_date_requested', appointment });

    return reply(question, 'reschedule_date_requested', {
      appointmentId: appointment.appointmentId,
    });
  }

  // ---------- Cancelling an appointment ----------

  private async startCancellation(turn: Turn): Promise<FlowReply> {
    const { matches, isExact } = await this.findAppointments(turn, turn.request);
    const [appointment, ...others] = matches;

    if (!appointment) {
      return this.appointmentNotFound(turn, 'cancellation_no_appointments_found');
    }

    // Cancel right away only what the customer described: a near miss is a question.
    if (others.length === 0 && isExact) {
      return this.cancelAppointment(turn, appointment);
    }

    await this.saveState(turn, { status: 'cancellation_selection', appointments: matches });
    const list = appointmentList(matches, turn.messages, turn.locale);

    return reply(
      isExact
        ? turn.messages.cancellation.whichAppointment(list)
        : turn.messages.appointmentMismatch(list),
      'cancellation_selection_requested',
      { appointmentCount: matches.length },
    );
  }

  private async continueWithCancellationSelection(
    turn: Turn,
    state: BookingStateOf<'cancellation_selection'>,
  ): Promise<FlowReply> {
    const answer = readAnswer(turn, 'cancel');

    if (answer.kind !== 'number' && turn.input.intent === 'reschedule_request') {
      return this.startReschedule(turn);
    }

    const appointment = pickAppointment(turn, answer, state.appointments);

    if (appointment) {
      return this.cancelAppointment(turn, appointment);
    }

    return this.leaveSelection(turn, answer, {
      question: turn.messages.cancellation.pickAppointment,
      action: 'cancellation_selection_repeated',
      ownIntent: 'cancellation_request',
    });
  }

  private async cancelAppointment(
    turn: Turn,
    appointment: PendingAppointmentReference,
  ): Promise<FlowReply> {
    const { input, messages } = turn;
    const result = await this.bookingService.cancelAppointment({
      tenantId: input.tenantId,
      appointmentId: appointment.appointmentId,
      requireCalendarSync: false,
      sendCancellation: true,
      now: input.occurredAt,
    });
    await this.clearState(turn);

    return reply(
      withConfirmation(
        messages.cancellation.cancelled(appointmentLabel(appointment, messages, turn.locale)),
        result.notificationQueued,
        messages,
      ),
      'appointment_cancelled',
      { appointmentId: result.appointmentId },
    );
  }

  // ---------- Shared steps ----------

  /** The customer did not pick from the list: stop, step aside, or ask again. */
  private async leaveSelection(
    turn: Turn,
    answer: CustomerAnswer,
    selection: {
      question: string;
      action: string;
      ownIntent: 'reschedule_request' | 'cancellation_request';
    },
  ): Promise<FlowReply> {
    const { intent } = turn.input;

    if (answer.kind === 'drop' || answer.kind === 'no') {
      return this.dropFlow(turn);
    }

    if (
      intent === 'booking_request' ||
      (changesAppointment(intent) && intent !== selection.ownIntent)
    ) {
      return this.startFlow(turn);
    }

    return isSideQuestion(turn) || (answer.kind === 'none' && intent === 'other')
      ? notHandled
      : reply(selection.question, selection.action);
  }

  private async dropFlow(turn: Turn): Promise<FlowReply> {
    await this.clearState(turn);

    return reply(turn.messages.dropped, 'flow_dropped');
  }

  private async appointmentNotFound(turn: Turn, action: string): Promise<FlowReply> {
    await this.clearState(turn);

    return {
      ...reply(turn.messages.appointmentNotFound, action, {
        request: describeRequest(turn.request),
      }),
      handoffReason: 'The customer mentions an appointment that is not linked to this number.',
    };
  }

  /** Falls back to every upcoming appointment when none fits the description. */
  private async findAppointments(
    turn: Turn,
    request: StructuredBookingRequest,
  ): Promise<{ matches: PendingAppointmentReference[]; isExact: boolean }> {
    const now = turn.input.occurredAt.getTime();
    const appointments = await this.repository.listCustomerAppointments({
      tenantId: turn.input.tenantId,
      customerIdentifier: turn.input.customerIdentifier,
      from: new Date(now - APPOINTMENT_LOOKBACK_MS),
      to: new Date(now + APPOINTMENT_LOOKAHEAD_MS),
      limit: MAX_LISTED_APPOINTMENTS,
    });
    const upcoming = appointments.map((appointment) => ({
      ...appointment,
      scheduledAt: appointment.scheduledAt.toISOString(),
      timezone: turn.timezone,
    }));
    const matches = matchingAppointments(upcoming, request);

    return matches.length > 0
      ? { matches, isExact: true }
      : { matches: upcoming, isExact: !describesAppointment(request) };
  }

  private extract(
    input: BookingBridgeInput,
    timezone: string,
    language: SupportedLanguage,
    text: string,
  ): Promise<StructuredBookingRequest> {
    return this.extractor.extract({
      text,
      now: input.occurredAt,
      timezone,
      language,
      ...(input.locale !== undefined ? { locale: input.locale } : {}),
    });
  }

  private async saveState(turn: Turn, draft: StateDraft): Promise<void> {
    const proposedAt = turn.input.occurredAt;

    await this.repository.saveConversationBookingState({
      ...conversationKey(turn.input),
      state: {
        ...draft,
        language: turn.language,
        proposedAt: proposedAt.toISOString(),
        expiresAt: new Date(proposedAt.getTime() + STATE_TTL_MS).toISOString(),
      },
    });
  }

  private async clearState(turn: Turn): Promise<void> {
    await this.repository.clearConversationBookingState(conversationKey(turn.input));
  }
}

export function createBookingBridgeService(): BookingBridgeService {
  return new BookingBridgeService(
    new SupabaseBookingBridgeRepository(),
    createAppointmentBookingService(),
  );
}
