import type { SupportedLanguage } from '@/lib/i18n/language';
import type { ConversationBookingState } from '@/server/ai/booking-flow/state';
import type { IntentCategory } from '@/server/ai/intent-router';

export type BookingBridgeInput = {
  tenantId: string;
  conversationId: string;
  /** The saved message (a uuid). When it is handled twice, the second time changes nothing. */
  messageId: string;
  customerIdentifier: string;
  customerName: string | null;
  text: string;
  occurredAt: Date;
  intent?: IntentCategory;
  /** Tenant locale: decides the language when the text gives no clue, and how dates are printed. */
  locale?: string;
};

export type BookingBridgeReply = {
  handled: boolean;
  replyText: string | null;
  language: SupportedLanguage;
  /** Set when the reply tells the customer that a person will take over. */
  handoffReason?: string;
  metadata: Record<string, unknown>;
};

/** A message that changed the conversation, and what we answered. */
export type AnsweredMessage = { messageId: string; reply: BookingBridgeReply };

export type BookingServiceOption = {
  id: string;
  name: string;
  durationMinutes: number;
  priceCents: number | null;
};

export type CustomerAppointmentForBridge = {
  appointmentId: string;
  serviceId: string | null;
  serviceName: string | null;
  customerName: string | null;
  scheduledAt: Date;
  durationMinutes: number;
};

export type BookingBridgeRepository = {
  getTenantTimezone(tenantId: string): Promise<string>;
  listActiveServices(tenantId: string): Promise<BookingServiceOption[]>;
  getConversationBookingState(input: {
    tenantId: string;
    conversationId: string;
  }): Promise<ConversationBookingState | null>;
  /** What we answered to this very message, if it has been handled before. */
  getEarlierReply(input: {
    tenantId: string;
    conversationId: string;
    messageId: string;
  }): Promise<BookingBridgeReply | null>;
  /** Writes the state (`null` clears it) and the answer in one go. */
  saveConversationBookingState(input: {
    tenantId: string;
    conversationId: string;
    state: ConversationBookingState | null;
    answered: AnsweredMessage;
  }): Promise<void>;
  listCustomerAppointments(input: {
    tenantId: string;
    customerIdentifier: string;
    from: Date;
    to: Date;
    limit: number;
  }): Promise<CustomerAppointmentForBridge[]>;
};
