import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { PRODUCT_NAME } from '@/lib/brand';
import { env } from '@/lib/env';
import { AppError } from '@/lib/errors/app-error';
import { logger } from '@/lib/logging/logger';
import { createEmailSender, type EmailSender } from '@/server/notifications/mailer';

/**
 * Notices when messages stop leaving.
 *
 * The failure it looks for is silent: if the scheduler is not calling the outbox
 * worker, every endpoint still answers 200 while nobody gets a reply. The queue
 * gives it away. Messages that have been ready for longer than a few minutes mean
 * something between the scheduler and the worker is not running.
 */

/** A message ready for longer than this means the worker is not running. */
const DEFAULT_STALE_AFTER_MINUTES = 15;

/** Above this the queue is growing, even if nothing in it is old. */
const DEFAULT_BACKLOG_THRESHOLD = 100;

export type WatchdogStatus = 'ok' | 'warning' | 'critical';

export interface WatchdogReport {
  readonly status: WatchdogStatus;
  readonly checkedAt: string;
  /** Waiting to be sent (`pending` or `retry`). */
  readonly pendingJobs: number;
  /** Ready for too long: the sign of a stopped worker. */
  readonly staleJobs: number;
  /** Out of attempts. */
  readonly deadLetterJobs: number;
  readonly oldestPendingMinutes: number | null;
  readonly reasons: readonly string[];
  readonly notified: boolean;
}

export interface WatchdogQueueStats {
  pendingJobs: number;
  staleJobs: number;
  deadLetterJobs: number;
  oldestPendingAt: string | null;
}

export interface WatchdogRepository {
  readQueueStats(input: { staleBefore: Date }): Promise<WatchdogQueueStats>;
}

export interface WatchdogOptions {
  readonly staleAfterMinutes?: number;
  readonly backlogThreshold?: number;
  /** Who gets the alarm. Without it the watchdog only writes to the logs. */
  readonly alertEmail?: string;
  readonly now?: () => Date;
}

export class HealthWatchdogService {
  constructor(
    private readonly repository: WatchdogRepository,
    private readonly emailSender: EmailSender,
    private readonly options: WatchdogOptions = {},
  ) {}

  async check(): Promise<WatchdogReport> {
    const now = this.options.now?.() ?? new Date();
    const staleAfterMinutes = this.options.staleAfterMinutes ?? DEFAULT_STALE_AFTER_MINUTES;
    const backlogThreshold = this.options.backlogThreshold ?? DEFAULT_BACKLOG_THRESHOLD;

    const staleBefore = new Date(now.getTime() - staleAfterMinutes * 60_000);
    const stats = await this.repository.readQueueStats({ staleBefore });

    const oldestPendingMinutes =
      stats.oldestPendingAt === null
        ? null
        : Math.max(0, Math.round((now.getTime() - Date.parse(stats.oldestPendingAt)) / 60_000));

    const reasons: string[] = [];
    let status: WatchdogStatus = 'ok';

    if (stats.staleJobs > 0) {
      status = 'critical';
      reasons.push(
        `${stats.staleJobs} messages have been waiting for more than ${staleAfterMinutes} minutes: the outbox worker is not running.`,
      );
    }

    if (stats.pendingJobs >= backlogThreshold) {
      status = status === 'critical' ? 'critical' : 'warning';
      reasons.push(
        `${stats.pendingJobs} messages are waiting: the queue grows faster than it is sent.`,
      );
    }

    if (stats.deadLetterJobs > 0) {
      status = status === 'critical' ? 'critical' : 'warning';
      reasons.push(`${stats.deadLetterJobs} messages ran out of attempts and will not be sent.`);
    }

    const report: WatchdogReport = {
      status,
      checkedAt: now.toISOString(),
      pendingJobs: stats.pendingJobs,
      staleJobs: stats.staleJobs,
      deadLetterJobs: stats.deadLetterJobs,
      oldestPendingMinutes,
      reasons,
      notified: false,
    };

    if (status === 'ok') {
      logger.info({ pendingJobs: stats.pendingJobs }, 'Watchdog: the queue is healthy');
      return report;
    }

    logger.error(
      {
        status,
        pendingJobs: stats.pendingJobs,
        staleJobs: stats.staleJobs,
        deadLetterJobs: stats.deadLetterJobs,
        oldestPendingMinutes,
      },
      'Watchdog: the queue needs attention',
    );

    const notified = await this.notify(report);

    return { ...report, notified };
  }

