"""Phase 2 gate against the committed store: the headline answers match the filings."""
import json

import pytest

from src.relate_client import open_store
from src.seed_model import HASHES_PATH, STORE_PATH, excerpt_sha256

ULTIMATE = (
    "MATCH p = SHORTEST 1 (a:Entity {id:$id})-[r:OWNED_BY WHERE r.status = 'completed' AND r.valid_from <= date($d) "
    "AND (r.valid_to IS NULL OR date($d) < r.valid_to)]->*(top:Entity) "
    "WHERE NOT EXISTS { (top)-[r2:OWNED_BY WHERE r2.status = 'completed' AND r2.valid_from <= date($d) "
    "AND (r2.valid_to IS NULL OR date($d) < r2.valid_to)]->(:Entity) } "
    "RETURN top.id AS top, [n IN nodes(p) | n.id] AS path"
)

CASES = [
    ("ent_fox_news", "2019-03-18", "ent_21cf"),      # day before the Fox Corporation distribution
    ("ent_fox_news", "2019-03-19", "ent_fox_corp"),  # distribution day: Fox News went to Fox Corp, not Disney
    ("ent_fx", "2019-03-19", "ent_21cf"),            # FX stayed with 21CF...
    ("ent_fx", "2019-03-20", "ent_disney"),          # ...which Disney acquired the next day
    ("ent_cnn", "2017-06-01", "ent_time_warner"),    # CNN owner 1
    ("ent_cnn", "2018-06-14", "ent_att"),            # CNN owner 2 (AT&T closing day)
    ("ent_cnn", "2023-06-01", "ent_wbd"),            # CNN owner 3
    ("ent_wsj", "2020-06-01", "ent_news_corp"),      # trap: WSJ is News Corp's, never Fox's or Disney's
]


@pytest.fixture(scope="module")
def store():
    with open_store(str(STORE_PATH), read_only=True) as s:
        yield s


@pytest.mark.parametrize("asset,day,owner", CASES)
def test_ultimate_owner(store, asset, day, owner):
    rows = store.run(ULTIMATE, {"id": asset, "d": day}).rows
    assert rows and rows[0]["top"] == owner, rows


def test_intended_edge_is_not_ownership(store):
    # 2018-01-01: the Disney–21CF agreement was signed but not closed
    assert store.run(ULTIMATE, {"id": "ent_21cf", "d": "2018-01-01"}).rows[0]["top"] == "ent_21cf"


def test_evidence_hashes_match_git(store):
    committed = json.loads(HASHES_PATH.read_text())
    rows = store.run("MATCH (v:Evidence) RETURN v.id AS id, v.excerpt AS x, v.sha256 AS h").rows
    assert len(rows) == len(committed)
    for r in rows:
        assert r["h"] == committed[r["id"]] == excerpt_sha256(r["x"]), r["id"]
