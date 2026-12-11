import { describe, expect, it } from 'vitest';
import file from '../../../tests/verifier_cases.json';
import { verify } from './verify';

describe('shared verifier vectors (same file as pytest)', () => {
  for (const c of (file as any).cases) {
    it(c.name, async () => {
      const check = await verify({
        trail: c.trail, qtype: c.qtype, asOf: c.as_of, start: c.start, answer: c.answer, evidence: c.evidence,
        hasValidParent: (e: string) => c.has_parent.includes(e), corpus: c.corpus, target: c.target, committedHashes: c.committed ?? null,
      });
      expect(check.ok).toBe(c.expect_ok);
      if (!c.expect_ok) expect(check.reason).toContain(c.expect_reason);
    });
  }
});
