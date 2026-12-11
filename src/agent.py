"""The LLM agent: the model picks one legal move at a time; the verifier decides.

The model never sees Cypher and never writes it. Each turn it gets a JSON state
{question, as_of, here, edges, trail, hops_left} and replies with one move (src/llm.py).
"""
from __future__ import annotations

from src.llm import InvalidReply, parse_move
from src.scenarios import run_walk
from src.verify import NO_QUALIFYING_PATH, SEARCH_INCOMPLETE, VERIFIED, no_path_wording
from src.walker import DEFAULT_BUDGET, BudgetExhausted, IllegalMove, Walker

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


def run_agent(store, llm, question: str, start: str, as_of: str, qtype: str,
              target: str | None = None, budget: int = DEFAULT_BUDGET) -> dict:
    """Walk with the model choosing moves. Every conclusion goes through verify_trail."""
    w = Walker(store, as_of, budget)
    turns: list[dict] = []
    refusals: list[str] = []
    node, bad_replies = start, 0

    def result(verdict, answer=None, reason=""):
        return {"verdict": verdict, "answer": answer, "reason": reason, "refusals": refusals,
                "trail": w.trail, "hops": w.hops, "turns": turns, "statements": w.log}

    try:
        here = w.here(start)
        if not here["exists_on_date"]:
            return result(NO_QUALIFYING_PATH, reason=f"{here['name']} has no edges on {as_of}. " + no_path_wording(as_of))
        while True:
            if len(turns) >= 2 * budget:                    # refused conclusions cost no hop; cap turns too
                raise BudgetExhausted(f"turn limit of {2 * budget} reached")
            state = model_state(question, as_of, w.here(node), w.edges(node), w.trail, budget - w.hops)
            try:
                move = parse_move(llm.next_move(state))
                bad_replies = 0
            except InvalidReply as e:                       # costs a hop; retried once
                if w.hops >= budget:
                    raise BudgetExhausted(f"hop budget of {budget} reached") from e
                w.hops += 1
                bad_replies += 1
                turns.append({"node": node, "invalid": str(e)})
                if bad_replies > 1:
                    return result(SEARCH_INCOMPLETE, reason=f"two invalid replies in a row: {e}")
                llm.tell(f"Invalid reply: {e}. Reply with exactly one JSON move.")
                continue
            turns.append({"node": node, "move": move})
            if move["action"] == "step":
                try:
                    node = w.step(node, move["edge_id"])["to"]
                except IllegalMove as e:                    # already cost a hop inside step()
                    llm.tell(f"Refused: {e}. Pick an edge_id from the offered edges.")
            elif move["action"] == "conclude":
                check = w.verify_trail(start, qtype, move["answer_entity_id"], target)
                if check.ok:
                    return result(VERIFIED, move["answer_entity_id"])
                refusals.append(check.reason)
                llm.tell(f"Refused: {check.reason}. Keep walking or abstain.")
            else:
                # A model giving up is not evidence of absence. Only the engine's own exhaustive
                # search may report a negative; otherwise the honest verdict is SEARCH_INCOMPLETE.
                engine = run_walk(store, start, as_of, qtype, target, budget=max(budget, 10))
                if engine["verdict"] == NO_QUALIFYING_PATH:
                    return result(NO_QUALIFYING_PATH, reason=f"model abstained ({move['reason']}); the engine's "
                                  f"exhaustive search confirms it. " + no_path_wording(as_of))
                return result(SEARCH_INCOMPLETE, reason=f"model abstained ({move['reason']}), but the engine did "
                              "not confirm a negative, so this is not reported as one.")
    except BudgetExhausted as e:
        return result(SEARCH_INCOMPLETE, reason=str(e))
