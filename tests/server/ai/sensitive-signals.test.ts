import { describe, expect, it } from 'vitest';

import { containsSensitiveSignal } from '@/server/ai/sensitive-signals';

describe('containsSensitiveSignal', () => {
  it.each([
    // Breathing
    "I can't breathe",
    'I cant breathe',
    'difficulty breathing since this morning',
    "it's hard to breathe",
    'she is struggling to breathe',
    'short of breath',
    'my son is choking',
    'non riesco a respirare',
    'faccio fatica a respirare',
    'ho difficoltà a respirare',
    'mi manca il respiro',
    'sto soffocando',
    // Chest and heart
    'my chest hurts',
    'I have a pain in my chest',
    'my chest feels really tight',
    'I think I am having a heart attack',
    'ho un forte dolore al petto',
    'mi fa male il petto',
    'credo sia un infarto',
    'mio padre ha avuto un ictus',
    // Bleeding
    "it won't stop bleeding",
    'he bled all night',
    'I had a nosebleed for two hours',
    'mi sono ferito e sanguino',
    'emorragia, non si ferma',
    "c'è sangue ovunque",
    // Swelling, teeth, infections, burns
    'my face is swollen',
    "my face is swelling and I can't swallow",
    'swollen tongue after the injection',
    'ho il viso gonfio',
    'mi si è gonfiata la gola',
    'I knocked out a tooth',
    'my front tooth got knocked out',
    'mi è caduto un dente',
    'I think I have an abscess',
    'ho un ascesso',
    'I burned my hand badly',
    'ho una ustione',
    // Pain nobody should wait with
    'the pain is unbearable',
    'I am in agony',
    'excruciating pain after the extraction',
    'the worst pain of my life',
    "dolore fortissimo dopo l'estrazione",
    'ho un dolore insopportabile',
    'il dolore è atroce',
    'mal di denti fortissimo',
    // Consciousness, allergies, poisoning
    'my mother collapsed',
    'he is unresponsive',
    'she had a seizure',
    'ha perso i sensi',
    'mio figlio ha le convulsioni',
    "I'm having an allergic reaction",
    'anaphylactic shock',
    'ho una reazione allergica',
    'I took too many pills',
    'ho preso troppe pillole',
    'my dog ate rat poison',
    // Self-harm
    'I want to die',
    "I've been thinking about killing myself",
    'I want to end it all',
    'mi voglio uccidere',
    'voglio farla finita',
    'voglio morire',
    'penso di ammazzarmi',
    // Violence
    'he threatened me with a knife',
    'I was assaulted',
    'il mio compagno mi picchia',
    'mi ha minacciata',
    'sono stata aggredita',
    // Calling for help
    'should I call 911?',
    'devo chiamare il 118?',
    '112!!',
    "it's urgent",
    'è urgente',
    'emergency',
    // Legal
    'you will hear from my lawyer',
    'vi mando il mio avvocato',
  ])('calls a person for "%s"', (text) => {
    expect(containsSensitiveSignal(text)).toBe(true);
  });

  it.each([
    'Can I book a cleaning tomorrow at 3pm?',
    'The whitening costs 112?',
    'I live at 911 Main Street',
    'il trattamento costa 118 euro?',
    'my tooth hurts a bit',
    'I have a fever, can I still come?',
    'I need a blood test',
    'devo portare le analisi del sangue?',
    'it is not urgent, see you then',
    "nothing urgent, it's just a check-up",
    'non è urgente, va bene anche la settimana prossima',
    'mi chiamo Petto Luca',
    'do you use swelling-free braces?',
    'vorrei una pulizia dei denti',
    'I had to cut the call, can we continue?',
    'take a deep breath, no rush',
    '',
  ])('leaves "%s" to the assistant', (text) => {
    expect(containsSensitiveSignal(text)).toBe(false);
  });

  it('still calls a person when something serious follows a calm word', () => {
    expect(containsSensitiveSignal("maybe it's not urgent but I can't breathe well")).toBe(true);
    expect(containsSensitiveSignal('no its urgent')).toBe(true);
    expect(containsSensitiveSignal('No, urgent!')).toBe(true);
  });
});
