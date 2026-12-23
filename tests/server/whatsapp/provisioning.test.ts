import { beforeEach, describe, expect, it } from 'vitest';

import {
  createWhatsAppProvisioningService,
  type WhatsAppProvisioningRepository,
} from '@/server/whatsapp/provisioning';

const ENCRYPTION_KEY = 'test-secret-with-at-least-32-characters';

interface Row {
  id: string;
  tenant_id: string;
  external_account_id: string | null;
  external_display_id: string | null;
  status: string;
  credentials: Record<string, unknown>;
  config: Record<string, unknown>;
  created_at: string;
}

/**
 * In memory, with the meaning of the real queries: `findByTenant` filters by
 * business and `findByPhoneNumberId` does not, because it checks who owns a number.
 */
function createFakeRepository(seed: Row[] = []) {
  const rows: Row[] = [...seed];
  let sequence = seed.length;

  const repository: WhatsAppProvisioningRepository = {
    async findByTenant(tenantId) {
      return rows.find((row) => row.tenant_id === tenantId) ?? null;
    },
    async findByPhoneNumberId(phoneNumberId) {
      return rows.find((row) => row.external_account_id === phoneNumberId) ?? null;
    },
    async upsert(input) {
      const existing = input.existingId
        ? rows.find((row) => row.id === input.existingId)
        : undefined;

      if (existing) {
        existing.external_account_id = input.phoneNumberId;
        existing.external_display_id = input.displayPhoneNumber || null;
        existing.status = 'active';
        existing.credentials = input.credentials;
        return existing;
      }

      sequence += 1;
      const created: Row = {
        id: `integration_${sequence}`,
        tenant_id: input.tenantId,
        external_account_id: input.phoneNumberId,
        external_display_id: input.displayPhoneNumber || null,
        status: 'active',
        credentials: input.credentials,
        config: { phone_number_id: input.phoneNumberId },
        created_at: '2026-07-27T08:00:00.000Z',
      };
      rows.push(created);
      return created;
    },
    async revoke(input) {
      const row = rows.find((r) => r.id === input.integrationId && r.tenant_id === input.tenantId);
      if (row) row.status = 'revoked';
    },
  };

  return { repository, rows };
}

function activeRow(overrides: Partial<Row>): Row {
  return {
    id: 'integration_seed',
    tenant_id: 'tenant_a',
    external_account_id: 'phone_123',
    external_display_id: '+39 02 1234567',
    status: 'active',
    credentials: {},
    config: {},
    created_at: '2026-07-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('WhatsAppProvisioningService', () => {
  beforeEach(() => {
    process.env.INTEGRATION_CREDENTIALS_ENCRYPTION_KEY = ENCRYPTION_KEY;
  });

  it('connects a number, and the webhook finds its business', async () => {
    const { repository, rows } = createFakeRepository();
    const service = createWhatsAppProvisioningService(repository);

    const status = await service.connect({
      tenantId: 'tenant_a',
      phoneNumberId: 'phone_123',
      displayPhoneNumber: '+39 02 1234567',
      apiKey: 'super_secret_api_key',
    });

    expect(status.connected).toBe(true);
    expect(status.phoneNumberId).toBe('phone_123');
    // The column read by `resolveTenantByPhoneNumberId`.
    expect(rows[0]?.external_account_id).toBe('phone_123');
    expect(rows[0]?.status).toBe('active');
  });

  it('stores the API key encrypted and never returns it', async () => {
    const { repository, rows } = createFakeRepository();
    const service = createWhatsAppProvisioningService(repository);

    const status = await service.connect({
      tenantId: 'tenant_a',
      phoneNumberId: 'phone_123',
      displayPhoneNumber: '',
      apiKey: 'super_secret_api_key',
    });

    expect(status.hasApiKey).toBe(true);
    expect(JSON.stringify(status)).not.toContain('super_secret_api_key');
    expect(JSON.stringify(rows[0]?.credentials)).not.toContain('super_secret_api_key');
  });

  it('refuses a number that belongs to another business', async () => {
    // Without this, business B would receive the conversations of business A: the
    // webhook gives each message to the first active record with that number.
    const { repository } = createFakeRepository([activeRow({ tenant_id: 'tenant_a' })]);
    const service = createWhatsAppProvisioningService(repository);

    await expect(
      service.connect({
        tenantId: 'tenant_b',
        phoneNumberId: 'phone_123',
        displayPhoneNumber: '',
        apiKey: 'attacker_api_key',
      }),
    ).rejects.toThrow('already connected to a');
  });

  it('does not say who has the number', async () => {
    const { repository } = createFakeRepository([activeRow({ tenant_id: 'tenant_a' })]);
    const service = createWhatsAppProvisioningService(repository);

    const error = await service
      .connect({
        tenantId: 'tenant_b',
        phoneNumberId: 'phone_123',
        displayPhoneNumber: '',
        apiKey: 'attacker_api_key',
      })
      .catch((caught: Error) => caught);

    expect((error as Error).message).not.toContain('tenant_a');
  });

  it('gives a number to someone else once it is disconnected', async () => {
    const { repository } = createFakeRepository([
      activeRow({ tenant_id: 'tenant_a', status: 'revoked' }),
    ]);
    const service = createWhatsAppProvisioningService(repository);

    const status = await service.connect({
      tenantId: 'tenant_b',
      phoneNumberId: 'phone_123',
      displayPhoneNumber: '',
      apiKey: 'new_tenant_api_key',
    });

    expect(status.connected).toBe(true);
  });

  it('lets a business update its own number', async () => {
    const { repository, rows } = createFakeRepository([activeRow({ tenant_id: 'tenant_a' })]);
    const service = createWhatsAppProvisioningService(repository);

    await service.connect({
      tenantId: 'tenant_a',
      phoneNumberId: 'phone_123',
      displayPhoneNumber: '+39 02 9999999',
      apiKey: 'rotated_api_key',
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]?.external_display_id).toBe('+39 02 9999999');
  });

  it('reports a business without integrations as not connected', async () => {
    const { repository } = createFakeRepository();
    const service = createWhatsAppProvisioningService(repository);

    const status = await service.getStatus('tenant_without_integration');

    expect(status.connected).toBe(false);
    expect(status.hasApiKey).toBe(false);
  });

  it('disconnects without deleting the row, so the history stays', async () => {
    const { repository, rows } = createFakeRepository([activeRow({ tenant_id: 'tenant_a' })]);
    const service = createWhatsAppProvisioningService(repository);

    const status = await service.disconnect('tenant_a');

    expect(status.connected).toBe(false);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe('revoked');
  });

  it('refuses an empty API key', async () => {
    const { repository } = createFakeRepository();
    const service = createWhatsAppProvisioningService(repository);

    await expect(
      service.connect({
        tenantId: 'tenant_a',
        phoneNumberId: 'phone_123',
        displayPhoneNumber: '',
        apiKey: '   ',
      }),
    ).rejects.toThrow('apiKey is required');
  });
});
