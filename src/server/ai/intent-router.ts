import {
  detectLanguage,
  languageFromLocale,
  normalizeText,
  supportedLanguages,
  type SupportedLanguage,
} from '@/lib/i18n/language';
import type { AiUsageMetadata } from '@/server/ai/costs';

export const intentCategories = [
  'booking_request',
  'reschedule_request',
  'cancellation_request',
  'pricing_question',
  'opening_hours_question',
  'human_handoff',
  'other',
] as const;

export type IntentCategory = (typeof intentCategories)[number];

export type IntentClassificationInput = {
  text: string;
  locale?: string;
};

export type IntentClassification = {
  intent: IntentCategory;
  confidence: number;
  matchedSignals: string[];
  aiUsage?: AiUsageMetadata;
};

export interface IntentClassifier {
  classify(input: IntentClassificationInput): Promise<IntentClassification>;
}

type IntentRule = {
  intent: IntentCategory;
  signals: RegExp[];
  confidence: number;
  minMatches?: number;
};

const englishWhen =
  /\b(today|tonight|tomorrow|this week|next week|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday|morning|afternoon|evening|\d{1,2}\s?(?:am|pm)|\d{1,2}:\d{2}|\d{1,2}(?:st|nd|rd|th))\b/;
const englishAppointment =
  /\b(appointments?|appt|booking|reservation|visit|session|class|lesson|slot|check-?up|cleaning|haircut)\b/;

const englishService =
  'check-?up|cleaning|filling|whitening|consultation|session|treatment|haircut|trim|massage|facial|class|lesson';

/**
 * The first rule that matches wins, so the order is a priority: "move my Friday
 * appointment" must not be read as a new booking just because it says
 * "appointment".
 */
