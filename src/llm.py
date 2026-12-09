"""Provider-neutral model interface for the agent and baselines.

The model never writes Cypher. It replies with one JSON object, validated here:
  {"action": "step", "edge_id": "...", "reason": "..."}
  {"action": "conclude", "answer_entity_id": "..."}
  {"action": "abstain", "reason": "..."}
Adapters (OpenAI first, Anthropic second) are added on top of this module.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field

ACTIONS = {"step": {"edge_id"}, "conclude": {"answer_entity_id"}, "abstain": {"reason"}}


class InvalidReply(ValueError):
    """The model's reply is not exactly one valid move. Costs a hop; retried once."""


def parse_move(text: str) -> dict:
    """Parse and validate one move. Raises InvalidReply with a reason the model can read."""
    try:
        move = json.loads(text)
    except json.JSONDecodeError as e:
        raise InvalidReply(f"reply is not JSON: {e.msg}") from None
    if not isinstance(move, dict):
        raise InvalidReply("reply must be one JSON object")
    action = move.get("action")
    if action not in ACTIONS:
        raise InvalidReply(f"action must be one of {sorted(ACTIONS)}")
    for key in ACTIONS[action]:
        if not isinstance(move.get(key), str) or not move[key].strip():
            raise InvalidReply(f"'{action}' needs a non-empty string '{key}'")
    return move


def normalise_usage(usage: dict | None) -> dict:
    """One {input, output} record whatever the provider calls its token fields."""
    u = usage or {}
    return {"input": int(u.get("input_tokens", u.get("prompt_tokens", 0)) or 0),
            "output": int(u.get("output_tokens", u.get("completion_tokens", 0)) or 0)}


@dataclass
class ScriptedLLM:
    """Test double: replays fixed replies and records what it was shown. No network."""
    replies: list[str]
    seen: list[dict] = field(default_factory=list)
    told: list[str] = field(default_factory=list)

    def next_move(self, state: dict) -> str:
        self.seen.append(state)
        return self.replies.pop(0) if self.replies else '{"action": "abstain", "reason": "script ended"}'

    def tell(self, message: str) -> None:
        self.told.append(message)
