"""Walker rules: only offered edges, hop budget, view-only transactions, Back, traps."""
import pytest

from src.relate_client import open_store
from src.scenarios import load_scenarios, run_walk
from src.seed_model import STORE_PATH
from src.walker import BudgetExhausted, IllegalMove, Walker


@pytest.fixture(scope="module")
def store():
    with open_store(str(STORE_PATH)) as s:
        yield s


def test_edge_not_offered_is_refused_and_costs_a_hop(store):
    w = Walker(store, "2020-01-01")
    w.edges("ent_fox_news")
    with pytest.raises(IllegalMove):
        w.step("ent_fox_news", "own_0014")          # 21CF->Disney: real edge, not from here
    assert w.hops == 1 and w.trail == []


def test_expired_edge_is_not_offered(store):
    w = Walker(store, "2020-01-01")
    offered = {r["edge_id"] for r in w.edges("ent_fox_news")}
    assert "own_0001" not in offered                # Fox News->21CF ended 2019-03-19
    with pytest.raises(IllegalMove):
        w.step("ent_fox_news", "own_0001")


def test_transactions_are_view_only(store):
    w = Walker(store, "2020-01-01")
    rows = w.edges("ent_disney")
    tx = [r for r in rows if r["type"] == "PARTICIPATED_IN"]
    assert tx and not any(r["steppable"] for r in tx)
    with pytest.raises(IllegalMove):
        w.step("ent_disney", tx[0]["edge_id"])


def test_budget(store):
    w = Walker(store, "2020-01-01", budget=1)
    w.edges("ent_cnn")
    w.step("ent_cnn", "own_0017")
    w.edges("ent_turner")
    with pytest.raises(BudgetExhausted):
        w.step("ent_turner", "own_0020")


def test_back_keeps_trail_connected(store):
    w = Walker(store, "2020-01-01")
    w.edges("ent_cnn")
    w.step("ent_cnn", "own_0017")
    assert w.back()["edge_id"] == "own_0017" and w.trail == []


def test_fox_is_ambiguous(store):
    r = Walker(store, "2020-01-01").find("Fox")
    assert r["ambiguous"] and {"ent_fox_corp", "ent_fox_broadcasting"} <= {c["id"] for c in r["candidates"]}


def test_exact_name_is_not_ambiguous(store):
    r = Walker(store, "2020-01-01").find("CNN")
    assert not r["ambiguous"] and r["candidates"][0]["id"] == "ent_cnn"


def test_intended_edge_is_offered_but_never_verifies(store):
    w = Walker(store, "2018-06-01")
    offered = {r["edge_id"]: r for r in w.edges("ent_21cf")}
    assert offered["own_0013"]["status"] == "intended"
    w.step("ent_21cf", "own_0013")
    check = w.verify_trail("ent_21cf", "is_owned_by", "ent_disney", "ent_disney")
    assert not check.ok and "intended" in check.reason


def test_ground_truth_matches_walk(store):
    w = Walker(store, "2020-06-01")
    gt = w.ground_truth("ent_cnn")
    assert gt["edge_ids"] == ["own_0017", "own_0020", "own_0023"]


@pytest.mark.parametrize("sc", load_scenarios(), ids=lambda s: s["id"])
def test_scenarios(store, sc):
    r = run_walk(store, sc["start"], sc["as_of"], sc["qtype"], sc.get("target"), sc.get("budget", 10), sc.get("moves"))
    assert r["verdict"] == sc["expect"], r["reason"]
    if "expect_answer" in sc:
        assert r["answer"] == sc["expect_answer"]


def test_group_level_link_answers_ultimate_but_not_direct_owner(store):
    w = Walker(store, "2023-06-01")
    w.edges("ent_cnn")
    assert w.step("ent_cnn", "own_0024")["indirect"] is True          # CNN -> WBD, held through subsidiaries
    assert w.verify_trail("ent_cnn", "ultimate_owner", "ent_wbd").ok
    assert "immediate legal owner" in w.verify_trail("ent_cnn", "direct_owner", "ent_wbd").reason
