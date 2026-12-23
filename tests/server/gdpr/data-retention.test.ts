import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  DataRetentionService,
  RETENTION_POLICY,
  type RetentionRepository,
} from '@/server/gdpr/data-retention';
import type { VoiceMessageRef } from '@/server/storage/media-storage';

const NOW = new Date('2026-07-27T12:00:00.000Z');
const PROJECT_ROOT = fileURLToPath(new URL('../../..', import.meta.url));

type Deletion = Parameters<RetentionRepository['deleteOlderThan']>[0];

function setUp(options: { deleted?: number; recordings?: VoiceMessageRef[] } = {}) {
  const deletions: Deletion[] = [];
  const steps: string[] = [];
  const repository: RetentionRepository = {
    async deleteOlderThan(input) {
      deletions.push(input);
      steps.push(`delete ${input.table}`);
      return options.deleted ?? 0;
    },
    async listExpiredRecordings() {
      return options.recordings ?? [];
    },
    async markRecordingErased({ messageId }) {
      steps.push(`unlink ${messageId}`);
    },
  };
  const media = {
    async eraseVoiceMessage({ messageId }: VoiceMessageRef) {
      steps.push(`erase ${messageId}`);
    },
  };

  return {
    deletions,
    steps,
    service: new DataRetentionService(repository, media, () => NOW),
    cutoffOf: (table: Deletion['table']) =>
      deletions.find((deletion) => deletion.table === table)?.cutoff.toISOString(),
  };
}

describe('DataRetentionService', () => {
  it('keeps conversations for 24 months, voice for 90 days and logs for 12 months', async () => {
    const { service, cutoffOf } = setUp();
    await service.sweep();

    expect(cutoffOf('messages')).toBe('2024-07-27T12:00:00.000Z');
    expect(cutoffOf('conversations')).toBe('2024-07-27T12:00:00.000Z');
    expect(cutoffOf('whatsapp_voice_jobs')).toBe('2026-04-28T12:00:00.000Z');
    expect(cutoffOf('webhook_events')).toBe('2025-07-27T12:00:00.000Z');
  });

  it('erases the audio files before the rows that point to them', async () => {
    const { service, steps } = setUp({
      recordings: [{ tenantId: 'tenant_1', messageId: 'voice_1' }],
    });
    const result = await service.sweep();

    expect(result.deleted.recordings).toBe(1);
    expect(steps.slice(0, 2)).toEqual(['erase voice_1', 'unlink voice_1']);
    expect(steps.indexOf('erase voice_1')).toBeLessThan(
      steps.indexOf('delete whatsapp_voice_jobs'),
    );
  });

  it('counts messages before their conversations take them along', async () => {
    const { service, steps } = setUp();
    await service.sweep();

    expect(steps.indexOf('delete messages')).toBeLessThan(steps.indexOf('delete conversations'));
  });

  it('erases nothing in a dry run', async () => {
    const { service, steps, deletions } = setUp({
      recordings: [{ tenantId: 'tenant_1', messageId: 'voice_1' }],
    });
    const result = await service.sweep({ dryRun: true });

    expect(result.dryRun).toBe(true);
    expect(result.deleted.recordings).toBe(1);
    expect(steps.filter((step) => !step.startsWith('delete'))).toEqual([]);
    expect(deletions.every((deletion) => deletion.dryRun)).toBe(true);
  });

  it('reports what it deleted, table by table', async () => {
    const result = await setUp({ deleted: 7 }).service.sweep();

    expect(result.deleted).toEqual({
      recordings: 0,
      messages: 7,
      conversations: 7,
      voiceJobs: 7,
      voiceEvents: 7,
      webhookEvents: 7,
    });
  });

  it('applies the limit to every table', async () => {
    const { service, deletions } = setUp();
    await service.sweep({ limit: 250 });

    expect(deletions.every((deletion) => deletion.limit === 250)).toBe(true);
  });

  /** The page is what customers agreed to: the job has to do what it says. */
  it('matches the periods published in the privacy policy', async () => {
    const policyPage = await readFile(join(PROJECT_ROOT, 'src/app/legal/privacy/page.tsx'), 'utf8');

    expect(policyPage).toContain(`Conversazioni: ${RETENTION_POLICY.conversationsMonths} mesi`);
    expect(policyPage).toContain(`Vocali audio: ${RETENTION_POLICY.voiceDays} giorni`);
    expect(policyPage).toContain(`Log tecnici: ${RETENTION_POLICY.technicalLogsMonths} mesi`);
  });
});
