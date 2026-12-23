export type LocalClock = {
  hour: number;
  minute: number;
};

export type LocalDate = {
  year: number;
  month: number;
  day: number;
};

export function addLocalDays(date: LocalDate, days: number): LocalDate {
  const next = new Date(Date.UTC(date.year, date.month - 1, date.day + days));

  return {
    year: next.getUTCFullYear(),
    month: next.getUTCMonth() + 1,
    day: next.getUTCDate(),
  };
}

export function weekdayOf(date: LocalDate): number {
  return new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
}

/** The next occurrence, never today: "Monday" written on a Monday means in seven days. */
export function nextWeekdayDate(today: LocalDate, weekday: number): LocalDate {
  const delta = (weekday - weekdayOf(today) + 7) % 7 || 7;

  return addLocalDays(today, delta);
}

/** The given weekday in the calendar week (Monday first) after the current one. */
export function weekdayInNextWeek(today: LocalDate, weekday: number): LocalDate {
  const mondayBased = (value: number): number => (value + 6) % 7;
  const daysToNextMonday = 7 - mondayBased(weekdayOf(today));

  return addLocalDays(today, daysToNextMonday + mondayBased(weekday));
}

export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const candidate = new Date(Date.UTC(year, month - 1, day));

  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

/**
 * Without a year, a date already gone this year means next year.
 * Returns `null` for dates that do not exist.
 */
export function resolveExplicitDate(input: {
  day: number;
  month: number;
  year: number | null;
  today: LocalDate;
}): LocalDate | null {
  const { day, month, today } = input;

  if (input.year !== null) {
    return isValidCalendarDate(input.year, month, day) ? { year: input.year, month, day } : null;
  }

  const sameYear = { year: today.year, month, day };

  if (isValidCalendarDate(today.year, month, day) && compareLocalDates(sameYear, today) >= 0) {
    return sameYear;
  }

  return isValidCalendarDate(today.year + 1, month, day)
    ? { year: today.year + 1, month, day }
    : null;
}

/** "the 15th": the first month, from now on, that has that day still ahead. */
export function nextDayOfMonth(day: number, today: LocalDate): LocalDate | null {
  if (day < 1 || day > 31) {
    return null;
  }

  for (let offset = 0; offset < 13; offset += 1) {
    const base = addLocalMonths(today, offset);
    const candidate = { year: base.year, month: base.month, day };

    if (
      isValidCalendarDate(base.year, base.month, day) &&
      compareLocalDates(candidate, today) >= 0
    ) {
      return candidate;
    }
  }

  return null;
}

export function normalizeYear(value: number): number {
  return value < 100 ? 2000 + value : value;
}

/**
 * Without a day part, an appointment "at 4" is at 16:00: none of these
 * businesses receive customers between one and six in the morning.
 */
export function resolveHour24(
  spokenHour: number,
  dayPart: 'morning' | 'afternoon' | 'evening' | null,
): number {
  if (dayPart === 'morning') {
    return spokenHour;
  }

  if (dayPart === 'afternoon' || dayPart === 'evening') {
    return spokenHour < 12 ? spokenHour + 12 : spokenHour;
  }

  return spokenHour >= 1 && spokenHour <= 6 ? spokenHour + 12 : spokenHour;
}

function compareLocalDates(left: LocalDate, right: LocalDate): number {
  return left.year - right.year || left.month - right.month || left.day - right.day;
}

function addLocalMonths(date: LocalDate, months: number): LocalDate {
  const total = date.year * 12 + (date.month - 1) + months;

  return {
    year: Math.floor(total / 12),
    month: (total % 12) + 1,
    day: 1,
  };
}
