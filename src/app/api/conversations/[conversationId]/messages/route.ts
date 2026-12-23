// A person answers from the inbox: free text, inside the 24-hour window, never
// to a customer who opted out.

import { type NextRequest } from 'next/server';
import { z } from 'zod';

import { readJsonBody } from '@/lib/api/body';
import { jsonHandler } from '@/lib/api/json';
import { requireSession } from '@/lib/auth/session';
import { createOperatorMessagesService } from '@/server/conversations/operator-messages';
import { sendRepliesSoon } from '@/server/whatsapp/work-soon';

const SendOperatorMessageBodySchema = z
  .object({
    content: z.string().min(1).max(4096),
  })
  .strict();

type RouteContext = {
  params: Promise<{
    conversationId: string;
  }>;
};

export async function POST(request: NextRequest, context: RouteContext): Promise<Response> {
  return jsonHandler(async (apiContext) => {
    const session = await requireSession();
    const { conversationId } = await context.params;
    const payload = SendOperatorMessageBodySchema.parse(await readJsonBody(request));
    const service = createOperatorMessagesService();

    const message = await service.sendMessage({
      session,
      conversationId,
      content: payload.content,
      ipAddress: apiContext.ipAddress,
      userAgent: request.headers.get('user-agent'),
    });
    sendRepliesSoon();

    return message;
  }, request);
}
