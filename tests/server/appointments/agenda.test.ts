import { describe, expect, it } from 'vitest';

import { addDays, groupByDay, type AgendaAppointment } from '@/server/appointments/agenda';

const now = new Date('2026-12-24T03:00:00.000Z');

describe('groupByDay', () => {
  it('starts from today in the timezone of the business, not of the server', () => {
    const days = groupByDay(
      [
        appointment('yesterday', '2026-12-22T20:00:00.000Z'),
        appointment('tonight', '2026-12-24T03:30:00.000Z'),
        appointment('tomorrow', '2026-12-24T15:00:00.000Z'),
        appointment('too far', '2026-12-26T15:00:00.000Z'),
      ],
      'America/New_York',
      now,
      2,
    );

    expect(days.map((day) => [day.key, day.appointments.map((item) => item.id)])).toEqual([
      ['2026-12-23', ['tonight']],
      ['2026-12-24', ['tomorrow']],
    ]);
  });

  it('leaves out days without appointments', () => {
    expect(groupByDay([], 'UTC', now, 14)).toEqual([]);
  });
});

describe('addDays', () => {
  it('crosses the change to daylight saving time', () => {
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
  });
});

function appointment(id: string, scheduledAt: string): AgendaAppointment {
  return {
    id,
    customerName: 'Anna Reed',
    customerIdentifier: '12025550146',
    scheduledAt,
    durationMinutes: 30,
    serviceName: 'Check-up',
    status: 'confirmed',
    bookingSource: 'whatsapp_ai',
  };
}
