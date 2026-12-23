import { describe, expect, it } from 'vitest';

import { AppError } from '@/lib/errors/app-error';
import {
  Dialog360WhatsAppTemplateClient,
  WhatsAppTemplateSyncService,
  extractTemplateItems,
  normalizeTemplate,
  type SyncedWhatsAppTemplate,
  type WhatsAppTemplateListClient,
  type WhatsAppTemplateSyncRepository,
} from '@/server/whatsapp/template-sync';

const now = new Date('2026-04-25T10:00:00.000Z');

const ownKeys = {
  resolve: async (tenantId: string) =>
    ({ apiKey: `key_of_${tenantId}`, source: 'tenant' }) as const,
};

describe('Dialog360WhatsAppTemplateClient', () => {
  it('reads the templates of a business with its own key', async () => {
    const requests: Array<{ url: string; init: RequestInit }> = [];
    const client = new Dialog360WhatsAppTemplateClient({
      apiUrl: 'https://waba-v2.360dialog.io',
      credentials: ownKeys,
      fetcher: async (url, init) => {
        requests.push({ url: url.toString(), init: init ?? {} });

        return Response.json({ data: [] });
      },
    });

    await expect(client.listTemplates('tenant_1')).resolves.toEqual({ data: [] });
    expect(requests[0]?.url).toBe(
      'https://waba-v2.360dialog.io/v1/configs/templates?limit=1000&sort=name',
    );
    expect(requests[0]?.init.headers).toMatchObject({
      'D360-API-KEY': 'key_of_tenant_1',
    });
  });

  it('raises upstream errors when template fetch fails', async () => {
    const client = new Dialog360WhatsAppTemplateClient({
      apiUrl: 'https://waba-v2.360dialog.io',
      credentials: ownKeys,
      fetcher: async () => Response.json({ error: { message: 'Down' } }, { status: 503 }),
    });

    await expect(client.listTemplates('tenant_1')).rejects.toBeInstanceOf(AppError);
  });
});

describe('WhatsAppTemplateSyncService', () => {
  it('normalizes and upserts provider templates for a tenant', async () => {
    const client = new FakeTemplateListClient({
      data: [
        {
          id: '123',
          name: 'appointment_reminder_24h',
          language: 'it',
          category: 'UTILITY',
          status: 'APPROVED',
          quality_rating: 'GREEN',
          components: [{ type: 'BODY', text: 'Ciao {{1}}' }],
        },
        {
          id: '124',
          name: 'promo',
          language_code: 'it',
          category: 'MARKETING',
          status: 'PAUSED',
        },
        {
          id: '125',
          name: 'invalid_category',
          language: 'it',
          category: 'UNKNOWN',
          status: 'APPROVED',
        },
      ],
    });
    const repository = new FakeTemplateSyncRepository();
    const service = new WhatsAppTemplateSyncService(client, repository);

    const result = await service.syncTenantTemplates({
      tenantId: 'tenant_1',
      now,
    });

    expect(result).toEqual({
      fetchedTemplates: 3,
      syncedTemplates: 2,
      skippedTemplates: 1,
    });
    expect(repository.upserts[0]).toMatchObject({
      tenantId: 'tenant_1',
      syncedAt: now,
      templates: [
        {
          externalId: '123',
          name: 'appointment_reminder_24h',
          languageCode: 'it',
          category: 'utility',
          status: 'approved',
          qualityRating: 'GREEN',
          components: [{ type: 'BODY', text: 'Ciao {{1}}' }],
        },
        {
          externalId: '124',
          name: 'promo',
          languageCode: 'it',
          category: 'marketing',
          status: 'paused',
        },
      ],
    });
  });
});

describe('WhatsAppTemplateSyncService.syncAllTenants', () => {
  it('syncs every business, and one failure does not stop the others', async () => {
    const repository = new FakeTemplateSyncRepository();
    repository.tenantIds = ['tenant_1', 'tenant_2', 'tenant_3'];
    const client: WhatsAppTemplateListClient = {
      async listTemplates(tenantId) {
        if (tenantId === 'tenant_2') {
          throw new AppError('upstream_error', 'Revoked key');
        }

        return [{ name: 'reminder', language: 'en', category: 'UTILITY', status: 'APPROVED' }];
      },
    };

    const result = await new WhatsAppTemplateSyncService(client, repository).syncAllTenants({
      now,
    });

    expect(result).toEqual({ tenants: 3, failedTenants: 1, syncedTemplates: 2 });
    expect(repository.upserts.map((upsert) => upsert.tenantId)).toEqual(['tenant_1', 'tenant_3']);
  });
});

describe('template normalization helpers', () => {
  it('extracts arrays from common provider response shapes', () => {
    expect(extractTemplateItems([{ name: 'direct' }])).toEqual([{ name: 'direct' }]);
    // What 360dialog documents for GET /v1/configs/templates.
    expect(extractTemplateItems({ count: 1, waba_templates: [{ name: 'documented' }] })).toEqual([
      { name: 'documented' },
    ]);
    expect(extractTemplateItems({ business_templates: [{ name: 'nested' }] })).toEqual([
      { name: 'nested' },
    ]);
    expect(extractTemplateItems({ data: 'not-array' })).toEqual([]);
  });

  it('maps active provider statuses to approved registry status', () => {
    expect(
      normalizeTemplate({
        name: 'appointment_confirmation',
        language: 'it',
        category: 'UTILITY',
        status: 'Active - High Quality',
      }),
    ).toMatchObject({
      status: 'approved',
      category: 'utility',
    });
  });
});

class FakeTemplateListClient implements WhatsAppTemplateListClient {
  constructor(private readonly response: unknown) {}

  async listTemplates(): Promise<unknown> {
    return this.response;
  }
}

class FakeTemplateSyncRepository implements WhatsAppTemplateSyncRepository {
  tenantIds: string[] = [];
  readonly upserts: Array<{
    tenantId: string;
    templates: SyncedWhatsAppTemplate[];
    syncedAt: Date;
  }> = [];

  async listTenantsWithWhatsApp(): Promise<string[]> {
    return this.tenantIds;
  }

  async upsertTemplates(input: {
    tenantId: string;
    templates: SyncedWhatsAppTemplate[];
    syncedAt: Date;
  }): Promise<void> {
    this.upserts.push(input);
  }
}
