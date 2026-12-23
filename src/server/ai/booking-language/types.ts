import type { SupportedLanguage } from '@/lib/i18n/language';
import type { LocalClock, LocalDate } from '@/server/ai/booking-language/local-date';

export type DayPart = 'morning' | 'afternoon' | 'evening';

export type TimeMention =
  | { relation: 'after' | 'before' | 'exact'; clock: LocalClock }
  | { relation: 'between'; clock: LocalClock; until: LocalClock };

export type DateMention =
  | { kind: 'day'; date: LocalDate; label: string; signal: string }
  | { kind: 'week'; start: LocalDate; label: string; signal: string }
  /** A date was written but does not exist ("February 31"). */
  | { kind: 'invalid'; signal: string };

export type DateReadingOptions = {
  today: LocalDate;
  /** `true` reads 5/4 as May 4, `false` as 5 April. */
  monthFirst: boolean;
};

/**
 * Everything the extractor needs to know about one language. All methods except
 * `readCustomerName` receive text already passed through `normalizeText`.
 */
export type BookingLanguagePack = {
  language: SupportedLanguage;
  readDayPart(text: string): DayPart | null;
  readTime(text: string, dayPart: DayPart | null): TimeMention | null;
  readDate(text: string, options: DateReadingOptions): DateMention | null;
  readService(text: string): { query: string; signal: string } | null;
  /** Receives the original text: capital letters are evidence of a name. */
  readCustomerName(originalText: string): string | null;
  isUrgent(text: string): boolean;
};
