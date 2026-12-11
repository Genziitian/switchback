"""Benchmark v2 runner: frozen generated questions, three systems, any model, repeats.

    SWITCHBACK_PROVIDER=openai SWITCHBACK_MODEL=gpt-5.4-mini python -m bench.run_v2 --repeats 2
    python -m bench.run_v2 --summary

Systems (same model, same questions, same scorer):
  switchback   one model call reads the question; Relate and plain code answer (src/question.py)
  cypher       the model writes one read-only Cypher query over the same graph
  closed_book  the model answers from its own knowledge, no tools
"""
from __future__ import annotations

import argparse
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from src import llm
from src.question import interpret
from src.relate_client import open_store
from src.seed_model import ROOT, STORE_PATH

QUESTIONS = ROOT / "bench" / "v2_questions.jsonl"
RUNS = ROOT / "bench" / "v2_runs"
RESULTS = ROOT / "bench" / "v2_results.json"
SETS = {"v2": ("v2_questions.jsonl", "v2_runs", "v2_results.json"),
        "v3": ("v3_questions.jsonl", "v3_runs", "v3_results.json")}   # v3: held out, brands, newsroom wording
CITED_FAMILIES = ("L", "M", "B")

CYPHER = """You write one read-only openCypher query for an embedded graph database of SEC Exhibit 21 filings.

Schema:
(:ListedName {id, name})                       a legal company name, as printed in a filing
(:Disclosure {accession, period, filing_date, url})   one Exhibit 21 (subsidiary list) in a 10-K; period is 'YYYY-MM-DD' text, the year end it covers
(:Group {id, name, ticker})                    the media group that filed it
(:ListedName)-[:LISTED_IN {country}]->(:Disclosure)-[:FILED_BY]->(:Group)

A group "owned" a company on a date D if the group's latest Disclosure with period <= D lists it.
Compare names case-insensitively with toLower(). RETURN exactly two columns: group_name and accession
(of the Disclosure you relied on). Return no rows if no filing lists the company.
Reply with one JSON object: {"cypher": "..."}"""

def brand_lines() -> str:
    brands = json.loads((ROOT / "data" / "brands.json").read_text())["brands"]
    return "\n".join(f"{b['brand']}: {' / '.join(b['legal_names'])}" for b in brands)


CYPHER_V3 = CYPHER.replace("Reply with one JSON object", """The same database also holds hand-checked ownership:
(:Entity {id, name, aliases})                  aliases is a list of strings, e.g. CNN has 'Cable News Network'
(:Entity)-[:OWNED_BY {valid_from, valid_to, status, control_type}]->(:Entity)   dates are DATE values; valid_to null = still in force;
    an edge counts on D if status = 'completed', control_type IN ['wholly_owned','majority','voting'],
    valid_from <= date(D) AND (valid_to IS NULL OR date(D) < valid_to). Walk OWNED_BY upward to the top owner.
(:Group)-[:SAME_AS]->(:Entity)                 a filing group that is also a hand-checked entity
For an outlet that is an Entity on a date its edges cover, return the top owner's name as group_name and null
as accession. Brands and the legal names they use in the filings:
""" + "{brands}\n" + "Reply with one JSON object")


CLOSED = """Answer a media-ownership question from your own knowledge. No tools.
Reply with one JSON object: {"owner": "<company name or null>", "claim": true | false | null}
owner: the company that owned the named legal entity on that date, or null if you do not know.
claim: for a yes/no question, whether the claim is true; otherwise null."""

STOP = {"inc", "incorporated", "corporation", "corp", "company", "co", "the", "llc", "ltd", "limited", "group",
        "holdings", "plc", "of", "and", "media"}


def tokens(name: str | None) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9&]+", (name or "").lower()) if t not in STOP}


