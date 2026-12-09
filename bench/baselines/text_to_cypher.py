"""Baseline 1: text-to-Cypher. The model writes one Cypher query from the schema; Relate
runs it read-only (classified first, writes refused, statement timeout). Same model,
same scorer as the walker. This is the approach Switchback inverts.
"""
from __future__ import annotations

SYSTEM = """You write one openCypher query for an embedded graph database to answer a media-ownership question.

Schema:
(:Entity {id, name, entity_kind, aliases})
(:Transaction {id, name, tx_kind, announced_date, effective_date})
(:Evidence {id, issuer, doc_type, filing_date, excerpt})
(:Entity)-[:OWNED_BY {edge_id, valid_from: date, valid_to: date or null, status, control_type, evidence_id}]->(:Entity)
   status is 'completed' or 'intended'; control_type is wholly_owned | majority | voting | jv_minority
(:Entity)-[:PARTICIPATED_IN {role, tx_id, evidence_id}]->(:Transaction)

Dates are date values; compare with date('YYYY-MM-DD'). An edge holds when valid_from <= D < valid_to
(null valid_to = still in force). Only completed OWNED_BY edges with wholly_owned, majority or voting
control mean ownership. The query must be read-only and RETURN exactly two columns:
answer_entity_id (string) and evidence_ids (list of the evidence_id of every OWNED_BY edge on the path).
Return no rows when no owner qualifies.

Reply with one JSON object: {"cypher": "..."}"""


def run_text_to_cypher(store, llm, q: dict, entity_list: str) -> dict:
    prompt = (f"Question: {q['question']}\nDate: {q['as_of']}\nStart entity id: {q['start']}\n"
              + (f"Target entity id: {q['target']}\n" if q.get("target") else "")
              + f"Entity ids: {entity_list}")
    error = None
    for attempt in range(2):                                   # one retry with the error shown
        reply = llm.complete(SYSTEM, prompt + (f"\nYour previous query failed: {error}" if error else ""))
        cypher = reply.get("cypher") if isinstance(reply.get("cypher"), str) else None
        if not cypher:
            error = "reply had no 'cypher' string"
            continue
        try:
            kind = store.classify(cypher)
            if kind != "r":
                return {"answer": None, "evidence_ids": [], "cypher": cypher, "error": f"refused: query type {kind}"}
            rows = store.run(cypher).rows
        except Exception as e:                                  # syntax/runtime/timeout: report, retry once
            error = str(e)[:300]
            continue
        if not rows:
            return {"answer": None, "evidence_ids": [], "cypher": cypher, "error": None}
        r = rows[0]
        ev = r.get("evidence_ids")
        return {"answer": r.get("answer_entity_id"), "evidence_ids": ev if isinstance(ev, list) else [],
                "cypher": cypher, "error": None}
    return {"answer": None, "evidence_ids": [], "cypher": None, "error": error}
