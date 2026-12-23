import { requireSuperAdmin } from '@/lib/auth/super-admin';
import { env, type AppEnv } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export interface ConfigurationItem {
  readonly key: keyof AppEnv;
  readonly isSet: boolean;
}

export interface ConfigurationGroup {
  readonly title: string;
  /** Without it the assistant cannot work at all. */
  readonly required: boolean;
  readonly items: readonly ConfigurationItem[];
}

const GROUPS: readonly {
  readonly title: string;
  readonly required: boolean;
  readonly keys: readonly (keyof AppEnv)[];
}[] = [
  {
    title: 'Database',
    required: true,
    keys: [
      'NEXT_PUBLIC_SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'INTEGRATION_CREDENTIALS_ENCRYPTION_KEY',
    ],
  },
  { title: 'Scheduled jobs', required: true, keys: ['INTERNAL_JOB_SECRET', 'CRON_SECRET'] },
  {
    title: 'WhatsApp',
    required: true,
    keys: ['WHATSAPP_WEBHOOK_HEADER_SECRET', 'WHATSAPP_WEBHOOK_VERIFY_TOKEN'],
  },
  {
    title: 'AI replies',
    required: false,
    keys: ['ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL_PRIMARY', 'ANTHROPIC_MODEL_FAST'],
  },
  { title: 'Search in notes', required: false, keys: ['OPENAI_API_KEY'] },
  { title: 'Voice notes', required: false, keys: ['ELEVENLABS_API_KEY'] },
  { title: 'Emails', required: false, keys: ['RESEND_API_KEY', 'OPS_ALERT_EMAIL'] },
  {
    title: 'Google Calendar',
    required: false,
    keys: ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET', 'GOOGLE_OAUTH_STATE_SECRET'],
  },
  {
    title: 'Payments',
    required: false,
    keys: [
      'STRIPE_SECRET_KEY',
      'STRIPE_WEBHOOK_SECRET',
      'STRIPE_PRICE_STARTER',
      'STRIPE_PRICE_PROFESSIONAL',
    ],
  },
  {
    title: 'Abuse protection',
    required: false,
    keys: ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
  },
];

/** Which settings have a value. Never the values. */
export async function readConfiguration(): Promise<readonly ConfigurationGroup[]> {
  await requireSuperAdmin();

  return GROUPS.map((group) => ({
    title: group.title,
    required: group.required,
    items: group.keys.map((key) => ({ key, isSet: hasValue(env[key]) })),
  }));
}

function hasValue(value: unknown): boolean {
  return typeof value === 'string' ? value.trim().length > 0 : value !== undefined;
}

export interface QueueState {
  readonly name: string;
  readonly waiting: number;
  readonly failed: number;
  readonly lastAttemptAt: string | null;
}

const QUEUES = [
  { table: 'whatsapp_outbox_jobs', name: 'Messages to send' },
  { table: 'whatsapp_voice_jobs', name: 'Voice notes to transcribe' },
] as const;

/** `null` when the database did not answer: a zero would read as an empty queue. */
export async function readQueues(): Promise<readonly (QueueState | null)[]> {
  await requireSuperAdmin();

  return Promise.all(QUEUES.map(readQueue));
}

async function readQueue(queue: (typeof QUEUES)[number]): Promise<QueueState | null> {
  const supabase = createSupabaseAdminClient();
  const [waiting, failed, latest] = await Promise.all([
    supabase
      .from(queue.table)
      .select('id', { count: 'exact', head: true })
      .in('status', ['pending', 'processing', 'retry']),
    supabase
      .from(queue.table)
      .select('id', { count: 'exact', head: true })
      .in('status', ['failed', 'dead_letter']),
    supabase
      .from(queue.table)
      .select('last_attempt_at')
      .not('last_attempt_at', 'is', null)
      .order('last_attempt_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (waiting.error || failed.error || latest.error) {
    return null;
  }

  return {
    name: queue.name,
    waiting: waiting.count ?? 0,
    failed: failed.count ?? 0,
    lastAttemptAt: latest.data?.last_attempt_at ? String(latest.data.last_attempt_at) : null,
  };
}
