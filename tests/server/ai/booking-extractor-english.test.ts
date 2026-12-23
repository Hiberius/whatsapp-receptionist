import { describe, expect, it } from 'vitest';

import {
  RuleBasedBookingRequestExtractor,
  type StructuredBookingRequest,
} from '@/server/ai/booking-extractor';

// Monday 27 April 2026, 09:00 in Rome, 08:00 in London.
const now = new Date('2026-04-27T07:00:00.000Z');
const extractor = new RuleBasedBookingRequestExtractor();

async function read(text: string, locale = 'en-US'): Promise<StructuredBookingRequest> {
  return extractor.extract({ text, now, timezone: 'UTC', locale });
}

function day(result: StructuredBookingRequest): string | null {
  return result.datePreference?.from.toISOString().slice(0, 10) ?? null;
}

describe('English booking requests', () => {
  it('reads the sentence the README opens with', async () => {
    const result = await read('Hi, can I book a cleaning tomorrow at 3pm?');

    expect(result).toMatchObject({
      serviceQuery: 'cleaning',
      timePreference: { dayPart: 'exact_hour', startHour: 15, endHour: 16 },
      datePreference: { label: 'tomorrow' },
      customerName: null,
    });
    expect(result.datePreference?.from.toISOString()).toBe('2026-04-28T15:00:00.000Z');
  });

  it.each([
    ['at 3pm', 15],
    ['at 3 p.m.', 15],
    ['3 PM works for me', 15],
    ['at 9am', 9],
    ['at 12am', 0],
    ['at 12pm', 12],
    ['at 15:30', 15.5],
    ['3:30pm please', 15.5],
    ['at 3.45 pm', 15.75],
    ['at 4', 16],
    ['at 10', 10],
    ["at 5 o'clock", 17],
    ['at half past 3', 15.5],
    ['at quarter to 4', 15.75],
    ['at quarter past 11', 11.25],
    ['at noon', 12],
    ['around three', 15],
    ['at 8 in the evening', 20],
    ['at 9 in the morning', 9],
  ])('reads the time in "%s"', async (text, startHour) => {
    const result = await read(text);

    expect(result.timePreference).toMatchObject({ dayPart: 'exact_hour', startHour });
  });

  it.each([
    ['after 5', 'after_hour', 17, 21],
    ['any time after 5:30pm', 'after_hour', 17.5, 21],
    ['before 11am', 'before_hour', 8, 11],
    ['by noon', 'before_hour', 8, 12],
    ['between 2 and 4', 'between_hours', 14, 16],
    ['between 10 and 12', 'between_hours', 10, 12],
    ['between 2 and 4pm', 'between_hours', 14, 16],
    ['from 9am to 11am', 'between_hours', 9, 11],
    ['in the morning', 'morning', 8, 13],
    ['some time in the afternoon', 'afternoon', 13, 18],
    ['tonight', 'evening', 18, 21],
  ])('reads the range in "%s"', async (text, dayPart, startHour, endHour) => {
    const result = await read(text);

    expect(result.timePreference).toEqual({ dayPart, startHour, endHour });
  });

  it.each([
    ['today', '2026-04-27'],
    ['tomorrow', '2026-04-28'],
    ['the day after tomorrow', '2026-04-29'],
    ['on Friday', '2026-05-01'],
    ['this friday', '2026-05-01'],
    ['next Friday', '2026-05-08'],
    ['on Thurs', '2026-04-30'],
    ['Monday', '2026-05-04'],
    ['in 3 days', '2026-04-30'],
    ['in two weeks', '2026-05-11'],
    ['a week from now', '2026-05-04'],
    ['next week', '2026-05-04'],
    ['May 15', '2026-05-15'],
    ['May 15th, 2027', '2027-05-15'],
    ['15 May', '2026-05-15'],
    ['the 15th of May', '2026-05-15'],
    ['Jan 10', '2027-01-10'],
    ['2026-06-03', '2026-06-03'],
    ['on the 30th', '2026-04-30'],
    ['on the 3rd', '2026-05-03'],
  ])('reads the day in "%s"', async (text, expected) => {
    expect(day(await read(text))).toBe(expected);
  });

  it('reads 5/4 the way the tenant writes dates', async () => {
    expect(day(await read('can I come on 5/6', 'en-US'))).toBe('2026-05-06');
    expect(day(await read('can I come on 5/6', 'en-GB'))).toBe('2026-06-05');
    // A studio in Italy with an English-speaking customer still writes day first.
    expect(day(await read('can I come on 5/6', 'it-IT'))).toBe('2026-06-05');
    // Only one reading is possible, so the locale does not matter.
    expect(day(await read('can I come on 25/6', 'en-US'))).toBe('2026-06-25');
  });

  it('admits an impossible date instead of guessing one', async () => {
    const result = await read('can I book for February 31?');

    expect(result.datePreference).toBeNull();
    expect(result.signals).toContain('date_invalid');
  });

  it.each([
    ['How are you doing?'],
    ['I may need some help with my booking'],
    ['It takes 2 weeks to heal, right?'],
    ['I sat in the waiting room for a while'],
    ['Do you accept cards?'],
  ])('finds no date and no time in "%s"', async (text) => {
    const result = await read(text);

    expect(result.datePreference).toBeNull();
    expect(result.timePreference.dayPart).toBe('any');
  });

  it.each([
    ['My name is Anna Smith', 'Anna Smith'],
    ['my name is anna smith', 'anna smith'],
    ["Hi, I'm Tom and I need a haircut", 'Tom'],
    ['A cleaning for Maria Rossi tomorrow', 'Maria Rossi'],
    ["Can you move Laura's appointment?", 'Laura'],
    ["I'm looking for a massage", null],
    ['Something for Monday', null],
    ['Book me in for Pilates', null],
  ])('reads the name in "%s"', async (text, expected) => {
    expect((await read(text)).customerName).toBe(expected);
  });

  it.each([
    ['call me on +44 7700 900123', '+447700900123'],
    ['my number is (415) 555-0132', '4155550132'],
    ['il mio numero è +39 333 123 4567', '3331234567'],
    ['see you on 2026-06-03 at 10:30', null],
  ])('reads the phone number in "%s"', async (text, expected) => {
    expect((await read(text)).customerPhone).toBe(expected);
  });

  it.each([
    ['I need to book a deep tissue scrub on Friday', 'deep tissue scrub'],
    ['Can I schedule an appointment tomorrow?', null],
    ['book me in for a haircut', 'haircut'],
    ['Do you have a pilates class tonight?', 'pilates'],
  ])('reads the service in "%s"', async (text, expected) => {
    expect((await read(text)).serviceQuery).toBe(expected);
  });

  it('falls back to the tenant locale when the text has no language', async () => {
    expect(day(await read('15/05', 'it-IT'))).toBe('2026-05-15');
    expect(day(await read('05/15', 'en-US'))).toBe('2026-05-15');
  });

  it('answers in the customer timezone of the studio', async () => {
    const result = await extractor.extract({
      text: 'tomorrow at 3pm',
      now,
      timezone: 'America/New_York',
      locale: 'en-US',
    });

    expect(result.datePreference?.from.toISOString()).toBe('2026-04-28T19:00:00.000Z');
  });
});
