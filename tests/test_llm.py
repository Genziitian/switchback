import pytest

from src.llm import InvalidReply, ScriptedLLM, normalise_usage, parse_move


def test_valid_moves():
    assert parse_move('{"action":"step","edge_id":"own_0004","reason":"up"}')["edge_id"] == "own_0004"
    assert parse_move('{"action":"conclude","answer_entity_id":"ent_disney"}')["action"] == "conclude"
    assert parse_move('{"action":"abstain","reason":"no path"}')["action"] == "abstain"


@pytest.mark.parametrize("text", ["not json", "[1]", '{"action":"jump"}', '{"action":"step"}', '{"action":"conclude","answer_entity_id":""}'])
def test_invalid_moves(text):
    with pytest.raises(InvalidReply):
        parse_move(text)


def test_usage_normalised_across_providers():
    assert normalise_usage({"prompt_tokens": 10, "completion_tokens": 3}) == {"input": 10, "output": 3}
    assert normalise_usage({"input_tokens": 7, "output_tokens": 2}) == {"input": 7, "output": 2}
    assert normalise_usage(None) == {"input": 0, "output": 0}


def test_scripted_llm_records_state_and_abstains_when_done():
    llm = ScriptedLLM(['{"action":"step","edge_id":"e","reason":"r"}'])
    assert parse_move(llm.next_move({"here": 1}))["action"] == "step"
    assert parse_move(llm.next_move({"here": 2}))["action"] == "abstain"
    assert len(llm.seen) == 2


def test_system_prompt_names_every_action_and_the_date_rule():
    from src.llm import ACTIONS, SYSTEM_PROMPT
    assert all(f'"action": "{a}"' in SYSTEM_PROMPT for a in ACTIONS)
    assert "valid_from <= as_of < valid_to" in SYSTEM_PROMPT and "Cypher" not in SYSTEM_PROMPT


def test_chat_folds_notes_into_next_user_turn_and_sums_usage():
    from src.llm import ChatLLM

    class Fake(ChatLLM):
        def _send(self, messages):
            self.last = [dict(m) for m in messages]
            return '{"action":"abstain","reason":"x"}', {"prompt_tokens": 5, "completion_tokens": 1}

    llm = Fake("m")
    llm.next_move({"turn": 1})
    llm.tell("Refused: bad edge.")
    llm.next_move({"turn": 2})
    roles = [m["role"] for m in llm.last]
    assert roles == ["user", "assistant", "user"]
    assert llm.last[-1]["content"].startswith("Refused: bad edge.\n{")
    assert llm.usage == {"input": 10, "output": 2}


def fake_post(response):
    sent = {}

    def post(url, headers, body, timeout=60):
        sent.update(url=url, headers=headers, body=body)
        return response
    return post, sent


def test_openai_request_shape(monkeypatch):
    import src.llm as llm
    post, sent = fake_post({"choices": [{"message": {"content": '{"action":"abstain","reason":"r"}'}}],
                            "usage": {"prompt_tokens": 9, "completion_tokens": 4}})
    monkeypatch.setattr(llm, "_post", post)
    m = llm.OpenAILLM("some-model", api_key="k")
    assert parse_move(m.next_move({"here": "x"}))["action"] == "abstain"
    assert sent["body"]["messages"][0]["role"] == "system" and sent["body"]["temperature"] == 0
    assert sent["body"]["response_format"] == {"type": "json_object"} and m.usage == {"input": 9, "output": 4}


def test_anthropic_adapter_keeps_blocks_and_sends_no_temperature():
    from types import SimpleNamespace as NS

    from src.llm_anthropic import AnthropicLLM

    class Block(NS):
        def to_dict(self):
            return dict(vars(self))

    class Usage(NS):
        def to_dict(self):
            return dict(vars(self))

    calls = []

    class Messages:
        def create(self, **kw):
            calls.append(kw)
            return NS(stop_reason="end_turn", usage=Usage(input_tokens=7, output_tokens=2),
                      content=[Block(type="thinking", thinking="", signature="s"),
                               Block(type="text", text='{"action":"abstain","reason":"r"}')])

    m = AnthropicLLM("claude-opus-5-5", client=NS(messages=Messages()), effort="low")
    assert parse_move(m.next_move({"turn": 1}))["action"] == "abstain"
    m.next_move({"turn": 2})
    assert "temperature" not in calls[0] and calls[0]["output_config"] == {"effort": "low"}
    assert calls[1]["messages"][1]["content"][0]["type"] == "thinking"   # passed back unchanged
    assert m.usage == {"input": 14, "output": 4}


def test_from_env_picks_provider_and_explains_missing_settings():
    from src.llm import OpenAILLM, from_env
    assert isinstance(from_env({"SWITCHBACK_MODEL": "m", "OPENAI_API_KEY": "k"}), OpenAILLM)
    for env in ({}, {"SWITCHBACK_MODEL": "m"}, {"SWITCHBACK_MODEL": "m", "SWITCHBACK_PROVIDER": "x"}):
        with pytest.raises(SystemExit):
            from_env(env)


def test_load_dotenv_skips_comments_blanks_and_set_values(tmp_path, monkeypatch):
    from src.llm import load_dotenv
    f = tmp_path / ".env"
    f.write_text('# c\nSB_A=1   # note\nSB_B=\nSB_C="x"\nSB_D=new\n')
    monkeypatch.setenv("SB_D", "old")
    for k in ("SB_A", "SB_B", "SB_C"):
        monkeypatch.delenv(k, raising=False)
    load_dotenv(str(f))
    import os
    assert os.environ["SB_A"] == "1" and "SB_B" not in os.environ and os.environ["SB_C"] == "x"
    assert os.environ["SB_D"] == "old"


def test_no_credits_is_a_clear_fatal_error(monkeypatch):
    import io
    import urllib.error

    import src.llm as llm

    def boom(*a, **k):
        raise urllib.error.HTTPError("u", 429, "x", {}, io.BytesIO(b'{"error":{"code":"credit_balance_exhausted"}}'))
    monkeypatch.setattr(llm.urllib.request, "urlopen", boom)
    with pytest.raises(llm.ProviderError) as e:
        llm.OpenAILLM("m", api_key="k").next_move({})
    assert e.value.fatal and "credits" in str(e.value)


def test_complete_is_one_call_outside_the_walk(monkeypatch):
    import src.llm as llm
    post, sent = fake_post({"choices": [{"message": {"content": '{"answer_entity_id": null}'}}], "usage": {}})
    monkeypatch.setattr(llm, "_post", post)
    m = llm.OpenAILLM("m", api_key="k")
    assert m.complete("SYS", "Q") == {"answer_entity_id": None}
    assert sent["body"]["messages"][0] == {"role": "system", "content": "SYS"} and m.messages == []
    post, _ = fake_post({"choices": [{"message": {"content": "oops"}}], "usage": {}})
    monkeypatch.setattr(llm, "_post", post)
    assert "_invalid" in m.complete("SYS", "Q")


def test_json_in_fences_or_followed_by_prose_is_read():
    fenced = '```json\n{"action":"conclude","answer_entity_id":"ent_att"}\n```'
    trailing = '{"action":"abstain","reason":"r"}  Because nothing qualifies.'
    assert parse_move(fenced)["answer_entity_id"] == "ent_att"
    assert parse_move(trailing)["action"] == "abstain"
    with pytest.raises(InvalidReply):
        parse_move("I think it's AT&T.")
