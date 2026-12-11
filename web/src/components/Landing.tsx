// #/v2: the landing hero. What it does in one screen, and a live demo: Relate walks FOX News and FX in this tab
// for three days in March 2019, so a reader sees the answer change with the date before opening the app.
import { useEffect, useState } from 'react';
import { engine, init } from '../db';
import { runWalk } from '../lib/runWalk';
import { fmtDate } from '../lib/state';

const DAYS = [
  { d: '2019-03-18', note: 'Both still with 21st Century Fox.' },
  { d: '2019-03-19', note: 'Fox News moves to the new Fox Corporation.' },
  { d: '2019-03-20', note: "Disney's deal closes. FX goes to Disney. Fox News doesn't." },
];
const OUTLETS = [{ id: 'ent_fox_news', name: 'FOX News Channel' }, { id: 'ent_fx', name: 'FX' }];
type Row = { id: string; name: string; owner: string; hops: number; ok: boolean };
const REPO = 'https://github.com/Genziitian/switchback';

export default function Landing() {
  const [ready, setReady] = useState<{ version: string; ms: number } | null>(null);
  const [day, setDay] = useState(2);
  const [rows, setRows] = useState<Record<string, Row[]>>({});
  const [ms, setMs] = useState<number | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    document.title = 'Switchback · who owned it, on that day?';
    init().then((i) => setReady({ version: i.version, ms: i.hydrateMs })).catch((e) => setErr(String(e)));
  }, []);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    (async () => {
      const t0 = performance.now();
      const out: Record<string, Row[]> = {};
      for (const { d } of DAYS) {
        out[d] = await Promise.all(OUTLETS.map(async (o) => {
          const r = await runWalk(engine, { start: o.id, asOf: d, qtype: 'ultimate_owner' });
          const top = r.walker.trail.at(-1);
          return { ...o, owner: top?.to_name ?? '—', hops: r.walker.trail.length, ok: r.verdict === 'VERIFIED' };
        }));
      }
      if (live) { setRows(out); setMs(performance.now() - t0); }
    })().catch((e) => setErr(String(e)));
    return () => { live = false; };
  }, [ready]);

  const cur = rows[DAYS[day].d];
  const prev = day > 0 ? rows[DAYS[day - 1].d] : null;

  return (
    <div className="lp">
      <header className="lp-top">
        <a className="lp-brand" href="#/v2">
          <svg width="22" height="22" viewBox="0 0 30 30" aria-hidden><path d="M4 27 L24 21 L6 15 L24 9 L10 3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Switchback
        </a>
        <nav className="lp-nav" aria-label="Site">
          <a href={`${REPO}#how-it-uses-relate`}>How it works</a>
          <a href={`${REPO}/blob/main/JUDGES.md`}>For judges</a>
          <a href={REPO}>GitHub</a>
          <a className="lp-btn small" href="#/walk?s=disney_fox_news&d=2019-03-20">Open the app</a>
        </nav>
      </header>

      <main className="lp-hero">
        <section className="lp-copy">
          <p className="lp-kicker">Who owned it, on that day?</p>
          <h1>Did Disney get Fox News?<br /><span className="lp-no">No. It missed by one day.</span></h1>
          <p className="lp-sub">
            Switchback tells you who owned a media company on any date, and shows the path and the SEC filing behind
            every step. If the filings don't prove it, it says so instead of guessing.
          </p>
          <div className="lp-ctas">
            <a className="lp-btn" href="#/walk?s=disney_fox_news&d=2019-03-20">▶ Try the live demo</a>
            <a className="lp-btn ghost" href="#/check">Check a claim</a>
          </div>
          <ul className="lp-proof">
            <li><b>0</b> false owners in 964 benchmark answers</li>
            <li><b>5,183</b> companies from 58 SEC filings</li>
            <li>Runs in your browser: no install, no key</li>
          </ul>
        </section>

        <section className="lp-demo" aria-label="Live demo">
          <div className="lp-demohead">
            <span className="lp-live"><i />LIVE</span>
            <span>Move the date. Relate re-walks the ownership in this tab.</span>
          </div>
          <div className="lp-days" role="tablist" aria-label="Date">
            {DAYS.map((x, i) => (
              <button key={x.d} role="tab" aria-selected={day === i} className={day === i ? 'on' : ''} onClick={() => setDay(i)}>{fmtDate(x.d)}</button>
            ))}
          </div>
          <div className="lp-rows">
            {err && <p className="lp-err">Relate could not start in this browser: {err}</p>}
            {!err && !cur && <p className="lp-wait">Starting Relate in this tab…</p>}
            {cur?.map((r, i) => {
              const changed = !!prev && prev[i].owner !== r.owner;
              return (
                <div key={r.id + DAYS[day].d} className={'lp-row' + (changed ? ' changed' : '')}>
                  <span className="lp-outlet">{r.name} <span className="lp-was">was owned by</span></span>
                  <span className={'lp-chip' + (r.ok ? ' ok' : '')}>{r.ok ? `✓ verified · ${r.hops} hop${r.hops === 1 ? '' : 's'}` : 'no path'}</span>
                  <span className="lp-owner">{r.owner}</span>
                </div>
              );
            })}
          </div>
          <p className="lp-note">{DAYS[day].note}</p>
          <div className="lp-demofoot">
            <span className="mono">{ready && ms != null ? `Relate ${ready.version} · ${Object.keys(rows).length * OUTLETS.length} walks in ${ms.toFixed(1)} ms · every hop has an SEC filing` : 'loading Relate (WebAssembly)…'}</span>
            <a href={`#/walk?s=disney_fox_news&d=${DAYS[day].d}`}>See the filings →</a>
          </div>
        </section>
      </main>
    </div>
  );
}
