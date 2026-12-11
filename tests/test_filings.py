"""Exhibit 21 listings: every committed row is in Relate, linked to its SEC filing."""
import pytest

from src import filings
from src.relate_client import open_store
from src.seed_model import STORE_PATH


@pytest.fixture(scope="module")
def store():
    with open_store(str(STORE_PATH)) as s:
        yield s


@pytest.mark.parametrize("report", filings.reports(), ids=lambda r: r["period"])
def test_every_listing_row_is_in_relate(store, report):
    q = "MATCH (:ListedName)-[:LISTED_IN]->(:Disclosure {accession:$a}) RETURN count(*) AS c"
    assert store.run(q, {"a": report["accession"]}).rows[0]["c"] == len(set(filings.read_rows(report)))
    assert report["url"].startswith("https://www.sec.gov/Archives/edgar/data/")


def test_graph_is_past_a_thousand_nodes(store):
    assert store.run("MATCH (n) RETURN count(n) AS c").rows[0]["c"] > 1000


def test_exhibit_parser_rejects_an_unexpected_layout():
    html = "<p>List of Subsidiaries</p><table><tr><td>Entity Name</td><td>Country</td></tr><tr><td>A</td></tr></table>"
    with pytest.raises(ValueError):
        filings.extract(html, "List of Subsidiaries")


def test_exhibit_parser_reads_name_and_country():
    html = ("<p>List of Subsidiaries</p><table><tr><th>Entity Name</th><th>Country</th></tr>"
            "<tr><td>CNN America,<br>Inc.</td><td>United States</td></tr></table>")
    assert filings.extract(html, "List of Subsidiaries") == [("CNN America, Inc.", "United States")]
