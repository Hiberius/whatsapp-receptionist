import { describe, expect, it, vi } from 'vitest';

import { AnthropicMessagesClient } from '@/server/ai/anthropic-adapter';
import type { LlmCompletionInput } from '@/server/ai/llm';

const schema = {
  type: 'object',
  properties: { ok: { type: 'boolean' } },
  required: ['ok'],
  additionalProperties: false,
};

const input: LlmCompletionInput = {
  system: 'Answer in JSON',
  messages: [{ role: 'user', content: 'hello' }],
  maxTokens: 1_024,
  effort: 'low',
  schema,
  timeoutMs: 1_000,
};

describe('AnthropicMessagesClient', () => {
  it('sends a request the current API accepts, and normalizes the answer', async () => {
    const { client, fetcher } = clientAnswering({
      model: 'claude-opus-5-6',
      stop_reason: 'end_turn',
      content: [
        { type: 'thinking', thinking: 'Let me see' },
        { type: 'text', text: '{"ok":true}' },
      ],
      usage: { input_tokens: 12, output_tokens: 8 },
    });

    const result = await client.complete(input);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init?.headers).toMatchObject({
      'anthropic-version': '2026-10-21',
      'x-api-key': 'api_key_1',
    });
    expect(result).toMatchObject({
      text: '{"ok":true}',
      model: 'claude-opus-5-6',
      inputTokens: 12,
      outputTokens: 8,
      stopReason: 'end_turn',
    });
  });

  it('never sends the fields that made every request fail with a 400', async () => {
    const { client, fetcher } = clientAnswering({ content: [{ type: 'text', text: '{}' }] });

    await client.complete(input);

    // The whole body, on purpose: one extra field and the API rejects the call.
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).toEqual({
      model: 'claude-opus-5-6',
      system: 'Answer in JSON',
      messages: [{ role: 'user', content: 'hello' }],
      max_tokens: 1_024,
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    });
  });

  it('says why the API refused, instead of failing in silence', async () => {
    const { client } = clientAnswering(
      { error: { type: 'invalid_request_error', message: 'temperature: not supported' } },
      { status: 400 },
    );

    await expect(client.complete(input)).rejects.toMatchObject({
      code: 'upstream_error',
      message: 'Anthropic messages API returned 400: temperature: not supported',
    });
  });

  it.each(['max_tokens', 'refusal'])('rejects an answer cut short by %s', async (stopReason) => {
    const { client } = clientAnswering({
      stop_reason: stopReason,
      content: [{ type: 'text', text: '{"ok":' }],
    });

    await expect(client.complete(input)).rejects.toMatchObject({ code: 'upstream_error' });
  });

  it('gives up when the API does not answer in time', async () => {
    const fetcher = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const client = new AnthropicMessagesClient({ apiKey: 'key', model: 'model', fetcher });

    await expect(client.complete({ ...input, timeoutMs: 20 })).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

function clientAnswering(body: unknown, init: ResponseInit = {}) {
  const fetcher = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify(body), { status: 200, ...init }),
  );
  const client = new AnthropicMessagesClient({
    apiKey: 'api_key_1',
    model: 'claude-opus-5-6',
    fetcher,
  });

  return { client, fetcher };
}
