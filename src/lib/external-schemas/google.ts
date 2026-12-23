// Schemas for the Google OAuth and Calendar answers we read. All of them let
// unknown fields through: Google adds new ones without notice.

import { z } from 'zod';

/**
 * Answer of /token, for both grant types. A failed grant carries `error` and
 * `error_description`. `expires_in` is in seconds.
 */
export const GoogleOAuthTokenResponseSchema = z
  .object({
    access_token: z.string().optional(),
    refresh_token: z.string().optional(),
    expires_in: z.number().optional(),
    scope: z.string().optional(),
    token_type: z.string().optional(),
    error: z.string().optional(),
    error_description: z.string().optional(),
    id_token: z.string().optional(),
  })
  .passthrough();

export type GoogleOAuthTokenResponse = z.infer<typeof GoogleOAuthTokenResponseSchema>;

/**
 * Answer of /freeBusy: `calendarId -> { busy: [...] }`. `errors` is present
 * when a calendar cannot be read.
 */
export const GoogleFreeBusyResponseSchema = z
  .object({
    calendars: z
      .record(
        z.string(),
        z
          .object({
            errors: z
              .array(
                z
                  .object({
                    domain: z.string().optional(),
                    reason: z.string().optional(),
                  })
                  .passthrough(),
              )
              .optional(),
            busy: z
              .array(
                z
                  .object({
                    start: z.string().optional(),
                    end: z.string().optional(),
                  })
                  .passthrough(),
              )
              .optional(),
          })
          .passthrough(),
      )
      .optional(),
  })
  .passthrough();

export type GoogleFreeBusyResponse = z.infer<typeof GoogleFreeBusyResponseSchema>;

/** The two fields we read from a created or changed event. */
export const GoogleCalendarEventResponseSchema = z
  .object({
    id: z.string().optional(),
    htmlLink: z.string().optional(),
  })
  .passthrough();

export type GoogleCalendarEventResponse = z.infer<typeof GoogleCalendarEventResponseSchema>;

/** Parses a loosely structured body, such as an error, keeping unknown fields. */
function safeParseOrEmpty<T extends z.ZodTypeAny>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  return (result.success ? result.data : {}) as z.infer<T>;
}

export function parseGoogleTokenResponse(value: unknown): GoogleOAuthTokenResponse {
  return safeParseOrEmpty(GoogleOAuthTokenResponseSchema, value);
}

export function parseGoogleFreeBusyResponse(value: unknown): GoogleFreeBusyResponse {
  return safeParseOrEmpty(GoogleFreeBusyResponseSchema, value);
}

export function parseGoogleCalendarEventResponse(value: unknown): GoogleCalendarEventResponse {
  return safeParseOrEmpty(GoogleCalendarEventResponseSchema, value);
}
