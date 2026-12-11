"""Baseline 2: model + passages (plain retrieval, no graph walk). The top 8 SEC excerpts by
word overlap with the question and the entity names go into the prompt; the model answers
with an entity id and the passages it relies on. Same model, same scorer.
"""
from __future__ import annotations

import re

SYSTEM = """You answer a media-ownership question using only the SEC filing excerpts given.
A deal that was only signed (not yet closed) on the date does not transfer ownership.
Ownership is control: wholly owned, majority or voting control; a minority stake is not ownership.
Answer with the id of the ultimate owner (or of the asked owner, for yes/no questions, only if true).
If the excerpts do not establish an answer on that date, answer null.

Reply with one JSON object: {"answer_entity_id": "<id or null>", "evidence_ids": ["<passage id>", ...]}"""

TOP_K = 8


def _words(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9&]+", text.lower()) if len(w) > 2}


def retrieve(passages: list[dict], terms: str, k: int = TOP_K) -> list[dict]:
    want = _words(terms)
    ranked = sorted(passages, key=lambda p: (-len(want & _words(p["excerpt"] + " " + p["issuer"])), p["id"]))
    return ranked[:k]


def run_passages(llm, q: dict, passages: list[dict], entities: list[dict], *, all_passages: bool = False) -> dict:
    names = {e["id"]: e for e in entities}
    terms = " ".join([q["question"]] + [names[i]["name"] + " " + " ".join(names[i].get("aliases") or [])
                                        for i in (q["start"], q.get("target")) if i in names])
    top = passages if all_passages else retrieve(passages, terms)
    ctx = "\n\n".join(f"[{p['id']}] {p['issuer']} {p['doc_type']} filed {p['filing_date']}:\n{p['excerpt']}" for p in top)
    ids = ", ".join(f"{e['id']} ({e['name']})" for e in entities)
    reply = llm.complete(SYSTEM, f"Question: {q['question']}\nDate: {q['as_of']}\nEntity ids: {ids}\n\nExcerpts:\n{ctx}")
    ans = reply.get("answer_entity_id")
    ev = reply.get("evidence_ids")
    return {"answer": ans if isinstance(ans, str) and ans and ans != "null" else None,
            "evidence_ids": [e for e in ev if isinstance(e, str)] if isinstance(ev, list) else [],
            "shown": [p["id"] for p in top], "error": reply.get("_invalid")}
