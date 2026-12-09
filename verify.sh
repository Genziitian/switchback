#!/usr/bin/env bash
# Verify the committed store as shipped. No key, no network, under a minute. Does not rebuild.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:$PATH"
PY="${PYTHON:-$( [ -x .venv/bin/python ] && echo .venv/bin/python || echo python3 )}"
echo "== Relate"; relate --version | head -1
echo "== Seed checks"; "$PY" -m src.check_seed
echo "== Tests"; "$PY" -m pytest -q tests
echo "== Store contents (CLI, read-only)"
relate query -d data/switchback.rl --read-only --mode table \
  "MATCH (n) WHERE n:Entity OR n:Transaction OR n:Evidence RETURN labels(n)[0] AS label, count(*) AS n ORDER BY label"
echo "== Headline scenarios"; "$PY" -m src.cli check
echo "All checks passed."
