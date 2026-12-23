/* eslint-disable no-restricted-syntax -- the calendar below is a fake: the cast
only satisfies the constructor. */
import { AppError } from '@/lib/errors/app-error';
import { RuleBasedIntentClassifier } from '@/server/ai/intent-router';
import {
  BookingBridgeService,
  type BookingBridgeReply,
  type BookingBridgeRepository,
  type BookingServiceOption,
  type ConversationBookingState,
  type CustomerAppointmentForBridge,
} from '@/server/ai/booking-bridge';
import type { AppointmentBookingService, BookingSlot } from '@/server/appointments/booking';

const MINUTE_MS = 60_000;

/** Monday 27 April 2026, 9:00 in New York. */
export const MONDAY_9AM = new Date('2026-04-27T13:00:00.000Z');

/**
 * A customer talking to the booking flow. The calendar is open 9 to 19 on
 * weekdays, one slot every 15 minutes, like a real one.
 */
export class BookingConversation {
  readonly timezone = 'America/New_York';
  readonly services: BookingServiceOption[];
  readonly appointments: CustomerAppointmentForBridge[] = [];
  state: ConversationBookingState | null = null;
  now = MONDAY_9AM;
  customerName: string | null = null;
  /** Messages the booking service sent on top of the replies. */
  extraMessages = 0;
  /** The database is gone right after the appointment has changed. */
  failNextSave = false;
  lastMessageId = '';
  private lastText = '';
  private messageCount = 0;
  private readonly answers = new Map<string, BookingBridgeReply>();
  private readonly canceled = new Set<string>();
  private readonly bridge: BookingBridgeService;
  private readonly classifier = new RuleBasedIntentClassifier();

  constructor(services: string[] = ['Cleaning', 'First visit']) {
    this.services = services.map((name, index) => ({
      id: `service_${index + 1}`,
      name,
      durationMinutes: 30,
      priceCents: null,
    }));
    this.bridge = new BookingBridgeService(
      this.repository(),
      this.calendar() as unknown as AppointmentBookingService,
    );
  }

  /** Sends one message and returns the answer, or `null` when the flow leaves it to the AI. */
  async say(text: string): Promise<string | null> {
    return (await this.send(text)).replyText;
  }

  async send(text: string): Promise<BookingBridgeReply> {
    this.messageCount += 1;
    this.lastText = text;
    this.lastMessageId = `message_${this.messageCount}`;

    return this.resend();
  }

  /** The same message again, as WhatsApp does when it got no answer from us. */
  async resend(text = this.lastText, messageId = this.lastMessageId): Promise<BookingBridgeReply> {
    const { intent } = await this.classifier.classify({ text, locale: 'en-US' });

    return this.bridge.createBookingReply({
      tenantId: 'tenant_1',
      conversationId: 'conversation_1',
      messageId,
      customerIdentifier: '15551234567',
      customerName: this.customerName,
      text,
      locale: 'en-US',
      intent,
      occurredAt: this.now,
    });
  }

  waitMinutes(minutes: number): void {
    this.now = new Date(this.now.getTime() + minutes * MINUTE_MS);
  }

  /** `localTime` is wall-clock time in New York: "2026-04-28T15:00". */
  hasAppointment(localTime: string, service = 'Cleaning', customerName = 'Anna Reed'): void {
    this.appointments.push({
      appointmentId: `appointment_${this.appointments.length + 1}`,
      serviceId: this.services.find(({ name }) => name === service)?.id ?? null,
      serviceName: service,
      customerName,
      scheduledAt: newYork(localTime),
      durationMinutes: 30,
    });
  }

  /** What is in the diary, as "service @ local time". */
  diary(): string[] {
    return this.appointments.map(
      ({ serviceName, scheduledAt }) => `${serviceName} @ ${toNewYork(scheduledAt)}`,
    );
  }

  private repository(): BookingBridgeRepository {
    return {
      getTenantTimezone: async () => this.timezone,
      listActiveServices: async () => this.services,
      getConversationBookingState: async () => this.state,
      getEarlierReply: async ({ messageId }) => this.answers.get(messageId) ?? null,
      saveConversationBookingState: async ({ state, answered }) => {
        if (this.failNextSave) {
          this.failNextSave = false;
          throw new Error('connection reset');
        }

        // Through JSON, as in the database: dates that are not strings would break here.
        this.state = JSON.parse(JSON.stringify(state)) as ConversationBookingState | null;
        this.answers.set(
          answered.messageId,
          JSON.parse(JSON.stringify(answered.reply)) as BookingBridgeReply,
        );
      },
      listCustomerAppointments: async ({ from, to }) =>
        this.appointments.filter(({ scheduledAt }) => scheduledAt >= from && scheduledAt <= to),
    };
  }

