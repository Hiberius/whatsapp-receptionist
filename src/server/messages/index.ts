import type { SupportedLanguage } from '@/lib/i18n/language';
import type { IntentCategory } from '@/server/ai/intent-router';
import { englishMessages } from '@/server/messages/en';
import { italianMessages } from '@/server/messages/it';
import type { CustomerMessages } from '@/server/messages/types';

const catalog: Record<SupportedLanguage, CustomerMessages> = {
  en: englishMessages,
  it: italianMessages,
};

export function messagesFor(language: SupportedLanguage): CustomerMessages {
  return catalog[language];
}

export function fallbackReplyFor(intent: IntentCategory, language: SupportedLanguage): string {
  const { fallback } = catalog[language];

  switch (intent) {
    case 'booking_request':
      return fallback.booking;
    case 'reschedule_request':
      return fallback.reschedule;
    case 'cancellation_request':
      return fallback.cancellation;
    case 'pricing_question':
      return fallback.pricing;
    case 'opening_hours_question':
      return fallback.openingHours;
    case 'human_handoff':
      return fallback.handoff;
    case 'other':
      return fallback.other;
  }
}

export function withDisclosure(
  body: string,
  input: { assistantName: string; enabled: boolean; language: SupportedLanguage },
): string {
  return input.enabled
    ? `${catalog[input.language].disclosure(input.assistantName)} ${body}`
    : body;
}
