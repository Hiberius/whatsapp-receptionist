import type { Metadata } from 'next';
import Link from 'next/link';

import { PeopleList } from '@/components/dashboard/PeopleList';
import { LoadFailed } from '@/components/ui/LoadFailed';
import { PageHead } from '@/components/ui/PageHead';
import { logger } from '@/lib/logging/logger';
import {
  createConversationInboxService,
  type ConversationStatus,
  type ListConversationsResult,
} from '@/server/conversations/inbox';
import { getWorkspace } from '@/server/workspace/workspace';

export const metadata: Metadata = { title: 'Conversations' };

const PAGE_SIZE = 30;

const FILTERS: readonly { readonly status: ConversationStatus | null; readonly label: string }[] = [
  { status: null, label: 'All' },
  { status: 'escalated', label: 'Needs a person' },
  { status: 'active', label: 'Open' },
  { status: 'closed', label: 'Closed' },
  { status: 'spam', label: 'Spam' },
];

type SearchParams = Record<string, string | string[] | undefined>;

export default async function ConversationsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { session, settings, format } = await getWorkspace();
  const params = await searchParams;
  const status = readStatus(params.status);
  const before = readDate(params.before);

  let result: ListConversationsResult;

  try {
    result = await createConversationInboxService().listConversations({
      session,
      filters: { limit: PAGE_SIZE, ...(status !== null ? { status } : {}), before },
    });
  } catch (error) {
    logger.error({ err: error, tenantId: session.tenantId }, 'Inbox: conversations not loaded');

    return <LoadFailed what="your conversations" retryHref="/conversations" />;
  }

  return (
    <>
      <PageHead title="Conversations" />

      <nav
        className="filters"
        aria-label="Filter conversations"
        style={{ marginBottom: '1.25rem' }}
      >
        {FILTERS.map((filter) => (
          <Link
            key={filter.label}
            href={hrefFor(filter.status, null)}
            className="filter"
            aria-current={filter.status === status ? 'true' : undefined}
          >
            {filter.label}
          </Link>
        ))}
      </nav>

      {result.conversations.length > 0 ? (
        <PeopleList
          conversations={result.conversations}
          assistantName={settings.config.assistantName}
          format={format}
          now={Date.now()}
          showState={status !== 'escalated'}
        />
      ) : (
        <EmptyInbox status={status} isLaterPage={before !== null} />
      )}

      {result.nextCursor !== null ? (
        <p style={{ marginTop: '1.5rem' }}>
          <Link href={hrefFor(status, result.nextCursor)} className="button button-quiet">
            Older conversations
          </Link>
        </p>
      ) : null}
    </>
  );
}

function EmptyInbox({
  status,
  isLaterPage,
}: {
  readonly status: ConversationStatus | null;
  readonly isLaterPage: boolean;
}) {
  if (isLaterPage) {
    return (
      <div className="empty">
        <h2>That was the oldest one</h2>
        <Link href={hrefFor(status, null)} className="button button-quiet">
          Back to the newest
        </Link>
      </div>
    );
  }

  if (status === 'escalated') {
    return (
      <div className="empty">
        <h2>Nobody is waiting</h2>
        <p>
          When a customer asks for a person, or the assistant should not answer alone, they land
          here.
        </p>
      </div>
    );
  }

  if (status !== null) {
    return (
      <div className="empty">
        <h2>None in this list</h2>
      </div>
    );
  }

  return (
    <div className="empty">
      <h2>No conversations yet</h2>
      <p>They appear here as soon as a customer writes to your WhatsApp number.</p>
      <Link href="/settings/whatsapp" className="button">
        Connect WhatsApp
      </Link>
    </div>
  );
}

function hrefFor(status: ConversationStatus | null, before: string | null): string {
  const query = new URLSearchParams({
    ...(status !== null ? { status } : {}),
    ...(before !== null ? { before } : {}),
  }).toString();

  return query ? `/conversations?${query}` : '/conversations';
}

function readStatus(value: string | string[] | undefined): ConversationStatus | null {
  return (
    FILTERS.find((filter) => filter.status !== null && filter.status === value)?.status ?? null
  );
}

function readDate(value: string | string[] | undefined): Date | null {
  const date = typeof value === 'string' ? new Date(value) : null;

  return date === null || Number.isNaN(date.getTime()) ? null : date;
}
