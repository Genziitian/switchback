import { useEffect, useState } from 'react';
import * as db from './db';

const Q =
  "MATCH (a:Entity {id:$id})-[r:OWNED_BY]->(p:Entity) WHERE r.status = 'completed' " +
  'AND r.valid_from <= date($d) AND (r.valid_to IS NULL OR date($d) < r.valid_to) RETURN p.id AS owner, r.edge_id AS edge_id';

// Phase 1 smoke page: proves the WASM engine loads in a worker, hydrates the seed and answers a parameterised query.
export default function App() {
  const [status, setStatus] = useState('loading Relate…');
  const [lines, setLines] = useState<string[]>([]);
  useEffect(() => {
    (async () => {
      try {
        const { hydrateMs } = await db.init();
        const out: string[] = [`hydrated :memory: from seed.cypher in ${hydrateMs.toFixed(1)} ms`];
        for (const d of ['2019-03-18', '2019-03-19']) {
          const env = await db.run(Q, { id: 'ent_fox_news', d });
          out.push(`${d} → ${JSON.stringify(env.rows)}  (execute_ms ${env.execute_ms?.toFixed(3)})`);
        }
        const c = await db.classify(Q, { id: 'x', d: '2020-01-01' });
        out.push(`classify → queryType "${c.queryType}"`);
        setLines(out);
        setStatus('OK');
        (window as any).__smoke = { ok: true, lines: out };
      } catch (e) {
        setStatus(`FAILED: ${e}`);
        (window as any).__smoke = { ok: false, error: String(e) };
      }
    })();
  }, []);
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 760, margin: '3rem auto', padding: '0 1rem' }}>
      <h1>Switchback · Relate WASM smoke test</h1>
      <p data-testid="status"><b>{status}</b></p>
      <pre style={{ background: '#f4f4f4', padding: '1rem', whiteSpace: 'pre-wrap' }}>{lines.join('\n')}</pre>
    </main>
  );
}
