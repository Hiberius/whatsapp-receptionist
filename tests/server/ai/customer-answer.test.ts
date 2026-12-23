import { describe, expect, it } from 'vitest';

import { readCustomerAnswer } from '@/server/ai/booking-flow/customer-answer';

describe('readCustomerAnswer', () => {
  it.each([
    ['1', 1],
    ['ok, the third one', 3],
    ["I'll go with number 2 please", 2],
    ['one', 1],
    ['yes, 2nd', 2],
    ['Option 3 works for me!', 3],
  ])('reads "%s" as a choice', (text, value) => {
    expect(readCustomerAnswer(text, 'en', 'pick')).toEqual({ kind: 'number', value });
  });

  it.each(['3:30', 'at 3', 'me and 2 friends', 'do you have 2 rooms?', 'ok cancel it'])(
    'does not read "%s" as a choice of time',
    (text) => {
      expect(readCustomerAnswer(text, 'en', 'pick').kind).toBe('none');
    },
  );

  it('reads the same words differently, depending on what was asked', () => {
    expect(readCustomerAnswer('ok cancel it', 'en', 'cancel').kind).toBe('yes');
    expect(readCustomerAnswer('ok cancel it', 'en', 'pick').kind).toBe('none');
  });

  it.each(['none of these', "I can't make it", 'something else?', 'another day'])(
    'reads "%s" as a request for other times',
    (text) => {
      expect(readCustomerAnswer(text, 'en', 'pick').kind).toBe('no');
    },
  );

  it.each(['never mind', 'forget it', 'I changed my mind'])('reads "%s" as stop here', (text) => {
    expect(readCustomerAnswer(text, 'en', 'pick').kind).toBe('drop');
  });

  it('reads Italian too', () => {
    expect(readCustomerAnswer('va bene la seconda', 'it', 'pick')).toEqual({
      kind: 'number',
      value: 2,
    });
    expect(readCustomerAnswer('lascia stare', 'it', 'pick').kind).toBe('drop');
  });
});
