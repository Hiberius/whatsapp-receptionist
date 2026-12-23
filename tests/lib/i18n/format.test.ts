import { describe, expect, it } from 'vitest';

import {
  createDisplayFormatter,
  dayKey,
  displayLocale,
  formatPhoneNumber,
  NO_DATE,
} from '@/lib/i18n/format';

// Intl separates "2:30" from "PM" with a narrow no-break space.
const plain = (text: string): string => text.replace(/[\u202f\u00a0]/g, ' ');
const moment = '2026-12-28T19:30:00.000Z';

describe('createDisplayFormatter', () => {
  it('writes American dates and a 12-hour clock for an American business', () => {
    const format = createDisplayFormatter({ locale: 'en-US', timezone: 'America/New_York' });

    expect(format.day(moment)).toBe('Monday, December 28');
    expect(plain(format.time(moment))).toBe('2:30 PM');
  });

  it('keeps the dashboard in English but the habits local for an Italian business', () => {
    const format = createDisplayFormatter({ locale: 'it-IT', timezone: 'Europe/Rome' });

    expect(displayLocale('it-IT')).toBe('en-GB');
    expect(format.day(moment)).toBe('Monday 28 December');
    expect(format.time(moment)).toBe('20:30');
  });

  it('prints prices in the currency of the business, without empty decimals', () => {
    const format = createDisplayFormatter({ locale: 'en-US', currency: 'USD' });

    expect(format.price(9000)).toBe('$90');
    expect(format.price(9050)).toBe('$90.50');
    expect(format.price(null)).toBeNull();
  });

  it('says how long ago something happened', () => {
    const now = Date.parse('2026-12-23T12:00:00.000Z');
    const format = createDisplayFormatter({ locale: 'en-US', timezone: 'UTC' });

    expect(format.ago('2026-12-23T11:59:30.000Z', now)).toBe('just now');
    expect(format.ago('2026-12-23T11:15:00.000Z', now)).toBe('45 min ago');
    expect(format.ago('2026-12-23T03:00:00.000Z', now)).toBe('9 h ago');
    expect(format.ago('2026-12-22T09:00:00.000Z', now)).toBe('yesterday');
    expect(format.ago('2026-12-01T09:00:00.000Z', now)).toBe('Dec 1');
  });

  it('falls back instead of throwing on broken settings or dates', () => {
    const format = createDisplayFormatter({ locale: 'en-', timezone: 'Mars/Base', currency: '?' });

    expect(format.timezone).toBe('UTC');
    expect(format.currency).toBe('EUR');
    expect(format.date('not a date')).toBe(NO_DATE);
    expect(format.date(null)).toBe(NO_DATE);
  });
});

describe('dayKey', () => {
  it('uses the day of the business, not the day of the server', () => {
    expect(dayKey('2026-12-24T02:00:00.000Z', 'America/New_York')).toBe('2026-12-23');
  });
});

describe('formatPhoneNumber', () => {
  it.each([
    ['12025550146', '+1 202 555 0146'],
    ['+39 328 1234567', '+39 328 123 4567'],
    ['34612345678', '+34 612 345 678'],
    ['35699123456', '+356 991 23456'],
    ['visitor-42', 'visitor-42'],
  ])('%s becomes %s', (input, expected) => {
    expect(formatPhoneNumber(input)).toBe(expected);
  });
});
