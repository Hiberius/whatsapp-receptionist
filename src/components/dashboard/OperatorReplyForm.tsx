'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { FormFeedback } from '@/components/forms/FormFeedback';
import { useApiForm } from '@/components/forms/useApiForm';

/** The longest text WhatsApp accepts. The server checks it again. */
const MAX_LENGTH = 4096;
const SHOW_COUNT_FROM = 3500;

interface OperatorReplyFormProps {
  readonly conversationId: string;
  /** Why nothing can be sent right now, or `null`. The server decides again. */
  readonly blockedReason: string | null;
}

export function OperatorReplyForm({ conversationId, blockedReason }: OperatorReplyFormProps) {
  const router = useRouter();
  const [length, setLength] = useState(0);
  const { state, onSubmit } = useApiForm({
    endpoint: `/api/conversations/${conversationId}/messages`,
    successMessage: 'On its way.',
    messages: {
      conflict: 'More than 24 hours have passed since their last message: WhatsApp is closed.',
      forbidden: 'This customer cannot be written to: they opted out, or you are not an admin.',
    },
  });

  useEffect(() => {
    if (state.status === 'success') {
      setLength(0);
      router.refresh();
    }
  }, [state.status, router]);

  if (blockedReason !== null) {
    return (
      <div className="reply">
        <p className="notice">{blockedReason}</p>
      </div>
    );
  }

  const isSending = state.status === 'submitting';

  return (
    <form onSubmit={onSubmit} className="reply stack" noValidate>
      <FormFeedback state={state} id="reply-feedback" />
      <div className="field">
        <label htmlFor="reply" className="sr-only">
          Your reply
        </label>
        <textarea
          id="reply"
          name="content"
          rows={3}
          required
          maxLength={MAX_LENGTH}
          className="textarea"
          placeholder="Write to them on WhatsApp"
          disabled={isSending}
          onChange={(event) => setLength(event.currentTarget.value.trim().length)}
        />
      </div>
      <div className="row-between">
        <span className="muted small">
          {length >= SHOW_COUNT_FROM ? `${length} of ${MAX_LENGTH} characters` : null}
        </span>
        <button type="submit" className="button" disabled={isSending || length === 0}>
          {isSending ? 'Sending' : 'Send reply'}
        </button>
      </div>
    </form>
  );
}