const intentRules: Record<SupportedLanguage, IntentRule[]> = {
  en: [
    {
      intent: 'reschedule_request',
      confidence: 0.89,
      signals: [/\b(reschedul\w*|re-schedul\w*|postpone|push back|bring forward)\b/],
    },
    {
      intent: 'reschedule_request',
      confidence: 0.86,
      minMatches: 2,
      signals: [
        /\b(move|moving|change|changing|switch|shift|swap)\b/,
        new RegExp(`${englishAppointment.source}|${englishWhen.source}`),
      ],
    },
    {
      intent: 'cancellation_request',
      confidence: 0.9,
      minMatches: 2,
      signals: [
        /\b(cancel|cancelling|canceling|call off)\b/,
        new RegExp(`${englishAppointment.source}|${englishWhen.source}|\\b(it|mine)\\b`),
      ],
    },
    {
      intent: 'human_handoff',
      confidence: 0.86,
      signals: [
        /\b(human|real person|actual person|operator|representative|call me back|give me a call|ring me)\b/,
        /\b(refund|money back|overcharged|charged (?:me )?(?:twice|too much|wrong\w*)|complaint|complain)\b/,
        /\b(speak|talk|chat)\s+(?:to|with)\s+(?:an?|the|your|some)?\s*(?:person|someone|somebody|one|staff|team|manager|receptionist|doctor|dentist|owner)\b/,
        // "Can I talk to Sarah?": any name counts, except "you" and the customer's own people.
        /\b(?:can|could|may|want|like|need|prefer|let me|rather)\b.{0,20}\b(?:speak|talk|chat)\s+(?:to|with)\s+(?!(?:you|u|my|him|her|them|it)\b)\w/,
        /\b(?:anyone|anybody|someone|somebody)\b.{0,20}\b(?:speak|talk) (?:to|with)\b/,
        /\bis (?:anyone|anybody|someone|somebody) (?:there|around)\b(?! (?:on|at|for|to)\b)|\bput me through\b/,
      ],
    },
    {
      intent: 'pricing_question',
      confidence: 0.82,
      signals: [/\b(how much|prices?|pricing|costs?|fees?|rates|quote|charge|charges|expensive)\b/],
    },
    {
      intent: 'opening_hours_question',
      confidence: 0.82,
      signals: [
        /\b(opening (?:hours|times?)|business hours|working hours|your hours|what hours|closing time)\b/,
        /\b(?:are|is|when|what time|do|until when)\b.{0,24}\b(?:open|opens|close|closes|closed)\b(?!\s+(?:slots?|appointments?))/,
      ],
    },
    {
      intent: 'booking_request',
      confidence: 0.88,
      signals: [
        /\b(book|booking|schedule|reserve|appointments?|availability|available|slots?|openings?|fit me in|squeeze me in|come in|get in)\b/,
      ],
    },
    {
      intent: 'booking_request',
      confidence: 0.8,
      minMatches: 2,
      signals: [
        /\b(want|need|would like|i'd like|looking for|can i|could i|can you do|could you do|what about|how about|do you have|have you got|anything|any chance)\b/,
        englishWhen,
      ],
    },
    {
      // "I need a check-up", with no day yet: the booking flow asks for it.
      intent: 'booking_request',
      confidence: 0.8,
      signals: [
        new RegExp(
          `\\b(?:need|want|would like|i'd like|looking for)\\s+(?:to (?:have|get)\\s+)?(?:an?|another|my)\\s+(?:[\\w-]+\\s+){0,2}(?:${englishService})\\b`,
        ),
      ],
    },
  ],
  it: [
    {
      intent: 'reschedule_request',
      confidence: 0.89,
      minMatches: 2,
      signals: [
        /\b(spostare|sposto|cambiare|cambio|modificare|rimandare|anticipare)\b/,
        /\b(appuntamento|prenotazione|visita)\b/,
      ],
    },
    {
      intent: 'cancellation_request',
      confidence: 0.9,
      minMatches: 2,
      signals: [
        /\b(cancell(?:are|o|a|i|ate|ami|atemi)|annull(?:are|o|a|i|ate|ami|atemi)|disd(?:ire|ico|ici|ite|etta))\b/,
        /\b(appuntament[oi]|prenotazion[ei]|visit[ae]|sedut[ae]|lezion[ei])\b/,
      ],
    },
    {
      intent: 'human_handoff',
      confidence: 0.86,
      signals: [/\b(rimborso|rimborsare|reclamo|lamentela)\b/],
    },
    {
      intent: 'pricing_question',
      confidence: 0.82,
      signals: [/\b(prezzo|costo|costa|tariffa|listino|quanto viene)\b/],
    },
    {
      intent: 'opening_hours_question',
      confidence: 0.82,
      signals: [/\b(orari|aperti|aperto|chiusi|chiuso|quando aprite)\b/],
    },
    {
      intent: 'human_handoff',
      confidence: 0.86,
      signals: [
        /\b(operatore|umano|segreteria|assistente reale|persona (?:vera|reale|umana))\b/,
        /(?<!\bper (?:una|la|un'altra) )\bpersona\b/,
        /\bparlare con (?!(?:te|mi[ao]|miei|lui|lei)\b)\w/,
        /\bc'e qualcuno\b|\bmi pass(?:i|a|ate)\b|\b(?:chiamatemi|richiamatemi)\b|\bmi (?:chiamate|telefonate|richiam(?:i|a|ate))\b/,
      ],
    },
    {
      intent: 'booking_request',
      confidence: 0.88,
      signals: [
        /\b(prenotare|prenoto|fissare|appuntamento|visita|disponibilita|posto)\b/,
        /\b(domani|oggi|settimana|orario|data|quando|slot)\b/,
      ],
    },
  ],
};

/**
 * "If I cancel tomorrow, do you charge me?" is a question. Reading it as an
 * order would cancel a real appointment.
 */
const hypotheticalCancellation: Record<SupportedLanguage, RegExp> = {
  en: /\b(?:if|when|before)\s+(?:i|we)\s+(?:\w+\s+){0,2}cancel|\bcancell?(?:ation|ing)\s+(?:policy|fee|charge)|\b(?:can|could|may) i (?:still )?cancel\b.*\b(?:free|later|until|charge|fee)\b/,
  it: /\bse\s+(?:\w+\s+){0,2}(?:cancello|annullo|disdico|cancellassi|annullassi|disdicessi)\b/,
};

export class RuleBasedIntentClassifier implements IntentClassifier {
  async classify(input: IntentClassificationInput): Promise<IntentClassification> {
    const text = normalizeText(input.text);

    if (!text) {
      return { intent: 'other', confidence: 0.2, matchedSignals: [] };
    }

    for (const language of languagesToTry(input)) {
      const classification = classifyIn(language, text);

      if (classification) {
        return classification;
      }
    }

    return { intent: 'other', confidence: 0.45, matchedSignals: [] };
  }
}

/** One language when the text is clear about it, every language when it is not. */
function languagesToTry(input: IntentClassificationInput): SupportedLanguage[] {
  const detected = detectLanguage(input.text);

  if (detected) {
    return [detected];
  }

  const preferred = languageFromLocale(input.locale);

  return [preferred, ...supportedLanguages.filter((language) => language !== preferred)];
}

function classifyIn(language: SupportedLanguage, text: string): IntentClassification | null {
  const isHypothetical = hypotheticalCancellation[language].test(text);

  for (const rule of intentRules[language]) {
    if (rule.intent === 'cancellation_request' && isHypothetical) {
      continue;
    }

    const matchedSignals = rule.signals
      .filter((signal) => signal.test(text))
      .map((signal) => signal.source);

    if (matchedSignals.length >= (rule.minMatches ?? 1)) {
      const bonus = Math.min(0.08, matchedSignals.length * 0.03);

      return {
        intent: rule.intent,
        confidence: roundConfidence(rule.confidence + bonus),
        matchedSignals,
      };
    }
  }

  return null;
}

function roundConfidence(value: number): number {
  return Math.round(Math.min(value, 0.99) * 100) / 100;
}
