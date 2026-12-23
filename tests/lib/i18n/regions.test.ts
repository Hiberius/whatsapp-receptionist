import { describe, expect, it } from 'vitest';

import { CURRENCY_CHOICES, currencyForLocale, LOCALE_CHOICES } from '@/lib/i18n/regions';

describe('currencyForLocale', () => {
  it('proposes a currency on the list for every language on the list', () => {
    const currencies = CURRENCY_CHOICES.map(({ value }) => value);

    for (const { value } of LOCALE_CHOICES) {
      expect(currencies, value).toContain(currencyForLocale(value));
    }
    expect(currencyForLocale('en-GB')).toBe('GBP');
    expect(currencyForLocale('it-IT')).toBe('EUR');
  });
});
