"""Claim checking: the model only splits the text; every verdict comes from Relate and the verifier."""
import pytest

from src.claims import check
from src.relate_client import open_store
from src.seed_model import STORE_PATH


class Splits:
    def __init__(self, *claims):
        self.claims = [dict(zip(("subject", "owner", "date_text"), c)) for c in claims]

    def complete(self, system, prompt):
        return {"claims": self.claims}


@pytest.fixture(scope="module")
def store():
    with open_store(str(STORE_PATH)) as s:
        yield s


def verdicts(store, text, *claims, as_of=None):
    return [c["verdict"] for c in check(store, Splits(*claims), text, as_of)["claims"]]


def test_true_false_and_listed_claims(store):
    text = "CNN, owned by AT&T on 1 June 2020, and Fox News, owned by Disney on 1 June 2020. FX Networks, LLC is Disney's."
    assert verdicts(store, text, ("CNN", "AT&T", "1 June 2020"), ("Fox News", "Disney", "1 June 2020"),
                    ("FX Networks, LLC", "Disney", None), as_of="2025-06-01") == ["VERIFIED", "CONTRADICTED", "LISTED"]


def test_month_dates_check_both_ends(store):
    text = "In June 2020 CNN was owned by Comcast. In March 2019 Fox News was owned by Disney."
    assert verdicts(store, text, ("CNN", "Comcast", "June 2020"), ("Fox News", "Disney", "March 2019")) \
        == ["CONTRADICTED", "CONTRADICTED"]


def test_a_name_not_in_the_text_is_not_checked(store):
    text = "The Westfield Gazette was owned by Comcast on 1 June 2020."
    assert verdicts(store, text, ("CNN", "Comcast", "1 June 2020")) == ["CLARIFY"]


def test_no_claims(store):
    assert check(store, Splits(), "Ratings rose in June.")["claims"] == []
