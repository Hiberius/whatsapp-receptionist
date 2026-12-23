'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { FormFeedback } from '@/components/forms/FormFeedback';
import { sendJson } from '@/components/forms/send-json';
import { IDLE_FORM, useApiForm, type ApiFormState } from '@/components/forms/useApiForm';

const ENDPOINT = '/api/settings/integrations/whatsapp';

/** What the browser needs of `WhatsAppConnectionStatus`. The key never leaves the server. */
export interface WhatsAppConnectionView {
  readonly connected: boolean;
  readonly phoneNumberId: string | null;
  readonly displayPhoneNumber: string | null;
  readonly status: string | null;
  readonly hasApiKey: boolean;
  readonly connectedAt: string | null;
}

interface WhatsAppConnectionFormProps {
  readonly status: WhatsAppConnectionView;
  readonly canManage: boolean;
  readonly assistantName: string;
  /** Where 360dialog has to deliver the messages. */
  readonly webhookUrl: string;
}

export function WhatsAppConnectionForm({
  status,
  canManage,
  assistantName,
  webhookUrl,
}: WhatsAppConnectionFormProps) {
  const router = useRouter();
  const [disconnectState, setDisconnectState] = useState<ApiFormState>(IDLE_FORM);
  const [isConfirming, setIsConfirming] = useState(false);
  const { state, onSubmit } = useApiForm({
    endpoint: ENDPOINT,
    successMessage: 'Saved. Messages to this number now arrive here.',
    buildBody: (formData) => ({
      phoneNumberId: String(formData.get('phoneNumberId') ?? ''),
      displayPhoneNumber: String(formData.get('displayPhoneNumber') ?? ''),
      apiKey: String(formData.get('apiKey') ?? ''),
    }),
  });

  const hasChanged = state.status === 'success' || disconnectState.status === 'success';

  useEffect(() => {
    if (hasChanged) {
      router.refresh();
    }
  }, [hasChanged, router]);

  async function disconnect(): Promise<void> {
    setDisconnectState({ status: 'submitting', message: null });
    const result = await sendJson(ENDPOINT, 'DELETE');

    if (!result.ok) {
      setDisconnectState({ status: 'error', message: result.message });
      return;
    }

    setIsConfirming(false);
    setDisconnectState({ status: 'success', message: 'Disconnected. Nobody is replying now.' });
  }

  const isSaving = state.status === 'submitting';
  const isDisconnecting = disconnectState.status === 'submitting';

  return (
    <div className="stack stack-loose" style={{ maxWidth: '44rem' }}>
      <section aria-labelledby="number-title">
        <h2 id="number-title">
          {status.connected
            ? (status.displayPhoneNumber ?? 'Your number is connected')
            : 'No number connected'}
        </h2>
        <p className="muted" style={{ marginTop: '0.25rem' }}>
          {status.connected
            ? `${assistantName} receives the messages sent to this number.`
            : 'Messages sent to your number do not arrive here yet.'}
        </p>
        {status.connected && !status.hasApiKey ? (
          <p className="notice notice-call" style={{ marginTop: '1rem' }}>
            The API key is missing, so nothing can be sent. Enter it again below.
          </p>
        ) : null}
        <FormFeedback state={disconnectState} id="disconnect-feedback" />
        {status.connected && canManage ? (
          <div className="row" style={{ marginTop: '1rem' }}>
            {isConfirming ? (
              <>
                <button
                  type="button"
                  className="button button-call"
                  onClick={() => void disconnect()}
                  disabled={isDisconnecting}
                >
                  {isDisconnecting ? 'Disconnecting' : `Stop ${assistantName} on this number`}
                </button>
                <button
                  type="button"
                  className="button button-quiet"
                  onClick={() => setIsConfirming(false)}
                  disabled={isDisconnecting}
                >
                  Keep it
                </button>
              </>
            ) : (
              <button type="button" className="button-text" onClick={() => setIsConfirming(true)}>
                Disconnect this number
              </button>
            )}
          </div>
        ) : null}
      </section>

      {canManage ? (
        <form onSubmit={onSubmit} className="panel stack" noValidate>
          <h2>{status.connected ? 'Change the connection' : 'Connect a number'}</h2>
          <p className="muted">
            You need a WhatsApp Business number on{' '}
            <a href="https://hub.360dialog.com" target="_blank" rel="noreferrer noopener">
              360dialog
            </a>
            . Both values below are in its Client Hub.
          </p>

          <FormFeedback state={state} id="connect-feedback" />

          <div className="field">
            <label htmlFor="phoneNumberId" className="label">
              Phone number ID
            </label>
            <input
              id="phoneNumberId"
              name="phoneNumberId"
              type="text"
              inputMode="numeric"
              required
              maxLength={120}
              autoComplete="off"
              className="input"
              defaultValue={status.phoneNumberId ?? ''}
              aria-describedby="phoneNumberId-help"
              disabled={isSaving}
            />
            <p id="phoneNumberId-help" className="help">
              A long number that is not your phone number. It tells us which messages are yours.
            </p>
          </div>

          <div className="field">
            <label htmlFor="apiKey" className="label">
              API key
            </label>
            <input
              id="apiKey"
              name="apiKey"
              type="password"
              required
              minLength={8}
              maxLength={512}
              autoComplete="off"
              spellCheck={false}
              className="input"
              aria-describedby="apiKey-help"
              disabled={isSaving}
            />
            <p id="apiKey-help" className="help">
              {status.connected
                ? 'Enter it again to save any change. It is stored encrypted and never shown.'
                : 'Stored encrypted and never shown again. 360dialog only shows it once too: if it is lost, create a new one.'}
            </p>
          </div>

          <div className="field">
            <label htmlFor="displayPhoneNumber" className="label">
              The number as customers know it, if you like
            </label>
            <input
              id="displayPhoneNumber"
              name="displayPhoneNumber"
              type="tel"
              maxLength={40}
              autoComplete="off"
              className="input"
              defaultValue={status.displayPhoneNumber ?? ''}
              disabled={isSaving}
            />
          </div>

          <div className="field">
            <span className="label">Webhook address to paste into 360dialog</span>
            <code className="code">{webhookUrl}</code>
            <p className="help">
              With the header and the secret chosen by whoever installed this app. The{' '}
              <code>.env</code> file calls them <code>WHATSAPP_WEBHOOK_HEADER_NAME</code> and{' '}
              <code>WHATSAPP_WEBHOOK_HEADER_SECRET</code>.
            </p>
          </div>

          <div>
            <button type="submit" className="button" disabled={isSaving}>
              {isSaving ? 'Saving' : status.connected ? 'Save changes' : 'Connect'}
            </button>
          </div>
        </form>
      ) : (
        <p className="help">Only an owner or an admin can connect a number.</p>
      )}
    </div>
  );
}
