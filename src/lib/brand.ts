/** Names and links shown to people. One place to change them. */
export const PRODUCT_NAME = process.env.NEXT_PUBLIC_APP_NAME?.trim() || 'WhatsApp Receptionist';

export const REPOSITORY_URL = 'https://github.com/Hiberius/whatsapp-receptionist';
export const DOCUMENTATION_URL = `${REPOSITORY_URL}#readme`;

export const MAKER = {
  name: 'Generation L',
  url: 'https://generationl.agency/?utm_source=whatsapp-receptionist',
  proposalUrl: 'https://generationl.agency/get-a-proposal?utm_source=whatsapp-receptionist',
  email: 'christian@generationl.agency',
} as const;

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
