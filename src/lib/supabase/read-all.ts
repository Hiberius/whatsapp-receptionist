/** Supabase answers with at most 1,000 rows, and says nothing about the rest. */
export const SUPABASE_PAGE_SIZE = 1_000;

type Page = PromiseLike<{ data: unknown[] | null; error: unknown }>;

/**
 * Reads every page of a query. The query must have a fixed order, or a row can
 * appear on two pages and another on none.
 */
export async function readAll<Row>(
  readPage: (from: number, to: number) => Page,
  toError: (cause: unknown) => Error,
): Promise<Row[]> {
  const rows: Row[] = [];

  for (;;) {
    const { data, error } = await readPage(rows.length, rows.length + SUPABASE_PAGE_SIZE - 1);

    if (error) {
      throw toError(error);
    }

    const page = (data ?? []) as Row[];
    rows.push(...page);

    if (page.length < SUPABASE_PAGE_SIZE) {
      return rows;
    }
  }
}

export function inBatches<Item>(items: readonly Item[], size: number): Item[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}
