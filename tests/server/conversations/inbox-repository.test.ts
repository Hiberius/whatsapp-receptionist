// The Supabase side of the inbox: lists, reads, updates, audit log. The fake
// client answers from a queue. The rules of the service are in inbox.test.ts.

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/lib/errors/app-error';

type FromResult = {
  data: unknown;
  error: unknown;
};

interface FluentBuilder {
  select: (...args: unknown[]) => FluentBuilder;
  insert: (...args: unknown[]) => FluentBuilder;
  update: (...args: unknown[]) => FluentBuilder;
  upsert: (...args: unknown[]) => FluentBuilder;
  eq: (...args: unknown[]) => FluentBuilder;
  order: (...args: unknown[]) => FluentBuilder;
  limit: (...args: unknown[]) => FluentBuilder;
  lt: (...args: unknown[]) => FluentBuilder;
  maybeSingle: () => Promise<FromResult>;
  single: () => Promise<FromResult>;
  then?: (resolve: (value: FromResult) => void) => void;
}

const state: {
  fromCalls: string[];
  /**
   * Every `.eq()`, with its column and value. Without this record the fake took
   * any chain, and removing a `tenant_id` filter from the code left the tests green.
   */
  eqCalls: Array<{ table: string; column: unknown; value: unknown }>;
  insertOps: Array<{ table: string; payload: unknown }>;
  updateOps: Array<{ table: string; payload: unknown }>;
  // For chains that are awaited without `.single()`, such as lists.
  thenableQueue: FromResult[];
  // queue per .maybeSingle()
  maybeSingleQueue: FromResult[];
  // errore per chain di update/insert/upsert chiusi via .eq().eq()
  updateThenable: FromResult | null;
} = {
  fromCalls: [],
  eqCalls: [],
  insertOps: [],
  updateOps: [],
  thenableQueue: [],
  maybeSingleQueue: [],
  updateThenable: null,
};

function popOrDefault(queue: FromResult[]): FromResult {
  return queue.shift() ?? { data: null, error: null };
}

function makeBuilder(table: string): FluentBuilder {
  const builder: FluentBuilder = {
    select: () => builder,
    insert: (payload: unknown) => {
      state.insertOps.push({ table, payload });
      // An insert ends with `.eq()` or is awaited as it is.
      const tail: FluentBuilder & {
        then: (resolve: (value: FromResult) => void) => void;
      } = {
        select: () => tail,
        insert: () => tail,
        update: () => tail,
        upsert: () => tail,
        eq: (column: unknown, value: unknown) => {
          state.eqCalls.push({ table, column, value });
          return tail;
        },
        order: () => tail,
        limit: () => tail,
        lt: () => tail,
        maybeSingle: async () => popOrDefault(state.maybeSingleQueue),
        single: async () => popOrDefault(state.thenableQueue),
        then: (resolve) => resolve(state.updateThenable ?? { data: null, error: null }),
      };

      return tail;
    },
    update: (payload: unknown) => {
      state.updateOps.push({ table, payload });
      // An update ends with `.eq().select().maybeSingle()`, the audit log with
      // `.eq()`. Everything can be chained, and the last call takes the next answer.
      return builder;
    },
    upsert: (payload: unknown) => {
      state.insertOps.push({ table: `${table}:upsert`, payload });
      return builder;
    },
    eq: (column: unknown, value: unknown) => {
      state.eqCalls.push({ table, column, value });
      return builder;
    },
    order: () => builder,
    limit: () => listTerminator(),
    lt: () => builder,
    maybeSingle: async () => popOrDefault(state.maybeSingleQueue),
    single: async () => popOrDefault(state.thenableQueue),
  };

  function listTerminator(): FluentBuilder {
    // Lists are awaited after `.order().limit()`.
    const tail: FluentBuilder & {
      then: (resolve: (value: FromResult) => void) => void;
    } = {
      select: () => tail,
      insert: () => tail,
      update: () => tail,
      upsert: () => tail,
      eq: (column: unknown, value: unknown) => {
        state.eqCalls.push({ table, column, value });
        return tail;
      },
      order: () => tail,
      limit: () => tail,
      lt: () => tail,
      maybeSingle: async () => popOrDefault(state.maybeSingleQueue),
      single: async () => popOrDefault(state.thenableQueue),
      then: (resolve) => resolve(popOrDefault(state.thenableQueue)),
    };

    return tail;
  }

  return builder;
}

const adminClientMock = {
  from: vi.fn((table: string) => {
    state.fromCalls.push(table);
    return makeBuilder(table);
  }),
};

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: vi.fn(() => adminClientMock),
}));

