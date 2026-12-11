import { useEffect, useMemo, useState } from 'react';
import { engine } from '../db';
import { Q } from '../lib/queries';

type Filing = { name: string; country: string; id: string; period: string; url: string; accession: string; issuer: string };
type Report = { reporting_group: string; filing_date: string; url: string; excerpt: string };

export default function Filings({ ready }: { ready: boolean }) {
  const [rows, setRows] = useState<Filing[]>([]);
  const [latest, setLatest] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [term, setTerm] = useState('');
  const [period, setPeriod] = useState('');
  const [limit, setLimit] = useState(40);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    Promise.all([engine.run(Q.disclosures), engine.run(Q.latest_report, { id: 'ent_cnn' })])
      .then(([a, b]) => { if (active) { setRows(a.rows as Filing[]); setLatest(b.rows[0] as Report); } })
      .catch(e => { if (active) setError(String(e)); });
    return () => { active = false; };
  }, [ready]);
  const entries = useMemo(() => {
    const map = new Map<string, Filing[]>();
    for (const row of rows) {
      const prior = map.get(row.id);
      if (prior) prior.push(row); else map.set(row.id, [row]);
    }
    return [...map.values()];
  }, [rows]);
  const periods = [...new Set(rows.map(r => r.period))].sort();
  const search = term.trim().toLowerCase();
  const filtered = entries.filter(([row, ...rest]) =>
    (!period || (row.period === period && rest.length === 0)) &&
    (row.name + ' ' + row.country).toLowerCase().includes(search));
  return <main className="filings">
    <h1>Media ownership filings</h1>
    {error && <p role="alert">{error}</p>}
    {latest && <section className="filingnote"><h2>Who owns CNN?</h2>
      <p><strong>{latest.reporting_group}</strong> includes CNN in its post-merger portfolio. Latest reviewed filing · {latest.filing_date}.</p>
      <p>{latest.excerpt}</p><a href={latest.url}>Read the SEC quarterly filing ↗</a> · <a href="#/walk?s=cnn_2020&d=2020-06-01">Trace CNN in 2020</a>
    </section>}
    <h2>Subsidiaries listed by Warner Bros. Discovery</h2>
    <p>Compare Exhibit 21 across reporting years. Each row identifies a legal name and jurisdiction.
      A listing establishes group membership at the reporting date. A change can reflect a rename, reorganization or change in reporting.</p>
    <div className="filingfilters"><label>Search company or country
      <input value={term} placeholder="CNN, Cartoon Network, France…" onChange={e => { setTerm(e.target.value); setLimit(40); }} /></label>
      <label>Reporting period<select value={period} onChange={e => { setPeriod(e.target.value); setLimit(40); }}>
        <option value="">All listings</option>{periods.map(p => <option key={p} value={p}>Only in {p}</option>)}</select></label></div>
    <p aria-live="polite">{rows.length ? `${filtered.length.toLocaleString()} matching names and jurisdictions · ${rows.length.toLocaleString()} filing observations in Relate` : 'Loading SEC listings…'}</p>
    <table><thead><tr><th>Legal name</th><th>Jurisdiction</th><th>SEC exhibits</th></tr></thead><tbody>
      {filtered.slice(0, limit).map(group => <tr key={group[0].id}><td>{group[0].name}</td><td>{group[0].country}</td>
        <td>{group.map(r => <a key={r.accession} href={r.url} title={r.accession}>{r.period.slice(0, 4)} ↗ </a>)}</td></tr>)}
    </tbody></table>{filtered.length > limit && <button onClick={() => setLimit(n => n + 40)}>Show 40 more</button>}
  </main>;
}
