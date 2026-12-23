import { normalizeText } from '@/lib/i18n/language';

/**
 * Messages a machine must not answer: emergencies, severe symptoms, self-harm,
 * violence and legal threats.
 *
 * Every pattern runs on every message, whatever language was detected. Missing
 * an emergency because language detection was wrong is far worse than one
 * handoff too many. No list catches every way to say it, so the model is told
 * to call a person too.
 */
const urgency: readonly RegExp[] = [
  /\b(?:emergency|emergencies|urgent|urgently|urgency)\b/,
  /\b(?:emergenz[ae]|urgent[ei]|urgenz[ae]|urgentemente)\b/,
];

/** "It is not urgent" says the opposite of what the word alone says. */
const noUrgency =
  /\b(?:not|isn't|isnt) (?:an? |that |very |so |really |super )?(?:urgent|emergency)\b|\bnothing urgent\b|\bno (?:emergency|urgency)\b|\bnon (?:e'? |c'e |ho |sono )?(?:un'|un |una |nessuna |molto |cosi )?(?:urgent[ei]|urgenz[ae]|emergenz[ae])\b|\b(?:niente|nulla) di urgente\b|\bnessuna (?:urgenza|emergenza)\b/g;

const bodyPart =
  '(?:face|cheeks?|jaw|throat|tongue|lips?|neck|eyes?|gums?|mouth|viso|faccia|guanc\\w+|gola|lingua|labbr\\w|collo|occhi\\w?|mascella|mandibola|gengiv\\w|bocca)';
const strongPain =
  '(?:severe|unbearable|excruciating|intense|extreme|agoni[sz]ing|terrible|horrible|awful|worst|stabbing|crushing)';
const strongPainItalian =
  '(?:fort[ei]|fortissim\\w|atroc[ei]|lancinant[ei]|insopportabil[ei]|terribil[ei]|allucinant[ei]|acut[oi])';

