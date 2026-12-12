import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EvidenceTable } from './components/EvidenceTable';
import { Inspector } from './components/Inspector';
import { Passage } from './components/Passage';
import { moveKind, PathCanvas } from './components/PathCanvas';
import Check from './components/Check';
import Deals from './components/Deals';
import Filings from './components/Filings';
import { Replay } from './components/Replay';
import { type Interval, Tracks } from './components/Tracks';
import { engine, init, named, onLog, statementsRun } from './db';
import { VERDICT } from './lib/colors';
import { compute, type View } from './lib/compute';
import { Q, SCENARIOS } from './lib/queries';
import { addDays, fmtDate, fromScenario, parseHash, questionText, toHash, type UiState } from './lib/state';
import { CONTROLLING } from './lib/verify';
import { type EdgeRow, isEntityId, Walker } from './lib/walker';
import { T, Words } from './components/Words';
import Sidebar from './components/Sidebar';
import Query from './components/Query';

type Boot = { hydrateMs: number; statements: number; version: string; stats: Record<string, number>; corpus: [string, string];
  milestones: { id: string; name: string; effective_date: string; announced_date: string }[] };
type PanelTab = 'evidence' | 'questions' | 'console' | 'about';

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
  const [panel, setPanel] = useState<PanelTab>('evidence');
  const [panelOpen, setPanelOpen] = useState(true);
  const [graphFull, setGraphFull] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(() => innerHeight >= 780);   // a short window gives the space to the walk
  const [zoom, setZoom] = useState(1);
  const [toast, setToast] = useState('');
  const [count, setCount] = useState(0);
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<{ id: string; name: string; kind: string }[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [showCypher, setShowCypher] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const seq = useRef(0);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      try {
        const info = await init();
        const [meta] = await run('meta', {});
        const [stats] = await run('stats', {});
        const milestones = await run('milestones', {});
        setBoot({ ...info, stats, corpus: [meta.corpus_start, meta.corpus_end], milestones: milestones as Boot['milestones'] });
        setToast(`Relate ${info.version} is running in this tab: ${info.statements} seed statements loaded into :memory: in ${info.hydrateMs.toFixed(0)} ms`);
        setTimeout(() => setToast(''), 4000);
      } catch (e) { setBootErr(String(e)); }
    })();
    return onLog(() => setCount(statementsRun())) as () => void;
  }, []);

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

  useEffect(() => {
    if (!boot) return;
    const my = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const v = await compute(engine, s, named);
        if (my !== seq.current) return;
        setView(v);
        const altered = v.trail.findIndex((h) => s.tampered.includes(h.evidence_id));   // stay on the passage just changed
        setHopSel(altered >= 0 ? altered : v.trail.length ? v.trail.length - 1 : null);
        const g = await v.walker.groundTruth(s.start);
        if (my === seq.current) setGt(g as any);
      } catch (e) { console.error(e); }
    }, playing ? 0 : 40);
    return () => clearTimeout(t);
  }, [boot, s, playing]);

  useEffect(() => {
    if (!boot) return;
    const ids = [s.target].filter((x): x is string => !!x && !names[x]);
    if (ids.length) run('lineage', { ids }).then((rows) => setNames((n) => ({ ...n, ...Object.fromEntries(rows.map((r) => [r.id, r.name])) })));
  }, [boot, s.target]);
  useEffect(() => {
    if (!boot) return;
    (async () => {
      const order = [s.start, ...(s.compare ? [s.compare] : [])];
      const rows = await run('lineage', { ids: order });
      rows.sort((a, b) => (order.includes(a.id) ? order.indexOf(a.id) : 99) - (order.includes(b.id) ? order.indexOf(b.id) : 99));
      const intervals = (await run('intervals', { ids: rows.map((r) => r.id) })) as Interval[];
      setTracks({ rows: rows.map((r) => ({ id: r.id, name: r.name })), intervals });
      setNames((n) => ({ ...n, ...Object.fromEntries(rows.map((r) => [r.id, r.name])) }));
    })();
  }, [boot, s.start, s.compare]);

  useEffect(() => {
    if (!playing || !boot) return;
    const t = setInterval(() => update((p) => {
      const d = addDays(p.asOf, 21);
      if (d > boot.corpus[1]) { setPlaying(false); return p; }
      return { ...p, asOf: d };
    }), 90);
    return () => clearInterval(t);
  }, [playing, boot]);

  const nm = (id: string) => names[id] ?? (id === s.start && view?.startName) ?? id;
  const human = (t: string) => t.replace(/'?(ent_[a-z0-9_]+)'?/g, (_m, id) => nm(id)).replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (_m, d) => fmtDate(d));
  const milestonesSorted = useMemo(() => [...new Set((boot?.milestones ?? []).map((m) => m.effective_date).filter(Boolean))].sort(), [boot]);
  const jump = (dir: 1 | -1) => {
    const list = dir > 0 ? milestonesSorted.filter((d) => d > s.asOf) : milestonesSorted.filter((d) => d < s.asOf).reverse();
    if (list.length) update({ asOf: list[0] });
  };

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') { if (e.key === 'Escape') (e.target as HTMLElement).blur(); return; }
      if (e.key === 'ArrowLeft') update({ asOf: addDays(s.asOf, -1) });
      else if (e.key === 'ArrowRight') update({ asOf: addDays(s.asOf, 1) });
      else if (e.key === '[') jump(-1);
      else if (e.key === ']') jump(1);
      else if (e.key === 'b' && s.mode === 'manual' && s.moves.length) back();
      else if (e.key === '/') { e.preventDefault(); searchRef.current?.focus(); }
      else if (e.key === 'c') { setPanelOpen(true); setPanel('console'); }
      else if (e.key === '?') setKeysOpen((x) => !x);
      else if (e.key === 'Escape') { setKeysOpen(false); setGraphFull(false); }
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });

  const trailIds = () => (s.mode === 'manual' ? s.moves : (view?.trail ?? []).map((h) => h.edge_id));
  const stepTo = (m: EdgeRow) => update({ mode: 'manual', moves: [...trailIds(), m.edge_id], concluded: false }, true);
  const back = () => update({ mode: 'manual', moves: trailIds().slice(0, -1), concluded: false }, true);
  const pickScenario = (id: string) => { update(fromScenario(SCENARIOS.find((x) => x.id === id)!, 'walk'), true); setFound(null); };
  const doSearch = async (q: string) => {
    if (!q.trim() || !boot) return;
    const r = await new Walker(engine, s.asOf, 10, named).find(q);
    if (r.candidates.length === 1) choose(r.candidates[0].id); else setFound(r.candidates as any);
  };
  const choose = (id: string) => {
    update((p) => ({ ...p, scenario: null, start: id, qtype: 'ultimate_owner', target: null, compare: null, mode: 'guided', moves: [], concluded: false, budget: 10, tampered: [] }), true);
    setFound(null); setSearch('');
  };
  const toggleTamper = (evId: string) => update((p) => ({
    ...p, tampered: p.tampered.includes(evId) ? p.tampered.filter((x) => x !== evId) : [...p.tampered, evId],
    mode: 'manual', moves: p.mode === 'manual' ? p.moves : (view?.trail ?? []).map((h) => h.edge_id), concluded: true,
  }), true);

  if (bootErr) return <div className="booterr"><h1>Switchback</h1><p>Relate failed to start in this browser: {bootErr}</p></div>;

  const walkTab = s.tab === 'walk' || s.tab === 'guided';
  const v = view;
  const verdict = v?.verdict ?? null;
  const vinfo = verdict ? VERDICT[verdict] : null;
  const ok = verdict === 'VERIFIED' || verdict === 'LISTED';
  const listedStart = !isEntityId(s.start);
  const listing = v?.trail[0]?.type === 'LISTED_IN' ? v.trail[0] : null;
  const refusedIdx = v && !ok && v.refusals.length
    ? v.trail.findIndex((h) => h.status !== 'completed' || s.tampered.includes(h.evidence_id) || !CONTROLLING.includes(h.control_type)) : -1;
  const refusedHop = refusedIdx >= 0 ? refusedIdx : null;
  // A hop is checked on its own: completed, controlling (or a current listing), filing untouched. A claim can fail
  // ("owned by Disney?") while every hop on the path is sound, so the count never hangs on the final verdict.
  const hopGood = (h: { type?: string; status: string; control_type: string; evidence_id: string }) =>
    !s.tampered.includes(h.evidence_id) && (h.type === 'LISTED_IN' || (h.status === 'completed' && CONTROLLING.includes(h.control_type)));
  const goodHops = (v?.trail ?? []).map((h, i) => i !== refusedHop && hopGood(h));
  const verifiedHops = goodHops.filter(Boolean).length;
  // The answer in one line, before the verdict chip: what a reader wants first.
  const notOwner = verdict === 'NO_QUALIFYING_PATH' && !!v?.ownerOnDate;
  const answerLine = !v || !verdict ? null
    : s.qtype === 'is_owned_by' && ok ? `Yes. ${nm(s.target ?? '')} owned it on ${fmtDate(s.asOf)}.`
    : notOwner ? `No. ${v.ownerOnDate!.name.replace(/\.$/, '')} owned it on ${fmtDate(s.asOf)}.`
    : ok ? `${v.here.name.replace(/\.$/, '')}.`
    : null;
  const citation = v && ok ? [
    `${questionText(s, nm)} **${v.here.name}**. ${verdict === 'LISTED' ? 'Listed (SEC Exhibit 21)' : 'Verified'} by Switchback: ${location.href}`,
    ...v.trail.map((h, i) => h.type === 'LISTED_IN'
      ? `${i + 1}. ${nm(h.from)} LISTED_IN ${h.to_name}'s Exhibit 21 for ${h.valid_from} (current until ${h.valid_to}), accession ${h.evidence_id}`
      : `${i + 1}. ${nm(h.from)} OWNED_BY ${h.to_name} (${h.control_type}, ${h.valid_from} → ${h.valid_to ?? 'open'}), evidence ${h.evidence_id}`),
  ].join('\n') : '';
  const moves = (v?.edges ?? []).filter((e) => e.steppable && (s.mode === 'manual' || e.dir === 'out'));
  const extraRefusals = v ? v.refusals.filter((r) => !(v.reason || '').startsWith(r)) : [];
  const nearest = boot ? [...boot.milestones].filter((m) => m.effective_date)
    .sort((a, b) => Math.abs(Date.parse(a.effective_date) - Date.parse(s.asOf)) - Math.abs(Date.parse(b.effective_date) - Date.parse(s.asOf)))[0] : null;
  const hop = v && hopSel != null ? v.trail[hopSel] ?? null : null;

  return (
    <div className="frame">
    <Sidebar tab={s.tab} walkHref={toHash({ ...s, tab: 'walk' })} live={!!boot} version={boot?.version}
      sub={walkTab ? { active: panelOpen ? panel : null, onPick: (k) => { if (panelOpen && panel === k) setPanelOpen(false); else { setPanel(k as PanelTab); setPanelOpen(true); } } } : undefined} />
    <div className={'shell' + (panelOpen && walkTab ? '' : ' nopanel')}>
      <header className="legendbar">
        <a className="brand" href="#/" title="Back to the start page">
          <svg width="20" height="20" viewBox="0 0 30 30" aria-hidden><path d="M4 27 L24 21 L6 15 L24 9 L10 3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <b>Switchback</b>
        </a>
        {walkTab && <div className="legend" aria-label="Legend">
          <span className="lgh">LEGEND</span>
          <span className="lg-ent"><i className="lg-box" />Entity</span>
          <span className="lg-ent"><i className="lg-box cur" />Here</span>
          <span><i className="lg-line ok" />VERIFIED</span>
          <span><i className="lg-line listed" />LISTED</span>
          <span className="lg-more"><i className="lg-line ink" />OWNED_BY</span>
          <span className="lg-x"><i className="lg-line warn" />INTENDED</span>
          <span className="lg-x"><i className="lg-line bad" />REFUSED</span>
          <span className="lg-more"><i className="lg-line ghost" />LEGAL MOVE</span>
        </div>}
        {!walkTab && <span className="crumb">{({ check: 'Check a claim', deals: 'Follow a deal', filings: 'SEC filings', replay: 'Agent replay', query: 'Cypher console' } as Record<string, string>)[s.tab] ?? ''}</span>}
        {walkTab && <span className="pill" title="Each hop checked on its own: completed, controlling, filing hash unchanged"><b className="mono">{verifiedHops}/{v?.trail.length ?? 0}</b> hops verified</span>}
        <span className="spacer" />
        <button className="counter mono" onClick={() => { setPanelOpen(true); setPanel('console'); }} title="Open the Relate console (c)">
          <i className={'dot' + (boot ? ' live' : '')} />{boot ? <>RELATE {boot.version}<span className="wide"> · WASM</span> · {count} stmts</> : 'STARTING RELATE…'}
        </button>
        <nav className="seg" aria-label="Views">
          <a className={walkTab ? 'on' : ''} href={toHash({ ...s, tab: 'walk' })}>Walk</a>
          <a className={s.tab === 'check' ? 'on' : ''} href="#/check">Check a claim</a>
          <a className={s.tab === 'deals' ? 'on' : ''} href="#/deals">Follow a deal</a>
          <a className={s.tab === 'filings' ? 'on' : ''} href="#/filings">SEC filings</a>
          <a className={s.tab === 'replay' ? 'on' : ''} href={toHash({ ...s, tab: 'replay' })}>Agent replay</a>
          <a className={s.tab === 'query' ? 'on' : ''} href="#/query">Cypher</a>
        </nav>
        <button className="ghostbtn" onClick={() => setKeysOpen(true)} title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">⌨</button>
        {walkTab && <button className="ghostbtn" onClick={() => setPanelOpen(!panelOpen)}>{panelOpen ? '▶ Hide panel' : '◀ Show panel'}</button>}
      </header>

      <main className="maincontents">
      {s.tab === 'query' ? <Query ready={!!boot} /> : s.tab === 'check' ? <Check ready={!!boot} /> : s.tab === 'deals' ? <Deals ready={!!boot} /> : s.tab === 'filings' ? <Filings ready={!!boot} /> : s.tab === 'replay' ? <Replay name={nm} /> : (
        <section className="canvasarea">
          <div className="qcard">
            <div className="qkicker mono">{s.scenario ? `scenario · ${s.scenario}` : `question · ${s.qtype}`}</div>
            <h1 className="qline">{boot ? questionText(s, nm) : 'Starting Relate…'}</h1>
            {answerLine && <p className={'answer' + (notOwner ? ' no' : ok ? ' yes' : '')}>{answerLine}</p>}
            {!v && <div className="ph" aria-hidden="true"><p className="answer">&nbsp;</p><div className="vline"><span className="vbadge">&nbsp;</span><span className="vtext">&nbsp;<br />&nbsp;</span></div></div>}
            {vinfo && (
              <div className={'vline ' + (notOwner ? 'NOT_OWNER' : verdict)}>
                <span className="vbadge">{notOwner ? '✗ NOT THE OWNER' : verdict === 'NO_QUALIFYING_PATH' && v?.reason.includes('is at the top of the chain') ? '▲ TOP OF CHAIN' : `${vinfo.icon} ${vinfo.label}`}</span>
                <span className="vtext">
                  {verdict === 'LISTED' && listing && <><b>{v!.here.name}</b>{v!.trail.length > 1 ? ' is at the top of the chain.' : ` listed it in its Exhibit 21 for ${listing.valid_from}, its current list on this date.`} {v!.trail.length > 1 ? `The first hop is the group's own list; the ${v!.trail.length - 1} above it are verified. ` : ''}A listing proves the company was in the group, not the chain of parents in between.</>}
                  {verdict === 'VERIFIED' && <><b>{v!.here.name}</b>{s.qtype === 'is_owned_by' ? ' is in the chain.' : s.qtype === 'direct_owner' ? ' was the direct owner.' : ' is at the top of the chain.'} {v!.trail.length} hop{v!.trail.length === 1 ? '' : 's'}, each backed by a filing.</>}
                  {notOwner && <>The verified path from {nm(s.start)} on this date ends at <b>{v!.ownerOnDate!.name.replace(/\.$/, '')}</b>, and {nm(s.target ?? '')} is not on it. Every hop is backed by a filing.</>}
                  {verdict === 'NO_QUALIFYING_PATH' && !notOwner && <>{human(v!.reason || v!.refusals.at(-1) || '')}</>}
                  {verdict === 'SEARCH_INCOMPLETE' && <>{human(v!.reason)}{v!.reason.includes('not a negative') ? '' : '. Not a negative answer: the walk stopped early.'}</>}
                </span>
              </div>
            )}
            {!vinfo && v && <div className="vline pending"><span className="vbadge">… WALKING</span><span className="vtext">Pick a move or conclude. Hops {v.hops}/{v.budget}.</span></div>}
            {extraRefusals.length > 0 && <div className="refusal">✗ Verifier refused: {extraRefusals.map(human).join('; ')}</div>}
            {v?.gap && (v.gap.before || v.gap.after || v.gap.verified) && (
              <div className="gapjump">
                {v.gap.before && <button onClick={() => update({ asOf: v.gap!.before!.lastDay })}>⟨ {fmtDate(v.gap.before.lastDay)}: {v.gap.before.group}</button>}
                {v.gap.after && <button onClick={() => update({ asOf: v.gap!.after!.firstDay })}>{fmtDate(v.gap.after.firstDay)}: {v.gap.after.group} ⟩</button>}
                {v.gap.verified && <button className="primary" onClick={() => choose(v.gap!.verified!.id)}>Walk {v.gap.verified.name} instead (hand-checked) →</button>}
              </div>
            )}
            {v?.invalidMove && <div className="refusal">✗ Move {v.invalidMove.index + 1} is not legal on {s.asOf}: the date change removed it.</div>}
            {!listedStart && gt && verdict && s.qtype !== 'direct_owner' && <div className="xcheck mono">cross-check · SHORTEST 1 → {gt.top_name} ({gt.node_ids.length - 1} hop{gt.node_ids.length === 2 ? '' : 's'})</div>}
            {!listedStart && !gt && verdict && boot && <div className="xcheck mono">cross-check · SHORTEST 1 → no controlling chain on this date</div>}
            <div className="datebar">
              <button onClick={() => jump(-1)} title="Previous deal date ([)">⟨ deal</button>
              <button onClick={() => update({ asOf: addDays(s.asOf, -1) })} title="One day earlier (←)">−1d</button>
              <input type="date" className="mono" value={s.asOf} min={listedStart ? '2015-12-31' : boot?.corpus[0]} max={listedStart ? '2027-12-31' : boot?.corpus[1]} onChange={(e) => e.target.value && update({ asOf: e.target.value })} aria-label="As-of date" />
              <button onClick={() => update({ asOf: addDays(s.asOf, 1) })} title="One day later (→)">+1d</button>
              <button onClick={() => jump(1)} title="Next deal date (])">deal ⟩</button>
              {ok && <button onClick={() => navigator.clipboard.writeText(citation).then(() => { setToast('Citation copied, with a link to this exact view'); setTimeout(() => setToast(''), 2500); })}>Copy citation</button>}
            </div>
            <Words terms={[T.hop, T.verified, T.listed, T.date, T.hash]} />
          </div>

          <div className={'canvaswrap' + (graphFull ? ' fullgraph' : '')} role={graphFull ? 'dialog' : undefined} aria-label={graphFull ? 'The walk, full screen' : undefined}>
          {graphFull && <div className="fullhead"><b>{boot ? questionText(s, nm) : ''}</b>{answerLine && <span className={notOwner ? 'no' : ok ? 'yes' : ''}>{answerLine}</span>}<button onClick={() => setGraphFull(false)}>Close (Esc)</button></div>}
          <div className="floating zoomctl">
            <button onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))} aria-label="Zoom in">+</button>
            <button onClick={() => setZoom((z) => Math.max(0.5, z - 0.15))} aria-label="Zoom out">−</button>
            <button onClick={() => setZoom(1)} aria-label="Reset zoom" title="Reset zoom">↺</button>
            <button onClick={() => setGraphFull((x) => !x)} aria-label={graphFull ? 'Close full screen' : 'Open the graph full screen'} title={graphFull ? 'Close full screen (Esc)' : 'Open the graph full screen'}>{graphFull ? '✕' : '⤢'}</button>
          </div>

          <div className="canvasscroll" tabIndex={0} aria-label="The walk">
            <div className="canvasinner" style={{ height: `${zoom * 100}%`, width: `${zoom * 100}%` }}>
              {v ? <PathCanvas start={s.start} startName={nm(s.start)} trail={v.trail} edges={v.edges} verdict={verdict} refusedHop={refusedHop} asOf={s.asOf}
                onStep={stepTo} onPickHop={(i) => { setHopSel(i); setPanel('evidence'); setPanelOpen(true); }} selectedHop={hopSel} /> : <div className="skeleton mono">hydrating relate :memory: …</div>}
            </div>
          </div>

          <div className="floating movebar">
            <span className="seg small">
              <button className={s.mode === 'guided' ? 'on' : ''} onClick={() => update({ mode: 'guided', moves: [], concluded: false }, true)}>Auto walk</button>
              <button className={s.mode === 'manual' ? 'on' : ''} onClick={() => update({ mode: 'manual', moves: v?.trail.map((h) => h.edge_id) ?? [], concluded: false }, true)}>Walk it yourself</button>
            </span>
            {!ok && moves.slice(0, 5).map((m) => (
              <button key={m.edge_id} className={'move ' + moveKind(m)} onClick={() => stepTo(m)}>{m.dir === 'out' ? '↑' : '↓ owns'} {m.to_name}{m.status !== 'completed' ? ' · intended' : ''}</button>
            ))}
            {s.mode === 'manual' && s.moves.length > 0 && <button onClick={back} title="b">← Back</button>}
            {s.mode === 'manual' && !s.concluded && v && <button className="primary" onClick={() => update({ concluded: true }, true)}>Conclude: {v.here.name}</button>}
          </div>

          <div className="floating searchbox">
            {found && (
              <div className="disambig">
                <div className="muted small">{found.length ? `“${search}” matches ${found.length}. Pick one:` : `Nothing in the reviewed dataset matches “${search}”.`}</div>
                {found.map((c) => <button key={c.id} onClick={() => choose(c.id)}><span>{c.name}</span><span className="mono muted small">{c.kind}</span></button>)}
                <a className="small" href={`#/filings?q=${encodeURIComponent(search)}`}>Search “{search}” in 5,183 SEC-listed companies →</a>
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); doSearch(search); }}>
              <input ref={searchRef} value={search} onChange={(e) => { setSearch(e.target.value); if (!e.target.value) setFound(null); }} placeholder="Search companies: Fox, CNN, FX, NBCUniversal…" aria-label="Search companies" />
              <kbd>/</kbd>
            </form>
          </div>

          </div>

          <div className={'timelinedock' + (timelineOpen ? '' : ' closed')}>
            <div className="dockhead">
              <button className="ghostbtn" onClick={() => setTimelineOpen(!timelineOpen)}>{timelineOpen ? '▾' : '▸'} Ownership over time</button>
              <button className={'ghostbtn' + (playing ? ' on' : '')} onClick={() => { if (!playing && boot && s.asOf >= boot.corpus[1]) update({ asOf: boot.corpus[0] }); setPlaying(!playing); }}>{playing ? '❚❚ pause' : '▶ play'}</button>
              <span className="muted small">bars = OWNED_BY intervals, coloured by owner · hatched = signed, not closed</span>
              <span className="spacer" />
              {nearest && <span className="small muted">{nearest.name}: <button className="link" onClick={() => update({ asOf: addDays(nearest.effective_date, -1) })}>day before</button> · <button className="link" onClick={() => update({ asOf: nearest.effective_date })}>closing day</button></span>}
              {boot && !s.compare && <button className="link small" onClick={() => update({ compare: s.start === 'ent_fx' ? 'ent_fox_news' : 'ent_fx' })}>+ compare {s.start === 'ent_fx' ? 'Fox News' : 'FX'}</button>}
            </div>
            {timelineOpen && boot && <Tracks corpus={boot.corpus} rows={tracks.rows} intervals={tracks.intervals} asOf={s.asOf} milestones={boot.milestones}
              trailEdges={new Set(v?.trail.map((h) => h.edge_id) ?? [])} onPick={(d) => update({ asOf: d })} />}
          </div>
        </section>
      )}
      </main>

      {panelOpen && walkTab && (
        <aside className="panel">
          <nav className="ptabs" role="tablist">
            {([['evidence', 'Evidence'], ['questions', 'Questions'], ['console', 'Console'], ['about', 'About']] as [PanelTab, string][]).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={panel === k} className={panel === k ? 'on' : ''} onClick={() => setPanel(k)}>{l}</button>
            ))}
          </nav>
          <div className="pbody">
            {panel === 'evidence' && (
              <>
                <div className="sectionhead"><h2>Walk</h2><span className="muted small">Click a hop to read its filing.</span></div>
                {v && v.trail.length === 0 && <p className="muted small">No hops yet. {s.mode === 'manual' ? 'Pick a legal move on the canvas.' : ''}</p>}
                {v?.trail.map((h, i) => (
                  <button key={h.edge_id + i} className={'card' + (hopSel === i ? ' sel' : '') + (refusedHop === i ? ' refused' : '')} onClick={() => setHopSel(i)}>
                    <span className="mono muted small">hop {i + 1} · {h.edge_id} · {h.execute_ms != null ? `${h.execute_ms.toFixed(2)} ms` : ''}</span>
                    <span className="ctitle">{nm(h.from)} → {h.to_name}</span>
                    <span className="muted small">{h.status === 'completed' ? h.control_type.replace('_', ' ') : 'intended (signed, not closed)'} · {h.valid_from} → {h.valid_to ?? 'open'}</span>
                  </button>
                ))}
                <Passage hop={hop} index={hopSel} walker={v?.walker ?? null}
                  tampered={!!hop && s.tampered.includes(hop.evidence_id)} onTamper={() => hop && toggleTamper(hop.evidence_id)} />
                {hop && (
                  <div className="cypherbox">
                    <button className="link small" onClick={() => setShowCypher(!showCypher)}>{showCypher ? 'hide' : 'show'} the Cypher Relate ran for this hop</button>
                    {showCypher && <pre className="cypher">{Q.step}{'\n\n// params ' + JSON.stringify({ id: hop.from, edge_id: hop.edge_id, as_of: s.asOf })}</pre>}
                  </div>
                )}
                <EvidenceTable trail={v?.trail ?? []} walker={v?.walker ?? null} refusedHop={refusedHop} good={goodHops} selected={hopSel}
                  onPick={setHopSel} tampered={s.tampered} names={nm} />
              </>
            )}
            {panel === 'questions' && (
              <>
                <div className="sectionhead"><h2>Questions</h2><span className="muted small">Each one is a shareable link.</span></div>
                {SCENARIOS.filter((x) => x.chip).map((c) => (
                  <button key={c.id} className={'card' + (s.scenario === c.id ? ' sel' : '')} onClick={() => pickScenario(c.id)}>
                    <span className="mono muted small">{c.id} · {c.as_of}</span>
                    <span className="ctitle">{c.chip}</span>
                    <span className="muted small">{c.label} · expect {c.expect.replace(/_/g, ' ').toLowerCase()}</span>
                  </button>
                ))}
              </>
            )}
            {panel === 'console' && <Inspector open inline />}
            {panel === 'about' && <About boot={boot} />}
          </div>
        </aside>
      )}
      {keysOpen && <Keys onClose={() => setKeysOpen(false)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
    </div>
  );
}

