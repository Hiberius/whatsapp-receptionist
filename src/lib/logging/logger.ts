import pino from 'pino';

import { env } from '@/lib/env';

/**
 * Paths removed from the logs: credentials and sensitive headers, tax and bank
 * identifiers, contact details, customer data, message text and audio links.
 *
 * Syntax: https://getpino.io/#/docs/redaction. `*.<field>` matches one level
 * down, `*.*.<field>` two.
 */
const redactPaths: string[] = [
  // Credentials and headers
  'password',
  'token',
  'apiKey',
  'api_key',
  'authorization',
  'cookie',
  'set-cookie',
  'headers.authorization',
  'headers.cookie',
  'headers.set-cookie',
  'credentials',
  '*.password',
  '*.token',
  '*.apiKey',
  '*.api_key',
  '*.secret',
  '*.access_token',
  '*.refresh_token',
  '*.authorization',
  '*.cookie',

  // Contact details
  'email',
  'phone',
  'phoneNumber',
  'whatsapp_number',
  'whatsappNumber',
  '*.email',
  '*.*.email',
  '*.phone',
  '*.phoneNumber',
  '*.whatsapp_number',
  '*.whatsappNumber',

  // Italian tax and bank identifiers
  'fiscal_code',
  'fiscalCode',
  'tax_id',
  'taxId',
  'cf',
  '*.fiscal_code',
  '*.fiscalCode',
  '*.tax_id',
  '*.taxId',
  '*.cf',
  'vat_number',
  'vatNumber',
  'partita_iva',
  'vat',
  '*.vat_number',
  '*.vatNumber',
  '*.partita_iva',
  '*.vat',
  'iban',
  '*.iban',

  // Customer data
  'customer_name',
  'customerName',
  '*.customer_name',
  '*.customerName',
  '*.customer.name',
  '*.customer.email',
  'address.line1',
  'address.line2',
  'address.street',
  'address.city',
  'address.zip',
  'address.postal_code',
  '*.address.line1',
  '*.address.line2',
  '*.address.street',
  '*.address.city',
  '*.address.zip',
  '*.address.postal_code',

  // Message text and media
  'messageBody',
  'body',
  '*.messageBody',
  '*.body',
  'audio_url',
  'audioUrl',
  '*.audio_url',
  '*.audioUrl',
];

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (env.NODE_ENV === 'test' ? 'silent' : 'info'),
  base: {
    service: 'whatsapp-receptionist',
    environment: env.APP_ENV,
  },
  redact: {
    paths: redactPaths,
    censor: '[redacted]',
  },
});
