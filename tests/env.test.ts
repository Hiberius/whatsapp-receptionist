import { describe, expect, it } from 'vitest';

import { parseEnv } from '@/lib/env';

describe('parseEnv', () => {
  it('uses Opus 5.6 and Haiku 5.5, also when the line is there but empty', () => {
    const parsed = parseEnv({ NODE_ENV: 'test', ANTHROPIC_MODEL_FAST: '' });

    expect(parsed.ANTHROPIC_MODEL_PRIMARY).toBe('claude-opus-5-6');
    expect(parsed.ANTHROPIC_MODEL_FAST).toBe('claude-haiku-5-5');
  });

  it('keeps automatic replies off until they are switched on', () => {
    expect(parseEnv({ NODE_ENV: 'test' }).AI_AUTOREPLY_ENABLED).toBe(false);
    expect(parseEnv({ NODE_ENV: 'test', AI_AUTOREPLY_ENABLED: 'true' }).AI_AUTOREPLY_ENABLED).toBe(
      true,
    );
  });

  it('takes a confidence threshold for voice notes between 0 and 1', () => {
    expect(parseEnv({ NODE_ENV: 'test' }).VOICE_STT_MIN_CONFIDENCE).toBe(0.55);
    expect(
      parseEnv({ NODE_ENV: 'test', VOICE_STT_MIN_CONFIDENCE: '0.8' }).VOICE_STT_MIN_CONFIDENCE,
    ).toBe(0.8);
    expect(() => parseEnv({ NODE_ENV: 'test', VOICE_STT_MIN_CONFIDENCE: '2' })).toThrow();
  });

  describe('names used before 0.3', () => {
    it('are still read, so an upgrade does not switch the assistant off', () => {
      const parsed = parseEnv({
        NODE_ENV: 'test',
        AMBROGIO_AI_AUTOREPLY_ENABLED: 'true',
        AMBROGIO_VOICE_STT_MIN_CONFIDENCE: '0.7',
      });

      expect(parsed.AI_AUTOREPLY_ENABLED).toBe(true);
      expect(parsed.VOICE_STT_MIN_CONFIDENCE).toBe(0.7);
    });

    it('lose to the new ones', () => {
      expect(
        parseEnv({
          NODE_ENV: 'test',
          AI_AUTOREPLY_ENABLED: 'false',
          AMBROGIO_AI_AUTOREPLY_ENABLED: 'true',
        }).AI_AUTOREPLY_ENABLED,
      ).toBe(false);
    });
  });

  it('knows the Google addresses for the calendar', () => {
    const parsed = parseEnv({ NODE_ENV: 'test' });

    expect(parsed.GOOGLE_OAUTH_AUTH_URL).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(parsed.GOOGLE_OAUTH_TOKEN_URL).toBe('https://oauth2.googleapis.com/token');
    expect(parsed.GOOGLE_OAUTH_REVOKE_URL).toBe('https://oauth2.googleapis.com/revoke');
  });
});
