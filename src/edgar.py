"""Fetch the Exhibit 21 subsidiary lists of the listed media groups from SEC EDGAR.

Deterministic: no model reads a filing. For each group, the last few 10-K filings are found
through the SEC submissions API, the EX-21 document is located in the filing index, and its
rows (legal name, jurisdiction) are parsed and written to data/exhibit21/. Raw documents are
kept in data/edgar_raw/ (git-ignored) and their SHA-256 is recorded in data/edgar_manifest.json.

Set SEC_USER_AGENT (in .env) to a name and contact email, as the SEC's fair-access policy asks.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import time
from html.parser import HTMLParser
from urllib.request import Request, urlopen

from src.seed_model import ROOT

DATA = ROOT / "data"
RAW = DATA / "edgar_raw"
OUT = DATA / "exhibit21"
MANIFEST = DATA / "edgar_manifest.json"

# ticker -> (graph id, display name). Groups already in the hand-checked graph keep their id.
GROUPS = {
    "DIS": ("ent_disney", "The Walt Disney Company"),
    "CMCSA": ("ent_comcast", "Comcast Corporation"),
    "PSKY": ("ent_skydance", "Paramount Skydance Corporation"),
    "FOXA": ("ent_fox_corp", "Fox Corporation"),
    "NWSA": ("ent_news_corp", "News Corp"),
    "WBD": ("ent_wbd", "Warner Bros. Discovery, Inc."),
    "NFLX": ("ent_netflix", "Netflix, Inc."),
    "SBGI": ("ent_sinclair", "Sinclair, Inc."),
    "NXST": ("ent_nexstar", "Nexstar Media Group, Inc."),
    "TGNA": ("ent_tegna", "TEGNA Inc."),
    "GTN": ("ent_gray", "Gray Media, Inc."),
    "GCI": ("ent_gannett", "Gannett Co., Inc."),
    "NYT": ("ent_nyt", "The New York Times Company"),
    "IHRT": ("ent_iheart", "iHeartMedia, Inc."),
    "AMCX": ("ent_amc_networks", "AMC Networks Inc."),
    "SIRI": ("ent_siriusxm", "Sirius XM Holdings Inc."),
    "SSP": ("ent_scripps", "The E.W. Scripps Company"),
    "LEE": ("ent_lee", "Lee Enterprises, Incorporated"),
    "PARA": ("ent_paramount", "Paramount Global"),
    "TWX": ("ent_time_warner", "Time Warner Inc."),
    "FOX21": ("ent_21cf", "Twenty-First Century Fox, Inc."),
}

# Groups whose ticker changed or disappeared after a merger: looked up by SEC CIK instead.
CIKS = {"WBD": 1437107, "PSKY": 2041610, "PARA": 813828, "TGNA": 39899, "GCI": 1579684,
        "TWX": 1105705, "FOX21": 1308161}

HEADER_WORDS = re.compile(r"^(legal\s+name|name|names?\s+of\s+subsidiar|subsidiar|entity|company|jurisdiction|state|country|"
                          r"place\s+of|domicile|organized|incorporat|percent|%|ownership)", re.I)


def agent() -> str:
    ua = os.environ.get("SEC_USER_AGENT", "").strip()
    if "@" not in ua:
        raise SystemExit("set SEC_USER_AGENT in .env to a name and contact email (SEC fair-access policy)")
    return ua


_last = [0.0]


def get(url: str) -> bytes:
    wait = 0.15 - (time.monotonic() - _last[0])          # stay well under 10 requests a second
    if wait > 0:
        time.sleep(wait)
    _last[0] = time.monotonic()
    with urlopen(Request(url, headers={"User-Agent": agent(), "Accept-Encoding": "identity"}), timeout=40) as r:
        return r.read()


class Cells(HTMLParser):
    """Table rows as lists of cell texts, plus the visible text split into lines."""

    def __init__(self):
        super().__init__()
        self.rows, self.row, self.cell, self.lines, self.line, self.hide = [], None, None, [], [], 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "head"):
            self.hide += 1
        if tag == "tr":
            self.row = []
        elif tag in ("td", "th"):
            self.cell = []
        if tag in ("br", "p", "div", "tr", "li"):
            self._flush()

    def handle_endtag(self, tag):
        if tag in ("script", "style", "head"):
            self.hide = max(0, self.hide - 1)
        if tag in ("td", "th") and self.cell is not None and self.row is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        if tag == "tr" and self.row is not None:
            cells = [c for c in self.row if c]
            if cells:
                self.rows.append(cells)
            self.row = None
        if tag in ("p", "div", "tr", "li", "table"):
            self._flush()

    def handle_data(self, data):
        if self.hide:
            return
        if self.cell is not None:
            self.cell.append(data)
        self.line.append(data)

    def _flush(self):
        text = " ".join("".join(self.line).split())
        if text:
            self.lines.append(text)
        self.line = []


def clean_name(name: str) -> str:
    name = re.sub(r"\s*\(\d+\)\s*$", "", name)            # footnote markers like "(1)"
    name = re.sub(r"[\*†‡]+$", "", name).strip(" ;,:-–")
    return " ".join(name.split())


def plausible(name: str) -> bool:
    return 3 <= len(name) <= 160 and any(c.isalpha() for c in name) and not HEADER_WORDS.match(name) \
        and not re.match(r"^(exhibit|page|\d+$|subsidiaries of|list of)", name, re.I)


def parse_exhibit(raw: bytes) -> list[tuple[str, str]]:
    """Rows of (legal name, jurisdiction). Tables first; plain-text lists as a fallback."""
    text = raw.decode("utf-8", errors="replace")
    p = Cells()
    p.feed(text if "<" in text else "<pre>" + text.replace("\n", "<br>") + "</pre>")
    rows: list[tuple[str, str]] = []
    for cells in p.rows:
        cells = [c for c in cells if c not in ("%", "$")]
        if not cells:
            continue
        name = clean_name(cells[0])
        juris = cells[-1] if len(cells) > 1 else ""
        if re.fullmatch(r"[\d.,]+%?", juris):                 # ownership percentage column
            juris = cells[-2] if len(cells) > 2 else ""
        if plausible(name):
            rows.append((name, juris.strip()))
    if len(rows) >= 5:
        return rows
    rows = []
    for line in p.lines:                                      # "Name (Delaware)" or "Name    Delaware"
        m = re.match(r"^(.*?)\s*\(([^()]*)\)\s*$", line)
        name, juris = (m.group(1), m.group(2)) if m else (re.split(r"\s{3,}|\t", line)[0], "")
        if not m and re.search(r"\s{3,}|\t", line):
            juris = re.split(r"\s{3,}|\t", line)[-1]
        name = clean_name(name)
        if plausible(name):
            rows.append((name, juris.strip()))
    return rows


CORPORATE = re.compile(r"\b(inc|llc|l\.l\.c|ltd|limited|corp|corporation|company|co|lp|l\.p|llp|gmbh|ag|s\.?a|"
                       r"s\.?r\.?l|b\.?v|n\.?v|plc|pty|sas|sarl|kk|holdings?|trust|partnership|group|media|"
                       r"network|networks|broadcasting|productions?|studios?|ventures|enterprises|fund|kft|oy|ab|as|"
                       r"spa|s\.p\.a|srl|bv|nv|a\.s|ş|anonim|ltda|sl|s\.l|pte|sdn|bhd|kg|ohg|mbh|zrt)\b", re.I)
GLUED = re.compile(r"^(.*?(?:Inc\.|LLC|L\.L\.C\.|Company|Corporation|Corp\.|Ltd\.|Limited))([A-Z][A-Za-z .]+)$")


def tidy(rows: list[tuple[str, str]], group: str) -> list[tuple[str, str]]:
    """Drop SEC wrapper lines, headings, footnotes, people and the registrant itself; split glued names."""
    out = []
    for name, juris in rows:
        if re.match(r"^(EX-\d|\*|as of\b|significant subsidiaries|material subsidiaries)", name, re.I) \
                or re.search(r"subsidiaries of", name, re.I):
            continue
        if not juris:
            m = re.match(r"^(.*?)\s*\(([^()]+)\)$", name) or GLUED.match(name)
            if m:
                name, juris = m.group(1).strip(" ,"), m.group(2).strip()
            elif not CORPORATE.search(name):            # "Mark P. Hall": a person, not a company
                continue
        if re.search(r"\b(director|president|officer|secretary|treasurer|chairman|manager|member)\b", juris, re.I):
            continue                                    # an officers table, not a subsidiary
        if name.casefold().rstrip(".") == group.casefold().rstrip("."):
            continue
        out.append((name, juris))
    return sorted(set(out))


class IndexRows(HTMLParser):
    """(href, type) pairs from an EDGAR filing index page."""

    def __init__(self):
        super().__init__()
        self.rows, self.row, self.cell, self.href = [], None, None, None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row, self.href = [], None
        elif tag == "td":
            self.cell = []
        elif tag == "a" and self.row is not None:
            self.href = self.href or dict(attrs).get("href")

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag == "td" and self.cell is not None and self.row is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        if tag == "tr" and self.row:
            self.rows.append((self.href, self.row))
            self.row = None


def tickers() -> dict[str, int]:
    data = json.loads(get("https://www.sec.gov/files/company_tickers.json"))
    return {v["ticker"]: int(v["cik_str"]) for v in data.values()}


def ten_ks(cik: int, years: int) -> list[dict]:
    sub = json.loads(get(f"https://data.sec.gov/submissions/CIK{cik:010d}.json"))
    r = sub["filings"]["recent"]
    out = [{"accession": a, "filing_date": f, "period": p}
           for a, f, p, form in zip(r["accessionNumber"], r["filingDate"], r["reportDate"], r["form"])
           if form == "10-K"]
    return out[:years]


def exhibit_url(cik: int, accession: str) -> str | None:
    base = f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace('-', '')}/"
    page = IndexRows()
    page.feed(get(base + accession + "-index.htm").decode("utf-8", errors="replace"))
    for href, cells in page.rows:
        if href and any(re.fullmatch(r"EX-21(\.\d+)?", c) for c in cells):
            return "https://www.sec.gov" + href if href.startswith("/") else base + href
    return None


def reparse() -> int:
    manifest = json.loads(MANIFEST.read_text())
    for m in manifest:
        raw = (RAW / (m["accession"] + "-" + m["url"].rsplit("/", 1)[-1])).read_bytes()
        if hashlib.sha256(raw).hexdigest() != m["sha256"]:
            raise SystemExit(f"raw file for {m['accession']} does not match its recorded hash")
        rows = tidy(parse_exhibit(raw), GROUPS[m["ticker"]][1])
        (DATA / m["rows"]).write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
        m["count"] = len(rows)
    MANIFEST.write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(manifest)} exhibits, {sum(m['count'] for m in manifest)} rows")
    return 0


def main() -> int:
    from src.llm import load_dotenv
    load_dotenv()
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--years", type=int, default=3)
    ap.add_argument("--only", nargs="*", help="tickers")
    ap.add_argument("--reparse", action="store_true", help="re-parse the saved raw files, no network")
    args = ap.parse_args()
    if args.reparse:
        return reparse()
    RAW.mkdir(exist_ok=True)
    OUT.mkdir(exist_ok=True)
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else []
    done = {m["accession"] for m in manifest}
    ciks = tickers()
    for ticker in args.only or GROUPS:
        gid, gname = GROUPS[ticker]
        cik = CIKS.get(ticker) or ciks.get(ticker)
        if not cik:
            print(f"{ticker}: no CIK in the SEC ticker list, skipped")
            continue
        for k in ten_ks(cik, args.years):
            if k["accession"] in done:
                continue
            url = exhibit_url(cik, k["accession"])
            if not url:
                print(f"{ticker} {k['period']}: no EX-21 in {k['accession']}")
                continue
            raw = get(url)
            rows = tidy(parse_exhibit(raw), gname)
            name = f"{ticker.lower()}-{k['period']}.jsonl"
            (RAW / (k["accession"] + "-" + url.rsplit("/", 1)[-1])).write_bytes(raw)
            (OUT / name).write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
            manifest.append({"ticker": ticker, "group_id": gid, "group": gname, "cik": cik, **k, "url": url,
                             "rows": "exhibit21/" + name, "count": len(rows),
                             "sha256": hashlib.sha256(raw).hexdigest()})
            print(f"{ticker} {k['period']}: {len(rows)} rows  {url}")
            MANIFEST.write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(manifest)} exhibits, {sum(m['count'] for m in manifest)} rows")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
