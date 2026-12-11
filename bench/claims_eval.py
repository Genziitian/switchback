"""Draft-checker evaluation: 25 paragraphs, 50 planted ownership claims, true or false by code.

    python -m bench.claims_eval --generate     # writes bench/claims_cases.jsonl (paragraphs written by GPT-5.4 mini)
    python -m bench.claims_eval --run          # checks every paragraph with the current SWITCHBACK_MODEL
    python -m bench.claims_eval --summary

Each paragraph states two claims "<owner> owned <brand> on <day>". Truth comes from the same code as
benchmark v3 (bench/gen_v3: the group's current Exhibit 21, or SHORTEST 1 over reviewed edges). A false
claim swaps in another group. The writer must keep every brand, owner and date exactly, or the template
sentence is used. Two systems on the same model:
  switchback   src/claims.check: the model only splits the text; Relate and the verifier decide
  model_alone  the model reads the paragraph and marks each ownership claim true, false or unsure
A planted claim scores correct when it is found and judged right (true: VERIFIED or LISTED; false:
CONTRADICTED / false). Unsure or not found is a miss, never a wrong verdict; a true claim called false, or
a false claim called true, is a wrong verdict.
"""
from __future__ import annotations

import argparse
import json
import random
import time
from concurrent.futures import ThreadPoolExecutor

from bench.gen_v3 import generate, keeps, nice
from bench.run_v2 import StoreThread, entity_name, same_group
from src import llm
from src.claims import check
from src.relate_client import open_store
from src.seed_model import ROOT, STORE_PATH

CASES = ROOT / "bench" / "claims_cases.jsonl"
RUNS = ROOT / "bench" / "claims_runs"
RESULTS = ROOT / "bench" / "claims_results.json"
SEED = 20261213
WRITER = """Write a short news paragraph (2 or 3 sentences) for a media trade publication that states each of
these facts as true, in passing, as a reporter would. Use every company name exactly as written and every date
exactly as written. Add no other companies, owners or dates. Reply with JSON only: {"paragraph": "..."}"""
ALONE = """You are fact-checking a draft. List every statement in it that a company owned another company or outlet
on a date, and judge each from your own knowledge. Reply with JSON only:
{"claims": [{"subject": "...", "owner": "...", "judgement": "true" | "false" | "unsure"}]}"""


def cases() -> list[dict]:
    rng = random.Random(SEED)
    with open_store(str(STORE_PATH), read_only=True) as store:
        facts = [q for q in generate(store, rng) if q["family"] in ("B", "V")]
        groups = sorted({r["group_name"] for r in store.run("MATCH (g:Group) RETURN g.name AS group_name").rows})
    rng.shuffle(facts)
    claims = []
    for i, f in enumerate(facts[:50]):
        true = i % 2 == 0
        owner = f["expect_group"] if true else rng.choice([g for g in groups if not same_group(g, f["expect_group"])])
        claims.append({"brand": f["brand"], "owner": owner, "date": f["date"], "truth": true, "expect_group": f["expect_group"]})
    return [{"id": f"P{n + 1:02d}", "claims": claims[2 * n:2 * n + 2]} for n in range(25)]


def write(case: dict) -> str:
    facts = "\n".join(f"- {c['owner']} owned {c['brand']} on {nice(c['date'])}." for c in case["claims"])
    for _ in range(2):
        text = llm.from_env().complete(WRITER, facts).get("paragraph")
        if isinstance(text, str) and all(keeps(text, c["brand"], c["date"]) and c["owner"].lower() in text.lower()
                                         for c in case["claims"]):
            return text.strip()
    return " ".join(f"{c['owner']} owned {c['brand']} on {nice(c['date'])}." for c in case["claims"])


def match(planted: dict, found: list[dict]) -> dict | None:
    """The planted pair, in either order: a reply may list the owner as the subject."""
    for f in found:
        a, b = f.get("subject"), f.get("owner")
        for subject, owner in ((a, b), (b, a)):
            if same_group(subject, planted["brand"]) and same_group(owner, planted["owner"]):
                return f
    return None


def run_switchback(store, model, case):
    out = check(store, model, case["paragraph"])
    found = []
    for c in out["claims"]:
        subject, _, rest = c["claim"].partition(" owned by ")
        owner = rest.rsplit(" (", 1)[0]
        v = c["verdict"]
        found.append({"subject": subject, "owner": owner, "verdict": v,
                      "judgement": "true" if v in ("VERIFIED", "LISTED") else "false" if v == "CONTRADICTED" else "unsure",
                      "real_owner": entity_name(store, c.get("answer"))})
    return found


