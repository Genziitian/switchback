// Every statement the page has sent to Relate, newest first, with the engine's own read-only classification.
import { useEffect, useState } from 'react';
import { engine, log, onLog } from '../db';

const classCache = new Map<string, string>();

export function Inspector({ open, onClose, inline = false }: { open: boolean; onClose?: () => void; inline?: boolean }) {
  const [, tick] = useState(0);
  const [openN, setOpenN] = useState<number | null>(null);
  useEffect(() => onLog(() => tick((x) => x + 1)) as () => void, []);
  useEffect(() => {
    if (!open) return;
    for (const e of log.slice(0, 30)) {
      if (classCache.has(e.stmt)) continue;
      classCache.set(e.stmt, '…');
      engine.classify(e.stmt, e.params).then((t) => { classCache.set(e.stmt, t ?? '?'); tick((x) => x + 1); });
    }
  });
  if (!open) return null;
  return (
    <div className={inline ? 'console' : 'drawer'} role={inline ? undefined : 'dialog'} aria-label="Relate statement inspector">
      <div className="drawerhead">
        <strong>Relate console</strong>
        <span className="muted mono small">{log.length ? `last ${Math.min(log.length, 30)} of ${log[0].n} statements` : 'no statements yet'}</span>
        {onClose && <button onClick={onClose} aria-label="Close inspector">✕</button>}
      </div>
      <p className="muted small">Every statement runs in Relate WebAssembly in a worker on this page with <code>readOnly: true</code>.
        The badge is Relate's own <code>classify()</code> answer: <b>r</b> means read-only.</p>
      <ol className="loglist">
        {log.slice(0, 30).map((e) => (
          <li key={e.n}>
            <button className="logrow" onClick={() => setOpenN(openN === e.n ? null : e.n)}>
              <span className="lognum">#{e.n}</span>
              <span className="logname">{e.name}</span>
              <span className={'qtype ' + (classCache.get(e.stmt) === 'r' ? 'r' : '')}>{classCache.get(e.stmt) ?? '·'}</span>
              <span className="muted">{e.rows} row{e.rows === 1 ? '' : 's'}</span>
              <span className="ms">{e.executeMs != null ? `${e.executeMs.toFixed(2)} ms` : ''}</span>
            </button>
            {openN === e.n && (
              <div className="logbody">
                <pre className="cypher">{e.stmt}</pre>
                <pre className="params">{JSON.stringify(e.params)}</pre>
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
