import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

import { env } from '@/lib/env';
import { AppError } from '@/lib/errors/app-error';
import { MemoryRateLimiter, type RateLimitResult } from '@/lib/rate-limit/memory';
import {
  RATE_LIMIT_POLICIES,
  type RateLimitPolicy,
  type RateLimitPolicyKey,
} from '@/lib/rate-limit/policies';

/** The decision, for callers that want more than an exception on refusal. */
export type RateLimitDecision = {
  allowed: boolean;
  remaining: number;
  /** Seconds until the next request is allowed, never negative. */
  retryAfter: number;
};

/** Who is being limited. The `kind` keeps an email and an IP from sharing a key. */
export type RateLimitIdentifier =
  | { kind: 'ip'; value: string }
  | { kind: 'userId'; value: string }
  | { kind: 'tenantId'; value: string }
  | { kind: 'email'; value: string }
  | { kind: 'custom'; value: string };

/**
 * One Upstash limiter per policy. `null` means Upstash is not configured and
 * memory is used, `undefined` means not checked yet.
 */
const upstashLimiterByPolicy = new Map<RateLimitPolicyKey, Ratelimit | null>();
const memoryLimiterByPolicy = new Map<RateLimitPolicyKey, MemoryRateLimiter>();

/**
 * Lets a request through, or throws `AppError('rate_limited')`, which becomes a
 * 429 with a `Retry-After` header.
 *
 * @param policyKey A policy from `RATE_LIMIT_POLICIES`.
 * @param identifier Who is asking: IP, user, business, email or a custom key.
 */
export async function applyRateLimit(
  policyKey: RateLimitPolicyKey,
  identifier: RateLimitIdentifier,
): Promise<RateLimitDecision> {
  const policy = RATE_LIMIT_POLICIES[policyKey];
  const key = buildKey(policyKey, identifier);

  const upstash = getUpstashLimiter(policyKey, policy);

  if (upstash) {
    const result = await upstash.limit(key);
    const decision: RateLimitDecision = {
      allowed: result.success,
      remaining: result.remaining,
      retryAfter: secondsUntil(result.reset),
    };

    if (!decision.allowed) {
      throw rateLimitedError(decision);
    }

    return decision;
  }

  const memoryResult = getMemoryLimiter(policyKey).check({
    key,
    max: policy.limit,
    windowMs: policy.window * 1000,
  });

  const decision = toDecision(memoryResult);

  if (!decision.allowed) {
    throw rateLimitedError(decision);
  }

  return decision;
}

/** For tests that run several policies in one process. */
export function resetRateLimitCachesForTests(): void {
  upstashLimiterByPolicy.clear();
  memoryLimiterByPolicy.clear();
}

function buildKey(policyKey: RateLimitPolicyKey, identifier: RateLimitIdentifier): string {
  return `receptionist:ratelimit:${policyKey}:${identifier.kind}:${identifier.value}`;
}

function getUpstashLimiter(
  policyKey: RateLimitPolicyKey,
  policy: RateLimitPolicy,
): Ratelimit | null {
  if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) {
    return null;
  }

  const cached = upstashLimiterByPolicy.get(policyKey);
  if (cached !== undefined) {
    return cached;
  }

  const limiter = new Ratelimit({
    redis: new Redis({
      url: env.UPSTASH_REDIS_REST_URL,
      token: env.UPSTASH_REDIS_REST_TOKEN,
    }),
    limiter: Ratelimit.slidingWindow(policy.limit, `${policy.window} s`),
    prefix: `receptionist:ratelimit:${policyKey}`,
  });

  upstashLimiterByPolicy.set(policyKey, limiter);
  return limiter;
}

function getMemoryLimiter(policyKey: RateLimitPolicyKey): MemoryRateLimiter {
  const existing = memoryLimiterByPolicy.get(policyKey);
  if (existing) {
    return existing;
  }
  const limiter = new MemoryRateLimiter();
  memoryLimiterByPolicy.set(policyKey, limiter);
  return limiter;
}

function toDecision(result: RateLimitResult): RateLimitDecision {
  return {
    allowed: result.allowed,
    remaining: result.remaining,
    retryAfter: secondsUntil(result.resetAt.getTime()),
  };
}

function secondsUntil(epochMs: number): number {
  const diff = Math.ceil((epochMs - Date.now()) / 1000);
  return diff > 0 ? diff : 0;
}

function rateLimitedError(decision: RateLimitDecision): AppError {
  return new AppError('rate_limited', `Rate limit exceeded. Retry after ${decision.retryAfter}s`, {
    expose: true,
    retryAfter: decision.retryAfter,
  });
}