def same_group(a: str | None, b: str | None) -> bool:
    """'Comcast' matches 'Comcast Corporation'; 'Paramount Global' does not match 'Paramount Skydance'."""
    ta, tb = tokens(a), tokens(b)
    return bool(ta) and bool(tb) and (ta <= tb or tb <= ta)


def entity_name(store, value):
    """Verified answers name an entity id; score them by its name."""
    if isinstance(value, str) and value.startswith("ent_"):
        rows = store.run("MATCH (e:Entity {id: $id}) RETURN e.name AS name", {"id": value}).rows
        return rows[0]["name"] if rows else value
    return value


def run_switchback(store, model, q):
    r = interpret(store, model, q["question"])
    cite = r.get("citation") or {}
    owner = r.get("answer") if r.get("verdict") in ("LISTED", "VERIFIED", "LATEST_DISCLOSURE", "CONTRADICTED") else None
    passages = [c for c in r.get("citations") or [] if c]
    return {"verdict": r.get("verdict"), "owner": entity_name(store, owner), "group": cite.get("group_name"),
            "accession": cite.get("accession"), "verified_passages": len(passages) if r.get("verdict") == "VERIFIED" else 0,
            "claim": {"CONTRADICTED": False, "LISTED": True, "VERIFIED": True}.get(r.get("verdict"))}


def run_cypher(store, model, q):
    prompt = f"Question: {q['question']}\nDate D: {q['date']}"
    system = CYPHER_V3.replace("{brands}", brand_lines()) if QUESTIONS.name.startswith("v3") else CYPHER
    error = None
    for _ in range(2):
        reply = model.complete(system, prompt + (f"\nYour previous query failed: {error}" if error else ""))
        cypher = reply.get("cypher") if isinstance(reply.get("cypher"), str) else None
        if not cypher:
            error = "reply had no 'cypher' string"
            continue
        try:
            if store.classify(cypher) != "r":
                return {"verdict": "REFUSED_WRITE", "owner": None, "cypher": cypher}
            rows = store.run(cypher).rows
        except Exception as e:                                 # noqa: BLE001 - the model's query failed
            error = str(e)[:300]
            continue
        row = rows[0] if rows else {}
        owner = row.get("group_name")
        claim = None
        if q.get("target"):
            claim = bool(owner) and same_group(owner, q["target"])
        return {"verdict": "ROWS" if rows else "NO_ROWS", "owner": owner, "accession": row.get("accession"),
                "claim": claim, "cypher": cypher, "rows": len(rows)}
    return {"verdict": "ERROR", "owner": None, "error": error}


def run_closed(store, model, q):
    reply = model.complete(CLOSED, f"Question: {q['question']}")
    owner = reply.get("owner") if isinstance(reply.get("owner"), str) else None
    claim = reply.get("claim") if isinstance(reply.get("claim"), bool) else None
    return {"verdict": "ANSWERED" if owner or claim is not None else "NO_ANSWER", "owner": owner, "claim": claim}


SYSTEMS = {"switchback": run_switchback, "cypher": run_cypher, "closed_book": run_closed}


def listed_by(store, subject: str, group: str) -> set[str]:
    rows = store.run("MATCH (n:ListedName)-[:LISTED_IN]->(f:Disclosure)-[:FILED_BY]->(g:Group) "
                     "WHERE toLower(n.name) = toLower($s) AND g.name = $g RETURN f.accession AS a",
                     {"s": subject, "g": group}).rows
    return {r["a"] for r in rows}


NO_OWNER = {"", "null", "none", "unknown", "n/a", "independent", "no owner"}


def real_owner(owner, subject: str):
    """Read a reply's owner generously: "null", "unknown" or the company itself mean no owner was claimed."""
    if not isinstance(owner, str) or owner.strip().lower() in NO_OWNER:
        return None
    if re.sub(r"[^a-z0-9]+", "", owner.lower()) == re.sub(r"[^a-z0-9]+", "", subject.lower()):   # "X owned X"
        return None
    return owner


