"""Validate data/corpus_seed.json. Run on every save: python -m src.check_seed

Fails on: duplicate ids; dangling evidence/from/to/tx ids; bad enums; unparseable dates;
valid_from >= valid_to; dates after CORPUS_END; two overlapping controlling completed
OWNED_BY intervals for one entity; a date missing from NOTES_DATES.md (with an accession);
an excerpt over 120 words; evidence URL not on sec.gov; an evidence accession that is not
listed in NOTES_DATES.md at all; an entity that is its own owner.
"""
from __future__ import annotations

import datetime as dt
import sys
from collections import defaultdict

from src.seed_model import (
    ACCESSION_RE, CONTROL_TYPES, CONTROLLING, ENTITY_KINDS, OWN_STATUS, ROLES, TX_KINDS,
    confirmed_dates, load_seed, recorded_accessions,
)

MAX_EXCERPT_WORDS = 120


def _date(v, where, errors):
    if v is None:
        return None
    try:
        return dt.date.fromisoformat(v)
    except (TypeError, ValueError):
        errors.append(f"{where}: unparseable date {v!r}")
        return None


def check(seed: dict, dates_ok: dict[str, list[str]] | None = None, accessions: set[str] | None = None) -> list[str]:
    errors: list[str] = []
    if dates_ok is None:
        dates_ok = confirmed_dates()
        accessions = recorded_accessions() if accessions is None else accessions
    all_accessions = {a for accs in dates_ok.values() for a in accs} | (accessions or set())
    meta = seed.get("meta", {})
    corpus_end = _date(meta.get("corpus_end"), "meta.corpus_end", errors)
    if corpus_end is None:
        errors.append("meta.corpus_end is required")

    ids: dict[str, str] = {}

    def claim(i, kind):
        if not i:
            errors.append(f"{kind}: missing id")
        elif i in ids:
            errors.append(f"duplicate id {i!r} ({ids[i]} and {kind})")
        else:
            ids[i] = kind

    ents = {e["id"]: e for e in seed.get("entities", [])}
    for e in seed.get("entities", []):
        claim(e.get("id"), "entity")
        if e.get("entity_kind") not in ENTITY_KINDS:
            errors.append(f"entity {e.get('id')}: bad entity_kind {e.get('entity_kind')!r}")
        if not e.get("name"):
            errors.append(f"entity {e.get('id')}: missing name")
    txs = {t["id"]: t for t in seed.get("transactions", [])}
    for t in seed.get("transactions", []):
        claim(t.get("id"), "transaction")
        if t.get("tx_kind") not in TX_KINDS:
            errors.append(f"transaction {t['id']}: bad tx_kind {t.get('tx_kind')!r}")
        for k in ("announced_date", "effective_date"):
            d = _date(t.get(k), f"transaction {t['id']}.{k}", errors)
            if d and t.get(k) not in dates_ok:
                errors.append(f"transaction {t['id']}.{k} {t[k]} has no accession in NOTES_DATES.md")
            if d and corpus_end and d > corpus_end:
                errors.append(f"transaction {t['id']}.{k} {t[k]} is after corpus_end")
    evs = {v["id"]: v for v in seed.get("evidence", [])}
    for v in seed.get("evidence", []):
        claim(v.get("id"), "evidence")
        for k in ("doc_type", "issuer", "accession", "filing_date", "url", "excerpt"):
            if not v.get(k):
                errors.append(f"evidence {v['id']}: missing {k}")
        if v.get("accession") and not ACCESSION_RE.fullmatch(v["accession"]):
            errors.append(f"evidence {v['id']}: malformed accession {v['accession']!r}")
        elif v.get("accession") and v["accession"] not in all_accessions:
            errors.append(f"evidence {v['id']}: accession {v['accession']} not recorded in NOTES_DATES.md")
        if v.get("url") and not v["url"].startswith("https://www.sec.gov/"):
            errors.append(f"evidence {v['id']}: url must be on https://www.sec.gov/")
        _date(v.get("filing_date"), f"evidence {v['id']}.filing_date", errors)
        if len((v.get("excerpt") or "").split()) > MAX_EXCERPT_WORDS:
            errors.append(f"evidence {v['id']}: excerpt over {MAX_EXCERPT_WORDS} words")

    intervals = defaultdict(list)
    for r in seed.get("owned_by", []):
        eid = r.get("edge_id")
        claim(eid, "owned_by")
        for k in ("from", "to"):
            if r.get(k) not in ents:
                errors.append(f"{eid}: {k} {r.get(k)!r} is not an entity")
        if r.get("from") == r.get("to"):
            errors.append(f"{eid}: entity owns itself")
        if r.get("status") not in OWN_STATUS:
            errors.append(f"{eid}: bad status {r.get('status')!r}")
        if r.get("control_type") not in CONTROL_TYPES:
            errors.append(f"{eid}: bad control_type {r.get('control_type')!r}")
        if r.get("evidence_id") not in evs:
            errors.append(f"{eid}: evidence_id {r.get('evidence_id')!r} does not resolve")
        if r.get("tx_id") is not None and r["tx_id"] not in txs:
            errors.append(f"{eid}: tx_id {r['tx_id']!r} does not resolve")
        vf = _date(r.get("valid_from"), f"{eid}.valid_from", errors)
        vt = _date(r.get("valid_to"), f"{eid}.valid_to", errors)
        if r.get("valid_from") is None:
            errors.append(f"{eid}: valid_from is required")
        for k in ("valid_from", "valid_to"):
            if r.get(k) and r[k] not in dates_ok:
                errors.append(f"{eid}.{k} {r[k]} has no accession in NOTES_DATES.md")
        if vf and vt and vf >= vt:
            errors.append(f"{eid}: valid_from {vf} >= valid_to {vt}")
        if corpus_end and vf and vf > corpus_end:
            errors.append(f"{eid}: valid_from after corpus_end")
        if vf and r.get("status") == "completed" and r.get("control_type") in CONTROLLING:
            intervals[r["from"]].append((vf, vt or dt.date.max, eid))
    for frm, ivs in intervals.items():
        ivs.sort()
        for (a0, a1, ea), (b0, b1, eb) in zip(ivs, ivs[1:]):
            if b0 < a1:
                errors.append(f"{frm}: controlling ownership {ea} and {eb} overlap")

    for p in seed.get("participated_in", []):
        eid = p.get("edge_id")
        claim(eid, "participated_in")
        if p.get("from") not in ents:
            errors.append(f"{eid}: from {p.get('from')!r} is not an entity")
        if p.get("tx") not in txs:
            errors.append(f"{eid}: tx {p.get('tx')!r} is not a transaction")
        if p.get("role") not in ROLES:
            errors.append(f"{eid}: bad role {p.get('role')!r}")
        if p.get("evidence_id") not in evs:
            errors.append(f"{eid}: evidence_id {p.get('evidence_id')!r} does not resolve")
    return errors


def main() -> int:
    seed = load_seed()
    errors = check(seed)
    if errors:
        print(f"check_seed: {len(errors)} problem(s)", file=sys.stderr)
        for e in errors:
            print("  -", e, file=sys.stderr)
        return 1
    print(
        "check_seed: OK —",
        f"{len(seed.get('entities', []))} entities, {len(seed.get('transactions', []))} transactions,",
        f"{len(seed.get('evidence', []))} evidence, {len(seed.get('owned_by', []))} OWNED_BY,",
        f"{len(seed.get('participated_in', []))} PARTICIPATED_IN",
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
