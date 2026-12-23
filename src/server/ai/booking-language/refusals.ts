import { normalizeText, type SupportedLanguage } from '@/lib/i18n/language';

/**
 * What a customer rules out. "I can't do 3pm" and "not today, Friday" name a
 * time only to refuse it: reading them as a wish books the wrong appointment.
 */
type RefusalLanguage = {
  /** Where one thought ends and the next one starts. */
  boundary: RegExp;
  /** A thought about a time that does not suit. */
  refusal: RegExp;
  /** "Anything but 3pm": what follows is what to avoid. */
  exception: RegExp;
  /** "Please don't cancel it", as opposed to "I can't come, please cancel it". */
  keepsAppointment: RegExp;
  cancels: RegExp;
};

const anyOf = (...patterns: readonly string[]): RegExp => new RegExp(patterns.join('|'));

const englishTime =
  '(?:\\d|today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|week|mornings?|afternoons?|evenings?|noon|midday)';
const italianTime =
  '(?:\\d|oggi|stasera|stamattina|domani|dopodomani|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|mattina|pomeriggio|sera|mezzogiorno|settimana)';

const refusalLanguages: Record<SupportedLanguage, RefusalLanguage> = {
  en: {
    boundary:
      /([,.;!?](?!\d)\s*|\s+(?=(?:but|how about|what about|maybe|instead|however|could we|can we|could i|can i|let's|rather|only)\b))/,
    refusal: anyOf(
      `(?<!why )\\bnot (?:(?:at|on|for|the|this|next|in|until|before|after|around|really) )*${englishTime}`,
      "\\b(?:i|we|he|she|they)(?: \\w+)? (?:can't|cant|cannot|can not|couldn't|won't|will not|wouldn't|don't|do not|am not|are not)\\b(?! mind)",
      "\\b(?:i'm|we're|he's|she's|they're) not\\b",
      "^(?:(?:sorry|no|nope|oh|ah|unfortunately) )*(?:can't|cant|cannot|won't)\\b(?! (?:we|you|i|it)\\b)",
      "\\b(?:doesn't|does not|don't|won't|wouldn't|isn't|aren't|is not|are not|is no|are no) (?:really |going to )?(?:work|suit|good|fit|possible|ok|okay|fine|great|ideal|convenient|an option|do|free|available)\\b",
      "\\b(?:i'm|i am|we're|we are|i'll be|i will be)(?: \\w+)? (?:busy|away|working|at work|travell?ing|on holiday|on vacation|in a meeting|unavailable|abroad)\\b",
      '\\bi(?: \\w+)? (?:work|finish|leave work|get off|start work|have (?:an? )?(?:meeting|class|work|call|lesson|exam|flight))\\b',
      '\\btoo (?:early|late|soon)\\b',
      '\\b(?:avoid|skip)\\b',
    ),
    exception:
      /\b(?:any ?(?:thing|time|day)|everything|whenever)\s+(?:but|except)\b[^,.;!?]*|\b(?:except|apart from|other than|instead of)\b[^,.;!?]*/g,
    keepsAppointment:
      /\b(?:don't|dont|do not|didn't|did not|never|not|won't|will not|wouldn't|can't|cannot|can not|no need to|rather not|without)\s+(?:(?:want|need|have|wish|mean|like|going|to|ever|please|actually|really|be|you|me|trying|ask|asked|plan|planning)\s+)*(?:cancel\w*|call(?:ing)? off)\b/g,
    cancels: /\b(?:cancel\w*|call(?:ing)? off)\b/,
  },
  it: {
    boundary:
      /([,.;!?](?!\d)\s*|\s+(?=(?:ma|pero|magari|facciamo|e se|che ne dici|si puo|meglio|piuttosto|preferisco|preferirei|quindi)\b))/,
    refusal: anyOf(
      `\\bnon (?:(?:alle|alla|al|di|il|la|le|per|prima|dopo|delle|verso|questo|questa|nel|in) )*${italianTime}`,
      '\\bnon (?:\\w+ )?(?:posso|possiamo|riesco|riusciamo|potrei|facci\\w+|va|vanno|andrebbe|voglio|vorrei|vengo|veniamo|sono (?:liber\\w|disponibil\\w|in citta))\\b',
      '\\bsono (?:\\w+ )?(?:impegnat\\w|occupat\\w|al lavoro|a lavoro|via|fuori|in ferie|in riunione|in viaggio)\\b',
      '(?<!\\b(?:il|al|dal|del) )\\blavoro\\b',
      '\\b(?:stacco|finisco)\\b',
      '\\bho (?:\\w+ )?(?:impegn\\w*|riunion\\w*|lezione|un volo)\\b',
      '\\btroppo (?:presto|tardi)\\b',
      '\\bevit\\w+\\b',
    ),
    exception:
      /\b(?:tranne|eccetto|a parte|meno che|fuorche|invece (?:di|del|della|delle|che))\b[^,.;!?]*/g,
    keepsAppointment:
      /\b(?:non|senza|mai)\s+(?:(?:mi|ti|vi|lo|la|ce|ci|voglio|vorrei|volevo|devo|dovete|deve|posso|potete|bisogna|serve|intendo|stare|di|a|piu|ancora|ho|abbiamo|intenzione|chiesto|detto)\s+)*(?:cancell\w+|annull\w+|disdi\w+|disdett\w+)\b/g,
    cancels: /\b(?:cancell\w+|annull\w+|disdi\w+|disdett\w+)\b/,
  },
};

/** The same text without the days and times the customer ruled out. */
export function withoutRefusals(text: string, language: SupportedLanguage): string {
  const { boundary, refusal, exception } = refusalLanguages[language];

  return prepare(text)
    .replace(exception, ' ')
    .split(boundary)
    .map((part) => (refusal.test(part) ? ' ' : part))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

export function containsRefusal(text: string, language: SupportedLanguage): boolean {
  return withoutRefusals(text, language) !== prepare(text);
}

/** The customer mentions canceling only to say that they do not want it. */
export function refusesToCancel(text: string, language: SupportedLanguage): boolean {
  const { keepsAppointment, cancels } = refusalLanguages[language];
  const normalized = prepare(text);
  const rest = normalized.replace(keepsAppointment, ' ');

  return rest !== normalized && !cancels.test(rest);
}

/** The dots of "3 p.m." do not end a sentence. */
function prepare(text: string): string {
  return normalizeText(text).replace(/(\d)\s?([ap])\.\s?m\b\.?/g, '$1$2m');
}
