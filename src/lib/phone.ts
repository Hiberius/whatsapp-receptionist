/** Enough to answer "was I in there?", for logs that outlive the customer's data. */
export function maskPhoneNumber(phoneNumber: string): string {
  return `***${phoneNumber.slice(-4)}`;
}

const PHONE_NUMBER = /^\+?[\d\s().-]{8,}$/;

/**
 * WhatsApp writes numbers as digits only: "+1 (202) 555-0101" is 12025550101.
 * Saved any other way, a number does not match its conversation or its opt-out.
 * What is not a phone number stays as it is.
 */
export function toWhatsAppNumber(value: string): string {
  const trimmed = value.trim();

  return PHONE_NUMBER.test(trimmed) ? trimmed.replace(/\D/g, '') : trimmed;
}
