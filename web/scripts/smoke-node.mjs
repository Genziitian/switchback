// Same engine, same seed, in Node: proves WASM hydration without a browser.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import init, { RelateDb } from '@relate/relate-wasm';
import { parseEnvelope } from '@relate/relate-wasm/envelope.js';
const require = createRequire(import.meta.url);
await init({ module_or_path: fs.readFileSync(require.resolve('@relate/relate-wasm/relate_bg.wasm')) });
const db = new RelateDb();
const errs = db.executeScript(fs.readFileSync(new URL('../public/seed.cypher', import.meta.url), 'utf8'), null)
  .map((e) => JSON.parse(e).error).filter(Boolean);
if (errs.length) throw new Error(errs.join('\n'));
const Q = "MATCH (a:Entity {id:$id})-[r:OWNED_BY]->(p:Entity) WHERE r.status = 'completed' AND r.valid_from <= date($d) AND (r.valid_to IS NULL OR date($d) < r.valid_to) RETURN p.id AS owner";
for (const d of ['2019-03-18', '2019-03-19']) {
  const env = parseEnvelope(db.execute(Q, JSON.stringify({ id: 'ent_fox_news', d }), { readOnly: true }));
  if (env.error) throw new Error(env.error);
  console.log(d, JSON.stringify(env.rows), `${env.execute_ms}ms`);
}