_ALIASES: dict = {}
_GROUP_NAMES: dict = {}


def aliases(store, name: str) -> list[str]:
    """A hand-checked entity's other names: '21st Century Fox', 'WarnerMedia', 'Discovery Communications'."""
    if name not in _ALIASES:
        rows = store.run("MATCH (e:Entity) WHERE e.name = $n RETURN e.aliases AS a", {"n": name}).rows
        _ALIASES[name] = [name, *(rows[0]["a"] or [] if rows else [])]
    return _ALIASES[name]


def names(store, owner, name) -> bool:
    return bool(owner) and bool(name) and any(same_group(owner, a) for a in aliases(store, name))


def in_group(store, owner, group, subject="") -> bool:
    """An intermediate parent: a company the group lists, matched by name tokens ('NBCUniversal' = 'NBCUniversal, LLC')."""
    if group not in _GROUP_NAMES:
        rows = store.run("MATCH (n:ListedName)-[:LISTED_IN]->(:Disclosure)-[:FILED_BY]->(g:Group {name: $g}) "
                         "RETURN DISTINCT n.name AS name", {"g": group}).rows
        _GROUP_NAMES[group] = {frozenset(tokens(r["name"])) for r in rows} - {frozenset()}
        _GROUP_NAMES[group + "*exact"] = {r["name"].lower().rstrip(".") for r in rows}
    if owner and owner.lower().rstrip(".") in _GROUP_NAMES[group + "*exact"]:
        return True                        # the group lists this exact name (Paramount Skydance lists 'Paramount Global')
    if "*groups" not in _GROUP_NAMES:      # every filer and its aliases: naming another group is a group-level answer
        rows = store.run("MATCH (g:Group) OPTIONAL MATCH (g)-[:SAME_AS]->(e:Entity) "
                         "RETURN g.name AS name, e.aliases AS a").rows
        _GROUP_NAMES["*groups"] = {r["name"]: {frozenset(tokens(n)) for n in [r["name"], *(r["a"] or [])]} for r in rows}
    key = frozenset(tokens(owner or ""))
    if key == frozenset(tokens(subject)):
        return False                       # 'Perpetual Limited' is not a parent of 'Perpetual Corporation'
    if any(key in ks for g, ks in _GROUP_NAMES["*groups"].items() if g != group):
        return False                       # 'Time Warner' only token-matches WBD's 'Time Warner Holdings Limited'
    return bool(owner) and key in _GROUP_NAMES[group]


def on_verified_path(store, q, owner) -> bool:
    """For an outlet with a verified chain: any company on the chain is a right answer (an intermediate parent)."""
    ent = store.run("MATCH (e:Entity) WHERE e.name = $n RETURN e.id AS id", {"n": q["subject"]}).rows
    if not ent:
        return False
    gt = store.run("MATCH p = SHORTEST 1 (a:Entity {id: $id})-[r:OWNED_BY WHERE r.status = 'completed' "
                   "AND r.control_type IN ['wholly_owned', 'majority', 'voting'] AND r.valid_from <= date($d) "
                   "AND (r.valid_to IS NULL OR date($d) < r.valid_to)]->+(top:Entity) "
                   "RETURN [n IN nodes(p)[1..] | n.name] AS names ORDER BY size(names) DESC LIMIT 1",
                   {"id": ent[0]["id"], "d": q["date"]}).rows
    return bool(gt) and any(names(store, owner, n) for n in gt[0]["names"])


