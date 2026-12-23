/**
 * Languages the deterministic engine can read and write.
 *
 * Claude replies in whatever language the customer uses. This list is about the
 * code paths that must work without a model: intents, dates, times and the
 * booking flow messages.
 */
export const supportedLanguages = ['en', 'it'] as const;

export type SupportedLanguage = (typeof supportedLanguages)[number];

export const DEFAULT_LANGUAGE: SupportedLanguage = 'en';
export const DEFAULT_LOCALE = 'en-US';
export const DEFAULT_TIMEZONE = 'UTC';
export const DEFAULT_CURRENCY = 'EUR';
export const DEFAULT_ASSISTANT_NAME = 'Ava';

const defaultLocaleByLanguage: Record<SupportedLanguage, string> = {
  en: 'en-US',
  it: 'it-IT',
};

/**
 * Words that belong to one language only. Tokens spelled the same in both
 * ("a", "in", "no", "ok", "come", "data", "visita/visit") are left out on
 * purpose: they would vote for the wrong side.
 */
const languageMarkers: Record<SupportedLanguage, ReadonlySet<string>> = {
  en: new Set(
    `the an is are am i'm i'd i'll it's my your you we to for of on at with this that what when where how much many
     can could would will do does have has need want like get please thanks thank hi hello hey yes yep yeah sure sorry
     and or but not any some more he she they his her our there there's here was were been had just still about because
     can't cannot don't doesn't didn't won't isn't aren't haven't i've you're we're
     help hurts hurt pain breathe tooth teeth
     today tonight tomorrow morning afternoon evening noon midday midnight week weeks day days next after before around
     monday tuesday wednesday thursday friday saturday sunday january february march april may june july august
     september october november december
     book booking schedule reschedule cancel move change confirm appointment appointments slot slots available
     price prices cost costs open closed hours human person someone operator urgent emergency
     first second third one two three four five six seven eight nine ten eleven twelve pm`.split(
      /\s+/,
    ),
  ),
  it: new Set(
    `il lo la gli le un una uno del della delle dei degli di al alla alle allo dal dalla dalle nel nella per con che chi
     sono sei vorrei voglio posso puoi potete avete avrei ho hai mi ti ci vi si e anche ma oppure quando quanto quale quali dove
     grazie ciao salve buongiorno buonasera pomeriggio mattina mattino sera stasera stamattina oggi domani dopodomani
     settimana settimane giorno giorni prossima prossimo dopo prima verso entro ore mezzogiorno mezzanotte
     lunedi martedi mercoledi giovedi venerdi sabato domenica gennaio febbraio marzo aprile maggio giugno luglio agosto
     settembre ottobre novembre dicembre
     prenotare prenoto prenotazione appuntamento visita spostare sposta cambiare annullare annulla disdire cancellare
     confermo conferma va bene perfetto prezzo costa costo tariffa listino orari aperti aperto chiusi chiuso
     persona operatore umano segreteria urgente emergenza primo secondo terzo due tre quattro cinque sette otto nove
     dieci undici dodici non ha hanno sto sta stiamo mio mia miei mie questo questa c'e perche piu molto riesco
     aiuto dolore dente denti respirare qualcuno`.split(/\s+/),
  ),
};

export function isSupportedLanguage(value: unknown): value is SupportedLanguage {
  return typeof value === 'string' && (supportedLanguages as readonly string[]).includes(value);
}

export function languageFromLocale(locale: string | null | undefined): SupportedLanguage {
  const prefix = locale?.trim().toLowerCase().split(/[-_]/)[0];

  return isSupportedLanguage(prefix) ? prefix : DEFAULT_LANGUAGE;
}

/** Returns `null` when the text carries no evidence ("ok", "2", "15/05"). */
export function detectLanguage(text: string): SupportedLanguage | null {
  const tokens = normalizeText(text).match(/[\p{L}']+/gu) ?? [];
  const score = (language: SupportedLanguage): number =>
    tokens.filter((token) => languageMarkers[language].has(token)).length;
  const english = score('en') + (/\d\s?(?:am|pm)\b/.test(normalizeText(text)) ? 1 : 0);
  const italian = score('it');

  if (english === italian) {
    return null;
  }

  return english > italian ? 'en' : 'it';
}

/**
 * Locale used to print dates. The tenant locale wins when it matches the
 * language of the reply, so an en-GB studio does not get US-style dates.
 */
export function formattingLocale(
  language: SupportedLanguage,
  tenantLocale?: string | null,
): string {
  return tenantLocale && tenantLocale.toLowerCase().startsWith(language)
    ? tenantLocale
    : defaultLocaleByLanguage[language];
}

/** Only US-style locales write the month first. */
export function writesMonthFirst(locale: string | null | undefined): boolean {
  return /^en[-_]us$/i.test(locale?.trim() ?? '');
}

/** Lowercase, no accents, straight apostrophes, single spaces. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
