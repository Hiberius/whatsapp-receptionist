import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import {
  CHANNEL_LABELS,
  conversationState,
  customerLabel,
} from '@/components/dashboard/conversation-labels';
import { ConversationControls } from '@/components/dashboard/ConversationControls';
import { MessageThread } from '@/components/dashboard/MessageThread';
import { OperatorReplyForm } from '@/components/dashboard/OperatorReplyForm';
import { VisitList } from '@/components/dashboard/VisitList';
import { LoadFailed } from '@/components/ui/LoadFailed';
import { PageHead } from '@/components/ui/PageHead';
import type { AuthSession } from '@/lib/auth/session';
import { AppError } from '@/lib/errors/app-error';
import { formatPhoneNumber } from '@/lib/i18n/format';
import { logger } from '@/lib/logging/logger';
import { readAgenda, type AgendaDay } from '@/server/appointments/agenda';
import {
  createConversationInboxService,
  type ConversationDetail,
  type ConversationSummary,
} from '@/server/conversations/inbox';
import { CUSTOMER_SERVICE_WINDOW_MS } from '@/server/conversations/operator-messages';
import { createWhatsAppOptOutService } from '@/server/whatsapp/opt-outs';
import { getWorkspace } from '@/server/workspace/workspace';

export const metadata: Metadata = { title: 'Conversation' };

const MESSAGE_LIMIT = 200;
const AGENDA_DAYS = 60;

export default async function ConversationPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { session, canManage, settings, format } = await getWorkspace();
  const { conversationId } = await params;
  const detail = await loadConversation(session, conversationId);

  if (detail === null) {
    return <LoadFailed what="this conversation" retryHref={`/conversations/${conversationId}`} />;
  }

  const { conversation, messages } = detail;
  const [optedOut, visits] = await Promise.all([
    canManage ? readOptOut(session, conversation) : false,
    readVisits(session, format.timezone, conversation.customerIdentifier),
  ]);

  // The same 24 hours the sending service checks: from the customer's last message.
  const windowEndsAt = new Date(
    Date.parse(conversation.lastMessageAt) + CUSTOMER_SERVICE_WINDOW_MS,
  );
  const isWindowOpen = windowEndsAt.getTime() > Date.now();
  const state = conversationState(conversation);

  return (
    <>
      <p style={{ marginBottom: '1rem' }}>
        <Link href="/conversations">All conversations</Link>
      </p>
      <PageHead
        title={customerLabel(conversation)}
        action={
          canManage ? (
            <ConversationControls
              conversationId={conversation.id}
              status={conversation.status}
              aiEnabled={conversation.aiEnabled}
              assistantName={settings.config.assistantName}
            />
          ) : null
        }
      >
        <span className={state.className}>{state.text}</span>
      </PageHead>

      <div className="columns">
        <div>
          {messages.length === MESSAGE_LIMIT ? (
            <p className="muted small" style={{ marginBottom: '1rem' }}>
              Showing the latest {MESSAGE_LIMIT} messages.
            </p>
          ) : null}
          <MessageThread
            messages={messages}
            assistantName={settings.config.assistantName}
            format={format}
            isWaiting={conversation.status === 'escalated'}
          />
          <OperatorReplyForm
            conversationId={conversation.id}
            blockedReason={blockedReason({ canManage, conversation, optedOut, isWindowOpen })}
          />
        </div>

        <aside className="stack stack-loose" aria-label="About this customer">
          <dl className="facts">
            <div>
              <dt>{CHANNEL_LABELS[conversation.channel]}</dt>
              <dd className="numbers">{formatPhoneNumber(conversation.customerIdentifier)}</dd>
            </div>
            <div>
              <dt>First wrote</dt>
              <dd>{format.date(conversation.createdAt)}</dd>
            </div>
            {conversation.channel === 'whatsapp' ? (
              <div>
                <dt>You can write until</dt>
                <dd>{isWindowOpen ? format.dateTime(windowEndsAt) : 'They write again'}</dd>
              </div>
            ) : null}
            {optedOut ? (
              <div>
                <dt>Opted out</dt>
                <dd>No messages allowed</dd>
              </div>
            ) : null}
          </dl>

          <section aria-labelledby="visits-title">
            <h2 id="visits-title" style={{ marginBottom: '0.5rem' }}>
              Appointments
            </h2>
            {visits.length === 0 ? (
              <p className="muted">None coming up.</p>
            ) : (
              visits.map((day) => (
                <div key={day.key}>
                  <p className="muted small">
                    {format.shortDay(day.appointments[0]?.scheduledAt ?? day.key)}
                  </p>
                  <VisitList appointments={day.appointments} format={format} compact />
                </div>
              ))
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

async function loadConversation(
  session: AuthSession,
  conversationId: string,
): Promise<ConversationDetail | null> {
  try {
    return await createConversationInboxService().getConversation({
      session,
      conversationId,
      messageLimit: MESSAGE_LIMIT,
    });
  } catch (error) {
    if (error instanceof AppError && error.code === 'not_found') {
      notFound();
    }

    logger.error({ err: error, conversationId }, 'Conversation page: not loaded');
    return null;
  }
}

/** Extra information: when it cannot be read, the page and the sending check still work. */
async function readOptOut(
  session: AuthSession,
  conversation: ConversationSummary,
): Promise<boolean> {
  if (conversation.channel !== 'whatsapp') {
    return false;
  }

  try {
    const status = await createWhatsAppOptOutService().getStatus({
      session,
      customerIdentifier: conversation.customerIdentifier,
    });

    return status.optedOut;
  } catch (error) {
    logger.warn({ err: error, conversationId: conversation.id }, 'Opt-out status not read');
    return false;
  }
}

async function readVisits(
  session: AuthSession,
  timezone: string,
  customerIdentifier: string,
): Promise<readonly AgendaDay[]> {
  try {
    return await readAgenda({
      tenantId: session.tenantId,
      timezone,
      days: AGENDA_DAYS,
      customerIdentifier,
    });
  } catch (error) {
    logger.warn({ err: error }, 'Conversation page: appointments not read');
    return [];
  }
}

function blockedReason(input: {
  readonly canManage: boolean;
  readonly conversation: ConversationSummary;
  readonly optedOut: boolean;
  readonly isWindowOpen: boolean;
}): string | null {
  if (!input.canManage) {
    return 'Only an owner or an admin can write to customers.';
  }

  if (input.conversation.channel !== 'whatsapp') {
    return 'Replies can only be sent on WhatsApp.';
  }

  if (input.optedOut) {
    return 'This customer asked not to receive messages.';
  }

  if (!input.isWindowOpen) {
    return 'More than 24 hours have passed since their last message. WhatsApp lets you write again when they do.';
  }

  return null;
}
