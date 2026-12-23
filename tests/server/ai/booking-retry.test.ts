import { describe, expect, it } from 'vitest';

import { BookingConversation } from '../../helpers/booking-conversation';

/**
 * When something fails after the booking flow, WhatsApp sends the message again.
 * What it changed must not change twice, and the customer gets the same answer.
 */
describe('a message that arrives twice', () => {
  it('books once and repeats the confirmation', async () => {
    const chat = new BookingConversation();
    await chat.say('I want to book a cleaning tomorrow');
    const first = await chat.send('1');

    const again = await chat.resend();

    expect(first.replyText).toContain('Booked');
    expect(again).toEqual(first);
    expect(chat.diary()).toHaveLength(1);
  });

  it('confirms a booking that was made just before the server stopped', async () => {
    const chat = new BookingConversation();
    await chat.say('I want to book a cleaning tomorrow');
    chat.failNextSave = true;
    await expect(chat.send('1')).rejects.toThrow('connection reset');
    expect(chat.diary()).toHaveLength(1);

    const again = await chat.resend();

    expect(again.replyText).toContain('Booked');
    expect(chat.diary()).toHaveLength(1);
  });

  it('still says that a time is taken when somebody else has it', async () => {
    const chat = new BookingConversation();
    await chat.say('I want to book a cleaning tomorrow at 9');
    chat.hasAppointment('2026-04-28T09:00', 'Cleaning', 'Ben Moss');

    expect(await chat.say('1')).toContain('someone just took that time');
    expect(chat.diary()).toHaveLength(1);
  });

  it('confirms a cancellation that was made just before the server stopped', async () => {
    const chat = new BookingConversation();
    chat.hasAppointment('2026-04-28T10:00');
    await chat.say('cancel my appointment');
    chat.failNextSave = true;
    await expect(chat.send('yes')).rejects.toThrow('connection reset');

    const again = await chat.resend();

    expect(again.replyText).toContain('Canceled');
    expect(chat.diary()).toEqual([]);
  });

  it('does not let an old yes answer a newer question', async () => {
    const chat = new BookingConversation();
    chat.hasAppointment('2026-04-28T10:00', 'Cleaning');
    chat.hasAppointment('2026-04-29T10:00', 'First visit');
    await chat.say('cancel my appointment on Tuesday');
    const yes = await chat.send('yes');
    const yesId = chat.lastMessageId;
    // The answer to "yes" got lost, and the customer went on writing.
    await chat.say('cancel my appointment on Wednesday');

    const again = await chat.resend('yes', yesId);

    expect(again).toEqual(yes);
    expect(chat.diary()).toEqual(['First visit @ 2026-04-29T10:00']);
  });
});
