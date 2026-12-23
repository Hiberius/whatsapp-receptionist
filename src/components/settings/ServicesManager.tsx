'use client';

import { useState, type FormEvent } from 'react';

import { FormFeedback } from '@/components/forms/FormFeedback';
import { IDLE_FORM, type ApiFormState } from '@/components/forms/useApiForm';
import { createDisplayFormatter } from '@/lib/i18n/format';

import {
  EMPTY_SERVICE_DRAFT,
  archiveService,
  buildServicePatch,
  createService,
  formatDuration,
  toServiceDraft,
  updateService,
  validateServiceDraft,
  type NormalizedService,
  type ServiceDraft,
  type ServiceFieldErrors,
  type ServiceView,
} from './services-model';

interface ServicesManagerProps {
  readonly services: readonly ServiceView[];
  readonly canManage: boolean;
  readonly assistantName: string;
  readonly locale: string;
  readonly currency: string;
}

const NEW = 'new';

/** The same order as the server: offered first, then by name. */
function inOrder(services: readonly ServiceView[]): readonly ServiceView[] {
  return [...services].sort(
    (left, right) =>
      Number(right.active) - Number(left.active) || left.name.localeCompare(right.name),
  );
}

export function ServicesManager({
  services,
  canManage,
  assistantName,
  locale,
  currency,
}: ServicesManagerProps) {
  const [list, setList] = useState<readonly ServiceView[]>(services);
  const [state, setState] = useState<ApiFormState>(IDLE_FORM);
  /** Id of the service whose form is open, or `NEW`. */
  const [openForm, setOpenForm] = useState<string | null>(null);
  const isSaving = state.status === 'submitting';
  const { price } = createDisplayFormatter({ locale, currency, timezone: 'UTC' });

  async function save(service: ServiceView | null, value: NormalizedService): Promise<void> {
    const patch = service ? buildServicePatch(service, value) : value;

    if (Object.keys(patch).length === 0) {
      setOpenForm(null);
      return;
    }

    await apply(
      () =>
        service
          ? updateService({ serviceId: service.id, patch })
          : createService({ service: value }),
      (saved) => `${saved.name} saved.`,
    );
  }

  async function apply(
    action: () => ReturnType<typeof createService>,
    describe: (saved: ServiceView) => string,
  ): Promise<void> {
    setState({ status: 'submitting', message: null });
    const result = await action();

    if (!result.ok) {
      setState({ status: 'error', message: result.message });
      return;
    }

    const saved = result.data;
    setList((current) => inOrder([...current.filter((item) => item.id !== saved.id), saved]));
    setOpenForm(null);
    setState({ status: 'success', message: describe(saved) });
  }

  return (
    <div className="stack">
      <FormFeedback state={state} id="services-feedback" />

      {canManage && openForm !== NEW ? (
        <div>
          <button
            type="button"
            className="button"
            disabled={isSaving}
            onClick={() => setOpenForm(NEW)}
          >
            Add a service
          </button>
        </div>
      ) : null}

      {openForm === NEW ? (
        <ServiceForm
          id={NEW}
          title="New service"
          initial={EMPTY_SERVICE_DRAFT}
          currency={currency}
          isSaving={isSaving}
          onCancel={() => setOpenForm(null)}
          onValid={(value) => save(null, value)}
        />
      ) : null}

      {list.length === 0 && openForm !== NEW ? (
        <div className="empty">
          <h2>No services yet</h2>
          <p>{assistantName} has nothing to offer or book until you add the first one.</p>
        </div>
      ) : null}

      <ul className="links">
        {list.map((service) =>
          openForm === service.id ? (
            <li key={service.id} style={{ paddingBlock: '1rem' }}>
              <ServiceForm
                id={service.id}
                title={`Edit ${service.name}`}
                initial={toServiceDraft(service)}
                currency={currency}
                isSaving={isSaving}
                onCancel={() => setOpenForm(null)}
                onValid={(value) => save(service, value)}
              />
            </li>
          ) : (
            <li key={service.id} className="service">
              <div>
                <h2 style={{ fontSize: 'var(--text-md)' }}>{service.name}</h2>
                {service.description ? <p className="muted">{service.description}</p> : null}
              </div>
              <p className="numbers nowrap">{formatDuration(service.durationMinutes)}</p>
              <p className="numbers nowrap">
                {service.priceCents === null ? (
                  <span className="muted">No price</span>
                ) : service.priceCents === 0 ? (
                  'Free'
                ) : (
                  price(service.priceCents)
                )}
              </p>
              {canManage ? (
                <div className="row service-actions">
                  <button
                    type="button"
                    className="button-text"
                    disabled={isSaving}
                    onClick={() => setOpenForm(service.id)}
                  >
                    Edit<span className="sr-only"> {service.name}</span>
                  </button>
                  <button
                    type="button"
                    className="button-text"
                    disabled={isSaving}
                    onClick={() =>
                      void apply(
                        () =>
                          service.active
                            ? archiveService({ serviceId: service.id })
                            : updateService({ serviceId: service.id, patch: { active: true } }),
                        (saved) =>
                          saved.active
                            ? `${assistantName} offers ${saved.name} again.`
                            : `${assistantName} no longer offers ${saved.name}. Appointments already taken stay.`,
                      )
                    }
                  >
                    {service.active ? 'Stop offering' : 'Offer again'}
                    <span className="sr-only"> {service.name}</span>
                  </button>
                </div>
              ) : service.active ? null : (
                <span className="tag">Not offered</span>
              )}
            </li>
          ),
        )}
      </ul>

      {canManage ? null : (
        <p className="help">Only an owner or an admin can change services and prices.</p>
      )}
    </div>
  );
}

