"""check_seed catches curation mistakes; build_graph's rendered script runs on Relate."""
import copy

from src.build_graph import render
from src.check_seed import check
from src.relate_client import open_store, split_script

ACC = "0000000000-19-000001"
DATES = {d: [ACC] for d in ("2019-03-20", "2013-06-28")}

FIXTURE = {
    "meta": {"corpus_end": "2024-12-31"},
    "entities": [
        {"id": "ent_a", "name": "Asset's \"A\" \\ Co", "entity_kind": "network", "aliases": ["A", "Asset A"]},
        {"id": "ent_p1", "name": "Parent One", "entity_kind": "corporation"},
        {"id": "ent_p2", "name": "Parent Two", "entity_kind": "corporation"},
    ],
    "transactions": [
        {"id": "tx_1", "name": "Deal", "tx_kind": "acquisition", "announced_date": None, "effective_date": "2019-03-20"}
    ],
    "evidence": [
        {"id": "ev_1", "doc_type": "8-K", "issuer": "Parent Two", "accession": ACC, "filing_date": "2019-03-20",
         "section": "Item 2.01", "url": "https://www.sec.gov/Archives/x", "excerpt": "On March 20, 2019 it’s done."}
    ],
    "owned_by": [
        {"edge_id": "own_1", "from": "ent_a", "to": "ent_p1", "valid_from": "2013-06-28", "valid_to": "2019-03-20",
         "status": "completed", "control_type": "wholly_owned", "tx_id": None, "evidence_id": "ev_1"},
        {"edge_id": "own_2", "from": "ent_a", "to": "ent_p2", "valid_from": "2019-03-20", "valid_to": None,
         "status": "completed", "control_type": "wholly_owned", "tx_id": "tx_1", "evidence_id": "ev_1"},
    ],
    "participated_in": [
        {"edge_id": "par_1", "from": "ent_p2", "tx": "tx_1", "role": "acquirer", "evidence_id": "ev_1"}
    ],
}


def test_fixture_is_clean():
    assert check(FIXTURE, DATES) == []


def test_overlap_and_dangling_and_unconfirmed_date():
    bad = copy.deepcopy(FIXTURE)
    bad["owned_by"][1]["valid_from"] = "2019-03-19"   # overlaps own_1, and the date is unconfirmed
    bad["owned_by"][0]["evidence_id"] = "ev_missing"
    errs = "\n".join(check(bad, DATES))
    assert "overlap" in errs
    assert "ev_missing" in errs
    assert "2019-03-19 has no accession" in errs


def test_jv_minority_may_overlap():
    ok = copy.deepcopy(FIXTURE)
    ok["owned_by"][1]["valid_from"] = "2013-06-28"
    ok["owned_by"][1]["control_type"] = "jv_minority"
    assert check(ok, DATES) == []


def test_rendered_script_builds_and_escapes():
    script, hashes = render(FIXTURE)
    with open_store(":memory:", read_only=False) as s:
        s.run_script(split_script(script))
        name = s.run("MATCH (e:Entity {id:'ent_a'}) RETURN e.name AS n").rows[0]["n"]
        assert name == FIXTURE["entities"][0]["name"]
        ev = s.run("MATCH (v:Evidence {id:'ev_1'}) RETURN v.sha256 AS h, v.excerpt AS x").rows[0]
        assert ev["h"] == hashes["ev_1"] and ev["x"] == FIXTURE["evidence"][0]["excerpt"]
        rows = s.run("MATCH (:Entity {id:'ent_a'})-[r:OWNED_BY]->(p) WHERE r.valid_to IS NULL RETURN p.id AS p").rows
        assert rows == [{"p": "ent_p2"}]
