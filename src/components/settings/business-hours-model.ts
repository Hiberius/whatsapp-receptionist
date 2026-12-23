import { z } from 'zod';

import { apiFetch } from '@/lib/api-client';

import { runRequest, type ApiResult } from './settings-api';

export const BUSINESS_HOURS_ENDPOINT = '/api/settings/business-hours';

/**
 * What the browser needs of `BusinessHourSettings`. Not imported from the
 * server module, which creates the database client with the service role key.
 */
export const BusinessHourSchema = z.object({
  id: z.string(),
  weekday: z.number().int().min(0).max(6),
  opensAt: z.string(),
  closesAt: z.string(),
  active: z.boolean(),
});

export type BusinessHourView = z.output<typeof BusinessHourSchema>;

export interface RangeDraft {
  /** `HH:mm`, empty until it is filled in. */
  readonly opensAt: string;
  readonly closesAt: string;
}

export interface DayDraft {
  /** `0` is Sunday, as in `Date#getUTCDay`. */
  readonly weekday: number;
  readonly open: boolean;
  /** More than one when the day has a break in the middle. */
  readonly ranges: readonly RangeDraft[];
}

export interface DayIssue {
  readonly weekday: number;
  readonly message: string;
}

const WEEKDAY_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** Working weeks start on Monday, whatever the calendar says. */
export const WEEKDAY_DISPLAY_ORDER: readonly number[] = [1, 2, 3, 4, 5, 6, 0];

/** The API refuses more. */
export const MAX_RANGES_PER_DAY = 4;

const EMPTY_RANGE: RangeDraft = { opensAt: '', closesAt: '' };
const FIRST_RANGE: RangeDraft = { opensAt: '09:00', closesAt: '17:00' };
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function weekdayLabel(weekday: number): string {
  return WEEKDAY_LABELS[weekday] ?? `Day ${weekday}`;
}

/**
 * Seven editable days from the saved hours. A day with only switched-off hours
 * shows as closed but keeps them, for whoever wants to open it again.
 */
export function toDayDrafts(hours: readonly BusinessHourView[]): readonly DayDraft[] {
  return WEEKDAY_DISPLAY_ORDER.map((weekday) => {
    const ofDay = hours
      .filter((hour) => hour.weekday === weekday)
      .sort((left, right) => left.opensAt.localeCompare(right.opensAt));
    const active = ofDay.filter((hour) => hour.active);

    return {
      weekday,
      open: active.length > 0,
      ranges: (active.length > 0 ? active : ofDay).map(({ opensAt, closesAt }) => ({
        opensAt,
        closesAt,
      })),
    };
  });
}

export function setDayOpen(draft: DayDraft, open: boolean): DayDraft {
  return { ...draft, open, ranges: draft.ranges.length > 0 ? draft.ranges : [FIRST_RANGE] };
}

export function setRange(draft: DayDraft, index: number, change: Partial<RangeDraft>): DayDraft {
  return {
    ...draft,
    ranges: draft.ranges.map((range, position) =>
      position === index ? { ...range, ...change } : range,
    ),
  };
}

export function addRange(draft: DayDraft): DayDraft {
  return draft.ranges.length >= MAX_RANGES_PER_DAY
    ? draft
    : { ...draft, ranges: [...draft.ranges, EMPTY_RANGE] };
}

export function removeRange(draft: DayDraft, index: number): DayDraft {
  return { ...draft, ranges: draft.ranges.filter((_, position) => position !== index) };
}

/** Gives every open day the hours of the first one. */
export function copyFirstOpenDay(drafts: readonly DayDraft[]): readonly DayDraft[] {
  const source = drafts.find((draft) => draft.open);

  return source === undefined
    ? drafts
    : drafts.map((draft) => (draft.open ? { ...draft, ranges: source.ranges } : draft));
}

export function validateDayDrafts(drafts: readonly DayDraft[]): readonly DayIssue[] {
  return drafts.flatMap((draft) => {
    const problem = draft.open ? findProblem(draft.ranges) : null;

    return problem === null
      ? []
      : [{ weekday: draft.weekday, message: `${weekdayLabel(draft.weekday)}: ${problem}` }];
  });
}

function findProblem(ranges: readonly RangeDraft[]): string | null {
  if (
    ranges.length === 0 ||
    ranges.some((range) => !TIME_PATTERN.test(range.opensAt) || !TIME_PATTERN.test(range.closesAt))
  ) {
    return 'fill in both times, or mark the day as closed.';
  }

  // `HH:mm` strings sort like the times they stand for.
  if (ranges.some((range) => range.opensAt >= range.closesAt)) {
    return 'the closing time has to come after the opening time.';
  }

  const sorted = [...ranges].sort((left, right) => left.opensAt.localeCompare(right.opensAt));
  const overlaps = sorted.some((range, index) => {
    const next = sorted[index + 1];

    return next !== undefined && next.opensAt < range.closesAt;
  });

  return overlaps ? 'two of these hours overlap.' : null;
}

/**
 * Closed days are left out: the API checks the times of every row, so sending
 * them would mean inventing hours for a day the business is closed.
 */
export function buildBusinessHoursPayload(drafts: readonly DayDraft[]): {
  readonly hours: readonly (RangeDraft & { readonly weekday: number; readonly active: true })[];
} {
  const hours = drafts
    .filter((draft) => draft.open)
    .flatMap((draft) =>
      draft.ranges.map((range) => ({ weekday: draft.weekday, ...range, active: true as const })),
    )
    .sort(
      (left, right) => left.weekday - right.weekday || left.opensAt.localeCompare(right.opensAt),
    );

  return { hours };
}

export async function saveBusinessHours(input: {
  readonly drafts: readonly DayDraft[];
}): Promise<ApiResult<BusinessHourView[]>> {
  return runRequest(() =>
    apiFetch(BUSINESS_HOURS_ENDPOINT, {
      schema: z.array(BusinessHourSchema),
      method: 'PUT',
      body: buildBusinessHoursPayload(input.drafts),
    }),
  );
}
