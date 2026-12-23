import { PRODUCT_NAME } from '@/lib/brand';
import { env } from '@/lib/env';
import { AppError } from '@/lib/errors/app-error';
import { logger } from '@/lib/logging/logger';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createEmailSender, type EmailSender } from '@/server/notifications/mailer';

export type ContactTopic = 'sales' | 'support' | 'agency' | 'press' | 'other';

export type ContactSubmissionInput = {
  name: string;
  email: string;
  company: string | null;
  topic: ContactTopic;
  message: string;
  ipAddress: string | null;
  userAgent: string | null;
};

export type ContactSubmissionResult = {
  submissionId: string;
};

export interface ContactSubmissionRepository {
  insert(input: ContactSubmissionInput): Promise<{ id: string }>;
}

export interface ContactNotifier {
  notify(input: { submissionId: string; submission: ContactSubmissionInput }): Promise<void>;
}

export class ContactSubmissionService {
  constructor(
    private readonly repository: ContactSubmissionRepository,
    private readonly notifier: ContactNotifier,
  ) {}

  async submit(input: ContactSubmissionInput): Promise<ContactSubmissionResult> {
    const normalized = normalizeContactInput(input);
    const inserted = await this.repository.insert(normalized);

    try {
      await this.notifier.notify({
        submissionId: inserted.id,
        submission: normalized,
      });
    } catch (error) {
      // The message is already saved: the visitor does not need to send it again.
      logger.warn(
        {
          submissionId: inserted.id,
          err: error,
        },
        'Contact submission notification failed',
      );
    }

    return { submissionId: inserted.id };
  }
}

export class SupabaseContactSubmissionRepository implements ContactSubmissionRepository {
  private readonly supabase = createSupabaseAdminClient();

  async insert(input: ContactSubmissionInput): Promise<{ id: string }> {
    const { data, error } = await this.supabase
      .from('contact_submissions')
      .insert({
        name: input.name,
        email: input.email,
        company: input.company,
        topic: input.topic,
        message: input.message,
        ip_address: input.ipAddress,
        user_agent: input.userAgent,
      })
      .select('id')
      .single();

    if (error || !data) {
      throw new AppError('upstream_error', 'Failed to persist contact submission', {
        cause: error,
        expose: false,
      });
    }

    return { id: String(data.id) };
  }
}

const TOPIC_LABELS: Record<ContactTopic, string> = {
  sales: 'Trying it out',
  support: 'Help',
  agency: 'Agency or partner',
  press: 'Press',
  other: 'Something else',
};

/** Emails whoever runs this install. Without an address, the message is only saved. */
export class EmailContactNotifier implements ContactNotifier {
  constructor(
    private readonly recipient: string,
    private readonly sender: EmailSender = createEmailSender(),
  ) {}

  async notify({
    submissionId,
    submission,
  }: {
    submissionId: string;
    submission: ContactSubmissionInput;
  }): Promise<void> {
    if (!this.recipient) {
      logger.warn(
        { submissionId },
        'Contact message saved, nobody notified: OPS_ALERT_EMAIL is empty',
      );
      return;
    }

    const text = [
      `From: ${submission.name} <${submission.email}>`,
      ...(submission.company ? [`Company: ${submission.company}`] : []),
      `About: ${TOPIC_LABELS[submission.topic]}`,
      '',
      submission.message,
    ].join('\n');

    await this.sender.send({
      to: this.recipient,
      replyTo: submission.email,
      // One line: what a visitor types must not add headers to the email.
      subject: `[${PRODUCT_NAME}] ${TOPIC_LABELS[submission.topic]}: ${submission.name}`.replace(
        /\s+/g,
        ' ',
      ),
      text,
      html: `<pre style="font: inherit; white-space: pre-wrap">${escapeHtml(text)}</pre>`,
    });
  }
}

export function createContactSubmissionService(): ContactSubmissionService {
  return new ContactSubmissionService(
    new SupabaseContactSubmissionRepository(),
    new EmailContactNotifier(env.OPS_ALERT_EMAIL),
  );
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function normalizeContactInput(input: ContactSubmissionInput): ContactSubmissionInput {
  const name = input.name.trim();
  if (name.length === 0 || name.length > 120) {
    throw new AppError('bad_request', 'Name is required (max 120 chars)');
  }

  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new AppError('bad_request', 'A valid email is required');
  }

  const message = input.message.trim();
  if (message.length === 0 || message.length > 5000) {
    throw new AppError('bad_request', 'Message is required (max 5000 chars)');
  }

  const company = normalizeNullable(input.company, 160);

  return {
    name,
    email,
    company,
    topic: input.topic,
    message,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  };
}

function normalizeNullable(value: string | null, maxLength: number): string | null {
  if (value === null) {
    return null;
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return null;
  }

  if (trimmed.length > maxLength) {
    throw new AppError('bad_request', 'Field exceeds max length');
  }

  return trimmed;
}
