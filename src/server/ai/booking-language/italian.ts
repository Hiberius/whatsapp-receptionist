import { normalizeText } from '@/lib/i18n/language';
import {
  addLocalDays,
  nextDayOfMonth,
  nextWeekdayDate,
  normalizeYear,
  resolveExplicitDate,
  resolveHour24,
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

const weekdayNames = 'domenica lunedi martedi mercoledi giovedi venerdi sabato'.split(' ');

const monthLabels =
  'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(
    ' ',
  );

const monthAbbreviations = 'gen feb mar apr mag giu lug ago set ott nov dic'.split(' ');

const monthByName: Record<string, number> = Object.fromEntries<number>([
  ...monthLabels.map((name, index): [string, number] => [name, index + 1]),
  ...monthAbbreviations.map((name, index): [string, number] => [name, index + 1]),
  ['sett', 9],
]);

const hourWords = 'una due tre quattro cinque sei sette otto nove dieci undici dodici'.split(' ');

const hourByWord: Record<string, number> = Object.fromEntries<number>([
  ...hourWords.map((word, index): [string, number] => [word, index + 1]),
  ["un'", 1],
  ['uno', 1],
  ['mezzogiorno', 12],
  ['mezzanotte', 0],
]);

const minuteByWord: Record<string, number> = {
  mezza: 30,
  mezzo: 30,
  trenta: 30,
  'un quarto': 15,
  quindici: 15,
  'tre quarti': 45,
  quarantacinque: 45,
  quaranta: 40,
  venti: 20,
  dieci: 10,
  cinque: 5,
};

const countByWord: Record<string, number> = { ...hourByWord, un: 1, quindici: 15 };

const serviceKeywords = [
  'prima visita',
  'visita',
  'controllo',
  'igiene',
  'pulizia',
  'consulenza',
  'trattamento',
  'seduta',
  'pilates',
  'lezione',
];

const dayWords = [...weekdayNames, 'oggi', 'domani', 'dopodomani', 'mattina', 'mattino'].concat([
  'pomeriggio',
  'sera',
]);

const blockedCustomerNames = new Set([
  ...serviceKeywords,
  ...dayWords,
  'appuntamento',
  'prenotazione',
]);

// Articles matter: without them "per il 15 maggio" produced the fake name "il".
const customerNameStopTokens = new Set([
  ...'a ad al alle allo alla per di del della delle il lo la le i gli un uno una'.split(' '),
  ...dayWords,
  'stamattina',
  'stasera',
]);

const hourPattern = String.raw`(?<hour>\d{1,2}|mezzogiorno|mezzanotte|undici|dodici|quattro|cinque|dieci|sette|nove|otto|due|tre|sei|una|un'|uno)`;

const minutePattern = String.raw`(?:\s*[:.](?<minutes>\d{2})|\s+e\s+(?<minuteWord>mezza|mezzo|tre quarti|un quarto|quarantacinque|quaranta|quindici|trenta|venti|dieci|cinque|\d{1,2})|\s+meno\s+(?<lessWord>un quarto|quindici|dieci|cinque|\d{1,2}))?`;

const afterHourRegex = new RegExp(
  String.raw`\b(?:a partire dalle|a partire dall'|da dopo le|dopo le|dopo|dalle|dall')\s*` +
    hourPattern +
    minutePattern,
);

const beforeHourRegex = new RegExp(
  String.raw`\b(?:prima|entro)\s+(?:delle|dell'|le|l')\s*` + hourPattern + minutePattern,
);

const exactHourRegex = new RegExp(
  String.raw`\b(?:intorno alle|verso le|verso l'|verso|per le|sulle|sull'|alle|all'|allo|delle|dell'|ore|le|l')\s*` +
    hourPattern +
    minutePattern,
);

const bareNoonRegex = /\b(?<hour>mezzogiorno|mezzanotte)\b/;

const morningRegex = /\b(stamattina|stamane|mattinata|mattina|mattino|matina|mattutin[aeio])\b/;
const afternoonRegex = /\b(pomeriggio|pomerigio|pomeriggo|pomeridian[aeio])\b/;
const eveningRegex = /\b(stasera|stanotte|serata|serale|sera|nottata|notte)\b/;

const todayRegex = /\b(oggi|stamattina|stamane|stasera|stanotte|in giornata)\b/;
const tomorrowRegex = /\b(domani|dimani)\b/;
const afterTomorrowRegex = /\b(dopodomani|dopo domani|dopo-domani)\b/;
const nextWeekRegex = /\b(settimana prossima|prossima settimana|settimana che viene)\b/;
const relativeDaysRegex =
  /\b(?:tra|fra)\s+(\d{1,2}|un|una|due|tre|quattro|cinque|sei|sette|dieci|quindici)\s+(giorni|giorno|settimane|settimana)\b/;

