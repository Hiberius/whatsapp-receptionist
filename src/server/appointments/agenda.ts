import { z } from 'zod';

import { AppError } from '@/lib/errors/app-error';
import { dayKey } from '@/lib/i18n/format';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const DAY_MS = 24 * 60 * 60 * 1000;
const FETCH_LIMIT = 300;

const appointmentRowSchema = z.object({
  id: z.string(),
  customer_name: z.string().nullable(),
  customer_identifier: z.string(),
  scheduled_at: z.string(),
  duration_minutes: z.number().nullable(),
  service_type: z.string().nullable(),
  status: z.enum(['confirmed', 'cancelled', 'completed', 'no_show']),
  booking_source: z.enum(['manual', 'whatsapp_ai', 'dashboard', 'api']),
});

export interface AgendaAppointment {
  readonly id: string;
  readonly customerName: string | null;
  readonly customerIdentifier: string;
  readonly scheduledAt: string;
  readonly durationMinutes: number | null;
  readonly serviceName: string | null;
  readonly status: 'confirmed' | 'cancelled' | 'completed' | 'no_show';
  readonly bookingSource: 'manual' | 'whatsapp_ai' | 'dashboard' | 'api';
}

export interface AgendaDay {
  /** `YYYY-MM-DD` in the timezone of the business. */
  readonly key: string;
  readonly appointments: readonly AgendaAppointment[];
}

/** Days with at least one appointment, from today on. */
export async function readAgenda(input: {
  readonly tenantId: string;
  readonly timezone: string;
  readonly days: number;
  /** Only the appointments of this customer. */
  readonly customerIdentifier?: string;
  readonly now?: Date;
}): Promise<readonly AgendaDay[]> {
  const now = input.now ?? new Date();
  const query = createSupabaseAdminClient()
    .from('appointments')
    .select(
      'id, customer_name, customer_identifier, scheduled_at, duration_minutes, service_type, status, booking_source',
    )
    .eq('tenant_id', input.tenantId)
    // A wider window than needed: the exact days depend on the timezone.
    .gte('scheduled_at', new Date(now.getTime() - 2 * DAY_MS).toISOString())
    .lte('scheduled_at', new Date(now.getTime() + (input.days + 2) * DAY_MS).toISOString())
    .order('scheduled_at', { ascending: true })
    .limit(FETCH_LIMIT);
  const { data, error } = await (input.customerIdentifier === undefined
    ? query
    : query.eq('customer_identifier', input.customerIdentifier));

  if (error) {
    throw new AppError('upstream_error', 'Failed to read appointments', {
      cause: error,
      expose: false,
    });
  }

  return groupByDay(
    z.array(appointmentRowSchema).parse(data).map(fromRow),
    input.timezone,
    now,
    input.days,
  );
}

export function groupByDay(
  appointments: readonly AgendaAppointment[],
  timezone: string,
  now: Date,
  days: number,
): readonly AgendaDay[] {
  const today = dayKey(now, timezone);
  const lastDay = addDays(today, days - 1);
  const byDay = new Map<string, readonly AgendaAppointment[]>();

  for (const appointment of appointments) {
    const key = dayKey(appointment.scheduledAt, timezone);

    if (key >= today && key <= lastDay) {
      byDay.set(key, [...(byDay.get(key) ?? []), appointment]);
    }
  }

  return [...byDay.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, items]) => ({ key, appointments: items }));
}

/** Moves a `YYYY-MM-DD` key, free of daylight saving surprises. */
export function addDays(key: string, days: number): string {
  return new Date(Date.parse(`${key}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function fromRow(row: z.infer<typeof appointmentRowSchema>): AgendaAppointment {
  return {
    id: row.id,
    customerName: row.customer_name?.trim() || null,
    customerIdentifier: row.customer_identifier,
    scheduledAt: row.scheduled_at,
    durationMinutes: row.duration_minutes,
    serviceName: row.service_type?.trim() || null,
    status: row.status,
    bookingSource: row.booking_source,
  };
}
