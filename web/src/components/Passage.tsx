// The filing passage behind one hop, with a live SHA-256 check against the committed hash and a tamper toggle.
import { useEffect, useState } from 'react';
import committed from '../../../data/evidence_hashes.json';
import manifest from '../../../data/edgar_manifest.json';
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
      setHash(e.excerpt ? await sha256Nfc(e.excerpt) : String(e.sha256));
    });
    return () => { live = false; };
  }, [hop?.evidence_id, walker, tampered]);
  if (!hop) return <aside className="passage empty"><p>Pick a hop on the trail to read the filing passage that licenses it.</p></aside>;
  if (!ev) return <aside className="passage empty"><p>Loading passage…</p></aside>;
  if (hop.type === 'LISTED_IN') {
    const recorded = (manifest as { accession: string; sha256: string; count: number }[]).find((m) => m.accession === ev.accession);
    const same = recorded?.sha256 === ev.sha256;
    return (
      <aside className="passage">
        <div className="passhead">
          <span className="kicker">Hop {(index ?? 0) + 1} · LISTED</span>
          <span className="doc">{String(ev.issuer)} · Exhibit 21 to the annual report · filed {fmtDate(String(ev.filing_date))}</span>
        </div>
        <div className="listing">
          <b>{String(ev.issuer)}</b> named this company in its list of subsidiaries at <b>{fmtDate(String(ev.period))}</b>
          {hop.valid_to ? <> ({recorded?.count.toLocaleString()} companies). That list stays current on this walk until <b>{fmtDate(hop.valid_to)}</b>: the group's next list, a year later, or the group's next reviewed deal, whichever comes first.</> : null}
        </div>
        <p className="muted small">A listing is the group's own sworn statement that the company was its subsidiary. It does not say which subsidiary held it or since when, so this hop is <b>LISTED</b>, never VERIFIED.</p>
        <div className="passmeta">
          <span>accession <code>{String(ev.accession)}</code></span>
          <a href={String(ev.url)} target="_blank" rel="noreferrer">open the exhibit on sec.gov ↗</a>
        </div>
        <div className={'hashbadge ' + (same ? 'ok' : 'bad')} title={`SHA-256 of the exhibit file as fetched from EDGAR\nin Relate:  ${ev.sha256}\ncommitted:  ${recorded?.sha256}`}>
          <span>{same ? '✓ exhibit hash matches data/edgar_manifest.json' : '✗ exhibit hash mismatch'}</span>
          <code>{String(ev.sha256).slice(0, 16)}…</code>
        </div>
      </aside>
    );
  }
  const want = (committed as Record<string, string>)[ev.id];
  const ok = hash === want;
  return (
    <aside className="passage">
      <div className="passhead">
        <span className="kicker">Hop {(index ?? 0) + 1} evidence</span>
        <span className="doc">{String(ev.issuer)} · {String(ev.doc_type)} · filed {fmtDate(String(ev.filing_date))}</span>
      </div>
      <blockquote tabIndex={0} className={tampered ? 'tampered' : ''}>{ev.excerpt}</blockquote>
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
