// #/v3: a clean, centred landing. Two date dials at the screen edges (day of March, and year) drive a live answer
// in the middle: Relate walks FOX News and FX for the chosen day in this tab. Then one section of tabbed app views.
import { useEffect, useState } from 'react';
import '@fontsource/ibm-plex-sans/700.css';
import { engine, init } from '../db';
import { runWalk } from '../lib/runWalk';
import { fmtDate } from '../lib/state';

const DAYS = Array.from({ length: 13 }, (_, i) => 14 + i);           // 14–26 March
const YEARS = Array.from({ length: 9 }, (_, i) => 2015 + i);          // 2015–2023
const OUTLETS = [{ id: 'ent_fox_news', name: 'FOX News Channel' }, { id: 'ent_fx', name: 'FX' }];
const REPO = 'https://github.com/Genziitian/switchback';
const DEMO = '#/walk?s=disney_fox_news&d=2019-03-20';
type Owner = { owner: string; ok: boolean };

const TABS = [
  { id: 'walk', label: 'Walk it', href: DEMO, title: 'Every hop, with its filing',
    text: 'Pick a company and a date. Relate offers only the moves that are legal that day, and each hop opens the SEC passage behind it.' },
  { id: 'check', label: 'Check a claim', href: '#/check?s=CNN&o=Comcast&d=2020-06-15', title: 'Catch the wrong owner before it prints',
    text: '“Comcast owned CNN in June 2020.” Contradicted: the verified path ends at AT&T, with the 8-K that proves it.' },
  { id: 'filings', label: 'SEC filings', href: '#/filings?q=CNN', title: '5,183 companies, year by year',
    text: 'Compare 58 Exhibit 21 lists from 20 media groups. See which group listed a company and when that listing changed.' },
  { id: 'replay', label: 'Agent replay', href: '#/replay', title: 'Watch the model walk, and get stopped',
    text: 'Real recorded runs: the model picks moves, and plain code refuses any answer the filings don’t support.' },
] as const;

