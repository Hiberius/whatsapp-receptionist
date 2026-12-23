import { normalizeText } from '@/lib/i18n/language';

const commands: ReadonlySet<string> = new Set([
  'stop',
  'stop all',
  'stop messages',
  'stop messaging me',
  'stop texting me',
  'stop writing to me',
  'unsubscribe',
  'unsubscribe me',
  'opt out',
  'optout',
  'remove me',
  'stop messaggi',
  'basta messaggi',
  'non scrivetemi',
  'non scrivetemi piu',
  'non contattatemi',
  'non contattatemi piu',
  'rimuovimi',
  'cancellami',
  'disiscrivimi',
]);

const politeness = /\b(?:please|pls|thanks|thank you|per favore|grazie)\b/g;

/**
 * True when the whole message is a request to stop. The word alone is not
 * enough: "can I stop by at 3?" used to unsubscribe the customer.
 */
export function isWhatsAppOptOutCommand(text: string): boolean {
  const command = normalizeText(text)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(politeness, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return commands.has(command);
}
