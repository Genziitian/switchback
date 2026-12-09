"""Run the frozen benchmark: three systems, same model, same scorer.

  python -m bench.run_eval --limit 3              smoke test on the first 3 questions
  python -m bench.run_eval                        all 30 questions x 3 systems
  python -m bench.run_eval --systems walker --only C1,D4

Needs SWITCHBACK_PROVIDER / SWITCHBACK_MODEL and the provider's key (see .env.example).
Raw runs go to bench/runs/<stamp>/; the summary to bench/results.md and bench/results.json.
A token cap stops the run early (the partial results are still written).
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import subprocess
import time

from bench.baselines.passages import run_passages
from bench.baselines.text_to_cypher import run_text_to_cypher
from bench.score import score, summarise
from src import llm as llm_mod
from src.agent import run_agent
from src.relate_client import open_store
from src.scenarios import run_walk
from src.seed_model import ROOT, STORE_PATH
from src.verify import VERIFIED

BENCH = ROOT / "bench"
SYSTEMS = ("walker", "cypher", "passages")
LABELS = {"walker": "Switchback walker", "cypher": "Text-to-Cypher", "passages": "Model + passages"}
FAMILIES = {"A": "split outcomes", "B": "date flips", "C": "multi-hop", "D": "traps", "E": "honest negatives"}


def load_questions() -> list[dict]:
    return [json.loads(x) for x in (BENCH / "questions.jsonl").read_text().splitlines() if x.strip()]


def run_one(system: str, store, model, q: dict, ctx: dict) -> dict:
    if system == "walker":
        r = run_agent(store, model, q["question"], q["start"], q["as_of"], q["qtype"], q.get("target"))
        ok = r["verdict"] == VERIFIED
        return {"verdict": r["verdict"], "answer": r["answer"] if ok else None,
                "evidence_ids": [h["evidence_id"] for h in r["trail"]] if ok else [],
                "trail": [h["edge_id"] for h in r["trail"]], "refusals": r["refusals"],
                "turns": r["turns"], "hops": r["hops"], "reason": r["reason"]}
    if system == "cypher":
        return run_text_to_cypher(store, model, q, ctx["entity_list"])
    return run_passages(model, q, ctx["passages"], ctx["entities"])


def context(store) -> dict:
    entities = store.run("MATCH (e:Entity) RETURN e.id AS id, e.name AS name, e.aliases AS aliases ORDER BY id").rows
    passages = store.run("MATCH (v:Evidence) RETURN v.id AS id, v.issuer AS issuer, v.doc_type AS doc_type, "
                         "v.filing_date AS filing_date, v.excerpt AS excerpt ORDER BY id").rows
    return {"entities": entities, "passages": passages, "entity_list": ", ".join(e["id"] for e in entities),
            "entity_ids": {e["id"] for e in entities}, "evidence_ids": {p["id"] for p in passages}}


def truth_evidence(store, q: dict) -> set[str]:
    r = run_walk(store, q["start"], q["as_of"], q["qtype"], q.get("target"))
    return {h["evidence_id"] for h in r["trail"]} if r["verdict"] == VERIFIED else set()


def fmt(c: dict) -> str:
    return f"{c['n']}/{c['of']}" if c["of"] else "–"


def write_results(meta: dict, rows: list[dict], path_md, path_json) -> None:
    by_sys = {s: summarise([r["score"] for r in rows if r["system"] == s]) for s in meta["systems"]}
    cost = {s: {k: sum(r["usage"][k] for r in rows if r["system"] == s) for k in ("input", "output")}
            for s in meta["systems"]}
    secs = {s: round(sum(r["seconds"] for r in rows if r["system"] == s), 1) for s in meta["systems"]}
    path_json.write_text(json.dumps({"meta": meta, "summary": by_sys, "tokens": cost, "seconds": secs}, indent=1))

    lines = [f"# Benchmark results", "",
             f"Model `{meta['model']}` ({meta['provider']}), run {meta['started']}, questions at tag `bench-frozen` "
             f"(commit {meta['commit']}), {meta['questions']} questions. Raw runs: `{meta['run_dir']}`.", "",
             "Every system is scored by the same code (`bench/score.py`). For the walker, an answer counts only "
             "when the verifier returned VERIFIED.", "",
             "| System | Correct | Evidence valid | Invented ids | Negatives abstained | Tokens in/out | Time (s) |",
             "|---|---|---|---|---|---|---|"]
    for s in meta["systems"]:
        a = by_sys[s].get("all", {})
        if not a:
            continue
        lines.append(f"| {LABELS[s]} | {fmt(a['correct'])} | {fmt(a['evidence_valid'])} | {fmt(a['invented'])} | "
                     f"{fmt(a['abstained_ok'])} | {cost[s]['input']}/{cost[s]['output']} | {secs[s]} |")
    lines += ["", "## Correct answers by family", "", "| Family | " + " | ".join(LABELS[s] for s in meta["systems"]) + " |",
              "|---|" + "---|" * len(meta["systems"])]
    for f, name in FAMILIES.items():
        lines.append(f"| {f}: {name} | " + " | ".join(fmt(by_sys[s][f]["correct"]) if f in by_sys[s] else "–"
                                                    for s in meta["systems"]) + " |")
    lines += ["", "Evidence valid = an asserted answer cites exactly the SEC passages of the true path. "
              "Invented = the answer or a cited passage id does not exist in the store. "
              "Negatives abstained = for questions whose honest answer is NO_QUALIFYING_PATH, no entity was asserted.", ""]
    path_md.write_text("\n".join(lines))


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="python -m bench.run_eval")
    p.add_argument("--systems", default=",".join(SYSTEMS))
    p.add_argument("--limit", type=int, help="only the first N questions")
    p.add_argument("--only", help="comma-separated question ids")
    p.add_argument("--max-tokens", type=int, default=2_000_000, help="stop when input+output tokens pass this")
    p.add_argument("--no-summary", action="store_true", help="do not overwrite bench/results.md")
    args = p.parse_args(argv)

    llm_mod.load_dotenv()
    systems = [s.strip() for s in args.systems.split(",") if s.strip()]
    unknown = [s for s in systems if s not in SYSTEMS]
    if unknown or not systems:
        p.error(f"unknown system(s) {unknown or args.systems!r}; choose from {', '.join(SYSTEMS)}")
    qs = load_questions()
    if args.only:
        qs = [q for q in qs if q["id"] in args.only.split(",")]
    if args.limit:
        qs = qs[:args.limit]

    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    run_dir = BENCH / "runs" / stamp
    run_dir.mkdir(parents=True)
    probe = llm_mod.from_env()
    commit = subprocess.run(["git", "rev-list", "-n1", "bench-frozen"], capture_output=True, text=True, cwd=ROOT).stdout.strip()[:7]
    meta = {"model": probe.model, "provider": type(probe).__name__, "started": stamp, "systems": systems,
            "questions": len(qs), "commit": commit or "untagged", "run_dir": f"bench/runs/{stamp}/"}

    rows, used, stopped = [], 0, None
    with open_store(str(STORE_PATH)) as store:
        ctx = context(store)
        with open(run_dir / "runs.jsonl", "w", encoding="utf-8") as out:
            for q in qs:
                truth = truth_evidence(store, q)
                for s in systems:
                    if used > args.max_tokens:
                        stopped = f"token cap {args.max_tokens} reached"
                        break
                    model = llm_mod.from_env()                       # fresh history per question
                    t0 = time.monotonic()
                    try:
                        res = run_one(s, store, model, q, ctx)
                    except llm_mod.ProviderError as e:
                        if e.fatal:
                            stopped = str(e)
                            break
                        res = {"answer": None, "evidence_ids": [], "error": str(e)}
                    row = {"system": s, "question": q, "result": res, "usage": model.usage,
                           "calls": model.calls, "seconds": round(time.monotonic() - t0, 2),
                           "score": score(q, res, truth, ctx["entity_ids"], ctx["evidence_ids"])}
                    used += model.usage["input"] + model.usage["output"]
                    rows.append(row)
                    out.write(json.dumps(row, default=str) + "\n")
                    out.flush()
                    mark = "✓" if row["score"]["correct"] else "✗"
                    print(f"{q['id']:<4} {s:<9} {mark} {res.get('answer') or '—':<18} tokens {used}", flush=True)
                if stopped:
                    break
    meta["stopped"] = stopped
    meta["tokens_used"] = used
    (run_dir / "meta.json").write_text(json.dumps(meta, indent=1))
    write_results(meta, rows, run_dir / "results.md", run_dir / "results.json")
    if not args.no_summary and not stopped and not args.limit and not args.only:
        write_results(meta, rows, BENCH / "results.md", BENCH / "results.json")
    print(f"\n{'Stopped: ' + stopped if stopped else 'Done.'} {len(rows)} runs, {used} tokens. See {run_dir}/results.md")
    return 1 if stopped else 0


if __name__ == "__main__":
    raise SystemExit(main())
