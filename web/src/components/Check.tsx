// Check a claim from a draft: company, claimed owner, date. Relate walks it; the verifier decides. No model.
import { useEffect, useState } from 'react';
import { engine } from '../db';
import { type ClaimResult, checkClaim } from '../lib/claim';
import { Q } from '../lib/queries';
import { fmtDate } from '../lib/state';
import type { Evidence } from '../lib/verify';
import { DataNote, T, Words } from './Words';

const EXAMPLES: [string, string, string, string][] = [
  ['CNN', 'Comcast', '2020-06-15', 'a wrong owner'],
  ['Fox News', 'Disney', '2019-03-20', 'the day Disney closed'],
  ['FX', 'Disney', '2019-03-20', 'same deal, same day'],
  ['Cable News Network, Inc.', 'Warner Bros. Discovery, Inc.', '2025-03-01', 'past 2024, from the lists'],
  ['NBCUniversal Media, LLC', 'Comcast Corporation', '2025-06-01', 'any listed company'],
];
const params = () => new URLSearchParams(location.hash.split('?')[1] ?? '');
const TAG: Record<ClaimResult['verdict'], string> = {
  VERIFIED: '✓ VERIFIED', LISTED: '≡ LISTED', CONTRADICTED: '✗ CONTRADICTED', NO_EVIDENCE: '⚠ NO EVIDENCE ON THIS DATE', CLARIFY: '? CLARIFY',
};

export default function Check({ ready }: { ready: boolean }) {
  const p = params();
  const [subject, setSubject] = useState(p.get('s') ?? EXAMPLES[0][0]);
  const [owner, setOwner] = useState(p.get('o') ?? EXAMPLES[0][1]);
  const [day, setDay] = useState(p.get('d') ?? EXAMPLES[0][2]);
  const [owners, setOwners] = useState<string[]>([]);
  const [res, setRes] = useState<ClaimResult | null>(null);
  const [evs, setEvs] = useState<(Evidence | null)[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (ready) engine.run(Q.owner_names).then((r) => setOwners(r.rows.map((x) => x.name).sort())); }, [ready]);
  const run = async (s = subject, o = owner, d = day) => {
    if (!ready) return;
    setBusy(true);
    history.replaceState(null, '', `#/check?${new URLSearchParams({ s, o, d })}`);
    const r = await checkClaim(engine, s, o, d);
    setRes(r);
    setEvs(r.walker ? await Promise.all(r.trail.map((h) => r.walker!.evidence(h.evidence_id))) : []);
    setBusy(false);
  };
  useEffect(() => { run(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const example = (e: typeof EXAMPLES[number]) => { setSubject(e[0]); setOwner(e[1]); setDay(e[2]); run(e[0], e[1], e[2]); };

  return (
    <div className="filings check">
      <h1>Check a claim before it publishes</h1>
      <p className="lede">Type what a draft says: a company, the owner it names and a date. Relate walks the real ownership chain on that date, and plain code, not an AI model, decides whether the claim holds.</p>
      <DataNote />
      <Words terms={[T.verified, T.listed, T.notOwner, T.accession]} />
      <form className="claimform" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <label>The draft says<input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="CNN, Fox News, or a legal name from an Exhibit 21" /></label>
        <label>was owned by<input value={owner} list="owners" onChange={(e) => setOwner(e.target.value)} placeholder="Comcast" /></label>
        <datalist id="owners">{owners.map((o) => <option key={o} value={o} />)}</datalist>
        <label>on<input type="date" value={day} min="2013-06-28" max="2027-12-31" onChange={(e) => setDay(e.target.value)} /></label>
        <button type="submit" disabled={!ready || busy}>{busy ? 'Walking…' : 'Check'}</button>
      </form>
      <div className="hits examples">{EXAMPLES.map((e) => <button key={e.join()} onClick={() => example(e)}>{e[0]} · {e[1]} · {e[2]} <span className="muted">({e[3]})</span></button>)}</div>

      {res && <section className={'claimres ' + res.verdict}>
        <div className="vline"><span className="vbadge">{TAG[res.verdict]}</span><span className="vtext">{res.reason}</span></div>
        {res.suggestions && <div className="hits">{res.suggestions.map((n) => <button key={n} onClick={() => { setSubject(n); run(n); }}>{n}</button>)}</div>}
        {res.path.length > 1 && <ol className="claimpath">
          {res.path.slice(1).map((n, i) => {
            const h = res.trail[i], ev = evs[i];
            const claimed = res.verdict !== 'CONTRADICTED' && res.reason.startsWith(n.name);
            return <li key={n.id + i} className={claimed ? 'claimed' : ''}>
              <span className={'tier' + (h.type === 'LISTED_IN' ? '' : ' ok')}>{h.type === 'LISTED_IN' ? 'LISTED' : 'VERIFIED'}</span>{' '}
              {i === 0 ? res.path[0].name : res.path[i].name} → <b>{n.name}</b>
              <div className="muted small">{h.type === 'LISTED_IN'
                ? <>named in {String(ev?.issuer ?? n.name)}'s Exhibit 21 for {fmtDate(h.valid_from ?? '')}, current until {fmtDate(h.valid_to ?? '')}</>
                : <>{h.control_type}, {fmtDate(h.valid_from ?? '')} → {h.valid_to ? fmtDate(h.valid_to) : 'open'} · {String(ev?.issuer ?? '')} {String(ev?.doc_type ?? '')}</>}
                {ev?.url ? <> · <a href={String(ev.url)} target="_blank" rel="noreferrer">acc {String(ev.accession)} ↗</a></> : null}</div>
            </li>;
          })}
        </ol>}
        {res.subject && res.verdict !== 'CLARIFY' && <a className="walklink" href={`#/walk?${new URLSearchParams({ start: res.subject.id, q: 'ultimate_owner', d: day })}`}>Open this walk hop by hop, with every passage →</a>}
      </section>}
      <p className="tiernote">
        <span className="tier ok">VERIFIED</span> every hop is a hand-checked SEC passage (2013–2024). <span className="tier">LISTED</span> the first hop is the group's own Exhibit 21, current on that date.
        {' '}<b>CONTRADICTED</b> means the path the verifier accepts does not contain the claimed owner. To check a whole paragraph at once, use the CLI (<code>src.cli claims</code>) or the MCP tool <code>check_claim</code>.
      </p>
    </div>
  );
}