const monthNameDateRegex = new RegExp(
  String.raw`\b(\d{1,2})\s*(?:°)?\s*(?:di\s+)?(` +
    Object.keys(monthByName)
      .sort((left, right) => right.length - left.length)
      .join('|') +
    String.raw`)\b(?:\s+(?:del\s+)?(\d{4}))?`,
);

const numericDateRegex = /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/;

const dayOfMonthRegex = /\b(?:il|l')\s*(\d{1,2})\b(?![:.\d/-])/;

const urgencyRegex = /\b(urgente|prima possibile|appena possibile|oggi|subito)\b/;

const servicePhraseRegex =
  /\b(?:per|prenotare|fissare)\s+(.+?)(?:\s+(?:oggi|domani|dopodomani|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|mattina|pomeriggio|sera|alle|dopo|prima)\b|$)/;

export const italianBookingLanguage: BookingLanguagePack = {
  language: 'it',

  readDayPart(text) {
    if (morningRegex.test(text)) {
      return 'morning';
    }

    if (afternoonRegex.test(text)) {
      return 'afternoon';
    }

    return eveningRegex.test(text) ? 'evening' : null;
  },

  readTime(text, dayPart) {
    return (
      timeMention('after', afterHourRegex, text, dayPart) ??
      timeMention('before', beforeHourRegex, text, dayPart) ??
      timeMention('exact', exactHourRegex, text, dayPart) ??
      timeMention('exact', bareNoonRegex, text, dayPart)
    );
  },

  readDate,

  readService(text) {
    const keyword = serviceKeywords.find((candidate) => text.includes(candidate));

    if (keyword) {
      return { query: keyword, signal: 'service_keyword' };
    }

    const candidate = trimServiceCandidate(servicePhraseRegex.exec(text)?.[1]?.trim() ?? '');

    return candidate.length >= 4 ? { query: candidate, signal: 'service_phrase' } : null;
  },

  readCustomerName(originalText) {
    const introduced = originalText.match(
      /\b(?:sono|mi chiamo|nome)\s+([\p{L}]+(?:\s+[\p{L}]+)?)/iu,
    );

    if (introduced?.[1]) {
      return introduced[1].trim();
    }

    const ownerName = readOwnerName(originalText);

    return ownerName && isLikelyCustomerName(ownerName) ? ownerName : null;
  },

  isUrgent(text) {
    return urgencyRegex.test(text);
  },
};

function readDate(text: string, { today }: DateReadingOptions): DateMention | null {
  if (todayRegex.test(text)) {
    return { kind: 'day', date: today, label: 'oggi', signal: 'date_today' };
  }

  // "dopo domani" contains "domani": check it first or it slides to tomorrow.
  if (afterTomorrowRegex.test(text)) {
    return {
      kind: 'day',
      date: addLocalDays(today, 2),
      label: 'dopodomani',
      signal: 'date_after_tomorrow',
    };
  }

  if (tomorrowRegex.test(text)) {
    return {
      kind: 'day',
      date: addLocalDays(today, 1),
      label: 'domani',
      signal: 'date_tomorrow',
    };
  }

  const relative = readRelativeDays(text, today);

  if (relative) {
    return relative;
  }

  if (nextWeekRegex.test(text)) {
    return {
      kind: 'week',
      start: addLocalDays(today, 7),
      label: 'settimana prossima',
      signal: 'date_next_week',
    };
  }

  const explicit = readExplicitDate(text, today);

  if (explicit) {
    return explicit;
  }

  const weekday = weekdayNames.findIndex((name) => new RegExp(`\\b${name}\\b`).test(text));
  const weekdayName = weekdayNames[weekday];

  if (weekdayName) {
    return {
      kind: 'day',
      date: nextWeekdayDate(today, weekday),
      label: weekdayName,
      signal: `weekday_${weekdayName}`,
    };
  }

  const rawDay = dayOfMonthRegex.exec(text)?.[1];
  const date = rawDay ? nextDayOfMonth(Number(rawDay), today) : null;

  return date ? { kind: 'day', date, label: dateLabel(date), signal: 'date_day_of_month' } : null;
}

function readRelativeDays(text: string, today: LocalDate): DateMention | null {
  const match = relativeDaysRegex.exec(text);
  const rawCount = match?.[1];
  const unit = match?.[2];

  if (!rawCount || !unit) {
    return null;
  }

  const count = /^\d{1,2}$/.test(rawCount) ? Number(rawCount) : countByWord[rawCount];

  if (count === undefined || count < 1) {
    return null;
  }

  return {
    kind: 'day',
    date: addLocalDays(today, unit.startsWith('settiman') ? count * 7 : count),
    label: `tra ${count} ${unit}`,
    signal: 'date_in_days',
  };
}

function readExplicitDate(text: string, today: LocalDate): DateMention | null {
  const byName = monthNameDateRegex.exec(text);
  const month = byName?.[2] ? monthByName[byName[2]] : undefined;

  if (byName?.[1] && month !== undefined) {
    const date = resolveExplicitDate({
      day: Number(byName[1]),
      month,
      year: byName[3] === undefined ? null : Number(byName[3]),
      today,
    });

    // "il 31 febbraio" was written but does not exist: better to admit it than
    // to let a later rule invent a day.
    return date
      ? { kind: 'day', date, label: dateLabel(date), signal: 'date_explicit_month' }
      : { kind: 'invalid', signal: 'date_invalid' };
  }

  // The numeric form stays permissive: "15/20 euro" or "3/4 sedute" are not
  // dates and must fall through to the next rules.
  const numeric = numericDateRegex.exec(text);
  const date =
    numeric?.[1] && numeric[2]
      ? resolveExplicitDate({
          day: Number(numeric[1]),
          month: Number(numeric[2]),
          year: numeric[3] === undefined ? null : normalizeYear(Number(numeric[3])),
          today,
        })
      : null;

  return date
    ? { kind: 'day', date, label: dateLabel(date), signal: 'date_explicit_numeric' }
    : null;
}

function dateLabel(date: LocalDate): string {
  return `${date.day} ${monthLabels[date.month - 1] ?? ''}`.trim();
}

function timeMention(
  relation: 'after' | 'before' | 'exact',
  regex: RegExp,
  text: string,
  dayPart: DayPart | null,
): TimeMention | null {
  const match = regex.exec(text);
  const clock = match ? parseClock(match, dayPart) : null;

  return clock ? { relation, clock } : null;
}

function parseClock(match: RegExpExecArray, dayPart: DayPart | null): LocalClock | null {
  const groups = match.groups;
  const rawHour = groups?.hour;

  if (!rawHour) {
    return null;
  }

  const spokenHour = /^\d{1,2}$/.test(rawHour) ? Number(rawHour) : hourByWord[rawHour];

  if (spokenHour === undefined || spokenHour > 23) {
    return null;
  }

  const minute = readMinute(groups?.minutes, groups?.minuteWord);

  if (minute === null) {
    return null;
  }

  // "mezzogiorno" and "mezzanotte" are already on the 24h clock.
  const isAbsolute = rawHour === 'mezzogiorno' || rawHour === 'mezzanotte';
  const hour = isAbsolute ? spokenHour : resolveHour24(spokenHour, dayPart);

  if (groups?.lessWord === undefined) {
    return { hour, minute };
  }

  const offset = minuteValue(groups.lessWord);

  return offset === null || offset === 0 ? null : { hour: (hour + 23) % 24, minute: 60 - offset };
}

function readMinute(digits: string | undefined, word: string | undefined): number | null {
  if (digits !== undefined) {
    return Number(digits) <= 59 ? Number(digits) : null;
  }

  return word === undefined ? 0 : minuteValue(word);
}

function minuteValue(token: string): number | null {
  if (/^\d{1,2}$/.test(token)) {
    return Number(token) <= 59 ? Number(token) : null;
  }

  return minuteByWord[token] ?? null;
}

// "prenotare per il 15/05" does not ask for a service called "15/05".
function trimServiceCandidate(candidate: string): string {
  const tokens = candidate.split(/\s+/);
  const firstDateToken = tokens.findIndex(
    (token) => /\d/.test(token) || monthByName[token] !== undefined,
  );

  return (firstDateToken === -1 ? tokens : tokens.slice(0, firstDateToken))
    .join(' ')
    .replace(/\b(un|una|il|la|lo|per|appuntamento|prenotazione|vorrei)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function readOwnerName(text: string): string | null {
  const candidate = text.match(/\b(?:di|per)\s+([\p{L}]+(?:\s+[\p{L}]+){0,3})/iu)?.[1]?.trim();

  if (!candidate) {
    return null;
  }

  const tokens = candidate.split(/\s+/);
  const firstStop = tokens.findIndex((token) => customerNameStopTokens.has(normalizeText(token)));
  const name = (firstStop === -1 ? tokens : tokens.slice(0, firstStop)).slice(0, 2);

  return name.length > 0 ? name.join(' ') : null;
}

function isLikelyCustomerName(value: string): boolean {
  const normalized = normalizeText(value);

  return normalized.length >= 2 && !blockedCustomerNames.has(normalized);
}
