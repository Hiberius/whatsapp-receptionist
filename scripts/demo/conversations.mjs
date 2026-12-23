/**
 * Seven customers write to the demo business. Every message goes through the real
 * webhook and every reply comes from the real engine. Afterwards only the clock is
 * moved, so that the evening before looks like the evening before.
 */
import { randomUUID } from 'node:crypto';

import { must, PHONE_NUMBER_ID, TIME_ZONE } from './business.mjs';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const SUNDAY = 'Sunday';
const SATURDAY = 'Saturday';

const read = (date, options) =>
  new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, ...options }).format(date);
const weekdayOf = (date) => read(date, { weekday: 'long' });

/** The practice is closed on Sunday, and on Saturday afternoon. */
function openDay(now, daysAhead, { fullDay = false } = {}) {
  const day = new Date(now.getTime() + daysAhead * DAY);
  const isOpen = weekdayOf(day) !== SUNDAY && !(fullDay && weekdayOf(day) === SATURDAY);

  return isOpen ? day : openDay(now, daysAhead + 1, { fullDay });
}

/** The moment when the clocks of the practice show `time` on that day. */
function at(day, time) {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(day);
  const asUtc = new Date(`${date}T${time}:00Z`);
  const shown = new Date(`${asUtc.toLocaleString('en-US', { timeZone: TIME_ZONE })} UTC`);

  return new Date(asUtc.getTime() + (asUtc.getTime() - shown.getTime()));
}

function visitsAddedByHand(now) {
  const today = openDay(now, 0, { fullDay: true });
  const next = openDay(today, 1);

  return [
    ['Ruth Vance', '12025550161', 'Filling', at(today, '14:00')],
    ['Theo Lang', '12025550162', 'Check-up and cleaning', at(today, '15:00')],
    ['Carla Boyd', '12025550163', 'Teeth whitening', at(today, '16:30')],
    ['Ines Duarte', '12025550164', 'Aligner consultation', at(next, '09:30')],
    ['Sam Whitlock', '12025550165', 'Filling', at(next, '11:00')],
  ];
}

function customers(now) {
  const yesterday = new Date(now.getTime() - DAY);
  const ago = (minutes) => new Date(now.getTime() - minutes * MINUTE);
  const soon = weekdayOf(openDay(now, 1));
  const later = weekdayOf(openDay(now, 3));
  const nextWeek = weekdayOf(openDay(now, 5, { fullDay: true }));

  return [
    {
      name: 'Tom Okafor',
      phone: '12025550148',
      wroteAt: at(yesterday, '18:40'),
      messages: ['Hi, are you open on Saturday?', 'and how much is a filling?'],
    },
    {
      name: 'Giulia Conti',
      phone: '12025550150',
      wroteAt: at(yesterday, '19:15'),
      messages: ['Ciao, a che ora siete aperti sabato?'],
    },
    {
      name: 'Priya Nair',
      phone: '12025550149',
      wroteAt: at(yesterday, '20:20'),
      messages: [
        `Hello, can I book an aligner consultation on ${soon}?`,
        '1',
        `Sorry, can I move it to ${nextWeek}?`,
        '1',
      ],
    },
    {
      name: 'Sofia Marin',
      phone: '12025550147',
      wroteAt: at(yesterday, '21:04'),
      messages: ['Hi, how much is teeth whitening?', `ok can I book a whitening on ${later}?`, '1'],
    },
    {
      name: 'Anna Reed',
      phone: '12025550143',
      wroteAt: ago(57),
      messages: [`Hi, I need a check-up and cleaning on ${nextWeek} afternoon`, '2'],
    },
    {
      name: 'Leo Grant',
      phone: '12025550146',
      wroteAt: ago(18),
      messages: ['I was charged twice for my last visit'],
    },
    {
      name: 'Marcus Bell',
      phone: '12025550144',
      wroteAt: ago(3),
      messages: ["My tooth is bleeding and it won't stop"],
    },
  ];
}

/** What 360dialog would send. */
function webhookPayload({ name, phone }, text, messageId) {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'demo',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: { display_phone_number: '12075550100', phone_number_id: PHONE_NUMBER_ID },
              contacts: [{ wa_id: phone, profile: { name } }],
              messages: [
                {
                  from: phone,
                  id: messageId,
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  type: 'text',
                  text: { body: text },
                },
              ],
            },
          },
        ],
      },
    ],
  };
}

/** @returns {Promise<string>} The id of the message, which its reply refers to. */
async function send({ appUrl, headerName, headerSecret }, customer, text) {
  const messageId = `wamid.demo.${randomUUID()}`;
  const response = await fetch(new URL('/api/webhook/whatsapp', appUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json', [headerName]: headerSecret },
    body: JSON.stringify(webhookPayload(customer, text, messageId)),
  });

  if (!response.ok) {
    throw new Error(`The webhook answered ${response.status}: ${await response.text()}`);
  }

  return messageId;
}

/** One exchange every 71 seconds, with the reply 4 seconds after the question. */
async function moveClock(supabase, tenantId, { phone, wroteAt }, messageIds) {
  const conversation = await must(
    'find conversation',
    supabase
      .from('conversations')
      .select('id')
      .eq('tenant_id', tenantId)
      .eq('customer_identifier', phone)
      .single(),
  );
  const messages = await must(
    'read messages',
    supabase
      .from('messages')
      .select('id, direction, external_id')
      .eq('conversation_id', conversation.id),
  );
  const momentOf = (exchange) => new Date(wroteAt.getTime() + exchange * 71_000);

  for (const { id, direction, external_id: externalId } of messages) {
    const asked = momentOf(messageIds.findIndex((messageId) => externalId.endsWith(messageId)));
    const change =
      direction === 'inbound'
        ? { created_at: asked }
        : { created_at: new Date(asked.getTime() + 4_000) };

    await must('move message', supabase.from('messages').update(change).eq('id', id));
  }

  await must(
    'move conversation',
    supabase
      .from('conversations')
      .update({ created_at: wroteAt, last_message_at: momentOf(messageIds.length - 1) })
      .eq('id', conversation.id),
  );
}

/** Fills the calendar and the inbox of the demo business. */
export async function playConversations(supabase, tenantId, app, now = new Date()) {
  const services = await must(
    'read services',
    supabase.from('services').select('id, name, duration_minutes').eq('tenant_id', tenantId),
  );

  await must(
    'add appointments',
    supabase.from('appointments').insert(
      visitsAddedByHand(now).map(([name, phone, serviceName, scheduledAt]) => {
        const service = services.find((candidate) => candidate.name === serviceName);

        return {
          tenant_id: tenantId,
          service_id: service.id,
          customer_identifier: phone,
          customer_name: name,
          customer_phone: phone,
          scheduled_at: scheduledAt,
          duration_minutes: service.duration_minutes,
          service_type: service.name,
          booking_source: 'manual',
          status: 'confirmed',
        };
      }),
    ),
  );

  for (const customer of customers(now)) {
    const messageIds = [];
    for (const text of customer.messages) {
      messageIds.push(await send(app, customer, text));
    }
    await moveClock(supabase, tenantId, customer, messageIds);
  }

  // The numbers are reserved for fiction, so nothing can arrive: the queue is
  // emptied and the replies are shown as sent.
  await must(
    'empty the queue',
    supabase.from('whatsapp_outbox_jobs').delete().eq('tenant_id', tenantId),
  );
  await must(
    'show replies as sent',
    supabase
      .from('messages')
      .update({ status: 'sent' })
      .eq('tenant_id', tenantId)
      .eq('direction', 'outbound'),
  );
}
