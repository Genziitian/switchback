// Ownership timeline: one row per entity, each OWNED_BY interval a bar coloured by its parent. Live query, not precomputed.
import { ownerColor } from '../lib/colors';
import { dayIndex, fmtDate } from '../lib/state';

export type Interval = { from_id: string; from_name: string; to_id: string; to_name: string; edge_id: string; valid_from: string; valid_to: string | null; status: string; control_type: string };
type Props = {
  corpus: [string, string]; rows: { id: string; name: string }[]; intervals: Interval[]; asOf: string;
  milestones: { id: string; name: string; effective_date: string }[]; trailEdges: Set<string>; onPick: (date: string, edgeId: string) => void;
};

const LABEL_W = 170, ROW_H = 30, W = 1000, AXIS_H = 34;

export function Tracks({ corpus, rows, intervals, asOf, milestones, trailEdges, onPick }: Props) {
  const [lo, hi] = corpus;
  const span = dayIndex(hi, lo) + 1;
  const x = (iso: string | null) => LABEL_W + ((iso ? Math.min(dayIndex(iso, lo), span) : span) / span) * (W - LABEL_W - 8);
  const H = rows.length * ROW_H + AXIS_H;
  const years: string[] = [];
  for (let y = Number(lo.slice(0, 4)) + 1; y <= Number(hi.slice(0, 4)); y++) years.push(`${y}-01-01`);
  return (
    <svg className="tracks" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Ownership timeline: one row per entity, bars show its owner over time">
      {years.map((y) => (
        <g key={y}>
          <line x1={x(y)} x2={x(y)} y1={0} y2={H - AXIS_H} className="grid" />
          <text x={x(y) + 2} y={H - AXIS_H + 12} className="axis">{y.slice(0, 4)}</text>
        </g>
      ))}
      {milestones.map((m) => (
        <g key={m.id} className="milestone">
          <title>{`${m.name} — ${fmtDate(m.effective_date)}`}</title>
          <line x1={x(m.effective_date)} x2={x(m.effective_date)} y1={H - AXIS_H} y2={H - AXIS_H + 26} />
          <circle cx={x(m.effective_date)} cy={H - AXIS_H + 26} r={3.5} onClick={() => onPick(m.effective_date, '')} />
        </g>
      ))}
      {rows.map((r, i) => {
        const y = i * ROW_H;
        const mine = intervals.filter((iv) => iv.from_id === r.id);
        return (
          <g key={r.id}>
            <text x={4} y={y + ROW_H / 2 + 4} className="rowlabel">{r.name.length > 24 ? r.name.slice(0, 23) + '…' : r.name}</text>
            {mine.length === 0 && <text x={LABEL_W + 4} y={y + ROW_H / 2 + 4} className="axis">top of chain (no owner in dataset)</text>}
            {mine.map((iv) => {
              const x0 = x(iv.valid_from), x1 = x(iv.valid_to);
              const intended = iv.status !== 'completed';
              const color = ownerColor(iv.to_id);
              const onTrail = trailEdges.has(iv.edge_id);
              const yy = y + (intended ? 17 : 5);
              return (
                <g key={iv.edge_id} className={'bar' + (onTrail ? ' ontrail' : '')} onClick={() => onPick(iv.valid_from, iv.edge_id)}>
                  <title>{`${r.name} owned by ${iv.to_name} (${iv.control_type}) ${iv.valid_from} → ${iv.valid_to ?? 'open'}${intended ? ' — INTENDED: signed, not closed' : ''}`}</title>
                  <rect x={x0} y={yy} width={Math.max(2, x1 - x0)} height={intended ? 8 : 18} rx={3}
                    fill={intended ? 'url(#hatch)' : color} fillOpacity={intended ? 1 : onTrail ? 1 : 0.55}
                    stroke={intended ? 'var(--warn)' : onTrail ? '#111' : 'none'} strokeDasharray={intended ? '4 3' : undefined} strokeWidth={onTrail ? 2 : 1} />
                  {!intended && x1 - x0 > 60 && <text x={x0 + 5} y={yy + 13} className="barlabel">{iv.to_name}</text>}
                </g>
              );
            })}
          </g>
        );
      })}
      <defs>
        <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="#fef3c7" /><line x1="0" y1="0" x2="0" y2="6" stroke="#d97706" strokeWidth="2" />
        </pattern>
      </defs>
      <line x1={x(asOf)} x2={x(asOf)} y1={0} y2={H - AXIS_H + 4} className="cursor" />
      <text x={Math.min(x(asOf) + 4, W - 90)} y={H - 4} className="cursorlabel">{fmtDate(asOf)}</text>
    </svg>
  );
}
