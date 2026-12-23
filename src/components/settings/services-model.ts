import { z } from 'zod';

import { apiFetch } from '@/lib/api-client';

import { runRequest, type ApiResult } from './settings-api';

export const SERVICES_ENDPOINT = '/api/settings/services';

/** What the browser needs of `TenantServiceSettings`. */
export const ServiceSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  durationMinutes: z.number().int(),
  priceCents: z.number().int().nullable(),
  active: z.boolean(),
});

export type ServiceView = z.output<typeof ServiceSchema>;

/** The fields as typed: all strings, nothing converted. */
export interface ServiceDraft {
  readonly name: string;
  readonly description: string;
  readonly durationMinutes: string;
  /** As people write it: `35`, `35.50`, `35,50`. */
  readonly price: string;
  readonly active: boolean;
}

/** Ready for the API. Prices are whole cents. */
export interface NormalizedService {
  readonly name: string;
  readonly description: string | null;
  readonly durationMinutes: number;
  readonly priceCents: number | null;
  readonly active: boolean;
}

export type ServiceField = 'name' | 'description' | 'durationMinutes' | 'price';

export type ServiceFieldErrors = Partial<Record<ServiceField, string>>;

export type ServiceValidation =
  | { readonly ok: true; readonly value: NormalizedService }
  | { readonly ok: false; readonly errors: ServiceFieldErrors };

export const EMPTY_SERVICE_DRAFT: ServiceDraft = {
  name: '',
  description: '',
  durationMinutes: '30',
  price: '',
  active: true,
};

const MAX_NAME_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 500;
const MIN_DURATION_MINUTES = 5;
const MAX_DURATION_MINUTES = 480;
/** The same ceiling as the route: 10,000.00 in any currency. */
const MAX_PRICE_CENTS = 1_000_000;

/** Up to two decimals, after a dot or a comma. */
const PRICE_PATTERN = /^(\d{1,7})(?:[.,](\d{1,2}))?$/;

export function toServiceDraft(service: ServiceView): ServiceDraft {
  return {
    name: service.name,
    description: service.description ?? '',
    durationMinutes: String(service.durationMinutes),
    price: centsToPriceInput(service.priceCents),
    active: service.active,
  };
}

export function validateServiceDraft(draft: ServiceDraft): ServiceValidation {
  const name = draft.name.trim();
  const description = draft.description.trim();
  const duration = parseDurationMinutes(draft.durationMinutes);
  const price = parsePriceToCents(draft.price);

  const errors: ServiceFieldErrors = {
    ...(name.length === 0 ? { name: 'Give the service a name.' } : {}),
    ...(name.length > MAX_NAME_LENGTH
      ? { name: `Keep the name under ${MAX_NAME_LENGTH} characters.` }
      : {}),
    ...(description.length > MAX_DESCRIPTION_LENGTH
      ? { description: `Keep the description under ${MAX_DESCRIPTION_LENGTH} characters.` }
      : {}),
    ...(duration === null
      ? {
          durationMinutes: `Use whole minutes, from ${MIN_DURATION_MINUTES} to ${MAX_DURATION_MINUTES}.`,
        }
      : {}),
    ...(price === 'invalid' ? { price: 'Write an amount like 45 or 45.50.' } : {}),
    ...(typeof price === 'number' && price > MAX_PRICE_CENTS
      ? { price: 'The highest price is 10,000.' }
      : {}),
  };

  if (Object.keys(errors).length > 0 || duration === null || price === 'invalid') {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      name,
      description: description.length === 0 ? null : description,
      durationMinutes: duration,
      priceCents: price,
      active: draft.active,
    },
  };
}

/**
 * Only what changed: the API refuses an empty change, and writes the list of
 * touched fields in the audit log.
 */
export function buildServicePatch(
  current: ServiceView,
  next: NormalizedService,
): Partial<NormalizedService> {
  return {
    ...(next.name !== current.name ? { name: next.name } : {}),
    ...(next.description !== current.description ? { description: next.description } : {}),
    ...(next.durationMinutes !== current.durationMinutes
      ? { durationMinutes: next.durationMinutes }
      : {}),
    ...(next.priceCents !== current.priceCents ? { priceCents: next.priceCents } : {}),
    ...(next.active !== current.active ? { active: next.active } : {}),
  };
}

export async function createService(input: {
  readonly service: NormalizedService;
}): Promise<ApiResult<ServiceView>> {
  return runRequest(() =>
    apiFetch(SERVICES_ENDPOINT, {
      schema: ServiceSchema,
      method: 'POST',
      body: input.service,
    }),
  );
}

export async function updateService(input: {
  readonly serviceId: string;
  readonly patch: Partial<NormalizedService>;
}): Promise<ApiResult<ServiceView>> {
  return runRequest(() =>
    apiFetch(serviceUrl(input.serviceId), {
      schema: ServiceSchema,
      method: 'PATCH',
      body: input.patch,
    }),
  );
}

/**
 * DELETE does not delete: the service stops being offered, and the appointments
 * already taken keep pointing to it.
 */
export async function archiveService(input: {
  readonly serviceId: string;
}): Promise<ApiResult<ServiceView>> {
  return runRequest(() =>
    apiFetch(serviceUrl(input.serviceId), {
      schema: ServiceSchema,
      method: 'DELETE',
    }),
  );
}

function serviceUrl(serviceId: string): string {
  return `${SERVICES_ENDPOINT}/${encodeURIComponent(serviceId)}`;
}

/**
 * From what was typed to whole cents, without floating point: `1.15 * 100` is
 * 114.99999999999999.
 */
export function parsePriceToCents(value: string): number | null | 'invalid' {
  const normalized = value.trim();

  if (normalized.length === 0) {
    return null;
  }

  const match = PRICE_PATTERN.exec(normalized);

  if (match === null) {
    return 'invalid';
  }

  const [, units = '0', decimals = ''] = match;

  return Number(units) * 100 + Number(decimals.padEnd(2, '0'));
}

export function parseDurationMinutes(value: string): number | null {
  const normalized = value.trim();

  if (!/^\d{1,4}$/.test(normalized)) {
    return null;
  }

  const minutes = Number(normalized);

  if (minutes < MIN_DURATION_MINUTES || minutes > MAX_DURATION_MINUTES) {
    return null;
  }

  return minutes;
}

/** From cents to the price field. Empty when there is no price. */
export function centsToPriceInput(cents: number | null): string {
  if (cents === null) {
    return '';
  }

  const decimals = cents % 100;

  return decimals === 0
    ? String(cents / 100)
    : `${Math.trunc(cents / 100)}.${String(decimals).padStart(2, '0')}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.trunc(minutes / 60);
  const rest = minutes % 60;

  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
