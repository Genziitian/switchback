// Check one ownership claim in the browser, without a model: "<owner> owned <company> on <date>".
// The company is walked in Relate (src/scenarios.run_walk's policy), and the claimed owner must be on the
// path the verifier accepted. Same rules as src/claims.py; the CLI and MCP add the model that splits a draft.
import type { Engine } from './engine';
import { fulltextTerm, Q } from './queries';
import { runWalk } from './runWalk';
import type { Hop } from './verify';
import { Walker } from './walker';
import brandFile from '../../../data/brands.json';

export type Subject = { id: string; name: string; kind: 'entity' | 'listed' };
export type PathNode = { id: string; name: string; aliases: string[] };
export type ClaimVerdict = 'VERIFIED' | 'LISTED' | 'CONTRADICTED' | 'NO_EVIDENCE' | 'CLARIFY';
export type ClaimResult = {
  verdict: ClaimVerdict; reason: string; subject?: Subject; owner?: string; path: PathNode[]; trail: Hop[];
  walker?: Walker; suggestions?: string[];
};

export const companyKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Reviewed brands (data/brands.json): brand key → the legal names it has used in the groups' Exhibit 21 lists. */
export const BRANDS: Record<string, string[]> = Object.fromEntries(
  (brandFile as { brands: { brand: string; legal_names: string[] }[] }).brands.map((b) => [companyKey(b.brand), b.legal_names]));

/** The brand's legal name on a date: the one with a current list, else the last listed by then, else the first. */
async function brandName(engine: Engine, legal: string[], asOf: string): Promise<string> {
  let best = legal[0], bestPeriod = '';
  for (const n of legal) {
    const rows = (await engine.run(Q.company_history, { id: companyKey(n) })).rows.filter((r) => String(r.period) <= asOf);
    const last = rows.map((r) => String(r.period)).sort().at(-1) ?? '';
    if (last > bestPeriod) { best = n; bestPeriod = last; }
  }
  return best;
}
const STOP = new Set(['inc', 'llc', 'corp', 'corporation', 'company', 'co', 'the', 'ltd', 'limited', 'plc', 'lp', 'l', 'p']);
const tokens = (s: string) => [...new Set(companyKey(s).split(' ').filter((t) => t && !STOP.has(t)))].sort().join(' ');

/** "Comcast" names "Comcast Corporation"; "Disney" names the entity whose alias is Disney. Never a bare substring. */
export function names(claimed: string, node: PathNode): boolean {
  const k = companyKey(claimed), t = tokens(claimed);
  return [node.name, ...node.aliases].some((n) => companyKey(n) === k || (t !== '' && tokens(n) === t));
}

export async function findSubject(engine: Engine, text: string, asOf: string): Promise<{ hit: Subject | null; suggestions: string[] }> {
  const w = new Walker(engine, asOf);
  const ent = await w.find(text);
  const exact = ent.candidates.filter((c: any) => [c.name, ...(c.aliases ?? [])].some((n: string) => companyKey(n) === companyKey(text)));
  const listed = (await engine.run(Q.company_find, { q: fulltextTerm(text) })).rows;
  const listedExact = listed.find((r) => r.id === companyKey(text));
  if (exact.length === 1) return { hit: { id: exact[0].id, name: exact[0].name, kind: 'entity' }, suggestions: [] };
  if (listedExact) return { hit: { id: listedExact.id, name: listedExact.name, kind: 'listed' }, suggestions: [] };
  const legal = BRANDS[companyKey(text)];
  if (legal) { const n = await brandName(engine, legal, asOf); return { hit: { id: companyKey(n), name: n, kind: 'listed' }, suggestions: [] }; }
  return { hit: null, suggestions: [...exact.map((c: any) => c.name), ...ent.candidates.slice(0, 3).map((c: any) => c.name), ...listed.slice(0, 5).map((r) => r.name)] };
}

async function walk(engine: Engine, subject: Subject, asOf: string) {
  const r = await runWalk(engine, { start: subject.id, asOf, qtype: 'ultimate_owner' });
  return { r, subject };
}

export async function checkClaim(engine: Engine, subjectText: string, ownerText: string, asOf: string): Promise<ClaimResult> {
  if (!subjectText.trim() || !ownerText.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(asOf))
    return { verdict: 'CLARIFY', reason: 'Name a company, the owner the draft claims, and a calendar date.', path: [], trail: [] };
  const found = await findSubject(engine, subjectText, asOf);
  if (!found.hit) return { verdict: 'CLARIFY', reason: `No company named "${subjectText}" in the reviewed graph or in any imported Exhibit 21 list. Pick a name below.`, path: [], trail: [], suggestions: [...new Set(found.suggestions)] };
  let { r, subject } = await walk(engine, found.hit, asOf);
  if (r.verdict !== 'VERIFIED' && r.verdict !== 'LISTED' && subject.kind === 'entity') {
    // past the reviewed walks, an outlet can still be answered from its group's list under its legal name
    const here = await new Walker(engine, asOf).here(subject.id).catch(() => null);
    const own = [subject.name, ...((here?.aliases as string[]) ?? [])];
    const viaBrand = await Promise.all(own.filter((x) => BRANDS[companyKey(x)]).map((x) => brandName(engine, BRANDS[companyKey(x)], asOf)));
    for (const n of [...own, ...viaBrand]) {
      const rows = (await engine.run(Q.company_find, { q: fulltextTerm(n) })).rows.filter((x) => x.id === companyKey(n));
      if (rows.length) { ({ r, subject } = await walk(engine, { id: rows[0].id, name: rows[0].name, kind: 'listed' }, asOf)); break; }
    }
  }
  if (r.verdict !== 'VERIFIED' && r.verdict !== 'LISTED')
    return { verdict: 'NO_EVIDENCE', reason: `${r.reason} The claim can't be checked on this date, which is not the same as false.`, subject, owner: ownerText, path: [], trail: r.walker.trail, walker: r.walker };
  const path: PathNode[] = [{ id: subject.id, name: subject.name, aliases: [] }];
  for (const h of r.walker.trail) {
    const here = await r.walker.here(h.to).catch(() => null);
    path.push({ id: h.to, name: h.to_name ?? h.to, aliases: (here?.aliases as string[]) ?? [] });
  }
  const top = path[path.length - 1].name;
  const hit = path.slice(1).find((n) => names(ownerText, n));
  const tierWord = r.verdict === 'VERIFIED' ? 'verified' : 'listed';
  if (hit) return { verdict: r.verdict, subject, owner: ownerText, path, trail: r.walker.trail, walker: r.walker,
    reason: `${hit.name} is on the ${tierWord} path on ${asOf}${hit.name === top ? ', at the top' : `, below ${top}`}.` };
  return { verdict: 'CONTRADICTED', subject, owner: ownerText, path, trail: r.walker.trail, walker: r.walker,
    reason: `On ${asOf} the ${tierWord} path from ${subject.name} ends at ${top}, and ${ownerText} is not on it.` };
}
