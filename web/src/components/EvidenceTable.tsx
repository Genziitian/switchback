// One row per hop of the current walk: its filing, the hash recomputed here, and whether the verifier accepted it.
import { useEffect, useState } from 'react';
import committed from '../../../data/evidence_hashes.json';
import manifest from '../../../data/edgar_manifest.json';

const exhibitHash = Object.fromEntries((manifest as { accession: string; sha256: string }[]).map((m) => [m.accession, m.sha256]));
import { type Hop, sha256Nfc } from '../lib/verify';
import type { Walker } from '../lib/walker';

type Row = { i: number; hop: Hop; accession: string; issuer: string; hashOk: boolean; status: 'verified' | 'listed' | 'refused' | 'pending' };
type Props = { trail: Hop[]; walker: Walker | null; refusedHop: number | null; verified: boolean; selected: number | null; onPick: (i: number) => void; tampered: string[]; names: (id: string) => string };

export function EvidenceTable({ trail, walker, refusedHop, verified, selected, onPick, tampered, names }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState<'all' | 'verified' | 'refused' | 'pending'>('all');
  useEffect(() => {
    let live = true;
    (async () => {
      if (!walker) return;
      const out: Row[] = [];
      for (const [i, hop] of trail.entries()) {
        const ev = await walker.evidence(hop.evidence_id);
        const hashOk = !!ev && (hop.type === 'LISTED_IN' ? ev.sha256 === exhibitHash[hop.evidence_id]
          : !!ev.excerpt && (await sha256Nfc(ev.excerpt)) === (committed as Record<string, string>)[hop.evidence_id]);
        out.push({ i, hop, accession: String(ev?.accession ?? ''), issuer: String(ev?.issuer ?? ''), hashOk,
          status: refusedHop === i ? 'refused' : !verified ? 'pending' : hop.type === 'LISTED_IN' ? 'listed' : 'verified' });
      }
      if (live) setRows(out);
    })();
    return () => { live = false; };
  }, [trail, walker, refusedHop, verified, tampered.join(',')]);
  const shown = rows.filter((r) => filter === 'all' || r.status === filter || (filter === 'verified' && r.status === 'listed'));
  const n = (k: Row['status']) => rows.filter((r) => r.status === k).length;
  return (
    <div className="evtable">
      <div className="sectionhead"><h3>Evidence table</h3><span className="mono muted small">{n('verified') + n('listed')}/{rows.length} hops checked{n('listed') ? ` · ${n('listed')} listed` : ''}</span></div>
      <p className="muted small">One row per hop. Each hash is recomputed in this tab and compared with the one committed to the repository.</p>
      <div className="filters">
        {(['all', 'verified', 'refused', 'pending'] as const).map((f) => (
          <button key={f} className={'fchip' + (filter === f ? ' on' : '')} onClick={() => setFilter(f)}>{f[0].toUpperCase() + f.slice(1)}{f !== 'all' ? ` ${n(f)}` : ''}</button>
        ))}
      </div>
      <table>
        <thead><tr><th>#</th><th>Hop</th><th>Filing</th><th>Hash</th><th>Verdict</th></tr></thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.i} className={selected === r.i ? 'sel' : ''} onClick={() => onPick(r.i)}>
              <td className="mono">{r.i + 1}</td>
              <td>{names(r.hop.from)} → {r.hop.to_name}</td>
              <td className="mono small">{r.accession}</td>
              <td className={r.hashOk ? 'ok' : 'bad'}>{r.hashOk ? '✓' : '✗'}</td>
              <td><span className={'vtag ' + r.status}>{r.status}</span></td>
            </tr>
          ))}
          {!shown.length && <tr><td colSpan={5} className="muted small">No hops {filter === 'all' ? 'yet' : `marked ${filter}`}.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
