import { normalizeText } from '@/lib/i18n/language';

const MIN_WORD_LENGTH = 4;
/** Naming the service in full always beats sharing some words with it. */
const FULL_NAME_SCORE = 100;

/**
 * Picks the service a message talks about. Returns `null` when nothing matches,
 * and also when two services match equally well: asking costs one message,
 * booking the wrong treatment costs an appointment.
 */
export function matchService<T extends { name: string }>(
  text: string,
  services: readonly T[],
  serviceQuery: string | null = null,
): T | null {
  const normalized = normalizeText(`${serviceQuery ?? ''} ${text}`);
  const words = normalized.match(/[\p{L}\d]+/gu) ?? [];
  const [best, runnerUp] = services
    .map((service) => ({ service, score: matchScore(service.name, normalized, words) }))
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score);

  if (!best || best.score === runnerUp?.score) {
    return null;
  }

  return best.service;
}

function matchScore(serviceName: string, text: string, words: readonly string[]): number {
  const name = normalizeText(serviceName);

  if (name && ` ${text.replace(/[^\p{L}\d]+/gu, ' ')} `.includes(` ${name} `)) {
    return FULL_NAME_SCORE + name.length;
  }

  return name
    .split(/[^\p{L}\d]+/u)
    .filter((word) => word.length >= MIN_WORD_LENGTH)
    .filter((word) => words.some((candidate) => sameWord(candidate, word))).length;
}

/** "cleaning" matches "clean" and "cleanings". */
function sameWord(left: string, right: string): boolean {
  if (left.length < MIN_WORD_LENGTH) {
    return false;
  }

  return left.startsWith(right) || right.startsWith(left);
}
