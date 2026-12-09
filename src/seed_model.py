"""Shared constants and loaders for the hand-curated seed (data/corpus_seed.json)."""
from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED_PATH = ROOT / "data" / "corpus_seed.json"
NOTES_DATES_PATH = ROOT / "NOTES_DATES.md"
SEED_CYPHER_PATH = ROOT / "data" / "seed.cypher"
STORE_PATH = ROOT / "data" / "switchback.rl"
HASHES_PATH = ROOT / "data" / "evidence_hashes.json"

ENTITY_KINDS = {"corporation", "network", "studio", "streaming_service", "holding_company", "publication"}
TX_KINDS = {"acquisition", "spinoff", "merger", "divestiture", "bid"}
OWN_STATUS = {"completed", "intended"}
CONTROL_TYPES = {"wholly_owned", "majority", "voting", "jv_minority"}
CONTROLLING = {"wholly_owned", "majority", "voting"}
ROLES = {"acquirer", "target", "bidder", "spinco", "parent"}
ACCESSION_RE = re.compile(r"\b\d{10}-\d{2}-\d{6}\b")
DATE_RE = re.compile(r"\b(\d{4}-\d{2}-\d{2})\b")


def load_seed(path: Path = SEED_PATH) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text)


def excerpt_sha256(excerpt: str) -> str:
    return hashlib.sha256(nfc(excerpt).encode("utf-8")).hexdigest()


def confirmed_dates(path: Path = NOTES_DATES_PATH) -> dict[str, list[str]]:
    """Map each date in NOTES_DATES.md to the accession numbers on its line.

    A date counts as confirmed only when its table row also carries an accession number.
    """
    out: dict[str, list[str]] = {}
    if not path.exists():
        return out
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.startswith("|"):
            continue
        accs = ACCESSION_RE.findall(line)
        if not accs:
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        m = DATE_RE.fullmatch(cells[0]) if cells else None
        if m:
            out.setdefault(m.group(1), []).extend(accs)
    return out


def recorded_accessions(path: Path = NOTES_DATES_PATH) -> set[str]:
    """Every accession number mentioned anywhere in NOTES_DATES.md."""
    return set(ACCESSION_RE.findall(path.read_text(encoding="utf-8"))) if path.exists() else set()
