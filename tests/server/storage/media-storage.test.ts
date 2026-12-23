import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/lib/errors/app-error';

const uploadMock = vi.fn();
const fromMock = vi.fn(() => ({ upload: uploadMock }));
const adminClientMock = {
  storage: {
    from: fromMock,
  },
};

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: vi.fn(() => adminClientMock),
}));

// Imported after vi.mock, or the real client would be created.
const { SupabaseTenantMediaStorage, createTenantMediaStorage } =
  await import('@/server/storage/media-storage');

describe('SupabaseTenantMediaStorage.storeVoiceMedia', () => {
  beforeEach(() => {
    uploadMock.mockReset();
    fromMock.mockClear();
  });

  it('uploads bytes to a deterministic path and returns bucket + supabase URI', async () => {
    uploadMock.mockResolvedValueOnce({ error: null });
    const storage = new SupabaseTenantMediaStorage('test-bucket');
    const bytes = new Uint8Array([0x4f, 0x67, 0x67, 0x53]); // 'OggS' magic header

    const result = await storage.storeVoiceMedia({
      tenantId: 'tenant_1',
      messageId: 'message_42',
      mediaId: 'media_abc',
      bytes,
      contentType: 'audio/ogg',
    });

    expect(result).toEqual({
      bucket: 'test-bucket',
      path: 'tenant_1/whatsapp/voice/message_42/media_abc.ogg',
      uri: 'supabase://test-bucket/tenant_1/whatsapp/voice/message_42/media_abc.ogg',
    });
    expect(fromMock).toHaveBeenCalledWith('test-bucket');
    expect(uploadMock).toHaveBeenCalledWith(
      'tenant_1/whatsapp/voice/message_42/media_abc.ogg',
      bytes,
      { contentType: 'audio/ogg', upsert: true },
    );
  });

  it('sanitizes path segments with non-alphanumeric chars to prevent traversal', async () => {
    uploadMock.mockResolvedValueOnce({ error: null });
    const storage = new SupabaseTenantMediaStorage('safe-bucket');

    const result = await storage.storeVoiceMedia({
      tenantId: '../tenant/x',
      messageId: 'msg/with/slash',
      mediaId: 'media id 9',
      bytes: new Uint8Array([1, 2, 3]),
      contentType: 'audio/mpeg',
    });

    expect(result.path).toBe('.._tenant_x/whatsapp/voice/msg_with_slash/media_id_9.mp3');
    expect(result.uri).toBe(
      'supabase://safe-bucket/.._tenant_x/whatsapp/voice/msg_with_slash/media_id_9.mp3',
    );
  });

  it('selects the correct file extension based on the content type', async () => {
    uploadMock.mockResolvedValue({ error: null });
    const storage = new SupabaseTenantMediaStorage('bucket');

    const cases: Array<{ contentType: string; expectedExt: string }> = [
      { contentType: 'audio/ogg', expectedExt: 'ogg' },
      { contentType: 'audio/mpeg', expectedExt: 'mp3' },
      { contentType: 'audio/mp4', expectedExt: 'm4a' },
      { contentType: 'audio/aac', expectedExt: 'aac' },
      { contentType: 'audio/wav', expectedExt: 'wav' },
      { contentType: 'application/octet-stream', expectedExt: 'bin' },
    ];

    for (const { contentType, expectedExt } of cases) {
      const result = await storage.storeVoiceMedia({
        tenantId: 't',
        messageId: 'm',
        mediaId: 'x',
        bytes: new Uint8Array([0]),
        contentType,
      });

      expect(result.path).toBe(`t/whatsapp/voice/m/x.${expectedExt}`);
    }
  });

  it('handles content types with charset parameter (audio/ogg; codecs=opus)', async () => {
    uploadMock.mockResolvedValueOnce({ error: null });
    const storage = new SupabaseTenantMediaStorage('bucket');

    const result = await storage.storeVoiceMedia({
      tenantId: 't',
      messageId: 'm',
      mediaId: 'x',
      bytes: new Uint8Array([0]),
      contentType: 'audio/ogg; codecs=opus',
    });

    expect(result.path).toBe('t/whatsapp/voice/m/x.ogg');
  });

  it('throws AppError(upstream_error) when the upload fails', async () => {
    uploadMock.mockResolvedValueOnce({
      error: { message: 'storage quota exceeded', name: 'StorageError' },
    });
    const storage = new SupabaseTenantMediaStorage('bucket');

    let caught: unknown;
    try {
      await storage.storeVoiceMedia({
        tenantId: 't1',
        messageId: 'm1',
        mediaId: 'a1',
        bytes: new Uint8Array([1]),
        contentType: 'audio/ogg',
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(AppError);
    expect((caught as AppError).code).toBe('upstream_error');
    expect((caught as AppError).message).toBe('Failed to store WhatsApp voice media');
    expect((caught as AppError).expose).toBe(false);
  });

  it('uses the default bucket from env when none is provided to the constructor', async () => {
    uploadMock.mockResolvedValueOnce({ error: null });
    const storage = new SupabaseTenantMediaStorage();

    const result = await storage.storeVoiceMedia({
      tenantId: 't',
      messageId: 'm',
      mediaId: 'x',
      bytes: new Uint8Array([0]),
      contentType: 'audio/ogg',
    });

    expect(typeof result.bucket).toBe('string');
    expect(result.bucket.length).toBeGreaterThan(0);
    expect(fromMock).toHaveBeenCalledWith(result.bucket);
  });
});

/** Storage as Supabase shows it: a folder is an entry with no id, gone with its last file. */
function fakeBucket(paths: string[]) {
  const files = new Set(paths);
  const bucket = {
    async list(folder: string, { limit }: { limit: number }) {
      const names = new Map<string, string | null>();

      for (const path of files) {
        if (path.startsWith(`${folder}/`)) {
          const [name = '', ...rest] = path.slice(folder.length + 1).split('/');
          names.set(name, rest.length > 0 ? null : path);
        }
      }

      return { data: [...names].map(([name, id]) => ({ name, id })).slice(0, limit), error: null };
    },
    async remove(targets: string[]) {
      return { data: targets.filter((path) => files.delete(path)), error: null };
    },
  };

  return {
    files,
    storage: new SupabaseTenantMediaStorage('bucket', {
      storage: { from: () => bucket },
    } as never),
  };
}

describe('SupabaseTenantMediaStorage erasure', () => {
  const recordings = [
    'tenant_1/whatsapp/voice/message_1/a.ogg',
    'tenant_1/whatsapp/voice/message_1/b.ogg',
    'tenant_1/whatsapp/voice/message_10/c.ogg',
    'tenant_2/whatsapp/voice/message_1/d.ogg',
  ];

  it('erases one voice message and nothing next to it', async () => {
    const { storage, files } = fakeBucket(recordings);
    await storage.eraseVoiceMessage({ tenantId: 'tenant_1', messageId: 'message_1' });

    expect([...files]).toEqual(recordings.slice(2));
  });

  it('erases everything a business stored, and only that', async () => {
    const { storage, files } = fakeBucket(recordings);
    await storage.eraseTenant('tenant_1');

    expect([...files]).toEqual(recordings.slice(3));
  });

  it('goes on past the first 1,000 recordings', async () => {
    const { storage, files } = fakeBucket(
      Array.from({ length: 2_300 }, (_, index) => `tenant_1/whatsapp/voice/m${index}/a.ogg`),
    );
    await storage.eraseTenant('tenant_1');

    expect(files.size).toBe(0);
  });

  it('fails when storage says yes and removes nothing', async () => {
    const storage = new SupabaseTenantMediaStorage('bucket', {
      storage: {
        from: () => ({
          list: async () => ({ data: [{ name: 'a.ogg', id: 'file' }], error: null }),
          remove: async () => ({ data: [], error: null }),
        }),
      },
    } as never);

    await expect(storage.eraseTenant('tenant_1')).rejects.toThrow('Failed to erase stored media');
  });
});

describe('createTenantMediaStorage', () => {
  it('returns a TenantMediaStorage instance backed by the Supabase implementation', () => {
    const storage = createTenantMediaStorage();

    expect(storage).toBeInstanceOf(SupabaseTenantMediaStorage);
  });
});
