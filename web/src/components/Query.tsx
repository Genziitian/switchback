// A live Cypher console over the same in-browser Relate store. Relate's own classify() runs first;
// anything that is not read-only is refused before it reaches the engine.
import { useEffect, useRef, useState } from 'react';
import { engine, named } from '../db';
import { DataNote } from './Words';

const EXAMPLES: [string, string][] = [
 [
  "What is in the graph",
  "MATCH (n) RETURN labels(n)[0] AS label, count(*) AS nodes ORDER BY nodes DESC"
 ],
 [
  "Who owned CNN on 1 June 2020",
  "MATCH p = (:Entity {id: 'ent_cnn'})-[:OWNED_BY*1..6]->(top:Entity)\nWHERE all(r IN relationships(p) WHERE r.status = 'completed'\n  AND r.valid_from <= date('2020-06-01') AND (r.valid_to IS NULL OR date('2020-06-01') < r.valid_to))\n  AND NOT EXISTS { MATCH (top)-[r2:OWNED_BY]->() WHERE r2.status = 'completed' AND r2.valid_from <= date('2020-06-01') AND (r2.valid_to IS NULL OR date('2020-06-01') < r2.valid_to) }\nRETURN [n IN nodes(p) | n.name] AS chain, [r IN relationships(p) | r.evidence_id] AS evidence"
 ],
 [
  "Every ownership link, with its filing",
  "MATCH (a:Entity)-[r:OWNED_BY]->(b:Entity)\nMATCH (v:Evidence {id: r.evidence_id})\nRETURN a.name AS company, b.name AS owner, r.valid_from AS from, r.valid_to AS to, r.status AS status, v.accession AS accession\nORDER BY from"
 ],
 [
  "Companies listed by more than one group",
  "MATCH (n:ListedName)-[:LISTED_IN]->(:Disclosure)-[:FILED_BY]->(g:Group)\nWITH n, collect(DISTINCT g.name) AS groups\nWHERE size(groups) > 1\nRETURN n.name AS company, groups ORDER BY size(groups) DESC, company LIMIT 25"
 ],
 [
  "Lists per media group",
  "MATCH (d:Disclosure)-[:FILED_BY]->(g:Group)\nRETURN g.name AS group, count(d) AS lists, min(d.period) AS first, max(d.period) AS last ORDER BY lists DESC"
 ],
 [
  "Deals and the companies in them",
  "MATCH (e:Entity)-[r:PARTICIPATED_IN]->(t:Transaction)\nRETURN t.name AS deal, t.effective_date AS closed, collect(e.name + ' (' + r.role + ')') AS parties ORDER BY closed"
 ]
];

const cell = (v: unknown): string => v == null ? 'null' : typeof v === 'object' ? JSON.stringify(v) : String(v);

export default function Query({ ready }: { ready: boolean }) {
  const initial = new URLSearchParams(location.hash.split('?')[1] ?? '').get('q');
  const [q, setQ] = useState(initial ?? EXAMPLES[1][1]);
  const [res, setRes] = useState<{ rows: Record<string, unknown>[]; ms: number | null; cls: string; n: number; at: string } | null>(null);
  const runs = useRef(0);
  const outRef = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (stmt = q) => {
    if (!ready || !stmt.trim()) return;
    setBusy(true); setErr(''); setRes(null);
    const n = ++runs.current, at = new Date().toLocaleTimeString();
    try {
      const cls = (await engine.classify(stmt)) ?? '?';
      if (cls === '?') { setErr(`Run ${n} at ${at}: ` + 'Relate could not parse this statement. Check the Cypher syntax (brackets, quotes, keywords) and run it again.'); return; }
      if (cls !== 'r') { setErr(`Run ${n} at ${at}: refused. Relate classifies this statement as "${cls}", not read-only ("r"). This console only runs read-only Cypher.`); return; }
      const out = await named('console', () => engine.run(stmt));
      setRes({ rows: out.rows, ms: out.executeMs, cls, n, at });
      requestAnimationFrame(() => outRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    } catch (e) { setErr(`Run ${n} at ${at}: Relate returned an error. ` + String((e as Error)?.message ?? e)); }
    finally { setBusy(false); }
  };
  useEffect(() => { run(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const cols = res?.rows.length ? Object.keys(res.rows[0]) : [];
  const shown = res?.rows.slice(0, 200) ?? [];
  return (
    <div className="filings query">
      <h1>Cypher console</h1>
      <p className="lede">Ask the graph anything in Cypher. Your query runs in Relate inside this tab, on the same graph the app uses. Relate's own <code>classify()</code> checks it first, and only read-only statements run.</p>
      <DataNote />
      <div className="hits examples" role="group" aria-label="Example queries">
        {EXAMPLES.map(([t, s]) => <button key={t} className={q === s ? 'on' : ''} onClick={() => { setQ(s); run(s); }}>{t}</button>)}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); run(); }}>
        <label className="qlabel" htmlFor="cypher">Cypher</label>
        <textarea id="cypher" className="cyphereditor mono" value={q} spellCheck={false} rows={7}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); run(); } }} />
        <div className="qbar">
          <button type="submit" className="runbtn" disabled={!ready || busy}>{!ready ? 'Starting Relate…' : busy ? 'Running…' : 'Run query'}</button>
          <button type="button" onClick={() => { setQ(''); setRes(null); setErr(''); document.getElementById('cypher')?.focus(); }}>Clear</button>
          <span className="muted small">⌘/Ctrl + Enter · first 200 rows shown</span>
          {res && <span className="mono small qmeta" role="status" key={res.n}><span className="qtype r">{res.cls}</span> run {res.n} at {res.at} · {res.rows.length} row{res.rows.length === 1 ? '' : 's'}{res.ms != null ? ` · ${res.ms.toFixed(2)} ms` : ''}</span>}
        </div>
      </form>
      {err && <p className="qerr" role="alert">{err}</p>}
      <div ref={outRef} />
      {res && (res.rows.length === 0 ? <p className="muted">Run {res.n}: the query ran and returned no rows.</p> :
        <div className="qtable" key={res.n}><table>
          <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{shown.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c} className="mono">{cell(r[c])}</td>)}</tr>)}</tbody>
        </table></div>)}
      <p className="muted small">Labels: <code>Entity</code>, <code>Evidence</code>, <code>Transaction</code>, <code>ListedName</code>, <code>Disclosure</code>, <code>Group</code>. Relationships: <code>OWNED_BY</code> (with <code>valid_from</code>, <code>valid_to</code>, <code>status</code>, <code>evidence_id</code>), <code>LISTED_IN</code>, <code>FILED_BY</code>, <code>SAME_AS</code>, <code>PARTICIPATED_IN</code>. Every named query the app uses is in <a href="https://github.com/Genziitian/switchback/blob/main/queries/walker.cypher" target="_blank" rel="noreferrer">queries/walker.cypher</a>.</p>
    </div>
  );
}
