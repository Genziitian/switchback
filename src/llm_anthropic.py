"""Anthropic adapter, on the official `anthropic` SDK. Key from ANTHROPIC_API_KEY
(or an `ant auth login` profile); never logged.

Current Claude models reject sampling parameters, so no temperature is sent, and
thinking is always on. Each assistant turn goes back into history unchanged (thinking
blocks included) and history is never trimmed, as the API requires.
"""
from __future__ import annotations

from src.llm import SYSTEM_PROMPT, ChatLLM


class AnthropicLLM(ChatLLM):
    def __init__(self, model: str, client=None, effort: str | None = None, max_tokens: int = 16000):
        super().__init__(model, max_history=10**6)
        if client is None:
            import anthropic                      # imported lazily: OpenAI users don't need it
            client = anthropic.Anthropic()
        self.client = client
        self.effort = effort
        self.max_tokens = max_tokens
        self._content: list = []

    def _send(self, messages: list[dict], system: str = SYSTEM_PROMPT) -> tuple[str, dict]:
        kwargs = {"output_config": {"effort": self.effort}} if self.effort else {}
        r = self.client.messages.create(model=self.model, max_tokens=self.max_tokens,
                                        system=system, messages=messages, **kwargs)
        self._content = [b.to_dict() for b in r.content]
        if r.stop_reason == "refusal":            # counts as an invalid reply, like any non-move
            return "", r.usage.to_dict()
        return "".join(b.text for b in r.content if b.type == "text"), r.usage.to_dict()

    def _assistant_content(self, text: str):
        return self._content or text
