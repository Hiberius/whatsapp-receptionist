import { describe, expect, it } from 'vitest';

import { inBatches, readAll } from '@/lib/supabase/read-all';

function table(size: number) {
  const requests: Array<[number, number]> = [];

  return {
    requests,
    async read(from: number, to: number) {
      requests.push([from, to]);
      const data = Array.from({ length: size }, (_, id) => ({ id })).slice(from, to + 1);

      return { data, error: null };
    },
  };
}

describe('readAll', () => {
  it('keeps reading past the 1,000 rows Supabase returns at once', async () => {
    const { read, requests } = table(2_500);
    const rows = await readAll<{ id: number }>(read, () => new Error('unused'));

    expect(rows).toHaveLength(2_500);
    expect(rows.at(-1)).toEqual({ id: 2_499 });
    expect(requests).toEqual([
      [0, 999],
      [1_000, 1_999],
      [2_000, 2_999],
    ]);
  });

  it('stops at the first error instead of returning half of the rows', async () => {
    await expect(
      readAll(
        async (from) =>
          from === 0
            ? { data: new Array(1_000).fill({}), error: null }
            : { data: null, error: 'timeout' },
        (cause) => new Error(`read failed: ${String(cause)}`),
      ),
    ).rejects.toThrow('read failed: timeout');
  });
});

describe('inBatches', () => {
  it('splits a list and leaves nothing out', () => {
    expect(inBatches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(inBatches([], 2)).toEqual([]);
  });
});
