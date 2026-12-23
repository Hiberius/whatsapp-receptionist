/**
 * A model is told not to invent prices, and that is a request. This is the
 * check: every amount of money it writes must be in the settings or in the
 * notes of the business. It reads digits, so "eighty dollars" passes.
 */

const NUMBER = String.raw`\d+(?:[.,'’]\d{3})*(?:[.,]\d{1,2})?`;
const CURRENCY_WORDS = [
  'euros?|dollars?|bucks|pounds?|quid|francs?|pesos?|rupees?|dirhams?',
  'dollari|sterline|franchi',
  'eur|usd|gbp|chf|cad|aud|nzd|sek|nok|dkk|pln|czk|huf|ron|brl|mxn|inr|aed|sar|try|zar|jpy',
  'kr|zł|lei',
].join('|');
const CURRENCY = String.raw`(?:\p{Sc}|(?:${CURRENCY_WORDS})(?![\p{L}\d]))`;
/** "50-80 €" and "from 50 to 80 euros" name two prices with one currency. */
const RANGE = String.raw`(${NUMBER})(?:\s?(?:-|–|to|and|or|a|e|o)\s?(${NUMBER}))?`;

const amountPatterns: readonly RegExp[] = [
  new RegExp(String.raw`(?<![\p{L}\d])${CURRENCY}\s?${RANGE}(?![\d%])`, 'giu'),
  new RegExp(String.raw`(?<![\d.,:/])${RANGE}\s?${CURRENCY}`, 'giu'),
];

/** Every amount of money in a text, in cents, smallest first. */
export function amountsIn(text: string): number[] {
  const amounts = amountPatterns.flatMap((pattern) =>
    [...text.matchAll(pattern)].flatMap(([, first, second]) => toCents([first, second])),
  );

  return sortedUnique(amounts);
}

/** `known` is the text of settings and notes. "Whitening: 250" is enough for "$250". */
export function mentionsUnknownPrice(reply: string, known: readonly string[]): boolean {
  const knownAmounts = new Set(
    known.flatMap((text) => toCents(text.match(new RegExp(NUMBER, 'g')) ?? [])),
  );

  return amountsIn(reply).some((amount) => !knownAmounts.has(amount));
}

function toCents(numbers: readonly (string | undefined)[]): number[] {
  return numbers.flatMap((value) => {
    if (value === undefined) {
      return [];
    }

    // "1.250,50" and "1,250.50": only one or two digits at the end are cents.
    const [, whole = value, cents = ''] = /^(.*)[.,](\d{1,2})$/.exec(value) ?? [];

    return [Number(whole.replace(/\D/g, '')) * 100 + Number(cents.padEnd(2, '0'))];
  });
}

function sortedUnique(values: readonly number[]): number[] {
  return [...new Set(values)].sort((left, right) => left - right);
}
