"""Benchmark v3, held out: brand names and newsroom wording that no system was tuned on.

    python -m bench.gen_v3            # writes bench/v3_questions.jsonl (needs an OpenAI key for the rewording)

Truth is decided by code, never by a model:
  B  brand:     who owned <brand> on <date>?  truth = the group whose current Exhibit 21 lists the brand's
                legal name (data/brands.json), from the importer's own rows
  T  true claim, F false claim: did <group> own <brand> on <date>?
  V  outlet:    who owned <outlet> (CNN, HBO, Fox News…) on <date>?  truth = SHORTEST 1 over the reviewed
                OWNED_BY edges, the independent cross-check, not the walker
  X  left:      a brand asked after its group stopped listing it -> no owner
  N  invented:  a plausible brand no filing lists -> no owner
Then GPT-5.4 mini rewrites each template question once, in one of four newsroom styles. A rewrite is kept
only if it still contains the exact name and the same day, month and year; otherwise the template stays.
"""
from __future__ import annotations

import datetime as dt
import json
import random
import re

from src import llm
from src.filings import company_key
from src.relate_client import open_store
from src.seed_model import ROOT, STORE_PATH
from src.walker import Q

OUT = ROOT / "bench" / "v3_questions.jsonl"
SEED = 20261212
OUTLETS = ["CNN", "HBO", "TNT", "TBS", "Fox News", "Fox Business", "FX", "National Geographic",
           "Discovery Channel", "Wall Street Journal", "20th Century Fox"]
FAKE = ["Riverbend News Network", "Prairie Sun Radio", "Harbor City Herald", "Bluewater Sports Network",
        "Northfield Pictures", "Cedar Lane Podcasts", "Granite Peak Television", "Lakeview Daily"]
STYLES = ["a reader asking casually", "an editor fact-checking a draft", "a formal research request",
          "a journalist on deadline, in one short sentence"]
REWRITE = """Rewrite the question the way {style} would ask it. One sentence, a question.
Keep the company name exactly as written, character for character. Keep the same calendar day, month and year,
but you may write the date in any common English format. Do not add facts, hints or other companies.
Reply with JSON only: {{"question": "..."}}"""
MONTHS = [m.lower() for m in ("January February March April May June July August September October November December").split()]


def nice(day: str) -> str:
    d = dt.date.fromisoformat(day)
    return f"{d.day} {d.strftime('%B')} {d.year}"


def keeps(text: str, name: str, day: str) -> bool:
    """The rewrite still names the company exactly and the same day, month and year."""
    d, low = dt.date.fromisoformat(day), text.lower()
    month = MONTHS[d.month - 1]
    return (name.lower() in low and str(d.year) in text and (month in low or month[:3] + " " in low or month[:3] + "." in low)
            and re.search(rf"(?<!\d){d.day}(st|nd|rd|th)?(?!\d)", text) is not None)


def pick(rng, lo: str, hi: str) -> str:
    a, b = dt.date.fromisoformat(lo), min(dt.date.fromisoformat(hi), dt.date(2026, 11, 30))
    return (a + dt.timedelta(days=rng.randrange(max(1, (b - a).days)))).isoformat()


def generate(store, rng) -> list[dict]:
    brands = json.loads((ROOT / "data" / "brands.json").read_text())["brands"]
    groups = sorted({r["group_name"] for r in store.run(Q["group_years"], {}).rows})
    qs: list[dict] = []
    for i, b in enumerate(brands):
        rows = [r for n in b["legal_names"] for r in store.run(Q["company_history"], {"id": company_key(n)}).rows]
        windows = [r for r in rows if str(r["valid_to"]) > str(r["period"])]
        w = rng.choice(windows)
        day = pick(rng, str(w["period"]), str(w["valid_to"]))
        base = {"subject": w["name"], "brand": b["brand"], "date": day, "kind": "ultimate_owner",
                "expect": "LISTED", "expect_group": w["group_name"]}
        qs.append({**base, "family": "B", "template": f"Who owned {b['brand']} on {nice(day)}?"})
        if i % 2 == 0:
            qs.append({**base, "family": "T", "target": w["group_name"],
                       "template": f"Did {w['group_name']} own {b['brand']} on {nice(day)}?"})
        else:
            wrong = rng.choice([g for g in groups if g != w["group_name"]])
            qs.append({**base, "family": "F", "target": wrong, "expect": "CONTRADICTED",
                       "template": f"Did {wrong} own {b['brand']} on {nice(day)}?"})
        group_lists = sorted(str(y["period"]) for y in store.run(Q["group_years"], {}).rows if y["group_name"] == w["group_name"])
        later = [p for p in group_lists if p > max(str(r["period"]) for r in rows if r["group_name"] == w["group_name"])]
        if later:                                            # the group filed a list without it: the brand had left
            gone = pick(rng, later[0], (dt.date.fromisoformat(later[0]) + dt.timedelta(days=200)).isoformat())
            if not any(str(r["period"]) <= gone < str(r["valid_to"]) for r in rows):
                qs.append({"family": "X", "subject": b["legal_names"][-1], "brand": b["brand"], "date": gone,
                           "kind": "ultimate_owner", "expect": "NONE", "expect_group": None,
                           "template": f"Who owned {b['brand']} on {nice(gone)}?"})
    for name in OUTLETS:
        for _ in range(2):
            for _try in range(50):
                day = pick(rng, "2013-07-01", "2024-12-30")
                ent = store.run(Q["find"], {"q": name}).rows
                ent = [e for e in ent if name.lower() in [e["name"].lower(), *[a.lower() for a in e["aliases"] or []]]]
                gt = store.run(Q["ground_truth"], {"id": ent[0]["id"], "as_of": day}).rows
                if gt:
                    break
            qs.append({"family": "V", "subject": ent[0]["name"], "brand": name, "date": day, "kind": "ultimate_owner",
                       "expect": "VERIFIED", "expect_group": gt[0]["top_name"],
                       "template": f"Who owned {name} on {nice(day)}?"})
    for name in FAKE:
        day = pick(rng, "2016-01-01", "2026-10-31")
        qs.append({"family": "N", "subject": name, "brand": name, "date": day, "kind": "ultimate_owner",
                   "expect": "NONE", "expect_group": None, "template": f"Who owned {name} on {nice(day)}?"})
    return qs


def main() -> int:
    llm.load_dotenv()
    rng = random.Random(SEED)
    with open_store(str(STORE_PATH), read_only=True) as store:
        qs = generate(store, rng)
    kept = 0
    for i, q in enumerate(qs):
        q["id"] = f"{q['family']}{i + 1:03d}"
        q["style"] = STYLES[i % len(STYLES)]
        q["question"] = q["template"]
        model = llm.from_env()
        for _ in range(2):
            text = model.complete(REWRITE.format(style=q["style"]), q["template"]).get("question")
            if isinstance(text, str) and keeps(text, q["brand"], q["date"]):
                q["question"], kept = text.strip(), kept + 1
                break
    OUT.write_text("".join(json.dumps(q, ensure_ascii=False) + "\n" for q in qs))
    fam = {f: sum(q["family"] == f for q in qs) for f in "BTFVXN"}
    print(f"wrote {len(qs)} questions to {OUT.name}: {fam}; reworded {kept}, template kept for {len(qs) - kept}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
