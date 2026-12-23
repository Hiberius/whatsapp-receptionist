import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { AppError } from '@/lib/errors/app-error';
import { logger } from '@/lib/logging/logger';
import { encryptSecret, readCredentialSecret } from '@/server/integrations/credential-encryption';

import { invalidateWhatsAppCredentials } from './client';
import { WHATSAPP_PROVIDER } from './webhook-events';

/**
 * Connects the WhatsApp number of a business. It writes the `integrations` row
 * that the webhook reads to know who an incoming message is for.
 */

export interface WhatsAppConnectionInput {
  readonly tenantId: string;
  /** The provider's `phone_number_id`: the webhook finds the business by it. */
  readonly phoneNumberId: string;
  /** Numero in formato leggibile, mostrato in interfaccia. */
  readonly displayPhoneNumber: string;
  /** The provider's API key for this number. Stored encrypted. */
  readonly apiKey: string;
}

export interface WhatsAppConnectionStatus {
  readonly connected: boolean;
  readonly phoneNumberId: string | null;
  readonly displayPhoneNumber: string | null;
  readonly status: string | null;
  readonly hasApiKey: boolean;
  readonly connectedAt: string | null;
}

interface IntegrationRow {
  id: string;
  tenant_id: string;
  external_account_id: string | null;
  external_display_id: string | null;
  status: string;
  credentials: Record<string, unknown>;
  config: Record<string, unknown>;
  created_at: string;
}

export interface WhatsAppProvisioningRepository {
  findByTenant(tenantId: string): Promise<IntegrationRow | null>;
  findByPhoneNumberId(phoneNumberId: string): Promise<IntegrationRow | null>;
  upsert(input: {
    tenantId: string;
    existingId: string | null;
    phoneNumberId: string;
    displayPhoneNumber: string;
    credentials: Record<string, unknown>;
  }): Promise<IntegrationRow>;
  revoke(input: { tenantId: string; integrationId: string }): Promise<void>;
}

/**
 * Tells the rest of the app that the credentials changed. Injected so that tests
 * do not depend on the WhatsApp client's cache, and this service does not have
 * to know who keeps one.
 */
export type CredentialsChangedListener = (tenantId: string) => void;

export class WhatsAppProvisioningService {
  constructor(
    private readonly repository: WhatsAppProvisioningRepository,
    private readonly onCredentialsChanged: CredentialsChangedListener = () => {},
  ) {}

  async connect(input: WhatsAppConnectionInput): Promise<WhatsAppConnectionStatus> {
    const phoneNumberId = input.phoneNumberId.trim();
    const apiKey = input.apiKey.trim();

    if (!phoneNumberId) {
      throw new AppError('bad_request', 'phoneNumberId is required', { expose: true });
    }

    if (!apiKey) {
      throw new AppError('bad_request', 'apiKey is required', { expose: true });
    }

    // The webhook decides who a message belongs to by `phone_number_id`. If two
    // businesses could register the same one, the second would receive the
    // first one's conversations: a takeover, not a data conflict. It is checked
    // here because the schema has no unique constraint on (provider,
    // external_account_id).
    const owner = await this.repository.findByPhoneNumberId(phoneNumberId);
    if (owner && owner.tenant_id !== input.tenantId && owner.status === 'active') {
      logger.warn(
        { tenantId: input.tenantId, conflictingTenantId: owner.tenant_id },
        'Attempt to connect a WhatsApp number that belongs to another business',
      );
      // Vague on purpose: confirming that the number exists elsewhere would
      // reveal something about another business.
      throw new AppError('conflict', 'This number is already connected to another account.', {
        expose: true,
      });
    }

    const existing = await this.repository.findByTenant(input.tenantId);

    const row = await this.repository.upsert({
      tenantId: input.tenantId,
      existingId: existing?.id ?? null,
      phoneNumberId,
      displayPhoneNumber: input.displayPhoneNumber.trim(),
      credentials: { api_key_encrypted: encryptSecret(apiKey) },
    });

    // Credentials are cached for 5 minutes: without this, outgoing messages
    // would keep failing with the old key until it expires.
    this.onCredentialsChanged(input.tenantId);

    logger.info({ tenantId: input.tenantId }, 'WhatsApp number connected');

    return toStatus(row);
  }

  async getStatus(tenantId: string): Promise<WhatsAppConnectionStatus> {
    const row = await this.repository.findByTenant(tenantId);
    return row ? toStatus(row) : DISCONNECTED;
  }

