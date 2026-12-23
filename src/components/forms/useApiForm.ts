'use client';

import { useCallback, useState, type FormEvent } from 'react';

import { sendJson } from './send-json';

export type ApiFormStatus = 'idle' | 'submitting' | 'success' | 'error';

export interface ApiFormState {
  readonly status: ApiFormStatus;
  readonly message: string | null;
}

export const IDLE_FORM: ApiFormState = { status: 'idle', message: null };

export interface UseApiFormOptions {
  readonly endpoint: string;
  readonly method?: 'POST' | 'PATCH';
  readonly successMessage: string;
  /** Goes here on success instead of showing the message. */
  readonly redirectTo?: string;
  /** Turns the fields into the JSON body. By default each field is a string. */
  readonly buildBody?: (formData: FormData) => unknown;
  /** Replaces the usual message for some error codes. */
  readonly messages?: Readonly<Record<string, string>>;
  /** Keeps what was typed. For settings, where the form shows the saved value. */
  readonly keepValues?: boolean;
}

/**
 * Sends a form as JSON and reports how it went. Our routes only read JSON: a
 * plain `<form method="POST">` would always be refused, and would leave the
 * visitor on a page of raw data.
 */
export function useApiForm(options: UseApiFormOptions): {
  state: ApiFormState;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
} {
  const [state, setState] = useState<ApiFormState>(IDLE_FORM);

  const onSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault();

      const form = event.currentTarget;
      const body = (options.buildBody ?? readStrings)(new FormData(form));

      setState({ status: 'submitting', message: null });
      const result = await sendJson(options.endpoint, options.method ?? 'POST', body);

      if (!result.ok) {
        const custom = result.code ? options.messages?.[result.code] : undefined;
        setState({ status: 'error', message: custom ?? result.message });
        return;
      }

      if (!options.keepValues) {
        form.reset();
      }

      if (options.redirectTo !== undefined) {
        window.location.assign(options.redirectTo);
        return;
      }

      setState({ status: 'success', message: options.successMessage });
    },
    [options],
  );

  return { state, onSubmit };
}

function readStrings(formData: FormData): Record<string, string> {
  return Object.fromEntries(
    [...formData.entries()].filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
}
