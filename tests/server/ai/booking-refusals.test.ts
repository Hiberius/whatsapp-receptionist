import { describe, expect, it } from 'vitest';

import { refusesToCancel, withoutRefusals } from '@/server/ai/booking-language/refusals';

describe('withoutRefusals', () => {
  it.each([
    ["I can't do tomorrow, how about Monday?", 'how about monday?'],
    ['not today, friday please', 'friday please'],
    ["I can't make Friday but Thursday works", 'but thursday works'],
    ['instead of 3pm, 4pm', '4pm'],
    ["3 p.m. doesn't work. 5 p.m.?", '5pm'],
  ])('drops what is ruled out in "%s"', (text, rest) => {
    expect(withoutRefusals(text, 'en').replace(/^[,.;\s]+/, '')).toContain(rest);
    expect(withoutRefusals(text, 'en').length).toBeLessThan(text.length);
  });

  it('does not look on the only day that is out', () => {
    expect(withoutRefusals('any day except Monday', 'en')).not.toContain('monday');
  });

  it.each([
    ['domani non posso, lunedi?', 'lunedi?'],
    ['non oggi, venerdi', 'venerdi'],
    ['alle 15 lavoro, meglio alle 18', 'alle 18'],
    ['tutti i giorni tranne il lunedi', 'tutti i giorni'],
  ])('reads Italian: "%s"', (text, rest) => {
    const result = withoutRefusals(text, 'it');

    expect(result).toContain(rest);
    expect(result).not.toMatch(/domani|oggi|alle 15|tranne/);
  });

  it.each([
    'Can I come tomorrow at 3pm?',
    "Why not tomorrow? It's good for me",
    "Can't we do Friday at 4?",
    "I don't mind, Friday is fine",
    'I need a cleaning on Friday, nothing special',
  ])('leaves "%s" alone', (text) => {
    expect(withoutRefusals(text, 'en')).toBe(text.toLowerCase());
  });
});

describe('refusesToCancel', () => {
  it.each([
    ["please don't cancel my appointment", 'en'],
    ['I never asked to cancel', 'en'],
    ['do not cancel it', 'en'],
    ['non cancellare la visita', 'it'],
    ['non ho intenzione di disdire', 'it'],
  ] as const)('is true for "%s"', (text, language) => {
    expect(refusesToCancel(text, language)).toBe(true);
  });

  it.each([
    ["I can't come on Friday, please cancel my appointment", 'en'],
    ['Cancel my appointment', 'en'],
    ["Don't cancel Friday, cancel Monday", 'en'],
    ['non posso venire, annulla la visita', 'it'],
    ['See you on Friday', 'en'],
  ] as const)('is false for "%s"', (text, language) => {
    expect(refusesToCancel(text, language)).toBe(false);
  });
});
