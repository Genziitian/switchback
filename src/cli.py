"""Switchback CLI. Opens data/switchback.rl read-only; no key needed.

  python -m src.cli check                              headline scenarios with verdicts
  python -m src.cli find "Fox"                         full-text search; flags ambiguity
  python -m src.cli edges ent_fox_news 2019-03-19      legal moves from a node on a date
  python -m src.cli ask ent_fx 2019-03-20              who owned it (ultimate owner) + filings
  python -m src.cli ask ent_fox_news 2019-03-20 --owner ent_disney
  python -m src.cli walk ent_cnn 2020-06-01            walk it yourself, one legal move at a time
  python -m src.cli agent ent_cnn 2020-06-01           the model walks (needs a key, see README)
"""
from __future__ import annotations

import argparse
import json
import sys
import textwrap

from src import llm as llm_mod
from src.agent import run_agent
from src.question import interpret
from src.relate_client import open_store
from src.scenarios import load_scenarios, run_walk
from src.seed_model import STORE_PATH
from src.verify import SEARCH_INCOMPLETE, VERIFIED
from src.walker import BudgetExhausted, IllegalMove, Walker

COLOR = sys.stdout.isatty()


def c(text, code):
    return f"\033[{code}m{text}\033[0m" if COLOR else text


def banner(verdict: str) -> str:
    return c(verdict, {"VERIFIED": "1;32", "NO_QUALIFYING_PATH": "1;33", SEARCH_INCOMPLETE: "1;90"}.get(verdict, "1"))


def fmt_edge(r: dict) -> str:
    rng = f"{r['valid_from']} → {r['valid_to'] or 'open'}"
    badge = "" if r["status"] == "completed" else c(f" [{r['status']}]", "33")
    if r["type"] == "PARTICIPATED_IN":
        return f"{r['edge_id']}  as {r['status']} in {r['to_name']}  (view only)"
    arrow = "owned by" if r["dir"] == "out" else "owns"
    return f"{r['edge_id']}  {arrow} {r['to_name']} ({r['control_type']}, {rng}){badge}"


def print_trail(w: Walker, trail: list[dict], show_evidence: bool = True) -> None:
    for i, h in enumerate(trail, 1):
        print(f"  {i}. {h['from']} —OWNED_BY→ {h['to_name']}  [{h['valid_from']} → {h['valid_to'] or 'open'}, "
              f"{h['status']}, {h['control_type']}]  {h['execute_ms']:.3f} ms")
        if show_evidence:
            ev = w.evidence(h["evidence_id"])
            print(c(f"     {ev['issuer']} {ev['doc_type']} filed {ev['filing_date']}, {ev['section']}, acc {ev['accession']}", "36"))
            print(textwrap.fill("“" + ev["excerpt"] + "”", 100, initial_indent="     ", subsequent_indent="     "))
            print(c(f"     {ev['url']}", "90"))


def cmd_check(store, args) -> int:
    failures = 0
    print(f"{'scenario':<55} {'date':<11} {'verdict':<20} answer")
    for sc in load_scenarios():
        r = run_walk(store, sc["start"], sc["as_of"], sc["qtype"], sc.get("target"), sc.get("budget", 10), sc.get("moves"))
        ok = r["verdict"] == sc["expect"] and r["answer"] == sc.get("expect_answer", r["answer"])
        failures += not ok
        mark = c("✓", "32") if ok else c("✗ expected " + sc["expect"], "31")
        print(f"{sc['label'][:54]:<55} {sc['as_of']:<11} {banner(r['verdict']):<20} {r['answer'] or '—'}  {mark}")
    print(f"\n{len(load_scenarios()) - failures}/{len(load_scenarios())} scenarios give their expected verdict.")
    return 1 if failures else 0


def cmd_find(store, args) -> int:
    r = Walker(store, "2024-12-31").find(args.text)
    print(json.dumps(r, indent=2, default=str))
    return 0


def cmd_edges(store, args) -> int:
    w = Walker(store, args.date)
    h = w.here(args.id)
    print(f"{h['name']} ({h['kind']}) on {args.date}" + ("" if h["in_corpus"] else "  — outside the reviewed dataset"))
    for r in w.edges(args.id):
        print("  " + fmt_edge(r))
    return 0


def cmd_ask(store, args) -> int:
    qtype = "is_owned_by" if args.owner else "ultimate_owner"
    r = run_walk(store, args.id, args.date, qtype, args.owner, args.budget)
    print(banner(r["verdict"]), "—", r["answer"] or r["reason"])
    if r["refusals"]:
        print(c("  verifier refused: " + "; ".join(r["refusals"]), "33"))
    w = Walker(store, args.date)
    print_trail(w, r["trail"], show_evidence=not args.brief)
    print(c(f"  {len(r['statements'])} Relate statements, "
            f"{sum(s['execute_ms'] or 0 for s in r['statements']):.2f} ms total execute time", "90"))
    return 0


