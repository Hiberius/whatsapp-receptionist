import type { LlmCompletionResult } from '@/server/ai/llm';

export type AiUsageFeature = 'intent_classifier' | 'domain_reply';

export type AiUsageMetadata = {
  provider: 'anthropic';
  feature: AiUsageFeature;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  costCents: number;
  estimated: boolean;
  pricingSource: 'model_family_estimate' | 'unknown_model';
  stopReason: string | null;
};

type ModelPricing = {
  inputCentsPerMillionTokens: number;
  outputCentsPerMillionTokens: number;
};

export function usageFromLlmResult(
  result: LlmCompletionResult,
  feature: AiUsageFeature,
): AiUsageMetadata {
  const pricing = pricingForModel(result.model);
  const costCents = pricing
    ? estimateAiCostCents({
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        pricing,
      })
    : 0;
  const totalTokens =
    result.inputTokens === null && result.outputTokens === null
      ? null
      : (result.inputTokens ?? 0) + (result.outputTokens ?? 0);

  return {
    provider: 'anthropic',
    feature,
    model: result.model,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    totalTokens,
    costCents,
    estimated: true,
    pricingSource: pricing ? 'model_family_estimate' : 'unknown_model',
    stopReason: result.stopReason,
  };
}

/** Fractions of a cent on purpose: a classification costs about a hundredth of one. */
export function estimateAiCostCents(input: {
  inputTokens: number | null;
  outputTokens: number | null;
  pricing: ModelPricing;
}): number {
  const inputTokens = safeTokenCount(input.inputTokens);
  const outputTokens = safeTokenCount(input.outputTokens);

  return roundCents(
    (inputTokens / 1_000_000) * input.pricing.inputCentsPerMillionTokens +
      (outputTokens / 1_000_000) * input.pricing.outputCentsPerMillionTokens,
  );
}

export function sumAiUsageCostCents(usages: Array<AiUsageMetadata | null | undefined>): number {
  return roundCents(usages.reduce((total, usage) => total + (usage?.costCents ?? 0), 0));
}

/** Four decimals, like the database column. */
function roundCents(cents: number): number {
  return Math.round(cents * 10_000) / 10_000;
}

export function sumAiUsageTokens(usages: Array<AiUsageMetadata | null | undefined>): number | null {
  let hasKnownUsage = false;
  const total = usages.reduce((sum, usage) => {
    if (!usage || usage.totalTokens === null) {
      return sum;
    }

    hasKnownUsage = true;
    return sum + usage.totalTokens;
  }, 0);

  return hasKnownUsage ? total : null;
}

/**
 * Cents per million tokens, list prices checked in December 2026. Families are
 * matched by name, so an older snapshot is priced like the current one: these
 * numbers are an estimate for the usage page, not an invoice.
 */
const familyPricing: ReadonlyArray<{ family: string; pricing: ModelPricing }> = [
  {
    family: 'opus',
    pricing: { inputCentsPerMillionTokens: 400, outputCentsPerMillionTokens: 2_000 },
  },
  {
    family: 'sonnet',
    pricing: { inputCentsPerMillionTokens: 200, outputCentsPerMillionTokens: 1_000 },
  },
  { family: 'haiku', pricing: { inputCentsPerMillionTokens: 10, outputCentsPerMillionTokens: 50 } },
];

function pricingForModel(model: string): ModelPricing | null {
  const normalized = model.toLowerCase();

  return familyPricing.find(({ family }) => normalized.includes(family))?.pricing ?? null;
}

function safeTokenCount(value: number | null): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
