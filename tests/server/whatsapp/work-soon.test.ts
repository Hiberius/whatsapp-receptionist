import { beforeEach, describe, expect, it, vi } from 'vitest';

type Task = () => Promise<void>;

const { tasks, calls, workers, logged } = vi.hoisted(() => ({
  tasks: [] as Task[],
  calls: [] as string[],
  workers: { voiceFails: false },
  logged: vi.fn(),
}));

vi.mock('next/server', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  after: (task: Task) => tasks.push(task),
}));
vi.mock('@/lib/logging/logger', () => ({ logger: { error: logged } }));
vi.mock('@/server/whatsapp/outbox', () => ({
  createWhatsAppOutboxWorker: () => ({
    processReadyJobs: async () => calls.push('outbox'),
  }),
}));
vi.mock('@/server/whatsapp/voice-pipeline', () => ({
  createWhatsAppVoicePipelineWorker: () => ({
    processReadyJobs: async () => {
      if (workers.voiceFails) throw new Error('no transcription service');
      calls.push('voice');
    },
  }),
}));

import { answerSoon, sendRepliesSoon } from '@/server/whatsapp/work-soon';

describe('answering without waiting for the next job', () => {
  beforeEach(() => {
    tasks.length = 0;
    calls.length = 0;
    workers.voiceFails = false;
    logged.mockClear();
  });

  it('leaves the work for after the response', () => {
    answerSoon();

    expect(tasks).toHaveLength(1);
    expect(calls).toEqual([]);
  });

  it('transcribes voice notes before sending, so their replies leave too', async () => {
    answerSoon();
    await tasks[0]?.();

    expect(calls).toEqual(['voice', 'outbox']);
  });

  it('sends the written replies even when transcription fails', async () => {
    workers.voiceFails = true;
    answerSoon();
    await tasks[0]?.();

    expect(calls).toEqual(['outbox']);
    expect(logged).toHaveBeenCalledWith(
      expect.objectContaining({ queue: 'voice' }),
      expect.any(String),
    );
  });

  it('only sends when a person replies from the inbox', async () => {
    sendRepliesSoon();
    await tasks[0]?.();

    expect(calls).toEqual(['outbox']);
  });
});
