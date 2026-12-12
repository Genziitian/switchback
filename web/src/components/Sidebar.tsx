// Left navigation on wide screens: what you can do, and where the documentation is.
const GH = 'https://github.com/Genziitian/switchback';
const I: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
  play: 'M8 5v14l11-7z',
  walk: 'M5 20 19 15 5 10 19 5',
  check: 'M4 12.5 9.5 18 20 6',
  deal: 'M4 6h7m-7 6h16M4 18h7m6-12 3 3-3 3m0 3 3 3-3 3',
  file: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  replay: 'M4 12a8 8 0 1 0 2.3-5.6M4 4v5h5',
  book: 'M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4zM5 16a4 4 0 0 1 4-4h10',
  judge: 'M12 3v18M5 7h14M7 7l-3 7h6zm10 0-3 7h6z',
  gear: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3m0 14v3M2 12h3m14 0h3',
  code: 'M9 7 4 12l5 5m6-10 5 5-5 5',
  term: 'M4 17l6-5-6-5M12 19h8',
};
const Icon = ({ d }: { d: string }) => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;

type Item = [string, string, string, boolean?];

type Sub = { active: string | null; onPick: (k: string) => void };
const SUB: [string, string][] = [['evidence', 'Evidence'], ['questions', 'Questions'], ['console', 'Relate console'], ['about', 'How to read it']];

export default function Sidebar({ tab, walkHref, live, version, nodes, sub }: { tab: string; walkHref: string; live: boolean; version?: string; nodes?: string; sub?: Sub }) {
  const groups: [string, Item[]][] = [
    ['Start', [['home', 'Home', '#/'], ['play', 'Watch the demo', 'https://youtu.be/GZIs67fJfCY', true]]],
    ['Investigate', [['walk', 'Walk a question', walkHref], ['check', 'Check a claim', '#/check'], ['deal', 'Follow a deal', '#/deals'], ['file', 'SEC filings', '#/filings'], ['replay', 'Agent replay', '#/replay']]],
    ['Query the graph', [['term', 'Cypher console', '#/query']]],
    ['Documentation', [['book', 'README', GH + '#readme', true], ['judge', 'For judges', GH + '/blob/main/JUDGES.md', true], ['gear', 'How it works', GH + '/blob/main/HOW_IT_WORKS.md', true], ['code', 'Source on GitHub', GH, true]]],
  ];
  const isOn = (label: string) => ({ 'Walk a question': tab === 'walk' || tab === 'guided', 'Check a claim': tab === 'check', 'Follow a deal': tab === 'deals', 'SEC filings': tab === 'filings', 'Agent replay': tab === 'replay', 'Cypher console': tab === 'query' } as Record<string, boolean>)[label];
  return (
    <nav className="sidenav" aria-label="Main">
      <a className="sbrand" href="#/" title="Back to the start page">
        <svg width="22" height="22" viewBox="0 0 30 30" aria-hidden><path d="M4 27 L24 21 L6 15 L24 9 L10 3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <b>Switchback</b>
      </a>
      {groups.map(([g, items]) => (
        <div className="sgroup" key={g}>
          <div className="sgh">{g}</div>
          {items.map(([ic, label, href, ext]) => (<div key={label} className="sitem">
            <a href={href} className={isOn(label) ? 'on' : ''} aria-current={isOn(label) ? 'page' : undefined}
              {...(ext ? { target: '_blank', rel: 'noreferrer' } : {})}>
              <Icon d={I[ic]} />{label}{ext && <span className="sext" aria-hidden>↗</span>}
            </a>
            {label === 'Walk a question' && sub && <div className="ssub" role="group" aria-label="Walk panels">
              {SUB.map(([k, l]) => <button key={k} className={sub.active === k ? 'on' : ''} aria-pressed={sub.active === k} onClick={() => sub.onPick(k)}>{l}</button>)}
            </div>}
          </div>))}
        </div>
      ))}
      <div className="scard">
        <div className="sgh">Graph you are reading</div>
        <p><span className="realdata">Real SEC data</span></p>
        <p className="small muted">5,183 companies from 58 SEC filings, plus hand-checked ownership paths. {nodes}</p>
        <p className="small mono"><i className={'dot' + (live ? ' live' : '')} /> {live ? `Relate ${version} in this tab` : 'Starting Relate…'}</p>
      </div>
    </nav>
  );
}
