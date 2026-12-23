import { describe, expect, it } from 'vitest';

import { toWhatsAppNumber } from '@/lib/phone';

describe('toWhatsAppNumber', () => {
  it.each([
    ['+1 (202) 555-0101', '12025550101'],
    ['+39 333 111 2233', '393331112233'],
    ['12025550101', '12025550101'],
  ])('writes "%s" as WhatsApp does', (typed, saved) => {
    expect(toWhatsAppNumber(typed)).toBe(saved);
  });

  it.each(['web-lead-123', 'Room 12', ''])('leaves "%s" alone', (value) => {
    expect(toWhatsAppNumber(value)).toBe(value);
  });
});
