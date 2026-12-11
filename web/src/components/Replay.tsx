// Agent replay: recorded benchmark runs (bench/replay.json), shown move by move.
// Nothing here calls a model. "Re-verify live" opens the model's exact trail in the Walk view,
// where Relate (WASM) and the same verifier check it again in this tab.
import { useEffect, useMemo, useState } from 'react';
import { VERDICT } from '../lib/colors';
import { fmtDate } from '../lib/state';

type Score = { n: number; of: number };
type Move = { at: string; action: string; edge_id?: string | null; answer?: string | null; reason?: string | null; refused?: boolean };
type Sys = {
  answer: string | null; evidence_ids: string[]; correct: boolean; evidence_valid: boolean | null; invented: boolean;
  tokens: { input: number; output: number }; seconds: number;
  verdict?: keyof typeof VERDICT; trail?: string[]; moves?: Move[]; refusals?: string[]; reason?: string;
  cypher?: string | null; error?: string | null; shown?: string[];
};
type Question = {
  id: string; family: string; question: string; start: string; as_of: string; qtype: string; target: string | null;
  expect: string; expect_answer: string | null; systems: Record<string, Sys>;
};
type ReplayData = {
  meta: { model: string; provider: string; started: string; questions: number; systems: string[] };
  labels: Record<string, string>; names: Record<string, string>; summary: Record<string, Record<string, Record<string, Score>>>;
  tokens: Record<string, { input: number; output: number }>; questions: Question[];
};

const FAMILIES: Record<string, string> = { A: 'Split outcomes', B: 'Date flips', C: 'Multi-hop', D: 'Traps', E: 'Honest negatives' };
const frac = (s?: Score) => (s && s.of ? `${s.n}/${s.of}` : '–');
const pct = (s?: Score) => (s && s.of ? Math.round((100 * s.n) / s.of) : null);

function liveLink(q: Question, trail: string[]): string {
  const p = new URLSearchParams({ start: q.start, q: q.qtype, d: q.as_of });
  if (q.target) p.set('target', q.target);
  p.set('t', trail.join(','));
  p.set('c', '1');
  return `#/walk?${p.toString().replace(/%2C/g, ',')}`;
}

