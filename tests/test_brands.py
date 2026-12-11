"""The reviewed brand table: every legal name is a company in the graph, and brands answer like legal names."""
import json

import pytest

from src.filings import company_key
from src.question import interpret
from src.relate_client import open_store
from src.seed_model import ROOT, STORE_PATH
from tests.test_question import Fields

BRANDS = json.loads((ROOT / "data" / "brands.json").read_text())["brands"]


@pytest.fixture(scope="module")
def store():
    with open_store(str(STORE_PATH), read_only=True) as s:
        yield s


@pytest.mark.parametrize("b", BRANDS, ids=[b["brand"] for b in BRANDS])
def test_every_legal_name_is_listed_exactly(store, b):
    for name in b["legal_names"]:
        rows = store.run("MATCH (n:ListedName {id: $id}) RETURN n.name AS name", {"id": company_key(name)}).rows
        assert rows and rows[0]["name"] == name


def test_brands_are_unique():
    keys = [company_key(b["brand"]) for b in BRANDS]
    assert len(keys) == len(set(keys))


def test_a_brand_is_answered_from_its_group_list(store):
    m = Fields(subject="ESPN", target=None, date_text="1 June 2025", kind="ultimate_owner")
    r = interpret(store, m, "Who owned ESPN on 1 June 2025?")
    assert r["verdict"] == "LISTED" and r["answer"] == "The Walt Disney Company" and "ESPN, Inc." in r["brand"]


def test_a_sold_brand_is_not_listed_after_the_sale(store):
    m = Fields(subject="Simon & Schuster", target=None, date_text="1 June 2024", kind="ultimate_owner")
    r = interpret(store, m, "Who owned Simon & Schuster on 1 June 2024?")
    assert r["verdict"] == "NOT_LISTED" and "Paramount" in r["reason"]


def test_a_brand_follows_its_company_when_it_becomes_an_llc(store):
    m = Fields(subject="ESPN", target=None, date_text="21 October 2026", kind="ultimate_owner")
    r = interpret(store, m, "Who owned ESPN on 21 October 2026?")
    assert r["verdict"] == "LISTED" and r["answer"] == "The Walt Disney Company" and "ESPN, LLC" in r["brand"]


def test_a_brand_with_a_leading_the(store):
    m = Fields(subject="the New York Post", target="News Corp", date_text="June 2, 2025", kind="is_owned_by")
    r = interpret(store, m, "As of June 2, 2025, did News Corp own the New York Post?")
    assert r["verdict"] == "LISTED" and r["answer"] == "News Corp"
