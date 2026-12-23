import {
  addLocalDays,
  nextDayOfMonth,
  nextWeekdayDate,
  normalizeYear,
  resolveExplicitDate,
  resolveHour24,
  weekdayInNextWeek,
  type LocalClock,
  type LocalDate,
} from '@/server/ai/booking-language/local-date';
import type {
  BookingLanguagePack,
  DateMention,
  DateReadingOptions,
  DayPart,
  TimeMention,
} from '@/server/ai/booking-language/types';

const weekdayNames = 'sunday monday tuesday wednesday thursday friday saturday'.split(' ');

const weekdayByName: Record<string, number> = Object.fromEntries<number>([
  ...weekdayNames.map((name, index): [string, number] => [name, index]),
  ['mon', 1],
  ['tue', 2],
  ['tues', 2],
  ['wed', 3],
  ['weds', 3],
  ['thu', 4],
  ['thur', 4],
  ['thurs', 4],
  ['fri', 5],
  ['sat', 6],
  ['sun', 0],
]);

const monthLabels =
  'January February March April May June July August September October November December'.split(
    ' ',
  );

const monthByName: Record<string, number> = Object.fromEntries<number>([
  ...monthLabels.map((name, index): [string, number] => [name.toLowerCase(), index + 1]),
  ...monthLabels.map((name, index): [string, number] => [
    name.slice(0, 3).toLowerCase(),
    index + 1,
  ]),
  ['sept', 9],
]);

const hourByWord: Record<string, number> = Object.fromEntries(
  'one two three four five six seven eight nine ten eleven twelve'
    .split(' ')
    .map((word, index) => [word, index + 1]),
);

const absoluteHours: Record<string, number> = { noon: 12, midday: 12, midnight: 0 };

const countByWord: Record<string, number> = { ...hourByWord, a: 1, an: 1, 'a couple of': 2 };

const alternatives = (values: string[]): string =>
  [...values].sort((left, right) => right.length - left.length).join('|');

const serviceKeywords = [
  'first visit',
  'first appointment',
  'check-up',
  'checkup',
  'check up',
  'teeth cleaning',
  'cleaning',
  'whitening',
  'consultation',
  'haircut',
  'massage',
  'facial',
  'manicure',
  'pedicure',
  'physiotherapy',
  'treatment',
  'pilates',
  'yoga',
  'lesson',
  'class',
  'session',
];

const serviceKeywordRegex = new RegExp(String.raw`\b(${serviceKeywords.join('|')})\b`);

const dayWord = String.raw`(?:today|tonight|tomorrow|this|next|${alternatives(weekdayNames)})`;

const servicePhraseRegex = new RegExp(
  String.raw`\b(?:book|schedule|reserve|arrange)\s+(?:me\s+)?(?:in\s+)?(?:for\s+)?(?:an?\s+|the\s+|my\s+|some\s+)?(.+?)(?=\s+(?:on|at|for|in|after|before|around|by|with|please|${dayWord})\b|[?.!,]|$)`,
);

const genericServiceWords = new Set(
  'appointment appointments booking slot slots visit time spot something it one me in table'.split(
    ' ',
  ),
);

const hour = String.raw`(?<hour>\d{1,2}|noon|midday|midnight|${alternatives(Object.keys(hourByWord))})`;
const clockTail = String.raw`(?:[:.](?<minutes>\d{2}))?\s?(?<meridiem>am|pm)?(?:\s?o'?clock)?(?![\d/:-]|(?:st|nd|rd|th)\b)`;
const relation = String.raw`(?:(?<relation>half past|half|quarter past|quarter after|quarter to|quarter of|\d{1,2} past|\d{1,2} to)\s+)?`;
const clock = `${relation}${hour}${clockTail}`;

const betweenRegex = new RegExp(
  String.raw`\b(?:between|from)\s+(?<h1>\d{1,2})(?:[:.](?<m1>\d{2}))?\s?(?<p1>am|pm)?\s*(?:and|to|until|till|-)\s*(?<h2>\d{1,2})(?:[:.](?<m2>\d{2}))?\s?(?<p2>am|pm)?(?![\d/:-]|(?:st|nd|rd|th)\b)`,
);
const afterRegex = new RegExp(
  String.raw`(?<!\b(?:half|quarter|\d{1,2})\s)\b(?:any ?time after|after|from|past|later than|starting at)\s+${clock}`,
);
const beforeRegex = new RegExp(
  String.raw`\b(?:any ?time before|before|by|until|till|no later than|earlier than)\s+${clock}`,
);
const exactRegex = new RegExp(String.raw`(?:\bat|\baround|\babout|\bfor|\bto|@)\s*${clock}`);
/** A time that needs no preposition: "3pm", "15:30", "4 o'clock", "half past 3", "noon". */
const standaloneRegexes = [
  new RegExp(
    String.raw`\b(?<hour>\d{1,2})(?:[:.](?<minutes>\d{2}))?\s?(?<meridiem>am|pm)\b(?<relation>)?`,
  ),
  /\b(?<hour>\d{1,2}):(?<minutes>\d{2})\b/,
  new RegExp(String.raw`\b${hour}\s?o'?clock\b`),
  new RegExp(
    String.raw`\b(?<relation>half past|quarter past|quarter after|quarter to|\d{1,2} past)\s+${hour}\b`,
  ),
  /\b(?<hour>noon|midday|midnight)\b/,
];

