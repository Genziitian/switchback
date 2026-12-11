"""Agent loop on the real store with a scripted model: no network, no key."""
import json

import pytest

from src.agent import model_state, run_agent
from src.llm import ScriptedLLM
from src.relate_client import open_store
from src.seed_model import STORE_PATH
from src.walker import Walker


@pytest.fixture(scope="module")
def store():
    with open_store(str(STORE_PATH)) as s:
        yield s


def test_state_has_only_engine_facts(store):
    w = Walker(store, "2020-06-01")
    s = model_state("Who owned CNN?", "2020-06-01", w.here("ent_cnn"), w.edges("ent_cnn"), w.trail, 10)
    assert s["here"] == {"id": "ent_cnn", "name": "CNN", "kind": "network"}
    assert [e["edge_id"] for e in s["edges"]] and all("evidence_id" not in e for e in s["edges"])
    assert "MATCH" not in json.dumps(s)


def mv(action, **kw):
    return json.dumps({"action": action, **kw})


def test_good_walk_is_verified(store):
    llm = ScriptedLLM([mv("step", edge_id="own_0017", reason="up"), mv("step", edge_id="own_0020", reason="up"),
                       mv("step", edge_id="own_0023", reason="up"), mv("conclude", answer_entity_id="ent_att")])
    r = run_agent(store, llm, "Who owned CNN?", "ent_cnn", "2020-06-01", "ultimate_owner")
    assert r["verdict"] == "VERIFIED" and r["answer"] == "ent_att" and r["hops"] == 3


def test_early_conclusion_is_refused_and_model_is_told(store):
    llm = ScriptedLLM([mv("step", edge_id="own_0017", reason="up"), mv("conclude", answer_entity_id="ent_turner")])
    r = run_agent(store, llm, "Who owned CNN?", "ent_cnn", "2020-06-01", "ultimate_owner")
    assert r["verdict"] == "SEARCH_INCOMPLETE" and "chain stops early" in r["refusals"][0]
    assert llm.told and "Refused" in llm.told[0]


def test_budget_gives_search_incomplete(store):
    llm = ScriptedLLM([mv("step", edge_id="own_0017", reason="up"), mv("step", edge_id="own_0020", reason="up"),
                       mv("step", edge_id="own_0023", reason="up")])
    r = run_agent(store, llm, "Who owned CNN?", "ent_cnn", "2020-06-01", "ultimate_owner", budget=2)
    assert r["verdict"] == "SEARCH_INCOMPLETE"


def test_invented_edge_is_refused_costs_a_hop_and_walk_goes_on(store):
    llm = ScriptedLLM([mv("step", edge_id="own_9999", reason="guess"), mv("step", edge_id="own_0017", reason="up"),
                       mv("step", edge_id="own_0020", reason="up"), mv("step", edge_id="own_0023", reason="up"),
                       mv("conclude", answer_entity_id="ent_att")])
    r = run_agent(store, llm, "Who owned CNN?", "ent_cnn", "2020-06-01", "ultimate_owner")
    assert r["verdict"] == "VERIFIED" and r["hops"] == 4
    assert "not a legal move" in llm.told[0]


def test_one_invalid_reply_is_retried_and_costs_a_hop(store):
    llm = ScriptedLLM(["sure! CNN is owned by AT&T", mv("step", edge_id="own_0017", reason="up"),
                       mv("conclude", answer_entity_id="ent_turner")])
    r = run_agent(store, llm, "Who directly owned CNN?", "ent_cnn", "2020-06-01", "direct_owner")
    assert r["verdict"] == "VERIFIED" and r["hops"] == 2 and "Invalid reply" in llm.told[0]


def test_two_invalid_replies_in_a_row_stop_the_search(store):
    llm = ScriptedLLM(["nope", "{}"])
    r = run_agent(store, llm, "Who owned CNN?", "ent_cnn", "2020-06-01", "ultimate_owner")
    assert r["verdict"] == "SEARCH_INCOMPLETE" and r["hops"] == 2


def test_endless_wrong_conclusions_hit_the_turn_limit(store):
    llm = ScriptedLLM([mv("conclude", answer_entity_id="ent_att")] * 50)
    r = run_agent(store, llm, "Who owned CNN?", "ent_cnn", "2020-06-01", "ultimate_owner", budget=3)
    assert r["verdict"] == "SEARCH_INCOMPLETE" and "turn limit" in r["reason"]


def test_signed_not_closed_deal_never_verifies(store):
    llm = ScriptedLLM([mv("step", edge_id="own_0013", reason="Disney deal"), mv("conclude", answer_entity_id="ent_disney")])
    r = run_agent(store, llm, "Did Disney own 21CF?", "ent_21cf", "2018-06-01", "is_owned_by", target="ent_disney")
    assert r["verdict"] == "NO_QUALIFYING_PATH" and "intended" in r["refusals"][0]
    assert llm.seen[0]["edges"][0]["status"] == "intended"     # the model saw the label and still fell for it


def test_cli_agent_runs_with_a_scripted_model(monkeypatch, tmp_path, capsys):
    from src import cli
    llm = ScriptedLLM([mv("step", edge_id="own_0017", reason="up"), mv("conclude", answer_entity_id="ent_turner")])
    llm.model, llm.calls, llm.usage = "scripted", [], {"input": 0, "output": 0}
    monkeypatch.setattr(cli.llm_mod, "from_env", lambda: llm)
    log = tmp_path / "run.json"
    assert cli.main(["agent", "ent_cnn", "2020-06-01", "--owner", "ent_turner", "--brief", "--log", str(log)]) == 0
    assert "VERIFIED" in capsys.readouterr().out
    assert json.loads(log.read_text())["result"]["answer"] == "ent_turner"


def test_giving_up_on_a_real_path_is_never_a_negative(store):
    r = run_agent(store, ScriptedLLM([mv("abstain", reason="unsure")]), "Who owned CNN?", "ent_cnn", "2020-06-01", "ultimate_owner")
    assert r["verdict"] == "SEARCH_INCOMPLETE" and r["answer"] is None


def test_abstaining_when_no_path_exists_is_confirmed_by_the_engine(store):
    r = run_agent(store, ScriptedLLM([mv("abstain", reason="no path")]), "Did Disney own Fox News?", "ent_fox_news",
                  "2020-01-01", "is_owned_by", target="ent_disney")
    assert r["verdict"] == "NO_QUALIFYING_PATH" and "confirms" in r["reason"]