const { SupabaseConversationInboxRepository } = await import('@/server/conversations/inbox');

beforeEach(() => {
  state.fromCalls = [];
  state.eqCalls = [];
  state.insertOps = [];
  state.updateOps = [];
  state.thenableQueue = [];
  state.maybeSingleQueue = [];
  state.updateThenable = null;
  adminClientMock.from.mockClear();
});

describe('SupabaseConversationInboxRepository.listConversations', () => {
  it('maps Supabase rows to ConversationSummary list (happy path)', async () => {
    // Arrange
    state.thenableQueue.push({
      data: [
        {
          id: 'conv_1',
          channel: 'whatsapp',
          customer_identifier: '393331112233',
          customer_name: 'Mario',
          status: 'active',
          ai_enabled: true,
          last_message_at: '2026-05-08T11:00:00.000Z',
          metadata: { provider: 'whatsapp_360dialog' },
          created_at: '2026-05-01T08:00:00.000Z',
          updated_at: '2026-05-08T11:00:00.000Z',
          messages: [
            previewRow('ai', 'I have asked the team to step in.'),
            previewRow('customer', 'Can I talk to a person?'),
            previewRow('customer', 'Hello'),
          ],
        },
      ],
      error: null,
    });
    const repo = new SupabaseConversationInboxRepository();

    // Act
    const result = await repo.listConversations({
      tenantId: 'tenant_1',
      filters: { limit: 30, before: null },
    });

    // Assert
    expect(result).toEqual([
      {
        id: 'conv_1',
        channel: 'whatsapp',
        customerIdentifier: '393331112233',
        customerName: 'Mario',
        status: 'active',
        aiEnabled: true,
        lastMessageAt: '2026-05-08T11:00:00.000Z',
        metadata: { provider: 'whatsapp_360dialog' },
        createdAt: '2026-05-01T08:00:00.000Z',
        updatedAt: '2026-05-08T11:00:00.000Z',
        latestMessage: expect.objectContaining({
          senderType: 'ai',
          content: 'I have asked the team to step in.',
        }),
        // What a person needs to read before answering, not the reply of the assistant.
        latestCustomerMessage: expect.objectContaining({
          senderType: 'customer',
          content: 'Can I talk to a person?',
        }),
      },
    ]);
  });

  it('returns empty array when supabase returns null data', async () => {
    // Arrange
    state.thenableQueue.push({ data: null, error: null });
    const repo = new SupabaseConversationInboxRepository();

    // Act
    const result = await repo.listConversations({
      tenantId: 'tenant_1',
      filters: { limit: 10, before: null },
    });

    // Assert
    expect(result).toEqual([]);
  });

  it('throws upstream_error AppError when supabase reports error', async () => {
    // Arrange
    state.thenableQueue.push({ data: null, error: { message: 'rls denied' } });
    const repo = new SupabaseConversationInboxRepository();

    // Act + Assert
    await expect(
      repo.listConversations({
        tenantId: 'tenant_1',
        filters: { limit: 10, before: null },
      }),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('handles invalid metadata gracefully (returns {} for non-objects)', async () => {
    // Metadata that is a string becomes {}.
    state.thenableQueue.push({
      data: [
        {
          id: 'conv_2',
          channel: 'whatsapp',
          customer_identifier: '+39000',
          customer_name: null,
          status: 'closed',
          ai_enabled: false,
          last_message_at: '2026-05-08T11:00:00.000Z',
          metadata: 'corrupted-string',
          created_at: '2026-05-01T08:00:00.000Z',
          updated_at: '2026-05-08T11:00:00.000Z',
        },
      ],
      error: null,
    });
    const repo = new SupabaseConversationInboxRepository();

    // Act
    const result = await repo.listConversations({
      tenantId: 't',
      filters: { limit: 1, before: null },
    });

    // Assert
    expect(result[0]?.metadata).toEqual({});
  });
});

describe('SupabaseConversationInboxRepository.listMessages', () => {
  it('reads the newest messages and gives them back oldest first', async () => {
    state.thenableQueue.push({
      data: [
        previewRow('ai', 'newest', '2026-05-08T11:00:02.000Z'),
        previewRow('customer', 'before it', '2026-05-08T11:00:01.000Z'),
      ],
      error: null,
    });

    const messages = await new SupabaseConversationInboxRepository().listMessages({
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
      limit: 2,
    });

    expect(messages.map(({ content }) => content)).toEqual(['before it', 'newest']);
    expect(state.eqCalls).toContainEqual({
      table: 'messages',
      column: 'tenant_id',
      value: 'tenant_1',
    });
  });
});

describe('SupabaseConversationInboxRepository.getConversation', () => {
  it('returns null when conversation is not found', async () => {
    // Arrange
    state.maybeSingleQueue.push({ data: null, error: null });
    const repo = new SupabaseConversationInboxRepository();

    // Act
    const result = await repo.getConversation({
      tenantId: 'tenant_1',
      conversationId: 'missing',
    });

    // Assert
    expect(result).toBeNull();
  });

  it('throws upstream_error on supabase error', async () => {
    // Arrange
    state.maybeSingleQueue.push({ data: null, error: { message: 'pg error' } });
    const repo = new SupabaseConversationInboxRepository();

    // Act + Assert
    await expect(
      repo.getConversation({ tenantId: 't', conversationId: 'c' }),
    ).rejects.toMatchObject({ code: 'upstream_error' });
  });
});

describe('SupabaseConversationInboxRepository.recordAuditLog', () => {
  it('writes audit_log entry without throwing when insert succeeds', async () => {
    // Arrange
    state.updateThenable = { data: null, error: null };
    const repo = new SupabaseConversationInboxRepository();

    // Act + Assert
    await expect(
      repo.recordAuditLog({
        tenantId: 'tenant_1',
        userId: 'user_1',
        action: 'conversations.conversation.updated',
        resourceType: 'conversation',
        resourceId: 'conv_1',
        ipAddress: '203.0.113.10',
        userAgent: 'Vitest',
        metadata: { fields: ['status'] },
      }),
    ).resolves.toBeUndefined();
    expect(state.insertOps.some((op) => op.table === 'audit_log')).toBe(true);
  });

  it('throws upstream_error when audit insert fails', async () => {
    // Arrange
    state.updateThenable = { data: null, error: { message: 'fk' } };
    const repo = new SupabaseConversationInboxRepository();

    // Act + Assert
    await expect(
      repo.recordAuditLog({
        tenantId: 't',
        userId: 'u',
        action: 'a',
        resourceType: 'conversation',
        resourceId: null,
        ipAddress: null,
        userAgent: null,
        metadata: {},
      }),
    ).rejects.toMatchObject({ code: 'upstream_error' });
  });
});

/**
 * The server reads with the service role, which row level security does not
 * stop. These `tenant_id` filters are what keeps businesses apart, so every
 * read must carry its own.
 */
describe('SupabaseConversationInboxRepository — isolamento tenant', () => {
  function tenantFilters(): Array<{ table: string; column: unknown; value: unknown }> {
    return state.eqCalls.filter((call) => call.column === 'tenant_id');
  }

  it('filters by business when it lists conversations', async () => {
    state.thenableQueue.push({ data: [], error: null });
    const repo = new SupabaseConversationInboxRepository();

    await repo.listConversations({
      tenantId: 'tenant_1',
      filters: { limit: 30, before: null },
    });

    expect(tenantFilters()).toContainEqual({
      table: 'conversations',
      column: 'tenant_id',
      value: 'tenant_1',
    });
  });

  it('filters by business when it reads one conversation', async () => {
    state.maybeSingleQueue.push({ data: null, error: null });
    const repo = new SupabaseConversationInboxRepository();

    await repo.getConversation({ tenantId: 'tenant_1', conversationId: 'conv_1' });

    expect(tenantFilters()).toContainEqual({
      table: 'conversations',
      column: 'tenant_id',
      value: 'tenant_1',
    });
  });

  it('filters by business when it lists messages', async () => {
    state.thenableQueue.push({ data: [], error: null });
    const repo = new SupabaseConversationInboxRepository();

    await repo.listMessages({
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
      limit: 50,
    });

    // The conversation id is not enough: a guessed or leaked one would open the
    // messages of another business.
    expect(tenantFilters()).toContainEqual({
      table: 'messages',
      column: 'tenant_id',
      value: 'tenant_1',
    });
  });

  it('never filters by a business other than the one asked for', async () => {
    state.thenableQueue.push({ data: [], error: null });
    const repo = new SupabaseConversationInboxRepository();

    await repo.listConversations({
      tenantId: 'tenant_1',
      filters: { limit: 30, before: null },
    });

    const foreign = tenantFilters().filter((call) => call.value !== 'tenant_1');
    expect(foreign).toEqual([]);
  });
});

function previewRow(
  senderType: string,
  content: string,
  createdAt = '2026-05-08T11:00:00.000Z',
): Record<string, unknown> {
  return {
    sender_type: senderType,
    content,
    transcript_text: null,
    message_type: 'text',
    created_at: createdAt,
  };
}
