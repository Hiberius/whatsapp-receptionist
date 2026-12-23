import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  addRange,
  buildBusinessHoursPayload,
  BUSINESS_HOURS_ENDPOINT,
  copyFirstOpenDay,
  MAX_RANGES_PER_DAY,
  removeRange,
  saveBusinessHours,
  setDayOpen,
  setRange,
  toDayDrafts,
  validateDayDrafts,
  weekdayLabel,
  type BusinessHourView,
  type DayDraft,
  type RangeDraft,
} from '@/components/settings/business-hours-model';

const MORNING: RangeDraft = { opensAt: '09:00', closesAt: '13:00' };
const AFTERNOON: RangeDraft = { opensAt: '14:00', closesAt: '18:00' };
const WHOLE_DAY: RangeDraft = { opensAt: '09:00', closesAt: '18:00' };

function saved(weekday: number, range: RangeDraft, active = true): BusinessHourView {
  return { id: `${weekday}-${range.opensAt}`, weekday, ...range, active };
}

function day(weekday: number, ranges: readonly RangeDraft[] = [WHOLE_DAY], open = true): DayDraft {
  return { weekday, open, ranges };
}

function draftOf(hours: readonly BusinessHourView[], weekday: number): DayDraft | undefined {
  return toDayDrafts(hours).find((draft) => draft.weekday === weekday);
}

describe('toDayDrafts', () => {
  it('starts the week on Monday', () => {
    const drafts = toDayDrafts([]);

    expect(drafts.map((draft) => draft.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(weekdayLabel(1)).toBe('Monday');
    expect(weekdayLabel(0)).toBe('Sunday');
  });

  it('shows a day without hours as closed', () => {
    expect(draftOf([saved(1, WHOLE_DAY)], 0)).toEqual(day(0, [], false));
  });

  it('keeps every range of a day with a break, in order', () => {
    expect(draftOf([saved(2, AFTERNOON), saved(2, MORNING)], 2)).toEqual(
      day(2, [MORNING, AFTERNOON]),
    );
  });

  it('ignores the hours that are switched off on an open day', () => {
    expect(draftOf([saved(2, MORNING, false), saved(2, AFTERNOON)], 2)).toEqual(
      day(2, [AFTERNOON]),
    );
  });

  it('keeps the hours of a day that is switched off, for opening it again', () => {
    expect(draftOf([saved(3, MORNING, false)], 3)).toEqual(day(3, [MORNING], false));
  });
});

describe('editing a day', () => {
  it('proposes hours for a day opened for the first time', () => {
    expect(setDayOpen(day(0, [], false), true)).toEqual(
      day(0, [{ opensAt: '09:00', closesAt: '17:00' }]),
    );
  });

  it('gives back the hours a day had when it is opened again', () => {
    const closed = setDayOpen(day(1, [MORNING, AFTERNOON]), false);

    expect(setDayOpen(closed, true)).toEqual(day(1, [MORNING, AFTERNOON]));
  });

  it('adds, changes and removes a break without touching the rest', () => {
    const withBreak = setRange(addRange(day(1, [MORNING])), 1, AFTERNOON);

    expect(withBreak).toEqual(day(1, [MORNING, AFTERNOON]));
    expect(removeRange(withBreak, 0)).toEqual(day(1, [AFTERNOON]));
  });

  it('stops at the number of ranges the API accepts', () => {
    const full = day(
      1,
      Array.from({ length: MAX_RANGES_PER_DAY }, () => MORNING),
    );

    expect(addRange(full)).toBe(full);
  });

  it('copies the first open day to the other open ones only', () => {
    expect(copyFirstOpenDay([day(1, [MORNING, AFTERNOON]), day(2), day(0, [], false)])).toEqual([
      day(1, [MORNING, AFTERNOON]),
      day(2, [MORNING, AFTERNOON]),
      day(0, [], false),
    ]);
  });
});

describe('validateDayDrafts', () => {
  it('accepts a break, hours that touch, and closed days left empty', () => {
    expect(
      validateDayDrafts([
        day(1, [MORNING, AFTERNOON]),
        day(2, [MORNING, { opensAt: '13:00', closesAt: '18:00' }]),
        day(0, [], false),
      ]),
    ).toEqual([]);
  });

  it.each([
    ['missing times', [{ opensAt: '', closesAt: '' }], 'fill in both times'],
    ['no range at all', [], 'fill in both times'],
    ['closing before opening', [{ opensAt: '18:00', closesAt: '09:00' }], 'closing time'],
    ['closing when it opens', [{ opensAt: '10:00', closesAt: '10:00' }], 'closing time'],
    ['ranges that overlap', [AFTERNOON, { opensAt: '09:00', closesAt: '15:00' }], 'overlap'],
  ])('refuses %s and names the day', (_case, ranges, reason) => {
    const issues = validateDayDrafts([day(4), day(5, ranges)]);

    expect(issues).toHaveLength(1);
    expect(issues[0]?.weekday).toBe(5);
    expect(issues[0]?.message).toContain('Friday');
    expect(issues[0]?.message).toContain(reason);
  });
});

describe('buildBusinessHoursPayload', () => {
  it('sends every range of the open days, sorted, and nothing for the closed ones', () => {
    expect(
      buildBusinessHoursPayload([day(5), day(1, [AFTERNOON, MORNING]), day(0, [MORNING], false)]),
    ).toEqual({
      hours: [
        { weekday: 1, ...MORNING, active: true },
        { weekday: 1, ...AFTERNOON, active: true },
        { weekday: 5, ...WHOLE_DAY, active: true },
      ],
    });
  });

  /** Saving used to drop everything after the first range: a day lost its lunch break. */
  it('gives back what was loaded when nothing was edited', () => {
    const hours = [saved(1, MORNING), saved(1, AFTERNOON), saved(2, WHOLE_DAY)];

    expect(buildBusinessHoursPayload(toDayDrafts(hours)).hours).toEqual(
      hours.map(({ id: _id, ...hour }) => hour),
    );
  });
});

describe('saveBusinessHours', () => {
  beforeEach(() => {
    vi.spyOn(global, 'fetch');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('replaces the hours with one request', async () => {
    const data = [saved(1, WHOLE_DAY)];
    answer({ ok: true, data });

    const result = await saveBusinessHours({ drafts: [day(1), day(2, [], false)] });
    const [url, init] = vi.mocked(global.fetch).mock.calls[0] ?? [];

    expect(url).toBe(BUSINESS_HOURS_ENDPOINT);
    expect(init?.method).toBe('PUT');
    expect(JSON.parse(String(init?.body))).toEqual({
      hours: [{ weekday: 1, ...WHOLE_DAY, active: true }],
    });
    expect(result).toEqual({ ok: true, data });
  });

  it('turns an error code into a sentence, without the words of the API', async () => {
    answer(
      { ok: false, error: { code: 'bad_request', message: 'Business hours cannot overlap' } },
      400,
    );

    expect(await saveBusinessHours({ drafts: [day(1)] })).toEqual({
      ok: false,
      message: 'Some of this is not valid. Check the fields and try again.',
    });
  });

  it('says so when there is no connection', async () => {
    vi.mocked(global.fetch).mockRejectedValueOnce(new Error('connect refused'));

    expect(await saveBusinessHours({ drafts: [day(1)] })).toEqual({
      ok: false,
      message: 'No connection. Check your network and try again.',
    });
  });
});

function answer(payload: unknown, status = 200): void {
  vi.mocked(global.fetch).mockResolvedValueOnce(
    new Response(JSON.stringify(payload), {
      status,
      headers: { 'content-type': 'application/json' },
    }),
  );
}
