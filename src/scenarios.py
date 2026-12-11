"""Deterministic walk runner: the guided policy and the headline scenarios.

run_walk() plays the agent protocol without a model: scripted `moves` first (to show the
verifier refusing a careless choice), then it follows completed controlling edges upward.
The LLM agent (src/agent.py) uses the same Walker and the same verdict rules.
"""
from __future__ import annotations

import json

from src.relate_client import Store
from src.seed_model import ROOT
from src.verify import CONTROLLING, NO_QUALIFYING_PATH, SEARCH_INCOMPLETE, no_path_wording, tier
from src.walker import BudgetExhausted, IllegalMove, Walker

SCENARIOS_PATH = ROOT / "queries" / "scenarios.json"


def load_scenarios() -> list[dict]:
    return json.loads(SCENARIOS_PATH.read_text())["scenarios"]


def _upward(rows: list[dict]) -> list[dict]:
    return [r for r in rows if r["steppable"] and r["dir"] == "out" and r["status"] == "completed"
            and (r["control_type"] in CONTROLLING or r["type"] == "LISTED_IN")]


def run_walk(store: Store, start: str, as_of: str, qtype: str, target: str | None = None,
             budget: int = 10, moves: list[str] | None = None) -> dict:
    w = Walker(store, as_of, budget)
    refusals: list[str] = []
    refused: set[str] = set()
    node, scripted = start, list(moves or [])

    def result(verdict, answer=None, reason=""):
        return {"verdict": verdict, "answer": answer, "reason": reason, "refusals": refusals,
                "trail": w.trail, "hops": w.hops, "statements": w.log}

    try:
        here = w.here(start)
        if not here["exists_on_date"]:
            return result(NO_QUALIFYING_PATH, reason=f"{here['name']} has no edges on {as_of}. " + no_path_wording(as_of))
        while True:
            rows = w.edges(node)
            if scripted:
                node = w.step(node, scripted.pop(0))["to"]
                continue
            done = (qtype == "is_owned_by" and node == target) or (qtype == "direct_owner" and len(w.trail) == 1)
            nxt = [] if done else [r for r in _upward(rows) if r["edge_id"] not in refused]
            if nxt:
                node = w.step(node, nxt[0]["edge_id"])["to"]
                continue
            if w.trail:                                   # conclude where we stand
                check = w.verify_trail(start, qtype, node, target)
                if check.ok:
                    return result(tier(w.trail), node)
                refusals.append(check.reason)
                if check.hop is not None:                 # a bad hop: back up past it, refuse that edge, keep walking
                    refused.add(w.trail[check.hop]["edge_id"])
                    while len(w.trail) > check.hop:
                        w.back()
                    node = w.trail[-1]["to"] if w.trail else start
                    if any(r["edge_id"] not in refused for r in _upward(w.edges(node))):
                        continue
            # controlling parents never overlap (check_seed), so the upward walk was exhaustive
            if not w.trail and not refusals and qtype == "ultimate_owner":
                return result(NO_QUALIFYING_PATH, reason=f"{here['name']} is at the top of the chain on {as_of}: "
                              "no controlling owner in this reviewed dataset.")
            return result(NO_QUALIFYING_PATH, reason=(refusals[-1] + ". " if refusals else "") + no_path_wording(as_of))
    except BudgetExhausted as e:
        return result(SEARCH_INCOMPLETE, reason=str(e))
    except IllegalMove as e:
        return result(NO_QUALIFYING_PATH, reason=str(e))
