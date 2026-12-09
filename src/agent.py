"""The LLM agent: the model picks one legal move at a time; the verifier decides.

The model never sees Cypher and never writes it. Each turn it gets a JSON state
{question, as_of, here, edges, trail, hops_left} and replies with one move (src/llm.py).
"""
from __future__ import annotations

EDGE_KEYS = ("edge_id", "type", "dir", "to_id", "to_name", "valid_from", "valid_to",
             "status", "control_type", "stake_note", "steppable")
HOP_KEYS = ("from", "edge_id", "to", "to_name", "status", "control_type", "valid_from", "valid_to")


def _pick(row: dict, keys: tuple[str, ...]) -> dict:
    return {k: row[k] for k in keys if row.get(k) is not None}


def model_state(question: str, as_of: str, here: dict, edges: list[dict], trail: list[dict],
                hops_left: int) -> dict:
    """What the model sees on one turn: only facts the engine returned, no query text."""
    return {
        "question": question,
        "as_of": as_of,
        "here": {"id": here["id"], "name": here["name"], "kind": here.get("kind")},
        "edges": [_pick(r, EDGE_KEYS) for r in edges],
        "trail": [_pick(h, HOP_KEYS) for h in trail],
        "hops_left": hops_left,
    }
