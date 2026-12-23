import { AppError } from '@/lib/errors/app-error';
import { env } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { SUPABASE_PAGE_SIZE } from '@/lib/supabase/read-all';
import { extensionForMimeType } from '@/server/whatsapp/media';

export type StoreVoiceMediaInput = {
  tenantId: string;
  messageId: string;
  mediaId: string;
  bytes: Uint8Array;
  contentType: string;
};

export type StoredVoiceMedia = {
  bucket: string;
  path: string;
  uri: string;
};

export interface TenantMediaStorage {
  storeVoiceMedia(input: StoreVoiceMediaInput): Promise<StoredVoiceMedia>;
}

export type VoiceMessageRef = { tenantId: string; messageId: string };

/** Deleting a database row leaves its file in storage: the two go separately. */
export interface MediaEraser {
  eraseVoiceMessage(message: VoiceMessageRef): Promise<void>;
  eraseTenant(tenantId: string): Promise<void>;
}

type StorageClient = Pick<ReturnType<typeof createSupabaseAdminClient>, 'storage'>;

export class SupabaseTenantMediaStorage implements TenantMediaStorage, MediaEraser {
  constructor(
    private readonly bucket = env.SUPABASE_MEDIA_BUCKET,
    private readonly supabase: StorageClient = createSupabaseAdminClient(),
  ) {}

  async storeVoiceMedia(input: StoreVoiceMediaInput): Promise<StoredVoiceMedia> {
    const fileName = `${safePathSegment(input.mediaId)}.${extensionForMimeType(input.contentType)}`;
    const path = `${voiceMessageFolder(input)}/${fileName}`;

    const { error } = await this.supabase.storage.from(this.bucket).upload(path, input.bytes, {
      contentType: input.contentType,
      upsert: true,
    });

    if (error) {
      throw new AppError('upstream_error', 'Failed to store WhatsApp voice media', {
        cause: error,
        expose: false,
      });
    }

    return {
      bucket: this.bucket,
      path,
      uri: `supabase://${this.bucket}/${path}`,
    };
  }

  async eraseVoiceMessage(message: VoiceMessageRef): Promise<void> {
    await this.eraseFolder(voiceMessageFolder(message));
  }

  async eraseTenant(tenantId: string): Promise<void> {
    await this.eraseFolder(safePathSegment(tenantId));
  }

  private async eraseFolder(folder: string): Promise<void> {
    const bucket = this.supabase.storage.from(this.bucket);

    for (;;) {
      const { data, error } = await bucket.list(folder, { limit: SUPABASE_PAGE_SIZE });

      if (error) {
        throw eraseError(error);
      }

      // Storage has no real folders: a folder is an entry without an id, and it
      // disappears when its last file does.
      const files = data.filter((entry) => entry.id !== null);
      const folders = data.filter((entry) => entry.id === null);

      for (const child of folders) {
        await this.eraseFolder(`${folder}/${child.name}`);
      }

      if (files.length > 0) {
        const removed = await bucket.remove(files.map((file) => `${folder}/${file.name}`));

        if (removed.error || removed.data.length === 0) {
          throw eraseError(removed.error ?? `Nothing was removed from ${folder}`);
        }
      }

      if (data.length < SUPABASE_PAGE_SIZE) {
        return;
      }
    }
  }
}

export function createTenantMediaStorage(): SupabaseTenantMediaStorage {
  return new SupabaseTenantMediaStorage();
}

function voiceMessageFolder({ tenantId, messageId }: VoiceMessageRef): string {
  return `${safePathSegment(tenantId)}/whatsapp/voice/${safePathSegment(messageId)}`;
}

function eraseError(cause: unknown): AppError {
  return new AppError('upstream_error', 'Failed to erase stored media', { cause, expose: false });
}

function safePathSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '_');
}
