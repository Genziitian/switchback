"""Phase 1 proof: relate_client opens, runs and classifies against :memory:."""
from src.relate_client import open_store, split_script

SCRIPT = """
// three nodes, two dated edges
CREATE (:Entity {id:'ent_a', name:'Asset A'});
CREATE (:Entity {id:'ent_p1', name:'Parent One'});
CREATE (:Entity {id:'ent_p2', name:'Parent Two'});
MATCH (a:Entity {id:'ent_a'}), (p:Entity {id:'ent_p1'}) CREATE (a)-[:OWNED_BY {edge_id:'own_1', valid_from:date('2010-01-01'), valid_to:date('2019-03-20'), status:'completed'}]->(p);
MATCH (a:Entity {id:'ent_a'}), (p:Entity {id:'ent_p2'}) CREATE (a)-[:OWNED_BY {edge_id:'own_2', valid_from:date('2019-03-20'), status:'completed'}]->(p);
"""

OWNER = (
    "MATCH (a:Entity {id:$id})-[r:OWNED_BY]->(p:Entity) WHERE r.status = 'completed' "
    "AND r.valid_from <= date($d) AND (r.valid_to IS NULL OR date($d) < r.valid_to) "
    "RETURN p.id AS owner, r.edge_id AS edge_id, r.valid_from AS valid_from"
)


def _store():
    s = open_store(":memory:", read_only=False)
    assert s.run_script(split_script(SCRIPT)) == 5
    return s


def test_half_open_date_flip():
    with _store() as s:
        before = s.run(OWNER, {"id": "ent_a", "d": "2019-03-19"})
        after = s.run(OWNER, {"id": "ent_a", "d": "2019-03-20"})
        assert [r["owner"] for r in before.rows] == ["ent_p1"]
        assert [r["owner"] for r in after.rows] == ["ent_p2"]
        assert after.rows[0]["valid_from"] == "2019-03-20"  # dates normalised to ISO
        assert after.execute_ms is not None


def test_classify_read_vs_write():
    with _store() as s:
        assert s.classify(OWNER, {"id": "x", "d": "2020-01-01"}) == "r"
        assert s.classify("CREATE (:Entity {id:'z'})") == "w"
        # classify never executes
        assert s.run("MATCH (e:Entity {id:'z'}) RETURN count(e) AS c").rows == [{"c": 0}]
