"""replay.json keeps the model's moves and marks the ones the engine refused."""
import json

from bench.export_replay import export


def test_export_marks_refused_moves_and_keeps_scores(tmp_path):
    q = {"id": "C1", "family": "C", "question": "Who owned CNN?", "start": "ent_cnn", "as_of": "2020-06-01",
         "qtype": "ultimate_owner", "target": None, "expect": "VERIFIED", "expect_answer": "ent_att"}
    walker = {"verdict": "VERIFIED", "answer": "ent_att", "evidence_ids": ["e1"], "trail": ["own_0017"], "refusals": [],
              "turns": [{"node": "ent_cnn", "move": {"action": "step", "edge_id": "own_9999", "reason": "guess"}},
                        {"node": "ent_cnn", "move": {"action": "step", "edge_id": "own_0017", "reason": "up"}},
                        {"node": "ent_turner", "invalid": "reply is not JSON"}], "hops": 3}
    score = {"correct": True, "evidence_valid": True, "invented": False}
    row = {"system": "walker", "question": q, "result": walker, "score": score, "usage": {"input": 1, "output": 1}, "seconds": 1}
    (tmp_path / "runs.jsonl").write_text(json.dumps(row) + "\n")
    (tmp_path / "meta.json").write_text(json.dumps({"model": "m", "provider": "p", "started": "s", "commit": "c",
                                                    "questions": 1, "systems": ["walker"]}))
    (tmp_path / "results.json").write_text(json.dumps({"summary": {}, "tokens": {}}))
    d = export(tmp_path)
    moves = d["questions"][0]["systems"]["walker"]["moves"]
    assert [m["refused"] for m in moves] == [True, False, False] and moves[2]["action"] == "invalid"
    assert d["names"]["ent_cnn"] == "CNN"
