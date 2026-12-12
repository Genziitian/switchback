// Follow a deal: a group that was bought or split stops filing. From its last Exhibit 21, Relate follows every
// company to the next group that lists it, and every hand-checked outlet to the owner at the top of its chain.
import { useEffect, useMemo, useState } from 'react';
import { engine } from '../db';
import { Q } from '../lib/queries';
import { addDays, fmtDate } from '../lib/state';
import { DataNote, T, Words } from './Words';

type Deal = { group_id: string; group_name: string; last_list: string; tx_id: string; tx_name: string; effective_date: string; summary: string };
type Move = { id: string; name: string; from_period: string; from_accession: string; from_url: string;
  to_id: string | null; to_name: string | null; to_period: string | null; to_accession: string | null; to_url: string | null };
type Outlet = { id: string; name: string; to_id: string; to_name: string; hops: number };

const COLORS = ['#15803d', '#2563eb', '#b45309', '#7c3aed'];
const NOWHERE = '—';
const short = (n: string) => n.replace(/,? Inc\.?$/, '').replace(/^The /, '').replace('Twenty-First', '21st');

/** One ribbon per destination, as thick as the number of companies that went there. */
function Flow({ from, total, to }: { from: string; total: number; to: { name: string; n: number; color: string; none: boolean }[] }) {
  const W = 900, GAP = 26, MIN = 34, H0 = 220;
  const h = to.map((t) => Math.max(MIN, (t.n / total) * H0));
  const H = h.reduce((a, b) => a + b, 0) + GAP * (to.length - 1);
  const src = to.map((t) => (t.n / total) * Math.min(H, H0));
  const top = (H - src.reduce((a, b) => a + b, 0)) / 2;
  let sy = top, dy = 0;
  return (
    <svg className="dealflow" viewBox={`0 0 ${W} ${H + 4}`} role="img"
      aria-label={`${total} companies on ${from}'s last list: ${to.map((t) => `${t.n} ${t.none ? 'not listed by another group' : `to ${t.name}`}`).join(', ')}`}>
      {to.map((t, i) => {
        const a = sy, b = sy + src[i], c = dy, d = dy + h[i];
        sy = b; dy = d + GAP;
        return <g key={t.name}>
          <path d={`M230 ${a} C400 ${a} 420 ${c} 590 ${c} L590 ${d} C420 ${d} 400 ${b} 230 ${b} Z`} fill={t.color} fillOpacity={t.none ? 0.12 : 0.2} />
          <rect x="590" y={c} width="7" height={d - c} fill={t.color} rx="2" />
          <text x="610" y={(c + d) / 2 - 2} className="dfn">{t.n}<tspan className="dfname" dx="8">{t.none ? 'not listed again' : short(t.name)}</tspan></text>
          <text x="610" y={(c + d) / 2 + 15} className="dfsub">{t.none ? 'no imported list names them' : 'listed in its Exhibit 21'}</text>
        </g>;
      })}
      <rect x="223" y={top} width="7" height={sy - top} fill="#18181b" rx="2" />
      <text x="208" y={H / 2 - 2} textAnchor="end" className="dfn">{total}</text>
      <text x="208" y={H / 2 + 16} textAnchor="end" className="dfname">{short(from)}</text>
      <text x="208" y={H / 2 + 33} textAnchor="end" className="dfsub">companies on its last list</text>
    </svg>
  );
}