const morningRegex = /\b(morning|mornings)\b/;
const afternoonRegex = /\b(afternoon|afternoons)\b/;
const eveningRegex = /\b(evening|evenings|tonight|night)\b/;

const dayAfterTomorrowRegex = /\b(?:the )?day after tomorrow\b/;
const tomorrowRegex = /\b(tomorrow|tomorow|tommorow|tommorrow|tmrw|tmr)\b/;
const todayRegex = /\b(today|tonight|this (?:morning|afternoon|evening))\b/;
const nextWeekRegex = /\bnext week\b/;
const relativeDaysRegex = new RegExp(
  String.raw`\b(?:in\s+)?(\d{1,2}|a couple of|an?|${alternatives(Object.keys(hourByWord))})\s+(day|days|week|weeks)(?:'s)?\s*(from now|from today|time)?\b`,
);

const month = `(${alternatives(Object.keys(monthByName))})`;
const monthFirstRegex = new RegExp(
  String.raw`\b${month}\.?\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\b(?![:.]\d)(?:,?\s+(\d{4}))?`,
);
const dayFirstRegex = new RegExp(
  String.raw`\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?${month}\b(?:,?\s+(\d{4}))?`,
);
const isoDateRegex = /\b(\d{4})-(\d{2})-(\d{2})\b/;
const numericDateRegex = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/;

const fullWeekdayRegex = new RegExp(
  String.raw`\b(?:(next)\s+)?(${weekdayNames.join('|')})(?:'?s)?\b`,
);
/** "sat" and "wed" are also ordinary words: short forms need a preposition. */
const shortWeekdayRegex =
  /\b(?:on|this|for|by|until|(next))\s+(mon|tues?|weds?|thu(?:rs?)?|fri|sat|sun)\b/;

