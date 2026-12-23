import { AppError } from '@/lib/errors/app-error';
import { DEFAULT_TIMEZONE } from '@/lib/i18n/language';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { parseAnsweredMessages, withAnswer } from '@/server/ai/booking-flow/memory';
import {
  parseConversationBookingState,
  type ConversationBookingState,
} from '@/server/ai/booking-flow/state';
import type {
  AnsweredMessage,
  BookingBridgeReply,
  BookingBridgeRepository,
  BookingServiceOption,
  CustomerAppointmentForBridge,
} from '@/server/ai/booking-flow/types';

const BOOKING_STATE_KEY = 'bookingState';
const ANSWERED_KEY = 'bookingAnswers';
const MAX_APPOINTMENTS = 10;

type ConversationKey = { tenantId: string; conversationId: string };

type ServiceRow = {
  id: string;
  name: string;
  duration_minutes: number;
  price_cents: number | null;
};

type AppointmentRow = {
  id: string;
  service_id: string | null;
  service_type: string | null;
  customer_name: string | null;
  scheduled_at: string;
  duration_minutes: number;
};

export class SupabaseBookingBridgeRepository implements BookingBridgeRepository {
  private readonly supabase = createSupabaseAdminClient();

  async getTenantTimezone(tenantId: string): Promise<string> {
    const { data, error } = await this.supabase
      .from('tenants')
      .select('timezone')
      .eq('id', tenantId)
      .maybeSingle();

    if (error) {
      throw toRepositoryError('Failed to read tenant timezone', error);
    }

    return (data?.timezone as string | undefined) || DEFAULT_TIMEZONE;
  }

  async listActiveServices(tenantId: string): Promise<BookingServiceOption[]> {
    const { data, error } = await this.supabase
      .from('services')
      .select('id, name, duration_minutes, price_cents')
      .eq('tenant_id', tenantId)
      .eq('active', true)
      .order('name', { ascending: true });

    if (error) {
      throw toRepositoryError('Failed to read booking services', error);
    }

    return ((data ?? []) as ServiceRow[]).map((row) => ({
      id: row.id,
      name: row.name,
      durationMinutes: row.duration_minutes,
      priceCents: row.price_cents,
    }));
  }

  async listCustomerAppointments(input: {
    tenantId: string;
    customerIdentifier: string;
    from: Date;
    to: Date;
    limit: number;
  }): Promise<CustomerAppointmentForBridge[]> {
    const { data, error } = await this.supabase
      .from('appointments')
      .select('id, service_id, service_type, customer_name, scheduled_at, duration_minutes')
      .eq('tenant_id', input.tenantId)
      .eq('customer_identifier', input.customerIdentifier)
      .eq('status', 'confirmed')
      .gte('scheduled_at', input.from.toISOString())
      .lte('scheduled_at', input.to.toISOString())
      .order('scheduled_at', { ascending: true })
      .limit(Math.max(1, Math.min(input.limit, MAX_APPOINTMENTS)));

    if (error) {
      throw toRepositoryError('Failed to read customer appointments', error);
    }

    return ((data ?? []) as AppointmentRow[]).map((row) => ({
      appointmentId: row.id,
      serviceId: row.service_id,
      serviceName: row.service_type,
      customerName: row.customer_name,
      scheduledAt: new Date(row.scheduled_at),
      durationMinutes: row.duration_minutes,
    }));
  }

  async getConversationBookingState(
    input: ConversationKey,
  ): Promise<ConversationBookingState | null> {
    const metadata = await this.readMetadata(input);

    return parseConversationBookingState(metadata[BOOKING_STATE_KEY]);
  }

  async getEarlierReply(
    input: ConversationKey & { messageId: string },
  ): Promise<BookingBridgeReply | null> {
    const metadata = await this.readMetadata(input);
    const answers = parseAnsweredMessages(metadata[ANSWERED_KEY]);

    return answers.find(({ messageId }) => messageId === input.messageId)?.reply ?? null;
  }

  async saveConversationBookingState(
    input: ConversationKey & {
      state: ConversationBookingState | null;
      answered: AnsweredMessage;
    },
  ): Promise<void> {
    const { [BOOKING_STATE_KEY]: _previous, ...metadata } = await this.readMetadata(input);
    const answers = parseAnsweredMessages(metadata[ANSWERED_KEY]);

    await this.writeMetadata(input, {
      ...metadata,
      ...(input.state ? { [BOOKING_STATE_KEY]: input.state } : {}),
      [ANSWERED_KEY]: withAnswer(answers, input.answered),
    });
  }

  private async readMetadata(input: ConversationKey): Promise<Record<string, unknown>> {
    const { data, error } = await this.supabase
      .from('conversations')
      .select('metadata')
      .eq('tenant_id', input.tenantId)
      .eq('id', input.conversationId)
      .maybeSingle();

    if (error) {
      throw toRepositoryError('Failed to read conversation booking state', error);
    }

    return toPlainRecord((data as { metadata: unknown } | null)?.metadata);
  }

  private async writeMetadata(
    input: ConversationKey,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    const { error } = await this.supabase
      .from('conversations')
      .update({ metadata, updated_at: new Date().toISOString() })
      .eq('tenant_id', input.tenantId)
      .eq('id', input.conversationId);

    if (error) {
      throw toRepositoryError('Failed to write conversation booking state', error);
    }
  }
}

function toPlainRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function toRepositoryError(message: string, cause: unknown): AppError {
  return new AppError('upstream_error', message, { cause, expose: false });
}
