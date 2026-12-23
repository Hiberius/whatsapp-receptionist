import type { CustomerMessages } from '@/server/messages/types';

function replyWithNumber(count: number): string {
  if (count <= 1) {
    return 'Rispondi 1 per confermare.';
  }

  return count === 2 ? 'Rispondi 1 o 2 per confermare.' : 'Rispondi 1, 2 o 3 per confermare.';
}

export const italianMessages: CustomerMessages = {
  disclosure: (assistantName) => `Ciao, sono ${assistantName}, l'assistente AI dello studio.`,
  fallback: {
    booking:
      'Certo, ti aiuto a prenotare. Indicami servizio, giorno e fascia oraria che preferisci, così controllo la disponibilità.',
    reschedule:
      "Certo, posso aiutarti a spostare l'appuntamento. Mandami giorno e orario attuali, poi la nuova fascia che preferisci.",
    cancellation:
      "Va bene, posso aiutarti ad annullare. Mandami nome, giorno e orario dell'appuntamento da cancellare.",
    pricing: 'Non ho questo prezzo qui. Chiedimi di parlare con il team e passo la richiesta.',
    openingHours: 'Non ho gli orari qui. Chiedimi di parlare con il team e passo la richiesta.',
    handoff:
      'Ho capito. Segno la richiesta per una persona del team e preparo il contesto della conversazione.',
    other:
      'Grazie per il messaggio. Dimmi pure se vuoi prenotare, modificare un appuntamento o parlare con il team.',
  },
  facts: {
    free: 'gratis',
    price: (service, price, minutes) =>
      `${service}: ${price}, dura ${minutes} minuti. Per prenotare scrivimi il servizio e il giorno.`,
    priceList: (prices) => `Ecco i prezzi:\n\n${prices}`,
    openingHours: (days) => `Siamo aperti:\n\n${days}`,
    dayRange: (from, to) => `${from}–${to}`,
  },
  booking: {
    appointment: 'appuntamento',
    customerPlaceholder: 'Cliente WhatsApp',
    noServices:
      'Posso aiutarti a prenotare, ma lo studio non ha ancora configurato i servizi. Segno la richiesta al team.',
    whichService: (options) =>
      `Certo, ti aiuto a prenotare. Quale servizio ti interessa?\n\n${options}`,
    noSlots: (service) =>
      `Ho controllato ${service}, ma non vedo orari liberi in quel periodo. Quale altro giorno o orario ti va bene?`,
    askOtherDay: 'Nessun problema. Quale altro giorno o orario ti va bene?',
    slots: (service, options, count) =>
      `Ho trovato questi orari per ${service}:\n\n${options}\n\n${replyWithNumber(count)}`,
    slotsExpired:
      'Quegli orari sono scaduti. Scrivimi di nuovo quale servizio vuoi prenotare e ricontrollo la disponibilità.',
    choiceExpired:
      'La scelta precedente è scaduta. Scrivimi di nuovo cosa vuoi fare e ricontrollo tutto.',
    booked: (service, when) => `Perfetto, ho prenotato ${service} per ${when}.`,
    slotTaken:
      'Mi spiace, quell’orario non è più disponibile. Scrivimi di nuovo il servizio e ne cerco un altro.',
  },
  dropped: 'Nessun problema, non è cambiato nulla.',
  appointmentNotFound:
    'Non trovo appuntamenti futuri collegati a questo numero. Ho chiesto al team di controllare: ti scrivono qui.',
  appointmentMismatch: (options) =>
    `Quello non lo trovo. Questi sono gli appuntamenti collegati a questo numero:\n\n${options}\n\nRispondi con il numero di quello che intendi.`,
  reschedule: {
    pickAppointment: 'Quale appuntamento vuoi spostare? Rispondi con il suo numero.',
    pickSlot: 'Quale nuovo orario va bene? Rispondi con il suo numero.',
    whichAppointment: (options) =>
      `Ho trovato più appuntamenti. Quale vuoi spostare?\n\n${options}`,
    whichDay: (appointment) =>
      `Ho trovato ${appointment}. Per quale giorno o fascia oraria vuoi spostarlo?`,
    askNewDay:
      'Certo. Dimmi il nuovo giorno o la fascia oraria che preferisci, per esempio "domani pomeriggio".',
    unknownService:
      "Ho trovato l'appuntamento, ma non riesco a collegarlo a un servizio configurato. Segno la richiesta al team per spostarlo manualmente.",
    noSlots:
      'Non vedo orari liberi in quella fascia. Dimmi un altro giorno o orario e ricontrollo.',
    slots: (options, count) =>
      `Posso spostarlo in uno di questi orari:\n\n${options}\n\n${replyWithNumber(count)}`,
    moved: (when) => `Perfetto, ho spostato l'appuntamento a ${when}.`,
    slotTaken:
      'Mi spiace, quell’orario non è più disponibile. Dimmi un altro giorno o orario e ricontrollo.',
  },
  cancellation: {
    pickAppointment: 'Quale appuntamento vuoi annullare? Rispondi con il suo numero.',
    whichAppointment: (options) =>
      `Ho trovato più appuntamenti. Quale vuoi annullare?\n\n${options}`,
    confirm: (appointment) => `Vuoi annullare ${appointment}? Rispondi sì per confermare.`,
    kept: 'Non ho annullato nulla.',
    cancelled: (appointment) => `Va bene, ho annullato l'appuntamento: ${appointment}.`,
  },
  optedOut:
    'Confermo: non riceverai più messaggi automatici qui. Se cambi idea, contatta direttamente lo studio.',
  escalation: {
    sensitive:
      "Ho letto il tuo messaggio e ho avvisato subito una persona dello studio: ti ricontatta appena possibile. Se si tratta di un'emergenza medica chiama il 112.",
    voiceEmpty:
      'Non sono riuscito ad ascoltare il tuo messaggio vocale. Ho avvisato una persona dello studio: ti ricontatta appena possibile.',
    voiceUnclear:
      'Non sono riuscito a capire bene il tuo messaggio vocale. Ho avvisato una persona dello studio: ti ricontatta appena possibile.',
    askedForHuman:
      'Ho passato la tua richiesta a una persona dello studio: ti ricontatta appena possibile.',
  },
  appointmentLabel: ({ service, customer, when }) =>
    `${service}${customer ? ` per ${customer}` : ''} ${when}`,
};
