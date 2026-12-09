// The walk drawn as a switchback trail: each verified hop climbs one terrace, zig-zagging up the slope.
// Only the walk so far and the legal next moves from where you stand are drawn: never the whole graph.
import { ownerColor } from '../lib/colors';
import { CONTROLLING, type Hop, type Verdict } from '../lib/verify';
import type { EdgeRow } from '../lib/walker';

type Props = {
  startName: string; start: string; trail: Hop[]; edges: EdgeRow[]; verdict: Verdict | null; refusedHop: number | null;
  onStep: (e: EdgeRow) => void; onPickHop: (i: number) => void; selectedHop: number | null;
};

const W = 620, ROW = 92, NW = 176, NH = 46;
const short = (s: string, n = 21) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
export const moveKind = (m: EdgeRow) =>
  m.dir === 'in' ? 'down' : m.status !== 'completed' ? 'intended' : !CONTROLLING.includes(m.control_type) ? 'minority' : 'up';

export function PathCanvas({ startName, start, trail, edges, verdict, refusedHop, onStep, onPickHop, selectedHop }: Props) {
  const nodes = [{ id: start, name: startName }, ...trail.map((h) => ({ id: h.to, name: h.to_name ?? h.to }))];
  const legal = edges.filter((e) => e.steppable);
  const ups = legal.filter((m) => m.dir === 'out').slice(0, 4);
  const showGhosts = !verdict || verdict === 'NO_QUALIFYING_PATH';
  const rows = nodes.length + (showGhosts && ups.length ? 1 : 0) + 0.6;
  const H = Math.max(260, rows * ROW + 40);
  const nx = (i: number) => (i % 2 === 0 ? 40 : W - NW - 40);
  const ny = (i: number) => H - 40 - NH - i * ROW;
  const cur = nodes.length - 1;
  const gy = ny(nodes.length);
  const gx = (j: number, n: number) => (W - n * (NW - 20) - (n - 1) * 12) / 2 + j * (NW - 8);
  const trailPath = nodes.map((_, i) => `${i ? 'L' : 'M'}${nx(i) + NW / 2},${ny(i) + NH / 2}`).join(' ');
  return (
    <svg className="trailmap" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="The walk, drawn as a trail climbing from the start entity to its owners">
      <defs>
        <pattern id="topo" width="140" height="140" patternUnits="userSpaceOnUse">
          <path d="M0 70 Q35 40 70 70 T140 70 M0 30 Q35 0 70 30 T140 30 M0 110 Q35 80 70 110 T140 110" fill="none" stroke="var(--contour)" strokeWidth="1" />
        </pattern>
        <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke" /></marker>
      </defs>
      <rect width={W} height={H} fill="url(#topo)" />
      <text x={W - 12} y={H - 12} textAnchor="end" className="altitude">trailhead</text>
      {nodes.length > 1 && <path d={trailPath} className={'trailline ' + (verdict === 'VERIFIED' ? 'ok' : '')} />}
      {trail.map((h, i) => {
        const mx = (nx(i) + nx(i + 1) + NW) / 2, my = (ny(i) + ny(i + 1) + NH) / 2;
        const refused = refusedHop === i;
        return (
          <g key={h.edge_id + i} className={'hoptag' + (selectedHop === i ? ' sel' : '') + (refused ? ' refused' : '')} onClick={() => onPickHop(i)}>
            <rect x={mx - 74} y={my - 13} width={148} height={26} rx={13} />
            <text x={mx} y={my + 4} textAnchor="middle">{refused ? '✗ ' : ''}hop {i + 1} · {h.control_type.replace('_', ' ')}{h.status !== 'completed' ? ' · intended' : ''}</text>
          </g>
        );
      })}
      {nodes.map((n, i) => {
        const isTop = i === cur && verdict === 'VERIFIED';
        return (
          <g key={n.id + i} className={'node' + (i === cur ? ' current' : '') + (isTop ? ' summit' : '')} onClick={() => i > 0 && onPickHop(i - 1)}>
            <rect x={nx(i)} y={ny(i)} width={NW} height={NH} rx={10} style={{ stroke: i ? ownerColor(n.id) : 'var(--ink)' }} />
            <circle cx={nx(i) + 18} cy={ny(i) + NH / 2} r={11} style={{ fill: i ? ownerColor(n.id) : 'var(--ink)' }} />
            <text x={nx(i) + 18} y={ny(i) + NH / 2 + 4} textAnchor="middle" className="numtext">{isTop ? '▲' : i}</text>
            <text x={nx(i) + 36} y={ny(i) + NH / 2 + 5} className="nodetext">{short(n.name)}</text>
          </g>
        );
      })}
      {showGhosts && ups.map((m, j) => {
        const x = gx(j, ups.length), k = moveKind(m);
        return (
          <g key={m.edge_id} className={'ghost ' + k} onClick={() => onStep(m)} tabIndex={0} role="button" aria-label={`Step to ${m.to_name}`}
            onKeyDown={(e) => (e.key === 'Enter' ? onStep(m) : null)}>
            <title>{k === 'intended' ? 'Signed but not closed on this date: you can walk it, the verifier will refuse it' : k === 'minority' ? 'Minority stake: walkable, but never answers "owner"' : `Owned by ${m.to_name} on this date`}</title>
            <line x1={nx(cur) + NW / 2} y1={ny(cur)} x2={x + (NW - 20) / 2} y2={gy + NH - 6} markerEnd="url(#arrow)" />
            <rect x={x} y={gy} width={NW - 20} height={NH - 6} rx={10} />
            <text x={x + 10} y={gy + 15} className="ghostkind">{k === 'intended' ? '⚠ intended · won’t verify' : k === 'minority' ? 'minority stake' : '↑ owned by'}</text>
            <text x={x + 10} y={gy + 31} className="nodetext">{short(m.to_name, 19)}</text>
          </g>
        );
      })}
    </svg>
  );
}