  private calendar(): Partial<Record<keyof AppointmentBookingService, unknown>> {
    return {
      getAvailableSlots: async (input: {
        serviceId: string;
        from: Date;
        to: Date;
        maxSlots: number;
      }) => this.openSlots(input).slice(0, input.maxSlots),
      createAppointment: async (input: {
        appointmentId: string;
        serviceId: string;
        customerName: string;
        scheduledAt: Date;
        sendConfirmation?: boolean;
      }) => {
        const { appointmentId } = input;

        if (
          this.appointments.some(
            ({ scheduledAt }) => scheduledAt.getTime() === input.scheduledAt.getTime(),
          )
        ) {
          throw new AppError('conflict', 'Requested appointment slot is unavailable');
        }

        const confirmationQueued = this.countExtra(input.sendConfirmation);
        this.appointments.push({
          appointmentId,
          serviceId: input.serviceId,
          serviceName: this.serviceName(input.serviceId),
          customerName: input.customerName,
          scheduledAt: input.scheduledAt,
          durationMinutes: 30,
        });

        return { appointmentId, confirmationQueued };
      },
      rescheduleAppointment: async (input: {
        appointmentId: string;
        scheduledAt: Date;
        sendConfirmation?: boolean;
      }) => {
        const index = this.indexOf(input.appointmentId);
        this.appointments.splice(index, 1, {
          ...this.appointments[index]!,
          scheduledAt: input.scheduledAt,
        });

        return {
          appointmentId: input.appointmentId,
          notificationQueued: this.countExtra(input.sendConfirmation),
        };
      },
      cancelAppointment: async (input: { appointmentId: string; sendCancellation?: boolean }) => {
        // As the real one: canceling twice is not an error.
        if (!this.canceled.has(input.appointmentId)) {
          this.appointments.splice(this.indexOf(input.appointmentId), 1);
          this.canceled.add(input.appointmentId);
        }

        return {
          appointmentId: input.appointmentId,
          notificationQueued: this.countExtra(input.sendCancellation),
        };
      },
    };
  }

  /** The real service sends a template unless it is told not to. */
  private countExtra(shouldSend = true): boolean {
    this.extraMessages += shouldSend ? 1 : 0;

    return shouldSend;
  }

  private openSlots(input: { serviceId: string; from: Date; to: Date }): BookingSlot[] {
    const step = 15 * MINUTE_MS;
    const first = Math.ceil(Math.max(input.from.getTime(), this.now.getTime()) / step) * step;
    const count = Math.max(0, Math.floor((input.to.getTime() - first) / step));

    return Array.from({ length: count }, (_, index) => new Date(first + index * step))
      .filter(isOpen)
      .map((start) => ({
        tenantId: 'tenant_1',
        serviceId: input.serviceId,
        serviceName: this.serviceName(input.serviceId),
        start: start.toISOString(),
        end: new Date(start.getTime() + 30 * MINUTE_MS).toISOString(),
        durationMinutes: 30,
        timezone: this.timezone,
      }));
  }

  private serviceName(serviceId: string): string {
    return this.services.find(({ id }) => id === serviceId)?.name ?? 'unknown';
  }

  private indexOf(appointmentId: string): number {
    const index = this.appointments.findIndex((item) => item.appointmentId === appointmentId);

    if (index < 0) {
      throw new AppError('bad_request', 'Only confirmed appointments can be changed');
    }

    return index;
  }
}

/** New York is on daylight time (UTC-4) for every date used in these tests. */
function newYork(localTime: string): Date {
  return new Date(`${localTime}:00.000-04:00`);
}

function toNewYork(date: Date): string {
  return new Date(date.getTime() - 4 * 60 * MINUTE_MS).toISOString().slice(0, 16);
}

function isOpen(start: Date): boolean {
  const local = new Date(start.getTime() - 4 * 60 * MINUTE_MS);
  const hour = local.getUTCHours() + local.getUTCMinutes() / 60;

  return local.getUTCDay() >= 1 && local.getUTCDay() <= 5 && hour >= 9 && hour <= 18.5;
}
