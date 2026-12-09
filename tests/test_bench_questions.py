"""The frozen benchmark: 30 questions, 6 per family, each expectation matches the store."""
import json

import pytest

from src.relate_client import open_store
from src.scenarios import run_walk
from src.seed_model import ROOT, STORE_PATH

QUESTIONS = [json.loads(line) for line in (ROOT / "bench" / "questions.jsonl").read_text().splitlines() if line.strip()]


def test_thirty_questions_six_per_family_unique_ids():
    assert len(QUESTIONS) == 30 and len({q["id"] for q in QUESTIONS}) == 30
    for fam in "ABCDE":
        assert sum(q["family"] == fam for q in QUESTIONS) == 6


@pytest.mark.parametrize("q", QUESTIONS, ids=[q["id"] for q in QUESTIONS])
def test_expected_answer_matches_the_store(q):
    with open_store(str(STORE_PATH)) as store:
        r = run_walk(store, q["start"], q["as_of"], q["qtype"], q["target"])
    assert (r["verdict"], r["answer"]) == (q["expect"], q["expect_answer"])
