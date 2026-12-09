// Test-only: the same WASM engine in Node, hydrated from the same seed.cypher. No worker, no browser.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import init, { RelateDb } from '@relate/relate-wasm';
import { parseEnvelope } from '@relate/relate-wasm/envelope.js';
import { type Engine, normRow } from './engine';

export async function nodeEngine(): Promise<Engine> {
  const require = createRequire(import.meta.url);
  await init({ module_or_path: fs.readFileSync(require.resolve('@relate/relate-wasm/relate_bg.wasm')) });
  const db = new RelateDb();
  const seed = fs.readFileSync(new URL('../../../data/seed.cypher', import.meta.url), 'utf8');
  const errs = db.executeScript(seed, null).map((e) => JSON.parse(e).error).filter(Boolean);
  if (errs.length) throw new Error(errs.join('\n'));
  return {
    async run(stmt, params = {}) {
      const env: any = parseEnvelope(db.execute(stmt, JSON.stringify(params), { readOnly: true }));
      if (env.error) throw new Error(env.error);
      return { rows: env.rows.map(normRow), executeMs: env.execute_ms ?? null };
    },
    async classify(stmt, params = {}) { return JSON.parse(db.classify(stmt, JSON.stringify(params))).queryType ?? null; },
  };
}
