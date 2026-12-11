"""verify_trail: plain code, no model, no network. Decides whether a walk proves an answer.

Mirrored in web/src/verify.ts; both run the vectors in tests/verifier_cases.json.

A trail is a list of hops: {from, edge_id, type, dir, to, status, control_type,
valid_from, valid_to, evidence_id}. Question types:
  direct_owner    exactly one hop; the answer is that hop's parent, and the hop must not be
                  an indirect (group-level, held-through-subsidiaries) link
  ultimate_owner  a contiguous chain whose last node has no valid controlling parent
  is_owned_by     a contiguous chain from the asset that ends at the named owner
Ownership means a completed OWNED_BY edge, walked upward (dir 'out'), valid on the date
(half-open interval), whose control is wholly_owned, majority or voting. A jv_minority
stake, an intended (signed, not closed) deal, a bidder or a transaction never counts.

A trail may open with one LISTED_IN hop: a company named in a group's Exhibit 21 that is
current on the date, backed by the filing's recorded SHA-256. Such a trail proves less, so
its tier is LISTED, never VERIFIED. Its OWNED_BY hops still need the reviewed window; past
that window a listed trail ends at the listing group.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import unicodedata
from dataclasses import dataclass
from typing import Callable, Iterable

QTYPES = ("direct_owner", "ultimate_owner", "is_owned_by")
CONTROLLING = ("wholly_owned", "majority", "voting")

VERIFIED = "VERIFIED"
LISTED = "LISTED"
NO_QUALIFYING_PATH = "NO_QUALIFYING_PATH"
SEARCH_INCOMPLETE = "SEARCH_INCOMPLETE"
VERDICTS = (VERIFIED, NO_QUALIFYING_PATH, SEARCH_INCOMPLETE)


@dataclass
class Check:
    ok: bool
    reason: str = "ok"
    hop: int | None = None   # index of the failing hop, if any

    def to_dict(self) -> dict:
        return {"ok": self.ok, "reason": self.reason, "hop": self.hop}


def sha256_nfc(text: str) -> str:
    return hashlib.sha256(unicodedata.normalize("NFC", text).encode("utf-8")).hexdigest()


def covers(valid_from: str | None, valid_to: str | None, as_of: str) -> bool:
    d = dt.date.fromisoformat(as_of)
    if not valid_from or dt.date.fromisoformat(valid_from) > d:
        return False
    return valid_to is None or d < dt.date.fromisoformat(valid_to)


def verify(
    trail: list[dict],
    qtype: str,
    as_of: str,
    start: str,
    answer: str | None,
    evidence: dict[str, dict],
    has_valid_parent: Callable[[str], bool],
    corpus: tuple[str, str],
    target: str | None = None,
    committed_hashes: dict[str, str] | None = None,
) -> Check:
    if qtype not in QTYPES:
        return Check(False, f"unknown question type {qtype!r}")
    lo, hi = corpus
    reviewed = lo <= as_of <= hi
    listed = bool(trail) and trail[0].get("type") == "LISTED_IN"
    if not reviewed and not listed:
        return Check(False, f"date {as_of} is outside the reviewed dataset ({lo} to {hi})")
    if not trail:
        return Check(False, "no ownership hop: an answer needs at least one verified hop")
    if trail[0].get("from") != start:
        return Check(False, f"trail does not start at {start}", 0)
    for i, h in enumerate(trail):
        if i and h.get("from") != trail[i - 1].get("to"):
            return Check(False, "trail is not a connected path", i)
        if h.get("type") == "LISTED_IN":
            if i != 0:
                return Check(False, "a listing can only be the first hop, from the listed company", i)
            if h.get("dir") != "out" or not covers(h.get("valid_from"), h.get("valid_to"), as_of):
                return Check(False, "that Exhibit 21 is not the group's current list on this date", i)
            ev = evidence.get(h.get("evidence_id") or "")
            if not ev or not ev.get("sha256") or ev.get("accession") != h.get("evidence_id"):
                return Check(False, "missing filing record", i)
            if committed_hashes is not None and ev["sha256"] != committed_hashes.get(ev["accession"]):
                return Check(False, "filing hash mismatch", i)
            continue
        if not reviewed:
            return Check(False, f"date {as_of} is outside the reviewed dataset ({lo} to {hi})", i)
        if h.get("type") != "OWNED_BY" or h.get("dir") != "out":
            return Check(False, "not an upward ownership hop", i)
        if h.get("status") != "completed":
            return Check(False, "intended filing: signed but not completed on this date", i)
        if h.get("control_type") not in CONTROLLING:
            return Check(False, f"{h.get('control_type')} stake does not confer ownership", i)
        if not covers(h.get("valid_from"), h.get("valid_to"), as_of):
            return Check(False, "date outside the edge's interval", i)
        ev = evidence.get(h.get("evidence_id") or "")
        if not ev or not ev.get("excerpt"):
            return Check(False, "missing evidence passage", i)
        digest = sha256_nfc(ev["excerpt"])
        if digest != ev.get("sha256") or (committed_hashes is not None and digest != committed_hashes.get(ev["id"])):
            return Check(False, "evidence hash mismatch", i)
    last = trail[-1]["to"]
    if answer != last:
        return Check(False, f"answer {answer!r} is not where the trail ends ({last!r})")
    if qtype == "direct_owner" and len(trail) != 1:
        return Check(False, "direct owner must be exactly one hop")
    if qtype == "direct_owner" and trail[0].get("indirect"):
        return Check(False, "the filing names the parent group, not the immediate legal owner (held through subsidiaries)", 0)
    if qtype == "ultimate_owner" and reviewed and has_valid_parent(last):
        return Check(False, "chain stops early: the answer has its own owner on this date")
    if qtype == "is_owned_by" and last != target:
        return Check(False, f"trail ends at {last!r}, not at {target!r}")
    return Check(True)


def tier(trail: Iterable[dict]) -> str:
    """VERIFIED when every hop is a hand-checked passage; LISTED when the path opens with a listing."""
    return LISTED if any(h.get("type") == "LISTED_IN" for h in trail) else VERIFIED


def verdict_for(checks_passed: bool, exhausted: bool) -> str:
    """How a run's verdict is decided: a passing conclusion is VERIFIED; running out of
    budget or time is SEARCH_INCOMPLETE (never a negative); otherwise NO_QUALIFYING_PATH."""
    if checks_passed:
        return VERIFIED
    return SEARCH_INCOMPLETE if exhausted else NO_QUALIFYING_PATH


def no_path_wording(as_of: str) -> str:
    return f"No qualifying ownership path in this reviewed dataset on {as_of}."


def ids(trail: Iterable[dict]) -> list[str]:
    return [h["edge_id"] for h in trail]
