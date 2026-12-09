/// <reference lib="webworker" />
// The Relate engine runs here, off the page thread. It hydrates :memory: from the committed seed.cypher.
import init, { RelateDb } from '@relate/relate-wasm';
import { parseEnvelope } from '@relate/relate-wasm/envelope.js';
import wasmUrl from '@relate/relate-wasm/relate_bg.wasm?url';
declare const __RELATE_VERSION__: string;

let db: RelateDb | null = null;
const TIMEOUT_MS = 2000;
const plain = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? x.toString() : x)));

self.onmessage = async (e: MessageEvent) => {
  const { id, kind, stmt, params, script } = e.data;
  try {
    if (kind === 'init') {
      await init({ module_or_path: wasmUrl });
      db = new RelateDb();
      const t0 = performance.now();
      const envs = db.executeScript(script, null).map((s) => JSON.parse(s));
      const errors = envs.map((x) => x.error).filter(Boolean);
      if (errors.length) throw new Error(`seed failed: ${errors[0]}`);
      db.setStatementTimeout(TIMEOUT_MS);
      postMessage({ id, ok: true, hydrateMs: performance.now() - t0, statements: envs.length, version: __RELATE_VERSION__ });
    } else if (kind === 'run') {
      if (!db) throw new Error('not initialised');
      const env = parseEnvelope(db.execute(stmt, JSON.stringify(params ?? {}), { readOnly: true }));
      if (env.error) throw new Error(env.error);
      postMessage({ id, ok: true, env: plain(env) });
    } else if (kind === 'classify') {
      if (!db) throw new Error('not initialised');
      postMessage({ id, ok: true, env: JSON.parse(db.classify(stmt, JSON.stringify(params ?? {}))) });
    }
  } catch (err) {
    postMessage({ id, ok: false, error: String(err) });
  }
};
