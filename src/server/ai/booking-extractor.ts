import {
  DEFAULT_TIMEZONE,
  detectLanguage,
  languageFromLocale,
  normalizeText,
  writesMonthFirst,
  type SupportedLanguage,
} from '@/lib/i18n/language';
import { bookingLanguages } from '@/server/ai/booking-language';
import { withoutRefusals } from '@/server/ai/booking-language/refusals';
import {
  addLocalDays,
  type LocalClock,
  type LocalDate,
} from '@/server/ai/booking-language/local-date';
import type { DateMention, DayPart, TimeMention } from '@/server/ai/booking-language/types';
import { zonedLocalTimeToUtc, zonedParts } from '@/server/ai/booking-language/zoned-time';

export type BookingDayPart =
  | 'any'
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'after_hour'
  | 'before_hour'
  | 'between_hours'
  | 'exact_hour';

export type BookingUrgency = 'normal' | 'urgent';

export type BookingTimePreference = {
  dayPart: BookingDayPart;
  startHour: number | null;
  endHour: number | null;
};

export type BookingDatePreference = {
  from: Date;
  to: Date;
  label: string;
};

export type StructuredBookingRequest = {
  serviceQuery: string | null;
  datePreference: BookingDatePreference | null;
  timePreference: BookingTimePreference;
  urgency: BookingUrgency;
  customerName: string | null;
  customerPhone: string | null;
  confidence: number;
  signals: string[];
};

export type BookingExtractionInput = {
  text: string;
  now: Date;
  timezone?: string;
  /** Language of the conversation so far: used when the text itself does not reveal one. */
  language?: SupportedLanguage;
  /** Tenant locale: the last resort for the language, and how to read 5/4. */
  locale?: string;
  /**
   * `true` also reads the times the customer refuses. "I can't make Friday,
   * cancel it" describes the appointment they have, not the one they want.
   */
  includeRefused?: boolean;
};

export interface BookingRequestExtractor {
  extract(input: BookingExtractionInput): Promise<StructuredBookingRequest>;
}

const anyTime: BookingTimePreference = { dayPart: 'any', startHour: null, endHour: null };

const dayPartHours: Record<DayPart, { startHour: number; endHour: number }> = {
  morning: { startHour: 8, endHour: 13 },
  afternoon: { startHour: 13, endHour: 18 },
  evening: { startHour: 18, endHour: 21 },
};

/**
 * Reads service, day, time and name from a message without calling a model, so
 * bookings keep working when the LLM is down or not configured.
 */
export class RuleBasedBookingRequestExtractor implements BookingRequestExtractor {
  async extract(input: BookingExtractionInput): Promise<StructuredBookingRequest> {
    const timezone = input.timezone || DEFAULT_TIMEZONE;
    const normalized = normalizeText(input.text);
    const language: SupportedLanguage =
      detectLanguage(input.text) ?? input.language ?? languageFromLocale(input.locale);
    const pack = bookingLanguages[language];

    const timing = input.includeRefused ? normalized : withoutRefusals(input.text, language);
    const dayPart = pack.readDayPart(timing);
    const timeMention = pack.readTime(timing, dayPart);
    const timePreference = toTimePreference(timeMention, dayPart);
    const { year, month, day } = zonedParts(input.now, timezone);
    const dateMention = pack.readDate(timing, {
      today: { year, month, day },
      monthFirst: writesMonthFirst(input.locale),
    });
    const datePreference = toDatePreference(dateMention, timePreference, timezone);
    const service = pack.readService(normalized);
    const customerPhone = readPhone(input.text);
    const customerName = pack.readCustomerName(input.text);
    const urgency = pack.isUrgent(timing) ? 'urgent' : 'normal';
    const signals = [
      ...timeSignals(timeMention, dayPart),
      ...(dateMention ? [dateMention.signal] : []),
      ...(service ? [service.signal] : []),
      ...(customerPhone ? ['customer_phone'] : []),
      ...(customerName ? ['customer_name'] : []),
      ...(urgency === 'urgent' ? ['urgency'] : []),
    ];
    const serviceQuery = service?.query ?? null;

    return {
      serviceQuery,
      datePreference,
      timePreference,
      urgency,
      customerName,
      customerPhone,
      confidence: confidenceForExtraction({
        serviceQuery,
        datePreference,
        timePreference,
        signals,
      }),
      signals,
    };
  }
}

export function filterSlotsByBookingRequest<T extends { start: string; timezone: string }>(
  slots: T[],
  request: StructuredBookingRequest,
): T[] {
  return slots.filter((slot) =>
    startsWithinTimePreference(slot.start, slot.timezone, request.timePreference),
  );
}

/** True when the local wall-clock time of `isoStart` falls inside the preference. */
export function startsWithinTimePreference(
  isoStart: string,
  timezone: string,
  preference: BookingTimePreference,
): boolean {
  if (preference.dayPart === 'any') {
    return true;
  }

  const parts = zonedParts(new Date(isoStart), timezone || DEFAULT_TIMEZONE);
  const localHour = parts.hour + parts.minute / 60;

  return localHour >= (preference.startHour ?? 0) && localHour < (preference.endHour ?? 24);
}

/**
 * Updates a request with what the customer just added. A new day replaces the
 * whole preference; a new time ("after 5pm") keeps the day already agreed.
 */
