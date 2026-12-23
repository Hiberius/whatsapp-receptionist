import { describe, expect, it } from 'vitest';

import { answerFromBusinessFacts } from '@/server/ai/business-answers';
import { toBusinessFacts } from '@/server/ai/context';

const weekdays = [1, 2, 3, 4, 5];

function facts(locale = 'en-US') {
  return toBusinessFacts({
    tenant: { name: 'Northlight Dental', timezone: 'America/New_York' },
    config: {
      studio_name: 'Northlight Dental',
      address: '14 Alder Lane',
      city: 'Portland',
      default_locale: locale,
      currency: 'USD',
    },
    services: [
      { name: 'Teeth whitening', duration_minutes: 60, price_cents: 29000 },
      { name: 'Mouthguard', duration_minutes: 20, price_cents: 4950 },
      { name: 'Aligner consultation', duration_minutes: 30, price_cents: 0 },
      { name: 'Surgery', duration_minutes: 90, price_cents: null },
    ],
    hours: [
      ...weekdays.map((weekday) => ({ weekday, opens_at: '09:00:00', closes_at: '18:00:00' })),
      { weekday: 6, opens_at: '09:00:00', closes_at: '13:00:00' },
    ],
    now: new Date('2026-04-27T13:00:00.000Z'),
  });
}

function ask(text: string, intent: 'pricing_question' | 'opening_hours_question' | 'other') {
  return answerFromBusinessFacts({
    intent,
    text,
    language: 'en',
    locale: 'en-US',
    business: facts(),
  });
}

describe('answerFromBusinessFacts', () => {
  it('gives the price of the service the customer names', () => {
    expect(ask('how much is a whitening?', 'pricing_question')).toBe(
      'Teeth whitening is $290 and takes 60 minutes. To book it, tell me the service and the day.',
    );
    expect(ask('price for the aligner consultation?', 'pricing_question')).toContain(
      'Aligner consultation is free',
    );
  });

  it('lists the prices it knows when no service is named', () => {
    expect(ask('what are your prices?', 'pricing_question')).toBe(
      'Here are our prices:\n\nTeeth whitening: $290\nMouthguard: $49.50\nAligner consultation: free',
    );
  });

  it('groups the days that share the same hours', () => {
    expect(ask('when are you open?', 'opening_hours_question')).toBe(
      'We are open:\n\nMonday to Friday: 9:00 AM – 6:00 PM\nSaturday: 9:00 AM – 1:00 PM',
    );
  });

  it('answers in Italian, with the local format', () => {
    expect(
      answerFromBusinessFacts({
        intent: 'opening_hours_question',
        text: 'quando siete aperti?',
        language: 'it',
        locale: 'it-IT',
        business: facts('it-IT'),
      }),
    ).toBe('Siamo aperti:\n\nlunedì–venerdì: 9:00 – 18:00\nsabato: 9:00 – 13:00');
  });

  it('says nothing when the settings do not hold the answer', () => {
    const empty = { ...facts(), services: [], openingHours: [] };
    const question = { text: 'price?', language: 'en', locale: 'en-US', business: empty } as const;

    expect(answerFromBusinessFacts({ ...question, intent: 'pricing_question' })).toBeNull();
    expect(answerFromBusinessFacts({ ...question, intent: 'opening_hours_question' })).toBeNull();
    expect(ask('nice weather', 'other')).toBeNull();
  });
});
