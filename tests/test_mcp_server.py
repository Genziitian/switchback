import json
import subprocess
import sys

import pytest

from src.mcp_server import TOOLS, Server
from src.seed_model import ROOT


@pytest.fixture(scope="module")
def server():
    return Server()


def call(server, name, **args):
    reply = server.handle({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": args}})
    return reply["result"]


def test_tools_are_listed_read_only(server):
    tools = server.handle({"jsonrpc": "2.0", "id": 1, "method": "tools/list"})["result"]["tools"]
    assert [t["name"] for t in tools] == [t["name"] for t in TOOLS]
    assert all(t["annotations"]["readOnlyHint"] for t in tools)


def test_notifications_get_no_reply(server):
    assert server.handle({"jsonrpc": "2.0", "method": "notifications/initialized"}) is None


def test_unknown_method_is_an_error(server):
    assert server.handle({"jsonrpc": "2.0", "id": 9, "method": "nope"})["error"]["code"] == -32601


def test_find_entity_flags_ambiguity(server):
    assert call(server, "find_entity", text="Fox")["structuredContent"]["ambiguous"] is True
    one = call(server, "find_entity", text="CNN")["structuredContent"]
    assert not one["ambiguous"] and one["candidates"][0]["id"] == "ent_cnn"


def test_legal_moves_follow_the_date(server):
    before = call(server, "legal_moves", entity_id="ent_fox_news", as_of="2019-03-18")["structuredContent"]["moves"]
    after = call(server, "legal_moves", entity_id="ent_fox_news", as_of="2019-03-19")["structuredContent"]["moves"]
    up = lambda ms: {m["to_id"] for m in ms if m["dir"] == "out"}  # noqa: E731
    assert up(before) == {"ent_21cf"} and up(after) == {"ent_fox_corp"}


def test_verify_walk_verified_and_refused(server):
    ok = call(server, "verify_walk", start="ent_cnn", as_of="2020-06-01", edge_ids=["own_0017", "own_0020", "own_0023"], qtype="ultimate_owner")
    assert ok["structuredContent"]["verdict"] == "VERIFIED" and ok["structuredContent"]["answer"]["id"] == "ent_att"
    early = call(server, "verify_walk", start="ent_cnn", as_of="2020-06-01", edge_ids=["own_0017"], qtype="ultimate_owner")
    assert early["structuredContent"]["verdict"] == "REFUSED"


def test_invented_edge_is_refused(server):
    r = call(server, "verify_walk", start="ent_cnn", as_of="2020-06-01", edge_ids=["own_9999"], qtype="ultimate_owner")
    assert r["structuredContent"]["verdict"] == "REFUSED" and r["structuredContent"]["at_hop"] == 1


def test_intended_deal_never_verifies(server):
    r = call(server, "verify_walk", start="ent_21cf", as_of="2018-06-01", edge_ids=["own_0013"], qtype="is_owned_by", target="ent_disney")
    assert r["structuredContent"]["verdict"] == "REFUSED"


def test_unknown_evidence_is_a_tool_error(server):
    assert call(server, "evidence", evidence_id="ev_nope")["isError"] is True


def test_stdio_round_trip():
    lines = [{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}}, {"jsonrpc": "2.0", "method": "notifications/initialized"},
             {"jsonrpc": "2.0", "id": 2, "method": "tools/list"}]
    out = subprocess.run([sys.executable, "-m", "src.mcp_server"], input="\n".join(map(json.dumps, lines)) + "\n",
                         capture_output=True, text=True, cwd=ROOT, timeout=60).stdout.splitlines()
    replies = [json.loads(x) for x in out]
    assert [r["id"] for r in replies] == [1, 2]
    assert replies[0]["result"]["serverInfo"]["name"] == "switchback"


def test_check_claim_contradicts_a_wrong_owner(server):
    r = server.check_claim("CNN", "Comcast", "2020-06-01")
    assert r["verdict"] == "CONTRADICTED" and r["answer"] == "ent_att"


def test_company_history_follows_a_legal_name_across_groups(server):
    r = server.company_history("Fox News Network, LLC")
    groups = [h["group_name"] for h in r["history"]]
    assert groups[0] == "Twenty-First Century Fox, Inc." and groups[-1] == "Fox Corporation"


def test_company_history_handles_parentheses(server):
    assert server.company_history("Spacial (Mauritius) Ltd.")["picked"] == "Spacial (Mauritius) Ltd."


def test_a_listed_company_walks_and_verifies_as_listed(server):
    s = server
    h = s.company_history("Fox News Network, LLC")
    moves = s.legal_moves(h["id"], "2018-09-01")["moves"]
    assert [m["type"] for m in moves] == ["LISTED_IN"]
    r = s.verify_walk(h["id"], "2018-09-01", [moves[0]["edge_id"]], "ultimate_owner")
    assert r["verdict"] == "LISTED" and r["answer"]["id"] == "ent_21cf"
