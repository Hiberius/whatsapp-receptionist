import type { CustomerMessages } from '@/server/messages/types';

function replyWithNumber(count: number): string {
  if (count <= 1) {
    return 'Reply 1 to confirm.';
  }

  return count === 2 ? 'Reply 1 or 2 to confirm.' : 'Reply 1, 2 or 3 to confirm.';
}

export const englishMessages: CustomerMessages = {
  disclosure: (assistantName) => `Hi, I'm ${assistantName}, the AI assistant here.`,
  fallback: {
    booking: 'Happy to book you in. Which service, and what day and time suit you?',
    reschedule:
      'No problem, we can move it. Tell me the current day and time, and when you would like to come instead.',
    cancellation: 'I can cancel that for you. Send me the name, day and time of the appointment.',
    pricing: 'I do not have that price here. Ask to talk to the team and I will pass it on.',
    openingHours:
      'I do not have the opening hours here. Ask to talk to the team and I will pass it on.',
    handoff: 'Got it. I am passing this to someone on the team, with the conversation so far.',
    other:
      'Thanks for your message. Would you like to book, change an appointment, or talk to the team?',
  },
  facts: {
    free: 'free',
    price: (service, price, minutes) =>
      `${service} is ${price} and takes ${minutes} minutes. To book it, tell me the service and the day.`,
    priceList: (prices) => `Here are our prices:\n\n${prices}`,
    openingHours: (days) => `We are open:\n\n${days}`,
    dayRange: (from, to) => `${from} to ${to}`,
  },
  booking: {
    appointment: 'appointment',
    customerPlaceholder: 'WhatsApp customer',
    noServices:
      'I can take bookings, but the services are not set up yet. I have passed your request to the team.',
    whichService: (options) => `Happy to book you in. Which service would you like?\n\n${options}`,
    noSlots: (service) =>
      `I checked ${service} and nothing is free then. What other day or time suits you?`,
    askOtherDay: 'No problem. What other day or time suits you?',
    slots: (service, options, count) =>
      `Here is what is free for ${service}:\n\n${options}\n\n${replyWithNumber(count)}`,
    slotsExpired:
      'Those times have expired. Tell me the service again and I will check what is free now.',
    choiceExpired: 'That took a while and I lost the thread. What would you like to do?',
    booked: (service, when) => `Booked: ${service} on ${when}.`,
    slotTaken:
      'Sorry, someone just took that time. Tell me the service again and I will look for another one.',
  },
  dropped: 'No problem, nothing has changed.',
  appointmentNotFound:
    'I cannot find an upcoming appointment for this number. I have asked the team to check, and they will write to you here.',
  appointmentMismatch: (options) =>
    `I cannot find that one. These are the appointments I have for this number:\n\n${options}\n\nReply with the number of the one you mean.`,
  reschedule: {
    pickAppointment: 'Which appointment do you want to move? Reply with its number.',
    pickSlot: 'Which new time works for you? Reply with its number.',
    whichAppointment: (options) =>
      `You have more than one appointment. Which one should I move?\n\n${options}`,
    whichDay: (appointment) =>
      `I found it: ${appointment}. What day or time would you like instead?`,
    askNewDay: 'Sure. What day or time would you prefer? For example, "tomorrow afternoon".',
    unknownService:
      'I found the appointment, but its service is no longer on the list. The team will move it for you.',
    noSlots: 'Nothing is free then. Give me another day or time and I will check again.',
    slots: (options, count) => `I can move it to:\n\n${options}\n\n${replyWithNumber(count)}`,
    moved: (when) => `Done. Your appointment is now on ${when}.`,
    slotTaken: 'Sorry, someone just took that time. Give me another day or time and I will check.',
  },
  cancellation: {
    pickAppointment: 'Which appointment do you want to cancel? Reply with its number.',
    whichAppointment: (options) =>
      `You have more than one appointment. Which one should I cancel?\n\n${options}`,
    confirm: (appointment) => `You want to cancel ${appointment}. Reply yes to confirm.`,
    kept: 'Nothing has been canceled.',
    cancelled: (appointment) => `Canceled: ${appointment}.`,
  },
  optedOut:
    'Done. You will get no more automatic messages here. If you change your mind, contact us directly.',
  escalation: {
    sensitive:
      'I have read your message and alerted someone on the team right away. They will contact you as soon as they can. If this is a medical emergency, call your local emergency number now.',
    voiceEmpty:
      'I could not hear anything in your voice note. Someone on the team will contact you as soon as they can.',
    voiceUnclear:
      'I could not understand your voice note well enough. Someone on the team will contact you as soon as they can.',
    askedForHuman:
      'I have passed your request to the team. They will contact you as soon as they can.',
  },
  appointmentLabel: ({ service, customer, when }) =>
    `${service}${customer ? ` for ${customer}` : ''} on ${when}`,
};
