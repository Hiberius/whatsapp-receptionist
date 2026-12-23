import { AppError } from '@/lib/errors/app-error';
import { logger } from '@/lib/logging/logger';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { inBatches } from '@/lib/supabase/read-all';

import {
  createTenantMediaStorage,
  type MediaEraser,
  type VoiceMessageRef,
} from '@/server/storage/media-storage';

/**
 * How long data is kept. These numbers are a promise made in `/legal/privacy`,
 * "Retention": change them there too. A test compares the two.
 */
export const RETENTION_POLICY = {
  conversationsMonths: 24,
  voiceDays: 90,
  technicalLogsMonths: 12,
} as const;

/** The tables that expire, and the column that says how old a row is. */
export const EXPIRING_TABLES = {
  messages: 'created_at',
  conversations: 'last_message_at',
  whatsapp_voice_jobs: 'created_at',
  voice_events: 'created_at',
  webhook_events: 'received_at',
} as const;

export type ExpiringTable = keyof typeof EXPIRING_TABLES;

/** The job runs every day: many short runs, so it never holds a busy table for long. */
const DEFAULT_BATCH_LIMIT = 5_000;

/** Each recording takes three requests, and a cron run has minutes. */
const RECORDINGS_PER_RUN = 1_000;
const RECORDINGS_AT_ONCE = 20;

/** Ids travel in the URL, which has a maximum length. */
const IDS_PER_REQUEST = 100;

type Expired = { cutoff: Date; limit: number };

export interface RetentionSweepResult {
  readonly executedAt: string;
  readonly dryRun: boolean;
  readonly deleted: {
    readonly recordings: number;
    readonly messages: number;
    readonly conversations: number;
    readonly voiceJobs: number;
    readonly voiceEvents: number;
    readonly webhookEvents: number;
  };
  readonly cutoffs: {
    readonly conversations: string;
    readonly voice: string;
    readonly technicalLogs: string;
  };
}

export interface RetentionRepository {
  /** Returns how many rows it deleted, or would delete in a dry run. */
  deleteOlderThan(input: Expired & { table: ExpiringTable; dryRun: boolean }): Promise<number>;
  /** Voice messages whose audio file is still stored. */
  listExpiredRecordings(input: Expired): Promise<VoiceMessageRef[]>;
  markRecordingErased(message: VoiceMessageRef): Promise<void>;
}

export class DataRetentionService {
  constructor(
    private readonly repository: RetentionRepository,
    private readonly media: Pick<MediaEraser, 'eraseVoiceMessage'>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async sweep(options: { dryRun?: boolean; limit?: number } = {}): Promise<RetentionSweepResult> {
    const dryRun = options.dryRun ?? false;
    const limit = options.limit ?? DEFAULT_BATCH_LIMIT;
    const now = this.now();
    const conversationsCutoff = monthsBefore(now, RETENTION_POLICY.conversationsMonths);
    const voiceCutoff = daysBefore(now, RETENTION_POLICY.voiceDays);
    const technicalCutoff = monthsBefore(now, RETENTION_POLICY.technicalLogsMonths);
    const recordingsLimit = Math.min(limit, RECORDINGS_PER_RUN);
    const deleteFrom = (table: ExpiringTable, cutoff: Date, max = limit): Promise<number> =>
      this.repository.deleteOlderThan({ table, cutoff, limit: max, dryRun });

    // Files first: the rows are what says which files exist.
    const recordings = await this.eraseRecordings(
      { cutoff: voiceCutoff, limit: recordingsLimit },
      dryRun,
    );
    // Then messages before conversations, which would take them along uncounted.
    const messages = await deleteFrom('messages', conversationsCutoff);
    const conversations = await deleteFrom('conversations', conversationsCutoff);
    const voiceJobs = await deleteFrom('whatsapp_voice_jobs', voiceCutoff, recordingsLimit);
    const voiceEvents = await deleteFrom('voice_events', voiceCutoff);
    const webhookEvents = await deleteFrom('webhook_events', technicalCutoff);

    const result: RetentionSweepResult = {
      executedAt: now.toISOString(),
      dryRun,
      deleted: { recordings, messages, conversations, voiceJobs, voiceEvents, webhookEvents },
      cutoffs: {
        conversations: conversationsCutoff.toISOString(),
        voice: voiceCutoff.toISOString(),
        technicalLogs: technicalCutoff.toISOString(),
      },
    };

    logger.info({ dryRun, deleted: result.deleted }, 'Retention sweep finished');

    return result;
  }

  private async eraseRecordings(expired: Expired, dryRun: boolean): Promise<number> {
    const recordings = await this.repository.listExpiredRecordings(expired);

    if (!dryRun) {
      for (const batch of inBatches(recordings, RECORDINGS_AT_ONCE)) {
        await Promise.all(
          batch.map(async (recording) => {
            await this.media.eraseVoiceMessage(recording);
            await this.repository.markRecordingErased(recording);
          }),
        );
      }
    }

    return recordings.length;
  }
}

/** 31 March minus one month is 3 March: a few days do not matter here. */
function monthsBefore(reference: Date, months: number): Date {
  const cutoff = new Date(reference);
  cutoff.setMonth(cutoff.getMonth() - months);
  return cutoff;
}

function daysBefore(reference: Date, days: number): Date {
  return new Date(reference.getTime() - days * 24 * 60 * 60 * 1000);
}

export class SupabaseRetentionRepository implements RetentionRepository {
  private readonly supabase = createSupabaseAdminClient();

