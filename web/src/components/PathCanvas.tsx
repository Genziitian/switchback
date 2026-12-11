// The walk drawn as a switchback: each hop climbs one terrace, zig-zagging up. Only the walk so far and the legal
// next moves from where you stand are drawn, never the whole graph.
import { ownerColor } from '../lib/colors';
import { CONTROLLING, type Hop, type Verdict } from '../lib/verify';
import type { EdgeRow } from '../lib/walker';

type Props = {
  startName: string; start: string; trail: Hop[]; edges: EdgeRow[]; verdict: Verdict | null; refusedHop: number | null;
  onStep: (e: EdgeRow) => void; onPickHop: (i: number) => void; selectedHop: number | null; asOf: string;
};

const W = 540, ROW = 104, NW = 200, NH = 50;
const short = (s: string, n = 24) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
export const moveKind = (m: EdgeRow) =>
  m.dir === 'in' ? 'down' : m.status !== 'completed' ? 'intended' : m.type === 'LISTED_IN' ? 'up' : !CONTROLLING.includes(m.control_type) ? 'minority' : 'up';

export function PathCanvas({ startName, start, trail, edges, verdict, refusedHop, onStep, onPickHop, selectedHop, asOf }: Props) {
  const nodes = [{ id: start, name: startName }, ...trail.map((h) => ({ id: h.to, name: h.to_name ?? h.to }))];
  const ups = edges.filter((e) => e.steppable && e.dir === 'out').slice(0, 3);
  const showGhosts = !verdict || verdict === 'NO_QUALIFYING_PATH';
  const H = Math.max(300, (nodes.length + (showGhosts && ups.length ? 1 : 0)) * ROW + 30);
  const nx = (i: number) => (i % 2 === 0 ? 20 : W - NW - 20);
  const ny = (i: number) => H - 20 - NH - i * ROW;
  const cur = nodes.length - 1;
  const gy = ny(nodes.length) + 14;
  const gx = (j: number, n: number) => W / 2 - (n * (NW - 30) + (n - 1) * 10) / 2 + j * (NW - 20);
  const curve = (x1: number, y1: number, x2: number, y2: number) => `M${x1},${y1} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2}`;
  return (
    <svg className="trailmap" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="The walk, drawn as a trail climbing from the start entity to its owners">
      <defs>
        <marker id="ah-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--ok)" /></marker>
        <marker id="ah-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--bad)" /></marker>
        <marker id="ah-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--warn)" /></marker>
        <marker id="ah-ink" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--ink)" /></marker>
        <marker id="ah-listed" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--listed)" /></marker>
        <marker id="ah-ghost" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="#a1a1aa" /></marker>
      </defs>
      {trail.map((h, i) => {
        const x1 = nx(i) + NW / 2, y1 = ny(i), x2 = nx(i + 1) + NW / 2, y2 = ny(i + 1) + NH;
        const refused = refusedHop === i;
        const kind = refused ? 'bad' : h.status !== 'completed' ? 'warn' : h.type === 'LISTED_IN' ? 'listed' : verdict === 'VERIFIED' || verdict === 'LISTED' ? 'ok' : 'ink';
        // The S-curve runs below its midpoint on the x1 side, so labels sit above-left or above-right of it, never across it.
        const left = x1 < x2, lx = (x1 + x2) / 2 + (left ? -12 : 12), ly = (y1 + y2) / 2, anchor = left ? 'end' : 'start';
        return (
          <g key={h.edge_id + i} className={'hop ' + kind + (selectedHop === i ? ' sel' : '')} onClick={() => onPickHop(i)}>
            <path d={curve(x1, y1, x2, y2 + 4)} className="hit" />
            <path d={curve(x1, y1, x2, y2 + 4)} className="edge" markerEnd={`url(#ah-${kind})`} />
            <text x={lx} y={ly - 20} textAnchor={anchor} className="elabel">{refused ? '✗ REFUSED' : h.status !== 'completed' ? 'INTENDED' : h.type === 'LISTED_IN' ? 'LISTED_IN · Exhibit 21' : 'OWNED_BY'}</text>
            <text x={lx} y={ly - 7} textAnchor={anchor} className="elabel dim">{h.type === 'LISTED_IN' ? `list of ${h.valid_from} · current to ${h.valid_to}` : `${h.control_type} · ${h.valid_from} → ${h.valid_to ?? 'open'}`}</text>
          </g>
        );
      })}
      {nodes.map((n, i) => {
        const isTop = i === cur && (verdict === 'VERIFIED' || verdict === 'LISTED');
        const c = i ? ownerColor(n.id) : 'var(--ink)';
        return (
          <g key={n.id + i} className={'node' + (i === cur ? ' current' : '') + (isTop ? ' summit' : '')} onClick={() => i > 0 && onPickHop(i - 1)}>
            {i === cur && <rect x={nx(i) - 5} y={ny(i) - 5} width={NW + 10} height={NH + 10} rx={4} className="halo" />}
            <rect x={nx(i)} y={ny(i)} width={NW} height={NH} rx={2} className="box" />
            <rect x={nx(i)} y={ny(i)} width={4} height={NH} fill={c} />
            <text x={nx(i) + 14} y={ny(i) + 20} className="nlabel">{short(n.name)}</text>
            <text x={nx(i) + 14} y={ny(i) + 38} className="nsub">{i === 0 ? `start · ${asOf}` : isTop ? (verdict === 'LISTED' ? (trail.length > 1 ? '▲ top of chain · listed path' : '▲ listing group · LISTED') : '▲ top of chain · verified') : `hop ${i}`}</text>
          </g>
        );
      })}
      {showGhosts && ups.map((m, j) => {
        const x = gx(j, ups.length), k = moveKind(m);
        return (
          <g key={m.edge_id} className={'ghost ' + k} onClick={() => onStep(m)} tabIndex={0} role="button" aria-label={`Step to ${m.to_name}`}
            onKeyDown={(e) => (e.key === 'Enter' ? onStep(m) : null)}>
            <title>{k === 'intended' ? 'Signed but not closed on this date: walkable, the verifier will refuse it' : k === 'minority' ? 'Minority stake: walkable, never answers "owner"' : `Legal move: owned by ${m.to_name} on ${asOf}`}</title>
            <path d={curve(nx(cur) + NW / 2, ny(cur), x + (NW - 30) / 2, gy + NH - 10 + 4)} className="edge" markerEnd="url(#ah-ghost)" />
            <rect x={x} y={gy} width={NW - 30} height={NH - 10} rx={2} className="box" />
            <text x={x + 10} y={gy + 16} className="nsub">{k === 'intended' ? 'intended · won’t verify' : k === 'minority' ? 'minority stake' : m.type === 'LISTED_IN' ? 'listed by ↑ (Exhibit 21)' : 'legal move ↑'}</text>
            <text x={x + 10} y={gy + 32} className="nlabel">{short(m.to_name, 20)}</text>
          </g>
        );
      })}
    </svg>
  );
}
