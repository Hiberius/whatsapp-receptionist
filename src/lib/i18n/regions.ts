/** Choices for the language, currency and time zone of a business. */
export interface RegionChoice {
  readonly value: string;
  readonly label: string;
}

/** The assistant speaks English and Italian. The country decides dates and prices. */
export const LOCALE_CHOICES: readonly RegionChoice[] = [
  { value: 'en-US', label: 'English (United States)' },
  { value: 'en-GB', label: 'English (United Kingdom)' },
  { value: 'en-IE', label: 'English (Ireland)' },
  { value: 'en-CA', label: 'English (Canada)' },
  { value: 'en-AU', label: 'English (Australia)' },
  { value: 'en-IN', label: 'English (India)' },
  { value: 'en-MT', label: 'English (Malta)' },
  { value: 'it-IT', label: 'Italian (Italy)' },
  { value: 'it-CH', label: 'Italian (Switzerland)' },
];

const CURRENCY_BY_COUNTRY: Readonly<Record<string, string>> = {
  US: 'USD',
  GB: 'GBP',
  IE: 'EUR',
  CA: 'CAD',
  AU: 'AUD',
  IN: 'INR',
  MT: 'EUR',
  IT: 'EUR',
  CH: 'CHF',
};

/** What a business in that country most likely charges in. */
export function currencyForLocale(locale: string): string {
  return CURRENCY_BY_COUNTRY[new Intl.Locale(locale).region ?? ''] ?? 'USD';
}

/** Prices are stored in hundredths, so currencies without decimals stay out. */
const CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'CAD',
  'AUD',
  'NZD',
  'CHF',
  'INR',
  'SGD',
  'AED',
  'ZAR',
  'NGN',
  'KES',
  'BRL',
  'MXN',
  'SEK',
  'NOK',
  'DKK',
  'PLN',
] as const;

export const CURRENCY_CHOICES: readonly RegionChoice[] = CURRENCIES.map((code) => ({
  value: code,
  label: `${new Intl.DisplayNames('en', { type: 'currency' }).of(code) ?? code} (${code})`,
}));

export function listTimezones(): readonly string[] {
  const zones = Intl.supportedValuesOf('timeZone');

  return zones.includes('UTC') ? zones : ['UTC', ...zones];
}
