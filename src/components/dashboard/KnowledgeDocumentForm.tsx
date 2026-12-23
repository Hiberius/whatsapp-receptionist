'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId } from 'react';

import { FormFeedback } from '@/components/forms/FormFeedback';
import { useApiForm } from '@/components/forms/useApiForm';

const ENDPOINT = '/api/knowledge-base';

export interface NoteView {
  readonly id: string;
  readonly title: string;
  readonly content: string;
  readonly category: string | null;
}

interface KnowledgeDocumentFormProps {
  readonly assistantName: string;
  /** The note to change. Without it, the form adds a new one. */
  readonly note?: NoteView;
  readonly onDone?: () => void;
}

export function KnowledgeDocumentForm({ assistantName, note, onDone }: KnowledgeDocumentFormProps) {
  const router = useRouter();
  const id = useId();
  const { state, onSubmit } = useApiForm({
    endpoint: note ? `${ENDPOINT}/${note.id}` : ENDPOINT,
    method: note ? 'PATCH' : 'POST',
    keepValues: note !== undefined,
    successMessage: `Saved. ${assistantName} can use it from the next message.`,
    buildBody: (formData) => ({
      title: String(formData.get('title') ?? ''),
      content: String(formData.get('content') ?? ''),
      category: String(formData.get('category') ?? '').trim() || null,
    }),
  });
  const isSaving = state.status === 'submitting';

  useEffect(() => {
    if (state.status === 'success') {
      router.refresh();
      onDone?.();
    }
  }, [state.status, router, onDone]);

  return (
    <form onSubmit={onSubmit} noValidate>
      <fieldset disabled={isSaving} className="stack">
        <FormFeedback state={state} id={`${id}-feedback`} />

        <div className="field">
          <label htmlFor={`${id}-title`} className="label">
            Title
          </label>
          <input
            id={`${id}-title`}
            name="title"
            type="text"
            required
            maxLength={160}
            placeholder="Cancelling an appointment"
            className="input"
            defaultValue={note?.title}
          />
        </div>

        <div className="field">
          <label htmlFor={`${id}-content`} className="label">
            What to say
          </label>
          <textarea
            id={`${id}-content`}
            name="content"
            required
            maxLength={30000}
            rows={7}
            placeholder="Cancelling is free up to 24 hours before. Later than that we charge $30, unless you are ill."
            className="textarea"
            aria-describedby={`${id}-help`}
            defaultValue={note?.content}
          />
          <p className="help" id={`${id}-help`}>
            One subject per note, in the words customers use.
          </p>
        </div>

        <div className="field">
          <label htmlFor={`${id}-category`} className="label">
            Category, if you want one
          </label>
          <input
            id={`${id}-category`}
            name="category"
            type="text"
            maxLength={80}
            placeholder="Rules"
            className="input"
            defaultValue={note?.category ?? ''}
          />
        </div>

        <div className="row">
          <button type="submit" className="button">
            {isSaving ? 'Saving' : 'Save note'}
          </button>
          {onDone ? (
            <button type="button" className="button button-quiet" onClick={onDone}>
              Cancel
            </button>
          ) : null}
        </div>
      </fieldset>
    </form>
  );
}
