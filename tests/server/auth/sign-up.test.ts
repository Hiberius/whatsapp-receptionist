import { describe, expect, it } from 'vitest';

import {
  MagicLinkService,
  type MagicLinkMessage,
  type MagicLinkSender,
} from '@/server/auth/magic-link';
import { SignUpService, type SignUpInput } from '@/server/auth/sign-up';

const REDIRECT_TO = 'https://app.example.com/auth/callback?next=%2Fonboarding';

const INPUT: SignUpInput = {
  businessName: 'Northlight Dental',
  email: 'owner@northlight.example',
  vertical: 'dental',
  requestId: 'request_1',
};

function setUp(error: Error | null = null) {
  const sent: MagicLinkMessage[] = [];
  const sender: MagicLinkSender = {
    async send(message) {
      sent.push(message);

      return { error };
    },
  };

  return { sent, service: new SignUpService(new MagicLinkService(sender, REDIRECT_TO)) };
}

describe('SignUpService', () => {
  it('emails a link to onboarding and keeps what was typed for its form', async () => {
    const { sent, service } = setUp();

    await service.signUp({
      ...INPUT,
      email: '  Owner@Northlight.example ',
      businessName: '  Northlight Dental ',
    });

    expect(sent).toEqual([
      {
        email: 'owner@northlight.example',
        redirectTo: REDIRECT_TO,
        profile: { business_name: 'Northlight Dental', business_type: 'dental' },
      },
    ]);
  });

  /**
   * Nothing is stored before the link is opened, so typing somebody else's
   * address neither reserves it nor tells whether it has an account.
   */
  it('answers the same whether the link was sent or refused', async () => {
    const accepted = await setUp().service.signUp(INPUT);
    const refused = await setUp(new Error('User already registered')).service.signUp(INPUT);

    expect(accepted).toEqual({ sent: true });
    expect(refused).toEqual(accepted);
  });

  it.each([
    ['a business name of one letter', { businessName: ' N ' }],
    ['a business name that is too long', { businessName: 'N'.repeat(121) }],
    ['an address without a domain', { email: 'owner@northlight' }],
  ])('refuses %s', async (_case, change) => {
    const { sent, service } = setUp();

    await expect(service.signUp({ ...INPUT, ...change })).rejects.toMatchObject({
      code: 'bad_request',
    });
    expect(sent).toEqual([]);
  });
});