interface ServiceFormProps {
  readonly id: string;
  readonly title: string;
  readonly initial: ServiceDraft;
  readonly currency: string;
  readonly isSaving: boolean;
  readonly onCancel: () => void;
  readonly onValid: (value: NormalizedService) => Promise<void>;
}

function ServiceForm({
  id,
  title,
  initial,
  currency,
  isSaving,
  onCancel,
  onValid,
}: ServiceFormProps) {
  const [draft, setDraft] = useState<ServiceDraft>(initial);
  const [errors, setErrors] = useState<ServiceFieldErrors>({});

  function change(next: Partial<ServiceDraft>): void {
    setDraft((current) => ({ ...current, ...next }));
  }

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const validation = validateServiceDraft(draft);
    setErrors(validation.ok ? {} : validation.errors);

    if (validation.ok) {
      void onValid(validation.value);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="panel stack">
      <h2>{title}</h2>

      <div className="field">
        <label htmlFor={`${id}-name`} className="label">
          Name
        </label>
        <input
          id={`${id}-name`}
          type="text"
          className="input"
          maxLength={120}
          value={draft.name}
          disabled={isSaving}
          aria-invalid={errors.name !== undefined}
          aria-describedby={`${id}-name-error`}
          onChange={(event) => change({ name: event.target.value })}
        />
        <FieldError id={`${id}-name-error`} message={errors.name} />
      </div>

      <div className="field-pair">
        <div className="field">
          <label htmlFor={`${id}-duration`} className="label">
            Minutes in the calendar
          </label>
          <input
            id={`${id}-duration`}
            type="number"
            inputMode="numeric"
            className="input"
            min={5}
            max={480}
            step={5}
            value={draft.durationMinutes}
            disabled={isSaving}
            aria-invalid={errors.durationMinutes !== undefined}
            aria-describedby={`${id}-duration-error`}
            onChange={(event) => change({ durationMinutes: event.target.value })}
          />
          <FieldError id={`${id}-duration-error`} message={errors.durationMinutes} />
        </div>

        <div className="field">
          <label htmlFor={`${id}-price`} className="label">
            Price in {currency}
          </label>
          <input
            id={`${id}-price`}
            type="text"
            inputMode="decimal"
            className="input"
            placeholder="45"
            value={draft.price}
            disabled={isSaving}
            aria-invalid={errors.price !== undefined}
            aria-describedby={`${id}-price-help ${id}-price-error`}
            onChange={(event) => change({ price: event.target.value })}
          />
          <FieldError id={`${id}-price-error`} message={errors.price} />
          <p id={`${id}-price-help`} className="help">
            Leave it empty and customers who ask are passed to you.
          </p>
        </div>
      </div>

      <div className="field">
        <label htmlFor={`${id}-description`} className="label">
          What it includes, if it helps
        </label>
        <textarea
          id={`${id}-description`}
          className="textarea"
          rows={3}
          maxLength={500}
          value={draft.description}
          disabled={isSaving}
          aria-invalid={errors.description !== undefined}
          aria-describedby={`${id}-description-error`}
          onChange={(event) => change({ description: event.target.value })}
        />
        <FieldError id={`${id}-description-error`} message={errors.description} />
      </div>

      <div className="row">
        <button type="submit" className="button" disabled={isSaving}>
          {isSaving ? 'Saving' : 'Save service'}
        </button>
        <button
          type="button"
          className="button button-quiet"
          onClick={onCancel}
          disabled={isSaving}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function FieldError({
  id,
  message,
}: {
  readonly id: string;
  readonly message: string | undefined;
}) {
  return message === undefined ? null : (
    <p id={id} className="field-error">
      {message}
    </p>
  );
}
