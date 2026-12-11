// Mirror of src/walker.py over the same statements. The engine offers legal moves; the caller picks one.
import type { Engine, Row } from './engine';
import { fulltextTerm, Q } from './queries';
import { type Check, type Evidence, type Hop, verify } from './verify';
import evidenceHashes from '../../../data/evidence_hashes.json';
import manifest from '../../../data/edgar_manifest.json';

/** Evidence passage hashes, plus the SHA-256 of every imported Exhibit 21, keyed by accession. */
const committedHashes: Record<string, string> = { ...(evidenceHashes as Record<string, string>),
  ...Object.fromEntries((manifest as { accession: string; sha256: string }[]).map((m) => [m.accession, m.sha256])) };
const ACCESSION = /^\d{10}-\d{2}-\d{6}$/;
export const LISTED_PREFIX = 'listed:';
/** Hand-checked entities and listing groups use ent_ ids; listed companies use their normalised name. */
export const isEntityId = (id: string) => id.startsWith('ent_');

export class IllegalMove extends Error {}
export class BudgetExhausted extends Error {}

export type EdgeRow = {
  edge_id: string; type: 'OWNED_BY' | 'PARTICIPATED_IN' | 'LISTED_IN'; dir: 'out' | 'in'; to_id: string; to_name: string;
  valid_from: string | null; valid_to: string | null; status: string; control_type: string; stake_note: string | null;
  evidence_id: string; tx_id: string | null; steppable: boolean;
};

export type Named = (name: string, f: () => Promise<any>) => Promise<any>;
const plainNamed: Named = (_n, f) => f();

export class Walker {
  hops = 0;
  trail: Hop[] = [];
  legal: Record<string, Record<string, EdgeRow>> = {};
  private evCache: Record<string, Evidence> = {};
  constructor(public engine: Engine, public asOf: string, public budget = 10, private named: Named = plainNamed,
              public tampered: Set<string> = new Set()) {}

  private async run(name: string, params: Record<string, unknown>): Promise<Row[]> {
    return (await this.named(name, () => this.engine.run(Q[name], params))).rows;
  }
  private lastMs: number | null = null;

  async meta(): Promise<[string, string]> {
    const m = (await this.run('meta', {}))[0];
    return [m.corpus_start, m.corpus_end];
  }
  async find(text: string) {
    const rows = await this.run('find', { q: fulltextTerm(text) });
    const t = text.trim().toLowerCase();
    const exact = rows.filter((r) => r.name.toLowerCase() === t || (r.aliases ?? []).some((a: string) => a.toLowerCase() === t));
    const candidates = exact.length ? exact : rows;
    return { query: text, candidates, ambiguous: candidates.length !== 1 };
  }
  async here(id: string) {
    if (!isEntityId(id)) {                          // a company from the Exhibit 21 lists
      const rows = await this.run('listed_here', { id, as_of: this.asOf });
      if (!rows.length) throw new IllegalMove(`unknown company ${id}`);
      const r = rows[0];
      r.in_corpus = r.exists_on_date = r.edges_on_date > 0;
      return r;
    }
    let rows = await this.run('here', { id, as_of: this.asOf });
    if (!rows.length) rows = await this.run('group_here', { id });
    if (!rows.length) throw new IllegalMove(`unknown entity ${id}`);
    const [lo, hi] = await this.meta();
    const r = rows[0];
    r.in_corpus = lo <= this.asOf && this.asOf <= hi;
    r.exists_on_date = r.in_corpus && r.edges_on_date > 0;
    return r;
  }
  async edges(id: string): Promise<EdgeRow[]> {
    const rows = (await this.run(isEntityId(id) ? 'edges' : 'listed_edges', { id, as_of: this.asOf })) as EdgeRow[];
    const walkable = (r: EdgeRow) => r.type === 'OWNED_BY' || r.type === 'LISTED_IN';
    const key = (r: EdgeRow) => [!walkable(r), r.dir !== 'out', r.status !== 'completed', r.to_name].join('|');
    rows.sort((a, b) => key(a).localeCompare(key(b)));
    rows.forEach((r) => (r.steppable = walkable(r)));
    this.legal[id] = Object.fromEntries(rows.filter((r) => r.steppable).map((r) => [r.edge_id, r]));
    return rows;
  }
  async step(id: string, edgeId: string): Promise<Hop> {
    if (this.hops >= this.budget) throw new BudgetExhausted(`hop budget of ${this.budget} reached`);
    this.hops += 1; // an illegal move still costs a hop
    if (!this.legal[id]?.[edgeId]) throw new IllegalMove(`${edgeId} is not a legal move from ${id} on ${this.asOf}`);
    const listed = edgeId.startsWith(LISTED_PREFIX);
    const res = listed
      ? await this.named('listed_step', () => this.engine.run(Q.listed_step, { id, accession: edgeId.slice(LISTED_PREFIX.length), as_of: this.asOf }))
      : await this.named('step', () => this.engine.run(Q.step, { id, edge_id: edgeId, as_of: this.asOf }));
    if (!res.rows.length) throw new IllegalMove(`${edgeId} re-check failed inside Relate`);
    const r = res.rows[0];
    const hop: Hop = {
      from: r.from_id, edge_id: r.edge_id, type: r.type, dir: r.dir, to: r.to_id, to_name: r.to_name, status: r.status,
      control_type: r.control_type, valid_from: r.valid_from, valid_to: r.valid_to ?? null, evidence_id: r.evidence_id,
      tx_id: r.tx_id ?? null, indirect: Boolean(r.indirect), execute_ms: res.executeMs ?? undefined,
    };
    this.trail.push(hop);
    return hop;
  }
  back(): Hop | undefined { return this.trail.pop(); }
  async evidence(id: string): Promise<Evidence | null> {
    if (!this.evCache[id]) {
      const rows = await this.run(ACCESSION.test(id) ? 'disclosure' : 'evidence', { id });
      if (!rows.length) return null;
      this.evCache[id] = rows[0] as Evidence;
    }
    const ev = this.evCache[id];
    return this.tampered.has(id) && ev.excerpt ? { ...ev, excerpt: tamper(ev.excerpt) } : ev;
  }
  async hasValidParent(id: string) { return (await this.run('parent', { id, as_of: this.asOf })).length > 0; }
  async verifyTrail(start: string, qtype: string, answer: string | null, target?: string | null): Promise<Check> {
    const evidence: Record<string, Evidence> = {};
    for (const h of this.trail) { const ev = await this.evidence(h.evidence_id); if (ev) evidence[h.evidence_id] = ev; }
    return verify({ trail: this.trail, qtype, asOf: this.asOf, start, answer, evidence, target,
      hasValidParent: (id) => this.hasValidParent(id), corpus: await this.meta(), committedHashes });
  }
  async groundTruth(id: string) { return (await this.run('ground_truth', { id, as_of: this.asOf }))[0] ?? null; }
}

/** Change exactly one character, so the hash badge and the verifier can show tamper detection. */
export function tamper(text: string): string {
  const i = text.search(/\d/);
  if (i >= 0) return text.slice(0, i) + String((Number(text[i]) + 1) % 10) + text.slice(i + 1);
  return text.replace('the', 'thе'); // Cyrillic e: looks identical, hashes differently
}
