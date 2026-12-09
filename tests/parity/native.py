"""Print native rows for tests/parity/queries.json as JSON (used by web/src/lib/parity.test.ts)."""
import json
import sys
from pathlib import Path

from src.relate_client import open_store
from src.seed_model import STORE_PATH
from src.walker import Q

cases = json.loads((Path(__file__).parent / "queries.json").read_text())["cases"]
with open_store(str(STORE_PATH)) as s:
    json.dump([s.run(Q[c["name"]], c["params"]).rows for c in cases], sys.stdout)