def cmd_walk(store, args) -> int:
    w, node = Walker(store, args.date, args.budget), args.id
    print(f"Walk it yourself from {w.here(node)['name']} on {args.date}. Pick a number, b = back, c = conclude, q = quit.")
    while True:
        rows = w.edges(node)
        steppable = [r for r in rows if r["steppable"]]
        print(f"\n@ {w.here(node)['name']}  (hops {w.hops}/{w.budget})")
        for i, r in enumerate(steppable, 1):
            print(f"  {i}. {fmt_edge(r)}")
        for r in rows:
            if not r["steppable"]:
                print(c("     " + fmt_edge(r), "90"))
        choice = input("> ").strip().lower()
        if choice == "q":
            return 0
        if choice == "b":
            w.back()
            node = w.trail[-1]["to"] if w.trail else args.id
            continue
        if choice == "c":
            check = w.verify_trail(args.id, "is_owned_by" if args.owner else "ultimate_owner", node, args.owner)
            print(banner(VERIFIED) if check.ok else c("refused: " + check.reason, "33"))
            print_trail(w, w.trail)
            if check.ok:
                return 0
            continue
        try:
            node = w.step(node, steppable[int(choice) - 1]["edge_id"])["to"]
        except (ValueError, IndexError):
            print("not a legal move")
        except IllegalMove as e:
            print(e)
        except BudgetExhausted as e:
            print(banner(SEARCH_INCOMPLETE), e)
            return 0


def cmd_agent(store, args) -> int:
    llm_mod.load_dotenv()
    model = llm_mod.from_env()
    name = Walker(store, args.date).here(args.id)["name"]
    qtype = "is_owned_by" if args.owner else "ultimate_owner"
    question = f"Was {name} owned by {args.owner} on {args.date}?" if args.owner else f"Who ultimately owned {name} on {args.date}?"
    print(c(f"{question}  [{type(model).__name__} {model.model}]", "1"))
    try:
        r = run_agent(store, model, question, args.id, args.date, qtype, args.owner, args.budget)
    except llm_mod.ProviderError as e:
        print(c(f"Model call failed: {e}", "31"))
        return 2
    for t in r["turns"]:
        m = t.get("move") or {"action": "invalid", "reason": t.get("invalid")}
        print(f"  @ {t['node']}: {m['action']} {m.get('edge_id') or m.get('answer_entity_id') or ''}  {c(m.get('reason') or '', '90')}")
    print(banner(r["verdict"]), "—", r["answer"] or r["reason"])
    if r["refusals"]:
        print(c("  verifier refused: " + "; ".join(r["refusals"]), "33"))
    print_trail(Walker(store, args.date), r["trail"], show_evidence=not args.brief)
    print(c(f"  tokens in/out {model.usage['input']}/{model.usage['output']}, {len(model.calls)} model calls", "90"))
    if args.log:
        with open(args.log, "w", encoding="utf-8") as f:
            json.dump({"question": question, "model": model.model, "result": r, "calls": model.calls}, f, indent=1, default=str)
    return 0


def cmd_claims(store, args):
    from src.claims import check
    llm_mod.load_dotenv()
    result = check(store, llm_mod.from_env(), args.text, args.date)
    for cl in result["claims"]:
        print(f"{banner(cl['verdict']) if cl['verdict'] in ('VERIFIED', 'NO_QUALIFYING_PATH', 'SEARCH_INCOMPLETE') else cl['verdict']:<20} {cl['claim']}")
        if cl.get("reason"):
            print("    " + cl["reason"])
        cite = cl.get("citation") or {}
        if cite.get("url"):
            print(f"    {cite['group_name']} Exhibit 21 for {cite['period']}, acc {cite['accession']}  {cite['url']}")
        for ev in cl.get("citations") or []:
            print(f"    {ev.get('issuer')} {ev.get('doc_type')} filed {ev.get('filing_date')}, acc {ev.get('accession')}  {ev.get('url')}")
    if not result["claims"]:
        print("No ownership claims found.")
    return 0


def cmd_question(store, args):
    llm_mod.load_dotenv()
    result = interpret(store, llm_mod.from_env(), args.text)
    print(json.dumps(result, default=str, indent=2))
    return 0


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="python -m src.cli", description="Switchback: who owned this outlet on this date?")
    p.add_argument("--store", default=str(STORE_PATH))
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check")
    natural = sub.add_parser("question", help="ask a plain-English ownership question")
    natural.add_argument("text")
    cl = sub.add_parser("claims", help="check the ownership claims in a passage of text")
    cl.add_argument("text"); cl.add_argument("--date", help="the article's date, for undated claims (YYYY-MM-DD)")
    f = sub.add_parser("find"); f.add_argument("text")
    e = sub.add_parser("edges"); e.add_argument("id"); e.add_argument("date")
    for name in ("ask", "walk", "agent"):
        a = sub.add_parser(name); a.add_argument("id"); a.add_argument("date")
        a.add_argument("--owner", help="ask 'was it owned by OWNER?' instead of 'who owned it?'")
        a.add_argument("--budget", type=int, default=10)
        a.add_argument("--brief", action="store_true")
        if name == "agent":
            a.add_argument("--log", help="write the full run (moves, statements, tokens) as JSON")
    args = p.parse_args(argv)
    with open_store(args.store, read_only=True) as store:
        return {"claims": cmd_claims, "question": cmd_question, "check": cmd_check, "find": cmd_find, "edges": cmd_edges, "ask": cmd_ask, "walk": cmd_walk, "agent": cmd_agent}[args.cmd](store, args)


if __name__ == "__main__":
    sys.exit(main())
