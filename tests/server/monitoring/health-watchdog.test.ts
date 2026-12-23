import { describe, expect, it } from 'vitest';

import {
  HealthWatchdogService,
  type WatchdogQueueStats,
  type WatchdogRepository,
} from '@/server/monitoring/health-watchdog';
import type { EmailMessage, EmailSender, EmailSendResult } from '@/server/notifications/mailer';

const NOW = new Date('2026-07-27T12:00:00.000Z');

function repositoryReturning(stats: Partial<WatchdogQueueStats>): WatchdogRepository {
  return {
    async readQueueStats() {
      return {
        pendingJobs: 0,
        staleJobs: 0,
        deadLetterJobs: 0,
        oldestPendingAt: null,
        ...stats,
      };
    },
  };
}

function recordingSender(): EmailSender & { sent: EmailMessage[] } {
  const sent: EmailMessage[] = [];
  return {
    sent,
    async send(message: EmailMessage): Promise<EmailSendResult> {
      sent.push(message);
      return { delivered: true, provider: 'resend', providerMessageId: 'msg_1' };
    },
  };
}

/**
 * `alertEmail: null` means nobody is set to receive the alarm. It is not
 * `undefined`, which would bring back the default address and test the opposite.
 */
function makeService(
  repository: WatchdogRepository,
  sender: EmailSender,
  alertEmail: string | null = 'ops@example.com',
): HealthWatchdogService {
  return new HealthWatchdogService(repository, sender, {
    now: () => NOW,
    ...(alertEmail !== null ? { alertEmail } : {}),
  });
}

describe('HealthWatchdogService', () => {
  it('is fine, and quiet, when the queue is empty', async () => {
    const sender = recordingSender();
    const report = await makeService(repositoryReturning({}), sender).check();

    expect(report.status).toBe('ok');
    expect(report.notified).toBe(false);
    expect(sender.sent).toEqual([]);
  });

  it('is critical when messages are ready but nobody picks them up', async () => {
    // This one happened: the scheduler was not running, so messages were ready
    // and no worker took them.
    const sender = recordingSender();
    const report = await makeService(
      repositoryReturning({
        pendingJobs: 12,
        staleJobs: 12,
        oldestPendingAt: '2026-07-27T10:00:00.000Z',
      }),
      sender,
    ).check();

    expect(report.status).toBe('critical');
    expect(report.oldestPendingMinutes).toBe(120);
    expect(report.notified).toBe(true);
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.subject).toContain('are not going out');
  });

  it('warns about a growing queue even if nothing in it is old', async () => {
    const sender = recordingSender();
    const report = await makeService(repositoryReturning({ pendingJobs: 500 }), sender).check();

    expect(report.status).toBe('warning');
    expect(report.reasons.join(' ')).toContain('500');
    expect(sender.sent).toHaveLength(1);
  });

  it('warns about messages that will not be tried again', async () => {
    const sender = recordingSender();
    const report = await makeService(repositoryReturning({ deadLetterJobs: 3 }), sender).check();

    expect(report.status).toBe('warning');
    expect(report.deadLetterJobs).toBe(3);
    expect(report.reasons.join(' ')).toContain('ran out of attempts');
  });

  it('stays critical when there are warnings too', async () => {
    const sender = recordingSender();
    const report = await makeService(
      repositoryReturning({ pendingJobs: 500, staleJobs: 1, deadLetterJobs: 9 }),
      sender,
    ).check();

    expect(report.status).toBe('critical');
    expect(report.reasons.length).toBeGreaterThanOrEqual(3);
  });

  it('reports without emailing when there is no address', async () => {
    const sender = recordingSender();
    const report = await makeService(repositoryReturning({ staleJobs: 4 }), sender, null).check();

    expect(report.status).toBe('critical');
    expect(report.notified).toBe(false);
    expect(sender.sent).toEqual([]);
  });

  it('still reports when the alarm email fails', async () => {
    // A watchdog that breaks while raising an alarm is gone when it is needed.
    const failingSender: EmailSender = {
      async send() {
        throw new Error('SMTP down');
      },
    };

    const report = await makeService(repositoryReturning({ staleJobs: 7 }), failingSender).check();

    expect(report.status).toBe('critical');
    expect(report.notified).toBe(false);
  });

  it('counts back from now by the configured minutes', async () => {
    let received: Date | null = null;
    const repository: WatchdogRepository = {
      async readQueueStats(input) {
        received = input.staleBefore;
        return { pendingJobs: 0, staleJobs: 0, deadLetterJobs: 0, oldestPendingAt: null };
      },
    };

    await new HealthWatchdogService(repository, recordingSender(), {
      now: () => NOW,
      staleAfterMinutes: 30,
    }).check();

    expect(received).not.toBeNull();
    expect((received as unknown as Date).toISOString()).toBe('2026-07-27T11:30:00.000Z');
  });
});