def run_alone(store, model, case):
    reply = model.complete(ALONE, case["paragraph"])
    return [c for c in reply.get("claims", []) if isinstance(c, dict)] if isinstance(reply.get("claims"), list) else []


SYSTEMS = {"switchback": run_switchback, "model_alone": run_alone}


def score(case, found):
    rows = []
    for p in case["claims"]:
        f = match(p, found)
        j = (f or {}).get("judgement", "missing")
        want = "true" if p["truth"] else "false"
        rows.append({"brand": p["brand"], "owner": p["owner"], "truth": p["truth"], "judgement": j,
                     "correct": j == want, "wrong": j in ("true", "false") and j != want})
    return rows


def run(system: str, repeat: int) -> None:
    llm.load_dotenv()
    model0 = llm.from_env()
    RUNS.mkdir(exist_ok=True)
    path = RUNS / f"{model0.model}-{system}-r{repeat}.jsonl"
    data = [json.loads(l) for l in CASES.read_text().splitlines()]
    store = StoreThread(str(STORE_PATH))
    try:
        def one(case):
            model = llm.from_env()
            t = time.monotonic()
            try:
                found = SYSTEMS[system](store, model, case)
            except llm.ProviderError:
                raise
            except Exception as e:                                       # noqa: BLE001 - logged, scored as missed
                found = [{"error": str(e)[:300]}]
            return {"id": case["id"], "model": model.model, "system": system, "repeat": repeat, "found": found,
                    "score": score(case, found), "seconds": round(time.monotonic() - t, 2),
                    "tokens": sum(c["usage"]["input"] + c["usage"]["output"] for c in model.calls)}
        with ThreadPoolExecutor(6) as pool:
            rows = list(pool.map(one, data))
        path.write_text("".join(json.dumps(r, ensure_ascii=False, default=str) + "\n" for r in rows))
        print("wrote", path)
    finally:
        store.close()


def summary() -> None:
    """Rescored from the logged replies every time, so a scoring fix applies to every run."""
    data = {c["id"]: c for c in map(json.loads, CASES.read_text().splitlines())}
    out = {}
    for path in sorted(RUNS.glob("*.jsonl")):
        rows = [json.loads(l) for l in path.read_text().splitlines()]
        for r in rows:
            r["score"] = score(data[r["id"]], r["found"])
        path.write_text("".join(json.dumps(r, ensure_ascii=False, default=str) + "\n" for r in rows))
        k = (rows[0]["model"], rows[0]["system"])
        t = out.setdefault(k, {"claims": 0, "correct": 0, "wrong": 0, "true_ok": 0, "false_ok": 0, "n_true": 0,
                               "n_false": 0, "tokens": 0, "paragraphs": 0})
        for r in rows:
            t["paragraphs"] += 1
            t["tokens"] += r["tokens"]
            for s in r["score"]:
                t["claims"] += 1; t["correct"] += s["correct"]; t["wrong"] += s["wrong"]
                t["n_true" if s["truth"] else "n_false"] += 1
                t["true_ok" if s["truth"] else "false_ok"] += s["correct"]
    res = [{"model": m, "system": s, "claims": t["claims"], "correct": t["correct"], "wrong_verdicts": t["wrong"],
            "true_claims_confirmed": f"{t['true_ok']}/{t['n_true']}", "false_claims_caught": f"{t['false_ok']}/{t['n_false']}",
            "tokens_per_paragraph": round(t["tokens"] / t["paragraphs"])} for (m, s), t in sorted(out.items())]
    RESULTS.write_text(json.dumps(res, indent=1) + "\n")
    for r in res:
        print(r)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--generate", action="store_true")
    ap.add_argument("--run", action="store_true")
    ap.add_argument("--systems", nargs="*", default=list(SYSTEMS))
    ap.add_argument("--repeat", type=int, default=1)
    ap.add_argument("--summary", action="store_true")
    a = ap.parse_args()
    if a.generate:
        llm.load_dotenv()
        data = cases()
        for c in data:
            c["paragraph"] = write(c)
        CASES.write_text("".join(json.dumps(c, ensure_ascii=False) + "\n" for c in data))
        print(f"wrote {len(data)} paragraphs, {sum(len(c['claims']) for c in data)} claims")
    if a.run:
        for s in a.systems:
            run(s, a.repeat)
    if a.summary or a.run:
        summary()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
