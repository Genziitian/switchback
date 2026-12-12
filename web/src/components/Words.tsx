// Plain-language help shared by every page: what the data is, and what the words mean.
export type Term = [string, string];

export const T: Record<string, Term> = {
  hop: ['Hop', 'One ownership link, such as "FX is owned by 21st Century Fox", read from one SEC filing.'],
  verified: ['VERIFIED', 'Every hop was checked by hand against the filing and is valid on the date asked.'],
  listed: ['LISTED', "The company appears on a group's own subsidiary list (Exhibit 21) for that year. It proves membership, not the chain of parents in between."],
  notOwner: ['Not the owner / CONTRADICTED', 'The real chain on that date ends somewhere else. The page names who it was.'],
  accession: ['Accession number', "The SEC's ID for a filing, like 0001193125-19-079034. Every one here links to sec.gov."],
  date: ['Date', 'Ownership changes on the day a deal closes. Change the date and the answer can change.'],
  hash: ['Hash check', 'A fingerprint of each passage. Change one character and the verifier refuses the hop.'],
  exhibit21: ['Exhibit 21', 'The list of subsidiaries a company files with its yearly report (10-K).'],
};

export function DataNote() {
  return <p className="datanote"><span className="realdata">Real SEC data</span> Every answer here comes from a public SEC filing and links to it on sec.gov. Relate runs inside this browser tab: no server, no login.</p>;
}

export function Words({ terms, open = false }: { terms: Term[]; open?: boolean }) {
  return (
    <details className="words" open={open}>
      <summary>New here? What the words on this page mean</summary>
      <dl>{terms.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
    </details>
  );
}