const KEYS: [string, string][] = [['← →', 'one day earlier / later'], ['[ ]', 'previous / next deal date'], ['b', 'back one hop (when walking yourself)'],
  ['/', 'search companies'], ['c', 'open the Relate console'], ['?', 'show or hide this list'], ['Esc', 'close']];

function Keys({ onClose }: { onClose: () => void }) {
  return (
    <div className="keysback" onClick={onClose}>
      <div className="keys" role="dialog" aria-label="Keyboard shortcuts" onClick={(e) => e.stopPropagation()}>
        <div className="sectionhead"><h3>Keyboard shortcuts</h3><button className="link" onClick={onClose}>close</button></div>
        <table><tbody>{KEYS.map(([k, d]) => <tr key={k}><td><kbd>{k}</kbd></td><td>{d}</td></tr>)}</tbody></table>
      </div>
    </div>
  );
}

function About({ boot }: { boot: Boot | null }) {
  return (
    <div className="about">
      <div className="sectionhead"><h2>How to read this</h2></div>
      <p><b>A question</b> names a company and a date. The answer is a walk up <code>OWNED_BY</code> edges, one hop at a time, drawn as a trail that zig-zags upward.</p>
      <p><b>Each hop must be legal on that date.</b> An interval covers a day when <code>valid_from ≤ day &lt; valid_to</code>. On the closing day the new owner holds it.</p>
      <p><b>Each hop must have evidence.</b> Every edge points at a passage from an SEC filing. Its SHA-256 is recomputed here and compared with the hash committed to the repository.</p>
      <p><b>Three verdicts.</b> ✓ VERIFIED: a full chain with evidence. ⚠ NO QUALIFYING PATH: no legal chain in this reviewed dataset, which is not the same as “never”. ⏸ SEARCH INCOMPLETE: the hop budget ran out.</p>
      <p><b>Traps.</b> Signed but unclosed deals (amber) can be walked but never verify. Minority stakes never answer “owner”.</p>
      <p><b>Live, not canned.</b> Relate's WebAssembly build runs in a worker in this tab, loads <code>seed.cypher</code> into memory, and answers every query read-only. The Console tab shows each statement.</p>
      <p className="muted small">Keys: ← → one day · [ ] deal dates · b back · / search · c console · ? all shortcuts.</p>
      {boot && <p className="mono small muted">{boot.stats.entities} entities · {boot.stats.owned_by} intervals · {boot.stats.evidence} filing passages · window {boot.corpus[0]} → {boot.corpus[1]}</p>}
      <p className="small"><a href="https://github.com/Genziitian/switchback">Source on GitHub</a></p>
    </div>
  );
}