  /** A failed alarm must not fail the check: the report is still in the logs. */
  private async notify(report: WatchdogReport): Promise<boolean> {
    const recipient = this.options.alertEmail;
    if (!recipient) return false;

    const subject =
      report.status === 'critical'
        ? `[${PRODUCT_NAME}] WhatsApp messages are not going out`
        : `[${PRODUCT_NAME}] The message queue needs attention`;

    const body = [
      report.status === 'critical'
        ? 'Customers are not getting replies on WhatsApp.'
        : 'The queue of WhatsApp messages needs a look.',
      '',
      ...report.reasons.map((reason) => `- ${reason}`),
      '',
      `Waiting: ${report.pendingJobs}`,
      `Waiting for too long: ${report.staleJobs}`,
      `Out of attempts: ${report.deadLetterJobs}`,
      report.oldestPendingMinutes === null
        ? ''
        : `Oldest one: ${report.oldestPendingMinutes} minutes`,
      '',
      `Checked at: ${report.checkedAt}`,
      '',
      'Look at your scheduler first: it should be calling',
      '/api/internal/jobs/whatsapp-outbox every minute and getting a 200.',
    ]
      .filter((line) => line !== '')
      .join('\n');

    try {
      await this.emailSender.send({
        to: recipient,
        subject,
        text: body,
        html: `<pre>${body.replace(/</g, '&lt;')}</pre>`,
      });
      return true;
    } catch (error) {
      logger.error({ err: error }, 'Watchdog: the alarm email could not be sent');
      return false;
    }
  }
}

class SupabaseWatchdogRepository implements WatchdogRepository {
  private readonly supabase = createSupabaseAdminClient();

  async readQueueStats(input: { staleBefore: Date }): Promise<WatchdogQueueStats> {
    const waiting = ['pending', 'retry'];

    const [pending, stale, deadLetter, oldest] = await Promise.all([
      this.supabase
        .from('whatsapp_outbox_jobs')
        .select('id', { count: 'exact', head: true })
        .in('status', waiting),
      this.supabase
        .from('whatsapp_outbox_jobs')
        .select('id', { count: 'exact', head: true })
        .in('status', waiting)
        .lt('next_attempt_at', input.staleBefore.toISOString()),
      this.supabase
        .from('whatsapp_outbox_jobs')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'dead_letter'),
      this.supabase
        .from('whatsapp_outbox_jobs')
        .select('next_attempt_at')
        .in('status', waiting)
        .order('next_attempt_at', { ascending: true })
        .limit(1)
        .maybeSingle(),
    ]);

    const failure = pending.error ?? stale.error ?? deadLetter.error ?? oldest.error;
    if (failure) {
      throw new AppError('internal', 'Failed to read outbox queue stats', { cause: failure });
    }

    return {
      pendingJobs: pending.count ?? 0,
      staleJobs: stale.count ?? 0,
      deadLetterJobs: deadLetter.count ?? 0,
      oldestPendingAt:
        (oldest.data as { next_attempt_at?: string } | null)?.next_attempt_at ?? null,
    };
  }
}

export function createHealthWatchdogService(
  repository: WatchdogRepository = new SupabaseWatchdogRepository(),
  emailSender: EmailSender = createEmailSender(),
  options: WatchdogOptions = {},
): HealthWatchdogService {
  const alertEmail = options.alertEmail ?? env.OPS_ALERT_EMAIL;

  return new HealthWatchdogService(repository, emailSender, {
    ...options,
    ...(alertEmail ? { alertEmail } : {}),
  });
}
