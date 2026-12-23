import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { isDue } from '../../scripts/scheduler.mjs';

const at = (time: string): Date => new Date(`2026-12-23T${time}:00Z`);

describe('the scheduler for installs outside Vercel', () => {
  it.each([
    ['* * * * *', '10:07', true],
    ['*/5 * * * *', '10:05', true],
    ['*/5 * * * *', '10:07', false],
    ['30 3 * * *', '03:30', true],
    ['30 3 * * *', '04:30', false],
    ['0,30 9 * * 3', '09:30', true],
    ['0 9 * * 1', '09:00', false],
  ])('reads %s at %s', (schedule, time, expected) => {
    expect(isDue(schedule, at(time))).toBe(expected);
  });

  it('understands every schedule in vercel.json', () => {
    const { crons } = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
      crons: { schedule: string }[];
    };

    for (const { schedule } of crons) {
      expect(() => isDue(schedule, at('00:00'))).not.toThrow();
    }
  });

  it('refuses a schedule it does not understand instead of skipping the job', () => {
    expect(() => isDue('0 9 * * MON', at('01:00'))).toThrow('Unsupported');
    expect(() => isDue('@daily', at('09:00'))).toThrow('Not a schedule');
  });
});
