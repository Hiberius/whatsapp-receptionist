'use client';

import { useState, type FormEvent } from 'react';

import { FormFeedback } from '@/components/forms/FormFeedback';
import { IDLE_FORM, type ApiFormState } from '@/components/forms/useApiForm';

import {
  MAX_RANGES_PER_DAY,
  addRange,
  copyFirstOpenDay,
  removeRange,
  saveBusinessHours,
  setDayOpen,
  setRange,
  toDayDrafts,
  validateDayDrafts,
  weekdayLabel,
  type BusinessHourView,
  type DayDraft,
  type DayIssue,
} from './business-hours-model';

interface BusinessHoursFormProps {
  readonly hours: readonly BusinessHourView[];
  readonly canManage: boolean;
  readonly assistantName: string;
}

export function BusinessHoursForm({ hours, canManage, assistantName }: BusinessHoursFormProps) {
  const [drafts, setDrafts] = useState<readonly DayDraft[]>(() => toDayDrafts(hours));
  const [issues, setIssues] = useState<readonly DayIssue[]>([]);
  const [state, setState] = useState<ApiFormState>(IDLE_FORM);
  const isSaving = state.status === 'submitting';

  function updateDay(next: DayDraft): void {
    setDrafts((current) => current.map((draft) => (draft.weekday === next.weekday ? next : draft)));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    const found = validateDayDrafts(drafts);
    setIssues(found);

    if (found.length > 0) {
      setState({ status: 'error', message: 'Not saved yet. Check the days marked below.' });
      return;
    }

    setState({ status: 'submitting', message: null });
    const result = await saveBusinessHours({ drafts });

    if (!result.ok) {
      setState({ status: 'error', message: result.message });
      return;
    }

    setDrafts(toDayDrafts(result.data));
    setState({
      status: 'success',
      message: `Saved. ${assistantName} only offers times inside these hours.`,
    });
  }

  return (
    <form onSubmit={onSubmit} className="stack" noValidate>
      <FormFeedback state={state} id="hours-feedback" />

      <div>
        {drafts.map((draft) => (
          <DayRow
            key={draft.weekday}
            draft={draft}
            issue={issues.find((issue) => issue.weekday === draft.weekday)?.message ?? null}
            disabled={!canManage || isSaving}
            onChange={updateDay}
          />
        ))}
      </div>

      {canManage ? (
        <div className="row">
          <button type="submit" className="button" disabled={isSaving}>
            {isSaving ? 'Saving' : 'Save hours'}
          </button>
          <button
            type="button"
            className="button button-quiet"
            onClick={() => setDrafts(copyFirstOpenDay)}
            disabled={isSaving || drafts.filter((draft) => draft.open).length < 2}
          >
            Copy the first open day to the others
          </button>
        </div>
      ) : (
        <p className="help">Only an owner or an admin can change the hours.</p>
      )}
    </form>
  );
}

interface DayRowProps {
  readonly draft: DayDraft;
  readonly issue: string | null;
  readonly disabled: boolean;
  readonly onChange: (next: DayDraft) => void;
}

function DayRow({ draft, issue, disabled, onChange }: DayRowProps) {
  const day = weekdayLabel(draft.weekday);
  const id = `day-${draft.weekday}`;

  return (
    <fieldset className="hours-day">
      <legend className="sr-only">{day}</legend>
      <label className="choice" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          checked={draft.open}
          disabled={disabled}
          onChange={(event) => onChange(setDayOpen(draft, event.target.checked))}
        />
        <span className="label">{day}</span>
      </label>

      {draft.open ? (
        <div className="stack stack-tight">
          {draft.ranges.map((range, index) => (
            <div key={index} className="row">
              <TimeInput
                label={`${day}, opens`}
                value={range.opensAt}
                disabled={disabled}
                onChange={(opensAt) => onChange(setRange(draft, index, { opensAt }))}
              />
              <span className="muted">to</span>
              <TimeInput
                label={`${day}, closes`}
                value={range.closesAt}
                disabled={disabled}
                onChange={(closesAt) => onChange(setRange(draft, index, { closesAt }))}
              />
              {draft.ranges.length > 1 ? (
                <button
                  type="button"
                  className="button-text small"
                  disabled={disabled}
                  onClick={() => onChange(removeRange(draft, index))}
                >
                  Remove
                </button>
              ) : null}
              {index === draft.ranges.length - 1 && draft.ranges.length < MAX_RANGES_PER_DAY ? (
                <button
                  type="button"
                  className="button-text small"
                  disabled={disabled}
                  onClick={() => onChange(addRange(draft))}
                >
                  Add a break
                </button>
              ) : null}
            </div>
          ))}
          {issue ? <p className="field-error">{issue}</p> : null}
        </div>
      ) : (
        <span className="muted">Closed</span>
      )}
    </fieldset>
  );
}

interface TimeInputProps {
  readonly label: string;
  readonly value: string;
  readonly disabled: boolean;
  readonly onChange: (value: string) => void;
}

function TimeInput({ label, value, disabled, onChange }: TimeInputProps) {
  return (
    <input
      type="time"
      aria-label={label}
      className="input input-time"
      value={value}
      step={60}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