const ordinalDayRegex = /\b(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/;
const bareDayRegex = /\bon the\s+(\d{1,2})\b(?![:.\d/-])/;

const urgencyRegex =
  /\b(urgent|urgently|asap|as soon as possible|right away|immediately|today|earliest)\b/;

export const englishBookingLanguage: BookingLanguagePack = {
  language: 'en',

  readDayPart(text) {
    if (morningRegex.test(text)) {
      return 'morning';
    }

    if (afternoonRegex.test(text)) {
      return 'afternoon';
    }

    return eveningRegex.test(text) ? 'evening' : null;
  },

  readTime(rawText, dayPart) {
    const text = joinMeridiem(rawText);

    return (
      readBetween(text, dayPart) ??
      timeMention('after', afterRegex, text, dayPart) ??
      timeMention('before', beforeRegex, text, dayPart) ??
      timeMention('exact', exactRegex, text, dayPart) ??
      standaloneRegexes.reduce<TimeMention | null>(
        (found, regex) => found ?? timeMention('exact', regex, text, dayPart),
        null,
      )
    );
  },

  readDate,

  readService(text) {
    const keyword = serviceKeywordRegex.exec(text)?.[1];

    if (keyword) {
      return { query: keyword, signal: 'service_keyword' };
    }

    const candidate = (servicePhraseRegex.exec(text)?.[1] ?? '').trim();
    const words = candidate.split(/\s+/);
    const isGeneric = words.every((word) => genericServiceWords.has(word));
    const mentionsDate = words.some(
      (word) => /\d/.test(word) || word in monthByName || word in weekdayByName,
    );

    return candidate.length >= 4 && !isGeneric && !mentionsDate && words.length <= 4
      ? { query: candidate, signal: 'service_phrase' }
      : null;
  },

  readCustomerName,

  isUrgent(text) {
    return urgencyRegex.test(text);
  },
};

function readDate(text: string, options: DateReadingOptions): DateMention | null {
  const { today } = options;

  // "the day after tomorrow" contains "tomorrow": it has to be read first.
  if (dayAfterTomorrowRegex.test(text)) {
    return {
      kind: 'day',
      date: addLocalDays(today, 2),
      label: 'the day after tomorrow',
      signal: 'date_after_tomorrow',
    };
  }

  if (tomorrowRegex.test(text)) {
    return {
      kind: 'day',
      date: addLocalDays(today, 1),
      label: 'tomorrow',
      signal: 'date_tomorrow',
    };
  }

  if (todayRegex.test(text)) {
    return { kind: 'day', date: today, label: 'today', signal: 'date_today' };
  }

  const specific =
    readExplicitDate(text, options) ?? readWeekday(text, today) ?? readRelativeDays(text, today);

  if (specific) {
    return specific;
  }

  if (nextWeekRegex.test(text)) {
    return {
      kind: 'week',
      start: addLocalDays(today, 7),
      label: 'next week',
      signal: 'date_next_week',
    };
  }

  const rawDay = (ordinalDayRegex.exec(text) ?? bareDayRegex.exec(text))?.[1];
  const date = rawDay ? nextDayOfMonth(Number(rawDay), today) : null;

  return date ? { kind: 'day', date, label: dateLabel(date), signal: 'date_day_of_month' } : null;
}

function readExplicitDate(
  text: string,
  { today, monthFirst }: DateReadingOptions,
): DateMention | null {
  const named = monthFirstRegex.exec(text);
  const dayFirst = named ? null : dayFirstRegex.exec(text);
  const monthName = named?.[1] ?? dayFirst?.[2];
  const rawDay = named?.[2] ?? dayFirst?.[1];
  const rawYear = named?.[3] ?? dayFirst?.[3];

  if (monthName && rawDay) {
    const date = resolveExplicitDate({
      day: Number(rawDay),
      month: monthByName[monthName] ?? 0,
      year: rawYear === undefined ? null : Number(rawYear),
      today,
    });

    return date
      ? { kind: 'day', date, label: dateLabel(date), signal: 'date_explicit_month' }
      : { kind: 'invalid', signal: 'date_invalid' };
  }

  const iso = isoDateRegex.exec(text);

  if (iso) {
    const date = resolveExplicitDate({
      year: Number(iso[1]),
      month: Number(iso[2]),
      day: Number(iso[3]),
      today,
    });

    return date
      ? { kind: 'day', date, label: dateLabel(date), signal: 'date_explicit_numeric' }
      : { kind: 'invalid', signal: 'date_invalid' };
  }

  const numeric = numericDateRegex.exec(text);

  if (!numeric?.[1] || !numeric[2]) {
    return null;
  }

  const [first, second] = [Number(numeric[1]), Number(numeric[2])];
  // 25/12 can only be day-first and 12/25 only month-first, whatever the locale.
  const readMonthFirst = first > 12 ? false : second > 12 ? true : monthFirst;
  const date = resolveExplicitDate({
    day: readMonthFirst ? second : first,
    month: readMonthFirst ? first : second,
    year: numeric[3] === undefined ? null : normalizeYear(Number(numeric[3])),
    today,
  });

  return date
    ? { kind: 'day', date, label: dateLabel(date), signal: 'date_explicit_numeric' }
    : null;
}

function readWeekday(text: string, today: LocalDate): DateMention | null {
  const match = fullWeekdayRegex.exec(text) ?? shortWeekdayRegex.exec(text);
  const weekday = match?.[2] ? weekdayByName[match[2]] : undefined;
  const name = weekday === undefined ? undefined : weekdayNames[weekday];

  if (weekday === undefined || !name) {
    return null;
  }

  const isNext = match?.[1] === 'next';

  return {
    kind: 'day',
    date: isNext ? weekdayInNextWeek(today, weekday) : nextWeekdayDate(today, weekday),
    label: isNext ? `next ${capitalize(name)}` : capitalize(name),
    signal: `weekday_${name}`,
  };
}

function readRelativeDays(text: string, today: LocalDate): DateMention | null {
  const match = relativeDaysRegex.exec(text);
  const rawCount = match?.[1];
  const unit = match?.[2];
  // "in 3 days" and "3 days from now" are dates; "a 2 week course" is not.
  const isAnchored = Boolean(match?.[3]) || match?.[0].startsWith('in ');

  if (!rawCount || !unit || !isAnchored) {
    return null;
  }

  const count = /^\d{1,2}$/.test(rawCount) ? Number(rawCount) : countByWord[rawCount];

  if (count === undefined || count < 1) {
    return null;
  }

  const singular = unit.startsWith('week') ? 'week' : 'day';

  return {
    kind: 'day',
    date: addLocalDays(today, singular === 'week' ? count * 7 : count),
    label: `in ${count} ${singular}${count === 1 ? '' : 's'}`,
    signal: 'date_in_days',
  };
}

function dateLabel(date: LocalDate): string {
  return `${monthLabels[date.month - 1] ?? ''} ${date.day}`.trim();
}

/** "3 p.m." and "3 pm" both become "3pm". */
function joinMeridiem(text: string): string {
  return text.replace(/(\d)\s?([ap])\.?\s?m\b\.?/g, '$1$2m');
}

function readBetween(text: string, dayPart: DayPart | null): TimeMention | null {
  const groups = betweenRegex.exec(text)?.groups;

  if (!groups?.h1 || !groups.h2) {
    return null;
  }

  // "between 2 and 4pm": the meridiem closes the range but applies to both ends.
  const until = toClock(groups.h2, groups.m2, groups.p2, dayPart);
  const inherited = Number(groups.h1) <= Number(groups.h2) ? groups.p2 : undefined;
  const clockFrom = toClock(groups.h1, groups.m1, groups.p1 ?? inherited, dayPart);

  if (!clockFrom || !until || decimal(until) <= decimal(clockFrom)) {
    return null;
  }

  return { relation: 'between', clock: clockFrom, until };
}

function timeMention(
  relationKind: 'after' | 'before' | 'exact',
  regex: RegExp,
  text: string,
  dayPart: DayPart | null,
): TimeMention | null {
  const groups = regex.exec(text)?.groups;

  if (!groups?.hour) {
    return null;
  }

  const base = toClock(groups.hour, groups.minutes, groups.meridiem, dayPart);
  const adjusted = base ? applyRelation(base, groups.relation) : null;

  return adjusted ? { relation: relationKind, clock: adjusted } : null;
}

function toClock(
  rawHour: string,
  rawMinutes: string | undefined,
  meridiem: string | undefined,
  dayPart: DayPart | null,
): LocalClock | null {
  const absolute = absoluteHours[rawHour];

  if (absolute !== undefined) {
    return { hour: absolute, minute: 0 };
  }

  const spoken = /^\d{1,2}$/.test(rawHour) ? Number(rawHour) : hourByWord[rawHour];
  const minute = rawMinutes === undefined ? 0 : Number(rawMinutes);

  if (spoken === undefined || spoken > 23 || minute > 59) {
    return null;
  }

  if (meridiem === 'am') {
    return spoken > 12 ? null : { hour: spoken % 12, minute };
  }

  if (meridiem === 'pm') {
    return { hour: spoken < 12 ? spoken + 12 : spoken, minute };
  }

  return { hour: resolveHour24(spoken, dayPart), minute };
}

function applyRelation(base: LocalClock, relationText: string | undefined): LocalClock | null {
  if (!relationText) {
    return base;
  }

  const offset = relationText.startsWith('half')
    ? 30
    : relationText.startsWith('quarter')
      ? 15
      : Number.parseInt(relationText, 10);

  if (!Number.isFinite(offset) || offset < 1 || offset > 59) {
    return null;
  }

  return /\b(?:to|of)$/.test(relationText)
    ? { hour: (base.hour + 23) % 24, minute: 60 - offset }
    : { hour: base.hour, minute: offset };
}

function decimal(value: LocalClock): number {
  return value.hour + value.minute / 60;
}

const nameWord = String.raw`\p{Lu}[\p{L}'’-]+`;
const introducedNameRegex = new RegExp(
  String.raw`\b(?:[Mm]y name is|[Tt]his is|[Nn]ame:|I['’]m|I am)\s+(${nameWord}(?:\s+${nameWord})?)`,
  'u',
);
const lowercaseIntroducedNameRegex = /\bmy name is\s+([\p{L}'’-]+(?:\s+[\p{L}'’-]+)?)/iu;
const ownerNameRegex = new RegExp(String.raw`\bfor\s+(${nameWord}(?:\s+${nameWord})?)`, 'u');
const possessiveNameRegex = new RegExp(
  String.raw`\b(${nameWord}(?:\s+${nameWord})?)['’]s\s+(?:appointment|booking|session|visit|slot)`,
  'u',
);

function readCustomerName(originalText: string): string | null {
  const candidates = [
    introducedNameRegex,
    lowercaseIntroducedNameRegex,
    ownerNameRegex,
    possessiveNameRegex,
  ].map((regex) => regex.exec(originalText)?.[1]?.trim());

  return candidates.find((candidate) => candidate && isLikelyName(candidate)) ?? null;
}

/** "for Monday", "for Pilates" and "Friday's appointment" are not people. */
function isLikelyName(value: string): boolean {
  return value
    .toLowerCase()
    .split(/\s+/)
    .every(
      (word) =>
        !(word in weekdayByName) &&
        !(word in monthByName) &&
        !serviceKeywords.includes(word) &&
        !genericServiceWords.has(word) &&
        !['today', 'tomorrow', 'and', 'the'].includes(word),
    );
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