function Dial({ values, index, onPick, side, label }: { values: number[]; index: number; onPick: (i: number) => void; side: 'left' | 'right'; label: string }) {
  // Numbers sit on a wheel whose centre is off-screen; the chosen one faces the page, the rest tilt away along the arc.
  const STEP = 12, sign = side === 'left' ? 1 : -1;
  return (
    <div className={'v3-dial ' + side} role="listbox" aria-label={label}>
      <div className="v3-ring" aria-hidden />
      {values.map((v, i) => {
        const d = i - index;
        if (Math.abs(d) > 4) return null;
        return (
          <button key={v} role="option" aria-selected={d === 0} aria-label={String(v)} tabIndex={d === 0 ? 0 : -1}
            className={'v3-num d' + Math.abs(d)} onClick={() => onPick(i)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
              e.preventDefault();
              const next = Math.max(0, Math.min(values.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
              const list = e.currentTarget.parentElement;
              onPick(next);
              list?.querySelector<HTMLButtonElement>(`[aria-label="${values[next]}"]`)?.focus();
            }}
            style={{ transform: `rotate(${d * STEP * sign}deg) translateX(calc(${sign} * var(--r))) translate(-50%, -50%)` }}>
            {String(v).slice(side === 'right' ? 2 : 0).padStart(2, '0')}
          </button>
        );
      })}
    </div>
  );
}

export default function Landing3() {
  const [ready, setReady] = useState<string | null>(null);
  const [di, setDi] = useState(DAYS.indexOf(20));
  const [yi, setYi] = useState(YEARS.indexOf(2019));
  const [res, setRes] = useState<{ date: string; rows: Owner[]; ms: number; previous: Owner[] } | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(0);
  const date = `${YEARS[yi]}-03-${String(DAYS[di]).padStart(2, '0')}`;

  useEffect(() => { document.title = 'Switchback · who owned it, on that day?'; init().then((i) => setReady(i.version)).catch(() => setError('Relate could not start. Reload to retry.')); }, []);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    setError('');
    (async () => {
      const t0 = performance.now();
      const rows = await Promise.all(OUTLETS.map(async (o) => {
        const r = await runWalk(engine, { start: o.id, asOf: date, qtype: 'ultimate_owner' });
        const ok = r.verdict === 'VERIFIED';
        return { owner: ok ? (r.walker.trail.at(-1)?.to_name ?? r.answer ?? 'Verified') : 'No verified answer', ok };
      }));
      if (!live) return;
      const ms = performance.now() - t0;
      setRes(old => ({ date, rows, ms, previous: old?.rows ?? [] }));
    })().catch(() => { if (live) setError('Unable to load this date. Choose another date or reload.'); });
    return () => { live = false; };
  }, [ready, date]);

  const step = (set: (f: (x: number) => number) => void, n: number, len: number) => set((x) => Math.max(0, Math.min(len - 1, x + n)));
  const t = TABS[tab];
  const current = res?.date === date ? res : null;
  const demo = `#/walk?s=disney_fox_news&d=${date}`;

  return (
    <div className="v3">
      <header className="v3-top">
        <a className="v3-brand" href="#/v3">
          <svg width="24" height="24" viewBox="0 0 30 30" aria-hidden><path d="M4 27 L24 21 L6 15 L24 9 L10 3" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Switchback
        </a>
        <span className="v3-count">0 false owners in 964 benchmark answers</span>
        <a className="v3-pill small" href={demo}>Open the app</a>
      </header>

      <main>
        <section className="v3-hero">
          <Dial side="left" label="Day of March" values={DAYS} index={di} onPick={setDi} />
          <Dial side="right" label="Year" values={YEARS} index={yi} onPick={setYi} />

          <div className="v3-center">
            <div className="v3-answer" aria-live="polite">
              <div className="v3-on">On <b>{fmtDate(date)}</b></div>
              {error && <p role="alert">{error}</p>}
              {(current?.rows ?? OUTLETS.map(() => null)).map((r, i) => {
                const changed = !!r && !!current?.previous[i] && current.previous[i].owner !== r.owner;
                return (
                  <div key={i} className={'v3-row' + (changed ? ' changed' : '')}>
                    <span className="v3-outlet">{OUTLETS[i].name}</span>
                    <span className="v3-owner">{r ? r.owner : error ? 'Unavailable' : ready ? 'Checking…' : 'Starting Relate…'}</span>
                    {r && <span className={'v3-tick' + (r.ok ? '' : ' none')}>{r.ok ? '✓' : '–'}</span>}
                  </div>
                );
              })}
            </div>
            <p className="v3-hint">
              <span className="v3-hint-wide">↖ turn the dials</span>
              <span className="v3-steppers">
                <button onClick={() => step(setDi, -1, DAYS.length)} aria-label="Day earlier">‹</button>{DAYS[di]} Mar<button onClick={() => step(setDi, 1, DAYS.length)} aria-label="Day later">›</button>
                <button onClick={() => step(setYi, -1, YEARS.length)} aria-label="Year earlier">‹</button>{YEARS[yi]}<button onClick={() => step(setYi, 1, YEARS.length)} aria-label="Year later">›</button>
              </span>
              <span className="v3-ms">{current ? `walked by Relate in this tab · ${current.ms.toFixed(1)} ms` : ''}</span>
            </p>

            <h1>Who owned it<br /><span className="v3-soft">on that day?</span></h1>
            <p className="v3-sub">Trace a media outlet to its owner on the date a story ran. Open the SEC filing behind each step.</p>
            <div className="v3-ctas">
              <a className="v3-pill" href={demo}>▶ Try the live demo</a>
              <a className="v3-link" href="#/check">or check a claim →</a>
            </div>

            <ul className="v3-laurels">
              <li><Laurel /><span><small>Built on</small>Relate 1.6.0</span><Laurel flip /></li>
              <li><Laurel /><span><small>Benchmark</small>0 false owners</span><Laurel flip /></li>
              <li><Laurel /><span><small>Source</small>58 SEC filings</span><Laurel flip /></li>
            </ul>
          </div>
        </section>

        <section className="v3-tour">
          <h2>Every answer,<br />explained.</h2>
          <nav className="v3-tabs" role="tablist" aria-label="App views">
            {TABS.map((x, i) => <button key={x.id} role="tab" aria-selected={tab === i} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>{x.label}</button>)}
          </nav>
          <p className="v3-tabtext"><b>{t.title}.</b> {t.text}</p>
          <a className="v3-frame" href={t.href} aria-label={`Open ${t.label} in the app`}>
            <div className="v3-chrome"><i /><i /><i /><span>genziitian.github.io/switchback/{t.href}</span></div>
            <img src={`${import.meta.env.BASE_URL}shots/${t.id}.webp`} alt={`${t.label}: ${t.title}`} width={1360} height={820} />
          </a>
          <div className="v3-ctas center"><a className="v3-pill" href={t.href}>Open {t.label} →</a></div>
        </section>
      </main>

      <footer className="v3-foot">
        <a href={REPO}>GitHub</a><a href={`${REPO}/blob/main/JUDGES.md`}>For judges</a><a href={`${REPO}#how-it-uses-relate`}>How it uses Relate</a>
        <span>Relate by Neo4j Hackathon 2026 · MIT</span>
      </footer>
    </div>
  );
}

function Laurel({ flip }: { flip?: boolean }) {
  return (
    <svg className="v3-laurel" width="22" height="46" viewBox="0 0 22 46" aria-hidden style={flip ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="M16 44 C6 36 4 20 12 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      {[8, 15, 22, 29, 36].map((y, i) => <ellipse key={y} cx={i < 2 ? 9 + i : 6 + i * 0.4} cy={y} rx="4.2" ry="2" transform={`rotate(-35 ${i < 2 ? 9 + i : 6 + i * 0.4} ${y})`} fill="currentColor" />)}
    </svg>
  );
}
