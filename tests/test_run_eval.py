"""run_eval end to end with a scripted model: no network, no key."""
import json

from bench import run_eval
from src.llm import ChatLLM


class Fake(ChatLLM):
    """Walks CNN up to AT&T, writes a correct Cypher query, and answers passages with AT&T."""
    def __init__(self):
        super().__init__("fake")
        self.script = ['{"action":"step","edge_id":"own_0017","reason":"r"}', '{"action":"step","edge_id":"own_0020","reason":"r"}',
                       '{"action":"step","edge_id":"own_0023","reason":"r"}', '{"action":"conclude","answer_entity_id":"ent_att"}']

    def _send(self, messages, system=None):
        if system and "openCypher" in system:
            return json.dumps({"cypher": "MATCH p=(:Entity {id:'ent_cnn'})-[:OWNED_BY*3]->(o:Entity {id:'ent_att'}) "
                                         "RETURN o.id AS answer_entity_id, [r IN relationships(p) | r.evidence_id] AS evidence_ids"}), {}
        if system and "excerpts" in system:
            return '{"answer_entity_id":"ent_att","evidence_ids":[]}', {"prompt_tokens": 1}
        return self.script.pop(0), {"prompt_tokens": 2, "completion_tokens": 1}


def test_run_eval_scores_all_three_systems(monkeypatch, tmp_path):
    monkeypatch.setattr(run_eval.llm_mod, "from_env", Fake)
    monkeypatch.setattr(run_eval, "BENCH", tmp_path)
    (tmp_path / "questions.jsonl").write_text(
        (run_eval.ROOT / "bench" / "questions.jsonl").read_text())
    assert run_eval.main(["--only", "C1"]) == 0
    run = next((tmp_path / "runs").iterdir())
    rows = [json.loads(x) for x in (run / "runs.jsonl").read_text().splitlines()]
    s = {r["system"]: r["score"] for r in rows}
    assert s["walker"]["correct"] and s["walker"]["evidence_valid"]
    assert s["cypher"]["correct"] and s["cypher"]["evidence_valid"]
    assert s["passages"]["correct"] and s["passages"]["evidence_valid"] is False   # right name, no proof
    assert "| Switchback walker | 1/1 |" in (run / "results.md").read_text()
