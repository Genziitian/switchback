"""Turn a benchmark run into bench/replay.json for the browser's Agent replay tab.

  python -m bench.export_replay                 the newest complete run in bench/runs/
  python -m bench.export_replay bench/runs/<stamp>

Only what the page shows is kept: the question, each system's answer and score, the
walker's moves with the model's reasons, and the text-to-Cypher query. Nothing secret
(no keys, no prompts with keys) is in a run, so the file is safe to publish.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from bench.run_eval import BENCH, LABELS

KEEP_Q = ("id", "family", "question", "start", "as_of", "qtype", "target", "expect", "expect_answer")


def latest_run() -> Path:
    runs = sorted(p for p in (BENCH / "runs").iterdir() if (p / "meta.json").exists())
    complete = [p for p in runs if not json.loads((p / "meta.json").read_text()).get("stopped")
                and json.loads((p / "meta.json").read_text())["questions"] == 30]
    if not complete:
        raise SystemExit("no complete 30-question run in bench/runs/")
    return complete[-1]


def walker_view(res: dict) -> dict:
    moves = []
    for t in res.get("turns", []):
        m = t.get("move") or {"action": "invalid", "reason": t.get("invalid")}
        moves.append({"at": t["node"], "action": m["action"], "edge_id": m.get("edge_id"),
                      "answer": m.get("answer_entity_id"), "reason": m.get("reason")})
    taken = set(res.get("trail", []))
    for m in moves:                                   # a step whose edge never entered the trail was refused
        m["refused"] = m["action"] == "step" and m["edge_id"] not in taken
    return {"verdict": res.get("verdict"), "trail": res.get("trail", []), "moves": moves,
            "refusals": res.get("refusals", []), "reason": res.get("reason"), "hops": res.get("hops")}


def export(run_dir: Path) -> dict:
    meta = json.loads((run_dir / "meta.json").read_text())
    summary = json.loads((run_dir / "results.json").read_text())
    questions: dict[str, dict] = {}
    for line in (run_dir / "runs.jsonl").read_text().splitlines():
        row = json.loads(line)
        q = questions.setdefault(row["question"]["id"], {k: row["question"].get(k) for k in KEEP_Q} | {"systems": {}})
        res, sc = row["result"], row["score"]
        entry = {"answer": res.get("answer"), "evidence_ids": res.get("evidence_ids") or [],
                 "correct": sc["correct"], "evidence_valid": sc["evidence_valid"], "invented": sc["invented"],
                 "tokens": row["usage"], "seconds": row["seconds"]}
        if row["system"] == "walker":
            entry |= walker_view(res)
        elif row["system"] == "cypher":
            entry |= {"cypher": res.get("cypher"), "error": res.get("error")}
        else:
            entry |= {"shown": res.get("shown", [])}
        q["systems"][row["system"]] = entry
    seed = json.loads((BENCH.parent / "data" / "corpus_seed.json").read_text())
    return {"meta": {k: meta[k] for k in ("model", "provider", "started", "commit", "questions", "systems")},
            "names": {e["id"]: e["name"] for e in seed["entities"]},
            "labels": LABELS, "summary": summary["summary"], "tokens": summary["tokens"],
            "questions": sorted(questions.values(), key=lambda q: q["id"])}


def main(argv=None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    run_dir = Path(argv[0]) if argv else latest_run()
    out = BENCH / "replay.json"
    data = export(run_dir)
    out.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {out.relative_to(BENCH.parent)} from {run_dir.name}: {len(data['questions'])} questions")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
