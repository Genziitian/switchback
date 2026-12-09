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
