/**
 * Whether the services this app depends on answer.
 *
 * Shared by `/api/health/deep`, for machines, and by the public `/status` page,
 * for people, so both report what was measured and nothing written by hand.
 */

/** `off` means an optional service that this install does not use. */
export type HealthStatus = 'ok' | 'degraded' | 'down' | 'off';

export interface HealthCheck {
  readonly name: string;
  /** Shown on the public status page. */
  readonly label: string;
  readonly status: HealthStatus;
  readonly latencyMs?: number;
  /** For the logs. It can contain internal URLs, so it is never sent out. */
  readonly details?: string;
}

interface Probe {
  readonly name: string;
  readonly label: string;
  /** Without this service the receptionist cannot work. */
  readonly required: boolean;
  /** `null` when the service is not configured. */
  readonly request: (() => Promise<Response>) | null;
  /** True when the service itself refuses our key. */
  readonly rejectsKey?: boolean;
}

const TIMEOUT_MS = 3000;

function probes(): readonly Probe[] {
  const supabaseUrl = process.env['NEXT_PUBLIC_SUPABASE_URL'];
  const supabaseKey = process.env['NEXT_PUBLIC_SUPABASE_ANON_KEY'];
  const anthropicKey = process.env['ANTHROPIC_API_KEY'];
  const upstashUrl = process.env['UPSTASH_REDIS_REST_URL'];
  const upstashToken = process.env['UPSTASH_REDIS_REST_TOKEN'];
  const stripeKey = process.env['STRIPE_SECRET_KEY'];

  return [
    {
      name: 'supabase',
      label: 'Database (Supabase)',
      required: true,
      request: supabaseUrl
        ? () => get(`${supabaseUrl}/auth/v1/health`, { apikey: supabaseKey ?? '' })
        : null,
    },
    {
      name: 'anthropic',
      label: 'AI model (Anthropic)',
      // Without a key the fixed rules still answer and book.
      required: false,
      // The cheapest authenticated call: listing models uses no tokens.
      request: anthropicKey
        ? () =>
            get('https://api.anthropic.com/v1/models?limit=1', {
              'x-api-key': anthropicKey,
              'anthropic-version': '2026-10-21',
            })
        : null,
      rejectsKey: true,
    },
    {
      name: 'upstash',
      label: 'Rate limiting (Upstash)',
      required: false,
      request:
        upstashUrl && upstashToken
          ? () => get(`${upstashUrl}/ping`, { Authorization: `Bearer ${upstashToken}` })
          : null,
    },
    {
      name: 'stripe',
      label: 'Billing (Stripe)',
      required: false,
      // `/v1` answers 404 to any key. `/v1/balance` tells a good key from a bad one.
      request: stripeKey
        ? () => get('https://api.stripe.com/v1/balance', { Authorization: `Bearer ${stripeKey}` })
        : null,
      rejectsKey: true,
    },
  ];
}

/** Checks everything at once: one slow provider does not hide the others. */
export async function runHealthChecks(): Promise<readonly HealthCheck[]> {
  return Promise.all(probes().map(runProbe));
}

export function overallStatus(checks: readonly HealthCheck[]): HealthStatus {
  if (checks.some((check) => check.status === 'down')) return 'down';
  if (checks.some((check) => check.status === 'degraded')) return 'degraded';
  return 'ok';
}

async function runProbe(probe: Probe): Promise<HealthCheck> {
  const { name, label } = probe;

  if (probe.request === null) {
    return { name, label, status: probe.required ? 'down' : 'off', details: 'not configured' };
  }

  const start = Date.now();

  try {
    const response = await probe.request();

    return { name, label, status: classify(response.status, probe), latencyMs: Date.now() - start };
  } catch (error) {
    return {
      name,
      label,
      status: 'down',
      latencyMs: Date.now() - start,
      details: error instanceof Error ? error.message : 'unknown error',
    };
  }
}

function classify(httpStatus: number, probe: Probe): HealthStatus {
  if (httpStatus >= 200 && httpStatus < 300) return 'ok';
  if (probe.rejectsKey && (httpStatus === 401 || httpStatus === 403)) return 'down';
  return 'degraded';
}

function get(url: string, headers: Record<string, string>): Promise<Response> {
  return fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
}
