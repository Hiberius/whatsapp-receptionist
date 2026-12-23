'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { FormFeedback } from '@/components/forms/FormFeedback';
import { sendJson } from '@/components/forms/send-json';
import { IDLE_FORM, useApiForm, type ApiFormState } from '@/components/forms/useApiForm';
import { createDisplayFormatter } from '@/lib/i18n/format';

const ENDPOINT = '/api/ai-prompts';

/** The titles of the blocks are written for the model: these are for people. */
const SECTION_LABELS: Readonly<Record<string, string>> = {
  safety: 'Safety',
  output: 'Form of the reply',
};

/**
 * What the browser needs of the types in `@/server/ai/prompt-settings`, not
 * imported because that module creates the service role client.
 */
export interface AiPromptSectionView {
  readonly key: string;
  readonly title: string;
  readonly lines: readonly string[];
}

export interface AiPromptVersionView {
  readonly id: string;
  readonly version: number;
  readonly promptText: string;
  readonly active: boolean;
  readonly createdAt: string;
}

export interface AiPromptSettingsView {
  readonly assistantName: string;
  readonly defaultPersona: string;
  readonly activeVersion: AiPromptVersionView | null;
  readonly versions: readonly AiPromptVersionView[];
  readonly immutableSections: readonly AiPromptSectionView[];
  /** The whole system prompt, with the current text in its place. */
  readonly composedPreview: string;
  readonly limits: { readonly minLength: number; readonly maxLength: number };
}

interface AiPromptFormProps {
  readonly settings: AiPromptSettingsView;
  readonly canManage: boolean;
  readonly locale: string;
  readonly timezone: string;
}

export function AiPromptForm({ settings, canManage, locale, timezone }: AiPromptFormProps) {
  const router = useRouter();
  const { assistantName, limits } = settings;
  const currentPersona = settings.activeVersion?.promptText ?? settings.defaultPersona;
  const [persona, setPersona] = useState(currentPersona);
  const [restoreState, setRestoreState] = useState<ApiFormState>(IDLE_FORM);
  const format = createDisplayFormatter({ locale, timezone, currency: 'EUR' });

  const { state, onSubmit } = useApiForm({
    endpoint: ENDPOINT,
    successMessage: `Published. ${assistantName} writes this way from the next message.`,
    keepValues: true,
    buildBody: (formData) => ({
      action: 'publish',
      promptText: String(formData.get('promptText') ?? ''),
    }),
  });

  const hasChanged = state.status === 'success' || restoreState.status === 'success';

  useEffect(() => {
    if (hasChanged) {
      router.refresh();
    }
  }, [hasChanged, router]);

  useEffect(() => {
    setPersona(currentPersona);
  }, [currentPersona]);

  async function restore(version: AiPromptVersionView): Promise<void> {
    setRestoreState({ status: 'submitting', message: null });
    const result = await sendJson(ENDPOINT, 'POST', {
      action: 'activate',
      versionId: version.id,
    });
    setRestoreState(
      result.ok
        ? { status: 'success', message: `Version ${version.version} is in use again.` }
        : { status: 'error', message: result.message },
    );
  }

  const isPublishing = state.status === 'submitting';
  const isRestoring = restoreState.status === 'submitting';
  const length = persona.trim().length;

  return (
    <div className="stack stack-loose" style={{ maxWidth: '48rem' }}>
      <form onSubmit={onSubmit} className="stack" noValidate>
        <FormFeedback state={state} id="voice-feedback" />
        <div className="field">
          <label htmlFor="promptText" className="label">
            Instructions
          </label>
          <textarea
            id="promptText"
            name="promptText"
            className="textarea"
            rows={11}
            required
            minLength={limits.minLength}
            maxLength={limits.maxLength}
            spellCheck
            value={persona}
            onChange={(event) => setPersona(event.target.value)}
            aria-describedby="promptText-help"
            disabled={isPublishing || !canManage}
          />
          <p id="promptText-help" className="help">
            Write instructions, not sample replies: they apply to every message. {length} of{' '}
            {limits.maxLength} characters.
          </p>
        </div>

        {canManage ? (
          <div className="row">
            <button
              type="submit"
              className="button"
              disabled={
                isPublishing ||
                length < limits.minLength ||
                persona.trim() === currentPersona.trim()
              }
            >
              {isPublishing ? 'Publishing' : 'Publish'}
            </button>
            <button
              type="button"
              className="button button-quiet"
              onClick={() => setPersona(settings.defaultPersona)}
              disabled={isPublishing || persona === settings.defaultPersona}
            >
              Use the original text
            </button>
          </div>
        ) : (
          <p className="help">Only an owner or an admin can change this text.</p>
        )}
      </form>

      <section aria-labelledby="rules-title">
        <h2 id="rules-title">Rules your text cannot switch off</h2>
        <p className="muted" style={{ marginTop: '0.25rem' }}>
          They are sent before and after your instructions, even if those ask to ignore them.
        </p>
        <div className="stack" style={{ marginTop: '1rem' }}>
          {settings.immutableSections.map((section) => (
            <details key={section.key}>
              <summary>{SECTION_LABELS[section.key] ?? section.title}</summary>
              <ul style={{ paddingLeft: '1.25rem', marginTop: '0.5rem' }}>
                {section.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </details>
          ))}
          <details>
            <summary>Everything the model receives</summary>
            <pre className="code">{settings.composedPreview}</pre>
          </details>
        </div>
      </section>

      <section aria-labelledby="versions-title">
        <h2 id="versions-title">Earlier versions</h2>
        <FormFeedback state={restoreState} id="versions-feedback" />
        {settings.versions.length === 0 ? (
          <p className="muted" style={{ marginTop: '0.25rem' }}>
            None yet. {assistantName} is using the original text.
          </p>
        ) : (
          <ul className="links" style={{ marginTop: '0.75rem' }}>
            {settings.versions.map((version) => (
              <li key={version.id} style={{ paddingBlock: '0.75rem' }}>
                <div className="row-between">
                  <span>
                    <strong>Version {version.version}</strong>{' '}
                    <span className="muted">{format.date(version.createdAt)}</span>
                  </span>
                  {version.active ? (
                    <span className="tag tag-good">In use</span>
                  ) : canManage ? (
                    <button
                      type="button"
                      className="button-text"
                      onClick={() => void restore(version)}
                      disabled={isRestoring}
                    >
                      Use this one<span className="sr-only">, version {version.version}</span>
                    </button>
                  ) : null}
                </div>
                <details>
                  <summary>Read it</summary>
                  <p style={{ whiteSpace: 'pre-wrap', marginTop: '0.5rem' }}>
                    {version.promptText}
                  </p>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
