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
    assert r["verdict"] == "NO_QUALIFYING_PATH" and "chain stops early" in r["refusals"][0]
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
