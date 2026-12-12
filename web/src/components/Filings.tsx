// Company explorer over the Exhibit 21 layer: 58 SEC subsidiary lists from 20 media groups, all queried
// in this tab by Relate (WASM). A listing proves a group reported the company at that year end; it is a
// weaker tier than a hand-checked ownership hop, and the page says so.
import { useEffect, useMemo, useState } from 'react';
import { engine } from '../db';
import { fulltextTerm, Q } from '../lib/queries';
import { BRANDS, companyKey } from '../lib/claim';
import { DataNote, T, Words } from './Words';

/** Verified walks end here; later years are answered from the lists above (LISTED). */
const VERIFIED_END = '2024-12-31';

type Hit = { id: string; name: string; score: number };
type Listing = { name: string; group_id: string; group_name: string; entity_id: string | null; period: string;
  filing_date: string; accession: string; url: string; country: string };
type Span = { group: string; first: string; last: string };
type Moved = { id: string; name: string; spans: Span[] };
type Year = { group_id: string; group_name: string; ticker: string; period: string; accession: string; url: string; listed: number };
type Report = { reporting_group: string; filing_date: string; url: string; excerpt: string };

const params = () => new URLSearchParams(location.hash.split('?')[1] ?? '');
const setParam = (k: string, v: string) => {
  const p = params(); p.set(k, v); history.replaceState(null, '', `#/filings?${p}`);
};

// Consecutive listings by the same group collapse into one span: "Time Warner Inc. · 2015–2017".
function spans(rows: Listing[]) {
  const out: { group: string; entity: string | null; from: string; to: string; filings: Listing[] }[] = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    if (last && last.group === r.group_name) { last.to = r.period; last.filings.push(r); }
    else out.push({ group: r.group_name, entity: r.entity_id, from: r.period, to: r.period, filings: [r] });
  }
  return out;
}

