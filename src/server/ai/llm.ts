export type LlmMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export type LlmEffort = 'low' | 'medium' | 'high';

export type LlmCompletionInput = {
  system: string;
  messages: LlmMessage[];
  /** Hard limit on everything the model produces, its thinking included. */
  maxTokens: number;
  effort: LlmEffort;
  /** JSON Schema the answer must follow. */
  schema: Record<string, unknown>;
  timeoutMs: number;
};

export type LlmCompletionResult = {
  text: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  stopReason: string | null;
  raw: unknown;
};

export interface LlmClient {
  complete(input: LlmCompletionInput): Promise<LlmCompletionResult>;
}

/** Tolerates text around the object: models without structured outputs add some. */
export function extractJsonObject(text: string): unknown {
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');

  if (firstBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('LLM response did not contain a JSON object');
  }

  const parsed: unknown = JSON.parse(text.slice(firstBrace, lastBrace + 1));
  return parsed;
}
