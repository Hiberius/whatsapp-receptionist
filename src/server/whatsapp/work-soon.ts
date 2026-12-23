import { after } from 'next/server';

import { logger } from '@/lib/logging/logger';
import { createWhatsAppOutboxWorker } from '@/server/whatsapp/outbox';
import { createWhatsAppVoicePipelineWorker } from '@/server/whatsapp/voice-pipeline';

interface Worker {
  processReadyJobs(): Promise<unknown>;
}

/**
 * Sends the replies as soon as the response has left, so a customer does not
 * wait for the next run of the job. The jobs run every minute all the same: they
 * pick up what failed here, and two runs never take the same message.
 */
export function sendRepliesSoon(): void {
  after(() => run('outbox', createWhatsAppOutboxWorker));
}

/** The same for a webhook, which can also bring voice notes to transcribe first. */
export function answerSoon(): void {
  after(async () => {
    await run('voice', createWhatsAppVoicePipelineWorker);
    await run('outbox', createWhatsAppOutboxWorker);
  });
}

async function run(queue: 'voice' | 'outbox', createWorker: () => Worker): Promise<void> {
  try {
    await createWorker().processReadyJobs();
  } catch (error) {
    logger.error({ err: error, queue }, 'Queue not processed right away, the job will do it');
  }
}