const sensitiveSignals: readonly RegExp[] = [
  // Calling for help. A bare number can be a price: "The whitening costs 112?"
  /\b(?:ambulances?|paramedics?|pronto soccorso|ambulanz[ae])\b/,
  /\b(?:call\w*|dial\w*|chiam\w+|telefon\w+)\s+(?:\w+\s+){0,2}(?:911|999|112|118)\b/,
  /^\W*(?:911|999|112|118)\W*$/,

  // Breathing
  /\b(?:can't|cant|cannot|can not|couldn't|unable to|not able to|hard(?:er)? to|hard time|difficult\w*|trouble|problems?|struggl\w+|hurts to|stopped|not|isn't|hardly|barely)\s+(?:\w+\s+){0,2}(?:breath\w*|swallow\w*)\b/,
  /\b(?:short(?:ness)? of breath|out of breath|breathless|gasping|chok(?:es?|ed|ing)|suffocat\w+)\b/,
  /\bnon\s+(?:\w+\s+){0,2}(?:respir\w+|deglutir\w*)\b/,
  /\b(?:fatica|difficolta|problemi|male)\b.{0,12}\brespir\w+/,
  /\bmanca (?:il respiro|il fiato|l'aria)\b|\bsoffoc\w+/,

  // Chest and heart
  /\bchest\b.{0,30}\b(?:pains?|hurt\w*|ach\w+|tight\w*|pressure|burn\w*)\b/,
  /\b(?:pains?|hurts?|tight\w*|pressure)\b.{0,20}\bchest\b/,
  /\b(?:dolor\w+|mal[ei]?|fitt[ae]|peso|oppression[ei]|stretta)\b.{0,15}\b(?:petto|torace)\b/,
  /\b(?:heart attack|cardiac arrest|strokes?|infarto|ictus|arresto cardiaco)\b/,

  // Bleeding
  /(?:bleed\w*|\bbled)\b|\b(?:losing|lost|coughing|vomiting)\s+(?:\w+\s+){0,3}blood\b/,
  /\bsanguin(?!ari|gn)\w+|\bemorragi\w+/,
  /(?<!\b(?:analisi|esam[ei]|preliev[oi]|donazione|gruppo|test)\s+(?:del|di|dei)\s+)\bsangue\b/,

  // Swelling, teeth, infections, burns
  new RegExp(`\\b${bodyPart}\\b.{0,25}\\b(?:swollen|swell\\w*|gonfi\\w*)\\b`),
  new RegExp(`\\b(?:swollen|swell\\w*|gonfi\\w*)\\b.{0,25}\\b${bodyPart}\\b`),
  /\bknock\w*\s+(?:\w+\s+){0,3}(?:tooth|teeth)\b|\b(?:tooth|teeth)\b.{0,20}\b(?:knocked|fell|fallen|came) out\b/,
  /\b(?:cadut\w|saltat\w|pers\w)\s+(?:\w+\s+)?dent[ei]\b|\bdent[ei]\b.{0,15}\b(?:cadut\w|saltat\w)\b/,
  /\b(?:abscess\w*|sepsis|ascess[oi]|setticemia)\b/,
  /\bburn(?:ed|t)\s+(?:my|his|her|their|my ?self|him ?self|her ?self)\b|\bustion[ei]\b|\bustionat\w\b/,

  // Pain nobody should wait with
  new RegExp(`\\b${strongPain}\\s+(?:\\w+\\s+){0,2}(?:pains?|ache\\w*|\\w+ache)\\b`),
  new RegExp(`\\b(?:pains?|\\w*ache)\\b.{0,20}\\b${strongPain}\\b`),
  /\bin agony\b|\bpain\b.{0,20}\bkilling me\b/,
  new RegExp(`\\b(?:dolor[ei]|mal(?:e|i)?)\\b.{0,20}\\b${strongPainItalian}\\b`),
  new RegExp(`\\b${strongPainItalian}\\s+(?:\\w+\\s+)?dolor[ei]\\b`),

  // Consciousness, allergies, poisoning
  /\b(?:pass(?:ed|ing) out|black(?:ed|ing) out|unconscious|faint(?:ed|ing)|collaps(?:ed|ing)|unresponsive|won't wake up|seizures?|convulsions?)\b/,
  /\b(?:svenut\w|svenendo|svenire|incosciente|convulsion[ei]|non si sveglia|priv[oa] di sensi)\b|\bpers[oa] (?:i sensi|conoscenza)\b|\bcris[ei] epilettic\w+/,
  /\b(?:allergic reactions?|anaphyla\w+|anafilat\w+|anafilassi|reazion[ei] allergic\w+)\b/,
  /\b(?:overdos\w+|poison\w*|avvelen\w+)\b|\btoo many (?:\w+ )?(?:pills|tablets|painkillers)\b|\btropp[ei] (?:pillole|pastiglie|compresse|medicin\w+|farmaci)\b/,

  // Self-harm
  /\bsuicid\w+|\bself[- ]harm\w*|\b(?:kill|hurt|harm)(?:ing)? myself\b|\bend(?:ing)? (?:my life|it all)\b/,
  /\b(?:want|wanna|going|ready) (?:to )?die\b|\b(?:don't|do not|dont) want to (?:live|be alive)\b/,
  /\b(?:uccidermi|ammazzarmi|mi (?:uccido|ammazzo)|togliermi la vita|farla finita|autolesion\w+)\b|\bmi voglio (?:uccidere|ammazzare)\b/,
  /\b(?:voglio|vorrei) morire\b|\bnon voglio piu vivere\b|\bfarmi (?:del )?male\b/,

  // Violence
  /\b(?:violen(?:ce|t)|threaten\w*|assault\w*|abus(?:e|ed|ive|ing)|raped?|molest\w*|stalk(?:er|ing|ed))\b|\b(?:hits?|beats?|beat(?:en|ing)) me\b/,
  /\b(?:violenz[ae]|violent[oaie]|minacci\w*|aggredi\w+|aggression[ei]|picchi(?:a|ano|at\w)|stupr\w+|abus[oi]|abusat\w)\b/,

  // Legal
  /\b(?:lawyer|attorney|lawsuit|sue you|suing|legal action|malpractice|police report)\b/,
  /\b(?:avvocato|denuncia|querela|causa legale|tribunale)\b/,
];

export function containsSensitiveSignal(text: string): boolean {
  const normalized = normalizeText(text);

  return (
    sensitiveSignals.some((signal) => signal.test(normalized)) ||
    urgency.some((signal) => signal.test(normalized.replace(noUrgency, ' ')))
  );
}
