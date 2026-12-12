// The landing page. Two date dials at the screen edges (day of March, and year) drive a live answer
// in the middle: Relate walks FOX News and FX for the chosen day in this tab. Then one section of tabbed app views.
import GraphBackdrop from './GraphBackdrop';
import { useCallback, useEffect, useRef, useState } from 'react';
import '@fontsource/ibm-plex-sans/700.css';
import { engine, init } from '../db';
import { runWalk } from '../lib/runWalk';
import { fmtDate } from '../lib/state';

const DAYS = Array.from({ length: 13 }, (_, i) => 14 + i);           // 14–26 March
const YEARS = Array.from({ length: 9 }, (_, i) => 2015 + i);          // 2015–2023
const OUTLETS = [{ id: 'ent_fox_news', name: 'Fox News Channel' }, { id: 'ent_fx', name: 'FX' }];
const REPO = 'https://github.com/Genziitian/switchback';
const DEMO = '#/walk?s=disney_fox_news&d=2019-03-20';
type Owner = { owner: string; ok: boolean };

const TABS = [
  { id: 'walk', label: 'Walk it', href: DEMO, title: 'Every hop, with its filing',
    text: 'Pick a company and a date. Relate offers only the moves that are legal that day, and each hop opens the SEC passage behind it.' },
  { id: 'check', label: 'Check a claim', href: '#/check?s=CNN&o=Comcast&d=2020-06-15', title: 'Catch the wrong owner before it prints',
    text: '“Comcast owned CNN in June 2020.” Contradicted: the verified path ends at AT&T, with the 8-K that proves it.' },
  { id: 'deals', label: 'Follow a deal', href: '#/deals?g=ent_21cf', title: 'One deal, every company it moved',
    text: 'Start from 21st Century Fox’s last SEC list. Relate follows each company to the group that lists it next, and each outlet to its new owner.' },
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

export default function Landing() {
  const [ready, setReady] = useState<string | null>(null);
  const [di, setDi] = useState(DAYS.indexOf(20));
  const [yi, setYi] = useState(YEARS.indexOf(2019));
  const [res, setRes] = useState<{ date: string; rows: Owner[]; ms: number; previous: Owner[] } | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(0);
  const date = `${YEARS[yi]}-03-${String(DAYS[di]).padStart(2, '0')}`;

  useEffect(() => { document.title = 'Switchback · Who owned the outlet?'; init().then((i) => setReady(i.version)).catch(() => setError('Relate could not start. Reload to retry.')); }, []);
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
  const rootRef = useRef<HTMLDivElement>(null);
  const getRoot = useCallback(() => rootRef.current, []);

  return (
    <div className="v3" ref={rootRef}>
      <GraphBackdrop scroller={getRoot} />
      <header className="v3-top">
        <a className="v3-brand" href="#/">
          <svg width="24" height="24" viewBox="0 0 30 30" aria-hidden><path d="M4 27 L24 21 L6 15 L24 9 L10 3" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Switchback
        </a>
        <nav className="v3-jump" aria-label="On this page">
          <button onClick={() => document.getElementById('v3-film')?.scrollIntoView()}>Watch demo</button>
          <button onClick={() => document.getElementById('v3-questions')?.scrollIntoView()}>Questions</button>
          <a href="https://github.com/Genziitian/switchback/blob/main/JUDGES.md" target="_blank" rel="noreferrer">For judges</a>
          <a href="https://github.com/Genziitian/switchback#readme" target="_blank" rel="noreferrer">Docs</a>
        </nav>
        <a className="v3-pill small" href={demo}>Open the app</a>
      </header>

      <main>
        <section className="v3-hero">
          <Dial side="left" label="Day of March" values={DAYS} index={di} onPick={setDi} />
          <Dial side="right" label="Year" values={YEARS} index={yi} onPick={setYi} />
          <span className="v3-cap left" aria-hidden>Day of March<b>{DAYS[di]} Mar</b></span>
          <span className="v3-cap right" aria-hidden>Year<b>{YEARS[yi]}</b></span>

          <div className="v3-center">
            <div className="v3-answer" aria-live="polite">
              <div className="v3-on">Ownership on <b>{fmtDate(date)}</b></div>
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
              <span className="v3-hint-wide">Turn the dials: day on the left, year on the right</span>
              <span className="v3-steppers">
                <button onClick={() => step(setDi, -1, DAYS.length)} aria-label="Day earlier">‹</button>{DAYS[di]} Mar<button onClick={() => step(setDi, 1, DAYS.length)} aria-label="Day later">›</button>
                <button onClick={() => step(setYi, -1, YEARS.length)} aria-label="Year earlier">‹</button>{YEARS[yi]}<button onClick={() => step(setYi, 1, YEARS.length)} aria-label="Year later">›</button>
              </span>
              <span className="v3-ms">{current ? `Relate query · ${current.ms.toFixed(1)} ms` : ''}</span>
            </p>

            <h1>Who owned the outlet<br /><span className="v3-soft">when the story ran?</span></h1>
            <p className="v3-sub">Fox News and FX took different paths in the same deal. Choose a date to see who owned each outlet, then follow the evidence to the original SEC filing.</p>
            <div className="v3-ctas">
              <a className="v3-pill" href={demo}>Explore the ownership graph</a>
              <a className="v3-link" href="#/check">Check a claim →</a>
              <a className="v3-link" href="#/deals">Follow a deal →</a>
            </div>

            <div className="v3-facts" aria-label="Graph coverage">
              <span><b>5,183</b> companies</span><span><b>58</b> SEC exhibits</span><span><b>20</b> media groups</span>
              <span className="v3-real">Real SEC filings · Relate runs in this tab, no server</span>
            </div>
          </div>
        </section>

        <section id="v3-film" className="v3-film" aria-labelledby="film-title">
          <div className="v3-film-inner">
            <div className="v3-film-copy">
              <h2 id="film-title">Watch an ownership check.</h2>
              <p>Follow the Fox split, test a claim about CNN, and see the filings an editor can cite.</p>
              <a href={`${import.meta.env.BASE_URL}video/walkthrough.mp4`} download="Switchback-demo.mp4">Download the demo ↗</a>
            </div>
            <video controls playsInline preload="none" width="1440" height="810"
              poster={`${import.meta.env.BASE_URL}video/poster.webp`} aria-label="Switchback demo walkthrough">
              <source src={`${import.meta.env.BASE_URL}video/walkthrough.mp4`} type="video/mp4" />
              <track kind="captions" srcLang="en" label="English" src={`${import.meta.env.BASE_URL}video/walkthrough.vtt`} />
            </video>
          </div>
        </section>

        <section className="v3-tour">
          <h2>Inside the workbench</h2>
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
        <section id="v3-questions" className="v3-questions" aria-labelledby="questions-title">
          <h2 id="questions-title">Project questions</h2>
          <div className="v3-faq">
            <details open><summary>Who would use Switchback?</summary>
              <p>A reporter checking an archived story needs to know who owned the outlet when it published. An editor can enter a claim such as “Comcast owned CNN in June 2020” and inspect the three ownership links that lead to AT&amp;T. <a href="#/check?s=CNN&o=Comcast&d=2020-06-15">Check the CNN claim →</a></p>
            </details>
            <details><summary>How does Relate connect an outlet to its owner?</summary>
              <p>Each ownership link has a direction, a date range and a filing. Relate follows the links in effect on the selected day. The verifier checks the resulting path and lets you inspect the passage behind each step. <a href="#/walk?s=cnn_2020&d=2020-06-01">Follow an ownership path →</a></p>
            </details>
            <details><summary>How can I reproduce an answer?</summary>
              <p>Open a dated walk in your browser. Relate runs locally through WebAssembly, with no account or API key. For a local check, clone the repository, follow the README setup and run <code>./verify.sh</code>. It checks the single-file graph shipped at <code>data/switchback.rl</code>. <a href={`${REPO}#setup-and-run`}>Open the setup guide →</a></p>
            </details>
          </div>
        </section>
      </main>

      <footer className="v3-foot">
        <a href={REPO}>GitHub</a><a href={`${REPO}/blob/main/JUDGES.md`}>For judges</a><a href={`${REPO}#how-it-uses-relate`}>How it uses Relate</a>
        <span>Relate by Neo4j Hackathon 2026 · MIT</span>
      </footer>
    </div>
  );
}
