import { describe, expect, it } from 'vitest';

import { detectLanguage } from '@/lib/i18n/language';

describe('detectLanguage', () => {
  it.each([
    'I cannot breathe',
    "can't make it",
    'my face hurts',
    "there's a problem, help",
    'he was here yesterday',
    'Can I come tomorrow?',
  ])('hears English in "%s"', (text) => {
    expect(detectLanguage(text)).toBe('en');
  });

  it.each([
    'non riesco a respirare',
    'aiuto, sto male',
    "c'è qualcuno?",
    'mio figlio ha dolore',
    'non lo so',
    'posso venire domani?',
  ])('hears Italian in "%s"', (text) => {
    expect(detectLanguage(text)).toBe('it');
  });

  it.each(['ok', '2', '15/05', 'no', 'pilates', 'Mario'])('takes no guess on "%s"', (text) => {
    expect(detectLanguage(text)).toBeNull();
  });
});
