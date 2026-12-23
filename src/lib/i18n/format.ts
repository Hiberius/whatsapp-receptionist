import { DEFAULT_CURRENCY, DEFAULT_LOCALE, DEFAULT_TIMEZONE } from './language';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Shown when a date cannot be read. */
export const NO_DATE = 'Unknown';

export interface DisplaySettings {
  /** Locale of the business, for example `en-US` or `it-IT`. */
  readonly locale?: string | null;
  readonly timezone?: string | null;
  readonly currency?: string | null;
}

export interface DisplayFormatter {
  readonly locale: string;
  readonly timezone: string;
  readonly currency: string;
  /** Wednesday, December 23 */
  day(value: Date | string): string;
  /** Wed, Dec 23 */
  shortDay(value: Date | string): string;
  /** December 23, 2026 */
  date(value: Date | string | null): string;
  /** 2:30 PM */
  time(value: Date | string): string;
  /** Dec 23, 2:30 PM */
  dateTime(value: Date | string): string;
  /** 5 min ago */
  ago(value: Date | string, now: number): string;
  number(value: number): string;
  /** $90, or `null` when the business gave no price. */
  price(cents: number | null): string | null;
}

/**
 * The dashboard is in English, whatever language customers write in. A business
 * outside the US still expects its own habits: day before month, 24-hour clock.
 */
export function displayLocale(locale: string | null | undefined): string {
  const requested = locale?.trim() || DEFAULT_LOCALE;

  return requested.toLowerCase().startsWith('en') && isValidLocale(requested) ? requested : 'en-GB';
}

export function createDisplayFormatter(settings: DisplaySettings = {}): DisplayFormatter {
  const locale = displayLocale(settings.locale);
  const timezone = isValidTimezone(settings.timezone) ? settings.timezone : DEFAULT_TIMEZONE;
  const currency = /^[A-Z]{3}$/.test(settings.currency ?? '')
    ? (settings.currency as string)
    : DEFAULT_CURRENCY;

  const print = (value: Date | string | null, options: Intl.DateTimeFormatOptions): string => {
    const date = value === null ? null : new Date(value);

    return date === null || Number.isNaN(date.getTime())
      ? NO_DATE
      : new Intl.DateTimeFormat(locale, { timeZone: timezone, ...options }).format(date);
  };

  return {
    locale,
    timezone,
    currency,
    day: (value) => print(value, { weekday: 'long', day: 'numeric', month: 'long' }),
    shortDay: (value) => print(value, { weekday: 'short', day: 'numeric', month: 'short' }),
    date: (value) => print(value, { day: 'numeric', month: 'long', year: 'numeric' }),
    time: (value) => print(value, { hour: 'numeric', minute: '2-digit' }),
    dateTime: (value) =>
      print(value, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }),
    ago: (value, now) => {
      const timestamp = new Date(value).getTime();
      const elapsed = now - timestamp;

      if (Number.isNaN(timestamp)) return NO_DATE;
      if (elapsed < MINUTE_MS) return 'just now';
      if (elapsed < HOUR_MS) return `${Math.floor(elapsed / MINUTE_MS)} min ago`;
      if (elapsed < DAY_MS) return `${Math.floor(elapsed / HOUR_MS)} h ago`;
      if (elapsed < 2 * DAY_MS) return 'yesterday';

      return print(value, { day: 'numeric', month: 'short' });
    },
    number: (value) => new Intl.NumberFormat(locale).format(value),
    price: (cents) =>
      cents === null
        ? null
        : new Intl.NumberFormat(locale, {
            style: 'currency',
            currency,
            minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
          }).format(cents / 100),
  };
}

/** `YYYY-MM-DD` in the timezone of the business: sorts as text. */
export function dayKey(value: Date | string, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(value));
}

const TWO_DIGIT_COUNTRY_CODES = new Set(
  `20 27 30 31 32 33 34 36 39 40 41 43 44 45 46 47 48 49 51 52 53 54 55 56 57 58 60 61 62 63 64 65 66
   81 82 84 86 90 91 92 93 94 95 98`.split(/\s+/),
);

/**
 * WhatsApp sends numbers as bare digits: `12025550146` becomes
 * `+1 202 555 0146`. Anything that is not a phone number comes back unchanged.
 */
export function formatPhoneNumber(value: string): string {
  const digits = value.replace(/^\+|[\s().-]/g, '');

  if (!/^\d{8,15}$/.test(digits)) {
    return value;
  }

  if (digits.startsWith('1') && digits.length === 11) {
    return `+1 ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }

  const codeLength =
    digits.startsWith('7') || digits.startsWith('1')
      ? 1
      : TWO_DIGIT_COUNTRY_CODES.has(digits.slice(0, 2))
        ? 2
        : 3;
  const local = digits.slice(codeLength);
  const groups = local.match(/\d{3}(?=\d{3,})|\d+/g) ?? [local];

  return `+${digits.slice(0, codeLength)} ${groups.join(' ')}`;
}

export function isValidTimezone(value: string | null | undefined): value is string {
  if (!value) {
    return false;
  }

  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function isValidLocale(value: string): boolean {
  try {
    return Intl.getCanonicalLocales(value).length === 1;
  } catch {
    return false;
  }
}