export default function Deals({ ready }: { ready: boolean }) {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [gid, setGid] = useState(new URLSearchParams(location.hash.split('?')[1] ?? '').get('g') ?? 'ent_21cf');
  const [moves, setMoves] = useState<Move[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [ms, setMs] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => { if (ready) engine.run(Q.deal_groups).then((r) => setDeals(r.rows as Deal[])).catch((e) => setError(String(e))); }, [ready]);

  const groups = useMemo(() => [...new Map(deals.map((d) => [d.group_id, d.group_name])).entries()], [deals]);
  const chosen = deals.filter((d) => d.group_id === gid);
  const first = chosen[0]?.effective_date, last = chosen[chosen.length - 1]?.effective_date;

  useEffect(() => {
    if (!ready || !first || !last) return;
    let live = true;
    (async () => {
      const t0 = performance.now();
      const m = await engine.run(Q.deal_moves, { gid });
      const o = await engine.run(Q.deal_outlets, { gid, before: addDays(first, -1), after: last });
      if (!live) return;
      setMoves(m.rows as Move[]); setOutlets(o.rows as Outlet[]); setMs(performance.now() - t0);
    })().catch((e) => { if (live) setError(String(e)); });
    return () => { live = false; };
  }, [ready, gid, first, last]);

  const pick = (id: string) => { setGid(id); history.replaceState(null, '', `#/deals?g=${id}`); };
  const dests = useMemo(() => {
    const m = new Map<string, { id: string | null; name: string; moves: Move[]; outlets: Outlet[] }>();
    const at = (id: string | null, name: string) => {
      const k = id ?? NOWHERE;
      if (!m.has(k)) m.set(k, { id, name, moves: [], outlets: [] });
      return m.get(k)!;
    };
    for (const o of outlets) at(o.to_id, o.to_name).outlets.push(o);
    for (const x of moves) at(x.to_id, x.to_name ?? NOWHERE).moves.push(x);
    return [...m.values()].sort((a, b) => Number(!a.id) - Number(!b.id) || b.moves.length - a.moves.length || a.name.localeCompare(b.name))
      .map((d, i) => ({ ...d, color: d.id ? COLORS[i % COLORS.length] : '#71717a' }));
  }, [moves, outlets]);
  const from = chosen[0]?.group_name ?? '';

  return <div className="filings deals">
    <h1>Follow a deal: where did every company go?</h1>
    <p className="lede">Pick a group that was bought or split up. Starting from its last subsidiary list, see which group listed each company next, and who owns its best-known outlets.</p>
    <DataNote />
    <Words terms={[T.exhibit21, T.listed, T.verified, T.hop]} />
    <p className="filingkicker mono">two layers, one graph · last list → next list, and outlet → owner at the top of its chain{ms != null ? ` · ${ms.toFixed(0)} ms in this tab` : ''}</p>
    {error && <p role="alert">{error}</p>}
    <div className="hits" role="group" aria-label="Group that was bought or split">{groups.map(([id, name]) =>
      <button key={id} className={id === gid ? 'on' : ''} aria-pressed={id === gid} onClick={() => pick(id)}>{short(name)}</button>)}</div>

    {chosen.length > 0 && <ol className="dealsteps">{chosen.map((d) =>
      <li key={d.tx_id}><b className="mono">{fmtDate(d.effective_date)}</b> <strong>{d.tx_name}.</strong> {d.summary}</li>)}</ol>}

    {moves.length > 0 && <>
      <Flow from={from} total={moves.length} to={dests.filter((d) => d.moves.length).map((d) => ({ name: d.name, n: d.moves.length, color: d.color, none: !d.id }))} />
      <div className="dealcols">{dests.map((d) => <section key={d.id ?? NOWHERE} style={{ borderTopColor: d.color }}>
        <h2>{d.id ? short(d.name) : 'Not listed again'}</h2>
        {d.outlets.length > 0 && <><h3>Outlets <span className="tier ok">VERIFIED</span></h3>
          <ul>{d.outlets.map((o) => <li key={o.id}><a href={`#/walk?${new URLSearchParams({ start: o.id, q: 'ultimate_owner', d: last })}`}>{o.name}</a> <span className="muted small">{o.hops} hop{o.hops === 1 ? '' : 's'}</span></li>)}</ul></>}
        {d.moves.length > 0 && <><h3>{d.moves.length} companies {d.id && <span className="tier">LISTED</span>}</h3>
          {d.id ? <p className="muted small">From the <a href={d.moves[0].from_url}>{d.moves[0].from_period.slice(0, 4)} list ↗</a> to the <a href={d.moves[0].to_url!}>{d.moves[0].to_period!.slice(0, 4)} list ↗</a></p>
            : <p className="muted small">No list we imported names them after the deal. That can mean renamed, spelled differently, merged, sold, or left off a list of significant subsidiaries.</p>}
          <ul className="scroll" tabIndex={0} aria-label={`Companies: ${d.id ? d.name : 'not listed again'}`}>{d.moves.map((x) => <li key={x.id}><a href={`#/filings?${new URLSearchParams({ q: x.name, c: x.id })}`}>{x.name}</a></li>)}</ul></>}
      </section>)}</div>
      <p className="tiernote"><span className="tier ok">VERIFIED</span> the owner on {fmtDate(last)}, from hand-checked SEC passages. <span className="tier">LISTED</span> the same legal name on another group's later Exhibit 21. The lists we hold after the deal start in {moves.find((m) => m.to_period)?.to_period?.slice(0, 4)}, so they show where a company ended up, not the day it moved.</p>
      <details className="dealcypher"><summary>The Cypher Relate ran</summary><pre className="cypher">{Q.deal_moves}{'\n\n// outlets\n'}{Q.deal_outlets}</pre></details>
    </>}
    {!moves.length && !error && <p className="muted">{ready ? 'Following the deal…' : 'Starting Relate…'}</p>}
  </div>;
}
