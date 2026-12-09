// Promise wrapper over the Relate worker.
export type Envelope = { columns: string[]; rows: Record<string, unknown>[]; execute_ms?: number; elapsed_ms?: number; queryType?: string };

const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
let next = 0;
const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
worker.onmessage = (e) => {
  const p = pending.get(e.data.id);
  if (!p) return;
  pending.delete(e.data.id);
  e.data.ok ? p.resolve(e.data) : p.reject(new Error(e.data.error));
};
function call(msg: object): Promise<any> {
  const id = next++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, ...msg });
  });
}

export async function init(): Promise<{ hydrateMs: number }> {
  const script = await (await fetch(`${import.meta.env.BASE_URL}seed.cypher`)).text();
  return call({ kind: 'init', script });
}
export async function run(stmt: string, params: Record<string, unknown> = {}): Promise<Envelope> {
  return (await call({ kind: 'run', stmt, params })).env;
}
export async function classify(stmt: string, params: Record<string, unknown> = {}): Promise<Envelope> {
  return (await call({ kind: 'classify', stmt, params })).env;
}
