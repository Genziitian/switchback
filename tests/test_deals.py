"""Following a deal: the graph's answer must match a plain read of the same Exhibit 21 lists."""
import json
import re

import pytest

from src.relate_client import open_store
from src.seed_model import ROOT, STORE_PATH
from src.walker import Q

MANIFEST = json.loads((ROOT / "data" / "edgar_manifest.json").read_text())


def run(name, **params):
    with open_store(str(STORE_PATH)) as s:
        out = s.run(Q[name], params)
    return out.rows if hasattr(out, "rows") else out


def key(name):
    """The store's rule for "same legal name": case and punctuation ignored."""
    return re.sub(r"[^a-z0-9]+", " ", name.lower()).strip()


def names(m):
    """Raw names in one exhibit, read from the parsed file and never from the store."""
    lines = (ROOT / "data" / m["rows"]).read_text().splitlines()
    return {key(json.loads(x)[0]) for x in lines}


@pytest.mark.parametrize("gid", ["ent_time_warner", "ent_21cf"])
def test_moves_match_the_exhibits(gid):
    last = max((m for m in MANIFEST if m["group_id"] == gid), key=lambda m: m["period"])
    before = names(last)
    rows = run("deal_moves", gid=gid)
    assert {r["id"] for r in rows} == before
    expected = {(n, m["group_id"]) for m in MANIFEST if m["group_id"] != gid and m["period"] > last["period"]
                for n in before & names(m)}
    assert {(r["id"], r["to_id"]) for r in rows if r["to_id"]} == expected


def test_one_deal_sent_fox_news_and_fx_to_different_owners():
    rows = run("deal_outlets", gid="ent_21cf", before="2019-03-18", after="2019-03-20")
    top = {r["id"]: r["to_id"] for r in rows}
    assert top["ent_fox_news"] == "ent_fox_corp"
    assert top["ent_fx"] == "ent_disney"


def test_only_groups_with_a_list_before_the_deal_are_offered():
    assert {r["group_id"] for r in run("deal_groups")} == {"ent_time_warner", "ent_21cf"}
