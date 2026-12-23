/** The one list: the forms show it and the API accepts it. */
export const BUSINESS_TYPE_VALUES = [
  'dental',
  'medical',
  'beauty',
  'fitness',
  'professional',
  'other',
] as const;

export type BusinessTypeValue = (typeof BUSINESS_TYPE_VALUES)[number];

export interface BusinessType {
  readonly value: BusinessTypeValue;
  readonly label: string;
}

const LABELS: Readonly<Record<BusinessTypeValue, string>> = {
  dental: 'Dental practice',
  medical: 'Medical or physiotherapy practice',
  beauty: 'Hair, beauty or spa',
  fitness: 'Gym, studio or personal training',
  professional: 'Law, accounting or consulting',
  other: 'Something else',
};

export const BUSINESS_TYPES: readonly BusinessType[] = BUSINESS_TYPE_VALUES.map((value) => ({
  value,
  label: LABELS[value],
}));

export function isBusinessType(value: unknown): value is BusinessTypeValue {
  return BUSINESS_TYPE_VALUES.some((known) => known === value);
}
