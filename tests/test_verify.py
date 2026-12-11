"""Run the shared verifier vectors (also run by vitest against web/src/verify.ts)."""
import json
from pathlib import Path

import pytest

from src.verify import verify

CASES = json.loads((Path(__file__).parent / "verifier_cases.json").read_text())["cases"]


@pytest.mark.parametrize("c", CASES, ids=[c["name"] for c in CASES])
def test_vector(c):
    check = verify(c["trail"], c["qtype"], c["as_of"], c["start"], c["answer"], c["evidence"],
                   lambda e: e in c["has_parent"], tuple(c["corpus"]), target=c.get("target"),
                   committed_hashes=c.get("committed"))
    assert check.ok == c["expect_ok"], check
    if not c["expect_ok"]:
        assert c["expect_reason"] in check.reason, check.reason