export function Replay({ name: fallback }: { name: (id: string) => string }) {
  const [data, setData] = useState<ReplayData | null>(null);
  const name = (id: string) => data?.names?.[id] ?? fallback(id);
  const [err, setErr] = useState('');
  const [sel, setSel] = useState<string | null>(() => new URLSearchParams(location.hash.split('?')[1] ?? '').get('r'));

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}replay.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setData)
      .catch((e) => setErr(String(e)));
  }, []);

  const systems = data?.meta.systems ?? [];
  const pick = (id: string) => { setSel(id); history.replaceState(null, '', `#/replay?r=${id}`); };
  // Default: a question where Switchback is right and a baseline is confidently wrong.
  const q = useMemo(() => {
    if (!data) return null;
    const byId = data.questions.find((x) => x.id === sel);
    if (byId) return byId;
    const telling = data.questions.filter((x) => x.systems.walker?.correct && systems.some((s) => s !== 'walker' && !x.systems[s]?.correct));
    // Prefer a confident wrong answer (an entity asserted, and wrong) over a mere abstention.
    const confident = telling.filter((x) => systems.some((s) => s !== 'walker' && !x.systems[s]?.correct && x.systems[s]?.answer));
    return confident.find((x) => !x.systems.cypher?.correct) ?? confident[0] ?? telling[0] ?? data.questions[0];
  }, [data, sel, systems]);

  if (err) return <div className="replay"><h1 className="replayh">Agent replay</h1><p className="muted">No recorded runs in this build ({err}).</p></div>;
  if (!data || !q) return <div className="replay"><h1 className="replayh">Agent replay</h1><p className="muted">Loading recorded runs…</p></div>;

  return (
    <div className="replay arena">
      <header className="arenahead">
        <h1 className="replayh">Agent replay</h1>
        <p>
          <b>{data.meta.questions} frozen questions × {systems.length} systems, same model</b> (<code>{data.meta.model}</code>), same scorer.
          Recorded {data.meta.started.slice(0, 8).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')} with <code>python -m bench.run_eval</code>. Nothing on this page calls a model.
        </p>
      </header>

      <table className="scoretable">
        <thead><tr><th>System</th><th>Correct</th><th>Evidence valid</th><th>Invented ids</th><th>Honest negatives</th><th className="mono">Tokens in/out</th></tr></thead>
        <tbody>
          {systems.map((s) => {
            const a = data.summary[s]?.all ?? {};
            return (
              <tr key={s} className={s === 'walker' ? 'ours' : ''}>
                <td>{data.labels[s]}</td>
                <td><Bar s={a.correct} /></td>
                <td><Bar s={a.evidence_valid} /></td>
                <td className="mono">{frac(a.invented)}</td>
                <td className="mono">{frac(a.abstained_ok)}</td>
                <td className="mono small">{data.tokens[s]?.input}/{data.tokens[s]?.output}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="muted small">Evidence valid: an asserted answer cites exactly the SEC passages of the true path. Switchback's answer counts only when the verifier said VERIFIED.</p>

      <div className="arenabody">
        <nav className="qlist" aria-label="Benchmark questions">
          {Object.entries(FAMILIES).map(([f, label]) => (
            <div key={f}>
              <div className="qfam mono">{f} · {label}</div>
              {data.questions.filter((x) => x.family === f).map((x) => (
                <button key={x.id} className={'qrow' + (x.id === q.id ? ' on' : '')} onClick={() => pick(x.id)} title={x.question}>
                  <span className="mono">{x.id}</span>
                  <span className="dots">{systems.map((s) => <i key={s} className={x.systems[s]?.correct ? 'ok' : 'bad'} title={`${data.labels[s]}: ${x.systems[s]?.correct ? 'correct' : 'wrong'}`} />)}</span>
                </button>
              ))}
            </div>
          ))}
          <p className="muted small">dots: {systems.map((s) => data.labels[s]).join(' · ')}</p>
        </nav>

        <section className="qdetail">
          <div className="qkicker mono">{q.id} · {FAMILIES[q.family]} · {fmtDate(q.as_of)}</div>
          <h2 className="qh">{q.question}</h2>
          <p className="small muted">Expected: <b>{q.expect === 'VERIFIED' ? name(q.expect_answer ?? '') : 'no qualifying path in this dataset'}</b></p>
          <div className="cols">
            {systems.map((s) => <SystemCard key={s} id={s} label={data.labels[s]} q={q} r={q.systems[s]} name={name} />)}
          </div>
        </section>
      </div>
    </div>
  );
}

function Bar({ s }: { s?: Score }) {
  const p = pct(s);
  return <span className="bar mono"><i style={{ width: `${p ?? 0}%` }} />{frac(s)}</span>;
}

function SystemCard({ id, label, q, r, name }: { id: string; label: string; q: Question; r?: Sys; name: (id: string) => string }) {
  if (!r) return <div className="syscard"><h3 className="syshead">{label}</h3><p className="muted">not run</p></div>;
  const v = r.verdict ? VERDICT[r.verdict] : null;
  return (
    <div className={'syscard ' + (r.correct ? 'right' : 'wrong')}>
      <h3 className="syshead">{label}</h3>
      <div className="answer">
        <span className={'vbadge ' + (r.correct ? 'okb' : 'badb')}>{r.correct ? '✓ right' : '✗ wrong'}</span>{' '}
        {r.answer ? <b>{name(r.answer)}</b> : <span className="muted">no entity asserted</span>}
        {r.invented && <span className="vbadge badb"> invented id</span>}
      </div>
      {r.answer && <div className="small">Evidence: {r.evidence_valid ? <span className="okt">exactly the true path's filings</span> : <span className="badt">does not match the true path ({r.evidence_ids.length ? r.evidence_ids.join(', ') : 'none cited'})</span>}</div>}

      {id === 'walker' && (
        <>
          {v && <div className="small" style={{ color: v.color }}>{v.icon} {v.label}</div>}
          <ol className="moves">
            {(r.moves ?? []).map((m, i) => (
              <li key={i} className={m.refused ? 'refused' : m.action}>
                <span className="mono">{m.action === 'step' ? `step ${m.edge_id}` : m.action === 'conclude' ? `conclude ${name(m.answer ?? '')}` : m.action}</span>
                {m.refused && <span className="badt"> refused: not a legal move here</span>}
                {m.reason && <div className="why">“{m.reason}”</div>}
              </li>
            ))}
          </ol>
          {(r.refusals ?? []).map((x, i) => <div key={i} className="refusal">✗ Verifier refused: {x}</div>)}
          {r.trail?.length
            ? <a className="livebtn" href={liveLink(q, r.trail)}>Re-verify this walk live in Relate →</a>
            : r.verdict === 'NO_QUALIFYING_PATH' && <p className="small muted">The model abstained; the engine's exhaustive search confirmed no qualifying path before this was reported.</p>}
        </>
      )}
      {id === 'cypher' && (
        <>
          {r.cypher ? <pre className="cypher mono">{r.cypher}</pre> : <p className="muted small">no query</p>}
          {r.error && <div className="refusal">{r.error}</div>}
        </>
      )}
      {id === 'passages' && <p className="small muted">Shown {r.shown?.length ?? 0} passages; cited {r.evidence_ids.length ? r.evidence_ids.join(', ') : 'none'}.</p>}
      <p className="small muted mono">{r.tokens.input}/{r.tokens.output} tokens · {r.seconds}s</p>
    </div>
  );
}
