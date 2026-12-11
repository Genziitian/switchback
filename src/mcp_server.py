"""Switchback as an MCP server (stdio, JSON-RPC 2.0, stdlib only).

Any MCP client (Claude Desktop, Claude Code, ...) can walk the ownership graph with the
same rules as the browser and the agent: it only sees legal, date-valid moves, and the
verifier, not the client, decides the verdict. The store is opened read-only.

  python -m src.mcp_server            # speaks MCP on stdin/stdout
  python /path/to/repo/src/mcp_server.py   # same, from any working directory
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any, Callable

if __package__ in (None, ""):          # run as a script path: make `src` importable from any cwd
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.relate_client import open_store
from src.seed_model import STORE_PATH
from src.verify import tier
from src.walker import BudgetExhausted, IllegalMove, Walker, Q, fulltext_term

PROTOCOL_VERSION = "2025-06-18"
SERVER_INFO = {"name": "switchback", "version": "0.1.0"}
QTYPES = ["direct_owner", "ultimate_owner", "is_owned_by"]
DATE = {"type": "string", "pattern": r"^\d{4}-\d{2}-\d{2}$", "description": "as-of date, YYYY-MM-DD"}


def _tool(name: str, description: str, props: dict, required: list[str]) -> dict:
    return {"name": name, "description": description,
            "inputSchema": {"type": "object", "properties": props, "required": required, "additionalProperties": False},
            "annotations": {"readOnlyHint": True}}


TOOLS = [
    _tool("latest_disclosure", "Latest reviewed portfolio filing for an entity, with its filing date and SEC source.",
          {"entity_id": {"type": "string"}}, ["entity_id"]),
    _tool("filing_group", "Look up an exact legal name in the Exhibit 21 subsidiary lists of 20 media groups for a "
          "reporting year. Returns the group that listed it and the SEC source.",
          {"legal_name": {"type": "string"}, "year": {"type": "string", "pattern": "^[0-9]{4}$"}}, ["legal_name", "year"]),
    _tool("check_claim", "Check one ownership claim: did <owner> own <subject> on <date>? Returns VERIFIED or "
          "LISTED with the SEC filing, CONTRADICTED with the real owner, or no verdict. Copy names from the text.",
          {"subject": {"type": "string"}, "owner": {"type": "string"}, "date": DATE}, ["subject", "owner", "date"]),
    _tool("company_history", "Search a legal company name across 58 SEC Exhibit 21 filings (20 media groups, 2015-2026) "
          "and return every group that listed it, by year, with the filing. Shows when a company changed hands. "
          "The returned id can start a walk: legal_moves offers a LISTED_IN move to the group whose list is current.",
          {"text": {"type": "string"}}, ["text"]),
    _tool("find_entity", "Search companies and outlets by name or alias. Returns candidate entity ids; "
          "if ambiguous, ask the user which one they mean.", {"text": {"type": "string"}}, ["text"]),
    _tool("legal_moves", "The ownership edges you may walk from an entity on a date (both directions). "
          "Each has an edge_id, status (completed or intended), control_type and validity interval. "
          "From a listed company (an id from company_history) the move is LISTED_IN, to its group's current Exhibit 21.",
          {"entity_id": {"type": "string"}, "as_of": DATE}, ["entity_id", "as_of"]),
    _tool("verify_walk", "Replay a walk (a list of edge_ids from start) on a date and run the verifier. "
          "Returns VERIFIED (every hop a hand-checked passage) or LISTED (the path opens with a group's Exhibit 21) "
          "with the answer and per-hop evidence, or the reason it was refused.",
          {"start": {"type": "string"}, "as_of": DATE, "edge_ids": {"type": "array", "items": {"type": "string"}},
           "qtype": {"type": "string", "enum": QTYPES}, "target": {"type": "string", "description": "for is_owned_by"}},
          ["start", "as_of", "edge_ids", "qtype"]),
    _tool("evidence", "The verbatim SEC filing passage behind an edge, with accession number and URL.",
          {"evidence_id": {"type": "string"}}, ["evidence_id"]),
]


class Server:
    def __init__(self, store=None):
        self.store = store or open_store(str(STORE_PATH), read_only=True)

    # ---- tools ---------------------------------------------------------------
    def latest_disclosure(self, entity_id: str) -> dict:
        return {"records": self.store.run(Q["latest_report"], {"id": entity_id}).rows}

    def filing_group(self, legal_name: str, year: str) -> dict:
        return {"records": self.store.run(Q["disclosed_group"], {"q": legal_name, "year": year[:4]}).rows}

    def check_claim(self, subject: str, owner: str, date: str) -> dict:
        from src.claims import judge
        fields = {"subject": subject, "target": owner, "date_text": date, "kind": "is_owned_by"}
        r = judge(self.store, fields, f"{subject} {owner} {date}")
        return {k: v for k, v in r.items() if k not in ("history",)}

    def company_history(self, text: str) -> dict:
        found = self.store.run(Q["company_find"], {"q": fulltext_term(text)}).rows
        if not found:
            return {"candidates": [], "history": []}
        top = found[0]
        exact = [r for r in found if r["name"].casefold() == text.strip().casefold()]
        pick = exact[0] if exact else top
        return {"candidates": [r["name"] for r in found[:8]], "picked": pick["name"], "id": pick["id"],
                "history": self.store.run(Q["company_history"], {"id": pick["id"]}).rows}

    def find_entity(self, text: str) -> dict:
        r = Walker(self.store, "2020-01-01").find(text)
        return {"ambiguous": r["ambiguous"],
                "candidates": [{"id": c["id"], "name": c["name"], "kind": c["kind"]} for c in r["candidates"]]}

    def legal_moves(self, entity_id: str, as_of: str) -> dict:
        w = Walker(self.store, as_of)
        here = w.here(entity_id)
        keep = ("edge_id", "dir", "to_id", "to_name", "status", "control_type", "valid_from", "valid_to", "evidence_id")
        keep += ("type",)
        moves = [{k: e.get(k) for k in keep} for e in w.edges(entity_id) if e["steppable"]] if here["in_corpus"] else []
        return {"entity": {"id": entity_id, "name": here["name"]}, "as_of": as_of, "in_corpus": here["in_corpus"], "moves": moves}

    def verify_walk(self, start: str, as_of: str, edge_ids: list[str], qtype: str, target: str | None = None) -> dict:
        w = Walker(self.store, as_of, budget=max(10, len(edge_ids)))
        node = start
        try:
            for i, e in enumerate(edge_ids):
                w.edges(node)
                node = w.step(node, e)["to"]
        except (IllegalMove, BudgetExhausted) as err:
            return {"verdict": "REFUSED", "reason": str(err), "at_hop": i + 1}
        check = w.verify_trail(start, qtype, node, target)
        hops = [{k: h[k] for k in ("from", "edge_id", "to", "to_name", "status", "control_type", "valid_from", "valid_to", "evidence_id")}
                for h in w.trail]
        if check.ok:
            return {"verdict": tier(w.trail), "answer": {"id": node, "name": w.trail[-1]["to_name"] if w.trail else start}, "hops": hops}
        return {"verdict": "REFUSED", "reason": check.reason, "at_hop": check.hop, "hops": hops}

    def evidence(self, evidence_id: str) -> dict:
        ev = Walker(self.store, "2020-01-01").evidence(evidence_id)
        if not ev:
            raise IllegalMove(f"unknown evidence {evidence_id!r}")
        return ev

    # ---- protocol ------------------------------------------------------------
    def handle(self, msg: dict) -> dict | None:
        method, mid = msg.get("method"), msg.get("id")
        if mid is None:                       # notification: no reply
            return None
        try:
            if method == "initialize":
                result: Any = {"protocolVersion": PROTOCOL_VERSION, "capabilities": {"tools": {}}, "serverInfo": SERVER_INFO,
                               "instructions": "Walk ownership one legal, dated hop at a time; only verify_walk decides the answer."}
            elif method == "ping":
                result = {}
            elif method == "tools/list":
                result = {"tools": TOOLS}
            elif method == "tools/call":
                result = self.call(msg["params"]["name"], msg["params"].get("arguments") or {})
            else:
                return {"jsonrpc": "2.0", "id": mid, "error": {"code": -32601, "message": f"method not found: {method}"}}
        except Exception as e:                # malformed request
            return {"jsonrpc": "2.0", "id": mid, "error": {"code": -32602, "message": str(e)}}
        return {"jsonrpc": "2.0", "id": mid, "result": result}

    def call(self, name: str, args: dict) -> dict:
        fn: Callable | None = {t["name"]: getattr(self, t["name"]) for t in TOOLS}.get(name)
        if not fn:
            return {"content": [{"type": "text", "text": f"unknown tool {name}"}], "isError": True}
        try:
            out = fn(**args)
        except (IllegalMove, TypeError, ValueError) as e:
            return {"content": [{"type": "text", "text": str(e)}], "isError": True}
        return {"content": [{"type": "text", "text": json.dumps(out, default=str)}], "structuredContent": out}


def main() -> None:
    server = Server()
    for line in sys.stdin:
        if not line.strip():
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError:
            reply = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "parse error"}}
        else:
            reply = server.handle(msg)
        if reply is not None:
            sys.stdout.write(json.dumps(reply, default=str) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
