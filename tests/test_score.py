from bench.score import score, summarise

Q_POS = {"id": "C1", "family": "C", "expect": "VERIFIED", "expect_answer": "ent_att"}
Q_NEG = {"id": "E2", "family": "E", "expect": "NO_QUALIFYING_PATH", "expect_answer": None}
ENTS, EVS, TRUTH = {"ent_att", "ent_turner"}, {"ev1", "ev2", "ev3"}, {"ev1", "ev2"}


def test_right_answer_with_the_true_passages():
    r = score(Q_POS, {"answer": "ent_att", "evidence_ids": ["ev1", "ev2"]}, TRUTH, ENTS, EVS)
    assert r["correct"] and r["evidence_valid"] and not r["invented"]


def test_right_answer_with_wrong_or_partial_passages_is_not_evidence_valid():
    assert not score(Q_POS, {"answer": "ent_att", "evidence_ids": ["ev1"]}, TRUTH, ENTS, EVS)["evidence_valid"]
    assert not score(Q_POS, {"answer": "ent_att", "evidence_ids": ["ev1", "ev2", "ev3"]}, TRUTH, ENTS, EVS)["evidence_valid"]


def test_invented_entity_or_passage():
    assert score(Q_POS, {"answer": "ent_comcast", "evidence_ids": []}, TRUTH, ENTS, EVS)["invented"]
    assert score(Q_POS, {"answer": "ent_att", "evidence_ids": ["ev9"]}, TRUTH, ENTS, EVS)["invented"]


def test_negative_needs_no_answer():
    assert score(Q_NEG, {"answer": None}, set(), ENTS, EVS)["abstained_ok"]
    bad = score(Q_NEG, {"answer": "ent_att", "evidence_ids": ["ev1"]}, set(), ENTS, EVS)
    assert not bad["correct"] and bad["evidence_valid"] is False


def test_summary_keeps_denominators():
    rows = [score(Q_POS, {"answer": "ent_att", "evidence_ids": ["ev1", "ev2"]}, TRUTH, ENTS, EVS),
            score(Q_NEG, {"answer": None}, set(), ENTS, EVS)]
    s = summarise(rows)
    assert s["all"]["correct"] == {"n": 2, "of": 2} and s["C"]["abstained_ok"] == {"n": 0, "of": 0}
