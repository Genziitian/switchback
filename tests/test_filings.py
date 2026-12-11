"""Exhibit 21 layer: every imported row is in Relate, linked to its SEC filing and group."""
import json

import pytest

from src import filings
from src.edgar import parse_exhibit, tidy
from src.relate_client import open_store
from src.seed_model import STORE_PATH
from src.walker import Q


@pytest.fixture(scope="module")
def store():
    with open_store(str(STORE_PATH)) as s:
        yield s


@pytest.mark.parametrize("report", filings.reports(), ids=lambda r: f"{r['ticker']}-{r['period']}")
def test_every_listing_row_is_in_relate(store, report):
    q = "MATCH (:ListedName)-[:LISTED_IN]->(:Disclosure {accession:$a}) RETURN count(*) AS c"
    want = len({(filings.company_key(n), c) for n, c in filings.read_rows(report)})
    assert store.run(q, {"a": report["accession"]}).rows[0]["c"] == want
    assert report["url"].startswith("https://www.sec.gov/Archives/edgar/data/")
    assert len(report["sha256"]) == 64


def test_twenty_media_groups_and_thousands_of_companies(store):
    groups = store.run("MATCH (g:Group) RETURN count(g) AS c").rows[0]["c"]
    companies = store.run("MATCH (n:ListedName) RETURN count(n) AS c").rows[0]["c"]
    assert groups == 20 and companies > 5000


def test_cnn_legal_entity_moves_from_time_warner_to_wbd(store):
    hit = store.run(Q["company_find"], {"q": "Cable News Network"}).rows
    cnn = next(r for r in hit if r["name"] == "Cable News Network, Inc.")
    owners = [(r["group_name"], r["period"][:4]) for r in store.run(Q["company_history"], {"id": cnn["id"]}).rows]
    assert owners[0] == ("Time Warner Inc.", "2015") and owners[-1] == ("Warner Bros. Discovery, Inc.", "2025")


def test_changed_hands_finds_fox_news_network(store):
    rows = {r["name"]: r for r in store.run(Q["changed_hands"], {}).rows}
    groups = [s["group"] for s in rows["Fox News Network, LLC"]["spans"]]
    assert groups == ["Twenty-First Century Fox, Inc.", "Fox Corporation"]


def test_group_diff_lists_joins_and_exits(store):
    rows = store.run(Q["group_diff"], {"gid": "ent_wbd", "from": "2024-12-31", "to": "2025-12-31"}).rows
    assert {r["change"] for r in rows} == {"joined", "left"}


def test_wbd_extraction_matches_the_audited_rows():
    audited = json.loads((filings.DATA / "source_audit.json").read_text())["exhibits"]
    counts = {m["period"][:4]: m["count"] for m in filings.reports() if m["ticker"] == "WBD"}
    assert {str(a["year"]): a["count"] for a in audited} == {"2024": 1002, "2025": 1012}
    assert counts["2024"] == 1002 and counts["2025"] == 1011     # 1012 source rows, one exact duplicate


def test_tidy_drops_wrappers_people_and_headings_and_splits_glued_names():
    rows = [("EX-21 3 x.htm EX-21", ""), ("Scripps Media, Inc.Delaware", ""), ("Mark P. Hall", ""),
            ("Astrid Garcia", "Vice President - Legal"), ("* Not wholly owned.", ""), ("Acme Inc. (Ohio)", ""),
            ("Big Group Inc.", "Delaware")]
    assert tidy(rows, "Big Group Inc.") == [("Acme Inc.", "Ohio"), ("Scripps Media, Inc.", "Delaware")]


def test_table_parser_reads_name_and_jurisdiction():
    html = (b"<table><tr><th>Name of Subsidiary</th><th>Jurisdiction</th></tr>"
            + b"".join(b"<tr><td>Co %d LLC</td><td>Delaware</td></tr>" % i for i in range(6)) + b"</table>")
    assert parse_exhibit(html)[0] == ("Co 0 LLC", "Delaware") and len(parse_exhibit(html)) == 6