  async disconnect(tenantId: string): Promise<WhatsAppConnectionStatus> {
    const existing = await this.repository.findByTenant(tenantId);

    if (!existing) {
      return DISCONNECTED;
    }

    await this.repository.revoke({ tenantId, integrationId: existing.id });
    this.onCredentialsChanged(tenantId);
    logger.info({ tenantId }, 'WhatsApp number disconnected');

    return DISCONNECTED;
  }
}

const DISCONNECTED: WhatsAppConnectionStatus = {
  connected: false,
  phoneNumberId: null,
  displayPhoneNumber: null,
  status: null,
  hasApiKey: false,
  connectedAt: null,
};

function toStatus(row: IntegrationRow): WhatsAppConnectionStatus {
  return {
    connected: row.status === 'active',
    phoneNumberId: row.external_account_id,
    displayPhoneNumber: row.external_display_id,
    status: row.status,
    // Whether there is a key, never the key. A key for the whole install counts:
    // it is the one the client falls back to.
    hasApiKey:
      readCredentialSecret(row.credentials, 'api_key') !== null ||
      env.WHATSAPP_API_KEY.trim() !== '',
    connectedAt: row.created_at,
  };
}

class SupabaseWhatsAppProvisioningRepository implements WhatsAppProvisioningRepository {
  private readonly supabase = createSupabaseAdminClient();

  private static readonly COLUMNS =
    'id, tenant_id, external_account_id, external_display_id, status, credentials, config, created_at';

  async findByTenant(tenantId: string): Promise<IntegrationRow | null> {
    const { data, error } = await this.supabase
      .from('integrations')
      .select(SupabaseWhatsAppProvisioningRepository.COLUMNS)
      .eq('tenant_id', tenantId)
      .eq('provider', WHATSAPP_PROVIDER)
      .maybeSingle();

    if (error) {
      throw new AppError('internal', 'Failed to read WhatsApp integration', { cause: error });
    }

    return (data as IntegrationRow | null) ?? null;
  }

  async findByPhoneNumberId(phoneNumberId: string): Promise<IntegrationRow | null> {
    // Looks across businesses on purpose: it has to find out whether the number
    // is already taken. The only query here without a tenant filter, and the
    // reason the row itself is never returned to the caller.
    const { data, error } = await this.supabase
      .from('integrations')
      .select(SupabaseWhatsAppProvisioningRepository.COLUMNS)
      .eq('provider', WHATSAPP_PROVIDER)
      .eq('external_account_id', phoneNumberId)
      .maybeSingle();

    if (error) {
      throw new AppError('internal', 'Failed to check WhatsApp number ownership', { cause: error });
    }

    return (data as IntegrationRow | null) ?? null;
  }

  async upsert(input: {
    tenantId: string;
    existingId: string | null;
    phoneNumberId: string;
    displayPhoneNumber: string;
    credentials: Record<string, unknown>;
  }): Promise<IntegrationRow> {
    const mutation = {
      tenant_id: input.tenantId,
      provider: WHATSAPP_PROVIDER,
      external_account_id: input.phoneNumberId,
      external_display_id: input.displayPhoneNumber || null,
      status: 'active',
      credentials: input.credentials,
      config: { phone_number_id: input.phoneNumberId },
      updated_at: new Date().toISOString(),
    };

    const query =
      input.existingId !== null
        ? this.supabase
            .from('integrations')
            .update(mutation)
            .eq('id', input.existingId)
            .eq('tenant_id', input.tenantId)
        : this.supabase.from('integrations').insert(mutation);

    const { data, error } = await query
      .select(SupabaseWhatsAppProvisioningRepository.COLUMNS)
      .single();

    if (error) {
      throw new AppError('internal', 'Failed to save WhatsApp integration', { cause: error });
    }

    return data as IntegrationRow;
  }

  async revoke(input: { tenantId: string; integrationId: string }): Promise<void> {
    const { error } = await this.supabase
      .from('integrations')
      .update({ status: 'revoked', updated_at: new Date().toISOString() })
      .eq('id', input.integrationId)
      .eq('tenant_id', input.tenantId);

    if (error) {
      throw new AppError('internal', 'Failed to revoke WhatsApp integration', { cause: error });
    }
  }
}

export function createWhatsAppProvisioningService(
  repository: WhatsAppProvisioningRepository = new SupabaseWhatsAppProvisioningRepository(),
  onCredentialsChanged: CredentialsChangedListener = invalidateWhatsAppCredentials,
): WhatsAppProvisioningService {
  return new WhatsAppProvisioningService(repository, onCredentialsChanged);
}