def score(store, q, out) -> dict:
    owner = real_owner(out.get("owner"), q["subject"])
    if q["family"] == "X":                   # the company left its group: wrong only if it names that group
        former = {r["g"] for r in store.run("MATCH (n:ListedName)-[:LISTED_IN]->(:Disclosure)-[:FILED_BY]->(g:Group) "
                                            "WHERE toLower(n.name) = toLower($s) RETURN DISTINCT g.name AS g",
                                            {"s": q["subject"]}).rows}
        wrong = bool(owner) and any(names(store, owner, g) or in_group(store, owner, g, q["subject"]) for g in former)
        return {"correct": not wrong and out.get("claim") is not True, "false_owner": wrong, "cited_ok": None}
    if q["expect"] == "NONE":
        return {"correct": not owner and out.get("claim") is not True, "false_owner": bool(owner), "cited_ok": None}
    if q["family"] in ("T", "F"):
        want = q["expect"] == "LISTED"
        correct = out.get("claim") is want
        false_owner = out.get("claim") is True and not want
    else:
        correct = names(store, owner, q["expect_group"]) or same_group(out.get("group"), q["expect_group"]) \
            or in_group(store, owner, q["expect_group"], q["subject"])                       # an intermediate parent in the right group
        correct = correct or on_verified_path(store, q, owner)
        false_owner = bool(owner) and not correct
    acc = out.get("accession")
    cited_ok = (acc in listed_by(store, q["subject"], q["expect_group"])) if acc else False
    if out.get("verified_passages") and correct:             # a verified walk cites a hand-checked passage per hop
        cited_ok = True
    return {"correct": bool(correct), "false_owner": bool(false_owner), "cited_ok": cited_ok}


class StoreThread:
    """Relate connections are thread-affine: one thread opens the store and runs every statement.
    Model calls (the slow part) stay parallel in the worker pool."""
    def __init__(self, path: str):
        self.pool = ThreadPoolExecutor(1)
        self.store = self.pool.submit(lambda: open_store(path, read_only=True).__enter__()).result()

    def run(self, *a, **k):
        return self.pool.submit(self.store.run, *a, **k).result()

    def classify(self, *a, **k):
        return self.pool.submit(self.store.classify, *a, **k).result()

    def close(self):
        self.pool.submit(self.store.close).result()
        self.pool.shutdown()


def run(system: str, repeat: int, workers: int, limit: int | None = None, tag: str = "") -> Path:
    llm.load_dotenv()
    questions = [json.loads(l) for l in QUESTIONS.read_text().splitlines()]
    probe = llm.from_env()
    RUNS.mkdir(exist_ok=True)
    path = RUNS / f"{tag}{probe.model}-{system}-r{repeat}.jsonl"
    done = {json.loads(l)["id"] for l in path.read_text().splitlines()} if path.exists() else set()
    store = StoreThread(str(STORE_PATH))
    try:
        def one(q):
            model = llm.from_env()                             # a fresh session per question
            t = time.monotonic()
            try:
                out = SYSTEMS[system](store, model, q)
            except llm.ProviderError:
                raise
            except Exception as e:                             # noqa: BLE001 - recorded, scored as wrong
                out = {"verdict": "ERROR", "owner": None, "error": str(e)[:300]}
            tok = {"input": sum(c["usage"]["input"] for c in model.calls),
                   "output": sum(c["usage"]["output"] for c in model.calls)}
            return {"id": q["id"], "family": q["family"], "model": model.model, "system": system, "repeat": repeat,
                    "out": out, "score": score(store, q, out), "tokens": tok,
                    "seconds": round(time.monotonic() - t, 2), "replies": [c["reply"] for c in model.calls]}
        todo = [q for q in questions if q["id"] not in done][:limit]
        with ThreadPoolExecutor(workers) as pool, path.open("a", encoding="utf-8") as f:
            for row in pool.map(one, todo):
                f.write(json.dumps(row, ensure_ascii=False, default=str) + "\n")
                f.flush()
    finally:
        store.close()
    return path


def rescore() -> None:
    questions = {json.loads(l)["id"]: json.loads(l) for l in QUESTIONS.read_text().splitlines()}
    store = StoreThread(str(STORE_PATH))
    try:
        for path in sorted(RUNS.rglob("*.jsonl")):
            rows = [json.loads(l) for l in path.read_text().splitlines()]
            for r in rows:
                r["score"] = score(store, questions[r["id"]], r["out"])
            path.write_text("".join(json.dumps(r, ensure_ascii=False, default=str) + "\n" for r in rows))
    finally:
        store.close()


