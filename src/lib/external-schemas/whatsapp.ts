// Turns single WhatsApp messages and statuses into plain JSON records to store.
// The full webhook schema is `WhatsAppWebhookPayloadSchema` in `@/types/whatsapp`.

import { z } from 'zod';
import type { WhatsAppWebhookPayload } from '@/types/whatsapp';

type EntryItem = WhatsAppWebhookPayload['entry'][number];
type ChangeValue = EntryItem['changes'][number]['value'];

export type WhatsAppMessage = NonNullable<ChangeValue['messages']>[number];
export type WhatsAppStatus = NonNullable<ChangeValue['statuses']>[number];

/** Any JSON object, with `unknown` values so callers have to narrow them. */
const PlainRecordSchema = z.record(z.string(), z.unknown());

/** A WhatsApp message or status as a record for `webhook_events.payload`. */
export function toWhatsAppPayloadRecord(
  value: WhatsAppMessage | WhatsAppStatus,
): Record<string, unknown> {
  const result = PlainRecordSchema.safeParse(value);

  if (result.success) {
    return result.data;
  }

  // Should not happen: the webhook schema already rejects anything that is
  // not an object.
  return {};
}
