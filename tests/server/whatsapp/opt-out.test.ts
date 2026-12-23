import { describe, expect, it } from 'vitest';

import { isWhatsAppOptOutCommand } from '@/server/whatsapp/opt-out';

describe('isWhatsAppOptOutCommand', () => {
  it.each([
    'STOP',
    'Stop.',
    'please stop',
    'unsubscribe',
    'Stop messaging me!',
    'basta messaggi',
    'Non contattatemi più, grazie',
  ])('unsubscribes on "%s"', (text) => {
    expect(isWhatsAppOptOutCommand(text)).toBe(true);
  });

  it.each([
    'Can I stop by tomorrow at 3?',
    'Is there a bus stop near you?',
    'The pain does not stop',
    'cancel my appointment',
    'annulla appuntamento',
    '',
  ])('does not unsubscribe on "%s"', (text) => {
    expect(isWhatsAppOptOutCommand(text)).toBe(false);
  });
});
