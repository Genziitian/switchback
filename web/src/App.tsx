import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Inspector } from './components/Inspector';
import { Passage } from './components/Passage';
import { moveKind, PathCanvas } from './components/PathCanvas';
import { type Interval, Tracks } from './components/Tracks';
import { engine, init, named, onLog, statementsRun } from './db';
import { VERDICT } from './lib/colors';
import { compute, type View } from './lib/compute';
import { Q, SCENARIOS } from './lib/queries';
import { addDays, DEFAULT_SCENARIO, fmtDate, fromScenario, parseHash, questionText, toHash, type UiState } from './lib/state';
import { CONTROLLING } from './lib/verify';
import { type EdgeRow, Walker } from './lib/walker';

type Boot = { hydrateMs: number; statements: number; version: string; stats: Record<string, number>; corpus: [string, string];
  milestones: { id: string; name: string; effective_date: string; announced_date: string }[] };

const run = (name: string, params: Record<string, unknown>) => named(name, () => engine.run(Q[name], params)).then((r) => r.rows);

export default function App() {
  const [boot, setBoot] = useState<Boot | null>(null);
  const [bootErr, setBootErr] = useState('');
  const [s, setS] = useState<UiState>(() => parseHash(location.hash));
  const [view, setView] = useState<View | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [tracks, setTracks] = useState<{ rows: { id: string; name: string }[]; intervals: Interval[] }>({ rows: [], intervals: [] });
  const [gt, setGt] = useState<{ top_id: string; top_name: string; node_ids: string[] } | null>(null);
  const [hopSel, setHopSel] = useState<number | null>(null);
  const [showCypher, setShowCypher] = useState<number | null>(null);
  const [inspector, setInspector] = useState(false);
  const [about, setAbout] = useState(false);
  const [toast, setToast] = useState('');
  const [count, setCount] = useState(0);
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<{ id: string; name: string; kind: string }[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const seq = useRef(0);

  // Boot: hydrate Relate :memory: from the committed seed, then read the corpus window, stats and deal dates.
  useEffect(() => {
    (async () => {
      try {
        const info = await init();
        const [meta] = await run('meta', {});
        const [stats] = await run('stats', {});
        const milestones = await run('milestones', {});
        setBoot({ ...info, stats, corpus: [meta.corpus_start, meta.corpus_end], milestones: milestones as Boot['milestones'] });
        setToast(`Relate ${info.version} live in this tab: ${info.statements} seed statements loaded into :memory: in ${info.hydrateMs.toFixed(0)} ms`);
        setTimeout(() => setToast(''), 6000);
      } catch (e) { setBootErr(String(e)); }
    })();
    return onLog(() => setCount(statementsRun())) as () => void;
  }, []);

  // URL is the state. Back/forward and pasted links just work.
  useEffect(() => {
    const f = () => setS(parseHash(location.hash));
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const update = useCallback((patch: Partial<UiState> | ((p: UiState) => UiState), push = false) => {
    setS((prev) => {
      const next = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
      const h = toHash(next);
      if (h !== location.hash) push ? history.pushState(null, '', h) : history.replaceState(null, '', h);
      return next;
    });
  }, []);

  // Recompute the walk live in Relate on every change (date scrub, move, tamper).
  useEffect(() => {
    if (!boot) return;
    const my = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const v = await compute(engine, s, named);
        if (my !== seq.current) return;
        setView(v);
        setHopSel(v.trail.length ? v.trail.length - 1 : null);
        const g = await v.walker.groundTruth(s.start);
        if (my === seq.current) setGt(g as any);
      } catch (e) { console.error(e); }
    }, playing ? 0 : 40);
    return () => clearTimeout(t);
  }, [boot, s, playing]);

  // Names for the question line and the tracks.
  useEffect(() => {
    if (!boot) return;
    const ids = [s.start, s.target, s.compare].filter((x): x is string => !!x && !names[x]);
    if (!ids.length) return;
    run('lineage', { ids }).then((rows) => setNames((n) => ({ ...n, ...Object.fromEntries(rows.map((r) => [r.id, r.name])) })));
  }, [boot, s.start, s.target, s.compare]);
  useEffect(() => {
    if (!boot) return;
    (async () => {
      const rows = await run('lineage', { ids: [s.start, ...(s.compare ? [s.compare] : [])] });
      const order = [s.start, ...(s.compare ? [s.compare] : [])];
      rows.sort((a, b) => (order.indexOf(b.id) + 1 || 0) - (order.indexOf(a.id) + 1 || 0));
      rows.sort((a, b) => (order.includes(a.id) ? order.indexOf(a.id) : 99) - (order.includes(b.id) ? order.indexOf(b.id) : 99));
      const intervals = (await run('intervals', { ids: rows.map((r) => r.id) })) as Interval[];
      setTracks({ rows: rows.map((r) => ({ id: r.id, name: r.name })), intervals });
      setNames((n) => ({ ...n, ...Object.fromEntries(rows.map((r) => [r.id, r.name])) }));
    })();
  }, [boot, s.start, s.compare]);

  // Play: sweep the date forward and watch owners change.
  useEffect(() => {
    if (!playing || !boot) return;
    const t = setInterval(() => update((p) => {
      const d = addDays(p.asOf, 21);
      if (d > boot.corpus[1]) { setPlaying(false); return p; }
      return { ...p, asOf: d };
    }), 90);
    return () => clearInterval(t);
  }, [playing, boot]);

  const nm = (id: string) => names[id] ?? id;
  const human = (t: string) => t.replace(/'?(ent_[a-z0-9_]+)'?/g, (_m, id) => nm(id));
  const milestonesSorted = useMemo(() => [...new Set((boot?.milestones ?? []).flatMap((m) => [m.effective_date]).filter(Boolean))].sort(), [boot]);
  const jump = (dir: 1 | -1) => {
    const list = dir > 0 ? milestonesSorted.filter((d) => d > s.asOf) : milestonesSorted.filter((d) => d < s.asOf).reverse();
    if (list.length) update({ asOf: list[0] });
  };

  // Keyboard: ←/→ one day, [ ] previous/next deal date, b back one hop, i inspector.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft') update({ asOf: addDays(s.asOf, -1) });
      else if (e.key === 'ArrowRight') update({ asOf: addDays(s.asOf, 1) });
      else if (e.key === '[') jump(-1);
      else if (e.key === ']') jump(1);
      else if (e.key === 'b' && s.mode === 'manual' && s.moves.length) back();
      else if (e.key === 'i') setInspector((x) => !x);
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });

  const stepTo = (m: EdgeRow) => {
    const moves = s.mode === 'manual' ? s.moves : (view?.trail ?? []).map((h) => h.edge_id);
    update({ mode: 'manual', moves: [...moves, m.edge_id], concluded: false }, true);
  };
  const back = () => update({ mode: 'manual', moves: (s.mode === 'manual' ? s.moves : (view?.trail ?? []).map((h) => h.edge_id)).slice(0, -1), concluded: false }, true);
  const pickScenario = (id: string) => { const sc = SCENARIOS.find((x) => x.id === id)!; update(fromScenario(sc, 'walk'), true); setFound(null); };
  const doSearch = async (q: string) => {
    if (!q.trim()) return;
    const w = new Walker(engine, s.asOf, 10, named);
    const r = await w.find(q);
    if (r.candidates.length === 1) choose(r.candidates[0].id); else setFound(r.candidates as any);
  };
  const choose = (id: string) => {
    update((p) => ({ ...p, scenario: null, start: id, qtype: 'ultimate_owner', target: null, compare: null, mode: 'guided', moves: [], concluded: false, budget: 10, tampered: [] }), true);
    setFound(null); setSearch('');
  };
  // Tampering freezes the current trail (manual + concluded) so the refused hop stays on screen instead of being walked around.
  const toggleTamper = (evId: string) => update((p) => ({
    ...p, tampered: p.tampered.includes(evId) ? p.tampered.filter((x) => x !== evId) : [...p.tampered, evId],
    mode: 'manual', moves: p.mode === 'manual' ? p.moves : (view?.trail ?? []).map((h) => h.edge_id), concluded: true,
  }), true);

  if (bootErr) return <div className="boot error"><h1>Switchback</h1><p>Relate failed to start in this browser: {bootErr}</p></div>;

  const v = view;
  const verdict = v?.verdict ?? null;
  const vinfo = verdict ? VERDICT[verdict] : null;
  const refusedHop = v && verdict !== 'VERIFIED' && v.refusals.length
    ? v.trail.findIndex((h) => h.status !== 'completed' || s.tampered.includes(h.evidence_id) || !CONTROLLING.includes(h.control_type)) : -1;
  const answerName = v?.answer ? nm(v.answer) || v.here?.name : null;
  const permalink = location.href;
  const citation = v && verdict === 'VERIFIED' ? [
    `${questionText(s, nm)} **${v.here.name}**. Verified by Switchback (${permalink})`,
    ...v.trail.map((h, i) => `${i + 1}. ${nm(h.from)} OWNED_BY ${h.to_name} (${h.control_type}, ${h.valid_from} → ${h.valid_to ?? 'open'}), evidence ${h.evidence_id}`),
  ].join('\n') : '';
  const nearest = boot ? [...boot.milestones].filter((m) => m.effective_date).sort((a, b) => Math.abs(Date.parse(a.effective_date) - Date.parse(s.asOf)) - Math.abs(Date.parse(b.effective_date) - Date.parse(s.asOf)))[0] : null;
  const chips = SCENARIOS.filter((x) => x.chip);
  const upMoves = (v?.edges ?? []).filter((e) => e.steppable && (s.mode === 'manual' || e.dir === 'out'));

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden><path d="M4 27 L24 21 L6 15 L24 9 L10 3" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <div><h1>Switchback</h1><p>Who owned it, on that exact day? Every step of the answer is a move in a graph, checked against an SEC filing.</p></div>
        </div>
        <nav className="tabs" aria-label="Views">
          <a className={s.tab !== 'replay' ? 'on' : ''} href={toHash({ ...s, tab: 'walk' })}>Walk the trail</a>
          <a className={s.tab === 'replay' ? 'on' : ''} href={toHash({ ...s, tab: 'replay' })}>Agent replay</a>
          <button className="linkish" onClick={() => setAbout(true)}>How to read this</button>
        </nav>
        <button className="relatebadge" onClick={() => setInspector(true)} title="Open the statement inspector (i)">
          <span className={'dot ' + (boot ? 'live' : '')} />
          {boot ? <>Relate {boot.version} · WASM · :memory: · <b>{count}</b> statements run</> : 'Starting Relate in this tab…'}
        </button>
      </header>

      {s.tab === 'replay' ? <Replay /> : (
        <main>
          <section className="question">
            <div className="chips" role="list">
              {chips.map((c) => (
                <button key={c.id} role="listitem" className={'chip' + (s.scenario === c.id ? ' on' : '')} onClick={() => pickScenario(c.id)}>{c.chip ?? c.label}</button>
              ))}
              <form className="search" onSubmit={(e) => { e.preventDefault(); doSearch(search); }}>
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a company: Fox, CNN, Hulu…" aria-label="Search a company" />
              </form>
            </div>
            {found && (
              <div className="disambig">
                <span className="muted">{found.length ? `“${search}” matches ${found.length}. Which one?` : `Nothing in the reviewed dataset matches “${search}”.`}</span>
                {found.map((c) => <button key={c.id} className="chip small" onClick={() => choose(c.id)}>{c.name} <i>{c.kind}</i></button>)}
              </div>
            )}
            <h2 className="qline">{boot ? questionText(s, nm) : 'Loading the question…'}</h2>
            <div className="scrubber">
              <button onClick={() => jump(-1)} title="Previous deal date ([)">⟨ deal</button>
              <button onClick={() => update({ asOf: addDays(s.asOf, -1) })} title="One day earlier (←)">−1d</button>
              <input type="date" value={s.asOf} min={boot?.corpus[0]} max={boot?.corpus[1]} onChange={(e) => e.target.value && update({ asOf: e.target.value })} aria-label="As-of date" />
              <button onClick={() => update({ asOf: addDays(s.asOf, 1) })} title="One day later (→)">+1d</button>
              <button onClick={() => jump(1)} title="Next deal date (])">deal ⟩</button>
              <button className={playing ? 'on' : ''} onClick={() => { if (!playing && boot && s.asOf >= boot.corpus[1]) update({ asOf: boot.corpus[0] }); setPlaying(!playing); }}>{playing ? '❚❚ pause' : '▶ play time'}</button>
              <span className="mode">
                <button className={s.mode === 'guided' ? 'on' : ''} onClick={() => update({ mode: 'guided', moves: [], concluded: false }, true)}>Auto walk</button>
                <button className={s.mode === 'manual' ? 'on' : ''} onClick={() => update({ mode: 'manual', moves: v?.trail.map((h) => h.edge_id) ?? [], concluded: false }, true)}>Walk it yourself</button>
              </span>
            </div>
          </section>

          <section className="stage">
            <div className="mapcol">
              {vinfo && (
                <div className={'verdict ' + verdict} role="status">
                  <div className="vicon">{vinfo.icon}</div>
                  <div>
                    <div className="vlabel">{vinfo.label}</div>
                    <div className="vtext">
                      {verdict === 'VERIFIED' && <>On {fmtDate(s.asOf)}, <b>{v!.here.name}</b>{s.qtype === 'is_owned_by' ? ' is in the chain: yes.' : s.qtype === 'direct_owner' ? ' was the direct owner.' : ' sat at the top of the chain.'} {v!.trail.length} hop{v!.trail.length === 1 ? '' : 's'}, each with a filing.</>}
                      {verdict === 'NO_QUALIFYING_PATH' && <>{human(v!.reason || v!.refusals.at(-1) || '')}{v!.ownerOnDate && <> On that date its owner was <b>{v!.ownerOnDate.name.replace(/\.$/, '')}</b>.</>}</>}
                      {verdict === 'SEARCH_INCOMPLETE' && <>{human(v!.reason)}{v!.reason.includes('not a negative') ? '' : '. This is not a negative answer: the walk stopped before it could finish.'}</>}
                    </div>
                    {gt && verdict && s.qtype !== 'direct_owner' && (
                      <div className="crosscheck">Cross-check: Relate's <code>SHORTEST 1</code> path query reaches <b>{gt.top_name}</b> in {gt.node_ids.length - 1} hop{gt.node_ids.length === 2 ? '' : 's'}.</div>
                    )}
                    {!gt && verdict && boot && <div className="crosscheck">Cross-check: Relate's <code>SHORTEST 1</code> query finds no controlling chain on this date.</div>}
                  </div>
                  {verdict === 'VERIFIED' && <button className="copy" onClick={() => navigator.clipboard.writeText(citation).then(() => { setToast('Citation copied with a permalink'); setTimeout(() => setToast(''), 2500); })}>Copy citation</button>}
                </div>
              )}
              {!vinfo && v && <div className="verdict pending"><div className="vicon">…</div><div><div className="vlabel">WALKING</div><div className="vtext">Pick the next move, or conclude here. Hops used {v.hops}/{v.budget}.</div></div></div>}
              <div className="mapframe">
                {v ? <PathCanvas start={s.start} startName={nm(s.start)} trail={v.trail} edges={v.edges} verdict={verdict} refusedHop={refusedHop >= 0 ? refusedHop : null}
                  onStep={stepTo} onPickHop={setHopSel} selectedHop={hopSel} /> : <div className="skeleton">Hydrating Relate…</div>}
              </div>
              {v && (
                <ol className="hops">
                  {v.trail.map((h, i) => (
                    <li key={h.edge_id + i} className={(hopSel === i ? 'sel ' : '') + (refusedHop === i ? 'refused' : '')}>
                      <button className="hoprow" onClick={() => setHopSel(i)}>
                        <span className="hopn">{i + 1}</span>
                        <span><b>{nm(h.from)}</b> <span className="muted">owned by</span> <b>{h.to_name}</b></span>
                        <span className={'pill ' + (h.status === 'completed' ? '' : 'intended')}>{h.status === 'completed' ? h.control_type.replace('_', ' ') : 'intended'}</span>
                        <span className="muted mono">{h.valid_from} → {h.valid_to ?? 'open'}</span>
                        <span className="ms">{h.execute_ms != null ? `${h.execute_ms.toFixed(2)} ms` : ''}</span>
                      </button>
                      <button className="linkish small" onClick={() => setShowCypher(showCypher === i ? null : i)}>{showCypher === i ? 'hide Cypher' : 'Cypher'}</button>
                      {showCypher === i && <pre className="cypher">{Q.step}{'\n\n// params ' + JSON.stringify({ id: h.from, edge_id: h.edge_id, as_of: s.asOf })}</pre>}
                    </li>
                  ))}
                </ol>
              )}
              {v && v.refusals.filter((r) => !(v.reason || '').startsWith(r)).length > 0 && (
                <div className="refusals"><b>Verifier refused:</b> {v.refusals.filter((r) => !(v.reason || '').startsWith(r)).map((r, i) => <div key={i}>✗ {human(r)}</div>)}</div>
              )}
              {v?.invalidMove && <div className="refusals">✗ Move {v.invalidMove.index + 1} ({v.invalidMove.edgeId}) is not a legal move on {s.asOf}. Moving the date changed what you could walk.</div>}
              {v && (s.mode === 'manual' || verdict !== 'VERIFIED') && (
                <div className="moves">
                  {upMoves.length > 0 && !(verdict === 'VERIFIED') && <span className="muted">Legal moves from <b>{v.here.name}</b>:</span>}
                  {verdict !== 'VERIFIED' && upMoves.map((m) => (
                    <button key={m.edge_id} className={'move ' + moveKind(m)} onClick={() => stepTo(m)}>
                      {m.dir === 'out' ? '↑ owned by' : '↓ owns'} {m.to_name}{m.status !== 'completed' ? ' (intended)' : ''}
                    </button>
                  ))}
                  <span className="spacer" />
                  {s.mode === 'manual' && s.moves.length > 0 && <button onClick={back}>← Back (b)</button>}
                  {s.mode === 'manual' && !s.concluded && <button className="primary" onClick={() => update({ concluded: true }, true)}>Conclude: answer is {v.here.name}</button>}
                  {s.mode === 'manual' && <button onClick={() => update({ mode: 'guided', moves: [], concluded: false }, true)}>Reset</button>}
                </div>
              )}
            </div>
            <Passage hop={v && hopSel != null ? v.trail[hopSel] ?? null : null} index={hopSel} walker={v?.walker ?? null}
              tampered={!!v && hopSel != null && !!v.trail[hopSel] && s.tampered.includes(v.trail[hopSel].evidence_id)}
              onTamper={() => v && hopSel != null && v.trail[hopSel] && toggleTamper(v.trail[hopSel].evidence_id)} />
          </section>

          <section className="timeline">
            <div className="timelinehead">
              <h3>Ownership over time</h3>
              <span className="muted">Each bar is one OWNED_BY interval from the graph, coloured by owner. Hatched = signed, not closed. Click a bar or a deal dot to jump there.</span>
              {boot && !s.compare && <button className="linkish" onClick={() => update({ compare: s.start === 'ent_fx' ? 'ent_fox_news' : 'ent_fx' })}>+ compare {s.start === 'ent_fx' ? 'Fox News' : 'FX'}</button>}
            </div>
            {boot && <Tracks corpus={boot.corpus} rows={tracks.rows} intervals={tracks.intervals} asOf={s.asOf} milestones={boot.milestones}
              trailEdges={new Set(v?.trail.map((h) => h.edge_id) ?? [])} onPick={(d) => update({ asOf: d })} />}
            {nearest && <div className="nearby muted">Nearest deal: {nearest.name}, closed {fmtDate(nearest.effective_date)}. Try{' '}
              <button className="linkish small" onClick={() => update({ asOf: addDays(nearest.effective_date, -1) })}>the day before</button> and{' '}
              <button className="linkish small" onClick={() => update({ asOf: nearest.effective_date })}>the closing day</button>.</div>}
          </section>

          <footer className="foot">
            {boot && <span>Dataset: {boot.stats.entities} entities · {boot.stats.owned_by} ownership intervals · {boot.stats.evidence} filing passages · window {boot.corpus[0]} → {boot.corpus[1]}. Reviewed by hand; not a complete record of the world.</span>}
            <span><a href="https://github.com/Genziitian/switchback">source</a> · keys: ← → day, [ ] deal, b back, i inspector</span>
          </footer>
        </main>
      )}
      <Inspector open={inspector} onClose={() => setInspector(false)} />
      {about && <About onClose={() => setAbout(false)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

function Replay() {
  return (
    <main className="replay">
      <h2>Agent replay</h2>
      <p>This view will replay recorded runs of a language model walking the same graph through the same tools, side by side with a no-tool baseline,
        from a frozen benchmark. Those runs are recorded offline: nothing on this page calls a model.</p>
      <p className="muted">Not recorded yet. The walk you can do by hand on the <a href="#/walk">Walk the trail</a> tab runs the exact same statements and verifier the agent will use.</p>
    </main>
  );
}

function About({ onClose }: { onClose: () => void }) {
  return (
    <div className="drawer about" role="dialog" aria-label="How to read this">
      <div className="drawerhead"><strong>How to read this</strong><button onClick={onClose} aria-label="Close">✕</button></div>
      <p><b>The question</b> names a company and a date. The answer is a walk up <code>OWNED_BY</code> edges, one hop at a time, drawn as a trail climbing a slope.</p>
      <p><b>Every hop must be legal on that date.</b> An interval covers a day when <code>valid_from ≤ day &lt; valid_to</code>. On the closing day the new owner holds it, the old one does not.</p>
      <p><b>Every hop must have evidence.</b> Each edge points at a passage from an SEC filing. The page recomputes the passage's SHA-256 and compares it with the hash committed to the repository.</p>
      <p><b>Three verdicts.</b> ✓ VERIFIED: a full chain with evidence. ⚠ NO QUALIFYING PATH: the reviewed dataset has no legal chain, which is not the same as “never”. ⏸ SEARCH INCOMPLETE: the hop budget ran out, so no conclusion.</p>
      <p><b>Traps on purpose.</b> Signed-but-not-closed deals (hatched, amber) are walkable but never verify. Minority stakes never answer “owner”.</p>
      <p><b>Live, not canned.</b> Relate's WebAssembly build runs in a worker on this page. It loads <code>seed.cypher</code> into memory and answers every query read-only. Open the inspector to see each statement.</p>
    </div>
  );
}
