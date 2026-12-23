import { describe, expect, it } from 'vitest';

import { BookingConversation } from '../../helpers/booking-conversation';

describe('booking over WhatsApp, in English', () => {
  it('goes from the first message to the diary', async () => {
    const chat = new BookingConversation();

    expect(await chat.say("Hi, I'd like to book a cleaning tomorrow afternoon")).toBe(
      [
        'Here is what is free for Cleaning:',
        '',
        '1. Tuesday, April 28 at 1:00 PM',
        '2. Tuesday, April 28 at 2:00 PM',
        '3. Tuesday, April 28 at 3:00 PM',
        '',
        'Reply 1, 2 or 3 to confirm.',
      ].join('\n'),
    );
    expect(await chat.say("I'll take the second one, thanks")).toBe(
      'Booked: Cleaning on Tuesday, April 28 at 2:00 PM.',
    );
    expect(chat.diary()).toEqual(['Cleaning @ 2026-04-28T14:00']);
    expect(chat.state).toBeNull();
  });

  it('remembers the day while it asks which service', async () => {
    const chat = new BookingConversation();

    expect(await chat.say('Can I book an appointment for Thursday morning?')).toContain(
      '1. Cleaning\n2. First visit',
    );
    expect(await chat.say('2')).toContain('First visit:\n\n1. Thursday, April 30 at 9:00 AM');
    await chat.say('1');

    expect(chat.diary()).toEqual(['First visit @ 2026-04-30T09:00']);
  });

  it('looks at the whole week, not only at its first morning', async () => {
    const chat = new BookingConversation();
    const answer = await chat.say('Can I book a cleaning next week after 5pm?');

    expect(answer).toContain('1. Monday, May 4 at 5:00 PM');
    expect(answer).not.toContain('nothing is free');
  });

  it('searches again when none of the times fit', async () => {
    const chat = new BookingConversation();
    await chat.say('I want to book a cleaning tomorrow');

    expect(await chat.say('none of these work')).toBe(
      'No problem. What other day or time suits you?',
    );
    expect(await chat.say('Friday afternoon?')).toContain('1. Friday, May 1 at 1:00 PM');
  });

  it('answers a question about something else without losing the times on offer', async () => {
    const chat = new BookingConversation();
    await chat.say('I want to book a cleaning tomorrow');

    // null: the booking flow leaves this one to the AI.
    expect(await chat.say('how much is it?')).toBeNull();
    await chat.say('ok 1');

    expect(chat.diary()).toEqual(['Cleaning @ 2026-04-28T09:00']);
  });

  it.each(['ok cancel it', 'never mind', 'at 3?', 'me and 2 friends', '7'])(
    'does not book anything when the customer answers "%s"',
    async (answer) => {
      const chat = new BookingConversation();
      await chat.say('I want to book a cleaning tomorrow morning');
      await chat.say(answer);

      expect(chat.diary()).toEqual([]);
    },
  );

  it('books the time the customer names, when it is on the list', async () => {
    const chat = new BookingConversation();
    await chat.say('I want to book a cleaning tomorrow afternoon');
    await chat.say('3pm please');

    expect(chat.diary()).toEqual(['Cleaning @ 2026-04-28T15:00']);
  });

  it.each([
    "I can't do 3pm",
    'not at 3pm',
    'anything but 3pm please',
    'I finish work at 3pm',
    "forget it, I'm working at 3pm",
    "3pm doesn't work",
    '3pm is too late',
    'my son has school until 3pm',
    'non posso alle 15',
    'no, alle 15 lavoro',
    'tranne le 15',
  ])('does not book the time the customer refuses with "%s"', async (text) => {
    const chat = new BookingConversation();
    await chat.say('I want to book a cleaning tomorrow afternoon');
    await chat.say(text);

    expect(chat.diary()).toEqual([]);
  });

  it.each([
    '3pm',
    '3 p.m. please',
    "Let's do 3pm, thanks!",
    'at 3:00 pm works great',
    'tomorrow at 3pm is perfect',
    'the cleaning at 3pm',
  ])('books the time the customer accepts with "%s"', async (text) => {
    const chat = new BookingConversation();
    await chat.say('I want to book a cleaning tomorrow afternoon');
    await chat.say(text);

    expect(chat.diary()).toEqual(['Cleaning @ 2026-04-28T15:00']);
  });

  it('looks for the day that suits, not for the one that does not', async () => {
    const chat = new BookingConversation();

    expect(await chat.say("I'd like a cleaning. Not today, Friday please")).toContain(
      '1. Friday, May 1',
    );
    expect(await chat.say("Sorry, I can't do Friday, how about Monday?")).toContain(
      '1. Monday, May 4',
    );
  });

  it('uses the name on the WhatsApp profile, unless the customer gives one', async () => {
    const chat = new BookingConversation();
    chat.customerName = 'Anna Reed';
    await chat.say('I want to book a cleaning tomorrow');
    await chat.say('1');
    await chat.say('My name is Tom Baker, can I book a first visit on Friday?');
    await chat.say('1');

    expect(chat.appointments.map(({ customerName }) => customerName)).toEqual([
      'Anna Reed',
      'Tom Baker',
    ]);
  });

  /** The reply is the confirmation. A template on top of it said the same thing twice. */
  it('confirms once', async () => {
    const chat = new BookingConversation();
    await chat.say('I want to book a cleaning tomorrow');
    await chat.say('1');
    await chat.say('Can we move my appointment to Thursday?');
    await chat.say('1');
    await chat.say('Please cancel my appointment');
    await chat.say('yes');

    expect(chat.diary()).toEqual([]);
    expect(chat.extraMessages).toBe(0);
  });

  it('does not book from a list that is half an hour old', async () => {
    const chat = new BookingConversation();
    await chat.say('I want to book a cleaning tomorrow');
    chat.waitMinutes(31);

    expect(await chat.say('1')).toContain('Those times have expired');
    expect(chat.diary()).toEqual([]);
  });

  it('starts over when the customer comes back later with a new request', async () => {
    const chat = new BookingConversation();
    await chat.say('I want to book a cleaning tomorrow');
    chat.waitMinutes(120);

    expect(await chat.say('Can I book a first visit on Friday?')).toContain(
      'Here is what is free for First visit',
    );
  });

  it('asks when two services fit the message equally well', async () => {
    const chat = new BookingConversation(['Deep cleaning', 'Express cleaning']);

    expect(await chat.say('I want to book a cleaning')).toContain(
      '1. Deep cleaning\n2. Express cleaning',
    );
  });
});

