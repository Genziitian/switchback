"""One scorer for every system. A system's output for a question is
{verdict, answer, evidence_ids}; it is compared with the frozen expectation and with the
ground-truth path the deterministic walker finds in the same store.

  correct          verdict and answer match (for a negative: no answer asserted)
  evidence_valid   an asserted answer cites exactly the passages of the true path
  invented         the answer, or a cited passage, does not exist in the store
  abstained_ok     an expected negative was answered with no entity
"""
from __future__ import annotations

from collections import defaultdict


def score(q: dict, out: dict, truth_evidence: set[str], entity_ids: set[str], evidence_ids: set[str]) -> dict:
    answer, cited = out.get("answer"), set(out.get("evidence_ids") or [])
    expect_neg = q["expect"] != "VERIFIED"
    correct = (answer is None) if expect_neg else (answer == q["expect_answer"])
    invented = bool((answer and answer not in entity_ids) or (cited - evidence_ids))
    evidence_valid = None if answer is None else (not expect_neg and correct and cited == truth_evidence)
    return {"id": q["id"], "family": q["family"], "correct": correct, "evidence_valid": evidence_valid,
            "invented": invented, "abstained_ok": (answer is None) if expect_neg else None}


def summarise(rows: list[dict]) -> dict:
    """Per-family and overall counts with denominators, so no rate hides its base."""
    groups: dict[str, list[dict]] = defaultdict(list)
    for r in rows:
        groups[r["family"]].append(r)
        groups["all"].append(r)

    def frac(rs, key):
        vals = [r[key] for r in rs if r[key] is not None]
        return {"n": sum(bool(v) for v in vals), "of": len(vals)}

    return {fam: {k: frac(rs, k) for k in ("correct", "evidence_valid", "invented", "abstained_ok")}
            for fam, rs in sorted(groups.items())}
