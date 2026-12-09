"""Baselines on the real store with a scripted model."""
import json

import pytest

from bench.baselines.text_to_cypher import run_text_to_cypher
from src.relate_client import open_store
from src.seed_model import STORE_PATH

Q = {"id": "C1", "question": "Who ultimately owned CNN on 1 June 2020?", "start": "ent_cnn", "as_of": "2020-06-01"}


class Scripted:
    def __init__(self, replies):
        self.replies, self.prompts = list(replies), []

    def complete(self, system, prompt):
        self.prompts.append(prompt)
        return self.replies.pop(0)


@pytest.fixture(scope="module")
def store():
    with open_store(str(STORE_PATH)) as s:
        yield s


def test_cypher_answer_and_evidence_come_from_the_rows(store):
    cy = ("MATCH p=(c:Entity {id:'ent_cnn'})-[:OWNED_BY*1..3]->(o:Entity {id:'ent_att'}) "
          "RETURN o.id AS answer_entity_id, [r IN relationships(p) | r.evidence_id] AS evidence_ids")
    r = run_text_to_cypher(store, Scripted([{"cypher": cy}]), Q, "ent_cnn, ent_att")
    assert r["answer"] == "ent_att" and len(r["evidence_ids"]) == 3


def test_write_query_is_refused(store):
    r = run_text_to_cypher(store, Scripted([{"cypher": "CREATE (:Entity {id:'x'}) RETURN 1 AS answer_entity_id"}]), Q, "")
    assert r["answer"] is None and r["error"].startswith("refused")


def test_broken_query_is_retried_once_with_the_error(store):
    llm = Scripted([{"cypher": "MATCH ("}, {"nope": 1}])
    r = run_text_to_cypher(store, llm, Q, "")
    assert r["answer"] is None and "previous query failed" in llm.prompts[1]


def test_passages_retrieves_relevant_excerpts_and_reads_the_reply():
    from bench.baselines.passages import retrieve, run_passages
    ps = [{"id": "a", "issuer": "Time Warner", "doc_type": "10-K", "filing_date": "2014-02-26", "excerpt": "CNN is part of Turner"},
          {"id": "b", "issuer": "Disney", "doc_type": "10-K", "filing_date": "2019-11-20", "excerpt": "FX joined Disney"}]
    assert retrieve(ps, "Who owned CNN", k=1)[0]["id"] == "a"
    ents = [{"id": "ent_cnn", "name": "CNN", "aliases": []}]
    r = run_passages(Scripted([{"answer_entity_id": "null", "evidence_ids": ["a", 3]}]), Q, ps, ents)
    assert r["answer"] is None and r["evidence_ids"] == ["a"] and r["shown"][0] == "a"
