// Rebuild the whole view from the URL state by running the walk live in Relate. Deterministic, so links reproduce.
import type { Engine } from './engine';
import { runWalk } from './runWalk';
import type { UiState } from './state';
import { CONTROLLING, type Hop, type Verdict, noPathWording, tier } from './verify';
import { BudgetExhausted, type EdgeRow, isEntityId, type Named, Walker } from './walker';
import { gapReason, type ListingGap, listingGap } from './listingGap';

export type View = {
  trail: Hop[];
  node: string;
  here: Record<string, any>;
  edges: EdgeRow[];
  verdict: Verdict | null;
  reason: string;
  refusals: string[];
  answer: string | null;
  ownerOnDate: { id: string; name: string } | null; // for "was X owned by Y?" when the answer is no
  invalidMove: { index: number; edgeId: string } | null;
  hops: number;
  budget: number;
  walker: Walker;
  ms: number;
  startName: string;
  gap: ListingGap | null;                          // a listed company between two lists
};

const upward = (rows: EdgeRow[]) => rows.filter((r) => r.steppable && r.dir === 'out' && r.status === 'completed' && (CONTROLLING.includes(r.control_type) || r.type === 'LISTED_IN'));

export async function compute(engine: Engine, s: UiState, named: Named): Promise<View> {
  const t0 = performance.now();
  const tampered = new Set(s.tampered);
  if (s.mode === 'guided') {
    const r = await runWalk(engine, { start: s.start, asOf: s.asOf, qtype: s.qtype, target: s.target, budget: s.budget, named, tampered });
    const w = r.walker;
    const here = await w.here(r.finalNode);
    const edges = here.in_corpus ? await w.edges(r.finalNode) : [];
    let ownerOnDate = null;
    if (r.verdict === 'NO_QUALIFYING_PATH' && s.qtype === 'is_owned_by' && w.trail.length) {
      const c = await w.verifyTrail(s.start, 'ultimate_owner', r.finalNode);
      if (c.ok) ownerOnDate = { id: r.finalNode, name: here.name };
    }
    return { trail: w.trail, node: r.finalNode, here, edges, verdict: r.verdict, reason: r.reason, refusals: r.refusals, answer: r.answer,
      ownerOnDate, invalidMove: null, hops: w.hops, budget: s.budget, walker: w, ms: performance.now() - t0, gap: r.gap ?? null,
      startName: (await w.here(s.start).catch(() => ({ name: s.start }))).name };
  }

  const w = new Walker(engine, s.asOf, s.budget, named, tampered);
  const startHere = await w.here(s.start);
  let node = s.start;
  let invalidMove: View['invalidMove'] = null;
  let verdict: Verdict | null = null;
  let reason = '';
  const refusals: string[] = [];
  let answer: string | null = null;
  let gap: ListingGap | null = null;
  try {
    for (let i = 0; i < s.moves.length; i++) {
      await w.edges(node);
      if (!w.legal[node]?.[s.moves[i]]) { invalidMove = { index: i, edgeId: s.moves[i] }; break; }
      node = (await w.step(node, s.moves[i])).to;
    }
  } catch (e) {
    if (!(e instanceof BudgetExhausted)) throw e;
    verdict = 'SEARCH_INCOMPLETE';
    reason = `${e.message}. This is not a negative answer.`;
  }
  const here = node === s.start ? startHere : await w.here(node);
  const edges = startHere.in_corpus ? await w.edges(node) : [];
  if (!verdict && !startHere.exists_on_date) {
    verdict = 'NO_QUALIFYING_PATH';
    if (!isEntityId(s.start)) { gap = await listingGap(engine, s.start, startHere.name, s.asOf, named); reason = gapReason(startHere.name, s.asOf, gap); }
    else reason = `${startHere.name} has no edges on ${s.asOf}. ${noPathWording(s.asOf)}`;
  } else if (!verdict && s.concluded) {
    const check = await w.verifyTrail(s.start, s.qtype, node, s.target);
    if (check.ok) { verdict = tier(w.trail); answer = node; }
    else {
      refusals.push(check.reason);
      if (!upward(edges).length) { verdict = 'NO_QUALIFYING_PATH'; reason = `${check.reason}. ${noPathWording(s.asOf)}`; }
    }
  } else if (!verdict && w.hops >= s.budget && upward(edges).length) {
    verdict = 'SEARCH_INCOMPLETE';
    reason = `hop budget of ${s.budget} reached. This is not a negative answer.`;
  }
  return { trail: w.trail, node, here, edges, verdict, reason, refusals, answer, ownerOnDate: null, invalidMove,
    hops: w.hops, budget: s.budget, walker: w, ms: performance.now() - t0, startName: startHere.name, gap };
}
