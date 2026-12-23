'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { sendJson } from '@/components/forms/send-json';
import type { ConversationStatus } from '@/server/conversations/inbox';

interface ConversationControlsProps {
  readonly conversationId: string;
  readonly status: ConversationStatus;
  readonly aiEnabled: boolean;
  readonly assistantName: string;
}

interface Change {
  readonly status?: ConversationStatus;
  readonly aiEnabled?: boolean;
}

/** Decides who answers this customer: the assistant or a person. */
export function ConversationControls({
  conversationId,
  status,
  aiEnabled,
  assistantName,
}: ConversationControlsProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isRefreshing, startRefresh] = useTransition();
  const isBusy = isSaving || isRefreshing;

  async function apply(change: Change): Promise<void> {
    setIsSaving(true);
    setError(null);
    const result = await sendJson(`/api/conversations/${conversationId}`, 'PATCH', change);
    setIsSaving(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    startRefresh(() => router.refresh());
  }

  const assistantIsReplying = status === 'active' && aiEnabled;

  return (
    <div className="stack stack-tight" style={{ alignItems: 'flex-end' }}>
      <div className="row">
        {assistantIsReplying ? (
          <button
            type="button"
            className="button"
            disabled={isBusy}
            onClick={() => void apply({ aiEnabled: false })}
          >
            Take over
          </button>
        ) : (
          <button
            type="button"
            className="button button-quiet"
            disabled={isBusy}
            onClick={() => void apply({ status: 'active', aiEnabled: true })}
          >
            Hand back to {assistantName}
          </button>
        )}
        {status !== 'closed' ? (
          <button
            type="button"
            className="button button-quiet"
            disabled={isBusy}
            onClick={() => void apply({ status: 'closed' })}
          >
            Close
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
