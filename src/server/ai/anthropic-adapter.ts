import { env } from '@/lib/env';
import { AppError } from '@/lib/errors/app-error';
import { fetchWithTimeout, type FetchLike } from '@/lib/http/fetch-with-timeout';
import type { LlmClient, LlmCompletionInput, LlmCompletionResult } from '@/server/ai/llm';

const ANTHROPIC_VERSION = '2026-10-21';

type AnthropicMessagesClientOptions = {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  fetcher?: FetchLike;
};

type AnthropicMessageResponse = {
  model?: string;
  stop_reason?: string | null;
  content?: Array<{ type?: string; text?: string }>;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
  };
  error?: {
    type?: string;
    message?: string;
  };
};

export class AnthropicMessagesClient implements LlmClient {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly fetcher: FetchLike | undefined;

  constructor(options: AnthropicMessagesClientOptions = {}) {
    this.apiKey = options.apiKey ?? env.ANTHROPIC_API_KEY;
    this.model = options.model ?? env.ANTHROPIC_MODEL_PRIMARY;
    this.baseUrl = options.baseUrl ?? 'https://api.anthropic.com';
    this.fetcher = options.fetcher;
  }

  /**
   * No `temperature` here: API version 2026-10-21 rejects sampling parameters
   * with a 400 on every model. `effort` is the knob for depth, speed and cost.
   */
  async complete(input: LlmCompletionInput): Promise<LlmCompletionResult> {
    if (!this.apiKey || !this.model) {
      throw new AppError('internal', 'Anthropic API key or model is not configured', {
        expose: false,
      });
    }

    const response = await fetchWithTimeout(
      `${this.baseUrl}/v1/messages`,
      {
        method: 'POST',
        headers: {
          'anthropic-version': ANTHROPIC_VERSION,
          'content-type': 'application/json',
          'x-api-key': this.apiKey,
        },
        body: JSON.stringify({
          model: this.model,
          system: input.system,
          messages: input.messages,
          max_tokens: input.maxTokens,
          output_config: {
            effort: input.effort,
            format: { type: 'json_schema', schema: input.schema },
          },
        }),
      },
      {
        timeoutMs: input.timeoutMs,
        label: 'Anthropic messages API',
        ...(this.fetcher ? { fetchImpl: this.fetcher } : {}),
      },
    );
    const body = (await readJson(response)) as AnthropicMessageResponse;

    if (!response.ok) {
      const detail = body.error?.message ? `: ${body.error.message}` : '';

      throw new AppError(
        'upstream_error',
        `Anthropic messages API returned ${response.status}${detail}`,
        { cause: { status: response.status, body }, expose: false },
      );
    }

    // A truncated or refused answer is not an answer, even when it has text in it.
    if (body.stop_reason === 'max_tokens' || body.stop_reason === 'refusal') {
      throw new AppError('upstream_error', `Anthropic stopped early: ${body.stop_reason}`, {
        cause: { stopReason: body.stop_reason, usage: body.usage },
        expose: false,
      });
    }

    const text = (body.content ?? [])
      .flatMap((block) =>
        block.type === 'text' && typeof block.text === 'string' ? [block.text] : [],
      )
      .join('\n')
      .trim();

    if (!text) {
      throw new AppError('upstream_error', 'Anthropic returned an empty response', {
        cause: body,
        expose: false,
      });
    }

    return {
      text,
      model: body.model ?? this.model,
      inputTokens: body.usage?.input_tokens ?? null,
      outputTokens: body.usage?.output_tokens ?? null,
      stopReason: body.stop_reason ?? null,
      raw: body,
    };
  }
}

export function createAnthropicClientForModel(model: string): AnthropicMessagesClient | null {
  return env.ANTHROPIC_API_KEY && model ? new AnthropicMessagesClient({ model }) : null;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();

  if (!text.trim()) {
    return {};
  }

  try {
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return { raw: text };
  }
}
