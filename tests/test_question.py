"""Plain-English questions: the model only extracts fields; Relate and the verifier answer."""
import pytest

from src.question import interpret, parse_day
from src.relate_client import open_store
from src.seed_model import STORE_PATH


class Fields:
    """Stands in for the model: returns fixed extracted fields, never an answer."""
    def __init__(self, **fields):
        self.fields = fields

    def complete(self, system, prompt):
        return dict(self.fields)


@pytest.fixture(scope="module")
def store():
    with open_store(str(STORE_PATH)) as s:
        yield s


def test_dates_in_newsroom_formats():
    assert parse_day("June 1, 2020") == "2020-06-01"
    assert parse_day("1st June 2020") == "2020-06-01"
    assert parse_day("2019-03-20") == "2019-03-20"
    assert parse_day("2020") is None


def test_free_text_question_is_walked_and_verified(store):
    m = Fields(subject="CNN", target=None, date_text="June 1, 2020", kind="ultimate_owner")
    r = interpret(store, m, "My editor needs the parent of CNN on June 1, 2020.")
    assert r["verdict"] == "VERIFIED" and r["answer"] == "ent_att"
    assert len(r["citations"]) == 3


def test_model_cannot_invent_a_name_not_in_the_question(store):
    m = Fields(subject="CNN", target=None, date_text="June 1, 2020", kind="ultimate_owner")
    r = interpret(store, m, "Who owned the Westfield Gazette on June 1, 2020?")
    assert r["verdict"] == "CLARIFY"


def test_ambiguous_name_asks_instead_of_guessing(store):
    m = Fields(subject="Fox", target=None, date_text="2019-03-20", kind="ultimate_owner")
    assert interpret(store, m, "Who owned Fox on 2019-03-20?")["verdict"] == "CLARIFY"


def test_year_only_is_not_a_date(store):
    m = Fields(subject="CNN", target=None, date_text="2020", kind="ultimate_owner")
    assert interpret(store, m, "Who owned CNN in 2020?")["verdict"] == "CLARIFY"


def test_today_uses_the_latest_reviewed_filing(store):
    m = Fields(subject="CNN", target=None, date_text="today", kind="ultimate_owner")
    r = interpret(store, m, "Who owns CNN today?")
    assert r["verdict"] == "LATEST_DISCLOSURE" and r["reporting_group"] == "Skydance Corporation"
    assert r["accession"] == "0002041610-26-000067"


def test_exhibit_21_lookup_by_exact_legal_name(store):
    m = Fields(subject="CNN America, Inc.", target=None, date_text="2025", kind="disclosed_group")
    r = interpret(store, m, "Which group listed CNN America, Inc. in 2025?")
    assert r["verdict"] == "LISTED_IN_FILING" and r["reporting_group"] == "Warner Bros. Discovery, Inc."


def test_unknown_legal_name_is_not_found(store):
    m = Fields(subject="Westfield Gazette LLC", target=None, date_text="2025", kind="disclosed_group")
    r = interpret(store, m, "Which group listed Westfield Gazette LLC in 2025?")
    assert r["verdict"] == "NO_LISTING_FOUND"


def test_any_listed_company_is_answered_from_its_group_filing(store):
    m = Fields(subject="NBCUniversal Media, LLC", target=None, date_text="1 June 2025", kind="ultimate_owner")
    r = interpret(store, m, "Who owned NBCUniversal Media, LLC on 1 June 2025?")
    assert r["verdict"] == "LISTED" and r["answer"] == "Comcast Corporation"
    assert r["citation"]["url"].startswith("https://www.sec.gov/Archives/")


def test_a_list_from_before_a_merger_is_not_used_after_it(store):
    # Time Warner's last list (2017) stopped being current when AT&T closed on 2018-06-14
    m = Fields(subject="Cable News Network, Inc.", target=None, date_text="1 June 2020", kind="ultimate_owner")
    r = interpret(store, m, "Who owned Cable News Network, Inc. on 1 June 2020?")
    assert r["verdict"] == "NOT_LISTED" and "answer" not in r and "2018-06-14" in r["reason"]


def test_fox_news_network_is_never_walked_into_disney(store):
    # 21st Century Fox's 2018 list stops at the Fox spin-off (2019-03-19), a day before Disney closed
    m = Fields(subject="Fox News Network, LLC", target=None, date_text="25 March 2019", kind="ultimate_owner")
    r = interpret(store, m, "Who owned Fox News Network, LLC on 25 March 2019?")
    assert r["verdict"] == "NOT_LISTED" and r.get("answer") != "The Walt Disney Company"


def test_a_listed_walk_stops_at_a_signed_but_unclosed_deal(store):
    m = Fields(subject="CNN America, Inc.", target=None, date_text="1 March 2018", kind="ultimate_owner")
    r = interpret(store, m, "Who owned CNN America, Inc. on 1 March 2018?")
    assert r["verdict"] == "LISTED" and r["answer"] == "Time Warner Inc."
    assert [h["type"] for h in r["trail"]] == ["LISTED_IN"]


def test_wrong_owner_in_a_claim_is_contradicted(store):
    m = Fields(subject="CNN", target="Comcast", date_text="1 June 2020", kind="is_owned_by")
    r = interpret(store, m, "Did Comcast own CNN on 1 June 2020?")
    assert r["verdict"] == "CONTRADICTED" and r["answer"] == "ent_att"


def test_wrong_group_for_a_listed_company_is_contradicted(store):
    m = Fields(subject="FX Networks, LLC", target="Comcast", date_text="1 June 2025", kind="is_owned_by")
    r = interpret(store, m, "Did Comcast own FX Networks, LLC on 1 June 2025?")
    assert r["verdict"] == "CONTRADICTED" and "The Walt Disney Company" in r["reason"]


def test_a_company_that_left_its_group_is_not_listed(store):
    from src.walker import Q
    rows = store.run(Q["group_diff"], {"gid": "ent_wbd", "from": "2024-12-31", "to": "2025-12-31"}).rows
    gone = next(r["name"] for r in rows if r["change"] == "left")
    m = Fields(subject=gone, target=None, date_text="1 March 2026", kind="ultimate_owner")
    r = interpret(store, m, f"Who owned {gone} on 1 March 2026?")
    assert r["verdict"] == "NOT_LISTED"


def test_an_invented_company_is_not_given_an_owner(store):
    m = Fields(subject="Copper Ridge Networks, Inc.", target=None, date_text="15 March 2025", kind="ultimate_owner")
    r = interpret(store, m, "Which company owned Copper Ridge Networks, Inc. on 15 March 2025?")
    assert r["verdict"] == "CLARIFY" and "No company named" in r["reason"] and "answer" not in r


def test_a_near_miss_suggests_the_listed_name(store):
    m = Fields(subject="CNN Americ", target=None, date_text="1 June 2020", kind="ultimate_owner")
    r = interpret(store, m, "Who owned CNN Americ on 1 June 2020?")
    assert r["verdict"] == "CLARIFY" and r["candidates"][0] == "CNN America, Inc."


def test_abbreviated_months_with_a_full_stop():
    assert parse_day("Feb. 2, 2024") == "2024-02-02"
    assert parse_day("Aug. 25, 2021") == "2021-08-25"
    assert parse_day("Sept. 3, 2019") == "2019-09-03"