describe('moving and canceling over WhatsApp, in English', () => {
  it('moves the appointment the customer describes to the day they ask for', async () => {
    const chat = new BookingConversation();
    chat.hasAppointment('2026-04-28T15:00');
    chat.hasAppointment('2026-04-30T10:00');

    expect(await chat.say('Can I move my appointment from tomorrow to Friday morning?')).toContain(
      'I can move it to:\n\n1. Friday, May 1 at 9:00 AM',
    );
    expect(await chat.say('2')).toContain('Your appointment is now on Friday, May 1 at 10:00 AM');
    expect(chat.diary()).toEqual(['Cleaning @ 2026-05-01T10:00', 'Cleaning @ 2026-04-30T10:00']);
  });

  it('asks for the new day when the customer gives only the old one', async () => {
    const chat = new BookingConversation();
    chat.hasAppointment('2026-04-28T15:00');

    expect(await chat.say('I need to reschedule my appointment')).toContain(
      'I found it: Cleaning for Anna Reed on Tuesday, April 28 at 3:00 PM.',
    );
    expect(await chat.say('Thursday after 4pm')).toContain('1. Thursday, April 30 at 4:00 PM');
  });

  it('cancels what the customer described, after a yes', async () => {
    const chat = new BookingConversation();
    chat.hasAppointment('2026-04-28T15:00');
    chat.hasAppointment('2026-04-30T10:00');

    expect(await chat.say("I can't make it on Thursday, please cancel my appointment")).toBe(
      'You want to cancel Cleaning for Anna Reed on Thursday, April 30 at 10:00 AM. Reply yes to confirm.',
    );
    expect(chat.diary()).toHaveLength(2);
    expect(await chat.say('Yes please')).toContain(
      'Canceled: Cleaning for Anna Reed on Thursday, April 30 at 10:00 AM.',
    );
    expect(chat.diary()).toEqual(['Cleaning @ 2026-04-28T15:00']);
  });

  it.each([
    "please don't cancel my appointment on Friday",
    "I can't cancel my appointment so I'll be there Friday",
    "I don't want to cancel my appointment",
    "non voglio annullare l'appuntamento di venerdi",
    'per favore non cancellate la mia visita',
  ])('keeps the appointment when the customer says "%s"', async (text) => {
    const chat = new BookingConversation();
    chat.hasAppointment('2026-05-01T10:00');
    const answer = await chat.say(text);

    expect(answer).toMatch(/Nothing has been canceled|Non ho annullato nulla/);
    await chat.say('yes');
    expect(chat.diary()).toHaveLength(1);
  });

  it.each([
    'no, keep the Friday one',
    'not the Friday one',
    'Friday stays',
    "I'll be there on Friday",
    'no',
    'never mind',
  ])('cancels nothing when the customer answers the list with "%s"', async (text) => {
    const chat = new BookingConversation();
    chat.hasAppointment('2026-05-01T10:00');
    chat.hasAppointment('2026-05-04T10:00');

    expect(await chat.say('I need to cancel my appointment')).toContain('Which one should I');
    await chat.say(text);
    expect(chat.diary()).toHaveLength(2);
  });

  it('cancels the one the customer picks by number', async () => {
    const chat = new BookingConversation();
    chat.hasAppointment('2026-04-30T10:00');
    chat.hasAppointment('2026-05-01T10:00');
    await chat.say('I need to cancel my appointment');
    await chat.say('the second one please');

    expect(chat.diary()).toEqual(['Cleaning @ 2026-04-30T10:00']);
  });

  it.each(['the Friday one', 'yes, the one on May 1', 'Friday at 10'])(
    'asks for a yes when the customer picks with "%s"',
    async (text) => {
      const chat = new BookingConversation();
      chat.hasAppointment('2026-04-30T10:00');
      chat.hasAppointment('2026-05-01T10:00');
      await chat.say('I need to cancel my appointment');

      expect(await chat.say(text)).toContain('on Friday, May 1 at 10:00 AM. Reply yes to confirm.');
      expect(chat.diary()).toHaveLength(2);
      await chat.say('yes');
      expect(chat.diary()).toEqual(['Cleaning @ 2026-04-30T10:00']);
    },
  );

  it('moves an appointment away from the day the customer cannot make', async () => {
    const chat = new BookingConversation();
    chat.hasAppointment('2026-04-28T15:00');
    chat.hasAppointment('2026-04-30T10:00');

    expect(
      await chat.say("I can't make Thursday, can we move my appointment to Friday morning?"),
    ).toContain('1. Friday, May 1 at 9:00 AM');
    await chat.say('1');
    expect(chat.diary()).toEqual(['Cleaning @ 2026-04-28T15:00', 'Cleaning @ 2026-05-01T09:00']);
  });

  it('asks before canceling something the customer did not describe', async () => {
    const chat = new BookingConversation();
    chat.hasAppointment('2026-04-28T15:00');

    expect(await chat.say('Cancel my appointment on Friday')).toContain('I cannot find that one');
    expect(chat.diary()).toHaveLength(1);
    await chat.say('yes cancel it');
    expect(chat.diary()).toEqual([]);
  });

  it('hands over when no appointment is linked to the number', async () => {
    const reply = await new BookingConversation().send('Please cancel my appointment');

    expect(reply.replyText).toContain('I have asked the team to check');
    expect(reply.handoffReason).toBeTruthy();
  });
});
