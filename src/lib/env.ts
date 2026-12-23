import { z } from 'zod';

const optionalUrl = z.string().url().optional().or(z.literal(''));

/** An empty line in an env file means "use the default". */
const textOr = (fallback: string) =>
  z
    .string()
    .optional()
    .transform((value) => value?.trim() || fallback);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  NEXT_PUBLIC_APP_URL: optionalUrl.default('http://localhost:3000'),
  NEXT_PUBLIC_APP_NAME: z.string().default('WhatsApp Receptionist'),
  NEXT_PUBLIC_SUPABASE_URL: optionalUrl.default(''),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  SUPABASE_MEDIA_BUCKET: z.string().default('whatsapp-media'),
  INTERNAL_JOB_SECRET: z.string().optional().default(''),
  INTERNAL_JOB_HEADER_NAME: z.string().default('x-job-secret'),
  /**
   * Sent by Vercel Cron as `Authorization: Bearer <CRON_SECRET>`: it cannot add
   * headers of its own. Falls back to INTERNAL_JOB_SECRET, so that self-hosting
   * needs one variable.
   */
  CRON_SECRET: z.string().optional().default(''),
  ANTHROPIC_API_KEY: z.string().optional().default(''),
  /** Writes the replies. */
  ANTHROPIC_MODEL_PRIMARY: textOr('claude-opus-5-6'),
  /** Reads what a message is about, on every message: it has to be quick. */
  ANTHROPIC_MODEL_FAST: textOr('claude-haiku-5-5'),
  AI_AUTOREPLY_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  VOICE_STT_MIN_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.55),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_EMBEDDING_MODEL: z.string().default('text-embedding-3-large'),
  ELEVENLABS_API_KEY: z.string().optional().default(''),
  ELEVENLABS_STT_MODEL: z.enum(['scribe_v2', 'scribe_v1']).default('scribe_v2'),
  ELEVENLABS_TTS_MODEL: z.string().default('eleven_flash_v2_5'),
  ELEVENLABS_DEFAULT_VOICE_ID: z.string().default('JBFqnCBsd6RMkjVDRZzb'),
  ELEVENLABS_ENABLE_LOGGING: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  WHATSAPP_API_KEY: z.string().optional().default(''),
  WHATSAPP_API_URL: optionalUrl.default('https://waba-v2.360dialog.io'),
  WHATSAPP_MEDIA_MAX_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(25 * 1024 * 1024),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().optional().default(''),
  WHATSAPP_WEBHOOK_HEADER_NAME: z.string().default('x-webhook-secret'),
  WHATSAPP_WEBHOOK_HEADER_SECRET: z.string().optional().default(''),
  WHATSAPP_WEBHOOK_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
  WHATSAPP_WEBHOOK_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  /**
   * Who hears about a stuck message queue and about contact form messages.
   * Without it both are only written to the logs and to the database.
   */
  OPS_ALERT_EMAIL: z.string().optional().default(''),
  /** Without a key, emails are written to the logs instead of being sent. */
  RESEND_API_KEY: z.string().optional().default(''),
  RESEND_FROM_EMAIL: z.string().default('WhatsApp Receptionist <onboarding@resend.dev>'),
  RESEND_API_URL: optionalUrl.default('https://api.resend.com/emails'),
  GOOGLE_OAUTH_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_OAUTH_AUTH_URL: optionalUrl.default('https://accounts.google.com/o/oauth2/v2/auth'),
  GOOGLE_OAUTH_TOKEN_URL: optionalUrl.default('https://oauth2.googleapis.com/token'),
  GOOGLE_OAUTH_REVOKE_URL: optionalUrl.default('https://oauth2.googleapis.com/revoke'),
  GOOGLE_OAUTH_STATE_SECRET: z.string().optional().default(''),
  GOOGLE_CALENDAR_REDIRECT_URI: optionalUrl.default(''),
  INTEGRATION_CREDENTIALS_ENCRYPTION_KEY: z.string().optional().default(''),
  STRIPE_SECRET_KEY: z.string().optional().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().optional().default(''),
  STRIPE_PRICE_STARTER: z.string().optional().default(''),
  STRIPE_PRICE_PROFESSIONAL: z.string().optional().default(''),
  STRIPE_BILLING_PORTAL_RETURN_URL: optionalUrl.default(''),
  STRIPE_CHECKOUT_SUCCESS_URL: optionalUrl.default(''),
  STRIPE_CHECKOUT_CANCEL_URL: optionalUrl.default(''),
  STRIPE_BILLING_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
  STRIPE_BILLING_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  UPSTASH_REDIS_REST_URL: optionalUrl.default(''),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional().default(''),
  FATTURE_IN_CLOUD_API_TOKEN: z.string().optional().default(''),
  FATTURE_IN_CLOUD_COMPANY_ID: z.string().optional().default(''),
  FATTURE_IN_CLOUD_BASE_URL: textOr('https://api-v2.fattureincloud.it'),
});

export type AppEnv = z.infer<typeof envSchema>;

/**
 * Parses runtime configuration once and exposes typed environment values.
 *
 * @returns Typed application environment values.
 * @throws ZodError when a configured value has an invalid shape.
 */
export function parseEnv(input: NodeJS.ProcessEnv = process.env): AppEnv {
  return envSchema.parse(withLegacyNames(input));
}

/** Names used before version 0.3. They keep working when the new one is not set. */
const LEGACY_NAMES: Readonly<Record<string, string>> = {
  AI_AUTOREPLY_ENABLED: 'AMBROGIO_AI_AUTOREPLY_ENABLED',
  VOICE_STT_MIN_CONFIDENCE: 'AMBROGIO_VOICE_STT_MIN_CONFIDENCE',
};

function withLegacyNames(input: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const inherited = Object.entries(LEGACY_NAMES)
    .filter(([name, legacyName]) => input[name] === undefined && input[legacyName] !== undefined)
    .map(([name, legacyName]) => [name, input[legacyName]]);

  return { ...input, ...Object.fromEntries(inherited) };
}

export const env = parseEnv();
