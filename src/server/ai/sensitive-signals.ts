import { normalizeText } from '@/lib/i18n/language';

/**
 * Messages a machine must not answer: emergencies, severe symptoms, self-harm,
 * violence and legal threats.
 *
 * Every pattern runs on every message, whatever language was detected. Missing
 * an emergency because language detection was wrong is far worse than one
 * handoff too many.
 */
const sensitiveSignals: readonly RegExp[] = [
  // Emergencies
  /\b(emergency|emergencies|urgent|urgently|ambulance|paramedics?|911|999|112|118)\b/,
  /\b(emergenza|urgente|urgenza|pronto soccorso|ambulanza)\b/,
  // Severe symptoms
  /\b(severe pain|unbearable pain|chest pain|heavy bleeding|bleeding|can'?t breathe|cannot breathe|trouble breathing|passed out|unconscious|fainted|overdose|allergic reaction|stroke|seizure|heart attack)\b/,
  /\b(dolore forte|sanguina|sangue|non respiro|svenuto|svenuta)\b/,
  // Self-harm and violence
  /\b(suicide|suicidal|kill myself|hurt myself|harm myself|end my life|self[- ]harm|violence|threatening me|abuse)\b/,
  /\b(suicidio|suicidarmi|farmi del male|violenza|minaccia)\b/,
  // Legal
  /\b(lawyer|attorney|lawsuit|sue you|suing|legal action|malpractice|police report)\b/,
  /\b(avvocato|denuncia|querela|causa legale|tribunale)\b/,
];

export function containsSensitiveSignal(text: string): boolean {
  const normalized = normalizeText(text);

  return normalized.length > 0 && sensitiveSignals.some((signal) => signal.test(normalized));
}
