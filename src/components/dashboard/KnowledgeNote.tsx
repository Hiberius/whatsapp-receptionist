'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';

import { sendJson } from '@/components/forms/send-json';

import { KnowledgeDocumentForm, type NoteView } from './KnowledgeDocumentForm';

interface KnowledgeNoteProps {
  readonly note: NoteView;
  readonly active: boolean;
  /** Already written for people, as in "December 23, 2026". */
  readonly changedOn: string;
  readonly canManage: boolean;
  readonly assistantName: string;
}

export function KnowledgeNote({
  note,
  active,
  changedOn,
  canManage,
  assistantName,
}: KnowledgeNoteProps) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stopEditing = useCallback(() => setIsEditing(false), []);

  /** Notes are never deleted: they stop being used, and can come back. */
  async function toggle(): Promise<void> {
    const url = `/api/knowledge-base/${note.id}`;

    setIsSaving(true);
    setError(null);
    const result = active
      ? await sendJson(url, 'DELETE')
      : await sendJson(url, 'PATCH', { active: true });
    setIsSaving(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    router.refresh();
  }

  if (isEditing) {
    return (
      <li style={{ paddingBlock: '1.125rem' }}>
        <KnowledgeDocumentForm assistantName={assistantName} note={note} onDone={stopEditing} />
      </li>
    );
  }

  return (
    <li className="stack stack-tight" style={{ paddingBlock: '1.125rem' }}>
      <div className="row-between">
        <h3>{note.title}</h3>
        {active ? null : <span className="tag">Not in use</span>}
      </div>
      <p className={active ? 'note-text' : 'note-text muted'}>{note.content}</p>
      <div className="row-between small">
        <span className="muted">
          {note.category ? `${note.category}. ` : ''}Changed on {changedOn}
        </span>
        {canManage ? (
          <span className="row">
            <button
              type="button"
              className="button-text"
              disabled={isSaving}
              onClick={() => setIsEditing(true)}
            >
              Edit<span className="sr-only">: {note.title}</span>
            </button>
            <button
              type="button"
              className="button-text"
              disabled={isSaving}
              onClick={() => void toggle()}
            >
              {active ? 'Stop using' : 'Use again'}
              <span className="sr-only">: {note.title}</span>
            </button>
          </span>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : null}
    </li>
  );
}
