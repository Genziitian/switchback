"""Provider-neutral model interface for the agent and baselines.

The model never writes Cypher. It replies with one JSON object, validated here:
  {"action": "step", "edge_id": "...", "reason": "..."}
  {"action": "conclude", "answer_entity_id": "..."}
  {"action": "abstain", "reason": "..."}
Adapters (OpenAI first, Anthropic second) are added on top of this module.
"""
from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from dataclasses import dataclass, field

SYSTEM_PROMPT = """You answer media-ownership questions by walking an ownership graph one edge at a time.
You never write queries. Each turn you get JSON: question, as_of, here (your current node),
edges (the only moves the engine allows from here on that date), trail (hops so far), hops_left.

Rules:
- Ownership means a completed OWNED_BY edge walked upward (dir "out") whose control_type is
  wholly_owned, majority or voting. jv_minority stakes, intended (signed, not closed) deals
  and PARTICIPATED_IN rows (steppable false) never establish ownership.
- Dates are half-open: an edge holds when valid_from <= as_of < valid_to; no valid_to means still in force.
- For an ultimate owner, keep stepping up until no upward controlling edge is left, then conclude there.
- Only use an edge_id from the offered edges. Never guess an id.
- If no qualifying path exists, abstain.

Reply with exactly one JSON object and nothing else:
{"action": "step", "edge_id": "...", "reason": "..."}
{"action": "conclude", "answer_entity_id": "..."}
{"action": "abstain", "reason": "..."}"""

ACTIONS = {"step": {"edge_id"}, "conclude": {"answer_entity_id"}, "abstain": {"reason"}}


class InvalidReply(ValueError):
    """The model's reply is not exactly one valid move. Costs a hop; retried once."""


def extract_json(text: str):
    """The first JSON value in a reply, ignoring code fences and prose around it.
    Used the same way for the walker and both baselines, so no system is favoured."""
    text = (text or "").strip()
    start = min([i for i in (text.find("{"), text.find("[")) if i >= 0], default=-1)
    if start < 0:
        raise json.JSONDecodeError("no JSON object found", text, 0)
    return json.JSONDecoder().raw_decode(text[start:])[0]


def parse_move(text: str) -> dict:
    """Parse and validate one move. Raises InvalidReply with a reason the model can read."""
    try:
        move = extract_json(text)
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


class ChatLLM:
    """Shared conversation handling. Adapters only implement _send(messages) -> (text, usage).

    Notes from tell() are folded into the next user turn, so roles always alternate
    (Anthropic requires it). Every call is logged with normalised token usage.
    """

    def __init__(self, model: str, max_history: int = 24):
        self.model = model
        self.max_history = max_history
        self.messages: list[dict] = []
        self.pending: list[str] = []
        self.calls: list[dict] = []

    def _send(self, messages: list[dict], system: str = SYSTEM_PROMPT) -> tuple[str, dict]:
        raise NotImplementedError

    def complete(self, system: str, prompt: str) -> dict:
        """One stand-alone call outside the walk (baselines). Returns the parsed JSON reply."""
        text, usage = self._send([{"role": "user", "content": prompt}], system)
        self.calls.append({"reply": text, "usage": normalise_usage(usage)})
        try:
            reply = extract_json(text)
        except json.JSONDecodeError:
            return {"_invalid": text[:200]}
        return reply if isinstance(reply, dict) else {"_invalid": text[:200]}

    def _assistant_content(self, text: str):
        """What goes back into history for the model's turn. Adapters may keep richer blocks."""
        return text

    def tell(self, message: str) -> None:
        self.pending.append(message)

    def next_move(self, state: dict) -> str:
        content = "\n".join([*self.pending, json.dumps(state)])
        self.pending.clear()
        self.messages.append({"role": "user", "content": content})
        self.messages = self.messages[-self.max_history:]
        if self.messages[0]["role"] != "user":
            self.messages.pop(0)
        text, usage = self._send(self.messages)
        self.messages.append({"role": "assistant", "content": self._assistant_content(text)})
        self.calls.append({"reply": text, "usage": normalise_usage(usage)})
        return text

    @property
    def usage(self) -> dict:
        return {k: sum(c["usage"][k] for c in self.calls) for k in ("input", "output")}


class ProviderError(RuntimeError):
    """The provider refused the call. `fatal` means retrying cannot help (no credits, bad key)."""

    def __init__(self, message: str, fatal: bool = False):
        super().__init__(message)
        self.fatal = fatal


def _post(url: str, headers: dict, body: dict, timeout: float = 60) -> dict:
    req = urllib.request.Request(url, json.dumps(body).encode(), {"content-type": "application/json", **headers})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")
        if e.code == 401:
            raise ProviderError("the API key was rejected (HTTP 401): check the key in .env", fatal=True) from None
        if "insufficient_quota" in detail or "credit_balance" in detail:
            raise ProviderError("the account has no API credits left: add credits in the provider's billing page",
                                fatal=True) from None
        raise ProviderError(f"HTTP {e.code}: {detail[:300]}") from None


class OpenAILLM(ChatLLM):
    """OpenAI Chat Completions in JSON mode. Key from OPENAI_API_KEY; never logged.

    temperature=None omits the parameter, for models that reject it.
    """
    url = "https://api.openai.com/v1/chat/completions"

    def __init__(self, model: str, api_key: str | None = None, temperature: float | None = 0):
        super().__init__(model)
        self.api_key = api_key or os.environ["OPENAI_API_KEY"]
        self.temperature = temperature

    def _send(self, messages: list[dict], system: str = SYSTEM_PROMPT) -> tuple[str, dict]:
        body = {"model": self.model, "response_format": {"type": "json_object"},
                "messages": [{"role": "system", "content": system}, *messages]}
        if self.temperature is not None:
            body["temperature"] = self.temperature
        data = _post(self.url, {"authorization": f"Bearer {self.api_key}"}, body)
        return data["choices"][0]["message"]["content"] or "", data.get("usage") or {}


def load_dotenv(path: str = ".env") -> None:
    """Read KEY=VALUE lines into os.environ without overriding what is already set."""
    try:
        lines = open(path, encoding="utf-8").read().splitlines()
    except FileNotFoundError:
        return
    for line in lines:
        line = line.split("#", 1)[0].strip() if not line.lstrip().startswith("#") else ""
        if "=" in line:
            key, value = (x.strip() for x in line.split("=", 1))
            if key and value:
                os.environ.setdefault(key, value.strip("'\""))


def from_env(env: dict | None = None) -> ChatLLM:
    """Build the model client from SWITCHBACK_PROVIDER / SWITCHBACK_MODEL (+ the provider's key)."""
    env = os.environ if env is None else env
    provider = (env.get("SWITCHBACK_PROVIDER") or "openai").strip().lower()
    model = (env.get("SWITCHBACK_MODEL") or "").strip()
    if not model:
        raise SystemExit("Set SWITCHBACK_MODEL to an exact model id (see README, 'Bring your own key').")
    if provider == "openai":
        if not env.get("OPENAI_API_KEY"):
            raise SystemExit("Set OPENAI_API_KEY (e.g. in .env) to run the agent with OpenAI.")
        return OpenAILLM(model, api_key=env["OPENAI_API_KEY"])
    if provider == "anthropic":
        from src.llm_anthropic import AnthropicLLM
        return AnthropicLLM(model, effort=env.get("SWITCHBACK_EFFORT") or None)
    raise SystemExit(f"SWITCHBACK_PROVIDER must be openai or anthropic, not {provider!r}")