export function mergeBookingRequests(
  previous: StructuredBookingRequest | null,
  next: StructuredBookingRequest,
  timezone: string,
): StructuredBookingRequest {
  if (!previous) {
    return next;
  }

  const merged = {
    ...next,
    serviceQuery: next.serviceQuery ?? previous.serviceQuery,
    customerName: next.customerName ?? previous.customerName,
    customerPhone: next.customerPhone ?? previous.customerPhone,
  };

  if (next.datePreference) {
    return merged;
  }

  if (next.timePreference.dayPart === 'any') {
    return {
      ...merged,
      datePreference: previous.datePreference,
      timePreference: previous.timePreference,
    };
  }

  return {
    ...merged,
    datePreference:
      previous.datePreference &&
      withTimeOfDay(previous.datePreference, next.timePreference, timezone),
  };
}

export function hasTimingPreference(request: StructuredBookingRequest): boolean {
  return request.datePreference !== null || request.timePreference.dayPart !== 'any';
}

function withTimeOfDay(
  date: BookingDatePreference,
  timePreference: BookingTimePreference,
  timezone: string,
): BookingDatePreference {
  const spansSeveralDays = date.to.getTime() - date.from.getTime() > 25 * 60 * 60_000;

  if (spansSeveralDays) {
    return date;
  }

  const { year, month, day } = zonedParts(date.from, timezone);

  return dateWindow({ year, month, day }, date.label, timePreference, timezone);
}

function toTimePreference(
  mention: TimeMention | null,
  dayPart: DayPart | null,
): BookingTimePreference {
  if (!mention) {
    return dayPart ? { dayPart, ...dayPartHours[dayPart] } : anyTime;
  }

  const hour = decimalHour(mention.clock);

  switch (mention.relation) {
    case 'after':
      return { dayPart: 'after_hour', startHour: hour, endHour: Math.max(hour + 1, 21) };
    case 'before':
      return { dayPart: 'before_hour', startHour: hour > 8 ? 8 : 0, endHour: hour };
    case 'between':
      return {
        dayPart: 'between_hours',
        startHour: hour,
        endHour: decimalHour(mention.until),
      };
    case 'exact':
      return { dayPart: 'exact_hour', startHour: hour, endHour: Math.min(hour + 1, 24) };
  }
}

function timeSignals(mention: TimeMention | null, dayPart: DayPart | null): string[] {
  if (!mention) {
    return dayPart ? [`time_${dayPart}`] : [];
  }

  const signal = mention.relation === 'between' ? 'time_between' : `time_${mention.relation}_hour`;

  return dayPart ? [signal, `time_daypart_${dayPart}`] : [signal];
}

function toDatePreference(
  mention: DateMention | null,
  timePreference: BookingTimePreference,
  timezone: string,
): BookingDatePreference | null {
  if (!mention || mention.kind === 'invalid') {
    return null;
  }

  if (mention.kind === 'week') {
    return {
      from: zonedLocalTimeToUtc(mention.start, { hour: 0, minute: 0 }, timezone),
      to: zonedLocalTimeToUtc(addLocalDays(mention.start, 7), { hour: 0, minute: 0 }, timezone),
      label: mention.label,
    };
  }

  return dateWindow(mention.date, mention.label, timePreference, timezone);
}

function dateWindow(
  localDate: LocalDate,
  label: string,
  timePreference: BookingTimePreference,
  timezone: string,
): BookingDatePreference {
  const endHour = timePreference.endHour ?? 24;
  const rollsOverMidnight = endHour >= 24;

  return {
    from: zonedLocalTimeToUtc(
      localDate,
      clockFromDecimalHour(timePreference.startHour ?? 0),
      timezone,
    ),
    to: zonedLocalTimeToUtc(
      rollsOverMidnight ? addLocalDays(localDate, 1) : localDate,
      clockFromDecimalHour(rollsOverMidnight ? 0 : endHour),
      timezone,
    ),
    label,
  };
}

function decimalHour(clock: LocalClock): number {
  return clock.hour + clock.minute / 60;
}

function clockFromDecimalHour(value: number): LocalClock {
  const safe = Number.isFinite(value) ? Math.max(0, Math.min(value, 24)) : 0;
  const totalMinutes = Math.round(safe * 60);

  return {
    hour: Math.floor(totalMinutes / 60),
    minute: totalMinutes % 60,
  };
}

/** Italian mobiles keep their national form; any other number needs its `+` prefix. */
function readPhone(text: string): string | null {
  const italianMobile = text.match(
    /(?<![\d+])(?:\+39\s*)?(3\d{2}[\s.-]?\d{3}[\s.-]?\d{3,4})(?!\d)/,
  );

  if (italianMobile?.[1]) {
    return italianMobile[1].replace(/\D/g, '');
  }

  const international = text.match(/\+\d[\d\s().-]{6,18}\d/);

  if (international) {
    return `+${international[0].replace(/\D/g, '')}`;
  }

  const northAmerican = text.match(/(?<!\d)\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/);

  return northAmerican ? northAmerican[0].replace(/\D/g, '') : null;
}

function confidenceForExtraction(input: {
  serviceQuery: string | null;
  datePreference: BookingDatePreference | null;
  timePreference: BookingTimePreference;
  signals: string[];
}): number {
  let confidence = 0.45;

  if (input.serviceQuery) {
    confidence += 0.18;
  }

  if (input.datePreference) {
    confidence += 0.18;
  }

  if (input.timePreference.dayPart !== 'any') {
    confidence += 0.12;
  }

  confidence += Math.min(0.12, input.signals.length * 0.02);

  return Math.round(Math.min(confidence, 0.94) * 100) / 100;
}
