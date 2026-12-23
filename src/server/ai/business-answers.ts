import { formattingLocale, type SupportedLanguage } from '@/lib/i18n/language';
import { matchService } from '@/server/ai/booking-flow/service-match';
import { FREE_OF_CHARGE, type BusinessFacts } from '@/server/ai/context';
import type { IntentCategory } from '@/server/ai/intent-router';
import { messagesFor } from '@/server/messages';

type Question = {
  intent: IntentCategory;
  text: string;
  language: SupportedLanguage;
  locale: string | undefined;
  business: BusinessFacts;
};

type OpenDays = { from: number; to: number; hours: string };

/**
 * Answers prices and opening hours from the settings of the business, without
 * asking a model. Returns `null` when the settings do not hold the answer.
 */
export function answerFromBusinessFacts(question: Question): string | null {
  switch (question.intent) {
    case 'pricing_question':
      return answerPrice(question);
    case 'opening_hours_question':
      return answerOpeningHours(question);
    default:
      return null;
  }
}

function answerPrice({ text, language, business }: Question): string | null {
  const { facts } = messagesFor(language);
  const priced = business.services.flatMap((service) =>
    service.price === null ? [] : [{ ...service, price: service.price }],
  );
  const service = matchService(text, priced);
  const price = (value: string): string => (value === FREE_OF_CHARGE ? facts.free : value);

  if (service) {
    return facts.price(service.name, price(service.price), service.durationMinutes);
  }

  return priced.length > 0
    ? facts.priceList(priced.map((item) => `${item.name}: ${price(item.price)}`).join('\n'))
    : null;
}

function answerOpeningHours({ language, locale, business }: Question): string | null {
  const { facts } = messagesFor(language);
  const format = formattingLocale(language, locale);
  const lines = openDays(business.openingHours, (time) => formatTime(time, format)).map(
    ({ from, to, hours }) => {
      const days =
        from === to
          ? weekdayName(from, format)
          : facts.dayRange(weekdayName(from, format), weekdayName(to, format));

      return `${days}: ${hours}`;
    },
  );

  return lines.length > 0 ? facts.openingHours(lines.join('\n')) : null;
}

/** Monday first. Days in a row with the same hours become one line. */
function openDays(
  openingHours: BusinessFacts['openingHours'],
  format: (time: string) => string,
): OpenDays[] {
  return [1, 2, 3, 4, 5, 6, 0].reduce<OpenDays[]>((groups, day, position) => {
    const hours = openingHours
      .filter((row) => row.day === day)
      .map((row) => `${format(row.opens)} – ${format(row.closes)}`)
      .join(', ');
    const last = groups.at(-1);

    if (!hours) {
      return groups;
    }

    // Sunday is day 0 but comes after Saturday: compare positions, not numbers.
    return last && last.hours === hours && (last.to + 6) % 7 === position - 1
      ? [...groups.slice(0, -1), { ...last, to: day }]
      : [...groups, { from: day, to: day, hours }];
  }, []);
}

function weekdayName(day: number, locale: string): string {
  // 4 January 2026 is a Sunday, day 0.
  return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2026, 0, 4 + day)),
  );
}

function formatTime(time: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(`2026-01-04T${time}:00.000Z`));
}
