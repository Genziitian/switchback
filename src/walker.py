"""The walker: the engine offers only legal, date-valid moves; the caller picks one.

Five primitives: find, here, edges, step, verify_trail (+ back). The Cypher lives in
queries/walker.cypher, shared with the browser.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path

from src.relate_client import StatementTimeout, Store
from src.seed_model import HASHES_PATH, ROOT
from src.verify import Check, verify

QUERIES_PATH = ROOT / "queries" / "walker.cypher"
MANIFEST_PATH = ROOT / "data" / "edgar_manifest.json"
DEFAULT_BUDGET = 10
ACCESSION = re.compile(r"^\d{10}-\d{2}-\d{6}$")
LISTED_PREFIX = "listed:"


def is_entity_id(node: str) -> bool:
    """Hand-checked entities and listing groups use ent_ ids; listed companies use their normalised name."""
    return node.startswith("ent_")


def committed_hashes() -> dict[str, str]:
    """Evidence passage hashes, plus the SHA-256 of every imported Exhibit 21, keyed by accession."""
    out = json.loads(HASHES_PATH.read_text()) if HASHES_PATH.exists() else {}
    if MANIFEST_PATH.exists():
        out.update({m["accession"]: m["sha256"] for m in json.loads(MANIFEST_PATH.read_text())})
    return out


def load_queries(path: Path = QUERIES_PATH) -> dict[str, str]:
    text = path.read_text(encoding="utf-8")
    blocks = re.finditer(r"^// @name (\w+)\n(.*?)(?=^// @name |\Z)", text, re.S | re.M)
    return {m.group(1): m.group(2).strip() for m in blocks}


Q = load_queries()


class IllegalMove(Exception):
    """The edge was not offered by edges() for this node on this date."""


class BudgetExhausted(Exception):
    """Hop budget or statement timeout reached: SEARCH_INCOMPLETE, never a negative."""


FULLTEXT_SPECIAL = re.compile(r'([+\-&|!(){}\[\]^"~*?:\\/])')


def fulltext_term(text: str) -> str:
    """Escape full-text query syntax, so a legal name like "Spacial (Mauritius) Ltd." is searched as text."""
    return FULLTEXT_SPECIAL.sub(r"\\\1", text or "")


@dataclass
class Walker:
    store: Store
    as_of: str
    budget: int = DEFAULT_BUDGET
    hops: int = 0
    trail: list[dict] = field(default_factory=list)
    legal: dict[str, dict[str, dict]] = field(default_factory=dict)
    log: list[dict] = field(default_factory=list)   # every statement run: name, params, rows, execute_ms

    def _run(self, name: str, params: dict) -> list[dict]:
        try:
            res = self.store.run(Q[name], params)
        except StatementTimeout as e:
            raise BudgetExhausted(f"statement timeout in {name}") from e
        self.log.append({"name": name, "params": params, "rows": len(res.rows), "execute_ms": res.execute_ms})
        self._last_ms = res.execute_ms
        return res.rows

    # ---- primitives -------------------------------------------------------
    def meta(self) -> tuple[str, str]:
        m = self._run("meta", {})[0]
        return m["corpus_start"], m["corpus_end"]

    def find(self, text: str) -> dict:
        rows = self._run("find", {"q": fulltext_term(text)})
        t = text.strip().lower()
        exact = [r for r in rows if r["name"].lower() == t or t in [a.lower() for a in (r["aliases"] or [])]]
        cands = exact or rows
        return {"query": text, "candidates": cands, "ambiguous": len(cands) != 1}

    def here(self, node: str) -> dict:
        if not is_entity_id(node):                      # a company from the Exhibit 21 lists
            rows = self._run("listed_here", {"id": node, "as_of": self.as_of})
            if not rows:
                raise IllegalMove(f"unknown company {node!r}")
            r = rows[0]
            r["in_corpus"] = r["exists_on_date"] = r["edges_on_date"] > 0
            return r
        rows = self._run("here", {"id": node, "as_of": self.as_of}) or self._run("group_here", {"id": node})
        if not rows:
            raise IllegalMove(f"unknown entity {node!r}")
        r = rows[0]
        lo, hi = self.meta()
        r["in_corpus"] = lo <= self.as_of <= hi
        r["exists_on_date"] = r["in_corpus"] and r["edges_on_date"] > 0
        return r

    def edges(self, node: str) -> list[dict]:
        name = "edges" if is_entity_id(node) else "listed_edges"
        rows = self._run(name, {"id": node, "as_of": self.as_of})
        rows.sort(key=lambda r: (r["type"] not in ("OWNED_BY", "LISTED_IN"), r["dir"] != "out",
                                 r["status"] != "completed", r["to_name"]))
        for r in rows:
            r["steppable"] = r["type"] in ("OWNED_BY", "LISTED_IN")
        self.legal[node] = {r["edge_id"]: r for r in rows if r["steppable"]}
        return rows

    def step(self, node: str, edge_id: str) -> dict:
        if self.hops >= self.budget:
            raise BudgetExhausted(f"hop budget of {self.budget} reached")
        self.hops += 1                                  # an illegal move still costs a hop
        if edge_id not in self.legal.get(node, {}):
            raise IllegalMove(f"{edge_id} is not a legal move from {node} on {self.as_of}")
        if edge_id.startswith(LISTED_PREFIX):
            rows = self._run("listed_step", {"id": node, "accession": edge_id[len(LISTED_PREFIX):], "as_of": self.as_of})
        else:
            rows = self._run("step", {"id": node, "edge_id": edge_id, "as_of": self.as_of})
        if not rows:
            raise IllegalMove(f"{edge_id} re-check failed inside Relate")
        r = rows[0]
        hop = {
            "from": r["from_id"], "edge_id": r["edge_id"], "type": r["type"], "dir": r["dir"], "to": r["to_id"],
            "to_name": r["to_name"], "status": r["status"], "control_type": r["control_type"],
            "valid_from": r["valid_from"], "valid_to": r["valid_to"], "evidence_id": r["evidence_id"],
            "tx_id": r["tx_id"], "indirect": bool(r.get("indirect")), "execute_ms": self._last_ms,
        }
        self.trail.append(hop)
        return hop

    def back(self) -> dict | None:
        """Pop the last hop so the trail stays a connected path. Does not refund the hop."""
        return self.trail.pop() if self.trail else None

    def evidence(self, evidence_id: str) -> dict | None:
        rows = self._run("disclosure" if ACCESSION.match(evidence_id or "") else "evidence", {"id": evidence_id})
        return rows[0] if rows else None

    def has_valid_parent(self, node: str) -> bool:
        return bool(self._run("parent", {"id": node, "as_of": self.as_of}))

    def verify_trail(self, start: str, qtype: str, answer: str | None, target: str | None = None) -> Check:
        evs = {h["evidence_id"]: self.evidence(h["evidence_id"]) for h in self.trail if h.get("evidence_id")}
        evs = {k: v for k, v in evs.items() if v}
        return verify(self.trail, qtype, self.as_of, start, answer, evs, self.has_valid_parent,
                      self.meta(), target=target, committed_hashes=committed_hashes())

    def ground_truth(self, node: str) -> dict | None:
        rows = self._run("ground_truth", {"id": node, "as_of": self.as_of})
        return rows[0] if rows else None
