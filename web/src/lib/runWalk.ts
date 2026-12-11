// Port of src/scenarios.run_walk: the guided policy. Scripted careless moves first, then upward controlling edges.
import type { Engine } from './engine';
import { BudgetExhausted, IllegalMove, isEntityId, type Named, Walker } from './walker';
import { gapReason, type ListingGap, listingGap } from './listingGap';
import { CONTROLLING, type Verdict, noPathWording, tier } from './verify';
import type { QType } from './queries';

export type WalkResult = { verdict: Verdict; answer: string | null; reason: string; refusals: string[]; walker: Walker; finalNode: string; gap?: ListingGap };

export async function runWalk(engine: Engine, o: { start: string; asOf: string; qtype: QType; target?: string | null; budget?: number; moves?: string[];
  named?: Named; tampered?: Set<string> }): Promise<WalkResult> {
  const w = new Walker(engine, o.asOf, o.budget ?? 10, o.named, o.tampered);
  const refusals: string[] = []; const refused = new Set<string>(); const scripted = [...(o.moves ?? [])];
  let node = o.start;
  const done = (verdict: Verdict, answer: string | null, reason = ''): WalkResult => ({ verdict, answer, reason, refusals, walker: w, finalNode: node });
  const upward = (rows: any[]) => rows.filter((r) => r.steppable && r.dir === 'out' && r.status === 'completed' && (CONTROLLING.includes(r.control_type) || r.type === 'LISTED_IN') && !refused.has(r.edge_id));
  try {
    const here = await w.here(o.start);
    if (!here.exists_on_date && !isEntityId(o.start)) {          // a listed company between two lists
      const gap = await listingGap(engine, o.start, here.name, o.asOf, o.named);
      return { ...done('NO_QUALIFYING_PATH', null, gapReason(here.name, o.asOf, gap)), gap };
    }
    if (!here.exists_on_date) return done('NO_QUALIFYING_PATH', null, `${here.name} has no edges on ${o.asOf}. ${noPathWording(o.asOf)}`);
    for (;;) {
      const rows = await w.edges(node);
      if (scripted.length) { node = (await w.step(node, scripted.shift()!)).to; continue; }
      const stop = (o.qtype === 'is_owned_by' && node === o.target) || (o.qtype === 'direct_owner' && w.trail.length === 1);
      const nxt = stop ? [] : upward(rows);
      if (nxt.length) { node = (await w.step(node, nxt[0].edge_id)).to; continue; }
      if (w.trail.length) {
        const check = await w.verifyTrail(o.start, o.qtype, node, o.target);
        if (check.ok) return done(tier(w.trail), node);
        refusals.push(check.reason);
        if (check.hop !== null) {
          refused.add(w.trail[check.hop].edge_id);
          while (w.trail.length > check.hop) w.back();
          node = w.trail.length ? w.trail[w.trail.length - 1].to : o.start;
          if (upward(await w.edges(node)).length) continue;
        }
      }
      if (!w.trail.length && !refusals.length && o.qtype === 'ultimate_owner')
        return done('NO_QUALIFYING_PATH', null, `${here.name} is at the top of the chain on ${o.asOf}: no controlling owner in this reviewed dataset.`);
      return done('NO_QUALIFYING_PATH', null, (refusals.length ? refusals[refusals.length - 1] + '. ' : '') + noPathWording(o.asOf));
    }
  } catch (e) {
    if (e instanceof BudgetExhausted) return done('SEARCH_INCOMPLETE', null, e.message);
    if (e instanceof IllegalMove) return done('NO_QUALIFYING_PATH', null, e.message);
    throw e;
  }
}
