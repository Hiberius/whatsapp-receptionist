import { normalizeText, type SupportedLanguage } from '@/lib/i18n/language';
import {
  hasTimingPreference,
  type BookingRequestExtractor,
  type StructuredBookingRequest,
} from '@/server/ai/booking-extractor';

export type RescheduleRequest = {
  /** Describes the appointment to move. */
  lookup: StructuredBookingRequest;
  /** Describes the new time, or `null` when the customer has not said it yet. */
  target: StructuredBookingRequest | null;
};

type RescheduleLanguage = {
  /** Cuts "move my Friday appointment | to Monday at 3pm" in two. */
  split(text: string): { source: string; target: string } | null;
  /** True for "move my Friday appointment": the day belongs to the old time. */
  describesOldTime(text: string): boolean;
  /** Turns a bare "5" after "to" into something that reads as a time. */
  timePrefix: string;
};

const englishDay =
  '(?:today|tomorrow|(?:this |next |the )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|weekend)|january|february|march|april|may|june|july|august|september|october|november|december|(?:the )?\\d{1,2}(?:st|nd|rd|th)|\\d{1,2}[/.-]\\d{1,2})';
const englishTime =
  '(?:(?:the |early |late |some ?time |around |about )*(?:morning|afternoon|evening|noon|\\d{1,2}(?::\\d{2})?\\s?(?:am|pm)?))';
const englishNoun = '(?:appointment|appt|booking|reservation|visit|session|class|lesson|slot|one)';

const italianDay =
  '(?:oggi|domani|dopodomani|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica)';
const italianNoun = '(?:quello|quella|appuntamento|prenotazione|visita|seduta|lezione)';

const rescheduleLanguages: Record<SupportedLanguage, RescheduleLanguage> = {
  en: {
    split: (text) =>
      // A day after "to" wins over a time: "to Monday from 3 to 5" is one target.
      cut(text, new RegExp(`^(.*)\\b(?:to|for|until|till)\\s+(${englishDay}\\b.*)$`)) ??
      cut(text, new RegExp(`^(.*)\\b(?:to|for|until|till)\\s+(${englishTime}\\b.*)$`)),
    describesOldTime: (text) =>
      !/\binstead\b/.test(text) &&
      new RegExp(
        `\\b(?:my|the)\\s+(?:${englishDay}|${englishTime})(?:'s)?\\s+(?:\\w+\\s+)?${englishNoun}\\b|\\b${englishNoun}\\s+(?:on|at|of|from|i have)\\b`,
      ).test(text),
    timePrefix: 'at',
  },
  it: {
    split: (text) =>
      cut(
        text,
        new RegExp(
          `^.*\\b${italianNoun}\\s+(?:di|del|della)\\s+(${italianDay}\\b.*?)\\s+(?:a|ad|al|alla|alle|per)\\s+(.+)$`,
        ),
      ) ??
      cut(
        text,
        new RegExp(
          `^(.*\\b${italianNoun}\\s+(?:di|del|della|delle)\\s+.*?)\\s+(?:a|ad|al|alla|alle|per)\\s+((?:${italianDay}|mattina|pomeriggio|sera|le\\s+\\d|ore\\s+\\d|\\d).*)$`,
        ),
      ),
    describesOldTime: (text) =>
      new RegExp(`\\b${italianNoun}\\s+(?:di|del|della|delle|alle|ore)\\b`).test(text),
    timePrefix: 'alle',
  },
};

/**
 * Separates the time a customer has from the time they want. Mixing them up
 * moves the wrong appointment, so every date is read from its own half.
 */
export async function readRescheduleRequest(input: {
  text: string;
  language: SupportedLanguage;
  /** When the customer would like to come. */
  request: StructuredBookingRequest;
  /** Every day and time in the message, also the ones that no longer suit. */
  mentioned: StructuredBookingRequest;
  extract: (
    text: string,
    options?: { includeRefused: boolean },
  ) => ReturnType<BookingRequestExtractor['extract']>;
}): Promise<RescheduleRequest> {
  const { request } = input;
  const text = normalizeText(input.text);
  const rules = rescheduleLanguages[input.language];
  const parts = rules.split(text);

  if (parts) {
    const [source, target] = await Promise.all([
      input.extract(parts.source, { includeRefused: true }),
      input.extract(
        /^\d{1,2}(?::\d{2})?$/.test(parts.target)
          ? `${rules.timePrefix} ${parts.target}`
          : parts.target,
      ),
    ]);
    const customer = {
      serviceQuery: request.serviceQuery,
      customerName: request.customerName,
      customerPhone: request.customerPhone,
    };

    return {
      lookup: { ...source, ...customer },
      target: hasTimingPreference(target) ? { ...target, ...customer } : null,
    };
  }

  if (!hasTimingPreference(request) || rules.describesOldTime(text)) {
    return { lookup: input.mentioned, target: null };
  }

  return { lookup: withoutTiming(request), target: request };
}

function cut(text: string, pattern: RegExp): { source: string; target: string } | null {
  const match = text.match(pattern);
  const source = match?.[1]?.trim();
  const target = match?.[2]?.trim();

  return source && target ? { source, target } : null;
}

function withoutTiming(request: StructuredBookingRequest): StructuredBookingRequest {
  return {
    ...request,
    datePreference: null,
    timePreference: { dayPart: 'any', startHour: null, endHour: null },
  };
}