  async deleteOlderThan(
    input: Expired & { table: ExpiringTable; dryRun: boolean },
  ): Promise<number> {
    const { table, limit, dryRun } = input;
    const column = EXPIRING_TABLES[table];
    const cutoff = input.cutoff.toISOString();

    if (dryRun) {
      const { count, error } = await this.supabase
        .from(table)
        .select('id', { count: 'exact', head: true })
        .lt(column, cutoff);

      if (error) {
        throw retentionError(`Failed to count expired rows in ${table}`, error);
      }

      return Math.min(count ?? 0, limit);
    }

    let deleted = 0;

    // PostgREST ignores `limit` on a delete and removes every match, so pick the
    // rows first and delete exactly those.
    while (deleted < limit) {
      const batchSize = Math.min(IDS_PER_REQUEST, limit - deleted);
      const expired = await this.supabase
        .from(table)
        .select('id')
        .lt(column, cutoff)
        .order(column, { ascending: true })
        .limit(batchSize);

      if (expired.error) {
        throw retentionError(`Failed to read expired rows of ${table}`, expired.error);
      }

      const ids = (expired.data as Array<{ id: string }>).map((row) => row.id);

      if (ids.length === 0) {
        break;
      }

      const { error } = await this.supabase.from(table).delete().in('id', ids);

      if (error) {
        throw retentionError(`Failed to delete expired rows from ${table}`, error);
      }

      deleted += ids.length;
    }

    return deleted;
  }

  async listExpiredRecordings(input: Expired): Promise<VoiceMessageRef[]> {
    const cutoff = input.cutoff.toISOString();
    const [transcribed, jobs] = await Promise.all([
      this.supabase
        .from('messages')
        .select('id, tenant_id')
        .eq('message_type', 'audio')
        .neq('media_urls', '{}')
        .lt('created_at', cutoff)
        .order('created_at', { ascending: true })
        .limit(input.limit),
      // A note that could not be transcribed has a file and no link to it.
      this.supabase
        .from('whatsapp_voice_jobs')
        .select('message_id, tenant_id')
        .lt('created_at', cutoff)
        .order('created_at', { ascending: true })
        .limit(input.limit),
    ]);
    const error = transcribed.error ?? jobs.error;

    if (error) {
      throw retentionError('Failed to list expired recordings', error);
    }

    const recordings = [
      ...(transcribed.data as Array<{ id: string; tenant_id: string }>).map((row) => ({
        tenantId: row.tenant_id,
        messageId: row.id,
      })),
      ...(jobs.data as Array<{ message_id: string; tenant_id: string }>).map((row) => ({
        tenantId: row.tenant_id,
        messageId: row.message_id,
      })),
    ];

    return [...new Map(recordings.map((item) => [item.messageId, item])).values()];
  }

  async markRecordingErased(message: VoiceMessageRef): Promise<void> {
    const { error } = await this.supabase
      .from('messages')
      .update({ media_urls: [] })
      .eq('tenant_id', message.tenantId)
      .eq('id', message.messageId);

    if (error) {
      throw retentionError('Failed to unlink an erased recording', error);
    }
  }
}

export function createDataRetentionService(): DataRetentionService {
  return new DataRetentionService(new SupabaseRetentionRepository(), createTenantMediaStorage());
}

function retentionError(message: string, cause: unknown): AppError {
  return new AppError('upstream_error', message, { cause, expose: false });
}
