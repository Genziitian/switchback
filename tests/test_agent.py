"""Agent loop on the real store with a scripted model: no network, no key."""
import json

import pytest

from src.agent import model_state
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
