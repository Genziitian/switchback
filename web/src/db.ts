// Promise wrapper over the Relate worker + a log of every statement run (shown in the Inspector).
import type { Engine, RunResult } from './lib/engine';
import { normRow } from './lib/engine';

export type LogEntry = { n: number; name: string; stmt: string; params: Record<string, unknown>; rows: number; executeMs: number | null; at: number };

const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
let next = 0;
const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
worker.onmessage = (e) => {
  const p = pending.get(e.data.id);
  if (!p) return;
  pending.delete(e.data.id);
  e.data.ok ? p.resolve(e.data) : p.reject(new Error(e.data.error));
};
worker.onerror = (e) => console.error('Relate worker error', e.message);
function call(msg: object): Promise<any> {
  const id = next++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, ...msg });
  });
}

export const log: LogEntry[] = [];
const listeners = new Set<() => void>();
export const onLog = (fn: () => void) => (listeners.add(fn), () => listeners.delete(fn));
let counter = 0;
let currentName = 'statement';
export const named = <T,>(name: string, f: () => Promise<T>) => { currentName = name; return f(); };

// Hydrate once: the landing page starts Relate, and the app reuses the same in-memory store.
let booting: Promise<{ hydrateMs: number; statements: number; version: string }> | null = null;
export function init(): Promise<{ hydrateMs: number; statements: number; version: string }> {
  booting ??= (async () => {
    const script = await (await fetch(`${import.meta.env.BASE_URL}seed.cypher`)).text();
    return call({ kind: 'init', script });
  })();
  return booting;
}

export const engine: Engine = {
  async run(stmt, params = {}): Promise<RunResult> {
    const { env } = await call({ kind: 'run', stmt, params });
    const res = { rows: env.rows.map(normRow), executeMs: env.execute_ms ?? null };
    log.unshift({ n: ++counter, name: currentName, stmt, params, rows: res.rows.length, executeMs: res.executeMs, at: Date.now() });
    if (log.length > 200) log.pop();
    listeners.forEach((f) => f());
    return res;
  },
  async classify(stmt, params = {}) {
    const { env } = await call({ kind: 'classify', stmt, params });
    return env.queryType ?? null;
  },
};
export const statementsRun = () => counter;