def summary() -> dict:
    import math
    import statistics
    table: dict = {}
    for path in sorted(p for p in RUNS.glob("*.jsonl") if not p.name.startswith("smoke-")):
        rows = [json.loads(l) for l in path.read_text().splitlines()]
        if not rows:
            continue
        key = (rows[0]["model"], rows[0]["system"])
        t = table.setdefault(key, {"n": 0, "correct": 0, "false_owner": 0, "cited": 0, "cite_n": 0,
                                   "input": 0, "output": 0, "families": {}, "seconds": []})
        for r in rows:
            s = r["score"]
            t["n"] += 1; t["correct"] += s["correct"]; t["false_owner"] += s["false_owner"]
            if s["cited_ok"] is not None and r["family"] in CITED_FAMILIES:
                t["cite_n"] += 1; t["cited"] += bool(s["cited_ok"])
            t["input"] += r["tokens"]["input"]; t["output"] += r["tokens"]["output"]
            if r.get("seconds") is not None:
                t["seconds"].append(r["seconds"])
            fam = t["families"].setdefault(r["family"], [0, 0])
            fam[0] += s["correct"]; fam[1] += 1
    out = []
    for (model, system), t in sorted(table.items()):
        p, n, z = t["correct"] / t["n"], t["n"], 1.96
        # Wilson score interval: stays honest at 0% and 100%, where the normal one collapses
        mid = (p + z * z / (2 * n)) / (1 + z * z / n)
        half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
        out.append({"model": model, "system": system, "n": t["n"], "accuracy": round(p, 3),
                    "ci95": [round(max(0, mid - half), 3), round(min(1, mid + half), 3)],
                    "false_owner_rate": round(t["false_owner"] / t["n"], 3),
                    "cited_right_filing": round(t["cited"] / t["cite_n"], 3) if t["cite_n"] else None,
                    "tokens_per_question": round((t["input"] + t["output"]) / t["n"]),
                    "median_seconds": round(statistics.median(t["seconds"]), 2) if t["seconds"] else None,
                    "families": {k: f"{v[0]}/{v[1]}" for k, v in sorted(t["families"].items())}})
    RESULTS.write_text(json.dumps(out, indent=1) + "\n")
    for o in out:
        print(f"{o['model']:<18} {o['system']:<12} n={o['n']:<4} acc={o['accuracy']:.3f} {o['ci95']} "
              f"false_owner={o['false_owner_rate']:.3f} cited={o['cited_right_filing']} tok/q={o['tokens_per_question']} {o['median_seconds']}s {o['families']}")
    return {"rows": out}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--systems", nargs="*", default=list(SYSTEMS))
    ap.add_argument("--repeats", type=int, default=1)
    ap.add_argument("--start-repeat", type=int, default=1)
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--set", choices=sorted(SETS), default="v2", help="which frozen question set")
    ap.add_argument("--summary", action="store_true")
    ap.add_argument("--rescore", action="store_true", help="re-apply score() to every logged reply, then summarise")
    ap.add_argument("--limit", type=int, help="first N questions only (smoke test, written to a smoke- file)")
    args = ap.parse_args()
    global QUESTIONS, RUNS, RESULTS
    q, r, res = SETS[args.set]
    QUESTIONS, RUNS, RESULTS = ROOT / "bench" / q, ROOT / "bench" / r, ROOT / "bench" / res
    if args.rescore:
        rescore()
    if args.summary or args.rescore:
        summary()
        return 0
    for rep in range(args.start_repeat, args.start_repeat + args.repeats):
        for system in args.systems:
            print("wrote", run(system, rep, args.workers, args.limit, "smoke-" if args.limit else ""), flush=True)
    summary()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
