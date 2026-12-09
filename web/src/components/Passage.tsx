// The filing passage behind one hop, with a live SHA-256 check against the committed hash and a tamper toggle.
import { useEffect, useState } from 'react';
import committed from '../../../data/evidence_hashes.json';
import { fmtDate } from '../lib/state';
import { type Evidence, type Hop, sha256Nfc } from '../lib/verify';
import type { Walker } from '../lib/walker';

type Props = { hop: Hop | null; index: number | null; walker: Walker | null; tampered: boolean; onTamper: () => void };

export function Passage({ hop, index, walker, tampered, onTamper }: Props) {
  const [ev, setEv] = useState<Evidence | null>(null);
  const [hash, setHash] = useState('');
  useEffect(() => {
    let live = true;
    if (!hop || !walker) { setEv(null); return; }
    walker.evidence(hop.evidence_id).then(async (e) => {
      if (!live || !e) return;
      setEv(e);
      setHash(await sha256Nfc(e.excerpt));
    });
    return () => { live = false; };
  }, [hop?.evidence_id, walker, tampered]);
  if (!hop) return <aside className="passage empty"><p>Pick a hop on the trail to read the filing passage that licenses it.</p></aside>;
  if (!ev) return <aside className="passage empty"><p>Loading passage…</p></aside>;
  const want = (committed as Record<string, string>)[ev.id];
  const ok = hash === want;
  return (
    <aside className="passage">
      <div className="passhead">
        <span className="kicker">Hop {(index ?? 0) + 1} evidence</span>
        <span className="doc">{String(ev.issuer)} · {String(ev.doc_type)} · filed {fmtDate(String(ev.filing_date))}</span>
      </div>
      <blockquote className={tampered ? 'tampered' : ''}>{ev.excerpt}</blockquote>
      <div className="passmeta">
        <span>§ {String(ev.section)}</span>
        <span>accession <code>{String(ev.accession)}</code></span>
        <a href={String(ev.url)} target="_blank" rel="noreferrer">open on sec.gov ↗</a>
      </div>
      <div className={'hashbadge ' + (ok ? 'ok' : 'bad')} title={`sha256(NFC(excerpt)) recomputed in your browser\nnow:       ${hash}\ncommitted: ${want}`}>
        <span>{ok ? '✓ hash matches commit' : '✗ hash mismatch'}</span>
        <code>{hash.slice(0, 16)}…</code>
      </div>
      <label className="tamper">
        <input type="checkbox" checked={tampered} onChange={onTamper} />
        Tamper: change one character of this passage (in memory only) and watch the verifier refuse it
      </label>
    </aside>
  );
}
