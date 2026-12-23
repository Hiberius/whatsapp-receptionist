'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { sendJson } from '@/components/forms/send-json';

export function DisconnectCalendarButton({ endpoint }: { readonly endpoint: string }) {
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function disconnect(): Promise<void> {
    setIsSaving(true);
    setError(null);
    const result = await sendJson(endpoint, 'POST');
    setIsSaving(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    router.refresh();
  }

  return (
    <div className="stack stack-tight">
      <div>
        <button
          type="button"
          className="button button-quiet"
          disabled={isSaving}
          onClick={() => void disconnect()}
        >
          {isSaving ? 'Disconnecting' : 'Disconnect'}
        </button>
      </div>
      {error ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
