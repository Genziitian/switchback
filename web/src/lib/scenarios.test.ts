import { beforeAll, describe, expect, it } from 'vitest';
import { nodeEngine } from './nodeEngine';
import type { Engine } from './engine';
import { Q, SCENARIOS } from './queries';
import { runWalk } from './runWalk';
import { Walker } from './walker';

let engine: Engine;
beforeAll(async () => { engine = await nodeEngine(); });

describe('headline scenarios through the TypeScript walker on WASM', () => {
  for (const sc of SCENARIOS) {
    it(sc.id, async () => {
      const r = await runWalk(engine, { start: sc.start, asOf: sc.as_of, qtype: sc.qtype, target: sc.target, budget: sc.budget, moves: sc.moves });
      expect(r.verdict, r.reason).toBe(sc.expect);
      if (sc.expect_answer) expect(r.answer).toBe(sc.expect_answer);
    });
  }
  it('every statement classifies as read-only in WASM too', async () => {
    const p = { id: 'ent_cnn', edge_id: 'own_0001', as_of: '2020-01-01', q: 'fox', ids: ['ent_cnn'] };
    for (const [name, stmt] of Object.entries(Q)) {
      const params = Object.fromEntries(Object.entries(p).filter(([k]) => stmt.includes('$' + k)));
      expect(await engine.classify(stmt, params), name).toBe('r');
    }
  });
  it('tampering one character makes the verifier refuse', async () => {
    const w = new Walker(engine, '2019-03-20', 10, undefined, new Set(['ev_21cf_merger_2019']));
    await w.edges('ent_fx'); await w.step('ent_fx', 'own_0008');
    await w.edges('ent_21cf'); await w.step('ent_21cf', 'own_0014');
    const check = await w.verifyTrail('ent_fx', 'ultimate_owner', 'ent_disney');
    expect(check.ok).toBe(false);
    expect(check.reason).toContain('hash mismatch');
  });
});
