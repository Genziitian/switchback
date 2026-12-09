// The Relate engine seen by the walker. In the page it is a module worker (db.ts); in Node tests, a direct RelateDb.
export type Row = Record<string, any>;
export type RunResult = { rows: Row[]; executeMs: number | null };
export interface Engine {
  run(stmt: string, params?: Record<string, unknown>): Promise<RunResult>;
  classify(stmt: string, params?: Record<string, unknown>): Promise<string | null>;
}

/** Normalise envelope values: dates already arrive as ISO strings; bigints become numbers/strings. */
export function normRow(row: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) out[k] = typeof v === 'bigint' ? Number(v) : v;
  return out;
}
