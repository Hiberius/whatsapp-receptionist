import { describe, expect, it } from 'vitest';

import { amountsIn, mentionsUnknownPrice } from '@/server/ai/price-check';

describe('amountsIn', () => {
  it.each([
    ['A cleaning is $80.', [8000]],
    ['It costs 80 euros', [8000]],
    ['costa 80,00 €', [8000]],
    ['€1,250.50 in total', [125050]],
    ['1.250,50 EUR', [125050]],
    ['CHF 90.00', [9000]],
    ['between €50 and €80', [5000, 8000]],
    ['from 50 to 80 dollars', [5000, 8000]],
    ['50-80€', [5000, 8000]],
    ['about 100 bucks', [10000]],
  ])('reads "%s"', (text, cents) => {
    expect(amountsIn(text)).toEqual(cents);
  });

  it.each([
    'It takes 45 minutes, on April 28 at 3:00 PM.',
    'Call us at 202 555 0101',
    'We are at 80 Main Street',
    'You can choose 1, 2 or 3',
  ])('finds no money in "%s"', (text) => {
    expect(amountsIn(text)).toEqual([]);
  });
});

describe('mentionsUnknownPrice', () => {
  const known = ['$80.00', 'Whitening: 250, consultation $30. Parking costs 2.50 an hour.'];

  it.each([
    'A cleaning is $80 and whitening is $250.',
    'Parking is $2.50 an hour',
    'See you on Tuesday at 3 PM',
  ])('lets "%s" through', (reply) => {
    expect(mentionsUnknownPrice(reply, known)).toBe(false);
  });

  it.each([
    'A crown is around $900.',
    'With your discount it is $70',
    'Two cleanings are 160 dollars',
  ])('stops "%s"', (reply) => {
    expect(mentionsUnknownPrice(reply, known)).toBe(true);
  });
});
