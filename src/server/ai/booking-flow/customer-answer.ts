import { normalizeText, type SupportedLanguage } from '@/lib/i18n/language';

/** How a customer answers a numbered list. */
export type CustomerAnswer =
  | { kind: 'number'; value: number }
  | { kind: 'yes' }
  /** "None of these": wants other options. */
  | { kind: 'no' }
  /** "Never mind": wants to stop here. */
  | { kind: 'drop' }
  | { kind: 'none' };

/**
 * What we asked. "ok, cancel it" confirms a cancellation, but as an answer to
 * "which time suits you?" it must never book anything.
 */
export type Question = 'pick' | 'move' | 'cancel';

type AnswerLanguage = {
  /** Words that can surround a choice without changing it: "ok, I'll take the 2nd one". */
  filler: ReadonlySet<string>;
  verbs: Readonly<Record<Question, ReadonlySet<string>>>;
  yes: ReadonlySet<string>;
  numbers: Readonly<Record<string, number>>;
  no: RegExp;
  drop: RegExp;
  existingAppointment: RegExp;
};

const words = (list: string): ReadonlySet<string> => new Set(list.trim().split(/\s+/));

const answerLanguages: Record<SupportedLanguage, AnswerLanguage> = {
  en: {
    filler: words(`
      ok okay k yes yeah yep yup sure please pls thanks thank you no i i'll ill i'd id i'm im we we'll
      like want take pick choose prefer go going with for let's lets do the a option number nr slot time
      choice confirm confirmed book it that this one's works work is fine good great
      perfect sounds my appointment would will be have can could me then just hi hello`),
    verbs: { pick: words('book'), move: words('move change switch'), cancel: words('cancel') },
    yes: words(
      'ok okay k yes yeah yep yup sure perfect great confirm confirmed fine good works book',
    ),
    numbers: {
      first: 1,
      '1st': 1,
      second: 2,
      '2nd': 2,
      two: 2,
      third: 3,
      '3rd': 3,
      three: 3,
      fourth: 4,
      '4th': 4,
      four: 4,
      fifth: 5,
      '5th': 5,
      five: 5,
    },
    no: /^(?:no|nope|nah)\b|\bnone of\b|\bneither\b|\bsomething else\b|\b(?:another|a different|any other|other) (?:days?|times?|slots?|options?)\b|\b(?:can't|cannot|can not) (?:make|do)\b|\b(?:doesn't|don't|won't) work\b/,
    drop: /\bnever ?mind\b|\bforget (?:it|about it)\b|\bleave it\b|\bdon't bother\b|\bchanged my mind\b/,
    existingAppointment:
      /\b(?:my|existing|current|other) (?:\w+ )?(?:appointment|booking|visit|session)\b|\b(?:appointment|booking) (?:on|at|for|of|from|i have)\b/,
  },
  it: {
    filler: words(`
      ok okay si certo va bene benissimo perfetto confermo conferma grazie per favore no
      il lo la l' le quello quella numero opzione orario slot prendo vorrei voglio scelgo preferisco
      prenota prenotami prenoto blocca facciamo con mi e' allora dai ciao`),
    verbs: {
      pick: words('prenota'),
      move: words('sposta spostalo spostala cambia'),
      cancel: words('annulla annullalo annullala cancella disdici'),
    },
    yes: words(
      'ok okay si certo bene benissimo perfetto confermo conferma prendo prenota prenoto blocca',
    ),
    numbers: {
      uno: 1,
      primo: 1,
      prima: 1,
      due: 2,
      secondo: 2,
      seconda: 2,
      tre: 3,
      terzo: 3,
      terza: 3,
      quattro: 4,
      quarto: 4,
      quarta: 4,
      cinque: 5,
      quinto: 5,
      quinta: 5,
    },
    no: /^no\b|\bnessun[oa]?\b|\bnon (?:posso|riesco|va bene|vanno bene)\b|\baltr[oiae] (?:giorn\w+|orari\w*|date?|opzion\w+)\b/,
    drop: /\blascia(?:mo)? (?:stare|perdere)\b|\bnon importa\b|\bfa niente\b|\bho cambiato idea\b|\bcome non detto\b/,
    existingAppointment:
      /\b(?:mio|mia|altro|altra) (?:\w+ )?(?:appuntamento|prenotazione|visita|seduta)\b|\b(?:appuntamento|prenotazione) (?:di|del|delle|che ho)\b/,
  },
};

/**
 * Reads the answer to a numbered list. It accepts a number only when nothing
 * else in the message carries meaning: "3" and "ok, the third one" are choices,
 * "3:30", "at 3" and "me and 2 friends" are not.
 */
export function readCustomerAnswer(
  text: string,
  language: SupportedLanguage,
  question: Question,
): CustomerAnswer {
  const pack = answerLanguages[language];
  const normalized = normalizeText(text);

  if (pack.drop.test(normalized)) {
    return { kind: 'drop' };
  }

  const tokens = tokenize(normalized);
  const meaningful = tokens.filter(
    (token) => !pack.filler.has(token) && !pack.verbs[question].has(token),
  );
  const value = singleNumber(meaningful, pack.numbers);

  if (value !== null) {
    return { kind: 'number', value };
  }

  if (pack.no.test(normalized)) {
    return { kind: 'no' };
  }

  const onlyFillerLeft = meaningful.every((token) => token === 'one');

  return onlyFillerLeft && tokens.some((token) => pack.yes.has(token))
    ? { kind: 'yes' }
    : { kind: 'none' };
}

/** True when the text talks about an appointment that exists, not about the times on offer. */
export function mentionsExistingAppointment(text: string, language: SupportedLanguage): boolean {
  return answerLanguages[language].existingAppointment.test(normalizeText(text));
}

function tokenize(normalized: string): string[] {
  return normalized
    .split(' ')
    .map((token) => token.replace(/^[#("'«]+|[.,;!?)"'»]+$/g, ''))
    .filter((token) => token.length > 0);
}

function singleNumber(tokens: string[], numbers: Readonly<Record<string, number>>): number | null {
  // "the second one": here "one" is a noun. Alone ("one", "option one") it is a number.
  const withoutNoun = tokens.length > 1 ? tokens.filter((token) => token !== 'one') : tokens;
  const [token, ...others] = withoutNoun;

  if (!token || others.length > 0) {
    return null;
  }

  if (/^\d{1,2}$/.test(token)) {
    return Number(token);
  }

  if (token === 'one') {
    return 1;
  }

  return numbers[token] ?? null;
}
