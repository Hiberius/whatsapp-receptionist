import type { SupportedLanguage } from '@/lib/i18n/language';
import { englishBookingLanguage } from '@/server/ai/booking-language/english';
import { italianBookingLanguage } from '@/server/ai/booking-language/italian';
import type { BookingLanguagePack } from '@/server/ai/booking-language/types';

export const bookingLanguages: Record<SupportedLanguage, BookingLanguagePack> = {
  en: englishBookingLanguage,
  it: italianBookingLanguage,
};