export default function Filings({ ready }: { ready: boolean }) {
  const [term, setTerm] = useState(params().get('q') ?? 'Cable News Network, Inc.');
  const [hits, setHits] = useState<Hit[]>([]);
  const [picked, setPicked] = useState<string | null>(params().get('c'));
  const [history, setHistory] = useState<Listing[]>([]);
  const [moved, setMoved] = useState<Moved[]>([]);
  const [movedFilter, setMovedFilter] = useState('');
  const [years, setYears] = useState<Year[]>([]);
  const [gid, setGid] = useState('ent_wbd');
  const [diff, setDiff] = useState<{ change: string; name: string }[]>([]);
  const [latest, setLatest] = useState<Report | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ready) return;
    Promise.all([engine.run(Q.changed_hands), engine.run(Q.group_years), engine.run(Q.latest_report, { id: 'ent_cnn' })])
      .then(([m, y, l]) => { setMoved(m.rows as Moved[]); setYears(y.rows as Year[]); setLatest((l.rows[0] as Report) ?? null); })
      .catch((e) => setError(String(e)));
  }, [ready]);

  useEffect(() => {
    if (!ready || term.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => {
      const legal = BRANDS[companyKey(term)]?.at(-1);
      engine.run(Q.company_find, { q: fulltextTerm(legal ?? term) }).then((r) => {
        const rows = r.rows as Hit[];
        if (legal) { const i = rows.findIndex((h) => h.id === companyKey(legal)); if (i > 0) rows.unshift(...rows.splice(i, 1)); }
        setHits(rows);
        if (!picked && rows[0]) setPicked(rows.find((h) => h.name.toLowerCase() === (legal ?? term).toLowerCase())?.id ?? rows[0].id);
      }).catch((e) => setError(String(e)));
    }, 200);
    return () => clearTimeout(t);
  }, [ready, term]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!ready || !picked) return;
    setParam('c', picked);
    engine.run(Q.company_history, { id: picked }).then((r) => setHistory(r.rows as Listing[])).catch((e) => setError(String(e)));
  }, [ready, picked]);

  const groups = useMemo(() => {
    const m = new Map<string, { name: string; periods: Year[] }>();
    for (const y of years) {
      const g = m.get(y.group_id) ?? { name: y.group_name, periods: [] };
      g.periods.push(y); m.set(y.group_id, g);
    }
    return m;
  }, [years]);
  const periods = groups.get(gid)?.periods ?? [];
  const [from, to] = [periods[periods.length - 2]?.period, periods[periods.length - 1]?.period];

  useEffect(() => {
    if (!ready || !from || !to) { setDiff([]); return; }
    engine.run(Q.group_diff, { gid, from, to }).then((r) => setDiff(r.rows as { change: string; name: string }[]))
      .catch((e) => setError(String(e)));
  }, [ready, gid, from, to]);

  const totals = useMemo(() => ({
    filings: years.length, groups: groups.size, listed: years.reduce((a, y) => a + y.listed, 0),
  }), [years, groups]);
  const shownMoved = moved.filter((m) => m.name.toLowerCase().includes(movedFilter.toLowerCase())).slice(0, 40);
  const tracks = spans(history);

  return <div className="filings">
    <h1>Who listed this company, and when?</h1>
    <p className="lede">Search any of the 5,183 companies that 20 media groups listed as subsidiaries in their yearly SEC reports, and see which group listed it, year by year.</p>
    <DataNote />
    <Words terms={[T.exhibit21, T.listed, T.verified, T.accession]} />
    <p className="filingkicker mono">
      {totals.filings ? `${totals.filings} SEC Exhibit 21 filings · ${totals.groups} media groups · ${totals.listed.toLocaleString()} listings · ${moved.length.toLocaleString()} companies that changed groups · queried by Relate in this tab` : 'Loading SEC listings into Relate…'}
    </p>
    {error && <p role="alert">{error}</p>}

    <section className="company">
      <label className="companysearch">Search a legal company name
        <input value={term} placeholder="Cable News Network, FX Networks, Fox News Network…"
          onChange={(e) => { setTerm(e.target.value); setPicked(null); setParam('q', e.target.value); }} /></label>
      {hits.length > 1 && <div className="hits">{hits.slice(0, 8).map((h) =>
        <button key={h.id} className={h.id === picked ? 'on' : ''} onClick={() => setPicked(h.id)}>{h.name}</button>)}</div>}
      {tracks.length > 0 && <div className="track">
        <h2>{history[0].name}</h2>
        <ol>{tracks.map((s, i) => <li key={i}>
          <div className="trackgroup"><strong>{s.group}</strong> <span className="mono">{s.from.slice(0, 4)}{s.to !== s.from ? `–${s.to.slice(0, 4)}` : ''}</span></div>
          <div className="trackfilings">{s.filings.map((f) => <a key={f.accession} href={f.url} title={`accession ${f.accession}, filed ${f.filing_date}`}>10-K {f.period.slice(0, 4)} ↗</a>)}</div>
          {picked && <a className="walklink" href={`#/walk?${new URLSearchParams({ start: picked, q: 'ultimate_owner', d: s.to })}`}>Walk it on {s.to}: listed by {s.group}{s.entity && s.to <= VERIFIED_END ? ', then the verified graph above it' : ''} →</a>}
        </li>)}</ol>
        <p className="tiernote"><span className="tier">LISTED</span> Each step is the group's own sworn subsidiary list at that year end. It shows membership in the group, not the chain of parents in between, so it is a weaker tier than a <span className="tier ok">VERIFIED</span> walk.</p>
      </div>}
    </section>

    {latest && <section className="filingnote"><h2>Who owns CNN today?</h2>
      <p><strong>{latest.reporting_group}</strong>, per its filing of {latest.filing_date}: “{latest.excerpt}” <a href={latest.url}>SEC ↗</a></p>
      <p className="tiernote"><span className="tier">LATEST_DISCLOSURE</span> The newest reviewed filing, quoted; past the end of the verified walks.</p>
    </section>}

    <section>
      <h2>What changed in a year</h2>
      <div className="filingfilters"><label>Group
        <select value={gid} onChange={(e) => setGid(e.target.value)}>
          {[...groups].map(([id, g]) => <option key={id} value={id}>{g.name}</option>)}</select></label></div>
      {from && to ? <p>{groups.get(gid)?.name}, Exhibit 21 for {from.slice(0, 4)} against {to.slice(0, 4)}:{' '}
        <strong>{diff.filter((d) => d.change === 'joined').length} joined</strong>, <strong>{diff.filter((d) => d.change === 'left').length} left</strong>.</p>
        : <p>Only one year imported for this group.</p>}
      <div className="diffcols">{(['joined', 'left'] as const).map((c) => <div key={c}><h3>{c === 'joined' ? 'Newly listed' : 'No longer listed'}</h3>
        <ul>{diff.filter((d) => d.change === c).slice(0, 25).map((d) => <li key={d.name}>
          <button className="linkbtn" onClick={() => { setTerm(d.name); setPicked(null); }}>{d.name}</button></li>)}</ul></div>)}</div>
    </section>

    <section>
      <h2>Companies that changed groups ({moved.length.toLocaleString()})</h2>
      <p>The same legal name in two groups' filings: Time Warner to Warner Bros. Discovery, 21st Century Fox to Disney or Fox Corporation, Paramount Global to Paramount Skydance.</p>
      <div className="filingfilters"><label>Filter<input value={movedFilter} placeholder="HBO, Fox, CNN…" onChange={(e) => setMovedFilter(e.target.value)} /></label></div>
      <table><thead><tr><th>Legal name</th><th>Listed by</th></tr></thead><tbody>
        {shownMoved.map((m) => <tr key={m.id}><td><button className="linkbtn" onClick={() => { setTerm(m.name); setPicked(m.id); scrollTo(0, 0); }}>{m.name}</button></td>
          <td>{m.spans.map((s) => `${s.group} (${s.first.slice(0, 4)}${s.last !== s.first ? '–' + s.last.slice(0, 4) : ''})`).join(' → ')}</td></tr>)}
      </tbody></table>
    </section>
  </div>;
}
